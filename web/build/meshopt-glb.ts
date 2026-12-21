import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import {
  MESH_NORMALS,
  normalCorrections,
  normalsFrom,
  type MeshNormalsView,
} from '../src/lib/core/assets/mesh-normals.ts';

const EXTENSION = 'EXT_meshopt_compression';
const GLB_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const FLOAT = 5126;
const SHORT = 5122;
const INDEX_SIZES: Readonly<Record<number, number>> = { 5123: 2, 5125: 4 };

type Mode = 'ATTRIBUTES' | 'INDICES';

interface BufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
  extensions?: Record<string, unknown>;
}

interface Accessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
  sparse?: unknown;
}

interface Gltf {
  buffers: { byteLength: number; uri?: string; extensions?: Record<string, unknown> }[];
  bufferViews: BufferView[];
  accessors: Accessor[];
  meshes?: { primitives: { attributes: Record<string, number>; indices?: number }[] }[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
}

function readGlb(glb: Uint8Array): { gltf: Gltf; bin: Uint8Array } {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC || view.getUint32(4, true) !== 2) {
    throw new Error('Not a glTF 2.0 binary.');
  }
  let gltf: Gltf | null = null;
  let bin: Uint8Array = new Uint8Array(0);
  for (let at = 12; at < glb.byteLength;) {
    const length = view.getUint32(at, true);
    const chunk = glb.subarray(at + 8, at + 8 + length);
    const type = view.getUint32(at + 4, true);
    if (type === JSON_CHUNK) gltf = JSON.parse(new TextDecoder().decode(chunk)) as Gltf;
    else if (type === BIN_CHUNK) bin = chunk;
    at += 8 + length;
  }
  if (!gltf) throw new Error('The GLB has no JSON chunk.');
  return { gltf, bin };
}

function writeGlb(gltf: Gltf, bin: Uint8Array): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(gltf));
  const json = new Uint8Array(text.length + (-text.length & 3)).fill(0x20);
  json.set(text);
  const body = new Uint8Array(bin.length + (-bin.length & 3));
  body.set(bin);
  const glb = new Uint8Array(12 + 8 + json.length + 8 + body.length);
  const view = new DataView(glb.buffer);
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, glb.length, true);
  view.setUint32(12, json.length, true);
  view.setUint32(16, JSON_CHUNK, true);
  glb.set(json, 20);
  view.setUint32(20 + json.length, body.length, true);
  view.setUint32(24 + json.length, BIN_CHUNK, true);
  glb.set(body, 28 + json.length);
  return glb;
}

interface Compressible {
  /** The views a mesh reads float positions or triangle indices from, each with how it is encoded. */
  meshopt: Map<number, { mode: Mode; stride: number; count: number }>;
  /** The views of int16 normals, each with the accessors of the mesh it belongs to. */
  normals: Map<number, { position: number; indices: number }>;
}

function compressible(gltf: Gltf): Compressible {
  const views: Compressible['meshopt'] = new Map();
  const normals: Compressible['normals'] = new Map();
  /** The accessor's view, which must hold it alone and tightly packed. */
  const own = (index: number, stride: number) => {
    const accessor = gltf.accessors[index]!;
    const view = gltf.bufferViews[accessor.bufferView!]!;
    const plain =
      !accessor.sparse &&
      !accessor.byteOffset &&
      (view.byteStride ?? stride) === stride &&
      view.byteLength === accessor.count * stride;
    if (!plain) throw new Error(`Accessor ${index} is not one tightly packed view of its own.`);
    return accessor.bufferView!;
  };
  const claim = (index: number, mode: Mode, stride: number) => {
    const view = own(index, stride);
    const { count } = gltf.accessors[index]!;
    const known = views.get(view);
    if (known && (known.mode !== mode || known.count !== count)) {
      throw new Error(`Accessor ${index} is not one tightly packed view of its own.`);
    }
    views.set(view, { mode, stride, count });
  };
  for (const mesh of gltf.meshes ?? []) {
    for (const { attributes, indices } of mesh.primitives) {
      const position = gltf.accessors[attributes['POSITION']!]!;
      if (position.componentType !== FLOAT || position.type !== 'VEC3') {
        throw new Error('Positions must be float VEC3.');
      }
      claim(attributes['POSITION']!, 'ATTRIBUTES', 12);
      if (indices === undefined) continue;
      const size = INDEX_SIZES[gltf.accessors[indices]!.componentType];
      if (!size) throw new Error('Indices must be 16- or 32-bit.');
      claim(indices, 'INDICES', size);
      if (attributes['NORMAL'] === undefined) continue;
      const normal = gltf.accessors[attributes['NORMAL']]!;
      if (normal.componentType !== SHORT || normal.type !== 'VEC3') {
        throw new Error('Normals must be int16 VEC3.');
      }
      const view = own(attributes['NORMAL'], 6);
      const mesh = { position: attributes['POSITION']!, indices };
      const known = normals.get(view);
      if (known && (known.position !== mesh.position || known.indices !== mesh.indices)) {
        throw new Error(`View ${view} holds the normals of two meshes.`);
      }
      normals.set(view, mesh);
    }
  }
  return { meshopt: views, normals };
}

/**
 * The GLB with its positions and triangle indices under EXT_meshopt_compression (vertex codec 0),
 * its normals as corrections to the mesh's own (mesh-normals.ts), and every other view copied as it
 * is. The encoding is lossless and keeps order: ATTRIBUTES for the positions, INDICES for the
 * triangles, where TRIANGLES would rotate each triangle's corners and change the order translucent
 * surfaces blend in. A view that does not decode to its source bytes stops the build.
 */
export async function compressGlb(glb: Uint8Array): Promise<Uint8Array> {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const { gltf, bin } = readGlb(glb);
  if (gltf.buffers.length !== 1 || gltf.buffers[0]!.uri !== undefined) {
    throw new Error('Only a GLB whose one buffer is its binary chunk is compressed.');
  }
  const targets = compressible(gltf);
  if (!targets.meshopt.size) throw new Error('The GLB has no mesh to compress.');

  const parts: Uint8Array[] = [];
  let length = 0;
  const append = (bytes: Uint8Array) => {
    const padding = -length & 3;
    if (padding) parts.push(new Uint8Array(padding));
    parts.push(bytes);
    const offset = length + padding;
    length = offset + bytes.length;
    return offset;
  };
  /** The bytes alone and aligned, for any element type: a Buffer's own `slice` shares its memory. */
  const copyOf = (bytes: Uint8Array) => new Uint8Array(bytes).buffer;
  const bufferOf = (accessor: number) => {
    const { byteOffset = 0, byteLength } = gltf.bufferViews[gltf.accessors[accessor]!.bufferView!]!;
    return copyOf(bin.subarray(byteOffset, byteOffset + byteLength));
  };
  /** The corrections to the normals `source` holds, for the mesh they belong to. */
  const corrected = (source: Uint8Array, mesh: { position: number; indices: number }) => {
    const normals = new Int16Array(copyOf(source));
    const position = new Float32Array(bufferOf(mesh.position));
    const { componentType } = gltf.accessors[mesh.indices]!;
    const index =
      INDEX_SIZES[componentType] === 2
        ? new Uint16Array(bufferOf(mesh.indices))
        : new Uint32Array(bufferOf(mesh.indices));
    const corrections = normalCorrections(normals, position, index);
    if (!Buffer.from(normalsFrom(corrections, position, index).buffer).equals(source)) {
      throw new Error('The corrections do not give back the published normals.');
    }
    return new Uint8Array(corrections.buffer);
  };
  let fallback = 0;
  /** Where a view that is decoded would lie in the fallback buffer. */
  const decodedView = (view: BufferView) => {
    const byteOffset = fallback;
    fallback += view.byteLength + (-view.byteLength & 3);
    return { ...view, buffer: 1, byteOffset };
  };
  gltf.bufferViews = gltf.bufferViews.map((view, index) => {
    const start = view.byteOffset ?? 0;
    const source = bin.subarray(start, start + view.byteLength);
    const mesh = targets.normals.get(index);
    if (mesh) {
      const bytes = corrected(source, mesh);
      const normals: MeshNormalsView = {
        buffer: 0,
        byteOffset: append(bytes),
        byteLength: bytes.length,
        ...mesh,
      };
      return {
        ...decodedView(view),
        extensions: { ...view.extensions, [MESH_NORMALS]: normals },
      };
    }
    const target = targets.meshopt.get(index);
    if (!target) return { ...view, byteOffset: append(source) };
    const { mode, stride, count } = target;
    const encoded = MeshoptEncoder.encodeGltfBuffer(source, count, stride, mode, 0);
    const decoded = new Uint8Array(count * stride);
    MeshoptDecoder.decodeGltfBuffer(decoded, count, stride, encoded, mode);
    if (!Buffer.from(decoded).equals(source)) {
      throw new Error(`View ${index} does not decode to its source bytes.`);
    }
    const meshopt = { buffer: 0, byteOffset: append(encoded), byteLength: encoded.length };
    return {
      ...decodedView(view),
      extensions: {
        ...view.extensions,
        [EXTENSION]: { ...meshopt, byteStride: stride, count, mode },
      },
    };
  });
  const body = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    body.set(part, at);
    at += part.length;
  }
  // The fallback buffer holds no data: a reader without the decoders must refuse the file.
  gltf.buffers = [
    { byteLength: length },
    { byteLength: fallback, extensions: { [EXTENSION]: { fallback: true } } },
  ];
  const extensions = targets.normals.size ? [EXTENSION, MESH_NORMALS] : [EXTENSION];
  gltf.extensionsUsed = [...(gltf.extensionsUsed ?? []), ...extensions];
  gltf.extensionsRequired = [...(gltf.extensionsRequired ?? []), ...extensions];
  return writeGlb(gltf, body);
}

interface LayerManifest {
  atlases?: { file: string }[];
  detail_levels?: { file: string }[];
  solid_envelopes?: { file: string };
  supplemental_layers?: { file: string }[];
}

/**
 * The GLBs each published anatomy's model loader reads (`models/anatomies.json`, then each
 * anatomy's manifest), keyed as the published map is. The atlas comparison geometry is left out:
 * the app checks it against the SHA-256 its manifest records, which only the published bytes match.
 */
export function modelLayers(publicDirectory: string): string[] {
  const read = <T>(path: string) =>
    JSON.parse(readFileSync(resolve(publicDirectory, path), 'utf8')) as T;
  const { anatomies } = read<{ anatomies: { id: string }[] }>('models/anatomies.json');
  return anatomies
    .flatMap(({ id }) => {
      const manifest = read<LayerManifest>(`models/${id}/manifest.json`);
      const layers = [
        ...(manifest.atlases ?? []),
        ...(manifest.detail_levels ?? []),
        ...(manifest.solid_envelopes ? [manifest.solid_envelopes] : []),
        ...(manifest.supplemental_layers ?? []),
      ];
      return layers.map(({ file }) => `models/${id}/${file}`);
    })
    .sort();
}
