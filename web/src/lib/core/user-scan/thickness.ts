// Cortical thickness between TopoFit's white and pial surfaces, in the published anatomies' encoding.
import type { CorticalThickness } from '../../types/index.ts';
import { nearestPoints } from './fsaverage/read.ts';
import { freesurferNormals } from './quality.ts';

/** A byte per vertex, as brain_model publishes FreeSurfer's thickness. */
export const THICKNESS_ENCODING: CorticalThickness['encoding'] = {
  maximum_mm: 5,
  levels: 255,
  unmeasured: 0,
};

const SEARCH_CELL_MM = 2;

/**
 * FreeSurfer's thickness at each vertex, mm (utils/mrisurf_metricProperties.cpp
 * MRISmeasureCorticalThickness, as recon-all runs it: mris_place_surface --thickness white pial 20 5).
 * It is the mean of two distances, each at most 5 mm: from the vertex's white position to the nearest
 * pial vertex, and from its pial position to the nearest white vertex. Each starts at the distance
 * between the vertex's own white and pial positions. Another vertex counts only where the pial
 * normal there agrees with this vertex's (a non-negative dot product), and where its pial position
 * lies outward of the white position along this vertex's pial normal. FreeSurfer searches the
 * vertices within 20 edges; this searches all of them.
 */
export function vertexThickness(
  white: Float32Array,
  pial: Float32Array,
  faces: Uint32Array,
): Float32Array {
  if (white.length !== pial.length) throw new Error('The white and pial surfaces differ in size');
  const normals = freesurferNormals(pial, faces);
  const agrees = (v: number, t: number) =>
    normals[v * 3]! * normals[t * 3]! +
      normals[v * 3 + 1]! * normals[t * 3 + 1]! +
      normals[v * 3 + 2]! * normals[t * 3 + 2]! >=
    0;
  // Whether vertex `outer`'s pial position lies outward of vertex `inner`'s white one along v's normal.
  const outward = (v: number, inner: number, outer: number) =>
    (pial[outer * 3]! - white[inner * 3]!) * normals[v * 3]! +
      (pial[outer * 3 + 1]! - white[inner * 3 + 1]!) * normals[v * 3 + 1]! +
      (pial[outer * 3 + 2]! - white[inner * 3 + 2]!) * normals[v * 3 + 2]! >=
    0;
  const distance = (inner: number, outer: number) =>
    Math.min(
      THICKNESS_ENCODING.maximum_mm,
      Math.hypot(
        pial[outer * 3]! - white[inner * 3]!,
        pial[outer * 3 + 1]! - white[inner * 3 + 1]!,
        pial[outer * 3 + 2]! - white[inner * 3 + 2]!,
      ),
    );
  // The vertex's own other position always counts: FreeSurfer's search starts from it.
  const toPial = nearestPoints(
    white,
    pial,
    SEARCH_CELL_MM,
    (v, t) => t === v || (agrees(v, t) && outward(v, v, t)),
  );
  const toWhite = nearestPoints(
    pial,
    white,
    SEARCH_CELL_MM,
    (v, t) => t === v || (agrees(v, t) && outward(v, t, v)),
  );
  return Float32Array.from(
    toPial,
    (target, v) => (distance(v, target) + distance(toWhite[v]!, v)) / 2,
  );
}

/** The share of a region's vertices that must be measured for its mean to be given. Not derived. */
export const MEASURED_SHARE = 0.5;

/**
 * The mean and standard deviation of the measured vertices among `vertices`, mm; null where none is.
 * With `zeros`, every vertex counts, 0 included, as mris_anatomical_stats counts a region's ThickAvg
 * and ThickStd. The SD divides by the count, as FreeSurfer's does.
 */
export function meanThickness(
  thickness: Float32Array,
  vertices: Iterable<number>,
  zeros = false,
): [mean: number, sd: number] | null {
  let count = 0;
  let sum = 0;
  let squares = 0;
  for (const vertex of vertices) {
    const value = thickness[vertex]!;
    if (!value && !zeros) continue;
    count++;
    sum += value;
    squares += value * value;
  }
  if (!count) return null;
  const mean = sum / count;
  return [mean, Math.sqrt(Math.max(0, squares / count - mean * mean))];
}

/**
 * A region's mean and standard deviation, mm; null where fewer than `MEASURED_SHARE` of its vertices
 * are measured, as in an atlas's region over the hippocampus, which the segmentation does not label
 * as cortex, or over a subject's medial wall. With `zeros`, for a region of a subject folder's own
 * annotation, every vertex counts as in aparc.stats; otherwise the measured vertices alone.
 */
export function regionThickness(
  thickness: Float32Array,
  vertices: readonly number[],
  zeros: boolean,
): [mean: number, sd: number] | null {
  let measured = 0;
  for (const vertex of vertices) if (thickness[vertex]) measured++;
  return measured < vertices.length * MEASURED_SHARE
    ? null
    : meanThickness(thickness, vertices, zeros);
}

/** A thickness as its published byte: 1 to `levels` over 0 to `maximum_mm`, 0 for the unmeasured. */
export function thicknessByte(mm: number): number {
  const { maximum_mm, levels, unmeasured } = THICKNESS_ENCODING;
  return mm ? Math.min(levels, Math.max(1, Math.round((mm / maximum_mm) * levels))) : unmeasured;
}

/** The key's ends: the measured vertices' 1st and 99th percentiles, out to the half millimetre. */
export function displayRange(fields: readonly Float32Array[]): [number, number] {
  const kept = fields.map((field) => field.filter(Boolean));
  const measured = new Float32Array(kept.reduce((sum, { length }) => sum + length, 0));
  if (!measured.length) throw new Error('No vertex has a thickness');
  let filled = 0;
  for (const field of kept) {
    measured.set(field, filled);
    filled += field.length;
  }
  measured.sort();
  const at = (share: number) => measured[Math.round(share * (measured.length - 1))]!;
  return [Math.floor(at(0.01) * 2) / 2, Math.ceil(at(0.99) * 2) / 2];
}
