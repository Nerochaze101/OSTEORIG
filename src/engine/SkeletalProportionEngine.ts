import { cmToMeters } from './coordinates.ts';
import type {
  AgeAdaptationProfile,
  AgeGroup,
  BuildProfile,
  CharacterSpecificationInput,
  SexProfile,
  SkeletalProportions,
  SkeletonTemplate,
} from './types.ts';

interface DevelopmentalRatioTable {
  headToBodyRatio: number;
  legFractionOfHeight: number;
  torsoFractionOfHeight: number;
  neckFractionOfHeight: number;
  shoulderWidthRatio: number;
  pelvisWidthRatio: number;
  thighToLegRatio: number;
  upperArmToTorsoRatio: number;
  forearmToUpperArmRatio: number;
  handToUpperArmRatio: number;
  footToHeightRatio: number;
  defaultHeightCm: number;
  characteristics: string[];
}

const AGE_DEVELOPMENT_TABLE: Record<AgeGroup, DevelopmentalRatioTable> = {
  infant: {
    headToBodyRatio: 0.25, // 1:4 head-to-body
    legFractionOfHeight: 0.34,
    torsoFractionOfHeight: 0.35,
    neckFractionOfHeight: 0.04,
    shoulderWidthRatio: 0.24,
    pelvisWidthRatio: 0.19,
    thighToLegRatio: 0.52,
    upperArmToTorsoRatio: 0.56,
    forearmToUpperArmRatio: 0.84,
    handToUpperArmRatio: 0.58,
    footToHeightRatio: 0.16,
    defaultHeightCm: 72,
    characteristics: [
      'Cranial-dominant 1:4 head-to-body developmental ratio',
      'Relatively shorter lower limbs compared to trunk',
      'Minimal spinal S-curve (primary C-curve transition)',
    ],
  },
  toddler: {
    headToBodyRatio: 0.205, // ~1:4.9
    legFractionOfHeight: 0.39,
    torsoFractionOfHeight: 0.33,
    neckFractionOfHeight: 0.045,
    shoulderWidthRatio: 0.23,
    pelvisWidthRatio: 0.18,
    thighToLegRatio: 0.52,
    upperArmToTorsoRatio: 0.58,
    forearmToUpperArmRatio: 0.83,
    handToUpperArmRatio: 0.57,
    footToHeightRatio: 0.155,
    defaultHeightCm: 94,
    characteristics: [
      'Toddler ~1:4.9 head-to-body ratio',
      'Emerging lumbar lordosis for bipedal balance',
      'Shorter femoral-to-tibial elongation',
    ],
  },
  child: {
    headToBodyRatio: 0.178, // ~1:5.6
    legFractionOfHeight: 0.445,
    torsoFractionOfHeight: 0.31,
    neckFractionOfHeight: 0.052,
    shoulderWidthRatio: 0.225,
    pelvisWidthRatio: 0.165,
    thighToLegRatio: 0.525,
    upperArmToTorsoRatio: 0.59,
    forearmToUpperArmRatio: 0.82,
    handToUpperArmRatio: 0.56,
    footToHeightRatio: 0.152,
    defaultHeightCm: 128,
    characteristics: [
      'Juvenile ~1:5.6 head-to-body developmental ratio (non-uniform relative to adult)',
      'Higher cranial proportion and narrower biacromial/pelvic breadth',
      'Active epiphyseal limb-to-trunk transition',
    ],
  },
  adolescent: {
    headToBodyRatio: 0.148, // ~1:6.75
    legFractionOfHeight: 0.48,
    torsoFractionOfHeight: 0.305,
    neckFractionOfHeight: 0.056,
    shoulderWidthRatio: 0.232,
    pelvisWidthRatio: 0.162,
    thighToLegRatio: 0.525,
    upperArmToTorsoRatio: 0.61,
    forearmToUpperArmRatio: 0.82,
    handToUpperArmRatio: 0.55,
    footToHeightRatio: 0.15,
    defaultHeightCm: 162,
    characteristics: [
      'Adolescent ~1:6.75 head-to-body ratio',
      'Accelerated long-bone (femur/tibia) elongation',
    ],
  },
  young_adult: {
    headToBodyRatio: 0.133, // 1:7.5
    legFractionOfHeight: 0.49,
    torsoFractionOfHeight: 0.305,
    neckFractionOfHeight: 0.058,
    shoulderWidthRatio: 0.242,
    pelvisWidthRatio: 0.165,
    thighToLegRatio: 0.522,
    upperArmToTorsoRatio: 0.62,
    forearmToUpperArmRatio: 0.81,
    handToUpperArmRatio: 0.54,
    footToHeightRatio: 0.148,
    defaultHeightCm: 175,
    characteristics: ['Mature skeletal epiphyseal fusion and adult 1:7.5 cranial ratio'],
  },
  adult: {
    headToBodyRatio: 0.133, // 1:7.5
    legFractionOfHeight: 0.488,
    torsoFractionOfHeight: 0.307,
    neckFractionOfHeight: 0.058,
    shoulderWidthRatio: 0.242,
    pelvisWidthRatio: 0.168,
    thighToLegRatio: 0.522,
    upperArmToTorsoRatio: 0.62,
    forearmToUpperArmRatio: 0.81,
    handToUpperArmRatio: 0.54,
    footToHeightRatio: 0.148,
    defaultHeightCm: 172,
    characteristics: ['Standard adult 1:7.5 cranial-to-stature ratio'],
  },
  middle_aged_adult: {
    headToBodyRatio: 0.133,
    legFractionOfHeight: 0.488,
    torsoFractionOfHeight: 0.305,
    neckFractionOfHeight: 0.057,
    shoulderWidthRatio: 0.242,
    pelvisWidthRatio: 0.172,
    thighToLegRatio: 0.522,
    upperArmToTorsoRatio: 0.62,
    forearmToUpperArmRatio: 0.81,
    handToUpperArmRatio: 0.54,
    footToHeightRatio: 0.148,
    defaultHeightCm: 172,
    characteristics: ['Mature adult skeletal organization with mild intervertebral disc compression'],
  },
  elderly_adult: {
    headToBodyRatio: 0.135,
    legFractionOfHeight: 0.492,
    torsoFractionOfHeight: 0.298,
    neckFractionOfHeight: 0.055,
    shoulderWidthRatio: 0.236,
    pelvisWidthRatio: 0.174,
    thighToLegRatio: 0.522,
    upperArmToTorsoRatio: 0.625,
    forearmToUpperArmRatio: 0.81,
    handToUpperArmRatio: 0.54,
    footToHeightRatio: 0.148,
    defaultHeightCm: 170,
    characteristics: [
      'Preserved adult long-bone organization with configurable spinal kyphosis and postural adaptation',
      'Mild postural height compression modeled via thoracic kyphosis and lumbar flattening rather than random bone shortening',
    ],
  },
};

export function resolveAgeGroup(ageYears?: number, explicitGroup?: AgeGroup, templateGroup?: AgeGroup): AgeGroup {
  if (explicitGroup) return explicitGroup;
  if (ageYears !== undefined) {
    if (ageYears < 1.5) return 'infant';
    if (ageYears < 4) return 'toddler';
    if (ageYears < 12) return 'child';
    if (ageYears < 18) return 'adolescent';
    if (ageYears < 26) return 'young_adult';
    if (ageYears < 45) return 'adult';
    if (ageYears < 65) return 'middle_aged_adult';
    return 'elderly_adult';
  }
  return templateGroup ?? 'adult';
}

export class SkeletalProportionEngine {
  computeProportions(
    template: SkeletonTemplate,
    spec: CharacterSpecificationInput = {}
  ): {
    proportions: SkeletalProportions;
    ageProfile: AgeAdaptationProfile;
    modificationsLog: string[];
  } {
    const modificationsLog: string[] = [];

    const ageYears = spec.age ?? template.defaultAge;
    const ageGroup = resolveAgeGroup(spec.age, spec.age_group, template.ageGroup);
    const sexProfile: SexProfile = spec.sex_profile ?? template.sexProfile;
    const build: BuildProfile = spec.build ?? template.build;

    const table = AGE_DEVELOPMENT_TABLE[ageGroup];

    // Resolve requested stature in meters
    let heightCm = template.defaultHeightCm;
    if (spec.height_cm !== undefined) {
      heightCm = spec.height_cm;
    } else if (spec.height_m !== undefined) {
      heightCm = spec.height_m * 100;
    } else if (spec.age_group && spec.age_group !== template.ageGroup) {
      heightCm = table.defaultHeightCm;
    }

    if (heightCm < 45 || heightCm > 250) {
      throw new Error(`Character height ${heightCm} cm is outside anatomically plausible bounds (45 - 250 cm).`);
    }

    const heightMeters = cmToMeters(heightCm);
    modificationsLog.push(`Target stature set to ${heightCm.toFixed(1)} cm (${heightMeters.toFixed(4)} m).`);
    modificationsLog.push(`Age profile resolved to '${ageGroup}' (${ageYears} years).`);

    // Sex-related skeletal ratio modifiers (biacromial vs bi-iliac proportions)
    let shoulderSexMult = 1.0;
    let pelvisSexMult = 1.0;
    if (sexProfile === 'masculine') {
      shoulderSexMult = 1.07;
      pelvisSexMult = 0.93;
      modificationsLog.push('Applied masculine skeletal shoulder-to-pelvis ratio (wider biacromial span).');
    } else if (sexProfile === 'feminine') {
      shoulderSexMult = 0.92;
      pelvisSexMult = 1.09;
      modificationsLog.push('Applied feminine skeletal pelvic-to-shoulder ratio (wider bi-iliac pelvis).');
    }

    // Build modifiers (skeletal frame breadth & robustness)
    let buildShoulderMult = 1.0;
    let buildPelvisMult = 1.0;
    let limbWidthScale = 1.0;
    if (build === 'slim') {
      buildShoulderMult = 0.93;
      buildPelvisMult = 0.94;
      limbWidthScale = 0.88;
      modificationsLog.push('Applied slim build skeletal frame scaling.');
    } else if (build === 'athletic') {
      buildShoulderMult = 1.09;
      buildPelvisMult = 0.98;
      limbWidthScale = 1.12;
      modificationsLog.push('Applied athletic build clavicular and frame scaling.');
    } else if (build === 'stocky') {
      buildShoulderMult = 1.08;
      buildPelvisMult = 1.1;
      limbWidthScale = 1.18;
      modificationsLog.push('Applied stocky build skeletal frame breadth scaling.');
    }

    // Age-specific postural & spinal adaptation
    let thoracicKyphosisBase = ageGroup === 'infant' ? 14 : ageGroup === 'child' ? 22 : 26;
    let lumbarLordosisBase = ageGroup === 'infant' ? 8 : ageGroup === 'child' ? 24 : 28;
    let thoracicKyphosisDeltaDeg = 0;
    let lumbarLordosisDeltaDeg = 0;
    let forwardHeadDeltaMeters = 0;
    let forwardHeadPitchDeg = 0;
    let posturalHeightReductionMeters = 0;
    let hipExtensionReductionFactor = 0;
    let shoulderMobilityReductionFactor = 0;
    let globalRomScaleFactor = 1.0;

    if (ageGroup === 'elderly_adult') {
      thoracicKyphosisDeltaDeg = 10;
      lumbarLordosisDeltaDeg = -6;
      forwardHeadDeltaMeters = 0.022;
      forwardHeadPitchDeg = 6;
      posturalHeightReductionMeters = 0.024;
      hipExtensionReductionFactor = 0.25;
      shoulderMobilityReductionFactor = 0.2;
      globalRomScaleFactor = 0.85;
    } else if (ageGroup === 'middle_aged_adult') {
      thoracicKyphosisDeltaDeg = 3;
      lumbarLordosisDeltaDeg = -2;
      forwardHeadDeltaMeters = 0.006;
      globalRomScaleFactor = 0.94;
    }

    // Explicit posture overrides from request
    const postureType =
      spec.posture?.type ??
      (ageGroup === 'elderly_adult'
        ? 'slightly_hunched'
        : ageGroup === 'infant' || ageGroup === 'toddler' || ageGroup === 'child'
          ? 'pediatric_neutral'
          : 'erect');

    if (spec.posture?.type === 'slightly_hunched') {
      thoracicKyphosisDeltaDeg = Math.max(thoracicKyphosisDeltaDeg, 12);
      forwardHeadDeltaMeters = Math.max(forwardHeadDeltaMeters, 0.028);
      forwardHeadPitchDeg = Math.max(forwardHeadPitchDeg, 7);
      modificationsLog.push('Posture adapted to slightly hunched spinal curvature.');
    } else if (spec.posture?.type === 'kyphotic') {
      thoracicKyphosisDeltaDeg = Math.max(thoracicKyphosisDeltaDeg, 20);
      forwardHeadDeltaMeters = Math.max(forwardHeadDeltaMeters, 0.042);
      forwardHeadPitchDeg = Math.max(forwardHeadPitchDeg, 11);
      modificationsLog.push('Posture adapted to pronounced kyphotic curvature.');
    } else if (spec.posture?.type === 'athletic_ready') {
      thoracicKyphosisDeltaDeg = -3;
      lumbarLordosisDeltaDeg = 2;
      forwardHeadDeltaMeters = 0;
    }

    if (spec.posture?.forward_head === true) {
      forwardHeadDeltaMeters = Math.max(forwardHeadDeltaMeters, 0.03);
      forwardHeadPitchDeg = Math.max(forwardHeadPitchDeg, 8);
      modificationsLog.push('Enabled forward-head cervical translation and pitch offset.');
    } else if (spec.posture?.forward_head === false) {
      forwardHeadDeltaMeters = 0;
      forwardHeadPitchDeg = 0;
    }

    if (spec.posture?.thoracic_kyphosis === 'increased') {
      thoracicKyphosisDeltaDeg = Math.max(thoracicKyphosisDeltaDeg, 14);
      modificationsLog.push('Increased thoracic kyphosis angle applied.');
    } else if (spec.posture?.thoracic_kyphosis === 'pronounced') {
      thoracicKyphosisDeltaDeg = Math.max(thoracicKyphosisDeltaDeg, 22);
      modificationsLog.push('Pronounced thoracic kyphosis angle applied.');
    } else if (spec.posture?.thoracic_kyphosis === 'reduced') {
      thoracicKyphosisDeltaDeg = -6;
    }

    if (spec.posture?.lumbar_lordosis === 'flattened') {
      lumbarLordosisDeltaDeg = -10;
      modificationsLog.push('Flattened lumbar lordosis applied.');
    } else if (spec.posture?.lumbar_lordosis === 'increased') {
      lumbarLordosisDeltaDeg = 8;
    }

    // Mobility restrictions
    const hipMob = spec.mobility?.hip_extension ?? template.mobilityDefaults.hipExtension;
    const shoulderMob = spec.mobility?.shoulder_mobility ?? template.mobilityDefaults.shoulderMobility;

    if (hipMob === 'moderately_reduced') hipExtensionReductionFactor = 0.25;
    else if (hipMob === 'reduced') hipExtensionReductionFactor = 0.45;
    else if (hipMob === 'severely_reduced') hipExtensionReductionFactor = 0.68;
    else hipExtensionReductionFactor = Math.max(0, hipExtensionReductionFactor);

    if (shoulderMob === 'moderately_reduced') shoulderMobilityReductionFactor = 0.22;
    else if (shoulderMob === 'reduced') shoulderMobilityReductionFactor = 0.42;
    else if (shoulderMob === 'severely_reduced') shoulderMobilityReductionFactor = 0.65;

    if (spec.mobility?.global_rom_scale !== undefined) {
      globalRomScaleFactor = Math.max(0.2, Math.min(1.2, spec.mobility.global_rom_scale));
    }

    if (hipExtensionReductionFactor > 0 || shoulderMobilityReductionFactor > 0) {
      modificationsLog.push(
        `Mobility profile: hip extension reduction ${(hipExtensionReductionFactor * 100).toFixed(0)}%, shoulder mobility reduction ${(shoulderMobilityReductionFactor * 100).toFixed(0)}%.`
      );
    }

    // Core structural lengths from developmental table + user overrides
    const overrides = spec.proportions ?? {};
    const headToBodyRatio = overrides.head_to_body_ratio ?? table.headToBodyRatio;
    const headHeightMeters = heightMeters * headToBodyRatio;

    const neckLengthMeters =
      overrides.neck_length_cm !== undefined
        ? cmToMeters(overrides.neck_length_cm)
        : heightMeters * table.neckFractionOfHeight;

    const torsoLengthMeters =
      overrides.torso_length_cm !== undefined
        ? cmToMeters(overrides.torso_length_cm)
        : heightMeters * table.torsoFractionOfHeight;

    const legLengthMeters =
      overrides.leg_length_cm !== undefined
        ? cmToMeters(overrides.leg_length_cm)
        : heightMeters * table.legFractionOfHeight;

    const footHeightMeters = heightMeters * 0.044;
    const ankleToHip = Math.max(0.18, legLengthMeters - footHeightMeters);
    const thighLengthMeters =
      overrides.thigh_length_cm !== undefined
        ? cmToMeters(overrides.thigh_length_cm)
        : ankleToHip * table.thighToLegRatio;
    const shinLengthMeters =
      overrides.lower_leg_length_cm !== undefined
        ? cmToMeters(overrides.lower_leg_length_cm)
        : ankleToHip * (1 - table.thighToLegRatio);

    const footLengthMeters =
      overrides.foot_length_cm !== undefined
        ? cmToMeters(overrides.foot_length_cm)
        : heightMeters * table.footToHeightRatio;

    const shoulderWidthMeters =
      overrides.shoulder_width_cm !== undefined
        ? cmToMeters(overrides.shoulder_width_cm)
        : heightMeters * table.shoulderWidthRatio * shoulderSexMult * buildShoulderMult;

    const pelvisWidthMeters =
      overrides.pelvis_width_cm !== undefined
        ? cmToMeters(overrides.pelvis_width_cm)
        : heightMeters * table.pelvisWidthRatio * pelvisSexMult * buildPelvisMult;

    const upperArmLengthMeters =
      overrides.arm_length_cm !== undefined
        ? cmToMeters(overrides.arm_length_cm) * 0.44
        : torsoLengthMeters * table.upperArmToTorsoRatio;

    const forearmLengthMeters =
      overrides.forearm_length_cm !== undefined
        ? cmToMeters(overrides.forearm_length_cm)
        : upperArmLengthMeters * table.forearmToUpperArmRatio;

    const handLengthMeters =
      overrides.hand_length_cm !== undefined
        ? cmToMeters(overrides.hand_length_cm)
        : upperArmLengthMeters * table.handToUpperArmRatio;

    const armLengthMeters = upperArmLengthMeters + forearmLengthMeters + handLengthMeters;

    const proportions: SkeletalProportions = {
      heightMeters,
      heightCm,
      headToBodyRatio,
      headHeightMeters,
      neckLengthMeters,
      torsoLengthMeters,
      shoulderWidthMeters,
      pelvisWidthMeters,
      chestDepthMeters: torsoLengthMeters * 0.42 * (build === 'stocky' ? 1.12 : build === 'slim' ? 0.92 : 1),
      upperArmLengthMeters,
      forearmLengthMeters,
      handLengthMeters,
      armLengthMeters,
      thighLengthMeters,
      shinLengthMeters,
      footLengthMeters,
      footHeightMeters,
      legLengthMeters: thighLengthMeters + shinLengthMeters + footHeightMeters,
      limbWidthScale,
      spineCurvature: {
        cervicalLordosisDeg: 18 + (forwardHeadDeltaMeters > 0.01 ? 6 : 0),
        thoracicKyphosisDeg: Math.max(8, thoracicKyphosisBase + thoracicKyphosisDeltaDeg),
        lumbarLordosisDeg: Math.max(4, lumbarLordosisBase + lumbarLordosisDeltaDeg),
        forwardHeadOffsetMeters: forwardHeadDeltaMeters,
        forwardHeadPitchDeg,
        scoliosisLateralDeg: 0,
      },
      postureProfile: {
        type: postureType,
        pelvisTiltDeg: spec.posture?.pelvis_tilt_deg ?? (ageGroup === 'elderly_adult' ? 4 : 0),
        kneeFlexionBiasDeg: postureType === 'slightly_hunched' || postureType === 'kyphotic' ? 5 : 0,
        shoulderProtractionDeg: postureType === 'slightly_hunched' ? 7 : postureType === 'kyphotic' ? 12 : 2,
      },
      asymmetry: overrides.asymmetry?.enabled
        ? {
            enabled: true,
            leftArmScale: overrides.asymmetry.left_arm_scale ?? 1,
            rightArmScale: overrides.asymmetry.right_arm_scale ?? 1,
            leftLegScale: overrides.asymmetry.left_leg_scale ?? 1,
            rightLegScale: overrides.asymmetry.right_leg_scale ?? 1,
            shoulderHeightDeltaMeters: cmToMeters(overrides.asymmetry.shoulder_height_delta_cm ?? 0),
            notes: overrides.asymmetry.notes,
          }
        : undefined,
    };

    const ageProfile: AgeAdaptationProfile = {
      ageYears,
      ageGroup,
      posturalHeightReductionMeters,
      thoracicKyphosisDeltaDeg,
      lumbarLordosisDeltaDeg,
      forwardHeadDeltaMeters,
      hipExtensionReductionFactor,
      shoulderMobilityReductionFactor,
      globalRomScaleFactor,
      developmentalCharacteristics: table.characteristics,
      appliedModifications: [...modificationsLog],
    };

    return { proportions, ageProfile, modificationsLog };
  }
}

export const skeletalProportionEngine = new SkeletalProportionEngine();
