/**
 * Core TypeScript contracts for the Human Skeleton and Joint Generation Engine.
 * Internal unit convention: meters (m).
 * Internal coordinate convention: Right-handed Y-up (+X = anatomical left, +Y = up, +Z = anterior/forward).
 */

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number]; // [x, y, z, w]
export type Mat4 = number[]; // 16 elements, column-major (glTF / Three.js / OpenGL convention)

export type SkeletonType = 'animation_ready' | 'anatomical_reference' | 'dual';
export type RestPoseType = 'A_POSE' | 'T_POSE';
export type SexProfile = 'neutral' | 'masculine' | 'feminine';
export type BuildProfile = 'slim' | 'average' | 'athletic' | 'stocky';
export type ExportFormat = 'glb' | 'gltf' | 'json';

export type AgeGroup =
  | 'infant'
  | 'toddler'
  | 'child'
  | 'adolescent'
  | 'young_adult'
  | 'adult'
  | 'middle_aged_adult'
  | 'elderly_adult';

export type BoneSide = 'left' | 'right' | 'centre' | 'na';

export type AnatomicalRegion =
  | 'root'
  | 'skull'
  | 'hyoid_ossicles'
  | 'spine'
  | 'thorax'
  | 'pelvis'
  | 'pectoral_girdle'
  | 'upper_limb'
  | 'hand'
  | 'lower_limb'
  | 'foot';

export type JointCategory =
  | 'ball_and_socket'
  | 'hinge'
  | 'pivot'
  | 'condyloid'
  | 'saddle'
  | 'plane_gliding'
  | 'complex_articulation';

export type JointMovementType =
  | 'flexion'
  | 'extension'
  | 'hyperextension'
  | 'abduction'
  | 'adduction'
  | 'internal_rotation'
  | 'external_rotation'
  | 'pronation'
  | 'supination'
  | 'circumduction'
  | 'lateral_flexion'
  | 'axial_rotation'
  | 'dorsiflexion'
  | 'plantarflexion'
  | 'inversion'
  | 'eversion';

export type ConstraintType =
  | 'biomechanical_rom'
  | 'hinge_1dof'
  | 'pivot_1dof'
  | 'saddle_2dof'
  | 'condyloid_2dof'
  | 'spherical_3dof'
  | 'gliding_planar'
  | 'fused_symphysis';

export interface AnatomicalLandmark {
  name: string;
  description: string;
  localOffset: Vec3;
  worldPosition: Vec3;
}

export interface FusedBonePart {
  id: string;
  name: string;
  anatomicalName: string;
  description: string;
  relativeCenterOffset: Vec3;
}

export interface Transform4x4 {
  position: Vec3;
  quaternion: Quat;
  scale: Vec3;
  localMatrix: Mat4;
  worldMatrix: Mat4;
  inverseBindMatrix: Mat4;
}

export interface BoneOrientation {
  primaryAxis: '+Y';
  secondaryAxis: '+Z' | '+X';
  forwardVector: Vec3;
  upVector: Vec3;
  rightVector: Vec3;
  eulerDegXYZ: Vec3;
}

export interface BoneRecord {
  id: string;
  name: string;
  anatomicalName: string;
  animationRigName: string | null;
  region: AnatomicalRegion;
  side: BoneSide;
  parentId: string | null;
  childIds: string[];
  headPosition: Vec3;
  tailPosition: Vec3;
  localPosition: Vec3;
  worldPosition: Vec3;
  localRotation: Quat;
  worldRotation: Quat;
  localEulerDeg: Vec3;
  length: number;
  direction: Vec3;
  orientation: BoneOrientation;
  restTransform: Transform4x4;
  landmarks?: AnatomicalLandmark[];
  fusedParts?: FusedBonePart[];
  isDeforming: boolean;
  isHelper: boolean;
  inAnimationSkeleton: boolean;
  inAnatomicalSkeleton: boolean;
  associatedJointIds: string[];
  mappedBoneIds: string[];
  validationStatus: 'valid' | 'warning' | 'error' | 'unvalidated';
}

export interface AxisLimit {
  axis: 'X' | 'Y' | 'Z';
  axisVector: Vec3;
  minDeg: number;
  maxDeg: number;
  restDeg: number;
  preferredDirection: 'positive' | 'negative' | 'bidirectional';
  positiveMovement: JointMovementType;
  negativeMovement: JointMovementType;
}

export interface JointRotationAxis {
  role: 'primary' | 'secondary' | 'tertiary';
  axis: 'X' | 'Y' | 'Z';
  vector: Vec3;
  movements: JointMovementType[];
  minDeg: number;
  maxDeg: number;
  restDeg: number;
  preferredDirection: 'positive' | 'negative' | 'bidirectional';
}

export interface JointRangeOfMotionLayers {
  anatomical: Record<string, AxisLimit>;
  animationRig: Record<string, AxisLimit>;
  characterRestricted: Record<string, AxisLimit>;
}

export interface JointRecord {
  id: string;
  name: string;
  anatomicalName: string;
  category: JointCategory;
  region: AnatomicalRegion;
  side: BoneSide;
  parentBoneId: string;
  childBoneId: string;
  position: Vec3;
  orientation: Quat;
  localCoordinateSystem: {
    xAxis: Vec3;
    yAxis: Vec3;
    zAxis: Vec3;
  };
  rotationAxes: JointRotationAxis[];
  allowedMovements: JointMovementType[];
  rangeOfMotion: JointRangeOfMotionLayers;
  translationLimits?: {
    enabled: boolean;
    minMeters: Vec3;
    maxMeters: Vec3;
  };
  constraintType: ConstraintType;
  defaultRestAngleDeg: Vec3;
  landmarks?: AnatomicalLandmark[];
  mappedRigJointId: string | null;
  isAnimationJoint: boolean;
  validationStatus: 'valid' | 'warning' | 'error' | 'unvalidated';
}

export interface SkeletalProportions {
  heightMeters: number;
  heightCm: number;
  headToBodyRatio: number; // e.g., 1/7.5 for adult, 1/4 for infant, 1/5.5 for child
  headHeightMeters: number;
  neckLengthMeters: number;
  torsoLengthMeters: number;
  shoulderWidthMeters: number;
  pelvisWidthMeters: number;
  chestDepthMeters: number;
  upperArmLengthMeters: number;
  forearmLengthMeters: number;
  handLengthMeters: number;
  armLengthMeters: number;
  thighLengthMeters: number;
  shinLengthMeters: number;
  footLengthMeters: number;
  footHeightMeters: number;
  legLengthMeters: number;
  limbWidthScale: number;
  spineCurvature: {
    cervicalLordosisDeg: number;
    thoracicKyphosisDeg: number;
    lumbarLordosisDeg: number;
    forwardHeadOffsetMeters: number;
    forwardHeadPitchDeg: number;
    scoliosisLateralDeg: number;
  };
  postureProfile: {
    type: 'erect' | 'athletic_ready' | 'slightly_hunched' | 'kyphotic' | 'relaxed' | 'pediatric_neutral';
    pelvisTiltDeg: number;
    kneeFlexionBiasDeg: number;
    shoulderProtractionDeg: number;
  };
  asymmetry?: {
    enabled: boolean;
    leftArmScale?: number;
    rightArmScale?: number;
    leftLegScale?: number;
    rightLegScale?: number;
    shoulderHeightDeltaMeters?: number;
    notes?: string;
  };
}

export interface AgeAdaptationProfile {
  ageYears: number;
  ageGroup: AgeGroup;
  posturalHeightReductionMeters: number;
  thoracicKyphosisDeltaDeg: number;
  lumbarLordosisDeltaDeg: number;
  forwardHeadDeltaMeters: number;
  hipExtensionReductionFactor: number; // 0..1 (0 = full ROM, 0.35 = 35% reduced extension)
  shoulderMobilityReductionFactor: number;
  globalRomScaleFactor: number;
  developmentalCharacteristics: string[];
  appliedModifications: string[];
}

export interface CoordinateConvention {
  handedness: 'right-handed';
  upAxis: '+Y';
  forwardAxis: '+Z';
  leftAxis: '+X';
  units: 'meters';
  angleUnitsAPI: 'degrees';
  angleUnitsInternal: 'radians';
  blenderConversion: {
    targetSystem: 'right-handed Z-up (+X=left, -Y=forward, +Z=up)';
    rotationQuaternionFromGltf: Quat;
    eulerDegFromGltf: Vec3;
    notes: string;
  };
}

export interface HierarchyNode {
  id: string;
  name: string;
  anatomicalName: string;
  region: AnatomicalRegion;
  side: BoneSide;
  isDeforming: boolean;
  length: number;
  children: HierarchyNode[];
}

export interface BoneMappingEntry {
  anatomicalBoneId: string;
  anatomicalName: string;
  animationBoneId: string;
  animationRigName: string;
  relationship: '1:1' | 'many:1' | 'landmark';
  landmarks: string[];
}

export interface SkeletonTemplate {
  id: string;
  name: string;
  description: string;
  version: string;
  defaultAge: number;
  ageGroup: AgeGroup;
  sexProfile: SexProfile;
  build: BuildProfile;
  defaultHeightCm: number;
  defaultRestPose: RestPoseType;
  coordinateConvention: CoordinateConvention;
  proportionsOverride: Partial<SkeletalProportions>;
  mobilityDefaults: {
    hipExtension: 'normal' | 'moderately_reduced' | 'reduced' | 'severely_reduced';
    shoulderMobility: 'normal' | 'moderately_reduced' | 'reduced' | 'severely_reduced';
    spineMobility: 'normal' | 'moderately_reduced' | 'reduced';
  };
  boneNamingStandard: 'osteorig_v1_blender_gltf';
}

export interface ValidationCheckItem {
  code: string;
  category: 'structural' | 'geometric' | 'anatomical' | 'animation_rig';
  name: string;
  passed: boolean;
  severity: 'error' | 'warning' | 'info';
  message: string;
  affectedIds?: string[];
  suggestedCorrection?: string;
}

export interface ValidationReport {
  status: 'passed' | 'passed_with_warnings' | 'failed';
  validatedAt: string;
  totalChecks: number;
  passedCount: number;
  failedCount: number;
  warningCount: number;
  passedChecks: ValidationCheckItem[];
  failedChecks: ValidationCheckItem[];
  warnings: ValidationCheckItem[];
  errorCodes: string[];
  suggestedCorrections: string[];
  automaticCorrections: string[];
}

export interface CharacterSpecificationInput {
  age?: number;
  age_group?: AgeGroup;
  sex_profile?: SexProfile;
  height_cm?: number;
  height_m?: number;
  build?: BuildProfile;
  proportions?: {
    head_to_body_ratio?: number;
    shoulder_width_cm?: number;
    pelvis_width_cm?: number;
    torso_length_cm?: number;
    arm_length_cm?: number;
    forearm_length_cm?: number;
    hand_length_cm?: number;
    leg_length_cm?: number;
    thigh_length_cm?: number;
    lower_leg_length_cm?: number;
    foot_length_cm?: number;
    neck_length_cm?: number;
    asymmetry?: {
      enabled: boolean;
      left_arm_scale?: number;
      right_arm_scale?: number;
      left_leg_scale?: number;
      right_leg_scale?: number;
      shoulder_height_delta_cm?: number;
      notes?: string;
    };
  };
  posture?: {
    type?: 'erect' | 'athletic_ready' | 'slightly_hunched' | 'kyphotic' | 'relaxed' | 'pediatric_neutral';
    forward_head?: boolean;
    thoracic_kyphosis?: 'normal' | 'reduced' | 'increased' | 'pronounced';
    lumbar_lordosis?: 'normal' | 'flattened' | 'increased';
    pelvis_tilt_deg?: number;
  };
  mobility?: {
    hip_extension?: 'normal' | 'moderately_reduced' | 'reduced' | 'severely_reduced';
    shoulder_mobility?: 'normal' | 'moderately_reduced' | 'reduced' | 'severely_reduced';
    spine_mobility?: 'normal' | 'moderately_reduced' | 'reduced';
    global_rom_scale?: number;
  };
}

export interface GenerationOptionsInput {
  include_fingers?: boolean;
  include_toes?: boolean;
  include_facial_bones?: boolean;
  include_detailed_spine?: boolean;
  include_joint_constraints?: boolean;
  rest_pose?: RestPoseType;
  export_formats?: ExportFormat[];
  async?: boolean;
}

export interface GenerateSkeletonRequest {
  request_id?: string;
  skeleton_type?: SkeletonType;
  template?: string;
  character?: CharacterSpecificationInput;
  options?: GenerationOptionsInput;
}

export interface AdaptSkeletonRequest {
  source_skeleton_id: string;
  request_id?: string;
  character?: CharacterSpecificationInput;
  options?: GenerationOptionsInput;
}

export interface SkeletonMetadata {
  skeletonId: string;
  requestId: string;
  version: string;
  generatedAt: string;
  skeletonType: SkeletonType;
  templateId: string;
  templateName: string;
  characterSpec: CharacterSpecificationInput;
  options: Required<GenerationOptionsInput>;
  restPose: RestPoseType;
  coordinateConvention: CoordinateConvention;
  proportions: SkeletalProportions;
  ageProfile: AgeAdaptationProfile;
  modificationsLog: string[];
  anatomicalBoneCount: number;
  animationBoneCount: number;
  deformingBoneCount: number;
  anatomicalJointCount: number;
  animationJointCount: number;
}

export interface GeneratedSkeletonPackage {
  metadata: SkeletonMetadata;
  anatomicalBones: BoneRecord[];
  animationBones: BoneRecord[];
  anatomicalJoints: JointRecord[];
  animationJoints: JointRecord[];
  boneMapping: BoneMappingEntry[];
  anatomicalHierarchy: HierarchyNode[];
  animationHierarchy: HierarchyNode[];
  validation: ValidationReport;
}

export interface ExportArtifacts {
  skeletonId: string;
  glbByteLength: number;
  gltfJson: Record<string, unknown>;
  gltfBinByteLength: number;
  metadataJsonByteLength: number;
}

export interface GenerationJobRecord {
  jobId: string;
  requestId: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  progressPct: number;
  stage: string;
  createdAt: string;
  updatedAt: string;
  skeletonId?: string;
  error?: string;
}
