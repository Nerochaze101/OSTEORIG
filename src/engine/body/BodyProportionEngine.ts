/**
 * BodyProportionEngine: Developmental age profiles, stature scaling, and posture adjustment.
 */

import type { BodyParameters } from './bodyTypes';

export class BodyProportionEngine {
  calculateProportions(params: BodyParameters): {
    heightMeters: number;
    headToBodyRatio: number;
    torsoProportion: number;
    limbProportion: number;
    postureShift: [number, number, number];
  } {
    const heightMeters = params.heightCm / 100;
    let headToBodyRatio = 0.125; // 1:8 adult

    switch (params.ageGroup) {
      case 'infant':
        headToBodyRatio = 0.22; // 1:4.5
        break;
      case 'toddler':
        headToBodyRatio = 0.20; // 1:5
        break;
      case 'child':
        headToBodyRatio = 0.165; // 1:6
        break;
      case 'adolescent':
        headToBodyRatio = 0.135; // 1:7.4
        break;
      default:
        headToBodyRatio = 0.125;
        break;
    }

    let postureShift: [number, number, number] = [0, 0, 0];
    if (params.postureProfile.forwardHead) {
      postureShift[2] += 0.035 * heightMeters; // forward anterior shift
      postureShift[1] -= 0.02 * heightMeters; // slight downward head drop
    }
    if (params.postureProfile.thoracicKyphosis === 'increased' || params.postureProfile.thoracicKyphosis === 'pronounced') {
      postureShift[0] -= 0.025 * heightMeters; // thoracic posterior bow
    }

    return {
      heightMeters,
      headToBodyRatio,
      torsoProportion: params.regions.torsoLength,
      limbProportion: params.regions.thighLength + params.regions.shinLength,
      postureShift,
    };
  }
}

export const bodyProportionEngine = new BodyProportionEngine();
