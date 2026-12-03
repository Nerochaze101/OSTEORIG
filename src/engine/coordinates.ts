import * as THREE from 'three';
import type {
  BoneOrientation,
  CoordinateConvention,
  Mat4,
  Quat,
  Transform4x4,
  Vec3,
} from './types.ts';

/**
 * Authoritative coordinate and unit conventions for OsteoRig Engine.
 * Internal units: Meters (m).
 * Right-handed Y-up:
 *   +X = Character's anatomical LEFT
 *   +Y = Superior (Up)
 *   +Z = Anterior (Forward)
 *
 * Blender right-handed Z-up equivalent:
 *   +X = Character's anatomical LEFT
 *   -Y = Anterior (Forward)
 *   +Z = Superior (Up)
 *   Transform: Rotate +90 degrees around X axis.
 */
export const STANDARD_COORDINATE_CONVENTION: CoordinateConvention = {
  handedness: 'right-handed',
  upAxis: '+Y',
  forwardAxis: '+Z',
  leftAxis: '+X',
  units: 'meters',
  angleUnitsAPI: 'degrees',
  angleUnitsInternal: 'radians',
  blenderConversion: {
    targetSystem: 'right-handed Z-up (+X=left, -Y=forward, +Z=up)',
    rotationQuaternionFromGltf: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
    eulerDegFromGltf: [90, 0, 0],
    notes:
      'glTF 2.0 and Three.js use Y-up (+Z anterior, +X left). Blender converts Y-up to Z-up automatically on glTF import via +90 deg X rotation, mapping +Z anterior to -Y forward and +Y up to +Z up.',
  },
};

export function cmToMeters(cm: number): number {
  return cm / 100;
}

export function metersToCm(meters: number): number {
  return meters * 100;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function roundVec3(v: Vec3, decimals = 6): Vec3 {
  const factor = Math.pow(10, decimals);
  return [
    Math.round(v[0] * factor) / factor,
    Math.round(v[1] * factor) / factor,
    Math.round(v[2] * factor) / factor,
  ];
}

export function roundQuat(q: Quat, decimals = 6): Quat {
  const factor = Math.pow(10, decimals);
  return [
    Math.round(q[0] * factor) / factor,
    Math.round(q[1] * factor) / factor,
    Math.round(q[2] * factor) / factor,
    Math.round(q[3] * factor) / factor,
  ];
}

export function vec3Sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vec3Add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function vec3Scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function vec3Length(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function vec3Distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function vec3Normalize(a: Vec3): Vec3 {
  const len = vec3Length(a);
  if (len < 1e-8) return [0, 1, 0];
  return [a[0] / len, a[1] / len, a[2] / len];
}

export function toBlenderCoordinates(p: Vec3): Vec3 {
  // +90 deg rotation around X: (x, y, z) -> (x, -z, y)
  return roundVec3([p[0], -p[2], p[1]]);
}

export function fromBlenderCoordinates(p: Vec3): Vec3 {
  // -90 deg rotation around X: (x, y, z) -> (x, z, -y)
  return roundVec3([p[0], p[2], -p[1]]);
}

/**
 * Computes a deterministic, anatomically aligned world rotation quaternion for a bone
 * whose local +Y axis runs from head -> tail.
 * Ensures zero gimbal twist flip and consistent local Z/X axes across all characters.
 */
export function computeBoneWorldOrientation(
  head: Vec3,
  tail: Vec3,
  referenceHint: Vec3 = [0, 0, 1]
): {
  quaternion: Quat;
  direction: Vec3;
  length: number;
  orientation: BoneOrientation;
} {
  const delta = new THREE.Vector3(tail[0] - head[0], tail[1] - head[1], tail[2] - head[2]);
  const length = delta.length();
  const yAxis = length > 1e-6 ? delta.clone().normalize() : new THREE.Vector3(0, 1, 0);

  let hint = new THREE.Vector3(referenceHint[0], referenceHint[1], referenceHint[2]);
  if (hint.lengthSq() < 1e-6) {
    hint.set(0, 0, 1);
  } else {
    hint.normalize();
  }

  // If bone direction is nearly parallel to the reference hint, switch fallback hint deterministically
  if (Math.abs(yAxis.dot(hint)) > 0.96) {
    hint = Math.abs(yAxis.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  }

  // Orthonormal right-handed basis:
  // xAxis = normalize(yAxis x hint), zAxis = normalize(xAxis x yAxis)
  // Wait: in right-handed basis (X, Y, Z), X x Y = Z, Y x Z = X.
  // So if hint approximates +Z (anterior), X = normalize(Y x Z_hint).
  const xAxis = new THREE.Vector3().crossVectors(yAxis, hint).normalize();
  const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();

  const rotMatrix = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  const quat = new THREE.Quaternion().setFromRotationMatrix(rotMatrix).normalize();
  const euler = new THREE.Euler().setFromQuaternion(quat, 'XYZ');

  return {
    quaternion: roundQuat([quat.x, quat.y, quat.z, quat.w]),
    direction: roundVec3([yAxis.x, yAxis.y, yAxis.z]),
    length: Math.round(length * 1_000_000) / 1_000_000,
    orientation: {
      primaryAxis: '+Y',
      secondaryAxis: '+Z',
      forwardVector: roundVec3([zAxis.x, zAxis.y, zAxis.z]),
      upVector: roundVec3([yAxis.x, yAxis.y, yAxis.z]),
      rightVector: roundVec3([xAxis.x, xAxis.y, xAxis.z]),
      eulerDegXYZ: roundVec3([radToDeg(euler.x), radToDeg(euler.y), radToDeg(euler.z)], 3),
    },
  };
}

/**
 * Given parent world transform and child world position/rotation,
 * computes local position, local rotation, local Euler degrees, and 4x4 matrices (local, world, inverseBind).
 */
export function computeLocalAndWorldTransforms(
  worldPos: Vec3,
  worldQuat: Quat,
  parentWorldPos: Vec3 | null,
  parentWorldQuat: Quat | null
): {
  localPosition: Vec3;
  localRotation: Quat;
  localEulerDeg: Vec3;
  restTransform: Transform4x4;
} {
  const wPos = new THREE.Vector3(worldPos[0], worldPos[1], worldPos[2]);
  const wQuat = new THREE.Quaternion(worldQuat[0], worldQuat[1], worldQuat[2], worldQuat[3]).normalize();
  const scale = new THREE.Vector3(1, 1, 1);

  const worldMatrix = new THREE.Matrix4().compose(wPos, wQuat, scale);
  const invBindMatrix = worldMatrix.clone().invert();

  let lPos: THREE.Vector3;
  let lQuat: THREE.Quaternion;

  if (parentWorldPos && parentWorldQuat) {
    const pPos = new THREE.Vector3(parentWorldPos[0], parentWorldPos[1], parentWorldPos[2]);
    const pQuat = new THREE.Quaternion(
      parentWorldQuat[0],
      parentWorldQuat[1],
      parentWorldQuat[2],
      parentWorldQuat[3]
    ).normalize();
    const pInvQuat = pQuat.clone().invert();

    lPos = wPos.clone().sub(pPos).applyQuaternion(pInvQuat);
    lQuat = pInvQuat.clone().multiply(wQuat).normalize();
  } else {
    lPos = wPos.clone();
    lQuat = wQuat.clone();
  }

  const localMatrix = new THREE.Matrix4().compose(lPos, lQuat, scale);
  const localEuler = new THREE.Euler().setFromQuaternion(lQuat, 'XYZ');

  const roundMat4 = (m: THREE.Matrix4): Mat4 =>
    m.elements.map((val) => Math.round(val * 1_000_000) / 1_000_000);

  return {
    localPosition: roundVec3([lPos.x, lPos.y, lPos.z]),
    localRotation: roundQuat([lQuat.x, lQuat.y, lQuat.z, lQuat.w]),
    localEulerDeg: roundVec3(
      [radToDeg(localEuler.x), radToDeg(localEuler.y), radToDeg(localEuler.z)],
      3
    ),
    restTransform: {
      position: roundVec3([lPos.x, lPos.y, lPos.z]),
      quaternion: roundQuat([lQuat.x, lQuat.y, lQuat.z, lQuat.w]),
      scale: [1, 1, 1],
      localMatrix: roundMat4(localMatrix),
      worldMatrix: roundMat4(worldMatrix),
      inverseBindMatrix: roundMat4(invBindMatrix),
    },
  };
}
