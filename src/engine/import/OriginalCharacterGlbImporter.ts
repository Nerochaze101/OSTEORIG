import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface OriginalCharacterMeshReport {
  name: string;
  vertexCount: number;
  triangleCount: number;
  jointCount: number;
  hasSkinIndices: boolean;
  hasSkinWeights: boolean;
  maxWeightSumError: number;
  invalidJointIndexCount: number;
  zeroWeightedVertexCount: number;
}

export interface OriginalCharacterInspection {
  meshCount: number;
  skinnedMeshCount: number;
  totalVertices: number;
  totalTriangles: number;
  uniqueJointCount: number;
  jointNames: string[];
  duplicateJointNames: string[];
  missingSkinAttributeMeshes: string[];
  invalidTransformNodes: string[];
  meshes: OriginalCharacterMeshReport[];
  status: 'ready_for_pose_tests' | 'needs_attention' | 'not_skinned';
}

export interface ImportedOriginalCharacter {
  scene: THREE.Group;
  inspection: OriginalCharacterInspection;
}

/**
 * Inspects an existing GLB without regenerating or modifying its geometry,
 * materials, skeleton, bind pose, or skin weights.
 */
export function inspectOriginalCharacterScene(root: THREE.Object3D): OriginalCharacterInspection {
  const meshes: OriginalCharacterMeshReport[] = [];
  const jointNames: string[] = [];
  const invalidTransformNodes: string[] = [];
  const missingSkinAttributeMeshes: string[] = [];
  let meshCount = 0;
  let totalVertices = 0;
  let totalTriangles = 0;

  root.updateMatrixWorld(true);

  root.traverse((object) => {
    if (!object.name && (
      !Number.isFinite(object.position.x) ||
      !Number.isFinite(object.position.y) ||
      !Number.isFinite(object.position.z) ||
      !Number.isFinite(object.quaternion.x) ||
      !Number.isFinite(object.quaternion.y) ||
      !Number.isFinite(object.quaternion.z) ||
      !Number.isFinite(object.quaternion.w)
    )) {
      invalidTransformNodes.push(object.uuid);
    } else if (
      !Number.isFinite(object.position.x) ||
      !Number.isFinite(object.position.y) ||
      !Number.isFinite(object.position.z) ||
      !Number.isFinite(object.quaternion.x) ||
      !Number.isFinite(object.quaternion.y) ||
      !Number.isFinite(object.quaternion.z) ||
      !Number.isFinite(object.quaternion.w)
    ) {
      invalidTransformNodes.push(object.name);
    }

    if (!(object instanceof THREE.Mesh)) return;
    meshCount++;

    const geometry = object.geometry;
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const vertexCount = position?.count ?? 0;
    const triangleCount = index ? Math.floor(index.count / 3) : Math.floor(vertexCount / 3);
    totalVertices += vertexCount;
    totalTriangles += triangleCount;

    if (!(object instanceof THREE.SkinnedMesh)) return;

    const skinIndex = geometry.getAttribute('skinIndex');
    const skinWeight = geometry.getAttribute('skinWeight');
    const skeleton = object.skeleton;
    const localNames = skeleton.bones.map((bone) => bone.name || bone.uuid);
    jointNames.push(...localNames);

    let maxWeightSumError = 0;
    let invalidJointIndexCount = 0;
    let zeroWeightedVertexCount = 0;

    if (!skinIndex || !skinWeight || skinIndex.itemSize < 4 || skinWeight.itemSize < 4) {
      missingSkinAttributeMeshes.push(object.name || object.uuid);
    } else {
      for (let vertex = 0; vertex < vertexCount; vertex++) {
        let sum = 0;
        for (let influence = 0; influence < 4; influence++) {
          const joint = skinIndex.getComponent(vertex, influence);
          const weight = skinWeight.getComponent(vertex, influence);
          if (!Number.isFinite(joint) || joint < 0 || joint >= skeleton.bones.length) {
            invalidJointIndexCount++;
          }
          if (!Number.isFinite(weight) || weight < 0) {
            invalidJointIndexCount++;
          }
          sum += Number.isFinite(weight) ? weight : 0;
        }
        if (sum <= 1e-8) zeroWeightedVertexCount++;
        maxWeightSumError = Math.max(maxWeightSumError, Math.abs(sum - 1));
      }
    }

    meshes.push({
      name: object.name || object.uuid,
      vertexCount,
      triangleCount,
      jointCount: skeleton.bones.length,
      hasSkinIndices: Boolean(skinIndex && skinIndex.itemSize >= 4),
      hasSkinWeights: Boolean(skinWeight && skinWeight.itemSize >= 4),
      maxWeightSumError,
      invalidJointIndexCount,
      zeroWeightedVertexCount,
    });
  });

  const uniqueJointNames = [...new Set(jointNames)];
  const duplicateJointNames = jointNames.filter((name, index) => jointNames.indexOf(name) !== index);
  const skinnedMeshCount = meshes.length;
  const hasSkinDataErrors = meshes.some((mesh) =>
    !mesh.hasSkinIndices ||
    !mesh.hasSkinWeights ||
    mesh.invalidJointIndexCount > 0 ||
    mesh.zeroWeightedVertexCount > 0 ||
    mesh.maxWeightSumError > 0.02
  );

  return {
    meshCount,
    skinnedMeshCount,
    totalVertices,
    totalTriangles,
    uniqueJointCount: uniqueJointNames.length,
    jointNames: uniqueJointNames,
    duplicateJointNames: [...new Set(duplicateJointNames)],
    missingSkinAttributeMeshes,
    invalidTransformNodes,
    meshes,
    status: skinnedMeshCount === 0
      ? 'not_skinned'
      : hasSkinDataErrors || invalidTransformNodes.length > 0
        ? 'needs_attention'
        : 'ready_for_pose_tests',
  };
}

/**
 * Parses a user-supplied GLB into a Three.js scene and reports its existing rig.
 * This is an import/inspection path only; it does not create a replacement body.
 */
export async function importOriginalCharacterGlb(
  glbBuffer: ArrayBuffer,
): Promise<ImportedOriginalCharacter> {
  if (!(glbBuffer instanceof ArrayBuffer) || glbBuffer.byteLength < 20) {
    throw new Error('Original character import requires a valid, non-empty GLB ArrayBuffer.');
  }

  const loader = new GLTFLoader();
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    loader.parse(glbBuffer, '', resolve, reject);
  });
  const inspection = inspectOriginalCharacterScene(gltf.scene);

  if (inspection.status === 'not_skinned') {
    throw new Error('The selected GLB contains no SkinnedMesh. The original character rig cannot be retained.');
  }

  return { scene: gltf.scene, inspection };
}
