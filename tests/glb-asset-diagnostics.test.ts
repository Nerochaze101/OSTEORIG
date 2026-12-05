import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { analyzeGlbScene } from '../src/engine/glb/GlbAssetDiagnostics';

describe('analyzeGlbScene', () => {
  it('reports a skinned mesh without modifying source geometry', () => {
    const root = new THREE.Group();
    root.name = 'OSTEORIG';
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0], 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0], 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0], 4));
    const bone = new THREE.Bone();
    bone.name = 'root';
    const skeleton = new THREE.Skeleton([bone]);
    const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
    mesh.add(bone);
    mesh.bind(skeleton);
    root.add(mesh);
    const before = geometry.getAttribute('position').array.slice();
    const report = analyzeGlbScene(root, 4096, 0);
    expect(report.rootName).toBe('OSTEORIG');
    expect(report.skinnedMeshCount).toBe(1);
    expect(report.jointCount).toBe(1);
    expect(report.hasSkinAttributes).toBe(true);
    expect(report.skinWeightsNormalized).toBe(true);
    expect(report.hasValidTransforms).toBe(true);
    expect(Array.from(geometry.getAttribute('position').array)).toEqual(Array.from(before));
  });

  it('flags missing skin attributes and invalid transforms', () => {
    const root = new THREE.Group();
    const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    mesh.position.x = Number.NaN;
    mesh.bind(new THREE.Skeleton([new THREE.Bone()]));
    root.add(mesh);
    const report = analyzeGlbScene(root, 512, 2);
    expect(report.hasSkinAttributes).toBe(false);
    expect(report.skinWeightsNormalized).toBe(false);
    expect(report.hasValidTransforms).toBe(false);
    expect(report.animationClipCount).toBe(2);
  });
});
