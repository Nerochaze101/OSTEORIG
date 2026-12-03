import { z } from 'zod';
import { boneOrientationEngine } from './BoneOrientationEngine.ts';
import { vec3Add } from './coordinates.ts';
import {
  AdaptSkeletonRequestSchema,
  GenerateSkeletonRequestSchema,
  ModifyBoneRequestSchema,
  ModifyJointRequestSchema,
  RestPoseSchema,
} from './schemas.ts';
import { skeletonExporter } from './SkeletonExporter.ts';
import { skeletonPipeline } from './SkeletonPipeline.ts';
import { skeletonTemplateManager } from './SkeletonTemplateManager.ts';
import { skeletonValidator } from './SkeletonValidator.ts';
import type {
  GeneratedSkeletonPackage,
  GenerateSkeletonRequest,
  RestPoseType,
} from './types.ts';

export interface MCPToolDescriptor {
  name: string;
  description: string;
  readOnly: boolean;
  parameters: string[];
}

export const MCP_TOOL_CATALOG: MCPToolDescriptor[] = [
  { name: 'analyze_skeleton_request', description: 'Deterministically parse & validate character parameters into a structured skeleton generation payload.', readOnly: true, parameters: ['prompt_or_params'] },
  { name: 'list_skeleton_templates', description: 'List available reusable human skeletal templates and metadata.', readOnly: true, parameters: [] },
  { name: 'generate_skeleton', description: 'Generate a validated dual anatomical + animation-ready skeleton.', readOnly: false, parameters: ['request'] },
  { name: 'adapt_skeleton', description: 'Adapt an existing generated skeleton with new proportions, posture, or mobility.', readOnly: false, parameters: ['request'] },
  { name: 'get_skeleton', description: 'Retrieve summary metadata and validation report for a skeleton ID.', readOnly: true, parameters: ['skeleton_id'] },
  { name: 'get_bone_hierarchy', description: 'Return the hierarchical bone tree and anatomical-to-rig mapping.', readOnly: true, parameters: ['skeleton_id', 'layer'] },
  { name: 'get_bone_details', description: 'Return transforms, positions, landmarks, and links for a single bone.', readOnly: true, parameters: ['skeleton_id', 'bone_id', 'layer'] },
  { name: 'get_joint_details', description: 'Return joint category, coordinates, connected bones, and rotation axes.', readOnly: true, parameters: ['skeleton_id', 'joint_id', 'layer'] },
  { name: 'get_joint_constraints', description: 'Return anatomical, animation-rig, and character-restricted ROM limits in degrees & radians.', readOnly: true, parameters: ['skeleton_id', 'joint_id', 'layer'] },
  { name: 'modify_bone', description: 'Apply controlled offset or deform flag update to a bone and re-validate.', readOnly: false, parameters: ['skeleton_id', 'bone_id', 'head_offset_m', 'tail_offset_m'] },
  { name: 'modify_joint', description: 'Update character-specific joint range-of-motion limits and re-validate.', readOnly: false, parameters: ['skeleton_id', 'joint_id', 'axis', 'min_deg', 'max_deg'] },
  { name: 'change_rest_pose', description: 'Switch skeleton rest pose between A_POSE and T_POSE with full transform recalculation.', readOnly: false, parameters: ['skeleton_id', 'rest_pose'] },
  { name: 'validate_skeleton', description: 'Run structural, geometric, anatomical, and rig validation checks.', readOnly: true, parameters: ['skeleton_id'] },
  { name: 'export_skeleton_glb', description: 'Export validated skeleton as glTF 2.0 binary (.glb) payload (base64 + byte length).', readOnly: true, parameters: ['skeleton_id', 'target'] },
  { name: 'export_skeleton_gltf', description: 'Export validated skeleton as .gltf JSON + binary buffer.', readOnly: true, parameters: ['skeleton_id', 'target'] },
  { name: 'export_skeleton_json', description: 'Export complete authoritative anatomical, joint, and rig JSON metadata.', readOnly: true, parameters: ['skeleton_id'] },
  { name: 'get_skeleton_job_status', description: 'Check status of an asynchronous skeleton generation job.', readOnly: true, parameters: ['job_id'] },
  { name: 'retrieve_skeleton_asset', description: 'Retrieve completed skeleton metadata and export availability for a finished job or skeleton ID.', readOnly: true, parameters: ['job_id_or_skeleton_id'] },
];

const SkeletonIdSchema = z.string().regex(/^skel_[a-zA-Z0-9_-]+$/);
const JobIdSchema = z.string().regex(/^job_[a-zA-Z0-9_-]+$/);

/**
 * MCPToolAPI provides typed, Zod-validated service functions ready to be exposed by an MCP server to Claude.
 * Enforces strict input validation, zero unrestricted filesystem access, and zero arbitrary code execution.
 */
export class MCPToolAPI {
  analyze_skeleton_request(input: { prompt?: string; params?: unknown }): {
    validated: boolean;
    parsedRequest: GenerateSkeletonRequest;
    notes: string[];
  } {
    if (input.params !== undefined) {
      const parsed = GenerateSkeletonRequestSchema.parse(input.params);
      return {
        validated: true,
        parsedRequest: parsed,
        notes: ['Validated structured generation parameters against GenerateSkeletonRequestSchema.'],
      };
    }

    const text = (input.prompt ?? '').trim();
    if (!text) {
      throw new Error('Either prompt or structured params must be provided to analyze_skeleton_request.');
    }

    const lower = text.toLowerCase();
    const notes: string[] = [];
    const req: GenerateSkeletonRequest = {
      skeleton_type: 'dual',
      character: {},
      options: {
        include_fingers: true,
        include_toes: true,
        include_facial_bones: lower.includes('facial') || lower.includes('jaw'),
        include_joint_constraints: true,
        rest_pose: lower.includes('t-pose') || lower.includes('t pose') ? 'T_POSE' : 'A_POSE',
        export_formats: ['glb', 'gltf', 'json'],
      },
    };

    const ageMatch = lower.match(/(\d{1,3})\s*[- ]?(?:year|yr|years)[ -]?old/);
    if (ageMatch) {
      req.character!.age = Number(ageMatch[1]);
      notes.push(`Parsed age: ${req.character!.age} years.`);
    } else if (lower.includes('elderly') || lower.includes('senior')) {
      req.character!.age_group = 'elderly_adult';
      req.template = 'elderly_adult';
    } else if (lower.includes('child') || lower.includes('kid')) {
      req.character!.age_group = 'child';
      req.template = 'child';
    } else if (lower.includes('adolescent') || lower.includes('teen')) {
      req.character!.age_group = 'adolescent';
      req.template = 'adolescent';
    } else if (lower.includes('infant') || lower.includes('baby')) {
      req.character!.age_group = 'infant';
    }

    const cmMatch = lower.match(/(\d{2,3}(?:\.\d+)?)\s*cm/);
    if (cmMatch) {
      req.character!.height_cm = Number(cmMatch[1]);
      notes.push(`Parsed height: ${req.character!.height_cm} cm.`);
    }

    if (/\b(male|man|masculine|boy)\b/.test(lower)) req.character!.sex_profile = 'masculine';
    else if (/\b(female|woman|feminine|girl)\b/.test(lower)) req.character!.sex_profile = 'feminine';

    if (lower.includes('slim')) req.character!.build = 'slim';
    else if (lower.includes('athletic')) req.character!.build = 'athletic';
    else if (lower.includes('stocky')) req.character!.build = 'stocky';

    if (lower.includes('hunched') || lower.includes('kyphosis') || lower.includes('forward-head') || lower.includes('forward head')) {
      req.character!.posture = {
        type: lower.includes('pronounced') ? 'kyphotic' : 'slightly_hunched',
        forward_head: true,
        thoracic_kyphosis: 'increased',
      };
    }

    if (lower.includes('reduced hip')) {
      req.character!.mobility = { ...(req.character!.mobility ?? {}), hip_extension: 'reduced' };
    }
    if (lower.includes('reduced shoulder')) {
      req.character!.mobility = { ...(req.character!.mobility ?? {}), shoulder_mobility: 'moderately_reduced' };
    }

    const validatedReq = GenerateSkeletonRequestSchema.parse(req);
    return {
      validated: true,
      parsedRequest: validatedReq,
      notes,
    };
  }

  list_skeleton_templates() {
    return {
      count: skeletonTemplateManager.listTemplates().length,
      templates: skeletonTemplateManager.listTemplates(),
    };
  }

  generate_skeleton(rawRequest: unknown) {
    const req = GenerateSkeletonRequestSchema.parse(rawRequest);
    if (req.options?.async) {
      const job = skeletonPipeline.enqueueAsyncGeneration(req);
      return { async: true, job };
    }
    const pkg = skeletonPipeline.generateSkeleton(req);
    return {
      async: false,
      skeleton_id: pkg.metadata.skeletonId,
      status: pkg.validation.status === 'failed' ? 'failed' : 'completed',
      template_used: pkg.metadata.templateId,
      anatomical_bone_count: pkg.metadata.anatomicalBoneCount,
      animation_bone_count: pkg.metadata.animationBoneCount,
      deforming_bone_count: pkg.metadata.deformingBoneCount,
      joint_count: pkg.metadata.animationJointCount,
      anatomical_joint_count: pkg.metadata.anatomicalJointCount,
      height_cm: pkg.metadata.proportions.heightCm,
      rest_pose: pkg.metadata.restPose,
      validation: pkg.validation,
      available_exports: ['glb', 'gltf', 'json'],
    };
  }

  adapt_skeleton(rawRequest: unknown) {
    const req = AdaptSkeletonRequestSchema.parse(rawRequest);
    const pkg = skeletonPipeline.adaptSkeleton(req);
    return {
      skeleton_id: pkg.metadata.skeletonId,
      source_skeleton_id: req.source_skeleton_id,
      status: pkg.validation.status === 'failed' ? 'failed' : 'completed',
      modifications_log: pkg.metadata.modificationsLog,
      validation: pkg.validation,
    };
  }

  get_skeleton(skeletonId: string): GeneratedSkeletonPackage {
    const id = SkeletonIdSchema.parse(skeletonId);
    return skeletonPipeline.getSkeleton(id);
  }

  get_bone_hierarchy(skeletonId: string, layer: 'animation' | 'anatomical' = 'animation') {
    const pkg = this.get_skeleton(skeletonId);
    return {
      skeleton_id: pkg.metadata.skeletonId,
      layer,
      hierarchy: layer === 'anatomical' ? pkg.anatomicalHierarchy : pkg.animationHierarchy,
      bone_mapping: pkg.boneMapping,
    };
  }

  get_bone_details(skeletonId: string, boneId: string, layer: 'animation' | 'anatomical' = 'animation') {
    const pkg = this.get_skeleton(skeletonId);
    const list = layer === 'anatomical' ? pkg.anatomicalBones : pkg.animationBones;
    const bone = list.find((b) => b.id === boneId);
    if (!bone) throw new Error(`Bone '${boneId}' not found in ${layer} skeleton '${skeletonId}'.`);
    return bone;
  }

  get_joint_details(skeletonId: string, jointId: string, layer: 'animation' | 'anatomical' = 'animation') {
    const pkg = this.get_skeleton(skeletonId);
    const list = layer === 'anatomical' ? pkg.anatomicalJoints : pkg.animationJoints;
    const joint = list.find((j) => j.id === jointId);
    if (!joint) throw new Error(`Joint '${jointId}' not found in ${layer} skeleton '${skeletonId}'.`);
    return joint;
  }

  get_joint_constraints(skeletonId: string, jointId: string, layer: 'animation' | 'anatomical' = 'animation') {
    const joint = this.get_joint_details(skeletonId, jointId, layer);
    return {
      joint_id: joint.id,
      joint_name: joint.name,
      category: joint.category,
      constraint_type: joint.constraintType,
      allowed_movements: joint.allowedMovements,
      rotation_axes: joint.rotationAxes,
      range_of_motion_deg: joint.rangeOfMotion,
      translation_limits: joint.translationLimits ?? null,
    };
  }

  modify_bone(rawParams: unknown) {
    const params = ModifyBoneRequestSchema.parse(rawParams);
    const pkg = this.get_skeleton(params.skeleton_id);
    const bones = params.skeleton_layer === 'anatomical' ? pkg.anatomicalBones : pkg.animationBones;
    const bone = bones.find((b) => b.id === params.bone_id);
    if (!bone) throw new Error(`Bone '${params.bone_id}' not found.`);

    if (params.head_offset_m) {
      bone.headPosition = vec3Add(bone.headPosition, params.head_offset_m);
    }
    if (params.tail_offset_m) {
      bone.tailPosition = vec3Add(bone.tailPosition, params.tail_offset_m);
    }
    if (params.is_deforming !== undefined) {
      bone.isDeforming = params.is_deforming;
    }

    boneOrientationEngine.resolveBoneTransforms(bones);
    pkg.validation = skeletonValidator.validate(pkg);
    pkg.metadata.modificationsLog.push(`Modified bone '${bone.id}' (${params.skeleton_layer}).`);

    return {
      skeleton_id: pkg.metadata.skeletonId,
      bone,
      validation: pkg.validation,
    };
  }

  modify_joint(rawParams: unknown) {
    const params = ModifyJointRequestSchema.parse(rawParams);
    const pkg = this.get_skeleton(params.skeleton_id);
    const joints = params.skeleton_layer === 'anatomical' ? pkg.anatomicalJoints : pkg.animationJoints;
    const joint = joints.find((j) => j.id === params.joint_id);
    if (!joint) throw new Error(`Joint '${params.joint_id}' not found.`);

    const layerLimit = joint.rangeOfMotion.characterRestricted[params.axis];
    if (!layerLimit) {
      throw new Error(`Joint '${joint.id}' does not configure rotation axis '${params.axis}'.`);
    }
    layerLimit.minDeg = params.min_deg;
    layerLimit.maxDeg = params.max_deg;
    if (params.rest_deg !== undefined) layerLimit.restDeg = params.rest_deg;

    const rotAxis = joint.rotationAxes.find((a) => a.axis === params.axis);
    if (rotAxis) {
      rotAxis.minDeg = params.min_deg;
      rotAxis.maxDeg = params.max_deg;
      if (params.rest_deg !== undefined) rotAxis.restDeg = params.rest_deg;
    }

    pkg.validation = skeletonValidator.validate(pkg);
    pkg.metadata.modificationsLog.push(
      `Modified joint '${joint.id}' axis ${params.axis} limits to [${params.min_deg}, ${params.max_deg}] deg.`
    );
    return {
      skeleton_id: pkg.metadata.skeletonId,
      joint,
      validation: pkg.validation,
    };
  }

  change_rest_pose(skeletonId: string, restPose: RestPoseType) {
    const id = SkeletonIdSchema.parse(skeletonId);
    const pose = RestPoseSchema.parse(restPose);
    const updated = skeletonPipeline.switchRestPose(id, pose);
    return {
      skeleton_id: updated.metadata.skeletonId,
      rest_pose: updated.metadata.restPose,
      validation: updated.validation,
    };
  }

  validate_skeleton(skeletonId: string) {
    const pkg = this.get_skeleton(skeletonId);
    pkg.validation = skeletonValidator.validate(pkg);
    return pkg.validation;
  }

  export_skeleton_glb(skeletonId: string, target: 'animation' | 'anatomical' = 'animation') {
    const pkg = this.get_skeleton(skeletonId);
    const bundle = skeletonExporter.buildGltfBundle(pkg, target);
    return {
      skeleton_id: pkg.metadata.skeletonId,
      format: 'glb',
      target,
      byte_length: bundle.glbBuffer.byteLength,
      base64: Buffer.from(bundle.glbBuffer).toString('base64'),
    };
  }

  export_skeleton_gltf(skeletonId: string, target: 'animation' | 'anatomical' = 'animation') {
    const pkg = this.get_skeleton(skeletonId);
    const bundle = skeletonExporter.buildGltfBundle(pkg, target);
    return {
      skeleton_id: pkg.metadata.skeletonId,
      format: 'gltf',
      target,
      gltf: bundle.gltfJsonStandalone,
      bin_byte_length: bundle.binBuffer.byteLength,
    };
  }

  export_skeleton_json(skeletonId: string) {
    const pkg = this.get_skeleton(skeletonId);
    return JSON.parse(skeletonExporter.exportJSON(pkg));
  }

  get_skeleton_job_status(jobId: string) {
    const id = JobIdSchema.parse(jobId);
    return skeletonPipeline.getJob(id);
  }

  retrieve_skeleton_asset(jobIdOrSkeletonId: string) {
    if (jobIdOrSkeletonId.startsWith('job_')) {
      const job = this.get_skeleton_job_status(jobIdOrSkeletonId);
      if (job.status !== 'completed' || !job.skeletonId) {
        return { ready: false, job };
      }
      const pkg = this.get_skeleton(job.skeletonId);
      return {
        ready: true,
        job,
        skeleton: pkg.metadata,
        validation: pkg.validation,
        export_urls: {
          glb: `/api/skeleton/${pkg.metadata.skeletonId}/export?format=glb`,
          gltf: `/api/skeleton/${pkg.metadata.skeletonId}/export?format=gltf`,
          json: `/api/skeleton/${pkg.metadata.skeletonId}/export?format=json`,
        },
      };
    }
    const pkg = this.get_skeleton(jobIdOrSkeletonId);
    return {
      ready: true,
      skeleton: pkg.metadata,
      validation: pkg.validation,
      export_urls: {
        glb: `/api/skeleton/${pkg.metadata.skeletonId}/export?format=glb`,
        gltf: `/api/skeleton/${pkg.metadata.skeletonId}/export?format=gltf`,
        json: `/api/skeleton/${pkg.metadata.skeletonId}/export?format=json`,
      },
    };
  }
}

export const mcpToolAPI = new MCPToolAPI();
