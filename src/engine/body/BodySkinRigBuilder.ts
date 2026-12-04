/**
 * BodySkinRigBuilder
 *
 * Converts the skeleton's world-space head/tail segments into a real glTF
 * node hierarchy. The skeleton generator's localPosition/localRotation and
 * restTransform are placeholders in its current output, so they must not be
 * trusted as bind-pose matrices.
 */

import * as THREE from 'three';
import type { BoneRecord } from '../types';
import type { BodySkinRig } from './bodyTypes';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const WORLD_FORWARD = new THREE.Vector3(0, 0, 1);

function boneWorldQuaternion(bone: BoneRecord): THREE.Quaternion {
  const y = new THREE.Vector3(
    bone.tailPosition[0] - bone.headPosition[0],
    bone.tailPosition[1] - bone.headPosition[1],
    bone.tailPosition[2] - bone.headPosition[2],
  );
  if (y.lengthSq() < 1e-10) {
    throw new Error(`Cannot build skin rig: bone '${bone.name}' has zero length.`);
  }
  y.normalize();

  // Keep the local +Z axis as close as possible to world forward while
  // remaining perpendicular to the bone direction. This avoids arbitrary
  // roll flips when a bone is nearly vertical.
  const z = WORLD_FORWARD.clone().addScaledVector(y, -WORLD_FORWARD.dot(y));
  if (z.lengthSq() < 1e-8) {
    z.copy(new THREE.Vector3(1, 0, 0)).addScaledVector(y, -y.x);
  }
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  z.crossVectors(x, y).normalize();

  const basis = new THREE.Matrix4().makeBasis(x, y, z);
  return new THREE.Quaternion().setFromRotationMatrix(basis).normalize();
}

export class BodySkinRigBuilder {
  build(animationBones: BoneRecord[], jointNames: string[]): BodySkinRig {
    if (animationBones.length === 0) {
      throw new Error('Cannot build skin rig: animation skeleton has no bones.');
    }

    const indexById = new Map(animationBones.map((bone, index) => [bone.id, index]));
    const worldMatrices = animationBones.map((bone) => {
      const position = new THREE.Vector3(...bone.headPosition);
      const rotation = boneWorldQuaternion(bone);
      return new THREE.Matrix4().compose(position, rotation, new THREE.Vector3(1, 1, 1));
    });

    const nodes = animationBones.map((bone, index) => {
      const parentIndex = bone.parentId === null ? null : (indexById.get(bone.parentId) ?? null);
      if (parentIndex === index) {
        throw new Error(`Cannot build skin rig: bone '${bone.name}' is its own parent.`);
      }
      const localMatrix = parentIndex === null
        ? worldMatrices[index].clone()
        : worldMatrices[parentIndex].clone().invert().multiply(worldMatrices[index]);
      const position = new THREE.Vector3();
      const rotation = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      localMatrix.decompose(position, rotation, scale);
      return {
        name: bone.name,
        parentIndex,
        translation: [position.x, position.y, position.z] as [number, number, number],
        rotation: [rotation.x, rotation.y, rotation.z, rotation.w] as [number, number, number, number],
        scale: [scale.x, scale.y, scale.z] as [number, number, number],
      };
    });

    const indexByName = new Map(animationBones.map((bone, index) => [bone.name, index]));
    const jointNodeIndices = jointNames.map((name) => {
      const index = indexByName.get(name);
      if (index === undefined) {
        throw new Error(`Skin joint '${name}' is missing from the animation skeleton.`);
      }
      if (!animationBones[index].isDeforming) {
        throw new Error(`Skin joint '${name}' is not marked as deforming.`);
      }
      return index;
    });

    const inverseBindMatrices = jointNodeIndices.map((nodeIndex) => {
      const inverse = worldMatrices[nodeIndex].clone().invert();
      const values = inverse.toArray();
      if (values.length !== 16 || !values.every(Number.isFinite)) {
        throw new Error(`Skin joint '${animationBones[nodeIndex].name}' has an invalid inverse bind matrix.`);
      }
      return values;
    });

    const roots = animationBones
      .map((bone, index) => ({ bone, index }))
      .filter(({ bone }) => bone.parentId === null || !indexById.has(bone.parentId));
    if (roots.length !== 1) {
      throw new Error(`Skin rig requires exactly one root bone; found ${roots.length}.`);
    }

    return {
      nodes,
      jointNodeIndices,
      inverseBindMatrices,
      skeletonRootNodeIndex: roots[0].index,
    };
  }
}

export const bodySkinRigBuilder = new BodySkinRigBuilder();
