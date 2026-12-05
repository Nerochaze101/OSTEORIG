/**
 * BodyGenerationService: orchestrates body generation, skin binding, rig serialization, and validation.
 */

import { skeletonPipeline } from '../SkeletonPipeline';
import type { GeneratedBodyPackage } from './bodyTypes';
import type { GenerateBodyRequest } from './BodyParameterEngine';
import { bodyTemplateManager } from './BodyTemplateManager';
import { bodyParameterEngine } from './BodyParameterEngine';
import { bodyProportionEngine } from './BodyProportionEngine';
import { bodyGeometryGenerator } from './BodyGeometryGenerator';
import { bodySkinningEngine } from './BodySkinningEngine';
import { bodySkinRigBuilder } from './BodySkinRigBuilder';
import { bodySkeletonFittingEngine, bodyTopologyValidator } from './BodySkeletonFittingEngine';

export class BodyGenerationService {
  private bodies = new Map<string, GeneratedBodyPackage>();

  generateBody(req: GenerateBodyRequest): GeneratedBodyPackage {
    const skeleton = skeletonPipeline.getSkeleton(req.skeleton_id);
    const { template, params } = bodyParameterEngine.buildParameters(req);
    bodyProportionEngine.calculateProportions(params);

    const surfaceMesh = bodyGeometryGenerator.generateMesh(params, 'standard', skeleton.animationBones);
    const mesh = bodySkinningEngine.bind(surfaceMesh, skeleton.animationBones);
    const { landmarkPositions, fitValidation } = bodySkeletonFittingEngine.fitBodyToSkeleton(skeleton, mesh);
    const skinRig = bodySkinRigBuilder.build(skeleton.animationBones, mesh.jointNames);
    const topologyValidation = bodyTopologyValidator.validateTopology(mesh);

    const bodyId = `body_${Math.random().toString(36).substring(2, 10)}`;
    const pkg: GeneratedBodyPackage = {
      bodyId,
      skeletonId: skeleton.metadata.skeletonId,
      templateId: template.id,
      generatorVersion: '1.2.0-skinned-rig-transforms',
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
      meshData: mesh,
      skinRig,
    };

    this.bodies.set(bodyId, pkg);
    return pkg;
  }

  getBody(bodyId: string): GeneratedBodyPackage {
    const body = this.bodies.get(bodyId);
    if (!body) throw new Error(`Body asset '${bodyId}' not found.`);
    return body;
  }

  listTemplates() {
    return bodyTemplateManager.listTemplates();
  }
}

export const bodyGenerationService = new BodyGenerationService();
