import { describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { skeletonPipeline } from '../src/engine/SkeletonPipeline';
import { bodyGenerationService } from '../src/engine/body/BodyGenerationService';
import { BodyMeshExporter } from '../src/engine/body/BodyMeshExporter';

describe('End-to-end generated skinned character', () => {
  it('generates a skeleton-anchored body and exports it as a loadable skinned GLB', async () => {
    const skeleton = skeletonPipeline.generateSkeleton({
      template: 'adult_neutral',
      character: { age: 30, height_cm: 175, sex_profile: 'masculine', build: 'average' },
      options: { rest_pose: 'A_POSE', include_fingers: true, include_toes: true },
    });

    const body = bodyGenerationService.generateBody({
      skeleton_id: skeleton.metadata.skeletonId,
      template_id: 'adult_male',
      height_cm: 175,
    });

    expect(body.skeletonId).toBe(skeleton.metadata.skeletonId);
    expect(body.skinRig.nodes).toHaveLength(skeleton.animationBones.length);
    expect(body.meshData.jointNames).toHaveLength(skeleton.animationBones.filter((bone) => bone.isDeforming).length);
    expect(body.meshData.primitives).toHaveLength(1);
    expect(body.meshData.primitives[0].regionName).toBe('continuous_body_surface');
    expect(body.meshData.joints0).toHaveLength(body.meshStatistics.vertexCount * 4);
    expect(body.meshData.weights0).toHaveLength(body.meshStatistics.vertexCount * 4);
    expect(body.skeletonFitValidation.jointCoverageScore).toBeGreaterThanOrEqual(0);
    expect(body.skeletonFitValidation.jointCoverageScore).toBeLessThanOrEqual(1);
    expect(body.generationStatus).not.toBe('failed');

    const buffer = new BodyMeshExporter().buildBodyGlbBuffer(body);
    const gltf = await new Promise<any>((resolve, reject) => {
      new GLTFLoader().parse(buffer, '', resolve, reject);
    });
    let loaded: any = null;
    gltf.scene.traverse((object: any) => {
      if (object.isSkinnedMesh) loaded = object;
    });
    expect(loaded).not.toBeNull();
    expect(loaded.skeleton.bones).toHaveLength(body.meshData.jointNames.length);
    expect(loaded.geometry.getAttribute('skinIndex').count).toBe(body.meshStatistics.vertexCount);
    expect(loaded.geometry.getAttribute('skinWeight').count).toBe(body.meshStatistics.vertexCount);
  }, 30000);
});
