import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { BoneRecord } from '../src/engine/types';
import { BodySkinRigBuilder } from '../src/engine/body/BodySkinRigBuilder';

function bone(id: string, parentId: string | null, head: [number, number, number], tail: [number, number, number]): BoneRecord {
  return {
    id,
    name: id,
    parentId,
    headPosition: head,
    tailPosition: tail,
    isDeforming: id !== 'root',
  } as BoneRecord;
}

describe('BodySkinRigBuilder', () => {
  it('derives local bone transforms and inverse binds from actual world-space segments', () => {
    const bones = [
      bone('root', null, [0, 0, 0], [0, 0.1, 0]),
      bone('upper_arm_l', 'root', [0.1, 1, 0], [0.8, 1, 0]),
      bone('forearm_l', 'upper_arm_l', [0.8, 1, 0], [1.35, 1.15, 0.05]),
    ];
    const rig = new BodySkinRigBuilder().build(bones, ['upper_arm_l', 'forearm_l']);

    expect(rig.nodes).toHaveLength(3);
    expect(rig.nodes[0].parentIndex).toBeNull();
    expect(rig.nodes[1].parentIndex).toBe(0);
    expect(rig.nodes[2].parentIndex).toBe(1);
    expect(rig.jointNodeIndices).toEqual([1, 2]);
    expect(rig.skeletonRootNodeIndex).toBe(0);

    const objects = rig.nodes.map((node) => {
      const object = new THREE.Object3D();
      object.position.fromArray(node.translation);
      object.quaternion.fromArray(node.rotation);
      object.scale.fromArray(node.scale);
      return object;
    });
    rig.nodes.forEach((node, index) => {
      if (node.parentIndex === null) return;
      objects[node.parentIndex].add(objects[index]);
    });
    const scene = new THREE.Scene();
    scene.add(objects[0]);
    scene.updateMatrixWorld(true);

    bones.slice(1).forEach((sourceBone, index) => {
      const nodeIndex = rig.jointNodeIndices[index];
      const jointWorld = objects[nodeIndex].matrixWorld;
      const inverseBind = new THREE.Matrix4().fromArray(rig.inverseBindMatrices[index]);
      const bindIdentity = jointWorld.clone().multiply(inverseBind);
      expect(bindIdentity.elements.every(Number.isFinite)).toBe(true);
      expect(bindIdentity.elements).toEqual(expect.arrayContaining([
        expect.closeTo(1, 5), expect.closeTo(0, 5), expect.closeTo(0, 5), expect.closeTo(0, 5),
      ]));
      const head = new THREE.Vector3(...sourceBone.headPosition).applyMatrix4(inverseBind);
      expect(head.length()).toBeLessThan(1e-5);
      const tail = new THREE.Vector3(...sourceBone.tailPosition).applyMatrix4(inverseBind);
      expect(tail.distanceTo(new THREE.Vector3(0, sourceBone.length, 0))).toBeLessThan(0.02);
    });
  });

  it('rejects missing joints and disconnected multi-root rigs', () => {
    const bones = [bone('root', null, [0, 0, 0], [0, 1, 0])];
    expect(() => new BodySkinRigBuilder().build(bones, ['missing'])).toThrow(/missing/);
    expect(() => new BodySkinRigBuilder().build([
      ...bones,
      bone('second_root', null, [0, 0, 0], [1, 0, 0]),
    ], [])).toThrow(/exactly one root/);
  });
});
