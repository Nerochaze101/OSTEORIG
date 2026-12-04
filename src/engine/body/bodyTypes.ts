/**
 * Strict TypeScript contracts for the Human Body Generation Engine.
 * Integrates with existing OsteoRig skeleton reference while maintaining independent body assets.
 */

import type { AgeGroup, BuildProfile, SexProfile, Vec3, Quat } from '../types';

export type BodyQualityLevel = 'preview' | 'standard' | 'high';

export type BodyTemplateId =
  | 'adult_male'
  | 'adult_female'
  | 'child'
  | 'adolescent'
  | 'elderly_male'
  | 'elderly_female'
  | 'neutral_base';

export interface RegionalBodyParameters {
  headHeight: number;
  headWidth: number;
  headDepth: number;
  jawWidth: number;
  neckLength: number;
  neckThickness: number;
  chestWidth: number;
  chestDepth: number;
  shoulderWidth: number;
  waistWidth: number;
  waistDepth: number;
  abdomenVolume: number;
  pelvisWidth: number;
  hipWidth: number;
  torsoLength: number;
  upperArmLength: number;
  upperArmThickness: number;
  forearmLength: number;
  forearmThickness: number;
  handLength: number;
  handWidth: number;
  thighLength: number;
  thighCircumference: number;
  shinLength: number;
  calfCircumference: number;
  footLength: number;
  footWidth: number;
}

export interface BodyParameters {
  heightCm: number;
  bodyMassIndex?: number;
  overallScale: number;
  bodyType: BuildProfile | 'heavy' | 'obese' | 'frail';
  sexProfile: SexProfile;
  ageGroup: AgeGroup;
  ageYears: number;
  postureProfile: {
    type: 'erect' | 'athletic_ready' | 'slightly_hunched' | 'kyphotic' | 'relaxed';
    forwardHead: boolean;
    thoracicKyphosis: 'normal' | 'reduced' | 'increased' | 'pronounced';
  };
  regions: RegionalBodyParameters;
  asymmetry?: {
    shoulderHeightDiff?: number;
    armLengthDiff?: number;
    legLengthDiff?: number;
  };
}

export interface BodyTemplate {
  id: BodyTemplateId;
  name: string;
  description: string;
  defaultAge: number;
  defaultAgeGroup: AgeGroup;
  defaultHeightCm: number;
  sexProfile: SexProfile;
  build: BuildProfile | 'heavy' | 'obese' | 'frail';
  defaultParameters: RegionalBodyParameters;
  supportedParameterRanges: {
    heightCm: [number, number];
    ageYears: [number, number];
  };
}

export interface MeshPrimitiveData {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
  materialIndex: number;
  regionName: string;
}

export interface GeneratedBodyMesh {
  vertexCount: number;
  triangleCount: number;
  materialSlots: string[];
  primitives: MeshPrimitiveData[];
  boundingCenter: Vec3;
  boundingSize: Vec3;
}

export interface SkinningDiagnostics {
  jointCount: number;
  vertexCount: number;
  zeroLengthBones: string[];
  maxWeightSumError: number;
  unweightedVertexCount: number;
}

export interface SkinnedBodyMesh extends GeneratedBodyMesh {
  /** Four joint indices per vertex, flattened in vertex order. */
  joints0: number[];
  /** Four normalized weights per vertex, flattened in vertex order. */
  weights0: number[];
  /** Joint table; indices refer to this stable ordered name list. */
  jointNames: string[];
  skinningDiagnostics: SkinningDiagnostics;
}

export interface BodyValidationReport {
  status: 'passed' | 'passed_with_warnings' | 'failed';
  totalChecks: number;
  passedCount: number;
  failedChecks: Array<{ code: string; name: string; severity: 'error' | 'warning'; message: string }>;
  warnings: Array<{ code: string; name: string; severity: 'warning'; message: string }>;
  passedChecks: Array<{ code: string; name: string }>;
}

export interface SkeletonFitValidation {
  status: 'aligned' | 'adjusted_with_warnings' | 'mismatch';
  jointCoverageScore: number;
  heightAgreementPercent: number;
  warnings: string[];
}

export interface SkinRigNode {
  name: string;
  /** Parent index in the complete animation-bone node array; null denotes a scene root. */
  parentIndex: number | null;
  translation: Vec3;
  rotation: Quat;
  scale: Vec3;
}

export interface BodySkinRig {
  /** Complete animation-bone hierarchy in the same order as the skeleton package. */
  nodes: SkinRigNode[];
  /** Node indices for skin joints, in exactly the same order as meshData.jointNames. */
  jointNodeIndices: number[];
  /** Column-major inverse bind matrices, one MAT4 per skin joint. */
  inverseBindMatrices: number[][];
  /** Root node index for the skin, or null when the rig has multiple roots. */
  skeletonRootNodeIndex: number | null;
}

export interface GeneratedBodyPackage {
  bodyId: string;
  skeletonId: string;
  templateId: BodyTemplateId;
  generatorVersion: string;
  creationTimestamp: string;
  heightCm: number;
  ageGroup: AgeGroup;
  bodyType: string;
  postureProfile: string;
  bodyParameters: BodyParameters;
  regionalDimensions: RegionalBodyParameters;
  landmarkPositions: Record<string, Vec3>;
  meshStatistics: {
    vertexCount: number;
    triangleCount: number;
    materialSlots: number;
    uvStatus: boolean;
  };
  topologyValidation: BodyValidationReport;
  skeletonFitValidation: SkeletonFitValidation;
  generationStatus: 'completed' | 'failed' | 'fitting_warning';
  meshData: SkinnedBodyMesh;\n  skinRig: BodySkinRig;
}
