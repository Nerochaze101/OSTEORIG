import { anatomicalSkeletonGenerator } from './AnatomicalSkeletonGenerator.ts';
import { animationRigBuilder } from './AnimationRigBuilder.ts';
import { boneHierarchyGenerator } from './BoneHierarchyGenerator.ts';
import { jointGenerator } from './JointGenerator.ts';
import type {
  GeneratedSkeletonPackage,
  RestPoseType,
} from './types.ts';

/**
 * RestPoseGenerator deterministically builds or switches a skeleton's rest pose (T_POSE or A_POSE)
 * and recomputes all bone orientations, local/world transforms, inverse bind matrices, and joint alignments.
 */
export class RestPoseGenerator {
  applyRestPose(pkg: GeneratedSkeletonPackage, targetPose: RestPoseType): GeneratedSkeletonPackage {
    const { proportions, ageProfile, options } = pkg.metadata;

    const updatedOptions = {
      ...options,
      rest_pose: targetPose,
    };

    const anatomicalBones = anatomicalSkeletonGenerator.generate(proportions, targetPose);
    const animationBones = animationRigBuilder.build(proportions, targetPose, updatedOptions);

    const anatomicalJoints = jointGenerator.generateAnatomicalJoints(anatomicalBones, ageProfile);
    const animationJoints = jointGenerator.generateAnimationJoints(animationBones, ageProfile);

    const boneMapping = boneHierarchyGenerator.buildAnatomicalToAnimationMapping(
      anatomicalBones,
      animationBones
    );

    const anatomicalHierarchy = boneHierarchyGenerator.buildHierarchyTree(anatomicalBones);
    const animationHierarchy = boneHierarchyGenerator.buildHierarchyTree(animationBones);

    const modificationsLog = [
      ...pkg.metadata.modificationsLog,
      `Rest pose updated to ${targetPose}.`,
    ];

    return {
      ...pkg,
      metadata: {
        ...pkg.metadata,
        restPose: targetPose,
        options: updatedOptions,
        modificationsLog,
      },
      anatomicalBones,
      animationBones,
      anatomicalJoints,
      animationJoints,
      boneMapping,
      anatomicalHierarchy,
      animationHierarchy,
    };
  }
}

export const restPoseGenerator = new RestPoseGenerator();
