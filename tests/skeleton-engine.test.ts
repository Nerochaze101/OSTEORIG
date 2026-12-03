import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import {
  cmToMeters,
  computeBoneWorldOrientation,
  degToRad,
  toBlenderCoordinates,
} from '../src/engine/coordinates';
import { mcpToolAPI } from '../src/engine/MCPToolAPI';
import { skeletonExporter } from '../src/engine/SkeletonExporter';
import { skeletonPipeline } from '../src/engine/SkeletonPipeline';
import { skeletonTemplateManager } from '../src/engine/SkeletonTemplateManager';
import { skeletonValidator } from '../src/engine/SkeletonValidator';

describe('Human Skeleton and Joint Generation Engine', () => {
  it('Stage 1 & 2: creates a complete 206-bone anatomical reference skeleton with valid parent-child links', () => {
    const pkg = skeletonPipeline.generateSkeleton({
      template: 'adult_neutral',
      character: { age: 30, height_cm: 172 },
    });

    expect(pkg.anatomicalBones.length).toBe(206);
    expect(pkg.validation.status).not.toBe('failed');

    const byId = new Map(pkg.anatomicalBones.map((b) => [b.id, b]));
    expect(byId.get('anat_sacrum')?.parentId).toBeNull();
    expect(byId.get('anat_os_coxae_l')?.fusedParts?.map((p) => p.id)).toEqual([
      'ilium_l',
      'ischium_l',
      'pubis_l',
    ]);
    expect(byId.get('anat_sternum')?.fusedParts?.map((p) => p.id)).toEqual([
      'manubrium',
      'sternum_body',
      'xiphoid_process',
    ]);

    // Thumb has 2 phalanges, index has 3
    expect(byId.has('anat_phalanx_thumb_proximal_l')).toBe(true);
    expect(byId.has('anat_phalanx_thumb_distal_l')).toBe(true);
    expect(byId.has('anat_phalanx_thumb_intermediate_l')).toBe(false);
    expect(byId.has('anat_phalanx_index_intermediate_l')).toBe(true);
  });

  it('Stage 3: builds an optimized animation-ready skeleton (60-100 deform bones, not 206) with deterministic naming & mapping', () => {
    const pkg = skeletonPipeline.generateSkeleton({
      template: 'adult_masculine',
      options: {
        include_fingers: true,
        include_toes: true,
        include_facial_bones: false,
        rest_pose: 'A_POSE',
      },
    });

    expect(pkg.animationBones.length).toBeGreaterThanOrEqual(60);
    expect(pkg.animationBones.length).toBeLessThanOrEqual(100);
    expect(pkg.metadata.deformingBoneCount).toBeGreaterThanOrEqual(60);

    const names = new Set(pkg.animationBones.map((b) => b.name));
    for (const required of [
      'root',
      'pelvis',
      'spine_01',
      'spine_02',
      'spine_03',
      'chest',
      'neck_01',
      'head',
      'clavicle_l',
      'upper_arm_l',
      'forearm_l',
      'hand_l',
      'thumb_01_l',
      'thumb_02_l',
      'index_01_l',
      'index_02_l',
      'index_03_l',
      'thigh_l',
      'shin_l',
      'foot_l',
      'toe_l',
      'thigh_r',
      'shin_r',
      'foot_r',
      'toe_r',
    ]) {
      expect(names.has(required)).toBe(true);
    }

    // Explicit anatomical <-> animation mapping exists for every anatomical bone
    expect(pkg.boneMapping.length).toBe(206);
  });

  it('Stage 4: creates joint-specific multi-axis constraints across 3 layers (no uniform dummy limits)', () => {
    const pkg = skeletonPipeline.generateSkeleton({ template: 'adult_neutral' });

    const hipL = pkg.animationJoints.find((j) => j.id === 'jnt_rig_thigh_l');
    const kneeL = pkg.animationJoints.find((j) => j.id === 'jnt_rig_shin_l');
    const shoulderL = pkg.animationJoints.find((j) => j.id === 'jnt_rig_upper_arm_l');

    expect(hipL).toBeDefined();
    expect(kneeL).toBeDefined();
    expect(shoulderL).toBeDefined();

    expect(hipL!.category).toBe('ball_and_socket');
    expect(hipL!.rotationAxes.length).toBe(3);

    expect(kneeL!.category).toBe('hinge');
    expect(kneeL!.rangeOfMotion.anatomical.X.minDeg).toBe(0);
    expect(kneeL!.rangeOfMotion.anatomical.X.maxDeg).toBe(140);

    expect(shoulderL!.rangeOfMotion.anatomical.X.maxDeg).toBe(165);
    expect(shoulderL!.rangeOfMotion.animationRig.X.maxDeg).toBeLessThan(
      shoulderL!.rangeOfMotion.anatomical.X.maxDeg
    );

    // Check anatomical major joints exist
    const anatNames = new Set(pkg.anatomicalJoints.map((j) => j.name));
    expect(anatNames.has('atlanto_occipital_joint')).toBe(true);
    expect(anatNames.has('atlanto_axial_joint')).toBe(true);
    expect(anatNames.has('glenohumeral_l')).toBe(true);
    expect(anatNames.has('humeroulnar_l')).toBe(true);
    expect(anatNames.has('radiocarpal_l')).toBe(true);
    expect(anatNames.has('pubic_symphysis')).toBe(true);
    expect(anatNames.has('talocrural_l')).toBe(true);
  });

  it('Stage 5a: enforces bilateral left-right symmetry by default and supports controlled asymmetry', () => {
    const symPkg = skeletonPipeline.generateSkeleton({ template: 'adult_neutral' });
    const thighL = symPkg.animationBones.find((b) => b.id === 'thigh_l')!;
    const thighR = symPkg.animationBones.find((b) => b.id === 'thigh_r')!;
    expect(Math.abs(thighL.length - thighR.length)).toBeLessThan(0.0005);
    expect(thighL.headPosition[0]).toBeGreaterThan(0); // +X is left
    expect(thighR.headPosition[0]).toBeLessThan(0); // -X is right

    const asymPkg = skeletonPipeline.generateSkeleton({
      template: 'adult_neutral',
      character: {
        proportions: {
          asymmetry: {
            enabled: true,
            left_arm_scale: 1.08,
            right_arm_scale: 0.94,
            notes: 'Intentional asymmetric test',
          },
        },
      },
    });
    const armL = asymPkg.animationBones.find((b) => b.id === 'upper_arm_l')!;
    const armR = asymPkg.animationBones.find((b) => b.id === 'upper_arm_r')!;
    expect(armL.length).toBeGreaterThan(armR.length);
    expect(asymPkg.validation.status).toBe('passed_with_warnings');
  });

  it('Stage 5b: differentiates child skeleton from adult using developmental proportions rather than uniform scaling', () => {
    const adult = skeletonPipeline.generateSkeleton({
      template: 'adult_neutral',
      character: { age: 30, height_cm: 175 },
    });
    const child = skeletonPipeline.generateSkeleton({
      template: 'child',
      character: { age: 7, height_cm: 122 },
    });

    // Child head-to-body ratio must be significantly larger than adult (~0.178 vs ~0.133)
    expect(child.metadata.proportions.headToBodyRatio).toBeGreaterThan(
      adult.metadata.proportions.headToBodyRatio + 0.03
    );

    // Child leg-to-height ratio must be smaller than adult (not uniformly scaled!)
    const adultLegRatio = adult.metadata.proportions.legLengthMeters / adult.metadata.proportions.heightMeters;
    const childLegRatio = child.metadata.proportions.legLengthMeters / child.metadata.proportions.heightMeters;
    expect(childLegRatio).toBeLessThan(adultLegRatio - 0.02);
    expect(child.validation.status).toBe('passed');
  });

  it('Stage 6: generates and switches between A_POSE and T_POSE with valid bone orientations and transforms', () => {
    const aPose = skeletonPipeline.generateSkeleton({
      template: 'adult_neutral',
      options: { rest_pose: 'A_POSE' },
    });
    const armA = aPose.animationBones.find((b) => b.id === 'upper_arm_l')!;
    expect(armA.tailPosition[1]).toBeLessThan(armA.headPosition[1] - 0.1);

    const tPose = skeletonPipeline.switchRestPose(aPose.metadata.skeletonId, 'T_POSE');
    const armT = tPose.animationBones.find((b) => b.id === 'upper_arm_l')!;
    expect(Math.abs(armT.tailPosition[1] - armT.headPosition[1])).toBeLessThan(0.01);
    expect(tPose.validation.status).toBe('passed');

    // Verify coordinate helpers
    expect(cmToMeters(175)).toBe(1.75);
    expect(degToRad(90)).toBeCloseTo(Math.PI / 2, 5);
    expect(toBlenderCoordinates([0.1, 1.5, 0.2])).toEqual([0.1, -0.2, 1.5]);
    const orient = computeBoneWorldOrientation([0, 0, 0], [0, 0.5, 0]);
    expect(orient.length).toBeCloseTo(0.5, 5);
  });

  it('Stage 7: detects invalid hierarchies (cycles, dangling parents, zero-length bones) without silent masking', () => {
    const pkg = skeletonPipeline.generateSkeleton({ template: 'adult_neutral' });
    const corrupted = structuredClone(pkg);

    // Inject cycle + zero-length bone
    const spine1 = corrupted.animationBones.find((b) => b.id === 'spine_01')!;
    const spine2 = corrupted.animationBones.find((b) => b.id === 'spine_02')!;
    spine1.parentId = 'spine_02';
    spine1.childIds.push('spine_02');
    spine2.childIds.push('spine_01');
    spine2.length = 0;

    const report = skeletonValidator.validate(corrupted);
    expect(report.status).toBe('failed');
    expect(report.errorCodes).toContain('STRUCT_NO_CYCLES_ANIMATION');
    expect(report.errorCodes).toContain('GEOM_POSITIVE_LENGTH_ANIMATION');
  });

  it('Stage 8 & 9: generates 75yo 175cm elderly male skeleton, exports valid GLB, and imports back into Three.js GLTFLoader', async () => {
    const elderly = skeletonPipeline.generateSkeleton({
      request_id: 'character_001',
      skeleton_type: 'dual',
      template: 'elderly_adult',
      character: {
        age: 75,
        sex_profile: 'masculine',
        height_cm: 175,
        build: 'slim',
        posture: {
          type: 'slightly_hunched',
          forward_head: true,
          thoracic_kyphosis: 'increased',
        },
        mobility: {
          hip_extension: 'reduced',
          shoulder_mobility: 'moderately_reduced',
        },
      },
      options: {
        include_fingers: true,
        include_toes: true,
        include_facial_bones: false,
        include_joint_constraints: true,
        rest_pose: 'A_POSE',
        export_formats: ['glb', 'gltf', 'json'],
      },
    });

    expect(elderly.validation.status).toBe('passed');
    expect(elderly.metadata.proportions.heightCm).toBe(175);
    expect(elderly.metadata.ageProfile.ageGroup).toBe('elderly_adult');
    expect(elderly.metadata.proportions.spineCurvature.thoracicKyphosisDeg).toBeGreaterThan(35);

    const hipJoint = elderly.animationJoints.find((j) => j.id === 'jnt_rig_thigh_l')!;
    expect(Math.abs(hipJoint.rangeOfMotion.characterRestricted.X.minDeg)).toBeLessThan(
      Math.abs(hipJoint.rangeOfMotion.anatomical.X.minDeg)
    );

    // Export GLB, glTF, and JSON
    const bundle = skeletonExporter.buildGltfBundle(elderly, 'animation');
    const jsonText = skeletonExporter.exportJSON(elderly);
    const parsedJson = JSON.parse(jsonText);
    expect(parsedJson.anatomicalSkeleton.boneCount).toBe(206);
    expect(parsedJson.animationSkeleton.boneCount).toBe(elderly.animationBones.length);

    // Check GLB magic header ('glTF', version 2)
    const headerView = new DataView(bundle.glbBuffer.buffer, bundle.glbBuffer.byteOffset, 12);
    expect(headerView.getUint32(0, true)).toBe(0x46546c67);
    expect(headerView.getUint32(4, true)).toBe(2);
    expect(headerView.getUint32(8, true)).toBe(bundle.glbBuffer.byteLength);

    // Round-trip import directly into Three.js GLTFLoader
    const loader = new GLTFLoader();
    const arrayBuffer = new Uint8Array(bundle.glbBuffer).buffer;
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(arrayBuffer, '', resolve, reject);
    });

    const importedNames: string[] = [];
    gltf.scene.traverse((obj) => {
      if (obj.name) importedNames.push(obj.name);
      expect(Number.isFinite(obj.position.x)).toBe(true);
      expect(Number.isFinite(obj.position.y)).toBe(true);
      expect(Number.isFinite(obj.position.z)).toBe(true);
      expect(Number.isFinite(obj.quaternion.w)).toBe(true);
    });

    expect(importedNames).toContain('root');
    expect(importedNames).toContain('pelvis');
    expect(importedNames).toContain('spine_01');
    expect(importedNames).toContain('chest');
    expect(importedNames).toContain('head');
    expect(importedNames).toContain('thigh_l');
    expect(importedNames).toContain('hand_r');
    expect(importedNames.length).toBeGreaterThanOrEqual(elderly.animationBones.length);
  });

  it('Stage 10: validates MCPToolAPI functions and rejects invalid inputs', () => {
    expect(skeletonTemplateManager.listTemplates().length).toBe(9);

    const analyzed = mcpToolAPI.analyze_skeleton_request({
      prompt: 'Create a 75-year-old man, 175 cm tall, slim build, slightly hunched posture.',
    });
    expect(analyzed.validated).toBe(true);
    expect(analyzed.parsedRequest.character?.age).toBe(75);
    expect(analyzed.parsedRequest.character?.height_cm).toBe(175);
    expect(analyzed.parsedRequest.character?.sex_profile).toBe('masculine');
    expect(analyzed.parsedRequest.character?.build).toBe('slim');

    const generated = mcpToolAPI.generate_skeleton(analyzed.parsedRequest);
    expect(generated.status).toBe('completed');
    expect(generated.anatomical_bone_count).toBe(206);

    // Invalid height rejected by Zod schema
    expect(() =>
      mcpToolAPI.generate_skeleton({
        character: { height_cm: 900 },
      })
    ).toThrow();
  });
});
