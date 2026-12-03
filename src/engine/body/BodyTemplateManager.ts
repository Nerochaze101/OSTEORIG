/**
 * BodyTemplateManager: Reusable parametric base-body templates for adults, children, and elderly.
 */

import type { BodyTemplate, BodyTemplateId, RegionalBodyParameters } from './bodyTypes';

const defaultAdultMaleParams: RegionalBodyParameters = {
  headHeight: 0.22,
  headWidth: 0.15,
  headDepth: 0.19,
  jawWidth: 0.14,
  neckLength: 0.12,
  neckThickness: 0.12,
  chestWidth: 0.32,
  chestDepth: 0.24,
  shoulderWidth: 0.46,
  waistWidth: 0.28,
  waistDepth: 0.22,
  abdomenVolume: 1.0,
  pelvisWidth: 0.30,
  hipWidth: 0.32,
  torsoLength: 0.58,
  upperArmLength: 0.32,
  upperArmThickness: 0.10,
  forearmLength: 0.27,
  forearmThickness: 0.08,
  handLength: 0.19,
  handWidth: 0.09,
  thighLength: 0.43,
  thighCircumference: 0.56,
  shinLength: 0.39,
  calfCircumference: 0.36,
  footLength: 0.26,
  footWidth: 0.10,
};

const defaultAdultFemaleParams: RegionalBodyParameters = {
  ...defaultAdultMaleParams,
  headHeight: 0.21,
  shoulderWidth: 0.39,
  chestWidth: 0.28,
  waistWidth: 0.24,
  pelvisWidth: 0.32,
  hipWidth: 0.36,
  thighCircumference: 0.52,
};

const defaultChildParams: RegionalBodyParameters = {
  ...defaultAdultMaleParams,
  headHeight: 0.23, // Proportionally larger head (1:6)
  shoulderWidth: 0.26,
  chestWidth: 0.21,
  waistWidth: 0.20,
  pelvisWidth: 0.22,
  hipWidth: 0.22,
  torsoLength: 0.38,
  upperArmLength: 0.22,
  forearmLength: 0.18,
  thighLength: 0.28,
  shinLength: 0.25,
  footLength: 0.18,
};

const defaultElderlyMaleParams: RegionalBodyParameters = {
  ...defaultAdultMaleParams,
  chestWidth: 0.30,
  waistWidth: 0.32, // Increased abdominal volume
  abdomenVolume: 1.25,
  shoulderWidth: 0.43,
  torsoLength: 0.56, // Slight height compression
};

const defaultElderlyFemaleParams: RegionalBodyParameters = {
  ...defaultAdultFemaleParams,
  chestWidth: 0.26,
  waistWidth: 0.28,
  abdomenVolume: 1.2,
  shoulderWidth: 0.37,
};

export const BODY_TEMPLATES: Record<BodyTemplateId, BodyTemplate> = {
  adult_male: {
    id: 'adult_male',
    name: 'Adult Male Reference',
    description: 'Standard parametric adult male body template with balanced athletic-to-average build proportions.',
    defaultAge: 30,
    defaultAgeGroup: 'adult',
    defaultHeightCm: 178,
    sexProfile: 'masculine',
    build: 'average',
    defaultParameters: defaultAdultMaleParams,
    supportedParameterRanges: { heightCm: [140, 220], ageYears: [18, 70] },
  },
  adult_female: {
    id: 'adult_female',
    name: 'Adult Female Reference',
    description: 'Standard parametric adult female body template with natural pelvic and shoulder proportions.',
    defaultAge: 30,
    defaultAgeGroup: 'adult',
    defaultHeightCm: 165,
    sexProfile: 'feminine',
    build: 'average',
    defaultParameters: defaultAdultFemaleParams,
    supportedParameterRanges: { heightCm: [130, 210], ageYears: [18, 70] },
  },
  child: {
    id: 'child',
    name: 'Child Development Model',
    description: 'Pediatric body template featuring developmentally appropriate 1:6 head-to-body proportions.',
    defaultAge: 10,
    defaultAgeGroup: 'child',
    defaultHeightCm: 138,
    sexProfile: 'neutral',
    build: 'average',
    defaultParameters: defaultChildParams,
    supportedParameterRanges: { heightCm: [90, 155], ageYears: [6, 12] },
  },
  adolescent: {
    id: 'adolescent',
    name: 'Adolescent Growth Model',
    description: 'Transitional body template representing adolescent stature and limb elongation.',
    defaultAge: 15,
    defaultAgeGroup: 'adolescent',
    defaultHeightCm: 162,
    sexProfile: 'neutral',
    build: 'slim',
    defaultParameters: {
      ...defaultAdultMaleParams,
      shoulderWidth: 0.36,
      chestWidth: 0.27,
      torsoLength: 0.48,
    },
    supportedParameterRanges: { heightCm: [120, 185], ageYears: [13, 17] },
  },
  elderly_male: {
    id: 'elderly_male',
    name: 'Elderly Adult Male',
    description: 'Senior body template featuring age-related posture adaptation, reduced muscle volume, and increased abdominal prominence.',
    defaultAge: 75,
    defaultAgeGroup: 'elderly_adult',
    defaultHeightCm: 172,
    sexProfile: 'masculine',
    build: 'frail',
    defaultParameters: defaultElderlyMaleParams,
    supportedParameterRanges: { heightCm: [140, 200], ageYears: [65, 95] },
  },
  elderly_female: {
    id: 'elderly_female',
    name: 'Elderly Adult Female',
    description: 'Senior female body template with age-adapted bone structure, posture curvature, and reduced subcutaneous volume.',
    defaultAge: 75,
    defaultAgeGroup: 'elderly_adult',
    defaultHeightCm: 160,
    sexProfile: 'feminine',
    build: 'frail',
    defaultParameters: defaultElderlyFemaleParams,
    supportedParameterRanges: { heightCm: [130, 190], ageYears: [65, 95] },
  },
  neutral_base: {
    id: 'neutral_base',
    name: 'Neutral Parametric Human',
    description: 'Symmetric neutral template fully customizable across all global and regional parameters.',
    defaultAge: 25,
    defaultAgeGroup: 'young_adult',
    defaultHeightCm: 170,
    sexProfile: 'neutral',
    build: 'average',
    defaultParameters: defaultAdultMaleParams,
    supportedParameterRanges: { heightCm: [100, 230], ageYears: [5, 95] },
  },
};

export class BodyTemplateManager {
  listTemplates(): BodyTemplate[] {
    return Object.values(BODY_TEMPLATES);
  }

  getTemplate(id: string): BodyTemplate {
    const tpl = BODY_TEMPLATES[id as BodyTemplateId];
    if (!tpl) {
      throw new Error(`Unknown body template ID '${id}'.`);
    }
    return tpl;
  }
}

export const bodyTemplateManager = new BodyTemplateManager();
