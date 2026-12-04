/**
 * BodyGeometryGenerator
 *
 * Generates one watertight, continuous human surface from a smooth union of
 * anatomical ellipsoids and bone-aligned capsules. The implicit surface is
 * polygonized with a conforming marching-tetrahedra grid; it is not a stack of
 * disconnected region lofts.
 */

import type { BoneRecord } from '../types';
import type { BodyParameters, BodyQualityLevel, GeneratedBodyMesh, MeshPrimitiveData } from './bodyTypes';

type Point3 = [number, number, number];
type Field = (x: number, y: number, z: number) => number;

function ellipsoidDistance(x: number, y: number, z: number, center: Point3, radii: Point3): number {
  const px = (x - center[0]) / Math.max(1e-5, radii[0]);
  const py = (y - center[1]) / Math.max(1e-5, radii[1]);
  const pz = (z - center[2]) / Math.max(1e-5, radii[2]);
  const k0 = Math.hypot(px, py, pz);
  const k1 = Math.hypot(
    px / Math.max(1e-5, radii[0]),
    py / Math.max(1e-5, radii[1]),
    pz / Math.max(1e-5, radii[2]),
  );
  return k1 > 1e-8 ? k0 * (k0 - 1) / k1 : -Math.min(...radii);
}

function capsuleDistance(x: number, y: number, z: number, a: Point3, b: Point3, radius: number): number {
  const pax = x - a[0], pay = y - a[1], paz = z - a[2];
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const denominator = bax * bax + bay * bay + baz * baz;
  const t = denominator > 1e-10
    ? Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / denominator))
    : 0;
  return Math.hypot(pax - bax * t, pay - bay * t, paz - baz * t) - radius;
}

function smoothUnion(a: number, b: number, blend: number): number {
  const h = Math.max(blend - Math.abs(a - b), 0) / blend;
  return Math.min(a, b) - h * h * blend * 0.25;
}

function buildAnatomicalField(params: BodyParameters, height: number, animationBones: BoneRecord[] = []): Field {
  const r = params.regions;
  const verticalScale = height / Math.max(
    0.5,
    0.08 + r.shinLength + r.thighLength + r.torsoLength + r.neckLength + r.headHeight,
  );
  const ankleY = 0.08 * verticalScale;
  const kneeY = ankleY + r.shinLength * verticalScale;
  const hipY = kneeY + r.thighLength * verticalScale;
  const shoulderY = hipY + r.torsoLength * verticalScale;
  const neckTopY = shoulderY + r.neckLength * verticalScale;
  const headCenterY = neckTopY + r.headHeight * verticalScale * 0.5;
  const torsoMidY = hipY + r.torsoLength * verticalScale * 0.48;
  const chestY = hipY + r.torsoLength * verticalScale * 0.78;
  const kyphosis = params.postureProfile.thoracicKyphosis === 'pronounced' ? 0.055
    : params.postureProfile.thoracicKyphosis === 'increased' ? 0.032
      : params.postureProfile.thoracicKyphosis === 'reduced' ? -0.012 : 0;
  const headForward = params.postureProfile.forwardHead ? 0.035 : 0;
  const boneByName = new Map(animationBones.map((bone) => [bone.name, bone]));
  const bonePoint = (name: string, end: 'head' | 'tail', fallback: Point3): Point3 => {
    const bone = boneByName.get(name);
    const point = bone ? (end === 'head' ? bone.headPosition : bone.tailPosition) : fallback;
    return [point[0], point[1], point[2]];
  };
  const midpoint = (a: Point3, b: Point3): Point3 => [
    (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5,
  ];
  const pelvisHead = bonePoint('pelvis', 'head', [0, hipY, 0]);
  const pelvisTail = bonePoint('pelvis', 'tail', [0, hipY + 0.08, 0]);
  const chestHead = bonePoint('chest', 'head', [0, chestY - 0.08, 0]);
  const chestTail = bonePoint('chest', 'tail', [0, shoulderY, 0]);
  const torsoCenter = midpoint(pelvisTail, chestHead);
  const chestCenter = midpoint(chestHead, chestTail);
  const shoulderCenter = midpoint(
    bonePoint('upper_arm_l', 'head', [r.shoulderWidth * 0.48, shoulderY, 0]),
    bonePoint('upper_arm_r', 'head', [-r.shoulderWidth * 0.48, shoulderY, 0]),
  );
  const neckStart = bonePoint('neck_01', 'head', [0, shoulderY, 0]);
  const neckEnd = bonePoint('neck_02', 'tail', [0, neckTopY, headForward * 0.55]);
  const headStart = bonePoint('head', 'head', [0, neckTopY, headForward]);
  const headEnd = bonePoint('head', 'tail', [0, neckTopY + r.headHeight * verticalScale, headForward]);
  const headCenter = midpoint(headStart, headEnd);
  const hipX = r.hipWidth * 0.235;
  const shoulderX = r.shoulderWidth * 0.48;
  const upperLength = r.upperArmLength * verticalScale;
  const foreLength = r.forearmLength * verticalScale;
  const handLength = r.handLength * verticalScale;
  const armDrop = Math.sin(Math.PI / 4);
  const armOut = Math.cos(Math.PI / 4);
  const shapes: Field[] = [];

  const addEllipsoid = (center: Point3, radii: Point3) =>
    shapes.push((x, y, z) => ellipsoidDistance(x, y, z, center, radii));
  const addCapsule = (a: Point3, b: Point3, radius: number) =>
    shapes.push((x, y, z) => capsuleDistance(x, y, z, a, b, radius));

  // Pelvic bowl, gluteal mass, abdomen, rib cage, and shoulder transition.
  const leftHip = bonePoint('thigh_l', 'head', [hipX, hipY, 0]);
  const rightHip = bonePoint('thigh_r', 'head', [-hipX, hipY, 0]);
  const pelvisCenter = midpoint(leftHip, rightHip);
  addEllipsoid([pelvisCenter[0], pelvisCenter[1] + 0.035, pelvisCenter[2] - 0.012], [r.hipWidth * 0.53, r.torsoLength * verticalScale * 0.19, r.waistDepth * 0.62]);
  addEllipsoid([pelvisCenter[0], pelvisCenter[1] + 0.015, pelvisCenter[2] - 0.045], [r.hipWidth * 0.50, r.torsoLength * verticalScale * 0.17, r.waistDepth * 0.60]);
  addEllipsoid([torsoCenter[0], torsoCenter[1], torsoCenter[2] + 0.006], [r.waistWidth * 0.52, r.torsoLength * verticalScale * 0.22, r.waistDepth * 0.56]);
  addEllipsoid([chestCenter[0], chestCenter[1], chestCenter[2] + kyphosis], [r.chestWidth * 0.53, r.torsoLength * verticalScale * 0.27, r.chestDepth * 0.56]);
  addEllipsoid([shoulderCenter[0], shoulderCenter[1] - 0.025, shoulderCenter[2] + kyphosis * 0.65], [r.shoulderWidth * 0.50, r.torsoLength * verticalScale * 0.13, r.chestDepth * 0.48]);

  // Neck and cranium; forward-head posture shifts the head without detaching it.
  addCapsule(neckStart, neckEnd, r.neckThickness * 0.43);
  addEllipsoid(headCenter, [r.headWidth * 0.52, r.headHeight * verticalScale * 0.52, r.headDepth * 0.52]);
  addEllipsoid([headCenter[0], headCenter[1] - r.headHeight * verticalScale * 0.20, headCenter[2] + r.headDepth * 0.10], [r.jawWidth * 0.52, r.headHeight * verticalScale * 0.27, r.headDepth * 0.46]);

  // Deltoids, upper arms, forearms, wrists, and palms in a relaxed A-pose.
  for (const side of [-1, 1]) {
    const suffix = side > 0 ? 'l' : 'r';
    const shoulder: Point3 = bonePoint(`upper_arm_${suffix}`, 'head', [side * shoulderX, shoulderY - 0.035, 0]);
    const elbow: Point3 = bonePoint(`upper_arm_${suffix}`, 'tail', [
      shoulder[0] + side * upperLength * armOut, shoulder[1] - upperLength * armDrop, 0.006,
    ]);
    const wrist: Point3 = bonePoint(`forearm_${suffix}`, 'tail', [
      elbow[0] + side * foreLength * armOut, elbow[1] - foreLength * armDrop, 0.012,
    ]);
    const palm: Point3 = bonePoint(`hand_${suffix}`, 'tail', [
      wrist[0] + side * handLength * 0.24, wrist[1] - handLength * 0.68, 0.018,
    ]);
    addEllipsoid([shoulder[0], shoulder[1] + 0.005, shoulder[2]], [r.upperArmThickness * 0.78, r.upperArmThickness * 0.82, r.upperArmThickness * 0.85]);
    addCapsule(shoulder, elbow, r.upperArmThickness * 0.48);
    addEllipsoid(elbow, [r.upperArmThickness * 0.48, r.upperArmThickness * 0.48, r.upperArmThickness * 0.48]);
    addCapsule(elbow, wrist, r.forearmThickness * 0.48);
    addEllipsoid(wrist, [r.forearmThickness * 0.48, r.forearmThickness * 0.48, r.forearmThickness * 0.48]);
    addEllipsoid(palm, [r.handWidth * 0.48, handLength * 0.43, handLength * 0.30]);
    // Thumb web and a restrained five-digit fan keep the hand silhouette human.
    const thumb: Point3 = [palm[0] - side * r.handWidth * 0.42, palm[1] - handLength * 0.08, palm[2] + 0.012];
    addCapsule(palm, thumb, r.handWidth * 0.105);
    for (let digit = 0; digit < 4; digit++) {
      const spread = (digit - 1.5) * r.handWidth * 0.18;
      const start: Point3 = [palm[0] + spread, palm[1] - handLength * 0.24, palm[2] + 0.006];
      const end: Point3 = [start[0] + spread * 0.42, start[1] - handLength * (digit === 1 || digit === 2 ? 0.34 : 0.28), start[2] + 0.002];
      addCapsule(start, end, r.handWidth * 0.055);
    }
  }

  // Gluteal/hip transitions, thighs, knees, calves, ankles, and feet.
  for (const side of [-1, 1]) {
    const suffix = side > 0 ? 'l' : 'r';
    const x = side * hipX;
    const hip: Point3 = bonePoint(`thigh_${suffix}`, 'head', [x, hipY + 0.015, -0.004]);
    const knee: Point3 = bonePoint(`thigh_${suffix}`, 'tail', [x * 1.02, kneeY, 0.006]);
    const ankle: Point3 = bonePoint(`shin_${suffix}`, 'tail', [x * 1.04, ankleY, 0.012]);
    const footEnd: Point3 = bonePoint(`foot_${suffix}`, 'tail', [x * 1.04, ankleY - 0.005, 0.18]);
    const thighRadius = r.thighCircumference / (2 * Math.PI);
    const calfRadius = r.calfCircumference / (2 * Math.PI);
    addEllipsoid([x, hipY + 0.01, -0.025], [r.thighCircumference * 0.19, r.thighLength * verticalScale * 0.23, r.thighCircumference * 0.19]);
    addCapsule(hip, knee, thighRadius * 0.98);
    addEllipsoid(knee, [thighRadius * 0.88, thighRadius * 0.90, thighRadius * 0.88]);
    addCapsule(knee, ankle, calfRadius * 1.06);
    addEllipsoid(midpoint(ankle, footEnd), [r.footWidth * 0.52, 0.055 * verticalScale, r.footLength * 0.53]);
    addEllipsoid([x * 1.04, ankleY + 0.012, -0.005], [calfRadius * 0.72, calfRadius * 0.92, calfRadius * 0.72]);
  }

  return (x, y, z) => {
    let distance = Infinity;
    for (const shape of shapes) distance = smoothUnion(distance, shape(x, y, z), 0.035);
    return distance;
  };
}

export class BodyGeometryGenerator {
  generateMesh(params: BodyParameters, quality: BodyQualityLevel = 'standard', animationBones: BoneRecord[] = []): GeneratedBodyMesh {
    const height = params.heightCm / 100;
    const nx = quality === 'high' ? 56 : quality === 'standard' ? 44 : 32;
    const ny = quality === 'high' ? 112 : quality === 'standard' ? 88 : 64;
    const nz = quality === 'high' ? 48 : quality === 'standard' ? 40 : 32;
    const bounds = (() => {
      if (animationBones.length === 0) {
        return {
          minX: -0.92, maxX: 0.92,
          minY: -0.035, maxY: height + 0.035,
          minZ: -0.34, maxZ: 0.42,
        };
      }
      const points = animationBones.flatMap((bone) => [bone.headPosition, bone.tailPosition]);
      const min = [0, 1, 2].map((axis) => Math.min(...points.map((point) => point[axis])));
      const max = [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis])));
      return {
        minX: min[0] - 0.22, maxX: max[0] + 0.22,
        minY: min[1] - 0.055, maxY: max[1] + 0.055,
        minZ: min[2] - 0.22, maxZ: max[2] + 0.22,
      };
    })();
    const dx = (bounds.maxX - bounds.minX) / nx;
    const dy = (bounds.maxY - bounds.minY) / ny;
    const dz = (bounds.maxZ - bounds.minZ) / nz;
    const field = buildAnatomicalField(params, height, animationBones);
    const grid = new Float32Array((nx + 1) * (ny + 1) * (nz + 1));
    const gridIndex = (x: number, y: number, z: number) => (z * (ny + 1) + y) * (nx + 1) + x;

    for (let z = 0; z <= nz; z++) {
      for (let y = 0; y <= ny; y++) {
        for (let x = 0; x <= nx; x++) {
          grid[gridIndex(x, y, z)] = field(
            bounds.minX + x * dx,
            bounds.minY + y * dy,
            bounds.minZ + z * dz,
          );
        }
      }
    }

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const edgeVertices = new Map<string, number>();
    const corners: Array<[number, number, number]> = [
      [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
      [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
    ];
    const tetrahedra = [
      [0, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6],
      [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6],
    ];
    const tetraEdges = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
    const gradient = (point: Point3): Point3 => {
      const e = 0.0015;
      return [
        field(point[0] + e, point[1], point[2]) - field(point[0] - e, point[1], point[2]),
        field(point[0], point[1] + e, point[2]) - field(point[0], point[1] - e, point[2]),
        field(point[0], point[1], point[2] + e) - field(point[0], point[1], point[2] - e),
      ];
    };
    const getEdgeVertex = (
      idA: number, idB: number, valueA: number, valueB: number,
      pointA: Point3, pointB: Point3,
    ): number => {
      const key = idA < idB ? `${idA}:${idB}` : `${idB}:${idA}`;
      const cached = edgeVertices.get(key);
      if (cached !== undefined) return cached;
      const denominator = valueA - valueB;
      const t = Math.abs(denominator) > 1e-12 ? Math.max(0, Math.min(1, valueA / denominator)) : 0.5;
      const point: Point3 = [
        pointA[0] + (pointB[0] - pointA[0]) * t,
        pointA[1] + (pointB[1] - pointA[1]) * t,
        pointA[2] + (pointB[2] - pointA[2]) * t,
      ];
      const vertexIndex = positions.length / 3;
      positions.push(...point);
      const g = gradient(point);
      const length = Math.hypot(...g) || 1;
      normals.push(g[0] / length, g[1] / length, g[2] / length);
      uvs.push(Math.atan2(point[2], point[0]) / (Math.PI * 2) + 0.5, point[1] / height);
      edgeVertices.set(key, vertexIndex);
      return vertexIndex;
    };
    const addOrientedTriangle = (a: number, b: number, c: number) => {
      const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
      const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
      const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2];
      const ab: Point3 = [bx - ax, by - ay, bz - az];
      const ac: Point3 = [cx - ax, cy - ay, cz - az];
      const face: Point3 = [
        ab[1] * ac[2] - ab[2] * ac[1],
        ab[2] * ac[0] - ab[0] * ac[2],
        ab[0] * ac[1] - ab[1] * ac[0],
      ];
      const center: Point3 = [(ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3];
      const outward = gradient(center);
      if (face[0] * outward[0] + face[1] * outward[1] + face[2] * outward[2] < 0) {
        indices.push(a, c, b);
      } else {
        indices.push(a, b, c);
      }
    };

    for (let z = 0; z < nz; z++) {
      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++) {
          const cubeIds = corners.map(([ox, oy, oz]) => gridIndex(x + ox, y + oy, z + oz));
          const cubePoints = corners.map(([ox, oy, oz]) => [
            bounds.minX + (x + ox) * dx,
            bounds.minY + (y + oy) * dy,
            bounds.minZ + (z + oz) * dz,
          ] as Point3);
          const cubeValues = cubeIds.map((id) => grid[id]);
          const minValue = Math.min(...cubeValues);
          const maxValue = Math.max(...cubeValues);
          if (minValue > 0 || maxValue < 0) continue;

          for (const tetra of tetrahedra) {
            const crossings: number[] = [];
            for (const [ea, eb] of tetraEdges) {
              const a = tetra[ea], b = tetra[eb];
              const va = cubeValues[a], vb = cubeValues[b];
              if ((va < 0 && vb >= 0) || (vb < 0 && va >= 0)) {
                crossings.push(getEdgeVertex(
                  cubeIds[a], cubeIds[b], va, vb, cubePoints[a], cubePoints[b],
                ));
              }
            }
            if (crossings.length < 3) continue;
            const unique = [...new Set(crossings)];
            if (unique.length < 3) continue;
            const center: Point3 = [0, 0, 0];
            for (const index of unique) {
              center[0] += positions[index * 3] / unique.length;
              center[1] += positions[index * 3 + 1] / unique.length;
              center[2] += positions[index * 3 + 2] / unique.length;
            }
            const normal = gradient(center);
            const normalLength = Math.hypot(...normal) || 1;
            const n: Point3 = [normal[0] / normalLength, normal[1] / normalLength, normal[2] / normalLength];
            const first = unique[0];
            const u: Point3 = [
              positions[first * 3] - center[0],
              positions[first * 3 + 1] - center[1],
              positions[first * 3 + 2] - center[2],
            ];
            const uLength = Math.hypot(...u) || 1;
            u[0] /= uLength; u[1] /= uLength; u[2] /= uLength;
            const v: Point3 = [
              n[1] * u[2] - n[2] * u[1],
              n[2] * u[0] - n[0] * u[2],
              n[0] * u[1] - n[1] * u[0],
            ];
            unique.sort((a, b) => {
              const angle = (index: number) => {
                const px = positions[index * 3] - center[0];
                const py = positions[index * 3 + 1] - center[1];
                const pz = positions[index * 3 + 2] - center[2];
                return Math.atan2(px * v[0] + py * v[1] + pz * v[2], px * u[0] + py * u[1] + pz * u[2]);
              };
              return angle(a) - angle(b);
            });
            for (let i = 1; i < unique.length - 1; i++) {
              addOrientedTriangle(unique[0], unique[i], unique[i + 1]);
            }
          }
        }
      }
    }

    if (positions.length === 0 || indices.length === 0) {
      throw new Error('Implicit body surface generation produced an empty mesh; check body dimensions and grid bounds.');
    }

    const min: Point3 = [Infinity, Infinity, Infinity];
    const max: Point3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis], positions[i + axis]);
        max[axis] = Math.max(max[axis], positions[i + axis]);
      }
    }

    const primitive: MeshPrimitiveData = {
      positions, normals, uvs, indices, materialIndex: 0, regionName: 'continuous_body_surface',
    };
    return {
      vertexCount: positions.length / 3,
      triangleCount: indices.length / 3,
      materialSlots: ['AnatomicalSkinPBR'],
      primitives: [primitive],
      boundingCenter: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
      boundingSize: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    };
  }
}

export const bodyGeometryGenerator = new BodyGeometryGenerator();
