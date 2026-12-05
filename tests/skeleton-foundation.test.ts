import { describe, expect, it } from 'vitest';
import { skeletonPipeline } from '../src/engine/SkeletonPipeline';

describe('Human Character Engine — anatomical skeleton foundation', () => {
  it('generates 206 unique adult anatomical reference bones', () => {
    const pkg = skeletonPipeline.generateSkeleton({
      template: 'adult_neutral',
      character: { age: 30, height_cm: 175 },
      skeleton_type: 'anatomical_reference',
    });

    expect(pkg.anatomicalBones).toHaveLength(206);
    const ids = pkg.anatomicalBones.map((bone) => bone.id);
    expect(new Set(ids).size).toBe(206);
  });

  it('has resolvable parent links and reciprocal parent-child relationships', () => {
    const pkg = skeletonPipeline.generateSkeleton({ template: 'adult_neutral' });
    const byId = new Map(pkg.anatomicalBones.map((bone) => [bone.id, bone]));

    const roots = pkg.anatomicalBones.filter((bone) => bone.parentId === null);
    expect(roots).toHaveLength(1);

    for (const bone of pkg.anatomicalBones) {
      if (bone.parentId !== null) {
        const parent = byId.get(bone.parentId);
        expect(parent, `missing parent for ${bone.id}`).toBeDefined();
        expect(parent!.childIds).toContain(bone.id);
      }

      for (const childId of bone.childIds) {
        expect(byId.has(childId), `missing child ${childId} referenced by ${bone.id}`).toBe(true);
        expect(byId.get(childId)!.parentId).toBe(bone.id);
      }
    }
  });

  it('contains finite, non-degenerate bone geometry in the canonical coordinate convention', () => {
    const pkg = skeletonPipeline.generateSkeleton({ template: 'adult_neutral' });

    expect(pkg.metadata.coordinateConvention.handedness).toBe('right-handed');
    expect(pkg.metadata.coordinateConvention.upAxis).toBe('+Y');
    expect(pkg.metadata.coordinateConvention.forwardAxis).toBe('+Z');
    expect(pkg.metadata.coordinateConvention.leftAxis).toBe('+X');

    for (const bone of pkg.anatomicalBones) {
      for (const value of [...bone.headPosition, ...bone.tailPosition, bone.length]) {
        expect(Number.isFinite(value), `non-finite geometry on ${bone.id}`).toBe(true);
      }
      expect(bone.length, `non-positive length on ${bone.id}`).toBeGreaterThan(0);
    }
  });

  it('preserves fused adult bone constituent metadata', () => {
    const pkg = skeletonPipeline.generateSkeleton({ template: 'adult_neutral' });
    const byId = new Map(pkg.anatomicalBones.map((bone) => [bone.id, bone]));

    expect(byId.get('anat_os_coxae_l')?.fusedParts?.map((part) => part.id)).toEqual([
      'ilium_l',
      'ischium_l',
      'pubis_l',
    ]);
    expect(byId.get('anat_sternum')?.fusedParts?.map((part) => part.id)).toEqual([
      'manubrium',
      'sternum_body',
      'xiphoid_process',
    ]);
  });

  it('keeps left and right limb identifiers distinct and anatomically signed', () => {
    const pkg = skeletonPipeline.generateSkeleton({ template: 'adult_neutral' });
    const leftFemur = pkg.anatomicalBones.find((bone) => bone.id === 'anat_femur_l');
    const rightFemur = pkg.anatomicalBones.find((bone) => bone.id === 'anat_femur_r');

    expect(leftFemur).toBeDefined();
    expect(rightFemur).toBeDefined();
    expect(leftFemur!.headPosition[0]).toBeGreaterThan(0);
    expect(rightFemur!.headPosition[0]).toBeLessThan(0);
  });
});
