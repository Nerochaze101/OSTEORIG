import * as THREE from 'three';

export interface GlbAssetDiagnostics {
  fileBytes: number;
  rootName: string;
  nodeCount: number;
  meshCount: number;
  skinnedMeshCount: number;
  jointCount: number;
  sampleJointNames: string[];
  morphTargetMeshCount: number;
  animationClipCount: number;
  hasSkinAttributes: boolean;
  skinWeightsNormalized: boolean;
  hasValidTransforms: boolean;
  boundsSize: [number, number, number];
}

export function analyzeGlbScene(root: THREE.Object3D, fileBytes: number, animationClipCount: number): GlbAssetDiagnostics {
  let nodeCount = 0;
  let meshCount = 0;
  let skinnedMeshCount = 0;
  let morphTargetMeshCount = 0;
  let hasValidTransforms = true;
  let hasSkinAttributes = true;
  let skinWeightsNormalized = true;
  const jointNames = new Set<string>();

  root.traverse((object) => {
    nodeCount += 1;
    if (![object.position.x, object.position.y, object.position.z, object.quaternion.x, object.quaternion.y, object.quaternion.z, object.quaternion.w, object.scale.x, object.scale.y, object.scale.z].every(Number.isFinite)) {
      hasValidTransforms = false;
    }
    if (object instanceof THREE.Mesh) {
      meshCount += 1;
      const morphCount = Object.values(object.geometry.morphAttributes).reduce((count, attributes) => count + attributes.length, 0);
      if (morphCount > 0) morphTargetMeshCount += 1;
    }
    if (object instanceof THREE.SkinnedMesh) {
      skinnedMeshCount += 1;
      object.skeleton.bones.forEach((bone) => jointNames.add(bone.name || '(unnamed joint)'));
      const skinIndex = object.geometry.getAttribute('skinIndex');
      const skinWeight = object.geometry.getAttribute('skinWeight');
      if (!skinIndex || !skinWeight || skinIndex.count !== skinWeight.count) {
        hasSkinAttributes = false;
        skinWeightsNormalized = false;
        return;
      }
      for (let vertex = 0; vertex < skinWeight.count; vertex += 1) {
        let sum = 0;
        for (let influence = 0; influence < 4; influence += 1) {
          const weight = skinWeight.getComponent(vertex, influence);
          if (!Number.isFinite(weight) || weight < 0) skinWeightsNormalized = false;
          sum += weight;
        }
        if (Math.abs(sum - 1) > 0.02) skinWeightsNormalized = false;
      }
    }
  });

  // Avoid setFromObject(): SkinnedMesh.computeBoundingBox() throws when malformed
  // GLB data is missing a position attribute. Geometry bounds are read-only and
  // independent of the current bone pose.
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const position = object.geometry.getAttribute('position');
    if (!position || position.count === 0) return;
    if (!object.matrixWorld.elements.every(Number.isFinite)) return;
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
    if (object.geometry.boundingBox) {
      bounds.union(new THREE.Box3().copy(object.geometry.boundingBox).applyMatrix4(object.matrixWorld));
    }
  });
  const size = bounds.isEmpty() ? new THREE.Vector3() : bounds.getSize(new THREE.Vector3());
  return {
    fileBytes, rootName: root.name || 'Scene', nodeCount, meshCount, skinnedMeshCount,
    jointCount: jointNames.size, sampleJointNames: [...jointNames].slice(0, 12),
    morphTargetMeshCount, animationClipCount,
    hasSkinAttributes: skinnedMeshCount > 0 && hasSkinAttributes,
    skinWeightsNormalized: skinnedMeshCount > 0 && hasSkinAttributes && skinWeightsNormalized,
    hasValidTransforms,
    boundsSize: [size.x, size.y, size.z],
  };
}
