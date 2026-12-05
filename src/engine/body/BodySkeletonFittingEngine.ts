/**
 * BodySkeletonFittingEngine: measures skeletal landmark containment in the generated body volume.
 * BodyTopologyValidator: validates mesh attributes and geometric topology.
 */

import type { GeneratedSkeletonPackage, Vec3 } from '../types';
import type { GeneratedBodyMesh, SkeletonFitValidation, BodyValidationReport } from './bodyTypes';

type Triangle = [Vec3, Vec3, Vec3];

function rayHitsTriangle(origin: Vec3, direction: Vec3, triangle: Triangle): boolean {
  const [a, b, c] = triangle;
  const e1: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const e2: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const p: Vec3 = [
    direction[1] * e2[2] - direction[2] * e2[1],
    direction[2] * e2[0] - direction[0] * e2[2],
    direction[0] * e2[1] - direction[1] * e2[0],
  ];
  const determinant = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (Math.abs(determinant) < 1e-9) return false;
  const inverse = 1 / determinant;
  const tVec: Vec3 = [origin[0] - a[0], origin[1] - a[1], origin[2] - a[2]];
  const u = (tVec[0] * p[0] + tVec[1] * p[1] + tVec[2] * p[2]) * inverse;
  if (u < -1e-8 || u > 1 + 1e-8) return false;
  const q: Vec3 = [
    tVec[1] * e1[2] - tVec[2] * e1[1],
    tVec[2] * e1[0] - tVec[0] * e1[2],
    tVec[0] * e1[1] - tVec[1] * e1[0],
  ];
  const v = (direction[0] * q[0] + direction[1] * q[1] + direction[2] * q[2]) * inverse;
  if (v < -1e-8 || u + v > 1 + 1e-8) return false;
  const distance = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inverse;
  return distance > 1e-7;
}

function pointInsideMesh(point: Vec3, triangles: Triangle[]): boolean {
  // Three slightly different ray directions reduce shared-edge / shared-vertex ambiguity.
  const directions: Vec3[] = [
    [1, 0.000173, 0.000097],
    [0.000113, 1, 0.000191],
    [0.000157, 0.000131, 1],
  ];
  let insideVotes = 0;
  for (const direction of directions) {
    let intersections = 0;
    for (const triangle of triangles) {
      if (rayHitsTriangle(point, direction, triangle)) intersections++;
    }
    if (intersections % 2 === 1) insideVotes++;
  }
  return insideVotes >= 2;
}

function collectTriangles(mesh: GeneratedBodyMesh): Triangle[] {
  const triangles: Triangle[] = [];
  for (const primitive of mesh.primitives) {
    for (let i = 0; i + 2 < primitive.indices.length; i += 3) {
      const ia = primitive.indices[i] * 3;
      const ib = primitive.indices[i + 1] * 3;
      const ic = primitive.indices[i + 2] * 3;
      const p = primitive.positions;
      if ([p[ia], p[ia + 1], p[ia + 2], p[ib], p[ib + 1], p[ib + 2], p[ic], p[ic + 1], p[ic + 2]].every(Number.isFinite)) {
        triangles.push([
          [p[ia], p[ia + 1], p[ia + 2]],
          [p[ib], p[ib + 1], p[ib + 2]],
          [p[ic], p[ic + 1], p[ic + 2]],
        ]);
      }
    }
  }
  return triangles;
}

export class BodySkeletonFittingEngine {
  fitBodyToSkeleton(skeleton: GeneratedSkeletonPackage, mesh: GeneratedBodyMesh): {
    landmarkPositions: Record<string, Vec3>;
    fitValidation: SkeletonFitValidation;
  } {
    const landmarkPositions: Record<string, Vec3> = {};
    const deformingBones = skeleton.animationBones.filter((bone) => bone.isDeforming);
    for (const bone of skeleton.animationBones) {
      landmarkPositions[bone.id] = [...bone.headPosition];
    }

    const triangles = collectTriangles(mesh);
    let coveredBones = 0;
    for (const bone of deformingBones) {
      const midpoint: Vec3 = [
        (bone.headPosition[0] + bone.tailPosition[0]) * 0.5,
        (bone.headPosition[1] + bone.tailPosition[1]) * 0.5,
        (bone.headPosition[2] + bone.tailPosition[2]) * 0.5,
      ];
      if (triangles.length > 0 && pointInsideMesh(midpoint, triangles)) coveredBones++;
    }

    const jointCoverageScore = deformingBones.length > 0 ? coveredBones / deformingBones.length : 0;
    const skelHeight = skeleton.metadata.proportions.heightMeters;
    const meshHeight = mesh.boundingSize[1];
    const heightDiffPct = skelHeight > 0 ? Math.abs(skelHeight - meshHeight) / skelHeight * 100 : 100;
    const warnings: string[] = [];

    if (heightDiffPct > 5) {
      warnings.push(`Stature discrepancy detected: skeleton height (${skelHeight.toFixed(2)}m) differs from body mesh height (${meshHeight.toFixed(2)}m) by ${heightDiffPct.toFixed(1)}%.`);
    }
    if (deformingBones.length === 0) {
      warnings.push('No deforming animation bones were available for body-fit validation.');
    } else if (jointCoverageScore < 0.9) {
      warnings.push(`Only ${coveredBones} of ${deformingBones.length} deforming bone midpoints (${(jointCoverageScore * 100).toFixed(1)}%) are inside the generated body surface.`);
    }
    if (triangles.length === 0) {
      warnings.push('Body mesh has no valid indexed triangles; geometric containment could not be measured.');
    }

    const fitValidation: SkeletonFitValidation = {
      status: warnings.length === 0 ? 'aligned' : 'adjusted_with_warnings',
      jointCoverageScore,
      heightAgreementPercent: Math.max(0, 100 - heightDiffPct),
      warnings,
    };
    return { landmarkPositions, fitValidation };
  }
}

export class BodyTopologyValidator {
  validateTopology(mesh: GeneratedBodyMesh): BodyValidationReport {
    const failedChecks: Array<{ code: string; name: string; severity: 'error' | 'warning'; message: string }> = [];
    const warnings: Array<{ code: string; name: string; severity: 'warning'; message: string }> = [];
    const passedChecks: Array<{ code: string; name: string }> = [];

    if (mesh.vertexCount < 100) {
      failedChecks.push({
        code: 'LOW_VERTEX_COUNT',
        name: 'Sufficient Vertex Resolution',
        severity: 'error',
        message: `Mesh vertex count (${mesh.vertexCount}) is below the minimum threshold of 100 vertices.`,
      });
    } else {
      passedChecks.push({ code: 'SUFFICIENT_VERTICES', name: 'Sufficient Vertex Resolution' });
    }

    if (mesh.triangleCount < 200) {
      failedChecks.push({
        code: 'LOW_TRIANGLE_COUNT',
        name: 'Sufficient Triangle Resolution',
        severity: 'error',
        message: `Mesh triangle count (${mesh.triangleCount}) is below the minimum threshold of 200 triangles.`,
      });
    } else {
      passedChecks.push({ code: 'SUFFICIENT_TRIANGLES', name: 'Sufficient Triangle Resolution' });
    }

    const validAttributes = mesh.primitives.every((primitive) =>
      primitive.positions.length % 3 === 0 &&
      primitive.normals.length === primitive.positions.length &&
      primitive.uvs.length === primitive.positions.length / 3 * 2 &&
      primitive.positions.every(Number.isFinite) &&
      primitive.normals.every(Number.isFinite) &&
      primitive.uvs.every(Number.isFinite),
    );
    if (validAttributes) passedChecks.push({ code: 'VALID_VERTEX_ATTRIBUTES', name: 'Finite, Matching Vertex Attributes' });
    else failedChecks.push({
      code: 'INVALID_VERTEX_ATTRIBUTES',
      name: 'Finite, Matching Vertex Attributes',
      severity: 'error',
      message: 'One or more primitives contain non-finite or mismatched position, normal, or UV attributes.',
    });

    const validIndices = mesh.primitives.every((primitive) => {
      const count = primitive.positions.length / 3;
      return primitive.indices.length % 3 === 0 &&
        primitive.indices.every((index) => Number.isInteger(index) && index >= 0 && index < count);
    });
    if (validIndices) passedChecks.push({ code: 'VALID_TRIANGLE_INDICES', name: 'Valid Triangle Indices' });
    else failedChecks.push({
      code: 'INVALID_TRIANGLE_INDICES',
      name: 'Valid Triangle Indices',
      severity: 'error',
      message: 'One or more primitives contain invalid triangle indices.',
    });

    const totalChecks = passedChecks.length + failedChecks.length + warnings.length;
    const status = failedChecks.length === 0 ? (warnings.length === 0 ? 'passed' : 'passed_with_warnings') : 'failed';
    return { status, totalChecks, passedCount: passedChecks.length, failedChecks, warnings, passedChecks };
  }
}

export const bodySkeletonFittingEngine = new BodySkeletonFittingEngine();
export const bodyTopologyValidator = new BodyTopologyValidator();
