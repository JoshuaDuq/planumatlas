// The cortex a lesion takes: the surface vertices that belong to no region, and those too near the
// lesion to be measured. Both follow from the lesion's voxels, so an archive gives them again.
import type { Dims } from '../mesh.ts';
import { isLesion } from '../mindsnap.ts';
import { distanceTo } from '../tracts/edt.ts';
import { eachPiece } from './pieces.ts';

/**
 * An atlas label at a surface vertex the lesion takes; no region has it. The medial wall's is -1.
 */
export const IN_LESION = -2;

/**
 * The cortex's thickness and contrast are not given within this distance of the lesion, mm: beside
 * the lesion the surfaces are an estimate (docs/features/your-scan.md › Outline and filling of strokes).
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

/** The brainstem and the cerebellum's white matter and cortex, which no cortical surface encloses. */
const HINDBRAIN = new Set([7, 8, 16, 46, 47]);
/** The fourth ventricle and the CSF, which lie beside either. */
const BESIDE_EITHER = new Set([15, 24]);

/**
 * `codes` without the lesion's pieces in the brainstem or cerebellum, which touch more of their voxels
 * than of the cerebrum's: a cortex meshed from the labels encloses the others.
 */
export function withoutHindbrainLesion(codes: Uint16Array, dims: Dims): Uint16Array {
  const mask = Uint8Array.from(codes, (code) => +isLesion(code));
  if (!mask.includes(1)) return codes;
  const out = codes.slice();
  const [nx, ny] = dims;
  eachPiece(mask, dims, (piece) => {
    let hindbrain = 0;
    let cerebrum = 0;
    for (const v of piece)
      for (const step of [1, nx, nx * ny])
        for (const code of [codes[v - step], codes[v + step]]) {
          if (!code || isLesion(code) || BESIDE_EITHER.has(code)) continue;
          if (HINDBRAIN.has(code)) hindbrain++;
          else cerebrum++;
        }
    if (hindbrain > cerebrum) for (const v of piece) out[v] = 0;
  });
  return out;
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
