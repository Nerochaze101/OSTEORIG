import { describe, expect, it } from 'vitest';
import type { GeneratedSkeletonPackage } from '../src/engine/types';
import type { GeneratedBodyMesh } from '../src/engine/body/bodyTypes';
import { BodySkeletonFittingEngine, BodyTopologyValidator } from '../src/engine/body/BodySkeletonFittingEngine';

const cube: GeneratedBodyMesh = {
  vertexCount: 8,
  triangleCount: 12,
  materialSlots: ['skin'],
  boundingCenter: [0.5, 0.5, 0.5],
  boundingSize: [1, 1, 1],
  primitives: [{
    regionName: 'cube',
    materialIndex: 0,
    positions: [
      0,0,0, 1,0,0, 1,1,0, 0,1,0,
      0,0,1, 1,0,1, 1,1,1, 0,1,1,
    ],
    normals: Array(24).fill(1),
    uvs: Array(16).fill(0),
    indices: [
      0,2,1, 0,3,2, 4,5,6, 4,6,7,
      0,4,7, 0,7,3, 1,2,6, 1,6,5,
      0,1,5, 0,5,4, 3,7,6, 3,6,2,
    ],
  }],
};

function skeletonFixture(): GeneratedSkeletonPackage {
  return {
    metadata: { proportions: { heightMeters: 1 } },
    animationBones: [
      { id: 'inside', isDeforming: true, headPosition: [0.45, 0.5, 0.5], tailPosition: [0.55, 0.5, 0.5] },
      { id: 'outside', isDeforming: true, headPosition: [2, 2, 2], tailPosition: [2.1, 2, 2] },
    ],
  } as unknown as GeneratedSkeletonPackage;
}

describe('BodySkeletonFittingEngine', () => {
  it('measures actual bone-midpoint containment instead of returning a fixed coverage score', () => {
    const result = new BodySkeletonFittingEngine().fitBodyToSkeleton(skeletonFixture(), cube);
    expect(result.fitValidation.jointCoverageScore).toBe(0.5);
    expect(result.fitValidation.warnings.some((warning) => warning.includes('1 of 2'))).toBe(true);
    expect(result.fitValidation.heightAgreementPercent).toBeCloseTo(100);
  });

  it('fails topology validation when vertex attributes or indices are invalid', () => {
    const invalid: GeneratedBodyMesh = {
      ...cube,
      primitives: [{
        ...cube.primitives[0],
        normals: [NaN],
        indices: [0, 1, 99],
      }],
    };
    const report = new BodyTopologyValidator().validateTopology(invalid);
    expect(report.status).toBe('failed');
    expect(report.failedChecks.map((check) => check.code)).toContain('INVALID_VERTEX_ATTRIBUTES');
    expect(report.failedChecks.map((check) => check.code)).toContain('INVALID_TRIANGLE_INDICES');
  });
});
