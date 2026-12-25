import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { glbChunks, parseJson } from '../src/lib/core/assets/glb.ts';
import { MESH_NORMALS } from '../src/lib/core/assets/mesh-normals.ts';
import { STRUCTURES_FILE } from '../src/lib/core/assets/published-assets.ts';
import { spliced } from '../src/lib/core/assets/spliced.ts';

/** A detail level's published path, and that of the file it shares bytes in, for each anatomy. */
export interface SharingLevels {
  shared: string;
  levels: string[];
}

/** The levels that draw some of the same meshes: the teaching set, and NextBrain, which borrows from it. */
const LEVELS = ['learning', 'nextbrain'];

export function sharingLevels(publicDirectory: string): SharingLevels[] {
  const read = <T>(path: string) =>
    JSON.parse(readFileSync(resolve(publicDirectory, path), 'utf8')) as T;
  return read<{ anatomies: { id: string }[] }>('models/anatomies.json').anatomies.map(({ id }) => {
    const { detail_levels } = read<{ detail_levels: { id: string; file: string }[] }>(
      `models/${id}/manifest.json`,
    );
    return {
      shared: `models/${id}/${STRUCTURES_FILE}`,
      levels: LEVELS.map(
        (level) => `models/${id}/${detail_levels.find((entry) => entry.id === level)!.file}`,
      ),
    };
  });
}

interface Piece {
  at: number;
  length: number;
  bytes: string;
}

/** Each buffer view's stored bytes in a compressed GLB (meshopt-glb.ts), in the file's order. */
function piecesOf(glb: Uint8Array): Piece[] {
  const { json, bin } = glbChunks(glb);
  const start = bin.byteOffset - glb.byteOffset;
  type Stored = { byteOffset: number; byteLength: number };
  const { bufferViews } = parseJson<{
    bufferViews: (Stored & { extensions?: Record<string, Stored> })[];
  }>(json);
  return bufferViews
    .map((view) => {
      const { extensions = {} } = view;
      const { byteOffset, byteLength } =
        extensions['EXT_meshopt_compression'] ?? extensions[MESH_NORMALS] ?? view;
      const at = start + byteOffset;
      const bytes = Buffer.from(glb.subarray(at, at + byteLength)).toString('latin1');
      return { at, length: byteLength, bytes };
    })
    .sort((a, b) => a.at - b.at);
}

/** The table and own bytes `spliced` reads. */
function without(glb: Uint8Array, pieces: Piece[], places: Map<string, number>): Uint8Array {
  const table = Uint32Array.from([
    pieces.length,
    glb.length,
    ...pieces.flatMap(({ at, length, bytes }) => [at, places.get(bytes)!, length]),
  ]);
  const own: Uint8Array[] = [new Uint8Array(table.buffer)];
  let from = 0;
  for (const { at, length } of pieces) {
    own.push(glb.subarray(from, at));
    from = at + length;
  }
  return new Uint8Array(Buffer.concat([...own, glb.subarray(from)]));
}

/**
 * Two served layers as the bytes both hold, once, and each without them. A layer that does not come
 * back byte for byte stops the build.
 */
export function splitLevels(layers: Uint8Array[]): {
  shared: Uint8Array;
  parts: Uint8Array[];
} {
  const pieces = layers.map(piecesOf);
  const first = new Set(pieces[0]!.map(({ bytes }) => bytes));
  const places = new Map<string, number>();
  const held: Buffer[] = [];
  let length = 0;
  for (const { bytes } of pieces[1]!) {
    // A piece shorter than its row of the table is cheaper repeated.
    if (bytes.length <= 12 || !first.has(bytes) || places.has(bytes)) continue;
    places.set(bytes, length);
    held.push(Buffer.from(bytes, 'latin1'));
    length += bytes.length;
  }
  const shared = new Uint8Array(Buffer.concat(held));
  const parts = layers.map((glb, index) => {
    const part = without(
      glb,
      pieces[index]!.filter(({ bytes }) => places.has(bytes)),
      places,
    );
    if (!Buffer.from(spliced(part, shared)).equals(glb)) {
      throw new Error('A detail level does not come back from the bytes it shares.');
    }
    return part;
  });
  return { shared, parts };
}
