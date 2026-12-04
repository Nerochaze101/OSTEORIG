import type { BoneRecord, Vec3 } from '../types';
import type { GeneratedBodyMesh } from './bodyTypes';

export interface SkinningDiagnostics {
  jointCount: number;
  vertexCount: number;
  zeroLengthBones: string[];
  maxWeightSumError: number;
  unweightedVertexCount: number;
}

export interface SkinnedBodyMesh extends GeneratedBodyMesh {
  /** Four joint indices per vertex, flattened in vertex order. */
  joints0: number[];
  /** Four normalized weights per vertex, flattened in vertex order. */
  weights0: number[];
  /** Joint table; index positions are the JOINTS_0 indices. */
  jointNames: string[];
  skinningDiagnostics: SkinningDiagnostics;
}

const EPSILON_SQUARED = 1e-10;
const MAX_INFLUENCES = 4;

function influenceSigma(region: BoneRecord['region']): number {
  if (region === 'spine' || region === 'thorax' || region === 'pelvis') return 0.105;
  if (region === 'hand' || region === 'foot') return 0.045;
  if (region === 'skull') return 0.065;
  return 0.075;
}

function distanceSquaredToSegment(point: Vec3, start: Vec3, end: Vec3): number {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const lengthSquared = dx * dx + dy * dy + dz * dz;
  if (lengthSquared <= EPSILON_SQUARED) {
    const px = point[0] - start[0];
    const py = point[1] - start[1];
    const pz = point[2] - start[2];
    return px * px + py * py + pz * pz;
  }
  const t = Math.max(0, Math.min(1, (
    (point[0] - start[0]) * dx +
    (point[1] - start[1]) * dy +
    (point[2] - start[2]) * dz
  ) / lengthSquared));
  const qx = start[0] + t * dx;
  const qy = start[1] + t * dy;
  const qz = start[2] + t * dz;
  const ex = point[0] - qx;
  const ey = point[1] - qy;
  const ez = point[2] - qz;
  return ex * ex + ey * ey + ez * ez;
}

export class BodySkinningEngine {
  bind(mesh: GeneratedBodyMesh, animationBones: BoneRecord[]): SkinnedBodyMesh {
    const deformBones = animationBones.filter((bone) => bone.isDeforming);
    if (deformBones.length === 0) {
      throw new Error('Cannot skin body mesh: animation skeleton contains no deforming bones.');
    }

    const jointNames = deformBones.map((bone) => bone.name);
    const segments = deformBones.map((bone, index) => ({
      index,
      name: bone.name,
      head: bone.headPosition,
      tail: bone.tailPosition,
      sigma: influenceSigma(bone.region),
      zeroLength: (() => {
        const dx = bone.tailPosition[0] - bone.headPosition[0];
        const dy = bone.tailPosition[1] - bone.headPosition[1];
        const dz = bone.tailPosition[2] - bone.headPosition[2];
        return dx * dx + dy * dy + dz * dz <= EPSILON_SQUARED;
      })(),
    }));
    const zeroLengthBones = segments.filter((segment) => segment.zeroLength).map((segment) => segment.name);
    const joints0: number[] = [];
    const weights0: number[] = [];
    let vertexCount = 0;
    let unweightedVertexCount = 0;
    let maxWeightSumError = 0;

    for (const primitive of mesh.primitives) {
      if (primitive.positions.length % 3 !== 0) {
        throw new Error(`Mesh primitive '${primitive.regionName}' has an invalid position attribute length.`);
      }
      const count = primitive.positions.length / 3;
      if (primitive.normals.length !== primitive.positions.length || primitive.uvs.length !== count * 2) {
        throw new Error(`Mesh primitive '${primitive.regionName}' has mismatched vertex attributes.`);
      }
      for (let vertex = 0; vertex < count; vertex++) {
        const offset = vertex * 3;
        const point: Vec3 = [
          primitive.positions[offset],
          primitive.positions[offset + 1],
          primitive.positions[offset + 2],
        ];
        if (!point.every(Number.isFinite)) {
          throw new Error(`Mesh primitive '${primitive.regionName}' contains a non-finite vertex.`);
        }

        const nearest = segments
          .filter((segment) => !segment.zeroLength)
          .map((segment) => ({
            index: segment.index,
            distanceSquared: distanceSquaredToSegment(point, segment.head, segment.tail),
            sigma: segment.sigma,
          }))
          .sort((a, b) => a.distanceSquared - b.distanceSquared || a.index - b.index)
          .slice(0, MAX_INFLUENCES);

        if (nearest.length === 0) {
          unweightedVertexCount++;
          throw new Error('Cannot skin body mesh: all deforming animation bones have zero length.');
        }

        // Gaussian distance falloff gives adjacent segments a smooth transition at joints.
        // Subtract the nearest distance before exponentiation to avoid underflow while
        // preserving the exact normalized relative influence ratios.
        const nearestDistance = nearest[0].distanceSquared;
        const raw = nearest.map((item) => Math.exp(
          -(item.distanceSquared - nearestDistance) / (2 * item.sigma * item.sigma),
        ));
        const total = raw.reduce((sum, value) => sum + value, 0);
        const normalized = raw.map((value) => value / total);
        const sumError = Math.abs(normalized.reduce((sum, value) => sum + value, 0) - 1);
        maxWeightSumError = Math.max(maxWeightSumError, sumError);

        for (let influence = 0; influence < MAX_INFLUENCES; influence++) {
          joints0.push(nearest[influence]?.index ?? nearest[0].index);
          weights0.push(normalized[influence] ?? 0);
        }
        vertexCount++;
      }
    }

    if (vertexCount !== mesh.vertexCount) {
      throw new Error(`Mesh vertex count mismatch: metadata says ${mesh.vertexCount}, skinning processed ${vertexCount}.`);
    }
    if (maxWeightSumError > 1e-5 || weights0.some((weight) => !Number.isFinite(weight) || weight < 0)) {
      throw new Error('Skinning weights failed normalization or finite-value validation.');
    }

    return {
      ...mesh,
      joints0,
      weights0,
      jointNames,
      skinningDiagnostics: {
        jointCount: jointNames.length,
        vertexCount,
        zeroLengthBones,
        maxWeightSumError,
        unweightedVertexCount,
      },
    };
  }
}

export const bodySkinningEngine = new BodySkinningEngine();
