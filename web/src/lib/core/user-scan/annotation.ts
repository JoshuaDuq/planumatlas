// FreeSurfer's per-vertex files of a cortex: an atlas as an annotation, with fsaverage's own colour
// table, a value per vertex as a curvature file, and a set of vertices as a label file. Written for
// a scan's export, read from a subject's folder or an archive.
import type { AtlasId } from './fsaverage/read.ts';
import source from './fsaverage/colortables.json';
import type { Hemisphere } from './topofit/preprocess.ts';

const tables: Record<AtlasId, { annotation: string } & Record<Hemisphere, string[]>> = source;

/**
 * The atlases recon-all labels each subject with, by the annotation it writes: a subject's folder
 * holds these, and the others are read from fsaverage.
 */
export const OWN_ANNOTATIONS = { desikan: 'aparc', destrieux: 'aparc.a2009s' } as const;

export interface ColourEntry {
  name: string;
  /** Red, green, blue and the flag, as the annotation holds them. */
  rgbt: readonly [number, number, number, number];
}

/** The file name FreeSurfer gives an atlas's annotation, without hemisphere or extension. */
export const annotationName = (atlas: AtlasId): string => tables[atlas].annotation;

/** fsaverage's colour table of an atlas on one hemisphere; an entry's index is its label. */
export function colourTable(atlas: AtlasId, hemi: Hemisphere): ColourEntry[] {
  return tables[atlas][hemi].map((entry) => {
    const fields = entry.split(' ');
    return {
      name: fields.slice(0, -4).join(' '),
      rgbt: fields.slice(-4).map(Number) as unknown as ColourEntry['rgbt'],
    };
  });
}

/**
 * A FreeSurfer annotation: each vertex's number and value, then the colour table (version 2).
 * `labels` holds each vertex's entry of `table`, or -1 for none; a vertex's value is its entry's
 * colour, red in the low byte, and 0 without an entry.
 */
export function writeAnnotation(labels: Int16Array, table: readonly ColourEntry[]): Uint8Array {
  const text = new TextEncoder();
  const names = table.map(({ name }) => text.encode(`${name}\0`));
  const origin = text.encode('fsaverage\0');
  const out = new Uint8Array(
    4 +
      8 * labels.length +
      20 +
      origin.length +
      names.reduce((sum, name) => sum + 24 + name.length, 0),
  );
  const view = new DataView(out.buffer);
  let at = 0;
  const int = (value: number) => {
    view.setInt32(at, value);
    at += 4;
  };
  const bytes = (value: Uint8Array) => {
    int(value.length);
    out.set(value, at);
    at += value.length;
  };
  const values = table.map(({ rgbt: [r, g, b] }) => r | (g << 8) | (b << 16));
  int(labels.length);
  labels.forEach((label, vertex) => {
    if (label < -1 || label >= table.length) throw new Error(`No colour table entry ${label}`);
    int(vertex);
    int(label < 0 ? 0 : values[label]!);
  });
  // A colour table follows, in the format that numbers its entries.
  int(1);
  int(-2);
  int(table.length);
  bytes(origin);
  int(table.length);
  table.forEach(({ rgbt }, index) => {
    int(index);
    bytes(names[index]!);
    rgbt.forEach(int);
  });
  return out;
}

/** FreeSurfer's curvature file, as `lh.thickness`: a value per vertex, big-endian float32. */
export function writeVertexValues(values: Float32Array, faces: number): Uint8Array {
  const out = new Uint8Array(15 + 4 * values.length);
  out.set([0xff, 0xff, 0xff]);
  const view = new DataView(out.buffer);
  view.setInt32(3, values.length);
  view.setInt32(7, faces);
  // One value per vertex.
  view.setInt32(11, 1);
  values.forEach((value, vertex) => view.setFloat32(15 + 4 * vertex, value));
  return out;
}

/**
 * A FreeSurfer label file of surface vertices, as recon-all writes `lh.cortex.label`: each vertex's
 * number, its position on `white` (surface RAS mm, to 0.001) and a value of 0.
 */
export function writeLabel(vertices: readonly number[], white: Float32Array): Uint8Array {
  const at = (vertex: number, axis: number) => white[vertex * 3 + axis]!.toFixed(3);
  return new TextEncoder().encode(
    [
      '#!ascii label , from subject vox2ras=TkReg',
      String(vertices.length),
      ...vertices.map(
        (vertex) => `${vertex}  ${at(vertex, 0)}  ${at(vertex, 1)}  ${at(vertex, 2)} 0.0000000000`,
      ),
      '',
    ].join('\n'),
  );
}

/** A FreeSurfer annotation as read: each vertex's value, and the name its colour table gives a value. */
export interface Annotation {
  values: Int32Array;
  names: Map<number, string>;
}

/** An annotation as recon-all writes it: a value for every vertex, then its colour table (version 2). */
export function readAnnotation(bytes: Uint8Array): Annotation {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const int = () => view.getInt32((at += 4) - 4);
  const text = (length: number) => {
    if (length < 0 || length > bytes.length - at) throw new Error(`Invalid name length ${length}`);
    const raw = bytes.subarray(at, (at += length));
    const end = raw.indexOf(0);
    return new TextDecoder().decode(end < 0 ? raw : raw.subarray(0, end));
  };
  try {
    const count = int();
    if (count < 0 || count * 8 > bytes.length - at) throw new Error('Invalid annotation count');
    const values = new Int32Array(count);
    const seen = new Uint8Array(count);
    for (let n = 0; n < count; n++) {
      const vertex = int();
      if (vertex < 0 || vertex >= count) throw new Error(`no vertex ${vertex}`);
      if (seen[vertex]) throw new Error(`Duplicate annotation for vertex ${vertex}`);
      seen[vertex] = 1;
      values[vertex] = int();
    }
    // A colour table follows (1), in the format that numbers its entries (-2).
    if (int() !== 1 || int() !== -2) throw new Error('no version 2 colour table');
    int();
    text(int());
    const names = new Map<number, string>();
    for (let entries = int(); entries > 0; entries--) {
      int();
      const name = text(int());
      const [r, g, b] = [int(), int(), int(), int()];
      names.set(r! | (g! << 8) | (b! << 16), name);
    }
    return { values, names };
  } catch (cause) {
    throw new Error('Not a FreeSurfer annotation with its colour table', { cause });
  }
}

/** A FreeSurfer curvature file's value per vertex, as `lh.thickness`. */
export function readVertexValues(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 15 || [0, 1, 2].some((b) => bytes[b] !== 0xff) || view.getInt32(11) !== 1) {
    throw new Error('Not a FreeSurfer curvature file of one value per vertex');
  }
  const count = view.getInt32(3);
  if (count < 0 || bytes.length < 15 + 4 * count) throw new Error('A truncated curvature file');
  const values = new Float32Array(count);
  for (let v = 0; v < count; v++) {
    values[v] = view.getFloat32(15 + 4 * v);
    if (!Number.isFinite(values[v])) throw new Error(`A non-finite value at vertex ${v}`);
  }
  return values;
}
