import { describe, expect, it } from 'vitest';
import { bodyParameterEngine } from '../src/engine/body/BodyParameterEngine';
import { BodyGeometryGenerator } from '../src/engine/body/BodyGeometryGenerator';

describe('BodyGeometryGenerator continuous surface', () => {
  it('generates one finite, closed anatomical surface within the requested height', () => {
    const { params } = bodyParameterEngine.buildParameters({
      skeleton_id: 'geometry-test',
      template_id: 'adult_male',
      height_cm: 178,
    });
    const mesh = new BodyGeometryGenerator().generateMesh(params, 'preview');

    expect(mesh.primitives).toHaveLength(1);
    expect(mesh.primitives[0].regionName).toBe('continuous_body_surface');
    expect(mesh.vertexCount).toBeGreaterThan(500);
    expect(mesh.triangleCount).toBeGreaterThan(500);
    expect(mesh.primitives[0].positions.every(Number.isFinite)).toBe(true);
    expect(mesh.primitives[0].normals.every(Number.isFinite)).toBe(true);
    expect(mesh.boundingSize[1]).toBeGreaterThan(1.6);
    expect(mesh.boundingSize[1]).toBeLessThan(1.9);
    expect(mesh.boundingCenter[1] * 2).toBeGreaterThan(1.6);

    // A closed manifold has exactly two incident triangles for each undirected edge.
    const edgeUse = new Map<string, number>();
    const indices = mesh.primitives[0].indices;
    for (let i = 0; i < indices.length; i += 3) {
      const triangle = [indices[i], indices[i + 1], indices[i + 2]];
      for (let edge = 0; edge < 3; edge++) {
        const a = triangle[edge];
        const b = triangle[(edge + 1) % 3];
        const key = a < b ? `${a}:${b}` : `${b}:${a}`;
        edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
      }
    }
    expect([...edgeUse.values()].every((count) => count === 2)).toBe(true);
  });

  it('uses supplied skeleton landmarks instead of template-only body placement', () => {
    const { params } = bodyParameterEngine.buildParameters({
      skeleton_id: 'anchored-geometry-test',
      template_id: 'adult_male',
      height_cm: 178,
    });
    const offset: [number, number, number] = [0.24, 0.18, 0.11];
    const source: Array<[string, [number, number, number], [number, number, number]]> = [
      ['pelvis', [0, 0.92, 0], [0, 1.02, 0]],
      ['chest', [0, 1.28, 0], [0, 1.48, 0]],
      ['neck_01', [0, 1.48, 0], [0, 1.55, 0]],
      ['neck_02', [0, 1.55, 0], [0, 1.62, 0]],
      ['head', [0, 1.62, 0], [0, 1.78, 0]],
      ['upper_arm_l', [0.22, 1.43, 0], [0.48, 1.22, 0]],
      ['forearm_l', [0.48, 1.22, 0], [0.69, 1.02, 0]],
      ['hand_l', [0.69, 1.02, 0], [0.78, 0.91, 0]],
      ['upper_arm_r', [-0.22, 1.43, 0], [-0.48, 1.22, 0]],
      ['forearm_r', [-0.48, 1.22, 0], [-0.69, 1.02, 0]],
      ['hand_r', [-0.69, 1.02, 0], [-0.78, 0.91, 0]],
      ['thigh_l', [0.11, 0.91, 0], [0.11, 0.49, 0]],
      ['shin_l', [0.11, 0.49, 0], [0.11, 0.08, 0]],
      ['foot_l', [0.11, 0.08, 0], [0.11, 0.04, 0.18]],
      ['thigh_r', [-0.11, 0.91, 0], [-0.11, 0.49, 0]],
      ['shin_r', [-0.11, 0.49, 0], [-0.11, 0.08, 0]],
      ['foot_r', [-0.11, 0.08, 0], [-0.11, 0.04, 0.18]],
    ];
    const baseBones = source.map(([name, head, tail]) => ({
      id: name, name, headPosition: head, tailPosition: tail,
    })) as any;
    const translatedBones = source.map(([name, head, tail]) => ({
      id: name,
      name,
      headPosition: head.map((v, i) => v + offset[i]) as [number, number, number],
      tailPosition: tail.map((v, i) => v + offset[i]) as [number, number, number],
    })) as any;

    const generator = new BodyGeometryGenerator();
    const baseline = generator.generateMesh(params, 'preview', baseBones);
    const translated = generator.generateMesh(params, 'preview', translatedBones);
    for (let axis = 0; axis < 3; axis++) {
      expect(translated.boundingCenter[axis] - baseline.boundingCenter[axis]).toBeCloseTo(offset[axis], 1);
    }
  });

});
