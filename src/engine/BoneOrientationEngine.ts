import {
  computeBoneWorldOrientation,
  computeLocalAndWorldTransforms,
} from './coordinates.ts';
import type { BoneRecord, Vec3 } from './types.ts';

/**
 * BoneOrientationEngine computes consistent local bone coordinate frames (+Y along bone)
 * and topologically resolves parent-relative local transforms, world matrices, and inverse bind matrices.
 */
export class BoneOrientationEngine {
  /**
   * Determines a stable reference-hint vector (for bone local +Z / +X alignment)
   * based on bone side and anatomical region so left/right bones mirror cleanly
   * and have predictable bending axes for rigging & animation.
   */
  getReferenceHint(bone: BoneRecord): Vec3 {
    if (bone.id === 'root') return [0, 0, 1];
    if (bone.region === 'hand' || bone.region === 'upper_limb' || bone.region === 'pectoral_girdle') {
      // Arms extend outward along +/- X; keeping +Z forward ensures elbow/wrist flexion aligns predictably
      return [0, 0, 1];
    }
    if (bone.region === 'foot') {
      // Feet point forward (+Z); keep +Y up as hint so local axes stay upright
      return [0, 1, 0];
    }
    return [0, 0, 1];
  }

  /**
   * Computes world orientations and parent-relative transforms for all bones in topological order.
   */
  resolveBoneTransforms(bones: BoneRecord[]): BoneRecord[] {
    const boneMap = new Map<string, BoneRecord>();
    for (const b of bones) {
      boneMap.set(b.id, b);
    }

    // Topological sort (BFS from roots) so parents are always resolved before children
    const ordered: BoneRecord[] = [];
    const visited = new Set<string>();
    const queue: BoneRecord[] = bones.filter((b) => !b.parentId || !boneMap.has(b.parentId));

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current.id)) continue;
      visited.add(current.id);
      ordered.push(current);

      for (const b of bones) {
        if (b.parentId === current.id && !visited.has(b.id)) {
          queue.push(b);
        }
      }
    }

    // Append any unvisited bones (e.g. if validating a malformed cyclic test skeleton)
    for (const b of bones) {
      if (!visited.has(b.id)) ordered.push(b);
    }

    for (const bone of ordered) {
      if (bone.id === 'root' || bone.id === 'anat_root') {
        const { localPosition, localRotation, localEulerDeg, restTransform } =
          computeLocalAndWorldTransforms([0, 0, 0], [0, 0, 0, 1], null, null);
        bone.worldPosition = [0, 0, 0];
        bone.worldRotation = [0, 0, 0, 1];
        bone.localPosition = localPosition;
        bone.localRotation = localRotation;
        bone.localEulerDeg = localEulerDeg;
        bone.restTransform = restTransform;
        bone.direction = [0, 1, 0];
        bone.orientation = {
          primaryAxis: '+Y',
          secondaryAxis: '+Z',
          forwardVector: [0, 0, 1],
          upVector: [0, 1, 0],
          rightVector: [1, 0, 0],
          eulerDegXYZ: [0, 0, 0],
        };
        continue;
      }

      const hint = this.getReferenceHint(bone);
      const { quaternion, direction, length, orientation } = computeBoneWorldOrientation(
        bone.headPosition,
        bone.tailPosition,
        hint
      );

      bone.worldPosition = [...bone.headPosition];
      bone.worldRotation = quaternion;
      bone.direction = direction;
      bone.length = length;
      bone.orientation = orientation;

      const parent = bone.parentId ? boneMap.get(bone.parentId) : undefined;
      const { localPosition, localRotation, localEulerDeg, restTransform } =
        computeLocalAndWorldTransforms(
          bone.worldPosition,
          bone.worldRotation,
          parent ? parent.worldPosition : null,
          parent ? parent.worldRotation : null
        );

      bone.localPosition = localPosition;
      bone.localRotation = localRotation;
      bone.localEulerDeg = localEulerDeg;
      bone.restTransform = restTransform;
    }

    return bones;
  }
}

export const boneOrientationEngine = new BoneOrientationEngine();
