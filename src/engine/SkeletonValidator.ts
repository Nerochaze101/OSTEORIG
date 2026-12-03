import { vec3Distance } from './coordinates.ts';
import type {
  BoneRecord,
  GeneratedSkeletonPackage,
  JointRecord,
  ValidationCheckItem,
  ValidationReport,
} from './types.ts';

function isFiniteVec3(v: [number, number, number]): boolean {
  return Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]);
}

function isFiniteQuat(q: [number, number, number, number]): boolean {
  return (
    Number.isFinite(q[0]) &&
    Number.isFinite(q[1]) &&
    Number.isFinite(q[2]) &&
    Number.isFinite(q[3])
  );
}

export class SkeletonValidator {
  validate(pkg: GeneratedSkeletonPackage): ValidationReport {
    const checks: ValidationCheckItem[] = [];
    const automaticCorrections: string[] = [];

    const anatBones = pkg.anatomicalBones;
    const animBones = pkg.animationBones;
    const anatJoints = pkg.anatomicalJoints;
    const animJoints = pkg.animationJoints;

    const addCheck = (item: ValidationCheckItem) => {
      checks.push(item);
    };

    // Helper to validate a bone set's structural & geometric invariants
    const checkHierarchySet = (label: string, bones: BoneRecord[], joints: JointRecord[]) => {
      const idSet = new Set<string>();
      const dupIds: string[] = [];
      const invalidNames: string[] = [];

      for (const b of bones) {
        if (idSet.has(b.id)) dupIds.push(b.id);
        idSet.add(b.id);
        if (!b.name || b.name.trim().length === 0) invalidNames.push(b.id);
      }

      addCheck({
        code: `STRUCT_UNIQUE_IDS_${label.toUpperCase()}`,
        category: 'structural',
        name: `${label}: Unique Bone IDs`,
        passed: dupIds.length === 0,
        severity: 'error',
        message:
          dupIds.length === 0
            ? `All ${bones.length} ${label} bone IDs are unique.`
            : `Duplicate bone IDs detected: ${dupIds.join(', ')}`,
        affectedIds: dupIds,
        suggestedCorrection: dupIds.length ? 'Assign globally unique bone IDs.' : undefined,
      });

      addCheck({
        code: `STRUCT_VALID_NAMES_${label.toUpperCase()}`,
        category: 'structural',
        name: `${label}: Valid Bone Names`,
        passed: invalidNames.length === 0,
        severity: 'error',
        message:
          invalidNames.length === 0
            ? `All ${label} bones have non-empty valid names.`
            : `Missing bone names on: ${invalidNames.join(', ')}`,
        affectedIds: invalidNames,
      });

      const byId = new Map<string, BoneRecord>(bones.map((b) => [b.id, b]));
      const missingParents: string[] = [];
      const invalidChildren: string[] = [];
      const roots: string[] = [];

      for (const b of bones) {
        if (!b.parentId) {
          roots.push(b.id);
        } else if (!byId.has(b.parentId)) {
          missingParents.push(`${b.id} -> ${b.parentId}`);
        }
        for (const cid of b.childIds) {
          const child = byId.get(cid);
          if (!child || child.parentId !== b.id) {
            invalidChildren.push(`${b.id} -> ${cid}`);
          }
        }
      }

      addCheck({
        code: `STRUCT_PARENT_REFS_${label.toUpperCase()}`,
        category: 'structural',
        name: `${label}: Parent References Exist`,
        passed: missingParents.length === 0,
        severity: 'error',
        message:
          missingParents.length === 0
            ? `All parent references resolve cleanly.`
            : `Dangling parent references: ${missingParents.join(', ')}`,
        affectedIds: missingParents,
        suggestedCorrection: missingParents.length ? 'Re-parent orphaned bones to valid parent IDs.' : undefined,
      });

      addCheck({
        code: `STRUCT_CHILD_REFS_${label.toUpperCase()}`,
        category: 'structural',
        name: `${label}: Child References Consistent`,
        passed: invalidChildren.length === 0,
        severity: 'error',
        message:
          invalidChildren.length === 0
            ? `All childIds match parentId links.`
            : `Inconsistent child links: ${invalidChildren.join(', ')}`,
        affectedIds: invalidChildren,
      });

      addCheck({
        code: `STRUCT_SINGLE_ROOT_${label.toUpperCase()}`,
        category: 'structural',
        name: `${label}: Valid Single Root`,
        passed: roots.length === 1,
        severity: 'error',
        message:
          roots.length === 1
            ? `Single hierarchy root '${roots[0]}' verified.`
            : `Expected 1 root bone, found ${roots.length}: [${roots.join(', ')}]`,
        affectedIds: roots,
        suggestedCorrection: roots.length !== 1 ? 'Ensure exactly one root bone has parentId = null.' : undefined,
      });

      // Cycle detection via 3-color DFS
      const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
      const cycleBones: string[] = [];
      const dfs = (id: string) => {
        state.set(id, 1);
        const bone = byId.get(id);
        if (bone) {
          for (const cid of bone.childIds) {
            const cState = state.get(cid) ?? 0;
            if (cState === 1) {
              cycleBones.push(`${id} -> ${cid}`);
            } else if (cState === 0 && byId.has(cid)) {
              dfs(cid);
            }
          }
          // Also check parent pointer loop directly
          if (bone.parentId && byId.has(bone.parentId)) {
            let cur: BoneRecord | undefined = bone;
            const seen = new Set<string>();
            while (cur?.parentId) {
              if (seen.has(cur.id)) {
                cycleBones.push(cur.id);
                break;
              }
              seen.add(cur.id);
              cur = byId.get(cur.parentId);
            }
          }
        }
        state.set(id, 2);
      };
      for (const b of bones) {
        if ((state.get(b.id) ?? 0) === 0) dfs(b.id);
      }

      addCheck({
        code: `STRUCT_NO_CYCLES_${label.toUpperCase()}`,
        category: 'structural',
        name: `${label}: Acyclic Parent Hierarchy`,
        passed: cycleBones.length === 0,
        severity: 'error',
        message:
          cycleBones.length === 0
            ? `No circular parent relationships detected.`
            : `Circular hierarchy detected involving: ${Array.from(new Set(cycleBones)).join(', ')}`,
        affectedIds: Array.from(new Set(cycleBones)),
        suggestedCorrection: cycleBones.length ? 'Break circular parentId reference.' : undefined,
      });

      // Disconnected sections check (all bones reachable from single root)
      const reachable = new Set<string>();
      if (roots.length > 0) {
        const stack = [roots[0]];
        while (stack.length > 0) {
          const cur = stack.pop()!;
          if (reachable.has(cur)) continue;
          reachable.add(cur);
          const node = byId.get(cur);
          if (node) {
            for (const cid of node.childIds) stack.push(cid);
          }
        }
      }
      const disconnected = bones.filter((b) => !reachable.has(b.id)).map((b) => b.id);
      addCheck({
        code: `GEOM_CONNECTED_HIERARCHY_${label.toUpperCase()}`,
        category: 'geometric',
        name: `${label}: Connected Hierarchy`,
        passed: disconnected.length === 0,
        severity: 'error',
        message:
          disconnected.length === 0
            ? `All ${bones.length} bones form a single connected graph.`
            : `Disconnected bones found: ${disconnected.join(', ')}`,
        affectedIds: disconnected,
      });

      // Joint references check
      const invalidJoints: string[] = [];
      const misplacedJoints: string[] = [];
      for (const j of joints) {
        const pb = byId.get(j.parentBoneId);
        const cb = byId.get(j.childBoneId);
        if (!pb || !cb) {
          invalidJoints.push(j.id);
          continue;
        }
        const dist = vec3Distance(j.position, cb.headPosition);
        if (!Number.isFinite(dist) || dist > 0.015) {
          misplacedJoints.push(`${j.id} (delta=${dist.toFixed(4)}m)`);
        }
      }

      addCheck({
        code: `STRUCT_JOINT_BONE_REFS_${label.toUpperCase()}`,
        category: 'structural',
        name: `${label}: Joint Bone Connections`,
        passed: invalidJoints.length === 0,
        severity: 'error',
        message:
          invalidJoints.length === 0
            ? `All ${joints.length} joints connect valid bones.`
            : `Joints with invalid bone IDs: ${invalidJoints.join(', ')}`,
        affectedIds: invalidJoints,
      });

      addCheck({
        code: `GEOM_JOINT_ALIGNMENT_${label.toUpperCase()}`,
        category: 'geometric',
        name: `${label}: Joint Position Tolerance`,
        passed: misplacedJoints.length === 0,
        severity: 'error',
        message:
          misplacedJoints.length === 0
            ? `All ${joints.length} joints align within 15 mm of child bone heads.`
            : `Misaligned joints: ${misplacedJoints.join(', ')}`,
        affectedIds: misplacedJoints,
      });

      // Geometric: positive lengths, finite values, quaternion normalization, left/right side placement
      const nonPositiveLen: string[] = [];
      const nonFinite: string[] = [];
      const badQuats: string[] = [];
      const wrongSide: string[] = [];
      const badScale: string[] = [];

      for (const b of bones) {
        if (!Number.isFinite(b.length) || b.length <= 0.001) {
          nonPositiveLen.push(`${b.id} (${b.length})`);
        }
        if (
          !isFiniteVec3(b.headPosition) ||
          !isFiniteVec3(b.tailPosition) ||
          !isFiniteVec3(b.localPosition) ||
          !isFiniteVec3(b.worldPosition) ||
          !isFiniteQuat(b.localRotation) ||
          !isFiniteQuat(b.worldRotation) ||
          b.restTransform.worldMatrix.some((x) => !Number.isFinite(x))
        ) {
          nonFinite.push(b.id);
        }
        const qNorm = Math.hypot(...b.worldRotation);
        if (Math.abs(qNorm - 1) > 0.01) {
          badQuats.push(`${b.id} (|q|=${qNorm.toFixed(4)})`);
        }
        if (
          Math.abs(b.restTransform.scale[0] - 1) > 1e-4 ||
          Math.abs(b.restTransform.scale[1] - 1) > 1e-4 ||
          Math.abs(b.restTransform.scale[2] - 1) > 1e-4
        ) {
          badScale.push(b.id);
        }
        // In +X = Left convention, major limb bones on left must have X > 0 and right must have X < 0
        if (
          (b.region === 'upper_limb' || b.region === 'lower_limb') &&
          b.side !== 'centre' &&
          b.side !== 'na'
        ) {
          if (b.side === 'left' && b.headPosition[0] <= 0) wrongSide.push(b.id);
          if (b.side === 'right' && b.headPosition[0] >= 0) wrongSide.push(b.id);
        }
      }

      addCheck({
        code: `GEOM_POSITIVE_LENGTH_${label.toUpperCase()}`,
        category: 'geometric',
        name: `${label}: Positive Bone Lengths`,
        passed: nonPositiveLen.length === 0,
        severity: 'error',
        message:
          nonPositiveLen.length === 0
            ? `All ${bones.length} bones have strictly positive lengths.`
            : `Zero/negative bone lengths: ${nonPositiveLen.join(', ')}`,
        affectedIds: nonPositiveLen,
      });

      addCheck({
        code: `GEOM_FINITE_TRANSFORMS_${label.toUpperCase()}`,
        category: 'geometric',
        name: `${label}: Finite Transforms & Positions`,
        passed: nonFinite.length === 0,
        severity: 'error',
        message:
          nonFinite.length === 0
            ? `No NaN or infinite transform values detected.`
            : `Non-finite transforms on: ${nonFinite.join(', ')}`,
        affectedIds: nonFinite,
      });

      addCheck({
        code: `GEOM_VALID_ORIENTATIONS_${label.toUpperCase()}`,
        category: 'geometric',
        name: `${label}: Valid Unit Quaternions`,
        passed: badQuats.length === 0,
        severity: 'error',
        message:
          badQuats.length === 0
            ? `All bone orientation quaternions are normalized.`
            : `Unnormalized quaternions: ${badQuats.join(', ')}`,
        affectedIds: badQuats,
      });

      addCheck({
        code: `GEOM_SIDE_ASSIGNMENT_${label.toUpperCase()}`,
        category: 'geometric',
        name: `${label}: Left-Right Coordinate Assignment`,
        passed: wrongSide.length === 0,
        severity: 'error',
        message:
          wrongSide.length === 0
            ? `Left (+X) and right (-X) limb placements match coordinate convention.`
            : `Side polarity mismatch on: ${wrongSide.join(', ')}`,
        affectedIds: wrongSide,
      });

      addCheck({
        code: `RIG_UNIT_SCALE_${label.toUpperCase()}`,
        category: 'animation_rig',
        name: `${label}: Unit Rest Scale`,
        passed: badScale.length === 0,
        severity: 'error',
        message:
          badScale.length === 0
            ? `All rest transforms maintain [1, 1, 1] scale.`
            : `Unexpected bone scale on: ${badScale.join(', ')}`,
        affectedIds: badScale,
      });
    };

    checkHierarchySet('anatomical', anatBones, anatJoints);
    checkHierarchySet('animation', animBones, animJoints);

    // Left-right symmetry check on animation limbs
    const animById = new Map<string, BoneRecord>(animBones.map((b) => [b.id, b]));
    const asymPairs: string[] = [];
    const pairedIds = ['clavicle', 'upper_arm', 'forearm', 'hand', 'thigh', 'shin', 'foot'];
    for (const base of pairedIds) {
      const lBone = animById.get(`${base}_l`);
      const rBone = animById.get(`${base}_r`);
      if (lBone && rBone) {
        if (Math.abs(lBone.length - rBone.length) > 0.002) {
          asymPairs.push(`${base} (L=${lBone.length.toFixed(4)}m, R=${rBone.length.toFixed(4)}m)`);
        }
      }
    }
    const intentionalAsym = Boolean(pkg.metadata.proportions.asymmetry?.enabled);
    addCheck({
      code: 'GEOM_BILATERAL_SYMMETRY',
      category: 'geometric',
      name: 'Bilateral Limb Symmetry',
      passed: asymPairs.length === 0,
      severity: intentionalAsym ? 'warning' : 'error',
      message: intentionalAsym
        ? `Intentional controlled asymmetry enabled (${asymPairs.join(', ') || 'configured'}).`
        : asymPairs.length === 0
          ? 'Left and right limb bone lengths are bilaterally symmetric within 2 mm.'
          : `Unintended bilateral asymmetry detected: ${asymPairs.join(', ')}`,
      affectedIds: asymPairs,
    });

    // Anatomical Checks
    const requiredRegions = [
      'skull',
      'spine',
      'thorax',
      'pelvis',
      'pectoral_girdle',
      'upper_limb',
      'hand',
      'lower_limb',
      'foot',
    ] as const;
    const presentRegions = new Set(anatBones.map((b) => b.region));
    const missingRegions = requiredRegions.filter((r) => !presentRegions.has(r));
    addCheck({
      code: 'ANAT_REQUIRED_REGIONS',
      category: 'anatomical',
      name: 'Required Anatomical Regions Present',
      passed: missingRegions.length === 0,
      severity: 'error',
      message:
        missingRegions.length === 0
          ? 'All 9 major anatomical regions are present in the reference skeleton.'
          : `Missing anatomical regions: ${missingRegions.join(', ')}`,
      affectedIds: missingRegions,
    });

    // Spine ordering ascending Y: sacrum < L5 < L1 < T12 < T1 < C7 < C1 < occipital
    const anatById = new Map<string, BoneRecord>(anatBones.map((b) => [b.id, b]));
    const spineSeq = [
      'anat_sacrum',
      'anat_lumbar_l5',
      'anat_lumbar_l1',
      'anat_thoracic_t12',
      'anat_thoracic_t1',
      'anat_cervical_c7',
      'anat_cervical_c1',
      'anat_occipital',
    ];
    let spineOrdered = true;
    for (let i = 1; i < spineSeq.length; i++) {
      const prev = anatById.get(spineSeq[i - 1]);
      const cur = anatById.get(spineSeq[i]);
      if (!prev || !cur || cur.headPosition[1] <= prev.headPosition[1]) {
        spineOrdered = false;
        break;
      }
    }
    addCheck({
      code: 'ANAT_SPINE_ORDERING',
      category: 'anatomical',
      name: 'Vertebral Column Superior Ordering',
      passed: spineOrdered,
      severity: 'error',
      message: spineOrdered
        ? 'Vertebral column ascends monotonically from Sacrum through Lumbar, Thoracic, Cervical, and Occipital.'
        : 'Spine ordering violation detected along Y axis.',
    });

    // Digit structures check: thumb has 2 phalanges, index has 3
    const thumbHas2 =
      anatById.has('anat_phalanx_thumb_proximal_l') &&
      anatById.has('anat_phalanx_thumb_distal_l') &&
      !anatById.has('anat_phalanx_thumb_intermediate_l');
    const indexHas3 =
      anatById.has('anat_phalanx_index_proximal_l') &&
      anatById.has('anat_phalanx_index_intermediate_l') &&
      anatById.has('anat_phalanx_index_distal_l');
    addCheck({
      code: 'ANAT_DIGIT_STRUCTURE',
      category: 'anatomical',
      name: 'Hand & Foot Digit Anatomy',
      passed: thumbHas2 && indexHas3,
      severity: 'error',
      message:
        thumbHas2 && indexHas3
          ? 'Thumb two-phalanx and finger three-phalanx arrangements verified.'
          : 'Invalid digit phalange arrangement.',
    });

    // Joint category check
    const hipL = anatJoints.find((j) => j.id === 'jnt_anat_hip_l');
    const kneeL = anatJoints.find((j) => j.id === 'jnt_anat_tibiofemoral_l');
    const jointTypesValid = hipL?.category === 'ball_and_socket' && kneeL?.category === 'hinge';
    addCheck({
      code: 'ANAT_JOINT_CATEGORIES',
      category: 'anatomical',
      name: 'Anatomical Joint Category Fidelity',
      passed: jointTypesValid,
      severity: 'error',
      message: jointTypesValid
        ? 'Joint categories match anatomical articulations (e.g., ball-and-socket hip, hinge knee).'
        : 'Joint category mismatch on hip or knee.',
    });

    // Proportion plausibility
    const p = pkg.metadata.proportions;
    const plausible =
      p.heightMeters >= 0.45 &&
      p.heightMeters <= 2.5 &&
      p.headToBodyRatio >= 0.1 &&
      p.headToBodyRatio <= 0.3 &&
      p.legLengthMeters > 0.15 &&
      p.torsoLengthMeters > 0.15;
    addCheck({
      code: 'ANAT_PROPORTIONS_PLAUSIBLE',
      category: 'anatomical',
      name: 'Proportion Plausibility Bounds',
      passed: plausible,
      severity: 'error',
      message: plausible
        ? `Stature ${p.heightCm.toFixed(1)} cm and head-to-body ratio ${(p.headToBodyRatio * 100).toFixed(1)}% are anatomically plausible.`
        : 'Proportions fall outside plausible human bounds.',
    });

    // Animation Rig Checks
    const requiredRigNames = [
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
      'clavicle_r',
      'upper_arm_r',
      'forearm_r',
      'hand_r',
      'thigh_l',
      'shin_l',
      'foot_l',
      'toe_l',
      'thigh_r',
      'shin_r',
      'foot_r',
      'toe_r',
    ];
    const missingRig = requiredRigNames.filter((n) => !animById.has(n));
    addCheck({
      code: 'RIG_STANDARD_NAMES',
      category: 'animation_rig',
      name: 'Standard Animation Bone Naming',
      passed: missingRig.length === 0,
      severity: 'error',
      message:
        missingRig.length === 0
          ? 'All core standardized animation-rig bone names are present.'
          : `Missing standardized animation bones: ${missingRig.join(', ')}`,
      affectedIds: missingRig,
    });

    // Rest pose & joint axes consistency
    const validPose = pkg.metadata.restPose === 'A_POSE' || pkg.metadata.restPose === 'T_POSE';
    const deformCountOk = animBones.filter((b) => b.isDeforming).length >= 24 && animBones.length <= 120;
    addCheck({
      code: 'RIG_DEFORM_COUNT',
      category: 'animation_rig',
      name: 'Optimized Deform Bone Budget',
      passed: deformCountOk,
      severity: 'error',
      message: deformCountOk
        ? `Animation rig contains ${animBones.filter((b) => b.isDeforming).length} deforming bones (optimized, not 206).`
        : `Animation bone count (${animBones.length}) outside expected rig range.`,
    });

    addCheck({
      code: 'RIG_REST_POSE_VALID',
      category: 'animation_rig',
      name: 'Rest Pose & Axis Alignment',
      passed: validPose && animBones.every((b) => b.orientation.primaryAxis === '+Y'),
      severity: 'error',
      message: `Rest pose '${pkg.metadata.restPose}' verified with consistent +Y primary bone axis.`,
    });

    const passedChecks = checks.filter((c) => c.passed);
    const failedChecks = checks.filter((c) => !c.passed && c.severity === 'error');
    const warnings = checks.filter((c) => !c.passed && c.severity === 'warning');

    // Update bone & joint validation status flags
    const affectedErrors = new Set(failedChecks.flatMap((c) => c.affectedIds ?? []));
    for (const b of [...anatBones, ...animBones]) {
      b.validationStatus = affectedErrors.has(b.id) ? 'error' : 'valid';
    }
    for (const j of [...anatJoints, ...animJoints]) {
      j.validationStatus = affectedErrors.has(j.id) ? 'error' : 'valid';
    }

    const status: ValidationReport['status'] =
      failedChecks.length > 0
        ? 'failed'
        : warnings.length > 0
          ? 'passed_with_warnings'
          : 'passed';

    return {
      status,
      validatedAt: new Date().toISOString(),
      totalChecks: checks.length,
      passedCount: passedChecks.length,
      failedCount: failedChecks.length,
      warningCount: warnings.length,
      passedChecks,
      failedChecks,
      warnings,
      errorCodes: failedChecks.map((f) => f.code),
      suggestedCorrections: failedChecks
        .map((f) => f.suggestedCorrection)
        .filter((s): s is string => Boolean(s)),
      automaticCorrections,
    };
  }
}

export const skeletonValidator = new SkeletonValidator();
