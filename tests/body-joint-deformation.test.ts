import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { BoneRecord } from '../src/engine/types';
import type { GeneratedBodyMesh } from '../src/engine/body/bodyTypes';
import { BodySkinningEngine } from '../src/engine/body/BodySkinningEngine';
import { BodySkinRigBuilder } from '../src/engine/body/BodySkinRigBuilder';

function makeBone(
  id: string,
  parentId: string | null,
  head: [number, number, number],
  tail: [number, number, number],
  deforming = true,
): BoneRecord {
  return {
    id, name: id, parentId, headPosition: head, tailPosition: tail,
    isDeforming: deforming,
  } as BoneRecord;
}

const rigBones = [
  makeBone('root', null, [0, 0, 0], [0, 0.1, 0], false),
  makeBone('pelvis', 'root', [0, 0.9, 0], [0, 1.02, 0]),
  makeBone('spine_01', 'pelvis', [0, 1.02, 0], [0, 1.2, 0]),
  makeBone('chest', 'spine_01', [0, 1.2, 0], [0, 1.45, 0]),
  makeBone('upper_arm_l', 'chest', [0.2, 1.4, 0], [0.48, 1.2, 0]),
  makeBone('forearm_l', 'upper_arm_l', [0.48, 1.2, 0], [0.7, 1.0, 0]),
  makeBone('hand_l', 'forearm_l', [0.7, 1.0, 0], [0.8, 0.9, 0]),
  makeBone('thigh_l', 'pelvis', [0.1, 0.9, 0], [0.1, 0.5, 0]),
  makeBone('shin_l', 'thigh_l', [0.1, 0.5, 0], [0.1, 0.1, 0]),
  makeBone('foot_l', 'shin_l', [0.1, 0.1, 0], [0.1, 0.1, 0.2]),
];

function meshFixture(): GeneratedBodyMesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const bone of rigBones.filter((item) => item.isDeforming)) {
    const center = [
      (bone.headPosition[0] + bone.tailPosition[0]) * 0.5,
      (bone.headPosition[1] + bone.tailPosition[1]) * 0.5,
      (bone.headPosition[2] + bone.tailPosition[2]) * 0.5,
    ];
    const base = positions.length / 3;
    positions.push(
      center[0] + 0.025, center[1], center[2],
      center[0], center[1], center[2] + 0.025,
      center[0] - 0.02, center[1] + 0.01, center[2] - 0.02,
    );
    normals.push(0, 0, 1, 0, 0, 1, 0, 0, 1);
    uvs.push(0, 0, 1, 0, 0, 1);
    indices.push(base, base + 1, base + 2);
  }
  return {
    vertexCount: positions.length / 3,
    triangleCount: indices.length / 3,
    materialSlots: ['skin'],
    primitives: [{ positions, normals, uvs, indices, materialIndex: 0, regionName: 'joint_deformation_fixture' }],
    boundingCenter: [0, 0.8, 0],
    boundingSize: [1, 1, 1],
  };
}

function createSkinnedFixture() {
  const mesh = new BodySkinningEngine().bind(meshFixture(), rigBones);
  const rig = new BodySkinRigBuilder().build(rigBones, mesh.jointNames);
  const geometry = new THREE.BufferGeometry();
  const primitive = mesh.primitives[0];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(primitive.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(primitive.normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(primitive.uvs, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(mesh.joints0, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(mesh.weights0, 4));
  geometry.setIndex(primitive.indices);

  const nodes = rig.nodes.map((node) => {
    const bone = new THREE.Bone();
    bone.name = node.name;
    bone.position.fromArray(node.translation);
    bone.quaternion.fromArray(node.rotation);
    bone.scale.fromArray(node.scale);
    return bone;
  });
  rig.nodes.forEach((node, index) => {
    if (node.parentIndex === null) return;
    nodes[node.parentIndex].add(nodes[index]);
  });
  const root = nodes[rig.skeletonRootNodeIndex!];
  const scene = new THREE.Group();
  scene.add(root);
  const joints = rig.jointNodeIndices.map((index) => nodes[index]);
  const inverseBinds = rig.inverseBindMatrices.map((matrix) => new THREE.Matrix4().fromArray(matrix));
  const skeleton = new THREE.Skeleton(joints, inverseBinds);
  const skinned = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  skinned.bind(skeleton, new THREE.Matrix4());
  scene.add(skinned);
  scene.updateMatrixWorld(true);
  skeleton.update();
  return { mesh, nodes, scene, skeleton, skinned };
}

describe('Body joint deformation coverage', () => {
  it.each(['upper_arm_l', 'forearm_l', 'hand_l', 'thigh_l', 'shin_l', 'foot_l'])(
    'deforms finite weighted vertices when %s rotates',
    (jointName) => {
      const { mesh, nodes, scene, skeleton, skinned } = createSkinnedFixture();
      const jointIndex = mesh.jointNames.indexOf(jointName);
      expect(jointIndex).toBeGreaterThanOrEqual(0);

      let sampleVertex = -1;
      let strongestWeight = 0;
      for (let vertex = 0; vertex < mesh.vertexCount; vertex++) {
        for (let influence = 0; influence < 4; influence++) {
          const index = vertex * 4 + influence;
          if (mesh.joints0[index] === jointIndex && mesh.weights0[index] > strongestWeight) {
            strongestWeight = mesh.weights0[index];
            sampleVertex = vertex;
          }
        }
      }
      expect(sampleVertex).toBeGreaterThanOrEqual(0);
      expect(strongestWeight).toBeGreaterThan(0.05);

      const position = skinned.geometry.getAttribute('position');
      const bindVertex = new THREE.Vector3().fromBufferAttribute(position, sampleVertex);
      const before = skinned.applyBoneTransform(sampleVertex, bindVertex.clone());
      nodes[rigBones.findIndex((bone) => bone.name === jointName)].rotation.z += 0.28;
      scene.updateMatrixWorld(true);
      skeleton.update();
      const after = skinned.applyBoneTransform(sampleVertex, bindVertex.clone());

      expect(after.toArray().every(Number.isFinite)).toBe(true);
      expect(after.distanceTo(before)).toBeGreaterThan(1e-4);
      position.setXYZ(sampleVertex, after.x, after.y, after.z);
    },
  );
});
