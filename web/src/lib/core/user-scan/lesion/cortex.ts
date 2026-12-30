// The cortex a lesion takes: the surface vertices that belong to no region, and those too near the
// lesion to be measured. Both follow from the lesion's voxels, so an archive gives them again.
import type { Region } from '../../../types/index.ts';
import type { Dims } from '../mesh.ts';
import { isLesion } from '../mindsnap.ts';
import { distanceTo } from '../tracts/edt.ts';
import { eachPiece } from './pieces.ts';

type HindbrainSystem = NonNullable<Region['system']>;

/**
 * An atlas label at a surface vertex the lesion takes; no region has it. The medial wall's is -1.
 */
export const IN_LESION = -2;

/**
 * The cortex's thickness and contrast are not given within this distance of the lesion, mm: beside
 * the lesion the surfaces are an estimate (docs/features/lesions-in-a-scan.md › Surfaces).
 */
export const UNMEASURED_MM = 10;

/**
 * A piece of cortex the lesion cuts off belongs to the lesion too when it holds less than this share
 * of its hemisphere's vertices. The largest on the 12 test strokes held 0.25%.
 */
const CUT_OFF_SHARE = 0.01;

/** Each voxel's distance from the lesion, mm, up to UNMEASURED_MM; null where the labels hold none. */
export function lesionDistance(codes: Uint16Array, dims: Dims): Float32Array | null {
  const mask = new Uint8Array(codes.length);
  let found = false;
  for (let v = 0; v < codes.length; v++)
    if (isLesion(codes[v]!)) {
      mask[v] = 1;
      found = true;
    }
  return found ? distanceTo(mask, dims, UNMEASURED_MM) : null;
}

/** The hindbrain structures, which no cortical surface encloses, by their labels' codes. */
const HINDBRAIN = new Map<number, HindbrainSystem>([
  [7, 'Cerebellum'],
  [8, 'Cerebellum'],
  [16, 'Brainstem'],
  [46, 'Cerebellum'],
  [47, 'Cerebellum'],
]);
/** The fourth ventricle and the CSF, which lie beside either. */
const BESIDE_EITHER = new Set([15, 24]);

/**
 * Each piece of the lesion, with the hindbrain structure it lies in: null where it touches no more of
 * their voxels than of the cerebrum's.
 */
function eachPlacedPiece(
  codes: Uint16Array,
  mask: Uint8Array,
  dims: Dims,
  visit: (piece: Int32Array, system: HindbrainSystem | null) => void,
): void {
  const [nx, ny] = dims;
  eachPiece(mask, dims, (piece) => {
    const beside = { Brainstem: 0, Cerebellum: 0 };
    let cerebrum = 0;
    for (const v of piece)
      for (const step of [1, nx, nx * ny])
        for (const code of [codes[v - step], codes[v + step]]) {
          if (!code || isLesion(code) || BESIDE_EITHER.has(code)) continue;
          const system = HINDBRAIN.get(code);
          if (system) beside[system]++;
          else cerebrum++;
        }
    if (beside.Brainstem + beside.Cerebellum <= cerebrum) visit(piece, null);
    else visit(piece, beside.Brainstem > beside.Cerebellum ? 'Brainstem' : 'Cerebellum');
  });
}

/** The hindbrain structure that holds most of a side's lesion, by the lesion's code. */
export function lesionSystems(codes: Uint16Array, dims: Dims): Map<number, HindbrainSystem> {
  const mask = Uint8Array.from(codes, (code) => +isLesion(code));
  const held = new Map<number, Map<HindbrainSystem | null, number>>();
  if (mask.includes(1))
    eachPlacedPiece(codes, mask, dims, (piece, system) => {
      for (const v of piece) {
        const side = held.get(codes[v]!) ?? new Map<HindbrainSystem | null, number>();
        side.set(system, (side.get(system) ?? 0) + 1);
        held.set(codes[v]!, side);
      }
    });
  const systems = new Map<number, HindbrainSystem>();
  for (const [code, side] of held) {
    const [system] = [...side].reduce((most, next) => (next[1] > most[1] ? next : most));
    if (system) systems.set(code, system);
  }
  return systems;
}

/**
 * `codes` without the lesion's pieces in the brainstem or cerebellum: a cortex meshed from the labels
 * encloses the others.
 */
export function withoutHindbrainLesion(codes: Uint16Array, dims: Dims): Uint16Array {
  const mask = Uint8Array.from(codes, (code) => +isLesion(code));
  if (!mask.includes(1)) return codes;
  const out = codes.slice();
  eachPlacedPiece(codes, mask, dims, (piece, system) => {
    if (system) for (const v of piece) out[v] = 0;
  });
  return out;
}

/** The labels sharing a triangle with a vertex the lesion takes. */
export function labelsTouching(faces: Uint32Array, labels: ArrayLike<number>): Set<number> {
  const touching = new Set<number>();
  for (let f = 0; f < faces.length; f += 3) {
    const corners = [labels[faces[f]!]!, labels[faces[f + 1]!]!, labels[faces[f + 2]!]!];
    if (corners.includes(IN_LESION)) for (const label of corners) touching.add(label);
  }
  touching.delete(IN_LESION);
  return touching;
}

/** The values of `labels` at the voxels outside the lesion that share a face with one of its own. */
export function voxelsTouching(
  codes: Uint16Array,
  labels: Uint16Array,
  [nx, ny, nz]: Dims,
): Set<number> {
  const touching = new Set<number>();
  for (let v = 0; v < codes.length; v++) {
    if (!isLesion(codes[v]!)) continue;
    const [x, y, z] = [v % nx, Math.floor(v / nx) % ny, Math.floor(v / (nx * ny))];
    const beside = [
      x > 0 && v - 1,
      x < nx - 1 && v + 1,
      y > 0 && v - nx,
      y < ny - 1 && v + nx,
      z > 0 && v - nx * ny,
      z < nz - 1 && v + nx * ny,
    ];
    for (const at of beside) if (at !== false && !isLesion(codes[at]!)) touching.add(labels[at]!);
  }
  return touching;
}

/** Adds to `inLesion` each small piece of the cortex it cuts off. */
export function takeCutOff(faces: Uint32Array, inLesion: Uint8Array): void {
  const parent = Int32Array.from(inLesion.keys());
  const root = (v: number) => {
    while (parent[v] !== v) v = parent[v] = parent[parent[v]!]!;
    return v;
  };
  for (let f = 0; f < faces.length; f += 3)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [faces[f + k]!, faces[f + ((k + 1) % 3)]!];
      if (!inLesion[a] && !inLesion[b]) parent[root(a)] = root(b);
    }
  const sizes = new Uint32Array(inLesion.length);
  for (let v = 0; v < parent.length; v++) if (!inLesion[v]) sizes[root(v)]!++;
  const roots = Int32Array.from(parent, (_, v) => root(v));
  for (let v = 0; v < roots.length; v++)
    if (!inLesion[v] && sizes[roots[v]!]! < CUT_OFF_SHARE * roots.length) inLesion[v] = 1;
}
