import type { BoneMappingEntry, BoneRecord, HierarchyNode } from './types.ts';

export class BoneHierarchyGenerator {
  /**
   * Synchronizes childIds arrays on all BoneRecord entries based on parentId references.
   */
  linkParentChildReferences(bones: BoneRecord[]): BoneRecord[] {
    const map = new Map<string, BoneRecord>();
    for (const bone of bones) {
      bone.childIds = [];
      map.set(bone.id, bone);
    }

    for (const bone of bones) {
      if (bone.parentId) {
        const parent = map.get(bone.parentId);
        if (parent) {
          parent.childIds.push(bone.id);
        }
      }
    }

    return bones;
  }

  /**
   * Builds a nested HierarchyNode tree from a flat list of BoneRecords.
   */
  buildHierarchyTree(bones: BoneRecord[]): HierarchyNode[] {
    this.linkParentChildReferences(bones);
    const map = new Map<string, BoneRecord>(bones.map((b) => [b.id, b]));
    const visited = new Set<string>();

    const buildNode = (bone: BoneRecord): HierarchyNode => {
      visited.add(bone.id);
      const children: HierarchyNode[] = [];
      for (const childId of bone.childIds) {
        if (visited.has(childId)) continue; // Guard against cycles during inspection
        const child = map.get(childId);
        if (child) {
          children.push(buildNode(child));
        }
      }
      return {
        id: bone.id,
        name: bone.name,
        anatomicalName: bone.anatomicalName,
        region: bone.region,
        side: bone.side,
        isDeforming: bone.isDeforming,
        length: bone.length,
        children,
      };
    };

    const roots = bones.filter((b) => !b.parentId || !map.has(b.parentId));
    return roots.map(buildNode);
  }

  /**
   * Builds the explicit bidirectional mapping between the 206 anatomical reference bones
   * and the standardized animation-rig deform bones.
   */
  buildAnatomicalToAnimationMapping(
    anatomicalBones: BoneRecord[],
    animationBones: BoneRecord[]
  ): BoneMappingEntry[] {
    const animById = new Map<string, BoneRecord>(animationBones.map((b) => [b.id, b]));
    const anatById = new Map<string, BoneRecord>(anatomicalBones.map((b) => [b.id, b]));
    const entries: BoneMappingEntry[] = [];

    for (const ab of animationBones) {
      ab.mappedBoneIds = [];
    }

    for (const anat of anatomicalBones) {
      const targetAnimId = anat.animationRigName;
      let animBone = targetAnimId ? animById.get(targetAnimId) : undefined;

      // Fallback if optional animation bones (e.g. fingers/toes/facial) are disabled
      if (!animBone) {
        if (anat.region === 'hand') {
          animBone = animById.get(anat.side === 'left' ? 'hand_l' : 'hand_r');
        } else if (anat.region === 'foot') {
          animBone = animById.get(anat.side === 'left' ? 'foot_l' : 'foot_r');
        } else if (anat.region === 'skull' || anat.region === 'hyoid_ossicles') {
          animBone = animById.get('head');
        } else if (anat.region === 'thorax') {
          animBone = animById.get('chest');
        }
      }

      if (animBone) {
        anat.mappedBoneIds = [animBone.id];
        if (!animBone.mappedBoneIds.includes(anat.id)) {
          animBone.mappedBoneIds.push(anat.id);
        }

        const landmarks = (anat.landmarks ?? []).map((l) => l.name);
        entries.push({
          anatomicalBoneId: anat.id,
          anatomicalName: anat.anatomicalName,
          animationBoneId: animBone.id,
          animationRigName: animBone.name,
          relationship: anat.fusedParts && anat.fusedParts.length > 0 ? 'landmark' : 'many:1',
          landmarks,
        });
      }
    }

    // Refine 1:1 relationships where an animation bone maps to a single primary anatomical bone
    const countPerAnim = new Map<string, number>();
    for (const e of entries) {
      countPerAnim.set(e.animationBoneId, (countPerAnim.get(e.animationBoneId) ?? 0) + 1);
    }
    for (const e of entries) {
      if (countPerAnim.get(e.animationBoneId) === 1 && anatById.has(e.anatomicalBoneId)) {
        e.relationship = '1:1';
      }
    }

    return entries;
  }
}

export const boneHierarchyGenerator = new BoneHierarchyGenerator();
