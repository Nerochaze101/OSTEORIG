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
});
