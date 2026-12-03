import { degToRad, roundVec3, vec3Add, vec3Sub } from './coordinates.ts';
import type { RestPoseType, SkeletalProportions, Vec3 } from './types.ts';

export interface AxialLandmarkChain {
  root: Vec3;
  pelvisCenter: Vec3;
  sacrumHead: Vec3;
  sacrumTail: Vec3;
  coccyxTail: Vec3;
  lumbarHeads: Vec3[]; // L5..L1 (5)
  lumbarTop: Vec3;
  thoracicHeads: Vec3[]; // T12..T1 (12)
  thoracicTop: Vec3;
  cervicalHeads: Vec3[]; // C7..C1 (7)
  atlantoOccipital: Vec3;
  skullTop: Vec3;
  sternumTop: Vec3;
  sternumBottom: Vec3;
  jawPivot: Vec3;
  jawTip: Vec3;
}

export interface LimbChainLandmarks {
  clavicleHead: Vec3;
  clavicleTail: Vec3; // AC joint / shoulder origin
  scapulaOrigin: Vec3;
  scapulaInferior: Vec3;
  shoulder: Vec3; // Glenohumeral
  elbow: Vec3;
  wrist: Vec3;
  handEnd: Vec3;
  hip: Vec3;
  knee: Vec3;
  patellaPos: Vec3;
  ankle: Vec3;
  heel: Vec3;
  footBall: Vec3;
  toeTip: Vec3;
}

export interface PositionedSkeletonLandmarks {
  axial: AxialLandmarkChain;
  left: LimbChainLandmarks;
  right: LimbChainLandmarks;
}

/**
 * BonePositioningEngine computes coherent, connected 3D anatomical landmarks in meters
 * in our standard right-handed Y-up coordinate system (+X=left, +Y=up, +Z=forward).
 */
export class BonePositioningEngine {
  computeLandmarks(
    proportions: SkeletalProportions,
    restPose: RestPoseType
  ): PositionedSkeletonLandmarks {
    const p = proportions;
    const asym = p.asymmetry?.enabled ? p.asymmetry : undefined;

    // Ground plane is Y = 0. Feet rest on Y = 0.
    const ankleY = p.footHeightMeters;
    const kneeFlexRad = degToRad(p.postureProfile.kneeFlexionBiasDeg);

    // Compute hip height from ankleY + shin + thigh (accounting for slight knee flexion bias if hunched)
    const leftLegScale = asym?.leftLegScale ?? 1;
    const rightLegScale = asym?.rightLegScale ?? 1;
    const avgLegScale = (leftLegScale + rightLegScale) / 2;

    const shinLenAvg = p.shinLengthMeters * avgLegScale;
    const thighLenAvg = p.thighLengthMeters * avgLegScale;
    const hipY = ankleY + (shinLenAvg + thighLenAvg) * Math.cos(kneeFlexRad * 0.5);

    const hipHalfWidth = p.pelvisWidthMeters * 0.5;
    const pelvisCenter: Vec3 = [0, hipY + p.torsoLengthMeters * 0.07, 0];

    // Spinal column from sacrum (pelvis) up through L5..L1, T12..T1, C7..C1
    const sacrumHead: Vec3 = [0, pelvisCenter[1] + 0.005, -0.025];
    const sacrumLen = p.torsoLengthMeters * 0.14;
    const sacrumTail: Vec3 = [0, sacrumHead[1] - sacrumLen * 0.72, sacrumHead[2] - 0.02];
    const coccyxTail: Vec3 = [0, sacrumTail[1] - sacrumLen * 0.25, sacrumTail[2] + 0.008];

    // L5 base sits on the superior S1 endplate (14 mm above sacral center)
    const spineStart: Vec3 = [0, sacrumHead[1] + 0.014, sacrumHead[2]];
    const lumbarHeight = p.torsoLengthMeters * 0.31;
    const thoracicHeight = p.torsoLengthMeters * 0.57;
    const cervicalHeight = p.neckLengthMeters;

    const kyphosisRad = degToRad(p.spineCurvature.thoracicKyphosisDeg);
    const lordosisRad = degToRad(p.spineCurvature.lumbarLordosisDeg);

    // Build L5..L1 (5 lumbar vertebrae) with physiological lordotic curve
    const lumbarHeads: Vec3[] = [];
    let curPos: Vec3 = [...spineStart];
    const lumbarStep = lumbarHeight / 5;
    for (let i = 0; i < 5; i++) {
      lumbarHeads.push(roundVec3(curPos));
      const t = (i + 0.5) / 5;
      // Gentle anterior lordotic curve peaking mid-lumbar
      const curveAngle = Math.sin(t * Math.PI) * (lordosisRad * 0.35);
      curPos = [
        curPos[0],
        curPos[1] + Math.cos(curveAngle) * lumbarStep,
        curPos[2] + Math.sin(curveAngle) * lumbarStep * 0.5,
      ];
    }
    const lumbarTop = roundVec3(curPos);

    // Build T12..T1 (12 thoracic vertebrae) with thoracic kyphotic curve
    const thoracicHeads: Vec3[] = [];
    const thoracicStep = thoracicHeight / 12;
    for (let i = 0; i < 12; i++) {
      thoracicHeads.push(roundVec3(curPos));
      const t = i / 11;
      // Kyphosis bows posteriorly in lower/mid thoracic and leans anteriorly near upper thoracic
      const kyphBias = (kyphosisRad - degToRad(22)) * 0.65;
      const zCurve = Math.sin(t * Math.PI - 0.55) * (kyphosisRad * 0.28) + kyphBias * (t > 0.35 ? 0.55 : -0.2);
      curPos = [
        curPos[0],
        curPos[1] + Math.cos(zCurve) * thoracicStep,
        curPos[2] + Math.sin(zCurve) * thoracicStep,
      ];
    }
    const thoracicTop = roundVec3(curPos);

    // Build C7..C1 (7 cervical vertebrae) with forward-head offset if enabled
    const cervicalHeads: Vec3[] = [];
    const cervicalStep = cervicalHeight / 7;
    const fwdHeadPerStep = p.spineCurvature.forwardHeadOffsetMeters / 7;
    for (let i = 0; i < 7; i++) {
      cervicalHeads.push(roundVec3(curPos));
      const t = (i + 0.5) / 7;
      const neckCurve = degToRad(p.spineCurvature.cervicalLordosisDeg * 0.25) * Math.sin(t * Math.PI);
      curPos = [
        curPos[0],
        curPos[1] + cervicalStep * Math.cos(neckCurve),
        curPos[2] + cervicalStep * Math.sin(neckCurve) * 0.4 + fwdHeadPerStep,
      ];
    }
    const atlantoOccipital = roundVec3(curPos);
    const skullTop = roundVec3([
      atlantoOccipital[0],
      atlantoOccipital[1] + p.headHeightMeters * 0.88,
      atlantoOccipital[2] + Math.sin(degToRad(p.spineCurvature.forwardHeadPitchDeg)) * 0.02,
    ]);

    const chestCenter = thoracicHeads[4]; // ~T8 level
    const upperChest = thoracicHeads[9]; // ~T3 level
    const sternumTop = roundVec3([0, thoracicTop[1] - 0.02, upperChest[2] + p.chestDepthMeters * 0.45]);
    const sternumBottom = roundVec3([0, thoracicHeads[1][1], chestCenter[2] + p.chestDepthMeters * 0.48]);

    const jawPivot = roundVec3([
      0,
      atlantoOccipital[1] + p.headHeightMeters * 0.16,
      atlantoOccipital[2] + 0.038,
    ]);
    const jawTip = roundVec3([
      0,
      atlantoOccipital[1] + p.headHeightMeters * 0.03,
      atlantoOccipital[2] + 0.095,
    ]);

    const buildLimb = (side: 'left' | 'right'): LimbChainLandmarks => {
      const sign = side === 'left' ? 1 : -1;
      const armScale = side === 'left' ? (asym?.leftArmScale ?? 1) : (asym?.rightArmScale ?? 1);
      const legScale = side === 'left' ? leftLegScale : rightLegScale;
      const shoulderDeltaY =
        side === 'left' ? (asym?.shoulderHeightDeltaMeters ?? 0) : -(asym?.shoulderHeightDeltaMeters ?? 0) * 0.5;

      // Leg chain
      const hip: Vec3 = roundVec3([sign * hipHalfWidth, hipY, 0.005]);
      const shinLen = p.shinLengthMeters * legScale;
      const thighLen = p.thighLengthMeters * legScale;

      const kneeZ = Math.sin(kneeFlexRad) * thighLen;
      const kneeY = hip[1] - Math.cos(kneeFlexRad) * thighLen;
      const knee: Vec3 = roundVec3([sign * hipHalfWidth * 0.96, kneeY, hip[2] + kneeZ]);
      const patellaPos: Vec3 = roundVec3([knee[0], knee[1] + 0.012, knee[2] + 0.035]);
      const ankle: Vec3 = roundVec3([sign * hipHalfWidth * 0.94, Math.max(0.035, knee[1] - shinLen), 0]);
      const heel: Vec3 = roundVec3([ankle[0], 0.015, -p.footLengthMeters * 0.22]);
      const footBall: Vec3 = roundVec3([ankle[0], 0.018, p.footLengthMeters * 0.52]);
      const toeTip: Vec3 = roundVec3([ankle[0], 0.012, p.footLengthMeters * 0.78]);

      // Shoulder & Arm chain
      const clavicleHead: Vec3 = roundVec3([
        sign * 0.022,
        sternumTop[1] + 0.012 + shoulderDeltaY * 0.3,
        sternumTop[2] - 0.015,
      ]);
      const shoulderX = sign * (p.shoulderWidthMeters * 0.5);
      const shoulderY = thoracicTop[1] - 0.03 + shoulderDeltaY;
      const protractionZ = Math.sin(degToRad(p.postureProfile.shoulderProtractionDeg)) * 0.06;
      const shoulder: Vec3 = roundVec3([shoulderX, shoulderY, thoracicTop[2] + 0.015 + protractionZ]);
      const clavicleTail: Vec3 = roundVec3([shoulder[0] * 0.94, shoulder[1] + 0.014, shoulder[2] - 0.005]);

      const scapulaOrigin: Vec3 = roundVec3([sign * 0.055, thoracicHeads[10][1], thoracicHeads[10][2] - 0.055]);
      const scapulaInferior: Vec3 = roundVec3([sign * 0.085, thoracicHeads[5][1], thoracicHeads[5][2] - 0.062]);

      const upperArmLen = p.upperArmLengthMeters * armScale;
      const forearmLen = p.forearmLengthMeters * armScale;
      const handLen = p.handLengthMeters * armScale;

      // Rest pose arm orientation:
      // T_POSE: arms horizontal along +/- X
      // A_POSE: arms angled 45 deg downward from horizontal (standard rigging A-pose)
      const armDownAngleRad = restPose === 'T_POSE' ? 0 : degToRad(45);
      const slightElbowBendRad = restPose === 'T_POSE' ? 0 : degToRad(4);

      const dirUpper: Vec3 = [
        sign * Math.cos(armDownAngleRad),
        -Math.sin(armDownAngleRad),
        0,
      ];
      const elbow = roundVec3(
        vec3Add(shoulder, [
          dirUpper[0] * upperArmLen,
          dirUpper[1] * upperArmLen,
          dirUpper[2] * upperArmLen,
        ])
      );

      const dirForearm: Vec3 = [
        sign * Math.cos(armDownAngleRad),
        -Math.sin(armDownAngleRad),
        Math.sin(slightElbowBendRad),
      ];
      const normF = Math.hypot(dirForearm[0], dirForearm[1], dirForearm[2]);
      const uForearm: Vec3 = [dirForearm[0] / normF, dirForearm[1] / normF, dirForearm[2] / normF];

      const wrist = roundVec3(
        vec3Add(elbow, [
          uForearm[0] * forearmLen,
          uForearm[1] * forearmLen,
          uForearm[2] * forearmLen,
        ])
      );

      const handEnd = roundVec3(
        vec3Add(wrist, [
          uForearm[0] * handLen,
          uForearm[1] * handLen,
          uForearm[2] * handLen,
        ])
      );

      return {
        clavicleHead,
        clavicleTail,
        scapulaOrigin,
        scapulaInferior,
        shoulder,
        elbow,
        wrist,
        handEnd,
        hip,
        knee,
        patellaPos,
        ankle,
        heel,
        footBall,
        toeTip,
      };
    };

    return {
      axial: {
        root: [0, 0, 0],
        pelvisCenter: roundVec3(pelvisCenter),
        sacrumHead: roundVec3(sacrumHead),
        sacrumTail: roundVec3(sacrumTail),
        coccyxTail: roundVec3(coccyxTail),
        lumbarHeads,
        lumbarTop,
        thoracicHeads,
        thoracicTop,
        cervicalHeads,
        atlantoOccipital,
        skullTop,
        sternumTop,
        sternumBottom,
        jawPivot,
        jawTip,
      },
      left: buildLimb('left'),
      right: buildLimb('right'),
    };
  }
}

export const bonePositioningEngine = new BonePositioningEngine();
