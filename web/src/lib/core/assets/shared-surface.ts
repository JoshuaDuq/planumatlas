// Every cortical atlas is the same FreeSurfer surface cut by a label map, as is the overlap of two
// atlases, and the tissue envelopes hold that surface again. The site serves it once per anatomy
// (`cortex-surface.glb`), and each of those GLBs as what it adds: its JSON, its labels, and what its
// vertices differ by from their prediction.
// The build (web/build/shared-surface-glb.ts) writes both; `restoreGlb` gives back the published GLB,
// byte for byte.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { emptyGlb, glbChunks, parseJson } from './glb.ts';
import { MESH_NORMALS, normalsFrom } from './mesh-normals.ts';
import type { MeshNormalsView } from './mesh-normals.ts';

/** The glTF extension of a GLB served as what it adds to the shared surface. */
export const SHARED_SURFACE = 'PLANUM_shared_surface';

export const SIDES = ['left', 'right'] as const;
export type Side = (typeof SIDES)[number];

export type Values = Float32Array | Int16Array | Uint16Array | Uint8Array;
type ValuesType = new (from: number | ArrayBuffer) => Values;
interface ArrayType {
  new (buffer: ArrayBuffer, byteOffset?: number, length?: number): Values | Uint32Array;
  readonly BYTES_PER_ELEMENT: number;
}
/** The array of each glTF component type; an index alone may hold whole 32-bit numbers. */
const ARRAYS: Readonly<Record<number, ArrayType>> = {
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
};

/** One hemisphere's surface: its triangles, and every vertex attribute by its glTF name. */
export interface Surface {
  index: Uint32Array;
  attributes: Record<string, Values>;
}

/** The extension's object. Every number is a buffer view of the file. */
export interface SharedSurfaceParts {
  /** The published JSON chunk, as it is. */
  json: number;
  hemispheres: Record<Side, AtlasParts | EnvelopeParts>;
}

/**
 * A cortical atlas or an overlap of two: each surface vertex's mesh, among its hemisphere's, and the
 * added points' differences.
 */
export interface AtlasParts {
  labels: number;
  added: Record<string, number>;
}

/** The envelopes: the pial surface is the shared one, and the white one has its triangles. */
export interface EnvelopeParts {
  white: { POSITION: number; NORMAL: number };
}

interface BufferView {
  byteOffset: number;
  byteLength: number;
  extensions?: {
    EXT_meshopt_compression?: {
      byteOffset: number;
      byteLength: number;
      byteStride: number;
      count: number;
      mode: string;
    };
    [MESH_NORMALS]?: MeshNormalsView;
  };
}

/** What the app and the build read of a published layer's JSON. */
export interface LayerGltf {
  buffers: { byteLength: number }[];
  bufferViews: BufferView[];
  accessors: { bufferView: number; componentType: number; count: number }[];
  meshes: {
    extras: { id: string; hemisphere?: Side; boundary?: 'pial' | 'white' };
    primitives: [{ attributes: Record<string, number>; indices: number }];
  }[];
}

/** A mesh's hemisphere, which an overlap states in its id alone (`overlap:left:3:17`). */
export const sideOf = ({ extras }: LayerGltf['meshes'][number]): string | undefined =>
  extras.hemisphere ?? extras.id.split(':')[1];

/** A surface vertex's parcel, in two bytes where a hemisphere has more parcels than one byte counts. */
export type Labels = Uint8Array | Uint16Array;
export const labelsType = (parcels: number) => (parcels > 256 ? Uint16Array : Uint8Array);

export interface SharedSurfaceGltf {
  bufferViews: BufferView[];
  extensions: { [SHARED_SURFACE]: SharedSurfaceParts };
}

/** Bytes alone and aligned, for any element type. */
const copied = (bytes: Uint8Array): ArrayBuffer => new Uint8Array(bytes).buffer;

/** The surface a `cortex-surface.glb` holds, compressed as every model layer is (meshopt-glb.ts). */
export async function readSurface(glb: Uint8Array): Promise<Record<Side, Surface>> {
  await MeshoptDecoder.ready;
  const { json, bin } = glbChunks(glb);
  const { meshes, accessors, bufferViews } = parseJson<LayerGltf>(json);
  const decoded = (accessor: number): ArrayBuffer => {
    const { extensions, byteOffset, byteLength } = bufferViews[accessors[accessor]!.bufferView]!;
    const meshopt = extensions?.EXT_meshopt_compression;
    if (!meshopt) return copied(bin.subarray(byteOffset, byteOffset + byteLength));
    const { byteOffset: from, byteLength: length, count, byteStride, mode } = meshopt;
    return meshoptBytes(bin.subarray(from, from + length), count, byteStride, mode);
  };
  const surfaces = SIDES.map((side): [Side, Surface] => {
    const { attributes, indices } = meshes.find(({ extras }) => extras.hemisphere === side)!
      .primitives[0];
    const index = new Uint32Array(decoded(indices));
    const position = new Float32Array(decoded(attributes['POSITION']!));
    const values = Object.entries(attributes).map(([name, accessor]): [string, Values] => {
      if (name === 'POSITION') return [name, position];
      const { componentType, bufferView } = accessors[accessor]!;
      const corrections = bufferViews[bufferView]!.extensions?.[MESH_NORMALS];
      if (!corrections) return [name, new ARRAYS[componentType]!(decoded(accessor)) as Values];
      const { byteOffset, byteLength } = corrections;
      const bytes = copied(bin.subarray(byteOffset, byteOffset + byteLength));
      return [name, normalsFrom(new Int16Array(bytes), position, index)];
    });
    return [side, { index, attributes: Object.fromEntries(values) }];
  });
  return Object.fromEntries(surfaces) as Record<Side, Surface>;
}

function meshoptBytes(source: Uint8Array, count: number, stride: number, mode: string) {
  const target = new Uint8Array(count * stride);
  MeshoptDecoder.decodeGltfBuffer(target, count, stride, source, mode);
  return target.buffer;
}

/** The entries of each of `count` owners, in order: `order.subarray(start[o], start[o + 1])`. */
function grouped(
  owners: Labels | Uint32Array,
  count: number,
): { start: Uint32Array; order: Uint32Array } {
  const start = new Uint32Array(count + 1);
  for (let at = 0; at < owners.length; at++) start[owners[at]! + 1]!++;
  for (let owner = 0; owner < count; owner++) start[owner + 1]! += start[owner]!;
  const next = start.slice();
  const order = new Uint32Array(owners.length);
  for (let at = 0; at < owners.length; at++) order[next[owners[at]!]!++] = at;
  return { start, order };
}

/** Where a label map cuts a surface. A cut's points are the surface's vertices, then the added ones. */
export interface Cut {
  /** The added points: a midpoint for each two ends of `edges`, then a centre for each three corners of `mixed`. */
  edges: Uint32Array;
  mixed: Uint32Array;
  /** Of each label, its points in order and its triangles among them. */
  parcels: { points: Uint32Array; triangles: Uint32Array }[];
}

/**
 * Each edge of the triangles once, by its lower then its higher end, and for each corner the place of
 * the edge that leaves it.
 */
function uniqueEdges(triangles: Uint32Array, vertices: number) {
  const lower = new Uint32Array(triangles.length);
  const higher = new Uint32Array(triangles.length);
  for (let at = 0; at < triangles.length; at++) {
    const a = triangles[at]!;
    const b = triangles[at % 3 === 2 ? at - 2 : at + 1]!;
    lower[at] = a < b ? a : b;
    higher[at] = a < b ? b : a;
  }
  const { start, order } = grouped(lower, vertices);
  const edges = new Uint32Array(2 * triangles.length);
  const leaving = new Uint32Array(triangles.length);
  let count = 0;
  for (let vertex = 0; vertex < vertices; vertex++) {
    const from = start[vertex]!;
    const to = start[vertex + 1]!;
    // The few edges of a vertex, sorted by their higher end.
    for (let at = from + 1; at < to; at++) {
      const corner = order[at]!;
      let place = at;
      for (; place > from && higher[order[place - 1]!]! > higher[corner]!; place--)
        order[place] = order[place - 1]!;
      order[place] = corner;
    }
    for (let at = from; at < to; at++) {
      const end = higher[order[at]!]!;
      if (at === from || end !== edges[2 * count - 1]) {
        edges[2 * count] = vertex;
        edges[2 * count + 1] = end;
        count++;
      }
      leaving[order[at]!] = count - 1;
    }
  }
  return { edges: edges.slice(0, 2 * count), leaving };
}

/**
 * brain_model's `partition_surface`, in its order: a triangle between labels is cut from the middle of
 * its edges to its centre, two pieces a corner.
 */
export function cutSurface(index: Uint32Array, labels: Labels, count: number): Cut {
  const Owners = labelsType(count);
  const vertices = labels.length;
  const between = (at: number) => {
    const label = labels[index[at]!];
    return labels[index[at + 1]!] !== label || labels[index[at + 2]!] !== label;
  };
  let cuts = 0;
  for (let at = 0; at < index.length; at += 3) if (between(at)) cuts++;
  const whole = index.length / 3 - cuts;
  const mixed = new Uint32Array(3 * cuts);
  const corners = new Uint32Array(3 * (whole + 6 * cuts));
  const owners = new Owners(whole + 6 * cuts);
  const write = (triangle: number, a: number, b: number, c: number) => {
    owners[triangle] = labels[a]!;
    corners[3 * triangle] = a;
    corners[3 * triangle + 1] = b;
    corners[3 * triangle + 2] = c;
  };
  for (let at = 0, kept = 0, cut = 0; at < index.length; at += 3) {
    if (between(at)) for (let corner = 0; corner < 3; corner++) mixed[cut++] = index[at + corner]!;
    else write(kept++, index[at]!, index[at + 1]!, index[at + 2]!);
  }
  const { edges, leaving } = uniqueEdges(mixed, vertices);
  const centres = vertices + edges.length / 2;
  for (let corner = 0; corner < 3; corner++) {
    for (let at = 0; at < cuts; at++) {
      const vertex = mixed[3 * at + corner]!;
      const triangle = whole + 2 * corner * cuts + at;
      write(triangle, vertex, vertices + leaving[3 * at + corner]!, centres + at);
      write(
        triangle + cuts,
        vertex,
        centres + at,
        vertices + leaving[3 * at + ((corner + 2) % 3)]!,
      );
    }
  }
  // Every point, once for each label it is on.
  const points = new Uint32Array(vertices + edges.length + mixed.length);
  const holders = new Owners(points.length);
  let held = 0;
  const hold = (point: number, label: number) => {
    points[held] = point;
    holders[held++] = label;
  };
  for (let vertex = 0; vertex < vertices; vertex++) hold(vertex, labels[vertex]!);
  for (let at = 0; at < edges.length; at += 2) {
    const a = labels[edges[at]!]!;
    const b = labels[edges[at + 1]!]!;
    hold(vertices + at / 2, a);
    if (b !== a) hold(vertices + at / 2, b);
  }
  for (let at = 0; at < cuts; at++) {
    const a = labels[mixed[3 * at]!]!;
    const b = labels[mixed[3 * at + 1]!]!;
    const c = labels[mixed[3 * at + 2]!]!;
    hold(centres + at, a);
    if (b !== a) hold(centres + at, b);
    if (c !== a && c !== b) hold(centres + at, c);
  }
  const byLabel = grouped(holders.subarray(0, held), count);
  const owned = grouped(owners, count);
  const local = new Uint32Array(centres + cuts);
  const parcels = Array.from({ length: count }, (_, label) => {
    const own = byLabel.order.slice(byLabel.start[label], byLabel.start[label + 1]);
    for (let at = 0; at < own.length; at++) {
      own[at] = points[own[at]!]!;
      local[own[at]!] = at;
    }
    const pieces = owned.order.subarray(owned.start[label], owned.start[label + 1]);
    const triangles = new Uint32Array(3 * pieces.length);
    for (let at = 0, to = 0; at < pieces.length; at++) {
      const from = 3 * pieces[at]!;
      triangles[to++] = local[corners[from]!]!;
      triangles[to++] = local[corners[from + 1]!]!;
      triangles[to++] = local[corners[from + 2]!]!;
    }
    return { points: own, triangles };
  });
  return { edges, mixed, parcels };
}

/** The most frequent of three codes, or the lowest where they all differ. */
const majority = (a: number, b: number, c: number): number =>
  a === b || a === c ? a : b === c ? b : Math.min(a, b, c);

/**
 * What each added point should hold, from its corners: the most frequent code, or the mean, taken in
 * millimetres for a position and at unit length for a normal. One loop per kind of value, so that
 * each runs on one kind of array.
 */
export function predicted(values: Values, cut: Cut): Values {
  if (values instanceof Uint8Array) return predictedCodes(values, cut);
  if (values instanceof Uint16Array) return predictedFields(values, cut);
  if (values instanceof Int16Array) return predictedNormals(values, cut);
  return predictedPositions(values, cut);
}

function predictedCodes(values: Uint8Array, { edges, mixed }: Cut): Uint8Array {
  const midpoints = edges.length / 2;
  const guess = new Uint8Array(midpoints + mixed.length / 3);
  for (let at = 0; at < midpoints; at++)
    guess[at] = Math.min(values[edges[2 * at]!]!, values[edges[2 * at + 1]!]!);
  for (let at = 0; at < mixed.length; at += 3)
    guess[midpoints + at / 3] = majority(
      values[mixed[at]!]!,
      values[mixed[at + 1]!]!,
      values[mixed[at + 2]!]!,
    );
  return guess;
}

function predictedFields(values: Uint16Array, { edges, mixed }: Cut): Uint16Array {
  const midpoints = edges.length / 2;
  const guess = new Uint16Array(midpoints + mixed.length / 3);
  for (let at = 0; at < midpoints; at++)
    guess[at] = Math.round((values[edges[2 * at]!]! + values[edges[2 * at + 1]!]!) / 2);
  for (let at = 0; at < mixed.length; at += 3)
    guess[midpoints + at / 3] = Math.round(
      (values[mixed[at]!]! + values[mixed[at + 1]!]! + values[mixed[at + 2]!]!) / 3,
    );
  return guess;
}

function predictedNormals(values: Int16Array, { edges, mixed }: Cut): Int16Array {
  const guess = new Int16Array(3 * (edges.length / 2 + mixed.length / 3));
  let to = 0;
  const write = (x: number, y: number, z: number) => {
    const length = Math.sqrt(x * x + y * y + z * z);
    guess[to++] = Math.round((x / length) * 32767);
    guess[to++] = Math.round((y / length) * 32767);
    guess[to++] = Math.round((z / length) * 32767);
  };
  for (let at = 0; at < edges.length; at += 2) {
    const a = 3 * edges[at]!;
    const b = 3 * edges[at + 1]!;
    write(
      values[a]! + values[b]!,
      values[a + 1]! + values[b + 1]!,
      values[a + 2]! + values[b + 2]!,
    );
  }
  for (let at = 0; at < mixed.length; at += 3) {
    const a = 3 * mixed[at]!;
    const b = 3 * mixed[at + 1]!;
    const c = 3 * mixed[at + 2]!;
    write(
      values[a]! + values[b]! + values[c]!,
      values[a + 1]! + values[b + 1]! + values[c + 1]!,
      values[a + 2]! + values[b + 2]! + values[c + 2]!,
    );
  }
  return guess;
}

function predictedPositions(metres: Float32Array, { edges, mixed }: Cut): Float32Array {
  const guess = new Float32Array(3 * (edges.length / 2 + mixed.length / 3));
  // The surface is in millimetres before it is written in metres.
  const values = metres.map((value) => value * 1000);
  let to = 0;
  for (let at = 0; at < edges.length; at += 2) {
    const a = 3 * edges[at]!;
    const b = 3 * edges[at + 1]!;
    for (let axis = 0; axis < 3; axis++)
      guess[to++] = ((values[a + axis]! + values[b + axis]!) / 2) * 0.001;
  }
  for (let at = 0; at < mixed.length; at += 3) {
    const a = 3 * mixed[at]!;
    const b = 3 * mixed[at + 1]!;
    const c = 3 * mixed[at + 2]!;
    for (let axis = 0; axis < 3; axis++)
      guess[to++] = ((values[a + axis]! + values[b + axis]! + values[c + axis]!) / 3) * 0.001;
  }
  return guess;
}

/** The array's elements as whole numbers of their own width, over the same memory. */
export function wholeNumbers({ buffer, byteOffset, length, BYTES_PER_ELEMENT }: Values) {
  if (BYTES_PER_ELEMENT === 4) return new Int32Array(buffer, byteOffset, length);
  if (BYTES_PER_ELEMENT === 2) return new Int16Array(buffer, byteOffset, length);
  return new Uint8Array(buffer, byteOffset, length);
}

/** Adds the stored differences, modulo the element's width. */
function correct(values: Values, differences: ArrayBuffer): Values {
  const target = wholeNumbers(values);
  const stored = new (target.constructor as new (buffer: ArrayBuffer) => typeof target)(
    differences,
  );
  for (let at = 0; at < target.length; at++) target[at]! += stored[at]!;
  return values;
}

/** The surface's values, then the added points'. */
function withAdded(values: Values, added: Values): Values {
  const all = new (values.constructor as ValuesType)(values.length + added.length);
  all.set(values);
  all.set(added, values.length);
  return all;
}

/** Writes what these points hold, one value each. */
function takeOne(own: Uint8Array | Uint16Array, all: Values, points: Uint32Array): void {
  for (let at = 0; at < points.length; at++) own[at] = all[points[at]!]!;
}

/** Writes what these points hold, three values each. */
function takeThree(own: Float32Array | Int16Array, all: Values, points: Uint32Array): void {
  for (let at = 0, to = 0; at < points.length; at++) {
    const from = 3 * points[at]!;
    own[to++] = all[from]!;
    own[to++] = all[from + 1]!;
    own[to++] = all[from + 2]!;
  }
}

/** One hemisphere's envelopes: the shared pial surface, and the white one on the same triangles. */
function envelopes(
  pial: Surface,
  { white }: EnvelopeParts,
  stored: (view: number) => Uint8Array,
): Record<'pial' | 'white', Surface['attributes']> {
  const { index } = pial;
  const count = pial.attributes['POSITION']!.length / 3;
  const position = new Float32Array(meshoptBytes(stored(white.POSITION), count, 12, 'ATTRIBUTES'));
  const normal = normalsFrom(new Int16Array(copied(stored(white.NORMAL))), position, index);
  return { pial: pial.attributes, white: { POSITION: position, NORMAL: normal } };
}

/** The published GLB, byte for byte, from what the site serves of it and the surface it shares. */
export async function restoreGlb(
  part: Uint8Array,
  surfaces: Record<Side, Surface>,
): Promise<Uint8Array<ArrayBuffer>> {
  await MeshoptDecoder.ready;
  const { json, bin } = glbChunks(part);
  const { bufferViews, extensions } = parseJson<SharedSurfaceGltf>(json);
  const stored = (view: number) => {
    const { byteOffset, byteLength } = bufferViews[view]!;
    return bin.subarray(byteOffset, byteOffset + byteLength);
  };
  const shared = extensions[SHARED_SURFACE];
  const text = stored(shared.json);
  const published = parseJson<LayerGltf>(text);
  const { glb, bin: body } = emptyGlb(text, published.buffers[0]!.byteLength);
  /** The accessor's place in the GLB being written. */
  const placeOf = (accessor: number) => {
    const { bufferView, componentType } = published.accessors[accessor]!;
    const { byteOffset, byteLength } = published.bufferViews[bufferView]!;
    const Type = ARRAYS[componentType]!;
    const start = body.byteOffset + byteOffset;
    return new Type(glb.buffer, start, byteLength / Type.BYTES_PER_ELEMENT);
  };
  for (const side of SIDES) {
    const parts = shared.hemispheres[side];
    const surface = surfaces[side];
    const meshes = published.meshes.filter((mesh) => sideOf(mesh) === side);
    if ('white' in parts) {
      const drawn = envelopes(surface, parts, stored);
      for (const { extras, primitives } of meshes) {
        const { attributes, indices } = primitives[0];
        placeOf(indices).set(surface.index);
        for (const [name, accessor] of Object.entries(attributes))
          placeOf(accessor).set(drawn[extras.boundary!][name]!);
      }
      continue;
    }
    const labels = new (labelsType(meshes.length))(copied(stored(parts.labels)));
    const cut = cutSurface(surface.index, labels, meshes.length);
    cut.parcels.forEach(({ triangles }, label) =>
      placeOf(meshes[label]!.primitives[0].indices).set(triangles),
    );
    for (const [name, differences] of Object.entries(parts.added)) {
      const values = surface.attributes[name]!;
      const added = correct(predicted(values, cut), copied(stored(differences)));
      const all = withAdded(values, added);
      cut.parcels.forEach(({ points }, label) => {
        const own = placeOf(meshes[label]!.primitives[0].attributes[name]!);
        if (own.length === points.length) takeOne(own as Uint8Array, all, points);
        else takeThree(own as Float32Array, all, points);
      });
    }
  }
  return glb;
}
