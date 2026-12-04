/**
 * BodyGenerationService: Orchestrates the entire human body generation pipeline, fitting, and validation.
 */

import { skeletonPipeline } from '../SkeletonPipeline';
import type { BodySkinRig, GeneratedBodyPackage } from './bodyTypes';
import type { GenerateBodyRequest } from './BodyParameterEngine';
import { bodyTemplateManager } from './BodyTemplateManager';
import { bodyParameterEngine } from './BodyParameterEngine';
import { bodyProportionEngine } from './BodyProportionEngine';
import { bodyGeometryGenerator } from './BodyGeometryGenerator';
import { bodySkinningEngine } from './BodySkinningEngine';
import { bodySkeletonFittingEngine, bodyTopologyValidator } from './BodySkeletonFittingEngine';

export class BodyGenerationService {
  private bodies = new Map<string, GeneratedBodyPackage>();

  generateBody(req: GenerateBodyRequest): GeneratedBodyPackage {
    const skeleton = skeletonPipeline.getSkeleton(req.skeleton_id);
    const { template, params } = bodyParameterEngine.buildParameters(req);
    bodyProportionEngine.calculateProportions(params);

    const surfaceMesh = bodyGeometryGenerator.generateMesh(params, 'standard');
    const mesh = bodySkinningEngine.bind(surfaceMesh, skeleton.animationBones);
    const { landmarkPositions, fitValidation } = bodySkeletonFittingEngine.fitBodyToSkeleton(skeleton, mesh);

    // Preserve the exact rig hierarchy and inverse bind matrices needed by glTF skin export.
    const animationBones = skeleton.animationBones;
    const boneIndexById = new Map(animationBones.map((bone, index) => [bone.id, index]));
    const skinRig: BodySkinRig = {
      nodes: animationBones.map((bone) => ({
        name: bone.name,
        parentIndex: bone.parentId === null ? null : (boneIndexById.get(bone.parentId) ?? null),
        translation: bone.localPosition,
        rotation: bone.localRotation,
        scale: [1, 1, 1],
      })),
      jointNodeIndices: mesh.jointNames.map((jointName) => {
        const index = animationBones.findIndex((bone) => bone.name === jointName && bone.isDeforming);
        if (index < 0) throw new Error(`Skin joint '${jointName}' is missing from the animation skeleton.`);
        return index;
      }),
      inverseBindMatrices: mesh.jointNames.map((jointName) => {
        const bone = animationBones.find((item) => item.name === jointName && item.isDeforming);
        const matrix = bone?.restTransform.inverseBindMatrix;
        if (!matrix || matrix.length !== 16 || !matrix.every(Number.isFinite)) {
          throw new Error(`Skin joint '${jointName}' has an invalid inverse bind matrix.`);
        }
        return matrix;
      }),
      skeletonRootNodeIndex: (() => {
        const roots = animationBones
          .map((bone, index) => ({ bone, index }))
          .filter(({ bone }) => bone.parentId === null || !boneIndexById.has(bone.parentId));
        return roots.length === 1 ? roots[0].index : null;
      })(),
    };
    const topologyValidation = bodyTopologyValidator.validateTopology(mesh);

    const bodyId = `body_${Math.random().toString(36).substring(2, 10)}`;
    const pkg: GeneratedBodyPackage = {
      bodyId,
      skeletonId: skeleton.metadata.skeletonId,
      templateId: template.id,
      generatorVersion: '1.1.0-skinning-foundation',
      creationTimestamp: new Date().toISOString(),
      heightCm: params.heightCm,
      ageGroup: params.ageGroup,
      bodyType: params.bodyType,
      postureProfile: params.postureProfile.type,
      bodyParameters: params,
      regionalDimensions: params.regions,
      landmarkPositions,
      meshStatistics: {
        vertexCount: mesh.vertexCount,
        triangleCount: mesh.triangleCount,
        materialSlots: mesh.materialSlots.length,
        uvStatus: true,
      },
      topologyValidation,
      skeletonFitValidation: fitValidation,
      generationStatus: topologyValidation.status === 'failed' ? 'failed' : fitValidation.status === 'aligned' ? 'completed' : 'fitting_warning',
      meshData: mesh,\n      skinRig,
    };

    this.bodies.set(bodyId, pkg);
    return pkg;
  }

  getBody(bodyId: string): GeneratedBodyPackage {
    const body = this.bodies.get(bodyId);
    if (!body) {
      throw new Error(`Body asset '${bodyId}' not found.`);
    }
    return body;
  }

  listTemplates() {
    return bodyTemplateManager.listTemplates();
  }
}

export const bodyGenerationService = new BodyGenerationService();
