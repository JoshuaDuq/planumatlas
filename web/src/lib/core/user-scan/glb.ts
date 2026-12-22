// A binary glTF of triangle meshes, laid out as brain_model publishes its layers.
import type { Region } from '../../types/index.ts';

type Rgb = readonly [number, number, number];

export interface GlbMesh {
  name: string;
  /** Written on the node and the mesh, as the published layers carry them; the loader reads both. */
  extras: Record<string, unknown>;
  /** sRGB 0–255; without one the mesh takes the loader's default material. */
  color?: Rgb;
  positions: Float32Array;
  normals: Float32Array;
  index: Uint32Array;
  /** Custom per-vertex fields, named as glTF requires (a leading underscore). */
  attributes?: Record<string, Float32Array>;
  /** Whether the node carries the extras too: the envelopes' nodes do not. */
  nodeExtras?: boolean;
}

/** brain_model's material roughness for every region. */
const ROUGHNESS = 0.78;
const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;
const FLOAT = 5126;
const UNSIGNED_INT = 5125;
const TRIANGLES = 4;

const toLinear = (value: number) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** `toLinear` undone, to the whole sRGB value it was given. */
const toSrgb = (value: number) =>
  Math.round(255 * (value <= 0.04045 / 12.92 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055));

/** The fields of a region its mesh carries, which the loader checks against the manifest. */
export const glbRegion = ({
  id,
  label,
  source_name,
  atlas,
  hemisphere,
  source_label_id,
  kind,
}: Region) => ({
  id,
  label,
  source_name,
  atlas,
  hemisphere,
  source_label_id,
  kind,
  region_id: id,
});

const pad4 = (length: number) => (length + 3) & ~3;

function bounds(positions: Float32Array) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let q = 0; q < positions.length; q++) {
    min[q % 3] = Math.min(min[q % 3]!, positions[q]!);
    max[q % 3] = Math.max(max[q % 3]!, positions[q]!);
  }
  return { min, max };
}

/** The meshes of a GLB that `writeGlb` wrote, as it was given them; their arrays are views of `glb`. */
export function readGlb(glb: ArrayBuffer): GlbMesh[] {
  const view = new DataView(glb);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('Not a binary glTF');
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLength))) as {
    nodes: { extras?: unknown }[];
    meshes: {
      name: string;
      extras: Record<string, unknown>;
      primitives: [
        {
          attributes: { POSITION: number; NORMAL: number } & Record<string, number>;
          indices: number;
          material?: number;
        },
      ];
    }[];
    materials?: { pbrMetallicRoughness: { baseColorFactor: number[] } }[];
    accessors: { bufferView: number; count: number; type: string }[];
    bufferViews: { byteOffset: number }[];
  };
  const binary = 20 + jsonLength + 8;
  const at = (accessor: number) => {
    const { bufferView, count, type } = json.accessors[accessor]!;
    return {
      offset: binary + json.bufferViews[bufferView]!.byteOffset,
      length: count * (type === 'VEC3' ? 3 : 1),
    };
  };
  const floats = (accessor: number) => {
    const { offset, length } = at(accessor);
    return new Float32Array(glb, offset, length);
  };
  return json.meshes.map(({ name, extras, primitives: [primitive] }, n) => {
    const { POSITION, NORMAL, ...fields } = primitive.attributes;
    const index = at(primitive.indices);
    const { units: _units, ...given } = extras;
    const own = Object.entries(fields);
    return {
      name,
      extras: given,
      ...(primitive.material !== undefined && {
        color: json
          .materials![primitive.material]!.pbrMetallicRoughness.baseColorFactor.slice(0, 3)
          .map(toSrgb) as [number, number, number],
      }),
      positions: floats(POSITION),
      normals: floats(NORMAL),
      index: new Uint32Array(glb, index.offset, index.length),
      ...(own.length && {
        attributes: Object.fromEntries(own.map(([field, accessor]) => [field, floats(accessor)])),
      }),
      ...(!json.nodes[n]!.extras && { nodeExtras: false }),
    };
  });
}

/** One GLB holding every mesh as its own node, in order. */
export function writeGlb(meshes: readonly GlbMesh[]): ArrayBuffer {
  const views: { buffer: number; byteOffset: number; byteLength: number; target: number }[] = [];
  const accessors: Record<string, unknown>[] = [];
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  const add = (
    data: Float32Array | Uint32Array,
    target: number,
    accessor: Record<string, unknown>,
  ) => {
    views.push({ buffer: 0, byteOffset: byteLength, byteLength: data.byteLength, target });
    chunks.push(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    byteLength = pad4(byteLength + data.byteLength);
    accessors.push({ bufferView: views.length - 1, ...accessor });
    return accessors.length - 1;
  };
  const materials: Record<string, unknown>[] = [];
  const gltfMeshes = meshes.map((mesh) => {
    const count = mesh.positions.length / 3;
    const attributes: Record<string, number> = {
      POSITION: add(mesh.positions, ARRAY_BUFFER, {
        componentType: FLOAT,
        count,
        type: 'VEC3',
        ...bounds(mesh.positions),
      }),
      NORMAL: add(mesh.normals, ARRAY_BUFFER, { componentType: FLOAT, count, type: 'VEC3' }),
    };
    for (const [name, values] of Object.entries(mesh.attributes ?? {})) {
      if (!name.startsWith('_') || values.length !== count)
        throw new Error(`Bad attribute ${name}`);
      attributes[name] = add(values, ARRAY_BUFFER, { componentType: FLOAT, count, type: 'SCALAR' });
    }
    const primitive: Record<string, unknown> = {
      attributes,
      indices: add(mesh.index, ELEMENT_ARRAY_BUFFER, {
        componentType: UNSIGNED_INT,
        count: mesh.index.length,
        type: 'SCALAR',
      }),
      mode: TRIANGLES,
    };
    if (mesh.color) {
      primitive['material'] = materials.length;
      materials.push({
        name: mesh.name,
        pbrMetallicRoughness: {
          baseColorFactor: [...mesh.color.map(toLinear), 1],
          roughnessFactor: ROUGHNESS,
          metallicFactor: 0,
        },
        doubleSided: true,
      });
    }
    return {
      name: mesh.name,
      extras: { ...mesh.extras, units: 'meters' },
      primitives: [primitive],
    };
  });
  const json = {
    asset: { version: '2.0', generator: 'Planum user scan' },
    scene: 0,
    scenes: [{ nodes: meshes.map((_, n) => n) }],
    nodes: meshes.map((mesh, n) => ({
      name: mesh.name,
      mesh: n,
      ...(mesh.nodeExtras !== false && { extras: mesh.extras }),
    })),
    meshes: gltfMeshes,
    ...(materials.length && { materials }),
    accessors,
    bufferViews: views,
    buffers: [{ byteLength }],
  };
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = pad4(text.length);
  const glb = new Uint8Array(12 + 8 + jsonLength + 8 + byteLength);
  const view = new DataView(glb.buffer);
  view.setUint32(0, 0x46546c67, true); // glTF
  view.setUint32(4, 2, true);
  view.setUint32(8, glb.length, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true); // JSON
  glb.set(text, 20);
  glb.fill(0x20, 20 + text.length, 20 + jsonLength);
  const binary = 20 + jsonLength;
  view.setUint32(binary, byteLength, true);
  view.setUint32(binary + 4, 0x004e4942, true); // BIN
  views.forEach(({ byteOffset }, n) => glb.set(chunks[n]!, binary + 8 + byteOffset));
  return glb.buffer;
}
