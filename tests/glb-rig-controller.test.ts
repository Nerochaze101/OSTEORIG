import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildGlbActionTargets, buildGlbAnimationClips, GLB_ACTIONS, inspectGlbRig } from '../src/engine/glb/GlbRigController';

function makeRig() {
  const root = new THREE.Group();
  const pelvis = new THREE.Bone(); pelvis.name = 'pelvis'; root.add(pelvis);
  const spine1 = new THREE.Bone(); spine1.name = 'spine_01'; pelvis.add(spine1);
  const spine2 = new THREE.Bone(); spine2.name = 'spine_02'; spine1.add(spine2);
  const spine3 = new THREE.Bone(); spine3.name = 'spine_03'; spine2.add(spine3);
  const neck = new THREE.Bone(); neck.name = 'neck_01'; spine3.add(neck);
  const head = new THREE.Bone(); head.name = 'head'; neck.add(head);
  for (const side of ['l', 'r']) {
    const clavicle = new THREE.Bone(); clavicle.name = `clavicle_${side}`; spine3.add(clavicle);
    const upper = new THREE.Bone(); upper.name = `upperarm_${side}`; clavicle.add(upper);
    const lower = new THREE.Bone(); lower.name = `lowerarm_${side}`; upper.add(lower);
    const hand = new THREE.Bone(); hand.name = `hand_${side}`; lower.add(hand);
    for (const finger of ['thumb','index','middle','ring','pinky']) {
      const a = new THREE.Bone(); a.name = `${finger}_01_${side}`; hand.add(a);
      const b = new THREE.Bone(); b.name = `${finger}_02_${side}`; a.add(b);
      const c = new THREE.Bone(); c.name = `${finger}_03_${side}`; b.add(c);
    }
    const thigh = new THREE.Bone(); thigh.name = `thigh_${side}`; pelvis.add(thigh);
    const calf = new THREE.Bone(); calf.name = `calf_${side}`; thigh.add(calf);
    const foot = new THREE.Bone(); foot.name = `foot_${side}`; calf.add(foot);
    const ball = new THREE.Bone(); ball.name = `ball_${side}`; foot.add(ball);
  }
  const rest = new Map<THREE.Bone, THREE.Quaternion>();
  root.traverse(o => { if ((o as THREE.Bone).isBone) rest.set(o as THREE.Bone, o.quaternion.clone()); });
  return { root, rest };
}

describe('original GLB movement controller', () => {
  it('maps the uploaded model bone naming convention', () => {
    const { root } = makeRig();
    const report = inspectGlbRig(root);
    expect(report.namedRoles.upperArm).toEqual(expect.arrayContaining(['upperarm_l', 'upperarm_r']));
    expect(report.namedRoles.thigh).toEqual(expect.arrayContaining(['thigh_l', 'thigh_r']));
    expect(report.namedRoles.ball).toEqual(expect.arrayContaining(['ball_l', 'ball_r']));
    expect(report.namedRoles.indexFinger).toEqual(expect.arrayContaining(['index_01_l', 'index_01_r']));
  });

  it('produces finite local rotations for every advertised action', () => {
    const { root, rest } = makeRig();
    for (const action of GLB_ACTIONS) {
      const targets = buildGlbActionTargets(root, rest, action, Math.PI / 3);
      expect(targets.size).toBe(rest.size);
      for (const q of targets.values()) {
        expect(Number.isFinite(q.x + q.y + q.z + q.w)).toBe(true);
        expect(q.length()).toBeCloseTo(1, 5);
      }
    }
  });

  it('changes cyclic phases and preserves the reset pose', () => {
    const { root, rest } = makeRig();
    const walkA = buildGlbActionTargets(root, rest, 'walk', 0);
    const walkB = buildGlbActionTargets(root, rest, 'walk', Math.PI / 2);
    expect(walkA.get([...rest.keys()].find(b => b.name === 'thigh_l')!)!.angleTo(
      walkB.get([...rest.keys()].find(b => b.name === 'thigh_l')!)!,
    )).toBeGreaterThan(0.01);
    const reset = buildGlbActionTargets(root, rest, 'reset');
    for (const [bone, q] of reset) expect(q.angleTo(rest.get(bone)!)).toBeLessThan(1e-6);
  });
  it('bakes reusable animation clips with quaternion tracks for the imported rig', () => {
    const { root, rest } = makeRig();
    const clips = buildGlbAnimationClips(root, rest, 12);
    expect(clips.length).toBe(GLB_ACTIONS.length - 2);
    expect(clips.map(c => c.name)).toContain('walk');
    expect(clips.map(c => c.name)).toContain('wave');
    for (const clip of clips) {
      expect(clip.duration).toBeGreaterThan(0);
      expect(clip.tracks.length).toBe(rest.size);
      for (const track of clip.tracks) {
        expect(track.times.length).toBeGreaterThan(1);
        expect(track.values.every(Number.isFinite)).toBe(true);
      }
    }
  });
});
