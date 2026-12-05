import * as THREE from 'three';

export type GlbAction = 'idle' | 'wave' | 'arms-up' | 'squat' | 'walk' | 'run' | 'jump' | 'dance' | 'reset';
export type RestPoseMap = Map<THREE.Bone, THREE.Quaternion>;

type Role = 'upperArm' | 'forearm' | 'hand' | 'thigh' | 'calf' | 'foot' | 'spine' | 'head';

const ROLE_PATTERNS: Record<Role, RegExp> = {
  upperArm: /^(?:upperarm|upper_arm|arm_upper|humerus)(?:[_ .:-].*)?$/i,
  forearm: /^(?:lowerarm|lower_arm|forearm)(?:[_ .:-].*)?$/i,
  hand: /^(?:hand|wrist)(?:[_ .:-].*)?$/i,
  thigh: /^(?:thigh|upperleg|upper_leg|upleg|femur)(?:[_ .:-].*)?$/i,
  calf: /^(?:calf|shin|lowerleg|lower_leg|leg_lower)(?:[_ .:-].*)?$/i,
  foot: /^(?:foot|ankle)(?:[_ .:-].*)?$/i,
  spine: /^(?:spine(?:[_ .:-].*)?|chest|torso)$/i,
  head: /^(?:head|neck)(?:[_ .:-].*)?$/i,
};

function sideOf(name: string): 'left' | 'right' | null {
  const value = name.toLowerCase();
  if (/(?:^|[_ .:-])(?:l|left)$/.test(value) || /(?:^|[_ .:-])left(?:[_ .:-]|$)/.test(value)) return 'left';
  if (/(?:^|[_ .:-])(?:r|right)$/.test(value) || /(?:^|[_ .:-])right(?:[_ .:-]|$)/.test(value)) return 'right';
  return null;
}

function findBone(bones: THREE.Bone[], side: 'left' | 'right' | null, role: Role): THREE.Bone | undefined {
  return bones.find((bone) => {
    const name = bone.name.replace(/\.\d+$/, '');
    return ROLE_PATTERNS[role].test(name) && (side === null || sideOf(name) === side);
  });
}

function targetWorldRotation(
  bone: THREE.Bone,
  restWorld: THREE.Quaternion,
  axisWorld: THREE.Vector3,
  degrees: number,
): THREE.Quaternion {
  const delta = new THREE.Quaternion().setFromAxisAngle(axisWorld.clone().normalize(), THREE.MathUtils.degToRad(degrees));
  return delta.multiply(restWorld.clone());
}

/**
 * Builds local-space targets from anatomical world-space axes. This avoids
 * assuming that every imported bone's local X/Y/Z axes have the same meaning.
 * The GLB's original hierarchy, geometry and skin weights are never modified.
 */
export function buildGlbActionTargets(
  root: THREE.Object3D,
  restPose: RestPoseMap,
  action: GlbAction | string,
): Map<THREE.Bone, THREE.Quaternion> {
  for (const [bone, rest] of restPose) bone.quaternion.copy(rest);
  root.updateMatrixWorld(true);

  const bones = [...restPose.keys()];
  const worldUp = new THREE.Vector3(0, 1, 0);
  const worldLateral = new THREE.Vector3(1, 0, 0);
  const worldForward = new THREE.Vector3(0, 0, 1);
  const targets = new Map<THREE.Bone, THREE.Quaternion>();
  const restWorld = new Map<THREE.Bone, THREE.Quaternion>();
  const worldDeltas = new Map<THREE.Bone, THREE.Quaternion>();
  const desiredWorld = new Map<THREE.Bone, THREE.Quaternion>();
  for (const bone of bones) {
    restWorld.set(bone, bone.getWorldQuaternion(new THREE.Quaternion()));
    targets.set(bone, bone.quaternion.clone());
  }

  // Record intended world-space rotations first. Local targets are resolved
  // in hierarchy order below so a moving parent is not accidentally applied
  // a second time to a child target.
  const rotate = (side: 'left' | 'right' | null, role: Role, axis: THREE.Vector3, degrees: number) => {
    const bone = findBone(bones, side, role);
    if (!bone) return;
    const delta = new THREE.Quaternion().setFromAxisAngle(
      axis.clone().normalize(),
      THREE.MathUtils.degToRad(degrees),
    );
    worldDeltas.set(bone, delta);
  };

  // Bones are collected in scene traversal order (parents before children).
  // Untargeted children retain their rest local rotation and naturally follow
  // the parent; explicitly targeted children are converted against the
  // parent's desired world rotation.
  for (const bone of bones) {
    const parent = bone.parent as THREE.Bone | null;
    const parentWorld = parent && (parent as THREE.Bone).isBone
      ? desiredWorld.get(parent as THREE.Bone) ?? parent.getWorldQuaternion(new THREE.Quaternion())
      : parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
    const delta = worldDeltas.get(bone);
    if (delta) {
      const worldTarget = delta.clone().multiply(restWorld.get(bone)!);
      targets.set(bone, parentWorld.clone().invert().multiply(worldTarget));
      desiredWorld.set(bone, worldTarget);
    } else {
      desiredWorld.set(bone, parentWorld.clone().multiply(bone.quaternion.clone()));
    }
  }

  const mirrored = (role: Role, axis: THREE.Vector3, leftDeg: number, rightDeg = -leftDeg) => {
    rotate('left', role, axis, leftDeg);
    rotate('right', role, axis, rightDeg);
  };

  switch (action) {
    case 'idle':
      rotate(null, 'spine', worldLateral, 2);
      rotate(null, 'head', worldLateral, -2);
      mirrored('upperArm', worldForward, -3, 3);
      break;
    case 'wave':
      rotate('right', 'upperArm', worldForward, 68);
      rotate('right', 'forearm', worldLateral, 62);
      rotate('right', 'hand', worldLateral, -12);
      break;
    case 'arms-up':
      mirrored('upperArm', worldForward, -72, 72);
      mirrored('forearm', worldLateral, -8, 8);
      break;
    case 'squat':
      mirrored('thigh', worldLateral, 48, 48);
      mirrored('calf', worldLateral, -82, -82);
      break;
    case 'walk':
      mirrored('thigh', worldLateral, 24, -24);
      mirrored('calf', worldLateral, -18, 18);
      mirrored('foot', worldLateral, -8, 8);
      mirrored('upperArm', worldLateral, -18, 18);
      break;
    case 'run':
      mirrored('thigh', worldLateral, 46, -46);
      mirrored('calf', worldLateral, -58, 58);
      mirrored('upperArm', worldLateral, -40, 40);
      mirrored('forearm', worldLateral, 48, -48);
      break;
    case 'jump':
      mirrored('thigh', worldLateral, -20, -20);
      mirrored('calf', worldLateral, 18, 18);
      mirrored('foot', worldLateral, -10, -10);
      mirrored('upperArm', worldForward, -58, 58);
      break;
    case 'dance':
      rotate(null, 'spine', worldUp, 18);
      rotate(null, 'head', worldUp, -12);
      mirrored('upperArm', worldForward, -58, 58);
      mirrored('forearm', worldLateral, 38, -38);
      mirrored('thigh', worldLateral, 16, -16);
      break;
    case 'reset':
    default:
      break;
  }
  return targets;
}

export function inspectGlbRig(root: THREE.Object3D): {
  boneCount: number;
  skinnedMeshCount: number;
  missingParentBones: string[];
  duplicateNames: string[];
  namedRoles: Record<string, string[]>;
} {
  const bones: THREE.Bone[] = [];
  let skinnedMeshCount = 0;
  root.traverse((object) => {
    if ((object as THREE.Bone).isBone) bones.push(object as THREE.Bone);
    if ((object as THREE.SkinnedMesh).isSkinnedMesh) skinnedMeshCount += 1;
  });
  const counts = new Map<string, number>();
  for (const bone of bones) counts.set(bone.name, (counts.get(bone.name) ?? 0) + 1);
  const roles: Role[] = ['upperArm', 'forearm', 'hand', 'thigh', 'calf', 'foot', 'spine', 'head'];
  const namedRoles: Record<string, string[]> = {};
  for (const role of roles) {
    namedRoles[role] = bones.filter((bone) => ROLE_PATTERNS[role].test(bone.name)).map((bone) => bone.name);
  }
  const boneSet = new Set(bones);
  return {
    boneCount: bones.length,
    skinnedMeshCount,
    missingParentBones: bones.filter((bone) => bone.parent && bone.parent.type === 'Bone' && !boneSet.has(bone.parent as THREE.Bone)).map((bone) => bone.name),
    duplicateNames: [...counts].filter(([, count]) => count > 1).map(([name]) => name),
    namedRoles,
  };
}
