// FastSurfer 2.6.0's CerebNet around its three networks, on FreeSurfer's conformed 256³ 1 mm LIA
// grid: CerebNet/inference.py, data_loader/dataset.py SubjectDataset, data_loader/data_utils.py
// slice_lia2ras/slice_ras2lia and FastSurferCNN's get_thick_slices, as they run on a conformed image
// (its reorientation to LIA is then the identity). Volumes on the 256³ grid are x fastest, as NIfTI
// keeps them; the 128³ box is C order, as numpy's.
import { GRID } from '../anatomy.ts';
import { targetToSource, type Grid } from '../conform.ts';
import { DeviceFailure } from '../network.ts';

const N = 256;
/** The box CerebNet labels, voxels per side. */
const P = 128;
const THICK = 3;
/** Slices per network input: the slice and three on each side. */
export const CHANNELS = 2 * THICK + 1;
/** The aseg codes the box is found from: cerebellar white matter and cortex. */
const CEREBELLUM: ReadonlySet<number> = new Set([7, 8, 46, 47]);

export const PLANES = ['axial', 'coronal', 'sagittal'] as const;
export type Plane = (typeof PLANES)[number];

/** Classes of the axial and coronal networks, and of the sagittal one, whose sides are merged. */
const CLASSES = 28;
const SAGITTAL_CLASSES = 17;
/** FastSurfer's view weights (CerebNet/config/defaults.py VIEW_AGGREGATION). */
const AXIAL_WEIGHT = 0.4;
const SAGITTAL_WEIGHT = 0.2;

/** CerebNet's class of each FreeSurfer code (CerebNet/datasets/utils.py, the ids FastSurfer writes). */
export const CEREBNET_CODES = [
  0, 601, 602, 603, 604, 605, 606, 607, 608, 610, 611, 613, 614, 616, 630, 617, 619, 620, 622, 631,
  623, 624, 625, 626, 627, 628, 7, 46,
] as const;

// Each of the 28 classes from the sagittal network's 17 (Mapper.map_probs reverse=True): a left and
// right pair takes half of their shared logit, a midline class all of it.
const SPREAD_SOURCE = [
  0, 1, 1, 2, 2, 3, 4, 3, 5, 5, 6, 6, 7, 7, 8, 9, 9, 10, 10, 11, 12, 13, 12, 14, 15, 14, 16, 16,
];
const SPREAD_FACTOR = Float32Array.from(SPREAD_SOURCE, (source) =>
  SPREAD_SOURCE.filter((other) => other === source).length === 1 ? 1 : 0.5,
);

// Python's round(): halves go to the even neighbour.
function roundHalfEven(x: number): number {
  const floor = Math.floor(x);
  const fraction = x - floor;
  if (fraction !== 0.5) return fraction < 0.5 ? floor : floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

/**
 * The 128³ box's corner on the grid: the largest 26-connected component of the cerebellum's labels
 * (skimage label(connectivity=3), regionprops' largest area), its bounding box centred in the box
 * (CerebNet/datasets/utils.py bounding_volume_offset) and kept inside the grid. Null without one.
 */
export function cerebellumBox(codes: Uint16Array): [number, number, number] | null {
  const seen = new Uint8Array(codes.length);
  const queue = new Int32Array(codes.length);
  let best: { count: number; lo: number[]; hi: number[] } | null = null;
  for (let start = 0; start < codes.length; start++) {
    if (seen[start] || !CEREBELLUM.has(codes[start]!)) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    const lo = [N, N, N];
    const hi = [-1, -1, -1];
    while (head < tail) {
      const v = queue[head++]!;
      const x = v % N;
      const y = Math.floor(v / N) % N;
      const z = Math.floor(v / (N * N));
      lo[0] = Math.min(lo[0]!, x);
      lo[1] = Math.min(lo[1]!, y);
      lo[2] = Math.min(lo[2]!, z);
      hi[0] = Math.max(hi[0]!, x);
      hi[1] = Math.max(hi[1]!, y);
      hi[2] = Math.max(hi[2]!, z);
      for (let dz = -1; dz <= 1; dz++) {
        const zz = z + dz;
        if (zz < 0 || zz >= N) continue;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= N) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= N) continue;
            const u = xx + N * (yy + N * zz);
            if (!seen[u] && CEREBELLUM.has(codes[u]!)) {
              seen[u] = 1;
              queue[tail++] = u;
            }
          }
        }
      }
    }
    if (!best || tail > best.count) best = { count: tail, lo, hi };
  }
  if (!best) return null;
  const { lo, hi } = best;
  const corner = (axis: number) =>
    Math.min(Math.max(0, roundHalfEven((lo[axis]! + hi[axis]! + 1) / 2 - P / 2)), N - P);
  return [corner(0), corner(1), corner(2)];
}

/** The box's voxels of a 256³ volume, as a C-order 128³ box. */
export function cropBox(volume: Uint8Array, [x0, y0, z0]: readonly number[]): Uint8Array {
  const out = new Uint8Array(P ** 3);
  for (let i = 0; i < P; i++)
    for (let j = 0; j < P; j++)
      for (let k = 0; k < P; k++)
        out[(i * P + j) * P + k] = volume[x0! + i + N * (y0! + j + N * (z0! + k))]!;
  return out;
}

const clamp = (n: number) => (n < 0 ? 0 : n > P - 1 ? P - 1 : n);

// Each view's input for stack n, channel c, pixel (h, w): the box voxel (i, j, k) it reads, after
// slice_lia2ras and the network's axis order.
const INPUT: Record<Plane, (n: number, c: number, h: number, w: number) => number> = {
  axial: (n, c, h, w) => ((P - 1 - h) * P + clamp(n + THICK - c)) * P + w,
  coronal: (n, c, h, w) => ((P - 1 - h) * P + (P - 1 - w)) * P + clamp(n + c - THICK),
  sagittal: (n, c, h, w) => (clamp(n + c - THICK) * P + (P - 1 - w)) * P + h,
};

// The box voxel each view's output pixel (h, w) of stack n labels, after slice_ras2lia.
const OUTPUT: Record<Plane, (n: number, h: number, w: number) => number> = {
  axial: (n, h, w) => ((P - 1 - h) * P + n) * P + w,
  coronal: (n, h, w) => ((P - 1 - h) * P + (P - 1 - w)) * P + n,
  sagittal: (n, h, w) => (n * P + (P - 1 - w)) * P + h,
};

/**
 * Stacks [from, from + count) of a view, (count, 7, 128, 128) into `out`, each scaled to 0..1 by its
 * own least and greatest value (FastSurferCNN's ToTensor).
 */
export function viewStacks(
  box: Uint8Array,
  plane: Plane,
  from: number,
  count: number,
  out: Float32Array<ArrayBuffer>,
): Float32Array<ArrayBuffer> {
  const read = INPUT[plane];
  const size = CHANNELS * P * P;
  if (out.length !== count * size) throw new Error('The stack buffer does not hold the batch');
  for (let s = 0; s < count; s++) {
    const base = s * size;
    let lo = Infinity;
    let hi = -Infinity;
    for (let c = 0, o = base; c < CHANNELS; c++)
      for (let h = 0; h < P; h++)
        for (let w = 0; w < P; w++, o++) {
          const value = box[read(from + s, c, h, w)]!;
          out[o] = value;
          if (value < lo) lo = value;
          if (value > hi) hi = value;
        }
    const range = hi - lo;
    for (let o = base; o < base + size; o++) out[o] = range ? (out[o]! - lo) / range : out[o]! - lo;
  }
  return out;
}

/**
 * Adds a batch of one view's logits (count, classes, 128, 128) into `sum`, 28 per box voxel. The
 * axial view sets, the coronal adds, and the sagittal forms 0.4 (axial + coronal) + 0.2 sagittal,
 * its 17 classes spread to 28. The views must come in that order.
 */
export function addView(
  sum: Float32Array,
  plane: Plane,
  logits: Float32Array,
  from: number,
  count: number,
): void {
  const classes = plane === 'sagittal' ? SAGITTAL_CLASSES : CLASSES;
  const area = P * P;
  if (logits.length !== count * classes * area) throw new Error(`${plane}: logits of another size`);
  const voxelOf = OUTPUT[plane];
  for (let s = 0; s < count; s++) {
    const base = s * classes * area;
    for (let h = 0; h < P; h++)
      for (let w = 0; w < P; w++) {
        const a = voxelOf(from + s, h, w) * CLASSES;
        const pixel = base + h * P + w;
        if (plane === 'axial') {
          for (let c = 0; c < CLASSES; c++) sum[a + c] = logits[pixel + c * area]!;
        } else if (plane === 'coronal') {
          for (let c = 0; c < CLASSES; c++) sum[a + c]! += logits[pixel + c * area]!;
        } else {
          for (let c = 0; c < CLASSES; c++)
            sum[a + c] =
              sum[a + c]! * AXIAL_WEIGHT +
              SAGITTAL_WEIGHT * (SPREAD_FACTOR[c]! * logits[pixel + SPREAD_SOURCE[c]! * area]!);
        }
      }
  }
}

/**
 * Each box voxel's class of greatest summed logit (the first on a tie), as its FreeSurfer code on
 * the 256³ grid at the box's corner; 0 elsewhere.
 */
export function lobuleCodes(sum: Float32Array, [x0, y0, z0]: readonly number[]): Uint16Array {
  const out = new Uint16Array(N ** 3);
  for (let i = 0; i < P; i++)
    for (let j = 0; j < P; j++)
      for (let k = 0; k < P; k++) {
        const a = ((i * P + j) * P + k) * CLASSES;
        let best = 0;
        let most = sum[a]!;
        for (let c = 1; c < CLASSES; c++)
          if (sum[a + c]! > most) {
            most = sum[a + c]!;
            best = c;
          }
        out[x0! + i + N * (y0! + j + N * (z0! + k))] = CEREBNET_CODES[best]!;
      }
  return out;
}

/** One view's network: its logits for a batch of stacks. */
export interface ViewNetwork {
  run: (stacks: Float32Array<ArrayBuffer>, count: number) => Promise<Float32Array>;
  release: () => Promise<void>;
}

/** Stacks per network run. */
const BATCH = 16;

/**
 * The lobules of a conformed T1 (`t1`, bytes) whose aseg codes are `codes`: each view's network
 * opened by `open`, run over the box and released before the next is opened. Null where the labels
 * hold no cerebellum.
 */
export async function cerebellarLobules(
  t1: Uint8Array,
  codes: Uint16Array,
  open: (plane: Plane) => Promise<ViewNetwork>,
): Promise<Uint16Array | null> {
  const corner = cerebellumBox(codes);
  if (!corner) return null;
  const box = cropBox(t1, corner);
  const sum = new Float32Array(P ** 3 * CLASSES);
  const input = new Float32Array(BATCH * CHANNELS * P * P);
  for (const plane of PLANES) {
    const network = await open(plane);
    try {
      for (let from = 0; from < P; from += BATCH) {
        const logits = await network.run(viewStacks(box, plane, from, BATCH, input), BATCH);
        addView(sum, plane, logits, from, BATCH);
      }
    } finally {
      await network.release();
    }
  }
  // A batch that is no number would read as background in its slices alone.
  if (!sum.every(Number.isFinite))
    throw new DeviceFailure('CerebNet gave values that are no number');
  return lobuleCodes(sum, corner);
}

/** How near the scan's edge the cerebellum may come, in conformed voxels: CerebNet needs its box. */
const EDGE_MM = 5;

/**
 * Whether MindSnap's cerebellum (`codes` 7, 8, 46, 47 on the conformed grid `labels`) comes within
 * 5 mm of a conformed voxel the scan does not cover: a voxel outside [0, n − 1] of the scan's own
 * voxels on any axis, or beyond the grid. A cerebellum cut by the field of view gives lobules
 * CerebNet was not trained on.
 */
export function nearScanEdge(
  codes: Uint16Array,
  scan: Grid,
  labels: Pick<Grid, 'voxelToWorld'>,
): boolean {
  const reach = Math.ceil(EDGE_MM) - 1;
  // The cerebellum's bounding box, then the part of the grid within reach of it.
  const lo = [N, N, N];
  const hi = [-1, -1, -1];
  for (let v = 0; v < codes.length; v++) {
    if (!CEREBELLUM.has(codes[v]!)) continue;
    const at = [v % N, Math.floor(v / N) % N, Math.floor(v / (N * N))];
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a]!, at[a]!);
      hi[a] = Math.max(hi[a]!, at[a]!);
    }
  }
  if (hi[0]! < 0) return false;
  if (lo.some((value) => value - reach < 0) || hi.some((value) => value + reach >= N)) return true;
  const [x0, y0, z0] = lo.map((value) => value - reach) as [number, number, number];
  const [sx, sy, sz] = hi.map((value, a) => value + reach - lo[a]! + reach + 1);
  const toScan = targetToSource(scan, { dims: GRID, voxelToWorld: labels.voxelToWorld });
  const limits = scan.dims.map((n) => n - 1);
  const covered = new Uint8Array(sx! * sy! * sz!);
  let all = true;
  for (let k = 0; k < sz!; k++)
    for (let j = 0; j < sy!; j++)
      for (let i = 0; i < sx!; i++) {
        const [x, y, z] = [x0 + i, y0 + j, z0 + k];
        const inside = toScan.every((row, r) => {
          const s = row[0]! * x + row[1]! * y + row[2]! * z + row[3]!;
          return s >= -1e-3 && s <= limits[r]! + 1e-3;
        });
        covered[i + sx! * (j + sy! * k)] = inside ? 1 : 0;
        all &&= inside;
      }
  if (all) return false;
  // Offsets of squared length under 25: Euclidean distance under 5 voxels.
  const offsets: number[] = [];
  for (let dz = -reach; dz <= reach; dz++)
    for (let dy = -reach; dy <= reach; dy++)
      for (let dx = -reach; dx <= reach; dx++)
        if (dx * dx + dy * dy + dz * dz < EDGE_MM * EDGE_MM)
          offsets.push(dx + sx! * (dy + sy! * dz));
  for (let v = 0; v < codes.length; v++) {
    if (!CEREBELLUM.has(codes[v]!)) continue;
    const local =
      (v % N) - x0 + sx! * ((Math.floor(v / N) % N) - y0 + sy! * (Math.floor(v / (N * N)) - z0));
    for (const offset of offsets) if (!covered[local + offset]) return true;
  }
  return false;
}
