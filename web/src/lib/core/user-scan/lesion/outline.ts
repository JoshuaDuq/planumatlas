// SynthStroke's input from a conformed T1, and the outline its answer suggests: what the toolbox and
// scripts/prepare_scan_synthstroke.py do in RAS order, on FreeSurfer's conformed LIA grid.
import { distanceTo } from '../tracts/edt.ts';
import { boxOf, crop, labelBoxes, type Box, type Dims } from '../mesh.ts';
import { GRID } from '../anatomy.ts';
import { eachPiece } from './pieces.ts';

const [N] = GRID;
/** The network's box, voxels a side. */
export const SIDE = 192;
/** A voxel over this probability is lesion, as in the SPM toolbox. */
export const THRESHOLD = 0.167;
/** An outline under this volume in all is not suggested: none of 21 healthy scans' reached it. */
export const MINIMUM_VOXELS = 500;
/** How far the labels are closed over a lesion MindSnap left out, mm. */
const CLOSING = 6;
/** MATLAB's histeq, as the toolbox calls it. */
const LEVELS = 64;
const BINS = 256;

const voxelOf = (x: number, y: number, z: number) => x + N * (y + N * z);

/** A crop's box grown by `margin` voxels on every side, beyond the grid if it must. */
const padded = ({ lower, upper }: Box, margin: number): Box => ({
  lower: lower.map((low) => low - margin) as Box['lower'],
  upper: upper.map((high) => high + margin) as Box['upper'],
});

/**
 * The labelled brain closed by a ball of 6 mm, its holes filled: MindSnap leaves part of an old
 * lesion unlabelled, and the skull and scalp stay out.
 */
export function closedBrain(codes: Uint16Array): Uint8Array {
  const box = boxOf(labelBoxes(codes, GRID).values());
  if (!box) throw new Error('The segmentation labels no brain');
  const { mask, origin, size } = crop(codes, GRID, Boolean, padded(box, CLOSING));
  const grown = distanceTo(mask, size, CLOSING + 1).map((d) => +(d > CLOSING));
  // Outside the closed brain: within 6 mm of what the grown brain does not reach.
  const open = Uint8Array.from(
    distanceTo(Uint8Array.from(grown), size, CLOSING + 1),
    (d) => +(d <= CLOSING),
  );
  const outside = new Uint8Array(open.length);
  eachPiece(open, size, (piece) => {
    // The crop's first voxel lies outside: a piece that does not hold it is a hole.
    if (piece[0] === 0) for (const v of piece) outside[v] = 1;
  });
  const closed = new Uint8Array(codes.length);
  let at = 0;
  for (let z = 0; z < size[2]; z++)
    for (let y = 0; y < size[1]; y++)
      for (let x = 0; x < size[0]; x++, at++) {
        if (outside[at]) continue;
        const [i, j, k] = [x + origin[0]!, y + origin[1]!, z + origin[2]!];
        if (Math.min(i, j, k) >= 0 && Math.max(i, j, k) < N) closed[voxelOf(i, j, k)] = 1;
      }
  return closed;
}

/** The RAS corner of the network's box, about the middle of the labelled brain and inside the grid. */
function boxCorner(codes: Uint16Array): Dims {
  const box = boxOf(labelBoxes(codes, GRID).values());
  if (!box) throw new Error('The segmentation labels no brain');
  const { lower, upper } = box;
  const corner = (low: number, high: number) =>
    Math.min(Math.max(Math.floor((low + high + 1) / 2) - SIDE / 2, 0), N - SIDE);
  // Right is N - 1 - i, anterior k and superior N - 1 - j.
  return [
    corner(N - 1 - upper[0], N - 1 - lower[0]),
    corner(lower[2], upper[2]),
    corner(N - 1 - upper[1], N - 1 - lower[1]),
  ];
}

/** The conformed voxel of each place in the network's box, which runs superior first, then anterior. */
function eachInBox([x0, y0, z0]: Dims, visit: (at: number, voxel: number) => void) {
  let at = 0;
  for (let x = 0; x < SIDE; x++)
    for (let y = 0; y < SIDE; y++)
      for (let z = 0; z < SIDE; z++, at++)
        visit(at, voxelOf(N - 1 - x0 - x, N - 1 - z0 - z, y0 + y));
}

/** MATLAB's histeq over the box's own range, then z-scored: the value each byte takes. */
function equalized(bytes: Uint8Array): Float32Array {
  let low = 255;
  let high = 0;
  for (const byte of bytes) {
    if (byte < low) low = byte;
    if (byte > high) high = byte;
  }
  if (low === high) throw new Error('The scan is uniform');
  const binOf = Array.from({ length: 256 }, (_, byte) =>
    Math.floor(Math.fround(Math.fround((byte - low) / (high - low)) * (BINS - 1) + 0.5)),
  );
  const counts = new Float64Array(BINS);
  for (const byte of bytes) counts[binOf[byte]!]!++;
  const total = bytes.length;
  let sum = 0;
  const levelOf = Array.from(counts, (count, bin) => {
    sum += count;
    const slack = Math.min(bin < BINS - 1 ? count : 0, bin ? count : 0) / 2;
    let level = 0;
    let least = Infinity;
    for (let n = 0; n < LEVELS; n++) {
      let error = ((n + 1) * total) / LEVELS - sum + slack;
      if (error < -total * Math.sqrt(Number.EPSILON)) error = total;
      if (error < least) {
        least = error;
        level = n;
      }
    }
    return level / (LEVELS - 1);
  });
  let mean = 0;
  counts.forEach((count, bin) => (mean += (count * levelOf[bin]!) / total));
  let variance = 0;
  counts.forEach((count, bin) => (variance += (count * (levelOf[bin]! - mean) ** 2) / total));
  return Float32Array.from(binOf, (bin) => (levelOf[bin]! - mean) / Math.sqrt(variance));
}

/** What SynthStroke is given: the box, histogram-equalized and z-scored, and where it lies. */
export interface NetworkInput {
  values: Float32Array<ArrayBuffer>;
  corner: Dims;
}

export function networkInput(t1: Uint8Array, codes: Uint16Array): NetworkInput {
  const corner = boxCorner(codes);
  const bytes = new Uint8Array(SIDE ** 3);
  eachInBox(corner, (at, voxel) => (bytes[at] = t1[voxel]!));
  const valueOf = equalized(bytes);
  const values = new Float32Array(bytes.length);
  for (let at = 0; at < bytes.length; at++) values[at] = valueOf[bytes[at]!]!;
  return { values, corner };
}

/**
 * The outline suggested by the network's probabilities, 1 in the lesion: the face-connected pieces
 * that lie at least half in the closed brain, whole. Null where they hold less than MINIMUM_VOXELS.
 */
export function suggestedOutline(
  probability: Float32Array,
  corner: Dims,
  codes: Uint16Array,
): Uint8Array<ArrayBuffer> | null {
  const raw = new Uint8Array(codes.length);
  const threshold = Math.fround(THRESHOLD);
  eachInBox(corner, (at, voxel) => {
    if (probability[at]! > threshold) raw[voxel] = 1;
  });
  const brain = closedBrain(codes);
  const outline = new Uint8Array(codes.length);
  let voxels = 0;
  eachPiece(raw, GRID, (piece) => {
    const inside = piece.reduce((sum, v) => sum + brain[v]!, 0);
    if (2 * inside < piece.length) return;
    for (const v of piece) outline[v] = 1;
    voxels += piece.length;
  });
  return voxels >= MINIMUM_VOXELS ? outline : null;
}
