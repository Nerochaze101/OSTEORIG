import { describe, expect, it } from 'vitest';
import { BodySkinningEngine } from '../src/engine/body/BodySkinningEngine';
import type { BoneRecord } from '../src/engine/types';
import type { GeneratedBodyMesh } from '../src/engine/body/bodyTypes';

function bone(id: string, head: [number, number, number], tail: [number, number, number]): BoneRecord {
  return {
    id, name: id, anatomicalName: id, animationRigName: id, region: 'limb', side: 'centre',
    parentId: null, childIds: [], headPosition: head, tailPosition: tail,
    localPosition: head, worldPosition: head, localRotation: [0, 0, 0, 1],
    worldRotation: [0, 0, 0, 1], localEulerDeg: [0, 0, 0],
    length: Math.hypot(tail[0]-head[0], tail[1]-head[1], tail[2]-head[2]),
    direction: [0, 1, 0], orientation: {} as BoneRecord['orientation'],
    restTransform: [] as unknown as BoneRecord['restTransform'],
    isDeforming: true, isHelper: false, inAnimationSkeleton: true, inAnatomicalSkeleton: false,
    associatedJointIds: [], mappedBoneIds: [], validationStatus: 'valid',
  };
}

const mesh: GeneratedBodyMesh = {
  vertexCount: 2, triangleCount: 0, materialSlots: ['skin'], boundingCenter: [0, 0.5, 0],
  boundingSize: [1, 1, 1],
  primitives: [{
    regionName: 'test', materialIndex: 0,
    positions: [0, 0.5, 0, 0.2, 0.5, 0],
    normals: [0, 1, 0, 0, 1, 0], uvs: [0, 0, 1, 1], indices: [],
  }],
};

describe('BodySkinningEngine', () => {
  it('assigns four normalized influences to every vertex in stable bone order', () => {
    const result = new BodySkinningEngine().bind(mesh, [
      bone('spine', [0, 0, 0], [0, 1, 0]),
      bone('arm', [0.2, 0.4, 0], [0.2, 0.8, 0]),
      bone('leg', [0, 0, 0], [0, -1, 0]),
    ]);
    expect(result.joints0).toHaveLength(mesh.vertexCount * 4);
    expect(result.weights0).toHaveLength(mesh.vertexCount * 4);
    for (let i = 0; i < mesh.vertexCount; i++) {
      const weights = result.weights0.slice(i * 4, i * 4 + 4);
      expect(weights.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 5);
      expect(weights.every((value) => value >= 0 && Number.isFinite(value))).toBe(true);
    }
    expect(result.jointNames).toEqual(['spine', 'arm', 'leg']);
  });

  it('rejects a skeleton with no deforming bones', () => {
    expect(() => new BodySkinningEngine().bind(mesh, [ { ...bone('helper', [0,0,0], [0,1,0]), isDeforming: false } ])).toThrow(/no deforming bones/);
  });

  it('rejects non-finite mesh coordinates', () => {
    const invalid = { ...mesh, primitives: [{ ...mesh.primitives[0], positions: [NaN, 0, 0, 0, 0, 0] }] };
    expect(() => new BodySkinningEngine().bind(invalid, [bone('spine', [0,0,0], [0,1,0])])).toThrow(/non-finite/);
  });

  it('blends adjacent bones at a shared joint instead of creating a hard weight seam', () => {
    const jointMesh: GeneratedBodyMesh = {
      vertexCount: 1,
      triangleCount: 0,
      materialSlots: ['skin'],
      boundingCenter: [0, 1, 0],
      boundingSize: [0, 0, 0],
      primitives: [{
        regionName: 'joint_boundary',
        materialIndex: 0,
        positions: [0, 1, 0],
        normals: [0, 1, 0],
        uvs: [0, 0],
        indices: [],
      }],
    };
    const result = new BodySkinningEngine().bind(jointMesh, [
      bone('upper', [0, 0, 0], [0, 1, 0]),
      bone('lower', [0, 1, 0], [0, 2, 0]),
    ]);
    expect(result.weights0[0]).toBeCloseTo(0.5, 5);
    expect(result.weights0[1]).toBeCloseTo(0.5, 5);
    expect(result.weights0[2]).toBe(0);
    expect(result.weights0[3]).toBe(0);
  });

});
