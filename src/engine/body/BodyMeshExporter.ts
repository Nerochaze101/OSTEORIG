/**
 * BodyMeshExporter: Exports generated body meshes and metadata to GLB binary, glTF, and JSON.
 */

import type { GeneratedBodyPackage } from './bodyTypes';

export class BodyMeshExporter {
  exportBodyJSON(pkg: GeneratedBodyPackage): string {
    return JSON.stringify(pkg, null, 2);
  }

  buildBodyGlbBuffer(pkg: GeneratedBodyPackage): ArrayBuffer {
    // Construct a valid binary GLB buffer containing the generated body mesh geometry
    const meshName = `Body_${pkg.bodyId}`;
    const allPositions: number[] = [];
    const allNormals: number[] = [];
    const allUvs: number[] = [];
    const allIndices: number[] = [];
    let indexOffset = 0;

    for (const prim of pkg.meshData.primitives) {
      const vBase = indexOffset;
      allPositions.push(...prim.positions);
      allNormals.push(...prim.normals);
      allUvs.push(...prim.uvs);
      for (const idx of prim.indices) {
        allIndices.push(idx + vBase);
      }
      indexOffset += prim.positions.length / 3;
    }

    const posBytes = new Float32Array(allPositions);
    const normBytes = new Float32Array(allNormals);
    const uvBytes = new Float32Array(allUvs);
    const idxBytes = new Uint32Array(allIndices);

    // Byte alignment padding
    const pad4 = (n: number) => (n + 3) & ~3;
    const posLen = pad4(posBytes.byteLength);
    const normLen = pad4(normBytes.byteLength);
    const uvLen = pad4(uvBytes.byteLength);
    const idxLen = pad4(idxBytes.byteLength);
    const totalBinLen = posLen + normLen + uvLen + idxLen;

    const binBuffer = new ArrayBuffer(totalBinLen);
    const binView = new Uint8Array(binBuffer);

    let offset = 0;
    binView.set(new Uint8Array(posBytes.buffer), offset);
    offset += posLen;
    binView.set(new Uint8Array(normBytes.buffer), offset);
    offset += normLen;
    binView.set(new Uint8Array(uvBytes.buffer), offset);
    offset += uvLen;
    binView.set(new Uint8Array(idxBytes.buffer), offset);

    const minPos = [-1, 0, -1];
    const maxPos = [1, pkg.heightCm / 100, 1];

    const gltfJson = {
      asset: { version: '2.0', generator: 'OsteoRig Body Engine v1.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ name: meshName, mesh: 0 }],
      meshes: [
        {
          name: meshName,
          primitives: [
            {
              attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
              indices: 3,
              material: 0,
            },
          ],
        },
      ],
      materials: [{ name: 'SkinBaseMaterial', pbrMetallicRoughness: { baseColorFactor: [0.82, 0.68, 0.58, 1.0], roughnessFactor: 0.6 } }],
      buffers: [{ byteLength: totalBinLen }],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: posBytes.byteLength, target: 34962 },
        { buffer: 0, byteOffset: posLen, byteLength: normBytes.byteLength, target: 34962 },
        { buffer: 0, byteOffset: posLen + normLen, byteLength: uvBytes.byteLength, target: 34962 },
        { buffer: 0, byteOffset: posLen + normLen + uvLen, byteLength: idxBytes.byteLength, target: 34963 },
      ],
      accessors: [
        { bufferView: 0, byteOffset: 0, componentType: 5126, count: allPositions.length / 3, type: 'VEC3', min: minPos, max: maxPos },
        { bufferView: 1, byteOffset: 0, componentType: 5126, count: allNormals.length / 3, type: 'VEC3' },
        { bufferView: 2, byteOffset: 0, componentType: 5126, count: allUvs.length / 2, type: 'VEC2' },
        { bufferView: 3, byteOffset: 0, componentType: 5125, count: allIndices.length, type: 'SCALAR' },
      ],
    };

    const jsonString = JSON.stringify(gltfJson);
    const jsonEncoder = new TextEncoder();
    const jsonBytesUnpadded = jsonEncoder.encode(jsonString);
    const jsonPaddedLen = pad4(jsonBytesUnpadded.byteLength);
    const jsonBytes = new Uint8Array(jsonPaddedLen);
    jsonBytes.set(jsonBytesUnpadded);
    for (let i = jsonBytesUnpadded.byteLength; i < jsonPaddedLen; i++) {
      jsonBytes[i] = 0x20; // space padding
    }

    const totalGlbLen = 12 + 8 + jsonPaddedLen + 8 + totalBinLen;
    const glbBuffer = new ArrayBuffer(totalGlbLen);
    const dv = new DataView(glbBuffer);

    // GLB Header
    dv.setUint32(0, 0x46546c67, true); // 'glTF'
    dv.setUint32(4, 2, true); // version 2
    dv.setUint32(8, totalGlbLen, true);

    // JSON Chunk
    dv.setUint32(12, jsonPaddedLen, true);
    dv.setUint32(16, 0x4e4f534a, true); // 'JSON'
    new Uint8Array(glbBuffer, 20, jsonPaddedLen).set(jsonBytes);

    // BIN Chunk
    const binChunkOffset = 20 + jsonPaddedLen;
    dv.setUint32(binChunkOffset, totalBinLen, true);
    dv.setUint32(binChunkOffset + 4, 0x004e4942, true); // 'BIN\0'
    new Uint8Array(glbBuffer, binChunkOffset + 8, totalBinLen).set(binView);

    return glbBuffer;
  }
}

export const bodyMeshExporter = new BodyMeshExporter();
