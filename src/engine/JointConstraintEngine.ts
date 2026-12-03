import { degToRad } from './coordinates.ts';
import type {
  AgeAdaptationProfile,
  AxisLimit,
  ConstraintType,
  JointCategory,
  JointMovementType,
  JointRangeOfMotionLayers,
  JointRotationAxis,
} from './types.ts';

export interface JointConstraintProfileSpec {
  category: JointCategory;
  constraintType: ConstraintType;
  allowedMovements: JointMovementType[];
  axes: Array<{
    role: 'primary' | 'secondary' | 'tertiary';
    axis: 'X' | 'Y' | 'Z';
    minDeg: number;
    maxDeg: number;
    restDeg: number;
    preferredDirection: 'positive' | 'negative' | 'bidirectional';
    positiveMovement: JointMovementType;
    negativeMovement: JointMovementType;
  }>;
  translationLimits?: {
    enabled: boolean;
    minMeters: [number, number, number];
    maxMeters: [number, number, number];
  };
}

/**
 * JointConstraintEngine provides joint-specific anatomical range-of-motion (ROM) presets
 * in degrees (with explicit radian conversion helpers for Three.js/Blender) and applies
 * character-specific mobility restrictions across 3 distinct configuration layers:
 *   1. anatomical (biological human ROM limits)
 *   2. animationRig (practical clean deformation limits)
 *   3. characterRestricted (age/mobility-adjusted limits)
 */
export class JointConstraintEngine {
  getProfileForJointKey(key: string): JointConstraintProfileSpec {
    switch (key) {
      case 'atlanto_occipital':
        return {
          category: 'condyloid',
          constraintType: 'condyloid_2dof',
          allowedMovements: ['flexion', 'extension', 'lateral_flexion'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -20, maxDeg: 25, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'flexion', negativeMovement: 'extension' },
            { role: 'secondary', axis: 'Z', minDeg: -8, maxDeg: 8, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'lateral_flexion', negativeMovement: 'lateral_flexion' },
          ],
        };
      case 'atlanto_axial':
        return {
          category: 'pivot',
          constraintType: 'pivot_1dof',
          allowedMovements: ['axial_rotation'],
          axes: [
            { role: 'primary', axis: 'Y', minDeg: -45, maxDeg: 45, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'axial_rotation', negativeMovement: 'axial_rotation' },
          ],
        };
      case 'cervical_iv':
      case 'neck':
        return {
          category: 'complex_articulation',
          constraintType: 'spherical_3dof',
          allowedMovements: ['flexion', 'extension', 'hyperextension', 'lateral_flexion', 'axial_rotation'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -45, maxDeg: 50, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'flexion', negativeMovement: 'hyperextension' },
            { role: 'secondary', axis: 'Y', minDeg: -50, maxDeg: 50, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'axial_rotation', negativeMovement: 'axial_rotation' },
            { role: 'tertiary', axis: 'Z', minDeg: -35, maxDeg: 35, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'lateral_flexion', negativeMovement: 'lateral_flexion' },
          ],
        };
      case 'thoracic_iv':
      case 'spine_thoracic':
        return {
          category: 'complex_articulation',
          constraintType: 'spherical_3dof',
          allowedMovements: ['flexion', 'extension', 'lateral_flexion', 'axial_rotation'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -20, maxDeg: 35, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'extension' },
            { role: 'secondary', axis: 'Y', minDeg: -30, maxDeg: 30, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'axial_rotation', negativeMovement: 'axial_rotation' },
            { role: 'tertiary', axis: 'Z', minDeg: -20, maxDeg: 20, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'lateral_flexion', negativeMovement: 'lateral_flexion' },
          ],
        };
      case 'lumbar_iv':
      case 'lumbosacral':
      case 'spine_lumbar':
        return {
          category: 'complex_articulation',
          constraintType: 'spherical_3dof',
          allowedMovements: ['flexion', 'extension', 'hyperextension', 'lateral_flexion', 'axial_rotation'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -25, maxDeg: 45, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'hyperextension' },
            { role: 'secondary', axis: 'Z', minDeg: -20, maxDeg: 20, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'lateral_flexion', negativeMovement: 'lateral_flexion' },
            { role: 'tertiary', axis: 'Y', minDeg: -10, maxDeg: 10, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'axial_rotation', negativeMovement: 'axial_rotation' },
          ],
        };
      case 'sternoclavicular':
        return {
          category: 'saddle',
          constraintType: 'saddle_2dof',
          allowedMovements: ['abduction', 'adduction', 'axial_rotation'],
          axes: [
            { role: 'primary', axis: 'Z', minDeg: -10, maxDeg: 35, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'abduction', negativeMovement: 'adduction' },
            { role: 'secondary', axis: 'Y', minDeg: -15, maxDeg: 15, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'axial_rotation', negativeMovement: 'axial_rotation' },
          ],
        };
      case 'acromioclavicular':
      case 'scapulothoracic':
        return {
          category: 'plane_gliding',
          constraintType: 'gliding_planar',
          allowedMovements: ['abduction', 'adduction', 'internal_rotation', 'external_rotation'],
          axes: [
            { role: 'primary', axis: 'Y', minDeg: -15, maxDeg: 20, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'internal_rotation', negativeMovement: 'external_rotation' },
            { role: 'secondary', axis: 'Z', minDeg: -10, maxDeg: 25, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'abduction', negativeMovement: 'adduction' },
          ],
          translationLimits: {
            enabled: true,
            minMeters: [-0.015, -0.02, -0.015],
            maxMeters: [0.015, 0.02, 0.02],
          },
        };
      case 'glenohumeral':
        return {
          category: 'ball_and_socket',
          constraintType: 'spherical_3dof',
          allowedMovements: [
            'flexion',
            'extension',
            'hyperextension',
            'abduction',
            'adduction',
            'internal_rotation',
            'external_rotation',
            'circumduction',
          ],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -50, maxDeg: 165, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'hyperextension' },
            { role: 'secondary', axis: 'Z', minDeg: -45, maxDeg: 170, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'abduction', negativeMovement: 'adduction' },
            { role: 'tertiary', axis: 'Y', minDeg: -85, maxDeg: 75, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'external_rotation', negativeMovement: 'internal_rotation' },
          ],
        };
      case 'humeroulnar':
      case 'humeroradial':
      case 'elbow':
        return {
          category: 'hinge',
          constraintType: 'hinge_1dof',
          allowedMovements: ['flexion', 'extension', 'pronation', 'supination'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: 0, maxDeg: 145, restDeg: 4, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'extension' },
            { role: 'secondary', axis: 'Y', minDeg: -80, maxDeg: 85, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'supination', negativeMovement: 'pronation' },
          ],
        };
      case 'proximal_radioulnar':
      case 'distal_radioulnar':
        return {
          category: 'pivot',
          constraintType: 'pivot_1dof',
          allowedMovements: ['pronation', 'supination'],
          axes: [
            { role: 'primary', axis: 'Y', minDeg: -80, maxDeg: 85, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'supination', negativeMovement: 'pronation' },
          ],
        };
      case 'radiocarpal':
      case 'midcarpal':
        return {
          category: 'condyloid',
          constraintType: 'condyloid_2dof',
          allowedMovements: ['flexion', 'extension', 'hyperextension', 'abduction', 'adduction', 'circumduction'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -70, maxDeg: 75, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'flexion', negativeMovement: 'hyperextension' },
            { role: 'secondary', axis: 'Z', minDeg: -20, maxDeg: 35, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'adduction', negativeMovement: 'abduction' },
          ],
        };
      case 'thumb_cmc':
        return {
          category: 'saddle',
          constraintType: 'saddle_2dof',
          allowedMovements: ['flexion', 'extension', 'abduction', 'adduction', 'circumduction'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -15, maxDeg: 50, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'extension' },
            { role: 'secondary', axis: 'Z', minDeg: -10, maxDeg: 45, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'abduction', negativeMovement: 'adduction' },
          ],
        };
      case 'mcp_finger':
      case 'thumb_mcp':
        return {
          category: 'condyloid',
          constraintType: 'condyloid_2dof',
          allowedMovements: ['flexion', 'extension', 'hyperextension', 'abduction', 'adduction'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -25, maxDeg: 90, restDeg: 4, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'hyperextension' },
            { role: 'secondary', axis: 'Z', minDeg: -15, maxDeg: 15, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'abduction', negativeMovement: 'adduction' },
          ],
        };
      case 'pip_finger':
      case 'dip_finger':
      case 'thumb_ip':
        return {
          category: 'hinge',
          constraintType: 'hinge_1dof',
          allowedMovements: ['flexion', 'extension'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: 0, maxDeg: key === 'dip_finger' ? 75 : 100, restDeg: 5, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'extension' },
          ],
        };
      case 'sacroiliac':
      case 'pubic_symphysis':
        return {
          category: 'plane_gliding',
          constraintType: 'fused_symphysis',
          allowedMovements: ['flexion', 'extension'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -2, maxDeg: 2, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'flexion', negativeMovement: 'extension' },
          ],
          translationLimits: {
            enabled: true,
            minMeters: [-0.002, -0.002, -0.002],
            maxMeters: [0.002, 0.002, 0.002],
          },
        };
      case 'hip':
        return {
          category: 'ball_and_socket',
          constraintType: 'spherical_3dof',
          allowedMovements: [
            'flexion',
            'extension',
            'hyperextension',
            'abduction',
            'adduction',
            'internal_rotation',
            'external_rotation',
            'circumduction',
          ],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -25, maxDeg: 120, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'extension' },
            { role: 'secondary', axis: 'Z', minDeg: -25, maxDeg: 45, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'abduction', negativeMovement: 'adduction' },
            { role: 'tertiary', axis: 'Y', minDeg: -35, maxDeg: 45, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'external_rotation', negativeMovement: 'internal_rotation' },
          ],
        };
      case 'tibiofemoral':
      case 'knee':
        return {
          category: 'hinge',
          constraintType: 'hinge_1dof',
          allowedMovements: ['flexion', 'extension', 'internal_rotation', 'external_rotation'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: 0, maxDeg: 140, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'extension' },
            { role: 'secondary', axis: 'Y', minDeg: -10, maxDeg: 15, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'external_rotation', negativeMovement: 'internal_rotation' },
          ],
        };
      case 'patellofemoral':
        return {
          category: 'plane_gliding',
          constraintType: 'gliding_planar',
          allowedMovements: ['flexion', 'extension'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -5, maxDeg: 25, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'extension' },
          ],
          translationLimits: {
            enabled: true,
            minMeters: [-0.005, -0.025, -0.005],
            maxMeters: [0.005, 0.025, 0.005],
          },
        };
      case 'talocrural':
      case 'ankle':
        return {
          category: 'hinge',
          constraintType: 'hinge_1dof',
          allowedMovements: ['dorsiflexion', 'plantarflexion', 'inversion', 'eversion'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -20, maxDeg: 50, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'plantarflexion', negativeMovement: 'dorsiflexion' },
            { role: 'secondary', axis: 'Z', minDeg: -20, maxDeg: 30, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'inversion', negativeMovement: 'eversion' },
          ],
        };
      case 'subtalar':
        return {
          category: 'plane_gliding',
          constraintType: 'gliding_planar',
          allowedMovements: ['inversion', 'eversion'],
          axes: [
            { role: 'primary', axis: 'Z', minDeg: -20, maxDeg: 30, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'inversion', negativeMovement: 'eversion' },
          ],
        };
      case 'midfoot':
      case 'tarsometatarsal':
        return {
          category: 'plane_gliding',
          constraintType: 'gliding_planar',
          allowedMovements: ['dorsiflexion', 'plantarflexion', 'inversion', 'eversion'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -10, maxDeg: 15, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'plantarflexion', negativeMovement: 'dorsiflexion' },
          ],
        };
      case 'mtp_toe':
        return {
          category: 'condyloid',
          constraintType: 'condyloid_2dof',
          allowedMovements: ['flexion', 'extension', 'abduction', 'adduction'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -65, maxDeg: 40, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'flexion', negativeMovement: 'extension' },
            { role: 'secondary', axis: 'Z', minDeg: -10, maxDeg: 10, restDeg: 0, preferredDirection: 'bidirectional', positiveMovement: 'abduction', negativeMovement: 'adduction' },
          ],
        };
      case 'ip_toe':
      case 'jaw':
      default:
        if (key === 'jaw') {
          return {
            category: 'hinge',
            constraintType: 'hinge_1dof',
            allowedMovements: ['flexion', 'extension'],
            axes: [
              { role: 'primary', axis: 'X', minDeg: 0, maxDeg: 40, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'extension' },
            ],
          };
        }
        return {
          category: 'hinge',
          constraintType: 'hinge_1dof',
          allowedMovements: ['flexion', 'extension'],
          axes: [
            { role: 'primary', axis: 'X', minDeg: -15, maxDeg: 55, restDeg: 0, preferredDirection: 'positive', positiveMovement: 'flexion', negativeMovement: 'extension' },
          ],
        };
    }
  }

  buildRangeOfMotionLayers(
    jointKey: string,
    ageProfile: AgeAdaptationProfile
  ): {
    rotationAxes: JointRotationAxis[];
    rangeOfMotion: JointRangeOfMotionLayers;
    spec: JointConstraintProfileSpec;
  } {
    const spec = this.getProfileForJointKey(jointKey);
    const anatomical: Record<string, AxisLimit> = {};
    const animationRig: Record<string, AxisLimit> = {};
    const characterRestricted: Record<string, AxisLimit> = {};
    const rotationAxes: JointRotationAxis[] = [];

    const axisVectorMap: Record<'X' | 'Y' | 'Z', [number, number, number]> = {
      X: [1, 0, 0],
      Y: [0, 1, 0],
      Z: [0, 0, 1],
    };

    for (const ax of spec.axes) {
      const vec = axisVectorMap[ax.axis];

      anatomical[ax.axis] = {
        axis: ax.axis,
        axisVector: vec,
        minDeg: ax.minDeg,
        maxDeg: ax.maxDeg,
        restDeg: ax.restDeg,
        preferredDirection: ax.preferredDirection,
        positiveMovement: ax.positiveMovement,
        negativeMovement: ax.negativeMovement,
      };

      // Animation rig uses slightly tighter clean-deformation envelopes (~90% of anatomical extreme)
      const rigMin = Math.round(ax.minDeg * 0.92);
      const rigMax = Math.round(ax.maxDeg * 0.92);
      animationRig[ax.axis] = {
        axis: ax.axis,
        axisVector: vec,
        minDeg: rigMin,
        maxDeg: rigMax,
        restDeg: ax.restDeg,
        preferredDirection: ax.preferredDirection,
        positiveMovement: ax.positiveMovement,
        negativeMovement: ax.negativeMovement,
      };

      // Character-restricted layer applies age/mobility profile without mutating hierarchy
      let charMin = rigMin * ageProfile.globalRomScaleFactor;
      let charMax = rigMax * ageProfile.globalRomScaleFactor;

      if (jointKey === 'hip' && ax.axis === 'X' && ax.negativeMovement === 'extension') {
        charMin = rigMin * (1 - ageProfile.hipExtensionReductionFactor);
      }
      if (
        (jointKey === 'glenohumeral' || jointKey === 'sternoclavicular') &&
        ageProfile.shoulderMobilityReductionFactor > 0
      ) {
        const sScale = 1 - ageProfile.shoulderMobilityReductionFactor;
        charMin = rigMin * sScale;
        charMax = rigMax * sScale;
      }

      const finalMin = Math.round(charMin * 10) / 10;
      const finalMax = Math.round(charMax * 10) / 10;

      characterRestricted[ax.axis] = {
        axis: ax.axis,
        axisVector: vec,
        minDeg: finalMin,
        maxDeg: finalMax,
        restDeg: ax.restDeg,
        preferredDirection: ax.preferredDirection,
        positiveMovement: ax.positiveMovement,
        negativeMovement: ax.negativeMovement,
      };

      rotationAxes.push({
        role: ax.role,
        axis: ax.axis,
        vector: vec,
        movements: [ax.positiveMovement, ax.negativeMovement].filter((v, idx, arr) => arr.indexOf(v) === idx),
        minDeg: finalMin,
        maxDeg: finalMax,
        restDeg: ax.restDeg,
        preferredDirection: ax.preferredDirection,
      });
    }

    return {
      rotationAxes,
      rangeOfMotion: { anatomical, animationRig, characterRestricted },
      spec,
    };
  }

  convertAxisLimitsToRadians(limit: AxisLimit): { minRad: number; maxRad: number; restRad: number } {
    return {
      minRad: degToRad(limit.minDeg),
      maxRad: degToRad(limit.maxDeg),
      restRad: degToRad(limit.restDeg),
    };
  }
}

export const jointConstraintEngine = new JointConstraintEngine();
