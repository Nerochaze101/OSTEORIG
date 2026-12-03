import { randomUUID } from 'node:crypto';
import { anatomicalSkeletonGenerator } from './AnatomicalSkeletonGenerator.ts';
import { animationRigBuilder } from './AnimationRigBuilder.ts';
import { boneHierarchyGenerator } from './BoneHierarchyGenerator.ts';
import { STANDARD_COORDINATE_CONVENTION } from './coordinates.ts';
import { jointGenerator } from './JointGenerator.ts';
import { restPoseGenerator } from './RestPoseGenerator.ts';
import { skeletalProportionEngine } from './SkeletalProportionEngine.ts';
import { skeletonExporter } from './SkeletonExporter.ts';
import { skeletonTemplateManager } from './SkeletonTemplateManager.ts';
import { skeletonValidator } from './SkeletonValidator.ts';
import type {
  AdaptSkeletonRequest,
  GeneratedSkeletonPackage,
  GenerateSkeletonRequest,
  GenerationJobRecord,
  GenerationOptionsInput,
  RestPoseType,
} from './types.ts';

const DEFAULT_OPTIONS: Required<GenerationOptionsInput> = {
  include_fingers: true,
  include_toes: true,
  include_facial_bones: false,
  include_detailed_spine: false,
  include_joint_constraints: true,
  rest_pose: 'A_POSE',
  export_formats: ['glb', 'gltf', 'json'],
  async: false,
};

/**
 * SkeletonPipeline executes the full 18-step skeleton generation & adaptation workflow
 * and manages generated skeletons and asynchronous generation jobs.
 */
export class SkeletonPipeline {
  private readonly skeletons = new Map<string, GeneratedSkeletonPackage>();
  private readonly jobs = new Map<string, GenerationJobRecord>();

  generateSkeleton(req: GenerateSkeletonRequest): GeneratedSkeletonPackage {
    const template = skeletonTemplateManager.selectTemplateForRequest(req);
    const options: Required<GenerationOptionsInput> = {
      ...DEFAULT_OPTIONS,
      rest_pose: template.defaultRestPose,
      ...(req.options ?? {}),
    };

    const { proportions, ageProfile, modificationsLog } =
      skeletalProportionEngine.computeProportions(template, req.character);

    const restPose: RestPoseType = options.rest_pose;
    const anatomicalBones = anatomicalSkeletonGenerator.generate(proportions, restPose);
    const animationBones = animationRigBuilder.build(proportions, restPose, options);

    const anatomicalJoints = jointGenerator.generateAnatomicalJoints(anatomicalBones, ageProfile);
    const animationJoints = jointGenerator.generateAnimationJoints(animationBones, ageProfile);

    const boneMapping = boneHierarchyGenerator.buildAnatomicalToAnimationMapping(
      anatomicalBones,
      animationBones
    );

    const anatomicalHierarchy = boneHierarchyGenerator.buildHierarchyTree(anatomicalBones);
    const animationHierarchy = boneHierarchyGenerator.buildHierarchyTree(animationBones);

    const skeletonId = `skel_${randomUUID().slice(0, 8)}`;
    const requestId = req.request_id ?? `req_${randomUUID().slice(0, 8)}`;

    const pkg: GeneratedSkeletonPackage = {
      metadata: {
        skeletonId,
        requestId,
        version: '1.0.0',
        generatedAt: new Date().toISOString(),
        skeletonType: req.skeleton_type ?? 'dual',
        templateId: template.id,
        templateName: template.name,
        characterSpec: req.character ?? {},
        options,
        restPose,
        coordinateConvention: STANDARD_COORDINATE_CONVENTION,
        proportions,
        ageProfile,
        modificationsLog: [
          `Selected base template '${template.id}' (${template.name}).`,
          ...modificationsLog,
          `Generated ${anatomicalBones.length} anatomical bones and ${animationBones.length} animation rig bones in ${restPose}.`,
        ],
        anatomicalBoneCount: anatomicalBones.length,
        animationBoneCount: animationBones.length,
        deformingBoneCount: animationBones.filter((b) => b.isDeforming).length,
        anatomicalJointCount: anatomicalJoints.length,
        animationJointCount: animationJoints.length,
      },
      anatomicalBones,
      animationBones,
      anatomicalJoints,
      animationJoints,
      boneMapping,
      anatomicalHierarchy,
      animationHierarchy,
      validation: {
        status: 'passed',
        validatedAt: new Date().toISOString(),
        totalChecks: 0,
        passedCount: 0,
        failedCount: 0,
        warningCount: 0,
        passedChecks: [],
        failedChecks: [],
        warnings: [],
        errorCodes: [],
        suggestedCorrections: [],
        automaticCorrections: [],
      },
    };

    pkg.validation = skeletonValidator.validate(pkg);
    this.skeletons.set(skeletonId, pkg);
    return pkg;
  }

  adaptSkeleton(req: AdaptSkeletonRequest): GeneratedSkeletonPackage {
    const source = this.getSkeleton(req.source_skeleton_id);
    const mergedCharacter = {
      ...source.metadata.characterSpec,
      ...(req.character ?? {}),
      proportions: {
        ...(source.metadata.characterSpec.proportions ?? {}),
        ...(req.character?.proportions ?? {}),
      },
      posture: {
        ...(source.metadata.characterSpec.posture ?? {}),
        ...(req.character?.posture ?? {}),
      },
      mobility: {
        ...(source.metadata.characterSpec.mobility ?? {}),
        ...(req.character?.mobility ?? {}),
      },
    };

    const adapted = this.generateSkeleton({
      request_id: req.request_id ?? `adapt_${source.metadata.requestId}`,
      skeleton_type: source.metadata.skeletonType,
      template: source.metadata.templateId,
      character: mergedCharacter,
      options: {
        ...source.metadata.options,
        ...(req.options ?? {}),
      },
    });

    adapted.metadata.modificationsLog.unshift(
      `Adapted from source skeleton '${source.metadata.skeletonId}'.`
    );
    return adapted;
  }

  switchRestPose(skeletonId: string, restPose: RestPoseType): GeneratedSkeletonPackage {
    const existing = this.getSkeleton(skeletonId);
    const updated = restPoseGenerator.applyRestPose(existing, restPose);
    updated.validation = skeletonValidator.validate(updated);
    this.skeletons.set(skeletonId, updated);
    return updated;
  }

  getSkeleton(skeletonId: string): GeneratedSkeletonPackage {
    const pkg = this.skeletons.get(skeletonId);
    if (!pkg) {
      throw new Error(`Skeleton '${skeletonId}' not found.`);
    }
    return pkg;
  }

  listSkeletonIds(): string[] {
    return Array.from(this.skeletons.keys());
  }

  enqueueAsyncGeneration(req: GenerateSkeletonRequest): GenerationJobRecord {
    const jobId = `job_${randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    const job: GenerationJobRecord = {
      jobId,
      requestId: req.request_id ?? `req_${randomUUID().slice(0, 8)}`,
      status: 'queued',
      progressPct: 0,
      stage: 'queued',
      createdAt: now,
      updatedAt: now,
    };
    this.jobs.set(jobId, job);

    // Execute cleanly on next microtask/timer so callers can poll job lifecycle
    setTimeout(() => {
      const current = this.jobs.get(jobId);
      if (!current || current.status === 'cancelled') return;

      try {
        current.status = 'running';
        current.progressPct = 35;
        current.stage = 'generating_bones_and_joints';
        current.updatedAt = new Date().toISOString();

        const pkg = this.generateSkeleton(req);

        // Verify export artifact generation during job completion
        skeletonExporter.buildGltfBundle(pkg, 'animation');

        const after = this.jobs.get(jobId);
        if (!after || after.status === 'cancelled') return;

        after.status = 'completed';
        after.progressPct = 100;
        after.stage = 'validated_and_exported';
        after.skeletonId = pkg.metadata.skeletonId;
        after.updatedAt = new Date().toISOString();
      } catch (err) {
        const failed = this.jobs.get(jobId);
        if (failed && failed.status !== 'cancelled') {
          failed.status = 'failed';
          failed.stage = 'error';
          failed.error = err instanceof Error ? err.message : String(err);
          failed.updatedAt = new Date().toISOString();
        }
      }
    }, 30);

    return job;
  }

  getJob(jobId: string): GenerationJobRecord {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error(`Job '${jobId}' not found.`);
    return job;
  }

  cancelJob(jobId: string): GenerationJobRecord {
    const job = this.getJob(jobId);
    if (job.status === 'completed' || job.status === 'failed') {
      return job;
    }
    job.status = 'cancelled';
    job.stage = 'cancelled_by_client';
    job.updatedAt = new Date().toISOString();
    return job;
  }
}

export const skeletonPipeline = new SkeletonPipeline();
