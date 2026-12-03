/**
 * BodyParameterEngine: Structured parameter management, body type preset mixing, and validation.
 */

import type { BodyParameters, BodyTemplate, RegionalBodyParameters } from './bodyTypes';
import { bodyTemplateManager } from './BodyTemplateManager';

export interface GenerateBodyRequest {
  request_id?: string;
  skeleton_id: string;
  template_id?: string;
  height_cm?: number;
  age?: number;
  sex_profile?: 'neutral' | 'masculine' | 'feminine';
  build?: 'slim' | 'average' | 'athletic' | 'stocky' | 'heavy' | 'obese' | 'frail';
  posture?: {
    type?: 'erect' | 'athletic_ready' | 'slightly_hunched' | 'kyphotic' | 'relaxed';
    forward_head?: boolean;
    thoracic_kyphosis?: 'normal' | 'reduced' | 'increased' | 'pronounced';
  };
  regional_overrides?: Partial<RegionalBodyParameters>;
  asymmetry?: {
    shoulder_height_diff?: number;
    arm_length_diff?: number;
    leg_length_diff?: number;
  };
}

export class BodyParameterEngine {
  buildParameters(req: GenerateBodyRequest): { template: BodyTemplate; params: BodyParameters } {
    const templateId = req.template_id ?? 'adult_male';
    const template = bodyTemplateManager.getTemplate(templateId);

    const heightCm = req.height_cm ?? template.defaultHeightCm;
    const age = req.age ?? template.defaultAge;
    const sexProfile = req.sex_profile ?? template.sexProfile;
    const build = req.build ?? template.build;

    // Validate ranges
    if (heightCm < 85 || heightCm > 240) {
      throw new Error(`Invalid height ${heightCm} cm. Must be between 85 cm and 240 cm.`);
    }
    if (age < 1 || age > 105) {
      throw new Error(`Invalid age ${age} years. Must be between 1 and 105.`);
    }

    // Determine age group
    let ageGroup: BodyParameters['ageGroup'] = template.defaultAgeGroup;
    if (age <= 2) ageGroup = 'infant';
    else if (age <= 5) ageGroup = 'toddler';
    else if (age <= 12) ageGroup = 'child';
    else if (age <= 17) ageGroup = 'adolescent';
    else if (age <= 35) ageGroup = 'young_adult';
    else if (age <= 60) ageGroup = 'adult';
    else if (age <= 74) ageGroup = 'middle_aged_adult';
    else ageGroup = 'elderly_adult';

    // Build multipliers based on build preset
    let thicknessMulti = 1.0;
    let muscleMulti = 1.0;
    let fatMulti = 1.0;

    switch (build) {
      case 'slim':
      case 'frail':
        thicknessMulti = 0.88;
        muscleMulti = 0.82;
        fatMulti = 0.80;
        break;
      case 'athletic':
        thicknessMulti = 1.05;
        muscleMulti = 1.22;
        fatMulti = 0.90;
        break;
      case 'stocky':
        thicknessMulti = 1.15;
        muscleMulti = 1.10;
        fatMulti = 1.15;
        break;
      case 'heavy':
        thicknessMulti = 1.25;
        muscleMulti = 1.0;
        fatMulti = 1.45;
        break;
      case 'obese':
        thicknessMulti = 1.40;
        muscleMulti = 0.95;
        fatMulti = 1.85;
        break;
      default:
        break;
    }

    const baseReg = template.defaultParameters;
    const regions: RegionalBodyParameters = {
      headHeight: baseReg.headHeight,
      headWidth: baseReg.headWidth * thicknessMulti,
      headDepth: baseReg.headDepth * thicknessMulti,
      jawWidth: baseReg.jawWidth * thicknessMulti,
      neckLength: baseReg.neckLength,
      neckThickness: baseReg.neckThickness * thicknessMulti,
      chestWidth: baseReg.chestWidth * thicknessMulti * muscleMulti,
      chestDepth: baseReg.chestDepth * thicknessMulti,
      shoulderWidth: baseReg.shoulderWidth * (build === 'athletic' ? 1.12 : thicknessMulti),
      waistWidth: baseReg.waistWidth * thicknessMulti * fatMulti,
      waistDepth: baseReg.waistDepth * thicknessMulti * fatMulti,
      abdomenVolume: baseReg.abdomenVolume * fatMulti,
      pelvisWidth: baseReg.pelvisWidth * thicknessMulti,
      hipWidth: baseReg.hipWidth * thicknessMulti * fatMulti,
      torsoLength: baseReg.torsoLength,
      upperArmLength: baseReg.upperArmLength,
      upperArmThickness: baseReg.upperArmThickness * thicknessMulti * muscleMulti,
      forearmLength: baseReg.forearmLength,
      forearmThickness: baseReg.forearmThickness * thicknessMulti,
      handLength: baseReg.handLength,
      handWidth: baseReg.handWidth * thicknessMulti,
      thighLength: baseReg.thighLength,
      thighCircumference: baseReg.thighCircumference * thicknessMulti * fatMulti,
      shinLength: baseReg.shinLength,
      calfCircumference: baseReg.calfCircumference * thicknessMulti * muscleMulti,
      footLength: baseReg.footLength,
      footWidth: baseReg.footWidth * thicknessMulti,
    };

    // Apply any explicit regional overrides
    if (req.regional_overrides) {
      Object.assign(regions, req.regional_overrides);
    }

    const postureProfile = {
      type: req.posture?.type ?? (age >= 70 ? 'slightly_hunched' : 'erect'),
      forwardHead: req.posture?.forward_head ?? (age >= 70),
      thoracicKyphosis: req.posture?.thoracic_kyphosis ?? (age >= 70 ? 'increased' : 'normal'),
    };

    const params: BodyParameters = {
      heightCm,
      overallScale: heightCm / 175, // normalized to 1.75m standard reference
      bodyType: build,
      sexProfile,
      ageGroup,
      ageYears: age,
      postureProfile,
      regions,
      asymmetry: {
        shoulderHeightDiff: req.asymmetry?.shoulder_height_diff ?? 0,
        armLengthDiff: req.asymmetry?.arm_length_diff ?? 0,
        legLengthDiff: req.asymmetry?.leg_length_diff ?? 0,
      },
    };

    return { template, params };
  }
}

export const bodyParameterEngine = new BodyParameterEngine();
