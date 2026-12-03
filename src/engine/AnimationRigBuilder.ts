import { boneOrientationEngine } from './BoneOrientationEngine.ts';
import { bonePositioningEngine } from './BonePositioningEngine.ts';
import { roundVec3, vec3Add, vec3Sub } from './coordinates.ts';
import type {
  AnatomicalRegion,
  BoneRecord,
  BoneSide,
  GenerationOptionsInput,
  RestPoseType,
  SkeletalProportions,
  Vec3,
} from './types.ts';

function makeRigBone(params: {
  id: string;
  anatomicalName: string;
  region: AnatomicalRegion;
  side: BoneSide;
  parentId: string | null;
  head: Vec3;
  tail: Vec3;
  isDeforming?: boolean;
  isHelper?: boolean;
}): BoneRecord {
  const head = roundVec3(params.head);
  let tail = roundVec3(params.tail);
  const dist = Math.hypot(tail[0] - head[0], tail[1] - head[1], tail[2] - head[2]);
  if (dist < 0.004) {
    tail = roundVec3([head[0], head[1] + 0.01, head[2]]);
  }

  return {
    id: params.id,
    name: params.id,
    anatomicalName: params.anatomicalName,
    animationRigName: params.id,
    region: params.region,
    side: params.side,
    parentId: params.parentId,
    childIds: [],
    headPosition: head,
    tailPosition: tail,
    localPosition: [0, 0, 0],
    worldPosition: head,
    localRotation: [0, 0, 0, 1],
    worldRotation: [0, 0, 0, 1],
    localEulerDeg: [0, 0, 0],
    length: Math.hypot(tail[0] - head[0], tail[1] - head[1], tail[2] - head[2]),
    direction: [0, 1, 0],
    orientation: {
      primaryAxis: '+Y',
      secondaryAxis: '+Z',
      forwardVector: [0, 0, 1],
      upVector: [0, 1, 0],
      rightVector: [1, 0, 0],
      eulerDegXYZ: [0, 0, 0],
    },
    restTransform: {
      position: [0, 0, 0],
      quaternion: [0, 0, 0, 1],
      scale: [1, 1, 1],
      localMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      worldMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      inverseBindMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    },
    isDeforming: params.isDeforming ?? true,
    isHelper: params.isHelper ?? false,
    inAnimationSkeleton: true,
    inAnatomicalSkeleton: false,
    associatedJointIds: [],
    mappedBoneIds: [],
    validationStatus: 'unvalidated',
  };
}

/**
 * AnimationRigBuilder constructs the standardized, retargeting-ready animation skeleton (~60–80 deform bones).
 * Bone names remain deterministic across all characters, ages, and builds.
 */
export class AnimationRigBuilder {
  build(
    proportions: SkeletalProportions,
    restPose: RestPoseType,
    options: Required<GenerationOptionsInput>
  ): BoneRecord[] {
    const lm = bonePositioningEngine.computeLandmarks(proportions, restPose);
    const { axial, left, right } = lm;
    const bones: BoneRecord[] = [];

    // 1. Root & Pelvis
    bones.push(
      makeRigBone({
        id: 'root',
        anatomicalName: 'World Origin Root',
        region: 'root',
        side: 'centre',
        parentId: null,
        head: [0, 0, 0],
        tail: [0, 0.1, 0],
        isDeforming: false,
        isHelper: true,
      }),
      makeRigBone({
        id: 'pelvis',
        anatomicalName: 'Pelvis / Sacrum & Os Coxae Complex',
        region: 'pelvis',
        side: 'centre',
        parentId: 'root',
        head: axial.pelvisCenter,
        tail: axial.lumbarHeads[0],
      })
    );

    // 2. Spine Chain: spine_01 -> spine_02 -> spine_03 -> (optional spine_04) -> chest
    const spine01Head = axial.lumbarHeads[0];
    const spine02Head = axial.lumbarHeads[3]; // ~L2
    const spine03Head = axial.thoracicHeads[2]; // ~T10
    const chestHead = axial.thoracicHeads[7]; // ~T5
    const chestTail = axial.thoracicTop;

    bones.push(
      makeRigBone({
        id: 'spine_01',
        anatomicalName: 'Lower Lumbar Spine (L5–L3)',
        region: 'spine',
        side: 'centre',
        parentId: 'pelvis',
        head: spine01Head,
        tail: spine02Head,
      }),
      makeRigBone({
        id: 'spine_02',
        anatomicalName: 'Upper Lumbar / Lower Thoracic Spine (L2–T11)',
        region: 'spine',
        side: 'centre',
        parentId: 'spine_01',
        head: spine02Head,
        tail: spine03Head,
      })
    );

    if (options.include_detailed_spine) {
      const spine04Head = axial.thoracicHeads[5]; // ~T7
      bones.push(
        makeRigBone({
          id: 'spine_03',
          anatomicalName: 'Lower-Mid Thoracic Spine (T10–T8)',
          region: 'spine',
          side: 'centre',
          parentId: 'spine_02',
          head: spine03Head,
          tail: spine04Head,
        }),
        makeRigBone({
          id: 'spine_04',
          anatomicalName: 'Upper-Mid Thoracic Spine (T7–T6)',
          region: 'spine',
          side: 'centre',
          parentId: 'spine_03',
          head: spine04Head,
          tail: chestHead,
        }),
        makeRigBone({
          id: 'chest',
          anatomicalName: 'Upper Thorax & Ribcage (T5–T1 / Sternum)',
          region: 'thorax',
          side: 'centre',
          parentId: 'spine_04',
          head: chestHead,
          tail: chestTail,
        })
      );
    } else {
      bones.push(
        makeRigBone({
          id: 'spine_03',
          anatomicalName: 'Mid Thoracic Spine (T10–T6)',
          region: 'spine',
          side: 'centre',
          parentId: 'spine_02',
          head: spine03Head,
          tail: chestHead,
        }),
        makeRigBone({
          id: 'chest',
          anatomicalName: 'Upper Thorax & Ribcage (T5–T1 / Sternum)',
          region: 'thorax',
          side: 'centre',
          parentId: 'spine_03',
          head: chestHead,
          tail: chestTail,
        })
      );
    }

    // 3. Neck & Head (+ optional facial bones)
    const neckMid = axial.cervicalHeads[4]; // ~C3
    bones.push(
      makeRigBone({
        id: 'neck_01',
        anatomicalName: 'Lower Cervical Spine (C7–C4)',
        region: 'spine',
        side: 'centre',
        parentId: 'chest',
        head: axial.cervicalHeads[0],
        tail: neckMid,
      }),
      makeRigBone({
        id: 'neck_02',
        anatomicalName: 'Upper Cervical Spine (C3–C1)',
        region: 'spine',
        side: 'centre',
        parentId: 'neck_01',
        head: neckMid,
        tail: axial.atlantoOccipital,
      }),
      makeRigBone({
        id: 'head',
        anatomicalName: 'Cranium',
        region: 'skull',
        side: 'centre',
        parentId: 'neck_02',
        head: axial.atlantoOccipital,
        tail: axial.skullTop,
      })
    );

    if (options.include_facial_bones) {
      const hH = proportions.headHeightMeters;
      bones.push(
        makeRigBone({
          id: 'jaw',
          anatomicalName: 'Mandible',
          region: 'skull',
          side: 'centre',
          parentId: 'head',
          head: axial.jawPivot,
          tail: axial.jawTip,
        }),
        makeRigBone({
          id: 'eye_l',
          anatomicalName: 'Left Ocular Rig Bone',
          region: 'skull',
          side: 'left',
          parentId: 'head',
          head: [0.032, axial.atlantoOccipital[1] + hH * 0.42, axial.atlantoOccipital[2] + 0.068],
          tail: [0.032, axial.atlantoOccipital[1] + hH * 0.42, axial.atlantoOccipital[2] + 0.092],
        }),
        makeRigBone({
          id: 'eye_r',
          anatomicalName: 'Right Ocular Rig Bone',
          region: 'skull',
          side: 'right',
          parentId: 'head',
          head: [-0.032, axial.atlantoOccipital[1] + hH * 0.42, axial.atlantoOccipital[2] + 0.068],
          tail: [-0.032, axial.atlantoOccipital[1] + hH * 0.42, axial.atlantoOccipital[2] + 0.092],
        })
      );
    }

    // 4. Left & Right Arms + Hands + Legs + Feet
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const suf = side === 'left' ? 'l' : 'r';
      const limb = side === 'left' ? left : right;

      bones.push(
        makeRigBone({
          id: `clavicle_${suf}`,
          anatomicalName: `Clavicle & Scapula (${side})`,
          region: 'pectoral_girdle',
          side,
          parentId: 'chest',
          head: limb.clavicleHead,
          tail: limb.shoulder,
        }),
        makeRigBone({
          id: `upper_arm_${suf}`,
          anatomicalName: `Humerus (${side})`,
          region: 'upper_limb',
          side,
          parentId: `clavicle_${suf}`,
          head: limb.shoulder,
          tail: limb.elbow,
        }),
        makeRigBone({
          id: `forearm_${suf}`,
          anatomicalName: `Radius & Ulna (${side})`,
          region: 'upper_limb',
          side,
          parentId: `upper_arm_${suf}`,
          head: limb.elbow,
          tail: limb.wrist,
        }),
        makeRigBone({
          id: `hand_${suf}`,
          anatomicalName: `Carpals & Metacarpals (${side})`,
          region: 'hand',
          side,
          parentId: `forearm_${suf}`,
          head: limb.wrist,
          tail: vec3Add(limb.wrist, vec3Sub(limb.handEnd, limb.wrist).map((v) => v * 0.48) as Vec3),
        })
      );

      if (options.include_fingers) {
        const handVec = vec3Sub(limb.handEnd, limb.wrist);
        const handLen = Math.max(0.06, Math.hypot(handVec[0], handVec[1], handVec[2]));
        const uHand: Vec3 = [handVec[0] / handLen, handVec[1] / handLen, handVec[2] / handLen];

        const fingers = [
          { name: 'thumb', latZ: 0.024, baseDist: 0.25, scale: 0.62, segments: 2 },
          { name: 'index', latZ: 0.014, baseDist: 0.48, scale: 0.92, segments: 3 },
          { name: 'middle', latZ: 0.004, baseDist: 0.5, scale: 1.0, segments: 3 },
          { name: 'ring', latZ: -0.007, baseDist: 0.48, scale: 0.93, segments: 3 },
          { name: 'little', latZ: -0.017, baseDist: 0.45, scale: 0.78, segments: 3 },
        ] as const;

        for (const f of fingers) {
          let curHead = vec3Add(limb.wrist, [
            uHand[0] * (handLen * f.baseDist),
            uHand[1] * (handLen * f.baseDist),
            uHand[2] * (handLen * f.baseDist) + f.latZ,
          ]);
          let parentId = `hand_${suf}`;
          const segRatios = f.segments === 2 ? [0.22, 0.18] : [0.23, 0.16, 0.12];

          for (let sIdx = 0; sIdx < f.segments; sIdx++) {
            const segLen = handLen * segRatios[sIdx] * f.scale;
            const curTail = vec3Add(curHead, [
              uHand[0] * segLen,
              uHand[1] * segLen,
              uHand[2] * segLen + (f.name === 'thumb' && sIdx === 0 ? 0.01 : 0),
            ]);
            const boneId = `${f.name}_0${sIdx + 1}_${suf}`;
            bones.push(
              makeRigBone({
                id: boneId,
                anatomicalName: `${f.name} phalanx ${sIdx + 1} (${side})`,
                region: 'hand',
                side,
                parentId,
                head: curHead,
                tail: curTail,
              })
            );
            parentId = boneId;
            curHead = curTail;
          }
        }
      }

      // Legs & Feet
      bones.push(
        makeRigBone({
          id: `thigh_${suf}`,
          anatomicalName: `Femur (${side})`,
          region: 'lower_limb',
          side,
          parentId: 'pelvis',
          head: limb.hip,
          tail: limb.knee,
        }),
        makeRigBone({
          id: `shin_${suf}`,
          anatomicalName: `Tibia & Fibula (${side})`,
          region: 'lower_limb',
          side,
          parentId: `thigh_${suf}`,
          head: limb.knee,
          tail: limb.ankle,
        }),
        makeRigBone({
          id: `foot_${suf}`,
          anatomicalName: `Talus, Calcaneus & Tarsals/Metatarsals (${side})`,
          region: 'foot',
          side,
          parentId: `shin_${suf}`,
          head: limb.ankle,
          tail: limb.footBall,
        }),
        makeRigBone({
          id: `toe_${suf}`,
          anatomicalName: `Metatarsophalangeal / Toe Group (${side})`,
          region: 'foot',
          side,
          parentId: `foot_${suf}`,
          head: limb.footBall,
          tail: limb.toeTip,
        })
      );

      if (options.include_toes) {
        const fLen = proportions.footLengthMeters;
        const toeDefs = [
          { id: `big_toe_01_${suf}`, latX: -sign * 0.018, len: fLen * 0.1, childId: `big_toe_02_${suf}`, childLen: fLen * 0.09 },
          { id: `index_toe_01_${suf}`, latX: -sign * 0.006, len: fLen * 0.15 },
          { id: `middle_toe_01_${suf}`, latX: sign * 0.005, len: fLen * 0.13 },
          { id: `ring_toe_01_${suf}`, latX: sign * 0.015, len: fLen * 0.11 },
          { id: `little_toe_01_${suf}`, latX: sign * 0.024, len: fLen * 0.095 },
        ];
        for (const td of toeDefs) {
          const head: Vec3 = [limb.footBall[0] + td.latX, 0.014, limb.footBall[2]];
          const tail: Vec3 = [head[0], 0.012, head[2] + td.len];
          bones.push(
            makeRigBone({
              id: td.id,
              anatomicalName: `${td.id.replace(/_/g, ' ')} (${side})`,
              region: 'foot',
              side,
              parentId: `toe_${suf}`,
              head,
              tail,
            })
          );
          if ('childId' in td && td.childId && td.childLen) {
            bones.push(
              makeRigBone({
                id: td.childId,
                anatomicalName: `Hallux Distal Phalanx (${side})`,
                region: 'foot',
                side,
                parentId: td.id,
                head: tail,
                tail: [tail[0], 0.011, tail[2] + td.childLen],
              })
            );
          }
        }
      }
    }

    return boneOrientationEngine.resolveBoneTransforms(bones);
  }
}

export const animationRigBuilder = new AnimationRigBuilder();
