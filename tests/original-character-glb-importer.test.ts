import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { inspectOriginalCharacterScene } from '../src/engine/import/OriginalCharacterGlbImporter';

function makeSkinnedCharacter() {
  const root = new THREE.Group();
  root.name = 'OSTEORIG_TestRoot';

  const hips = new THREE.Bone();
  hips.name = 'Hips';
  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.y = 0.5;
  hips.add(spine);
  root.add(hips);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.1, 0, 0, 0.1, 0, 0, 0, 1, 0,
  ], 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([
    0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0,
  ], 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([
    1, 0, 0, 0, 0.5, 0.5, 0, 0, 0, 1, 0, 0,
  ], 4));
  geometry.setIndex([0, 1, 2]);

  const material = new THREE.MeshStandardMaterial();
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'OSTEORIG_Body';
  root.add(mesh);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([hips, spine]);
  mesh.bind(skeleton);

  return root;
}

describe('OriginalCharacterGlbImporter', () => {
  it('inspects the existing skinned body and retains its named joints', () => {
    const report = inspectOriginalCharacterScene(makeSkinnedCharacter());

    expect(report.status).toBe('ready_for_pose_tests');
    expect(report.meshCount).toBe(1);
    expect(report.skinnedMeshCount).toBe(1);
    expect(report.totalVertices).toBe(3);
    expect(report.totalTriangles).toBe(1);
    expect(report.jointNames).toEqual(['Hips', 'Spine']);
    expect(report.meshes[0].hasSkinIndices).toBe(true);
    expect(report.meshes[0].hasSkinWeights).toBe(true);
    expect(report.meshes[0].maxWeightSumError).toBeLessThan(1e-6);
  });

  it('flags unweighted vertices and invalid skin indices without rewriting the mesh', () => {
    const root = makeSkinnedCharacter();
    const mesh = root.getObjectByName('OSTEORIG_Body') as THREE.SkinnedMesh;
    const originalPositions = Array.from(mesh.geometry.getAttribute('position').array);
    const weights = mesh.geometry.getAttribute('skinWeight') as THREE.BufferAttribute;
    weights.setXYZW(0, 0, 0, 0, 0);
    weights.needsUpdate = true;

    const report = inspectOriginalCharacterScene(root);

    expect(report.status).toBe('needs_attention');
    expect(report.meshes[0].zeroWeightedVertexCount).toBe(1);
    expect(Array.from(mesh.geometry.getAttribute('position').array)).toEqual(originalPositions);
  });

  it('reports a GLB with no skinned mesh as not skinned', () => {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    expect(inspectOriginalCharacterScene(root).status).toBe('not_skinned');
  });
});
