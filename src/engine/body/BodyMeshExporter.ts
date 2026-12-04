/**
 * BodyMeshExporter: exports generated body meshes with a standards-compliant glTF 2.0 skin.
 * All geometry and rig transforms use the engine's meter-based, right-handed, +Y-up convention.
 */

import type { GeneratedBodyPackage } from './bodyTypes';

type BufferTarget = 34962 | 34963;

export class BodyMeshExporter {
  exportBodyJSON(pkg: GeneratedBodyPackage): string {
    return JSON.stringify(pkg, null, 2);
  }

  buildBodyGlbBuffer(pkg: GeneratedBodyPackage): ArrayBuffer {
    const meshName = `Body_${pkg.bodyId}`;
    const allPositions: number[] = [];
    const allNormals: number[] = [];
    const allUvs: number[] = [];
    const allIndices: number[] = [];
    let vertexOffset = 0;

    for (const primitive of pkg.meshData.primitives) {
      const count = primitive.positions.length / 3;
      if (!Number.isInteger(count) || primitive.normals.length !== count * 3 || primitive.uvs.length !== count * 2) {
        throw new Error(`Cannot export primitive '${primitive.regionName}': vertex attributes do not match.`);
      }
      allPositions.push(...primitive.positions);
      allNormals.push(...primitive.normals);
      allUvs.push(...primitive.uvs);
      for (const index of primitive.indices) {
        if (!Number.isInteger(index) || index < 0 || index >= count) {
          throw new Error(`Cannot export primitive '${primitive.regionName}': index ${index} is out of range.`);
        }
        allIndices.push(index + vertexOffset);
      }
      vertexOffset += count;
    }

    const vertexCount = allPositions.length / 3;
    if (vertexCount !== pkg.meshData.vertexCount || pkg.meshData.joints0.length !== vertexCount * 4 ||
        pkg.meshData.weights0.length !== vertexCount * 4) {
      throw new Error('Cannot export skinned body: vertex, joint, or weight attribute counts do not match.');
    }
    const jointCount = pkg.meshData.jointNames.length;
    if (jointCount === 0 || pkg.skinRig.jointNodeIndices.length !== jointCount ||
        pkg.skinRig.inverseBindMatrices.length !== jointCount) {
      throw new Error('Cannot export skinned body: joint table and rig bind-pose data are inconsistent.');
    }
    if (pkg.skinRig.nodes.length === 0) {
      throw new Error('Cannot export skinned body: animation rig contains no nodes.');
    }

    const joints = pkg.meshData.joints0.map((value) => {
      if (!Number.isInteger(value) || value < 0 || value >= jointCount || value > 65535) {
        throw new Error(`Cannot export skinned body: invalid joint index ${value}.`);
      }
      return value;
    });
    const weights = pkg.meshData.weights0;
    for (let vertex = 0; vertex < vertexCount; vertex++) {
      const start = vertex * 4;
      const sum = weights[start] + weights[start + 1] + weights[start + 2] + weights[start + 3];
      if (!Number.isFinite(sum) || Math.abs(sum - 1) > 1e-4 ||
          weights.slice(start, start + 4).some((weight) => !Number.isFinite(weight) || weight < 0)) {
        throw new Error(`Cannot export skinned body: vertex ${vertex} has invalid skin weights.`);
      }
    }

    const inverseBindValues: number[] = [];
    for (const matrix of pkg.skinRig.inverseBindMatrices) {
      if (matrix.length !== 16 || !matrix.every(Number.isFinite)) {
        throw new Error('Cannot export skinned body: an inverse bind matrix is invalid.');
      }
      inverseBindValues.push(...matrix);
    }

    const binaryParts: Uint8Array[] = [];
    const bufferViews: Array<Record<string, number>> = [];
    let binaryLength = 0;
    const pad4 = (value: number) => (value + 3) & ~3;
    const append = (data: ArrayBufferView, target?: BufferTarget): number => {
      const alignedOffset = pad4(binaryLength);
      if (alignedOffset > binaryLength) binaryParts.push(new Uint8Array(alignedOffset - binaryLength));
      const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const view: Record<string, number> = {
        buffer: 0,
        byteOffset: alignedOffset,
        byteLength: bytes.byteLength,
      };
      if (target !== undefined) view.target = target;
      const index = bufferViews.length;
      bufferViews.push(view);
      binaryParts.push(bytes);
      binaryLength = alignedOffset + bytes.byteLength;
      return index;
    };

    const positions = new Float32Array(allPositions);
    const normals = new Float32Array(allNormals);
    const uvs = new Float32Array(allUvs);
    const jointAttribute = new Uint16Array(joints);
    const weightAttribute = new Float32Array(weights);
    const indices = new Uint32Array(allIndices);
    const inverseBindAttribute = new Float32Array(inverseBindValues);

    const positionView = append(positions, 34962);
    const normalView = append(normals, 34962);
    const uvView = append(uvs, 34962);
    const jointsView = append(jointAttribute, 34962);
    const weightsView = append(weightAttribute, 34962);
    const indicesView = append(indices, 34963);
    const inverseBindView = append(inverseBindAttribute);

    const minPos = [0, 1, 2].map((axis) => {
      let value = Infinity;
      for (let i = axis; i < allPositions.length; i += 3) value = Math.min(value, allPositions[i]);
      return Number.isFinite(value) ? value : 0;
    });
    const maxPos = [0, 1, 2].map((axis) => {
      let value = -Infinity;
      for (let i = axis; i < allPositions.length; i += 3) value = Math.max(value, allPositions[i]);
      return Number.isFinite(value) ? value : 0;
    });

    // glTF node 0 is the mesh. Bone nodes follow in the exact skinRig.nodes order.
    const boneNodeOffset = 1;
    const nodes: Array<Record<string, unknown>> = [
      { name: meshName, mesh: 0, skin: 0 },
      ...pkg.skinRig.nodes.map((node, index) => {
        const children = pkg.skinRig.nodes
          .map((candidate, childIndex) => candidate.parentIndex === index ? childIndex + boneNodeOffset : -1)
          .filter((childIndex) => childIndex >= 0);
        if (node.parentIndex !== null &&
            (!Number.isInteger(node.parentIndex) || node.parentIndex < 0 ||
             node.parentIndex >= pkg.skinRig.nodes.length || node.parentIndex === index)) {
          throw new Error(`Cannot export skin rig: invalid parent index for node '${node.name}'.`);
        }
        return {
          name: node.name,
          translation: node.translation,
          rotation: node.rotation,
          scale: node.scale,
          ...(children.length > 0 ? { children } : {}),
        };
      }),
    ];
    const sceneRoots = [0, ...pkg.skinRig.nodes
      .map((node, index) => node.parentIndex === null || node.parentIndex < 0 || node.parentIndex >= pkg.skinRig.nodes.length
        ? index + boneNodeOffset : -1)
      .filter((index) => index >= 0)];
    const jointNodeIndices = pkg.skinRig.jointNodeIndices.map((index) => {
      if (!Number.isInteger(index) || index < 0 || index >= pkg.skinRig.nodes.length) {
        throw new Error(`Cannot export skin rig: joint node index ${index} is out of range.`);
      }
      return index + boneNodeOffset;
    });
    const skin: Record<string, unknown> = {
      name: `Skin_${pkg.bodyId}`,
      joints: jointNodeIndices,
      inverseBindMatrices: 6,
    };
    if (pkg.skinRig.skeletonRootNodeIndex !== null) {
      const root = pkg.skinRig.skeletonRootNodeIndex;
      if (!Number.isInteger(root) || root < 0 || root >= pkg.skinRig.nodes.length) {
        throw new Error('Cannot export skin rig: skeleton root node index is out of range.');
      }
      skin.skeleton = root + boneNodeOffset;
    }

    const gltfJson = {
      asset: { version: '2.0', generator: 'OsteoRig Body Engine v1.2.0-skinned-glb' },
      scene: 0,
      scenes: [{ nodes: sceneRoots }],
      nodes,
      meshes: [{
        name: meshName,
        primitives: [{
          attributes: {
            POSITION: 0,
            NORMAL: 1,
            TEXCOORD_0: 2,
            JOINTS_0: 3,
            WEIGHTS_0: 4,
          },
          indices: 5,
          material: 0,
          mode: 4,
        }],
      }],
      skins: [skin],
      materials: [{
        name: 'SkinBaseMaterial',
        pbrMetallicRoughness: {
          baseColorFactor: [0.82, 0.68, 0.58, 1.0],
          metallicFactor: 0,
          roughnessFactor: 0.62,
        },
      }],
      buffers: [{ byteLength: binaryLength }],
      bufferViews,
      accessors: [
        { bufferView: positionView, componentType: 5126, count: vertexCount, type: 'VEC3', min: minPos, max: maxPos },
        { bufferView: normalView, componentType: 5126, count: vertexCount, type: 'VEC3' },
        { bufferView: uvView, componentType: 5126, count: vertexCount, type: 'VEC2' },
        { bufferView: jointsView, componentType: 5123, count: vertexCount, type: 'VEC4' },
        { bufferView: weightsView, componentType: 5126, count: vertexCount, type: 'VEC4' },
        { bufferView: indicesView, componentType: 5125, count: indices.length, type: 'SCALAR' },
        { bufferView: inverseBindView, componentType: 5126, count: jointCount, type: 'MAT4' },
      ],
    };

    const binBuffer = new Uint8Array(binaryLength);
    let writeOffset = 0;
    for (const part of binaryParts) {
      binBuffer.set(part, writeOffset);
      writeOffset += part.byteLength;
    }

    const jsonBytesUnpadded = new TextEncoder().encode(JSON.stringify(gltfJson));
    const jsonPaddedLen = pad4(jsonBytesUnpadded.byteLength);
    const jsonBytes = new Uint8Array(jsonPaddedLen);
    jsonBytes.set(jsonBytesUnpadded);
    jsonBytes.fill(0x20, jsonBytesUnpadded.byteLength);

    const binPaddedLen = pad4(binBuffer.byteLength);
    const totalGlbLen = 12 + 8 + jsonPaddedLen + 8 + binPaddedLen;
    const glbBuffer = new ArrayBuffer(totalGlbLen);
    const dataView = new DataView(glbBuffer);

    dataView.setUint32(0, 0x46546c67, true);
    dataView.setUint32(4, 2, true);
    dataView.setUint32(8, totalGlbLen, true);
    dataView.setUint32(12, jsonPaddedLen, true);
    dataView.setUint32(16, 0x4e4f534a, true);
    new Uint8Array(glbBuffer, 20, jsonPaddedLen).set(jsonBytes);

    const binChunkOffset = 20 + jsonPaddedLen;
    dataView.setUint32(binChunkOffset, binPaddedLen, true);
    dataView.setUint32(binChunkOffset + 4, 0x004e4942, true);
    new Uint8Array(glbBuffer, binChunkOffset + 8, binPaddedLen).set(binBuffer);

    return glbBuffer;
  }
}

export const bodyMeshExporter = new BodyMeshExporter();
