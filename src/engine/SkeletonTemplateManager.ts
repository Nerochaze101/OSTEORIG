import { STANDARD_COORDINATE_CONVENTION } from './coordinates.ts';
import type { GenerateSkeletonRequest, SkeletonTemplate } from './types.ts';

const TEMPLATES: SkeletonTemplate[] = [
  {
    id: 'adult_neutral',
    name: 'Adult Neutral Human',
    description: 'Balanced adult reference skeleton (172 cm) with neutral biacromial and pelvic proportions.',
    version: '1.0.0',
    defaultAge: 30,
    ageGroup: 'adult',
    sexProfile: 'neutral',
    build: 'average',
    defaultHeightCm: 172,
    defaultRestPose: 'A_POSE',
    coordinateConvention: STANDARD_COORDINATE_CONVENTION,
    proportionsOverride: {},
    mobilityDefaults: {
      hipExtension: 'normal',
      shoulderMobility: 'normal',
      spineMobility: 'normal',
    },
    boneNamingStandard: 'osteorig_v1_blender_gltf',
  },
  {
    id: 'adult_masculine',
    name: 'Adult Masculine Reference',
    description: 'Adult masculine-proportioned reference (177 cm) with broader biacromial clavicle span and narrower pelvic flare.',
    version: '1.0.0',
    defaultAge: 32,
    ageGroup: 'adult',
    sexProfile: 'masculine',
    build: 'average',
    defaultHeightCm: 177,
    defaultRestPose: 'A_POSE',
    coordinateConvention: STANDARD_COORDINATE_CONVENTION,
    proportionsOverride: {},
    mobilityDefaults: {
      hipExtension: 'normal',
      shoulderMobility: 'normal',
      spineMobility: 'normal',
    },
    boneNamingStandard: 'osteorig_v1_blender_gltf',
  },
  {
    id: 'adult_feminine',
    name: 'Adult Feminine Reference',
    description: 'Adult feminine-proportioned reference (164 cm) with wider bi-iliac pelvic aperture and narrower shoulder girdle.',
    version: '1.0.0',
    defaultAge: 29,
    ageGroup: 'adult',
    sexProfile: 'feminine',
    build: 'average',
    defaultHeightCm: 164,
    defaultRestPose: 'A_POSE',
    coordinateConvention: STANDARD_COORDINATE_CONVENTION,
    proportionsOverride: {},
    mobilityDefaults: {
      hipExtension: 'normal',
      shoulderMobility: 'normal',
      spineMobility: 'normal',
    },
    boneNamingStandard: 'osteorig_v1_blender_gltf',
  },
  {
    id: 'elderly_adult',
    name: 'Elderly Adult',
    description: 'Senior adult skeleton (75 yrs) featuring configurable thoracic kyphosis, forward-head posture, and reduced joint ROM.',
    version: '1.0.0',
    defaultAge: 75,
    ageGroup: 'elderly_adult',
    sexProfile: 'neutral',
    build: 'slim',
    defaultHeightCm: 170,
    defaultRestPose: 'A_POSE',
    coordinateConvention: STANDARD_COORDINATE_CONVENTION,
    proportionsOverride: {},
    mobilityDefaults: {
      hipExtension: 'reduced',
      shoulderMobility: 'moderately_reduced',
      spineMobility: 'moderately_reduced',
    },
    boneNamingStandard: 'osteorig_v1_blender_gltf',
  },
  {
    id: 'child',
    name: 'Child (Juvenile)',
    description: 'Juvenile human skeleton (8 yrs, 128 cm) using developmental cranial-to-limb ratios rather than scaled adult proportions.',
    version: '1.0.0',
    defaultAge: 8,
    ageGroup: 'child',
    sexProfile: 'neutral',
    build: 'average',
    defaultHeightCm: 128,
    defaultRestPose: 'A_POSE',
    coordinateConvention: STANDARD_COORDINATE_CONVENTION,
    proportionsOverride: {},
    mobilityDefaults: {
      hipExtension: 'normal',
      shoulderMobility: 'normal',
      spineMobility: 'normal',
    },
    boneNamingStandard: 'osteorig_v1_blender_gltf',
  },
  {
    id: 'adolescent',
    name: 'Adolescent',
    description: 'Adolescent skeleton (14 yrs, 162 cm) capturing pubertal limb elongation and transitional torso ratios.',
    version: '1.0.0',
    defaultAge: 14,
    ageGroup: 'adolescent',
    sexProfile: 'neutral',
    build: 'slim',
    defaultHeightCm: 162,
    defaultRestPose: 'A_POSE',
    coordinateConvention: STANDARD_COORDINATE_CONVENTION,
    proportionsOverride: {},
    mobilityDefaults: {
      hipExtension: 'normal',
      shoulderMobility: 'normal',
      spineMobility: 'normal',
    },
    boneNamingStandard: 'osteorig_v1_blender_gltf',
  },
  {
    id: 'athletic',
    name: 'Athletic Human',
    description: 'Athletic adult skeleton (180 cm) with expanded clavicular span, upright thoracic posture, and full joint mobility.',
    version: '1.0.0',
    defaultAge: 26,
    ageGroup: 'young_adult',
    sexProfile: 'masculine',
    build: 'athletic',
    defaultHeightCm: 180,
    defaultRestPose: 'A_POSE',
    coordinateConvention: STANDARD_COORDINATE_CONVENTION,
    proportionsOverride: {},
    mobilityDefaults: {
      hipExtension: 'normal',
      shoulderMobility: 'normal',
      spineMobility: 'normal',
    },
    boneNamingStandard: 'osteorig_v1_blender_gltf',
  },
  {
    id: 'tall',
    name: 'Tall Human',
    description: 'Tall adult skeleton (194 cm) with lengthened femoral and tibial segments.',
    version: '1.0.0',
    defaultAge: 28,
    ageGroup: 'adult',
    sexProfile: 'neutral',
    build: 'slim',
    defaultHeightCm: 194,
    defaultRestPose: 'A_POSE',
    coordinateConvention: STANDARD_COORDINATE_CONVENTION,
    proportionsOverride: {},
    mobilityDefaults: {
      hipExtension: 'normal',
      shoulderMobility: 'normal',
      spineMobility: 'normal',
    },
    boneNamingStandard: 'osteorig_v1_blender_gltf',
  },
  {
    id: 'short',
    name: 'Short Human',
    description: 'Short-stature adult skeleton (154 cm) preserving adult cranial-to-stature ratio.',
    version: '1.0.0',
    defaultAge: 34,
    ageGroup: 'adult',
    sexProfile: 'neutral',
    build: 'average',
    defaultHeightCm: 154,
    defaultRestPose: 'A_POSE',
    coordinateConvention: STANDARD_COORDINATE_CONVENTION,
    proportionsOverride: {},
    mobilityDefaults: {
      hipExtension: 'normal',
      shoulderMobility: 'normal',
      spineMobility: 'normal',
    },
    boneNamingStandard: 'osteorig_v1_blender_gltf',
  },
];

export class SkeletonTemplateManager {
  private readonly templates = new Map<string, SkeletonTemplate>(
    TEMPLATES.map((t) => [t.id, t])
  );

  listTemplates(): SkeletonTemplate[] {
    return Array.from(this.templates.values());
  }

  hasTemplate(id: string): boolean {
    return this.templates.has(id);
  }

  getTemplate(id: string): SkeletonTemplate {
    const found = this.templates.get(id);
    if (!found) {
      throw new Error(
        `Unknown skeleton template '${id}'. Available templates: ${Array.from(this.templates.keys()).join(', ')}`
      );
    }
    return structuredClone(found);
  }

  selectTemplateForRequest(request: GenerateSkeletonRequest): SkeletonTemplate {
    if (request.template) {
      return this.getTemplate(request.template);
    }

    const age = request.character?.age;
    const ageGroup = request.character?.age_group;
    const sex = request.character?.sex_profile;
    const build = request.character?.build;
    const height = request.character?.height_cm;

    if (ageGroup === 'elderly_adult' || (age !== undefined && age >= 65)) {
      return this.getTemplate('elderly_adult');
    }
    if (ageGroup === 'child' || ageGroup === 'toddler' || ageGroup === 'infant' || (age !== undefined && age < 12)) {
      return this.getTemplate('child');
    }
    if (ageGroup === 'adolescent' || (age !== undefined && age >= 12 && age < 18)) {
      return this.getTemplate('adolescent');
    }
    if (build === 'athletic') {
      return this.getTemplate('athletic');
    }
    if (height !== undefined && height >= 188) {
      return this.getTemplate('tall');
    }
    if (height !== undefined && height <= 158) {
      return this.getTemplate('short');
    }
    if (sex === 'masculine') {
      return this.getTemplate('adult_masculine');
    }
    if (sex === 'feminine') {
      return this.getTemplate('adult_feminine');
    }
    return this.getTemplate('adult_neutral');
  }
}

export const skeletonTemplateManager = new SkeletonTemplateManager();
