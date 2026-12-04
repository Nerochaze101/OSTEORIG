import { describe, expect, it } from 'vitest';
import { BodyMeshExporter } from '../src/engine/body/BodyMeshExporter';
import type { GeneratedBodyPackage } from '../src/engine/body/bodyTypes';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as THREE from 'three';

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function packageFixture(): GeneratedBodyPackage {
  return {
    bodyId: 'body_test',
    skeletonId: 'skeleton_test',
    templateId: 'neutral_base',
    generatorVersion: 'test',
    creationTimestamp: new Date(0).toISOString(),
    heightCm: 175,
    ageGroup: 'adult',
    bodyType: 'average',
    postureProfile: 'erect',
    bodyParameters: {} as GeneratedBodyPackage['bodyParameters'],
    regionalDimensions: {} as GeneratedBodyPackage['regionalDimensions'],
    landmarkPositions: {},
    meshStatistics: { vertexCount: 3, triangleCount: 1, materialSlots: 1, uvStatus: true },
    topologyValidation: {} as GeneratedBodyPackage['topologyValidation'],
    skeletonFitValidation: {} as GeneratedBodyPackage['skeletonFitValidation'],
    generationStatus: 'completed',
    meshData: {
      vertexCount: 3,
      triangleCount: 1,
      materialSlots: ['skin'],
      boundingCenter: [0, 0.5, 0],
      boundingSize: [1, 1, 1],
      primitives: [{
        regionName: 'test',
        materialIndex: 0,
        positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
        normals: [0, 0, 1, 0, 0, 1, 0, 0, 1],
        uvs: [0, 0, 1, 0, 0, 1],
        indices: [0, 1, 2],
      }],
      joints0: [0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      weights0: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      jointNames: ['root', 'arm'],
      skinningDiagnostics: {
        jointCount: 2, vertexCount: 3, zeroLengthBones: [], maxWeightSumError: 0, unweightedVertexCount: 0,
      },
    },
    skinRig: {
      nodes: [
        { name: 'root', parentIndex: null, translation: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] },
        { name: 'arm', parentIndex: 0, translation: [0.2, 0.5, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] },
      ],
      jointNodeIndices: [0, 1],
      inverseBindMatrices: [identity, [...identity.slice(0, 12), -0.2, -0.5, 0, 1]],
      skeletonRootNodeIndex: 0,
    },
  } as GeneratedBodyPackage;
}

function readGlbJson(buffer: ArrayBuffer): Record<string, any> {
  const view = new DataView(buffer);
  expect(view.getUint32(0, true)).toBe(0x46546c67);
  expect(view.getUint32(4, true)).toBe(2);
  expect(view.getUint32(8, true)).toBe(buffer.byteLength);
  const jsonLength = view.getUint32(12, true);
  expect(view.getUint32(16, true)).toBe(0x4e4f534a);
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)).trim());
}

describe('BodyMeshExporter skinned GLB', () => {
  it('writes JOINTS_0, WEIGHTS_0, a node hierarchy, and inverse bind matrices', () => {
    const buffer = new BodyMeshExporter().buildBodyGlbBuffer(packageFixture());
    const gltf = readGlbJson(buffer);
    const primitive = gltf.meshes[0].primitives[0];

    expect(primitive.attributes.JOINTS_0).toBe(3);
    expect(primitive.attributes.WEIGHTS_0).toBe(4);
    expect(gltf.accessors[3]).toMatchObject({ componentType: 5123, count: 3, type: 'VEC4' });
    expect(gltf.accessors[4]).toMatchObject({ componentType: 5126, count: 3, type: 'VEC4' });
    expect(gltf.skins[0].joints).toEqual([1, 2]);
    expect(gltf.skins[0].inverseBindMatrices).toBe(6);
    expect(gltf.nodes[2].children).toBeUndefined();
    expect(gltf.nodes[2].translation).toEqual([0.2, 0.5, 0]);
    expect(gltf.scenes[0].nodes).toEqual([0, 1]);
  });

  it('round-trips the exported GLB through Three.js GLTFLoader as a SkinnedMesh', async () => {
    const buffer = new BodyMeshExporter().buildBodyGlbBuffer(packageFixture());
    const gltf = await new Promise<any>((resolve, reject) => {
      new GLTFLoader().parse(buffer, '', resolve, reject);
    });
    let loadedMesh: any = null;
    gltf.scene.traverse((object: any) => {
      if (object.isSkinnedMesh) loadedMesh = object;
    });
    expect(loadedMesh).not.toBeNull();
    expect(loadedMesh.skeleton.bones).toHaveLength(2);
    expect(loadedMesh.geometry.getAttribute('skinIndex').count).toBe(3);
    expect(loadedMesh.geometry.getAttribute('skinWeight').count).toBe(3);

    // Vertex 1 is fully weighted to the child joint. It must follow that joint's rotation.
    gltf.scene.updateMatrixWorld(true);
    const bindPoseVertex = loadedMesh.applyBoneTransform(1, new THREE.Vector3(1, 0, 0).clone());
    expect(bindPoseVertex.distanceTo(new THREE.Vector3(1, 0, 0))).toBeLessThan(1e-5);
    loadedMesh.skeleton.bones[1].rotation.z = Math.PI / 2;
    gltf.scene.updateMatrixWorld(true);
    loadedMesh.skeleton.update();
    const deformedVertex = loadedMesh.applyBoneTransform(1, new THREE.Vector3(1, 0, 0).clone());
    expect(deformedVertex.distanceTo(new THREE.Vector3(0.7, 1.3, 0))).toBeLessThan(1e-4);
  });

  it('rejects mismatched vertex skin attributes rather than emitting a corrupt GLB', () => {
    const pkg = packageFixture();
    pkg.meshData.weights0 = [1, 0, 0, 0];
    expect(() => new BodyMeshExporter().buildBodyGlbBuffer(pkg)).toThrow(/attribute counts do not match/);
  });
});
