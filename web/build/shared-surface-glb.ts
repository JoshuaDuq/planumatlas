import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { glbChunks, parseJson, writeGlb } from '../src/lib/core/assets/glb.ts';
import { normalCorrections } from '../src/lib/core/assets/mesh-normals.ts';
import { SURFACE_FILE } from '../src/lib/core/assets/published-assets.ts';
import {
  cutSurface,
  labelsType,
  predicted,
  readSurface,
  restoreGlb,
  SHARED_SURFACE,
  sideOf,
  SIDES,
  wholeNumbers,
} from '../src/lib/core/assets/shared-surface.ts';
import type {
  Labels,
  LayerGltf,
  SharedSurfaceParts,
  Side,
  Surface,
  Values,
} from '../src/lib/core/assets/shared-surface.ts';
import { compressGlb } from './meshopt-glb.ts';

const TYPES = {
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
} as const;

/** `like`'s element type, for `length` of them. */
const emptied = (like: Values, length: number) =>
  new (like.constructor as new (length: number) => Values)(length);

const bytesOf = ({ buffer, byteOffset, byteLength }: Values | Uint32Array) =>
  new Uint8Array(buffer, byteOffset, byteLength);

/** A published GLB's JSON chunk, and its meshes of one hemisphere. */
function open(glb: Uint8Array) {
  const { json, bin } = glbChunks(glb);
  const { meshes, accessors, bufferViews } = parseJson<LayerGltf>(json);
  const values = (accessor: number) => {
    const { bufferView, componentType } = accessors[accessor]!;
    const { byteOffset, byteLength } = bufferViews[bufferView]!;
    const { buffer } = new Uint8Array(bin.subarray(byteOffset, byteOffset + byteLength));
    return new TYPES[componentType as keyof typeof TYPES](buffer);
  };
  const of = (side: Side) =>
    meshes
      .filter((mesh) => sideOf(mesh) === side)
      .map(({ extras, primitives: [{ attributes, indices }] }) => ({
        boundary: extras.boundary,
        index: Uint32Array.from(values(indices)),
        attributes: Object.fromEntries(
          Object.entries(attributes).map(([name, accessor]) => [name, values(accessor) as Values]),
        ),
      }));
  return { json, of };
}

/** The binary chunk of a GLB being written: each piece aligned, in a view of its own. */
class Pieces {
  readonly views: { buffer: 0; byteOffset: number; byteLength: number }[] = [];
  private readonly parts: Uint8Array[] = [];
  private length = 0;

  /** The view these bytes are now in. */
  add(bytes: Uint8Array): number {
    this.views.push({ buffer: 0, byteOffset: this.length, byteLength: bytes.length });
    const padding = new Uint8Array(-bytes.length & 3);
    this.parts.push(bytes, padding);
    this.length += bytes.length + padding.length;
    return this.views.length - 1;
  }

  glb(gltf: object): Uint8Array {
    const buffers = [{ byteLength: this.length }];
    return writeGlb(
      { asset: { version: '2.0' }, ...gltf, buffers, bufferViews: this.views },
      Buffer.concat(this.parts),
    );
  }
}

/**
 * The parcel of each surface vertex, found by its position's bits: a parcel lists its own vertices
 * first, in the surface's order, then the points the cut adds.
 */
function labelsOf(surface: Surface, parcels: readonly Surface[]): Labels {
  const keys = ({ attributes }: Surface) => {
    const bits = new Uint32Array(attributes['POSITION']!.buffer);
    return Array.from({ length: bits.length / 3 }, (_, at) =>
      bits.slice(3 * at, 3 * at + 3).join(),
    );
  };
  const vertices = new Map(keys(surface).map((key, vertex) => [key, vertex]));
  const labels = new (labelsType(parcels.length))(surface.attributes['POSITION']!.length / 3);
  parcels.forEach((parcel, label) => {
    let last = -1;
    for (const key of keys(parcel)) {
      const vertex = vertices.get(key);
      if (vertex === undefined || vertex <= last) break;
      labels[vertex] = label;
      last = vertex;
    }
  });
  return labels;
}

/** An atlas's labels, its cut of the surface, and the values each point of the cut has in its parcels. */
function cutOf(surface: Surface, parcels: readonly Surface[]) {
  const labels = labelsOf(surface, parcels);
  const cut = cutSurface(surface.index, labels, parcels.length);
  parcels.forEach(({ index, attributes }, label) => {
    const { points, triangles } = cut.parcels[label]!;
    if (3 * points.length !== attributes['POSITION']!.length || triangles.length !== index.length)
      throw new Error(`Mesh ${label} is not the shared surface cut by the atlas's labels.`);
  });
  const points = labels.length + cut.edges.length / 2 + cut.mixed.length / 3;
  const values = Object.entries(parcels[0]!.attributes).map(([name, first]): [string, Values] => {
    const size = first.length / cut.parcels[0]!.points.length;
    const held = emptied(first, size * points);
    parcels.forEach(({ attributes }, label) =>
      cut.parcels[label]!.points.forEach((point, at) =>
        held.set(attributes[name]!.subarray(size * at, size * (at + 1)), size * point),
      ),
    );
    return [name, held];
  });
  return { labels, cut, values };
}

function atlasPart(glb: Uint8Array, surfaces: Record<Side, Surface>): Uint8Array {
  const { json, of } = open(glb);
  const pieces = new Pieces();
  return sharedGlb(pieces, json, (side) => {
    const surface = surfaces[side];
    const { labels, cut, values } = cutOf(surface, of(side));
    const added = values.map(([name, held]) => {
      const guess = predicted(surface.attributes[name]!, cut);
      const actual = held.slice(held.length - guess.length);
      const [from, to] = [wholeNumbers(guess), wholeNumbers(actual)];
      to.forEach((value, at) => (to[at] = value - from[at]!));
      return [name, pieces.add(bytesOf(actual))];
    });
    return { labels: pieces.add(bytesOf(labels)), added: Object.fromEntries(added) };
  });
}

function envelopePart(glb: Uint8Array): Uint8Array {
  const { json, of } = open(glb);
  const pieces = new Pieces();
  return sharedGlb(pieces, json, (side) => {
    const { index, attributes } = of(side).find(({ boundary }) => boundary === 'white')!;
    const position = attributes['POSITION'] as Float32Array;
    const normal = normalCorrections(attributes['NORMAL'] as Int16Array, position, index);
    const count = position.length / 3;
    const encoded = MeshoptEncoder.encodeGltfBuffer(bytesOf(position), count, 12, 'ATTRIBUTES', 0);
    return { white: { POSITION: pieces.add(encoded), NORMAL: pieces.add(bytesOf(normal)) } };
  });
}

/** A GLB that a reader without the shared surface must refuse. */
function sharedGlb(
  pieces: Pieces,
  json: Uint8Array,
  part: (side: Side) => SharedSurfaceParts['hemispheres'][Side],
): Uint8Array {
  const shared: SharedSurfaceParts = {
    json: pieces.add(json),
    hemispheres: { left: part('left'), right: part('right') },
  };
  return pieces.glb({
    extensionsUsed: [SHARED_SURFACE],
    extensionsRequired: [SHARED_SURFACE],
    extensions: { [SHARED_SURFACE]: shared },
  });
}

/** The pial envelopes with an atlas's per-vertex values, each on the surface vertex it was read at. */
function surfaceGlb(envelopes: Uint8Array, atlas: Uint8Array): Uint8Array {
  const pieces = new Pieces();
  const accessors: object[] = [];
  const accessor = (values: Values | Uint32Array, count: number) => {
    const [componentType] = Object.entries(TYPES).find(([, type]) => values instanceof type)!;
    const type = values.length === 3 * count ? 'VEC3' : 'SCALAR';
    const bufferView = pieces.add(bytesOf(values));
    return accessors.push({ bufferView, componentType: Number(componentType), count, type }) - 1;
  };
  const [layers, cortex] = [open(envelopes), open(atlas)];
  const meshes = SIDES.map((side) => {
    const pial = layers.of(side).find(({ boundary }) => boundary === 'pial')!;
    const { labels, values } = cutOf(pial, cortex.of(side));
    const count = labels.length;
    const own = { ...Object.fromEntries(values), ...pial.attributes };
    const attributes = Object.entries(own).map(([name, held]) => {
      const size = held.length === 3 * count || name === 'POSITION' || name === 'NORMAL' ? 3 : 1;
      return [name, accessor(held.slice(0, size * count), count)];
    });
    return {
      extras: { hemisphere: side },
      primitives: [
        {
          attributes: Object.fromEntries(attributes),
          indices: accessor(pial.index, pial.index.length),
        },
      ],
    };
  });
  return pieces.glb({ accessors, meshes });
}

/** The published paths of one anatomy's cortex, which the site serves on one surface. */
export interface SharingLayers {
  surface: string;
  envelopes: string;
  atlases: string[];
  /** The geometry of each two atlases' overlaps. */
  overlaps: string[];
}

export function sharingLayers(publicDirectory: string): SharingLayers[] {
  const read = <T>(path: string) =>
    JSON.parse(readFileSync(resolve(publicDirectory, path), 'utf8')) as T;
  return read<{ anatomies: { id: string }[] }>('models/anatomies.json').anatomies.map(({ id }) => {
    const { atlases, solid_envelopes, atlas_comparisons } = read<{
      atlases: { file: string }[];
      atlas_comparisons: { file: string }[];
      solid_envelopes: { file: string };
    }>(`models/${id}/manifest.json`);
    return {
      surface: `models/${id}/${SURFACE_FILE}`,
      envelopes: `models/${id}/${solid_envelopes.file}`,
      atlases: atlases.map(({ file }) => `models/${id}/${file}`),
      overlaps: atlas_comparisons.map(({ file }) => {
        const { geometry } = read<{ geometry: { file: string } }>(`models/${id}/${file}`);
        return `models/${id}/${geometry.file}`;
      }),
    };
  });
}

/**
 * One anatomy's cortex as the site serves it, by path: the surface once, compressed as the other
 * layers are, and each published GLB as what it adds. A GLB that does not come back byte for byte
 * stops the build.
 */
export async function shareSurface(
  { surface, envelopes, atlases, overlaps }: SharingLayers,
  published: (path: string) => Uint8Array,
): Promise<Map<string, Uint8Array>> {
  await MeshoptEncoder.ready;
  const whole = await compressGlb(surfaceGlb(published(envelopes), published(atlases[0]!)));
  const surfaces = await readSurface(whole);
  const served = new Map([
    [surface, whole],
    [envelopes, envelopePart(published(envelopes))],
    ...[...atlases, ...overlaps].map(
      (path) => [path, atlasPart(published(path), surfaces)] as const,
    ),
  ]);
  for (const path of [envelopes, ...atlases, ...overlaps]) {
    const restored = await restoreGlb(served.get(path)!, surfaces);
    if (!Buffer.from(restored.buffer).equals(published(path))) {
      throw new Error(`${path} does not come back from the shared surface as published.`);
    }
  }
  return served;
}
