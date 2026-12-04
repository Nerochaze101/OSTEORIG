/**
 * BodyGenerationService: orchestrates body generation, skin binding, rig serialization, and validation.
 */

import { skeletonPipeline } from '../SkeletonPipeline';
import type { Quat, Vec3 } from '../types';
import type { BodySkinRig, GeneratedBodyPackage } from './bodyTypes';
import type { GenerateBodyRequest } from './BodyParameterEngine';
import { bodyTemplateManager } from './BodyTemplateManager';
import { bodyParameterEngine } from './BodyParameterEngine';
import { bodyProportionEngine } from './BodyProportionEngine';
import { bodyGeometryGenerator } from './BodyGeometryGenerator';
import { bodySkinningEngine } from './BodySkinningEngine';
import { bodySkeletonFittingEngine, bodyTopologyValidator } from './BodySkeletonFittingEngine';

function inverseQuaternion(q: Quat): Quat {
  return [-q[0], -q[1], -q[2], q[3]];
}

function multiplyQuaternion(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

function rotateVector(q: Quat, vector: Vec3): Vec3 {
  const tx = 2 * (q[1] * vector[2] - q[2] * vector[1]);
  const ty = 2 * (q[2] * vector[0] - q[0] * vector[2]);
  const tz = 2 * (q[0] * vector[1] - q[1] * vector[0]);
  return [
    vector[0] + q[3] * tx + q[1] * tz - q[2] * ty,
    vector[1] + q[3] * ty + q[2] * tx - q[0] * tz,
    vector[2] + q[3] * tz + q[0] * ty - q[1] * tx,
  ];
}

function quaternionFromPositiveY(direction: Vec3): Quat {
  const length = Math.hypot(direction[0], direction[1], direction[2]);
  if (length < 1e-8) return [0, 0, 0, 1];
  const x = direction[0] / length;
  const y = direction[1] / length;
  const z = direction[2] / length;
  if (y < -0.999999) return [1, 0, 0, 0];
  const q: Quat = [z, 0, -x, 1 + y];
  const qLength = Math.hypot(q[0], q[1], q[2], q[3]);
  return [q[0] / qLength, q[1] / qLength, q[2] / qLength, q[3] / qLength];
}

function matrixFromRotationTranslation(rotation: Quat, translation: Vec3): number[] {
  const [x, y, z, w] = rotation;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    1 - (yy + zz), xy + wz, xz - wy, 0,
    xy - wz, 1 - (xx + zz), yz + wx, 0,
    xz + wy, yz - wx, 1 - (xx + yy), 0,
    translation[0], translation[1], translation[2], 1,
  ];
}

function buildBodySkinRig(
  animationBones: ReturnType<typeof skeletonPipeline.getSkeleton>['animationBones'],
  jointNames: string[],
): BodySkinRig {
  const boneIndexById = new Map(animationBones.map((bone, index) => [bone.id, index]));
  const boneIndexByName = new Map(animationBones.map((bone, index) => [bone.name, index]));
  const worldPoseById = new Map(animationBones.map((bone) => [
    bone.id,
    {
      position: bone.headPosition,
      rotation: quaternionFromPositiveY([
        bone.tailPosition[0] - bone.headPosition[0],
        bone.tailPosition[1] - bone.headPosition[1],
        bone.tailPosition[2] - bone.headPosition[2],
      ]),
    },
  ]));

  const nodes = animationBones.map((bone) => {
    const parentIndex = bone.parentId === null ? null : (boneIndexById.get(bone.parentId) ?? null);
    const worldPose = worldPoseById.get(bone.id)!;
    const parentBone = parentIndex === null ? null : animationBones[parentIndex];
    const parentPose = parentBone ? worldPoseById.get(parentBone.id)! : {
      position: [0, 0, 0] as Vec3,
      rotation: [0, 0, 0, 1] as Quat,
    };
    const parentInverse = inverseQuaternion(parentPose.rotation);
    const worldOffset: Vec3 = [
      worldPose.position[0] - parentPose.position[0],
      worldPose.position[1] - parentPose.position[1],
      worldPose.position[2] - parentPose.position[2],
    ];
    return {
      name: bone.name,
      parentIndex,
      translation: rotateVector(parentInverse, worldOffset),
      rotation: multiplyQuaternion(parentInverse, worldPose.rotation),
      scale: [1, 1, 1] as Vec3,
    };
  });

  const jointNodeIndices = jointNames.map((jointName) => {
    const index = boneIndexByName.get(jointName);
    if (index === undefined || !animationBones[index].isDeforming) {
      throw new Error(`Skin joint '${jointName}' is missing from the deforming animation skeleton.`);
    }
    return index;
  });

  const inverseBindMatrices = jointNames.map((jointName) => {
    const index = boneIndexByName.get(jointName);
    if (index === undefined) throw new Error(`Skin joint '${jointName}' is missing from the animation skeleton.`);
    const bone = animationBones[index];
    const worldPose = worldPoseById.get(bone.id)!;
    const inverseRotation = inverseQuaternion(worldPose.rotation);
    const inverseTranslation = rotateVector(inverseRotation, [
      -worldPose.position[0],
      -worldPose.position[1],
      -worldPose.position[2],
    ]);
    return matrixFromRotationTranslation(inverseRotation, inverseTranslation);
  });

  const roots = nodes
    .map((node, index) => ({ node, index }))
    .filter(({ node }) => node.parentIndex === null);
  return {
    nodes,
    jointNodeIndices,
    inverseBindMatrices,
    skeletonRootNodeIndex: roots.length === 1 ? roots[0].index : null,
  };
}

export class BodyGenerationService {
  private bodies = new Map<string, GeneratedBodyPackage>();

  generateBody(req: GenerateBodyRequest): GeneratedBodyPackage {
    const skeleton = skeletonPipeline.getSkeleton(req.skeleton_id);
    const { template, params } = bodyParameterEngine.buildParameters(req);
    bodyProportionEngine.calculateProportions(params);

    const surfaceMesh = bodyGeometryGenerator.generateMesh(params, 'standard');
    const mesh = bodySkinningEngine.bind(surfaceMesh, skeleton.animationBones);
    const { landmarkPositions, fitValidation } = bodySkeletonFittingEngine.fitBodyToSkeleton(skeleton, mesh);
    const skinRig = buildBodySkinRig(skeleton.animationBones, mesh.jointNames);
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
