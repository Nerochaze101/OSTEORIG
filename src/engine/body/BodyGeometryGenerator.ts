/**
 * BodyGeometryGenerator: Generates smooth, continuous organic human body mesh geometry
 * with anatomically contoured cross-sections from head to feet.
 */

import type { BodyParameters, BodyQualityLevel, GeneratedBodyMesh, MeshPrimitiveData } from './bodyTypes';

export class BodyGeometryGenerator {
  generateMesh(params: BodyParameters, quality: BodyQualityLevel = 'standard'): GeneratedBodyMesh {
    const scale = params.overallScale;
    const reg = params.regions;
    const primitives: MeshPrimitiveData[] = [];

    const radialSegs = quality === 'high' ? 32 : quality === 'standard' ? 20 : 12;
    const h = params.heightCm / 100;

    let totalVerts = 0;
    let totalTris = 0;

    // Helper to generate organic interpolated lofted body sections (smooth contours instead of disjoint cylinders)
    const addLoftedSegment = (
      name: string,
      yStart: number,
      yEnd: number,
      radiusProfile: (v: number) => { rx: number; rz: number; cx?: number; cz?: number },
      segCount = 12,
      materialIdx = 0
    ) => {
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      const rings = segCount + 1;
      for (let i = 0; i < rings; i++) {
        const v = i / segCount;
        const y = yStart * (1 - v) + yEnd * v;
        const prof = radiusProfile(v);
        const rx = prof.rx;
        const rz = prof.rz;
        const cx = prof.cx ?? 0;
        const cz = prof.cz ?? 0;

        for (let j = 0; j <= radialSegs; j++) {
          const u = j / radialSegs;
          const theta = u * Math.PI * 2;
          const cos = Math.cos(theta);
          const sin = Math.sin(theta);

          // Elliptical organic contour cross section
          const x = cx + cos * rx;
          const z = cz + sin * rz;

          // Approximate normal for smooth PBR lighting
          const nx = cos / (rx || 0.01);
          const nz = sin / (rz || 0.01);
          const nLen = Math.hypot(nx, nz) || 1;

          positions.push(x, y, z);
          normals.push(nx / nLen, 0.1, nz / nLen);
          uvs.push(u, v);
        }
      }

      const rowSize = radialSegs + 1;
      for (let i = 0; i < segCount; i++) {
        for (let j = 0; j < radialSegs; j++) {
          const first = i * rowSize + j;
          const second = first + rowSize;

          indices.push(first, second, first + 1);
          indices.push(second, second + 1, first + 1);
          totalTris += 2;
        }
      }

      totalVerts += positions.length / 3;
      primitives.push({
        positions,
        normals,
        uvs,
        indices,
        materialIndex: materialIdx,
        regionName: name,
      });
    };

    // 1. Head & Jaw Contour (y: 1.48h -> 1.72h)
    addLoftedSegment('head_neck', 1.34 * h, 1.70 * h, (v) => {
      if (v < 0.22) {
        // Neck transition
        const t = v / 0.22;
        return { rx: reg.neckThickness * (1 - t * 0.1), rz: reg.neckThickness * 0.9 };
      } else if (v < 0.55) {
        // Jaw & Chin
        const t = (v - 0.22) / 0.33;
        return { rx: reg.jawWidth * (0.7 + t * 0.3), rz: reg.headDepth * (0.6 + t * 0.4) };
      } else {
        // Cranium / Head top
        const t = (v - 0.55) / 0.45;
        const taper = Math.sin(t * Math.PI * 0.5);
        return { rx: reg.headWidth * (1.0 - taper * 0.15), rz: reg.headDepth * (1.0 - taper * 0.1) };
      }
    }, 14);

    // 2. Torso / Chest / Abdomen / Pelvis continuous organic contour (y: 0.70h -> 1.34h)
    addLoftedSegment('torso_pelvis', 0.70 * h, 1.34 * h, (v) => {
      // v=0 is pelvis/hips, v=0.4 is waist, v=0.75 is chest, v=1.0 is shoulders/collar
      if (v < 0.25) {
        // Pelvis & Hips
        const t = v / 0.25;
        return { rx: reg.hipWidth * 0.5 * (0.9 + t * 0.1), rz: reg.waistDepth * 0.95 };
      } else if (v < 0.52) {
        // Waist & Abdomen
        const t = (v - 0.25) / 0.27;
        const bulge = Math.sin(t * Math.PI) * (reg.abdomenVolume - 1.0) * 0.15;
        return { rx: (reg.waistWidth + bulge) * 0.5, rz: (reg.waistDepth + bulge) * 0.5 };
      } else if (v < 0.82) {
        // Ribcage & Chest
        const t = (v - 0.52) / 0.30;
        return { rx: reg.chestWidth * 0.5 * (0.8 + t * 0.2), rz: reg.chestDepth * 0.55 };
      } else {
        // Shoulders
        const t = (v - 0.82) / 0.18;
        return { rx: reg.shoulderWidth * 0.5 * (0.85 + t * 0.15), rz: reg.chestDepth * 0.5 };
      }
    }, 20);

    // 3. Left Arm (Shoulder -> Upper Arm -> Forearm -> Hand)
    const armLen = reg.upperArmLength * h;
    const forearmLen = reg.forearmLength * h;
    const handLen = reg.handLength * h;
    const shoulderX = reg.shoulderWidth * 0.46;

    addLoftedSegment('arm_l', 0.0, 1.0, (v) => {
      // Sloped from shoulder down to hand
      const x = shoulderX + v * (armLen + forearmLen + handLen) * 0.35;
      const y = (1.30 * h) - v * (armLen + forearmLen + handLen);
      const r = v < 0.4 ? reg.upperArmThickness : v < 0.75 ? reg.forearmThickness : 0.045 * scale;
      return { rx: r, rz: r, cx: x, cz: 0 };
    }, 16);

    // 4. Right Arm
    addLoftedSegment('arm_r', 0.0, 1.0, (v) => {
      const x = -shoulderX - v * (armLen + forearmLen + handLen) * 0.35;
      const y = (1.30 * h) - v * (armLen + forearmLen + handLen);
      const r = v < 0.4 ? reg.upperArmThickness : v < 0.75 ? reg.forearmThickness : 0.045 * scale;
      return { rx: r, rz: r, cx: x, cz: 0 };
    }, 16);

    // 5. Left Leg (Hip -> Thigh -> Calf -> Foot)
    const thighLen = reg.thighLength * h;
    const shinLen = reg.shinLength * h;
    const footLen = reg.footLength * h;
    const hipX = reg.hipWidth * 0.32;

    addLoftedSegment('leg_l', 0.0, 1.0, (v) => {
      const y = (0.72 * h) - v * (thighLen + shinLen + footLen);
      const r = v < 0.45 ? reg.thighCircumference * 0.15 : v < 0.85 ? reg.calfCircumference * 0.13 : 0.06 * scale;
      return { rx: r, rz: r * 1.1, cx: hipX, cz: v > 0.88 ? -footLen * 0.3 : 0 };
    }, 18);

    // 6. Right Leg
    addLoftedSegment('leg_r', 0.0, 1.0, (v) => {
      const y = (0.72 * h) - v * (thighLen + shinLen + footLen);
      const r = v < 0.45 ? reg.thighCircumference * 0.15 : v < 0.85 ? reg.calfCircumference * 0.13 : 0.06 * scale;
      return { rx: r, rz: r * 1.1, cx: -hipX, cz: v > 0.88 ? -footLen * 0.3 : 0 };
    }, 18);

    return {
      vertexCount: totalVerts,
      triangleCount: totalTris,
      materialSlots: ['OrganicSkinMaterial'],
      primitives,
      boundingCenter: [0, h * 0.5, 0],
      boundingSize: [reg.shoulderWidth, h, reg.chestDepth],
    };
  }
}

export const bodyGeometryGenerator = new BodyGeometryGenerator();
