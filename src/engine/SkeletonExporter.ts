import type {
  BoneRecord,
  GeneratedSkeletonPackage,
  JointRecord,
} from './types.ts';

export interface GltfExportBundle {
  gltfJson: Record<string, unknown>;
  gltfJsonStandalone: Record<string, unknown>;
  binBuffer: Uint8Array;
  glbBuffer: Uint8Array;
}

/**
 * SkeletonExporter produces spec-compliant glTF 2.0 binary (.glb), glTF 2.0 JSON (.gltf + .bin),
 * and full authoritative JSON metadata exports without inventing fake body meshes or skin weights.
 */
export class SkeletonExporter {
  /**
   * Builds a glTF 2.0 node hierarchy and inverseBindMatrices buffer from a validated skeleton.
   */
  buildGltfBundle(
    pkg: GeneratedSkeletonPackage,
    target: 'animation' | 'anatomical' = 'animation'
  ): GltfExportBundle {
    if (pkg.validation.status === 'failed') {
      throw new Error(
        `Cannot export skeleton '${pkg.metadata.skeletonId}' because validation failed: ${pkg.validation.errorCodes.join(', ')}`
      );
    }

    const bones: BoneRecord[] =
      target === 'anatomical' ? pkg.anatomicalBones : pkg.animationBones;
    const joints: JointRecord[] =
      target === 'anatomical' ? pkg.anatomicalJoints : pkg.animationJoints;

    const jointByChildBone = new Map<string, JointRecord>();
    for (const j of joints) {
      if (!jointByChildBone.has(j.childBoneId)) {
        jointByChildBone.set(j.childBoneId, j);
      }
    }

    // Assign deterministic node indices in array order
    const boneIndexById = new Map<string, number>();
    bones.forEach((b, idx) => boneIndexById.set(b.id, idx));

    const rootIndex = bones.findIndex((b) => !b.parentId);
    const validRootIndex = rootIndex >= 0 ? rootIndex : 0;

    // Pack inverseBindMatrices (column-major 4x4 float32) for all deforming bones (or all bones if anatomical)
    const skinJointBones = bones.filter((b) =>
      target === 'animation' ? b.isDeforming : true
    );
    const skinJointIndices = skinJointBones.map((b) => boneIndexById.get(b.id)!);

    const ibmFloats = new Float32Array(skinJointBones.length * 16);
    skinJointBones.forEach((b, jIdx) => {
      const mat = b.restTransform.inverseBindMatrix;
      for (let k = 0; k < 16; k++) {
        ibmFloats[jIdx * 16 + k] = mat[k];
      }
    });

    const rawBinBytes = new Uint8Array(ibmFloats.buffer);
    // Align binary chunk to 4-byte boundary (glTF 2.0 requirement)
    const paddedBinLen = Math.ceil(rawBinBytes.byteLength / 4) * 4;
    const binBuffer = new Uint8Array(paddedBinLen);
    binBuffer.set(rawBinBytes, 0);

    const nodes = bones.map((b) => {
      const childIndices = b.childIds
        .map((cid) => boneIndexById.get(cid))
        .filter((idx): idx is number => idx !== undefined);
      const assocJoint = jointByChildBone.get(b.id);

      const node: Record<string, unknown> = {
        name: b.name,
        translation: b.localPosition,
        rotation: b.localRotation,
        scale: [1, 1, 1],
        extras: {
          boneId: b.id,
          anatomicalName: b.anatomicalName,
          region: b.region,
          side: b.side,
          lengthMeters: b.length,
          headPositionWorld: b.headPosition,
          tailPositionWorld: b.tailPosition,
          isDeforming: b.isDeforming,
          isHelper: b.isHelper,
          mappedBoneIds: b.mappedBoneIds,
          joint: assocJoint
            ? {
                jointId: assocJoint.id,
                category: assocJoint.category,
                constraintType: assocJoint.constraintType,
                allowedMovements: assocJoint.allowedMovements,
                rangeOfMotionDeg: assocJoint.rangeOfMotion.characterRestricted,
              }
            : null,
        },
      };

      if (childIndices.length > 0) {
        node.children = childIndices;
      }
      return node;
    });

    const baseGltf = {
      asset: {
        version: '2.0',
        generator: 'OsteoRig Engine v1.0.0',
        copyright: `Skeleton ${pkg.metadata.skeletonId}`,
        extras: {
          skeletonId: pkg.metadata.skeletonId,
          templateId: pkg.metadata.templateId,
          restPose: pkg.metadata.restPose,
          coordinateConvention: pkg.metadata.coordinateConvention,
          heightCm: pkg.metadata.proportions.heightCm,
          ageGroup: pkg.metadata.ageProfile.ageGroup,
        },
      },
      scene: 0,
      scenes: [
        {
          name: `${pkg.metadata.skeletonId}_${target}_skeleton`,
          nodes: [validRootIndex],
        },
      ],
      nodes,
      skins: [
        {
          name: target === 'animation' ? 'OsteoRig_Armature' : 'OsteoRig_Anatomical_Armature',
          skeleton: validRootIndex,
          joints: skinJointIndices,
          inverseBindMatrices: 0,
        },
      ],
      accessors: [
        {
          bufferView: 0,
          byteOffset: 0,
          componentType: 5126, // FLOAT
          count: skinJointBones.length,
          type: 'MAT4',
        },
      ],
      bufferViews: [
        {
          buffer: 0,
          byteOffset: 0,
          byteLength: rawBinBytes.byteLength,
        },
      ],
    };

    // GLB version omits buffer.uri
    const gltfForGlb: Record<string, unknown> = {
      ...baseGltf,
      buffers: [
        {
          byteLength: rawBinBytes.byteLength,
        },
      ],
    };

    // Standalone .gltf embeds buffer as base64 data URI for instant single-file loading
    const binBase64 = Buffer.from(rawBinBytes).toString('base64');
    const gltfJsonStandalone: Record<string, unknown> = {
      ...baseGltf,
      buffers: [
        {
          uri: `data:application/octet-stream;base64,${binBase64}`,
          byteLength: rawBinBytes.byteLength,
        },
      ],
    };

    // Split .gltf references external .bin file
    const gltfJson: Record<string, unknown> = {
      ...baseGltf,
      buffers: [
        {
          uri: `${pkg.metadata.skeletonId}.bin`,
          byteLength: rawBinBytes.byteLength,
        },
      ],
    };

    const jsonString = JSON.stringify(gltfForGlb);
    const jsonRawBytes = new TextEncoder().encode(jsonString);
    const jsonPadLen = Math.ceil(jsonRawBytes.byteLength / 4) * 4;
    const jsonChunkBytes = new Uint8Array(jsonPadLen);
    jsonChunkBytes.set(jsonRawBytes, 0);
    // glTF 2.0 spec requires JSON chunk padding with ASCII spaces (0x20)
    for (let i = jsonRawBytes.byteLength; i < jsonPadLen; i++) {
      jsonChunkBytes[i] = 0x20;
    }

    const totalLength = 12 + 8 + jsonChunkBytes.byteLength + 8 + binBuffer.byteLength;
    const glbBuffer = new Uint8Array(totalLength);
    const view = new DataView(glbBuffer.buffer);

    // 12-byte GLB header
    view.setUint32(0, 0x46546c67, true); // 'glTF'
    view.setUint32(4, 2, true); // Version 2
    view.setUint32(8, totalLength, true);

    // Chunk 0: JSON
    let offset = 12;
    view.setUint32(offset, jsonChunkBytes.byteLength, true);
    view.setUint32(offset + 4, 0x4e4f534a, true); // 'JSON'
    glbBuffer.set(jsonChunkBytes, offset + 8);
    offset += 8 + jsonChunkBytes.byteLength;

    // Chunk 1: BIN
    view.setUint32(offset, binBuffer.byteLength, true);
    view.setUint32(offset + 4, 0x004e4942, true); // 'BIN\0'
    glbBuffer.set(binBuffer, offset + 8);

    return {
      gltfJson,
      gltfJsonStandalone,
      binBuffer,
      glbBuffer,
    };
  }

  exportJSON(pkg: GeneratedSkeletonPackage): string {
    const payload = {
      schemaVersion: '1.0.0',
      generator: 'OsteoRig Engine',
      metadata: pkg.metadata,
      coordinateSystem: pkg.metadata.coordinateConvention,
      unitConventions: {
        internalPositionUnits: 'meters',
        apiStatureUnits: 'centimeters_and_meters',
        apiAngleUnits: 'degrees',
        internalAngleUnits: 'radians',
      },
      templateInformation: {
        templateId: pkg.metadata.templateId,
        templateName: pkg.metadata.templateName,
        version: pkg.metadata.version,
      },
      characterProportions: pkg.metadata.proportions,
      ageProfile: pkg.metadata.ageProfile,
      boneMapping: pkg.boneMapping,
      hierarchies: {
        anatomical: pkg.anatomicalHierarchy,
        animation: pkg.animationHierarchy,
      },
      anatomicalSkeleton: {
        boneCount: pkg.anatomicalBones.length,
        jointCount: pkg.anatomicalJoints.length,
        bones: pkg.anatomicalBones,
        joints: pkg.anatomicalJoints,
      },
      animationSkeleton: {
        boneCount: pkg.animationBones.length,
        deformingBoneCount: pkg.animationBones.filter((b) => b.isDeforming).length,
        jointCount: pkg.animationJoints.length,
        bones: pkg.animationBones,
        joints: pkg.animationJoints,
      },
      validationReport: pkg.validation,
    };

    return JSON.stringify(payload, null, 2);
  }
}

export const skeletonExporter = new SkeletonExporter();
