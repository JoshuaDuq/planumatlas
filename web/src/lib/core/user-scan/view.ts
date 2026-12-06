// What the scan dialog draws while a scan is processed: three planes of the reader's own T1, then
// mindsnap's labels on the same planes, then TopoFit's surfaces where they cross them.
import type { NiftiImage } from '../user-map/nifti.ts';
import { targetToSource } from './conform.ts';
import { ASEG_LABELS, DESIKAN_LABELS, isCortex } from './mindsnap.ts';
import type { Dims } from './mesh.ts';
import type { HemisphereSurfaces } from './topofit/surfaces.ts';

export type ViewPlane = 'sagittal' | 'coronal' | 'axial';
export const VIEW_PLANES: readonly ViewPlane[] = ['sagittal', 'coronal', 'axial'];
export type Planes<T> = Record<ViewPlane, T>;

/** Each plane is a square of the conformed grid: 256 voxels of 1 mm a side. */
export const VIEW_SIZE = 256;

/**
 * The letter at each plane's top, right, bottom and left edge (the order `mpr-words.ts` reads). The
 * coronal and axial planes are radiological, the patient's right on the screen's left; the sagittal
 * plane is seen from the left.
 */
export const VIEW_EDGES: Planes<readonly [string, string, string, string]> = {
  sagittal: ['S', 'P', 'I', 'A'],
  coronal: ['S', 'L', 'I', 'R'],
  axial: ['A', 'L', 'P', 'R'],
};

export type ScanViewUpdate =
  /** The scan as read, before it is segmented: grey bytes, rows from the top. */
  | { kind: 'scan'; t1: Planes<Uint8Array> }
  /** The conformed scan through the middle of the labelled brain, and the labels' colours as RGBA. */
  | { kind: 'labels'; t1: Planes<Uint8Array>; labels: Planes<Uint8ClampedArray> }
  /** One hemisphere's surfaces where they cross each plane: segments x0 y0 x1 y1, in the plane's pixels. */
  | {
      kind: 'surfaces';
      side: 'left' | 'right';
      white: Planes<Float32Array>;
      pial: Planes<Float32Array>;
    };

/** The buffers of an update, to transfer with it. */
export function viewBuffers(update: ScanViewUpdate): ArrayBuffer[] {
  const planes: Planes<{ buffer: ArrayBufferLike }>[] =
    update.kind === 'scan'
      ? [update.t1]
      : update.kind === 'labels'
        ? [update.t1, update.labels]
        : [update.white, update.pial];
  return planes.flatMap((set) => VIEW_PLANES.map((plane) => set[plane].buffer as ArrayBuffer));
}

const N = VIEW_SIZE;

/** The conformed voxel (i left, j inferior, k anterior) a plane shows at a pixel, for the plane through `at`. */
const VOXEL_OF: Planes<(col: number, row: number, at: Dims) => Dims> = {
  sagittal: (col, row, at) => [at[0], row, N - 1 - col],
  coronal: (col, row, at) => [col, row, at[2]],
  axial: (col, row, at) => [col, at[1], N - 1 - row],
};

function eachPixel(visit: (plane: ViewPlane, pixel: number, voxel: Dims) => void, at: Dims) {
  for (const plane of VIEW_PLANES)
    for (let row = 0, pixel = 0; row < N; row++)
      for (let col = 0; col < N; col++, pixel++) visit(plane, pixel, VOXEL_OF[plane](col, row, at));
}

const emptyPlanes = <T>(make: () => T): Planes<T> => ({
  sagittal: make(),
  coronal: make(),
  axial: make(),
});

/**
 * The scan as read, on the planes through the middle of the grid FreeSurfer's conform would give it:
 * 1 mm LIA voxels centred on the volume, sampled trilinearly. Grey runs from 0 to the planes' 99.5th
 * percentile, since no tissue is labelled yet.
 */
export function scanPlanes(
  scan: Pick<NiftiImage, 'shape' | 'voxelToWorld' | 'volumes'>,
): Planes<Uint8Array> {
  const [sx, sy, sz] = scan.shape as Dims;
  const data = scan.volumes[0]!;
  const centre = scan.voxelToWorld
    .slice(0, 3)
    .map((row) =>
      row.slice(0, 3).reduce((sum, value, axis) => sum + value * scan.shape[axis]! * 0.5, row[3]!),
    );
  const half = N / 2;
  const m = targetToSource(
    { dims: [sx, sy, sz], voxelToWorld: scan.voxelToWorld },
    {
      dims: [N, N, N],
      voxelToWorld: [
        [-1, 0, 0, centre[0]! + half],
        [0, 0, 1, centre[1]! - half],
        [0, -1, 0, centre[2]! + half],
      ],
    },
  );
  const at = (x: number, y: number, z: number) => {
    if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) return 0;
    const value = data[x + sx * (y + sy * z)]!;
    return value > 0 ? value : 0;
  };
  const values = emptyPlanes(() => new Float32Array(N * N));
  eachPixel(
    (plane, pixel, [i, j, k]) => {
      const [x, y, z] = m.map((row) => row[0]! * i + row[1]! * j + row[2]! * k + row[3]!) as [
        number,
        number,
        number,
      ];
      const [x0, y0, z0] = [Math.floor(x), Math.floor(y), Math.floor(z)];
      const [fx, fy, fz] = [x - x0, y - y0, z - z0];
      const along = (yy: number, zz: number) => at(x0, yy, zz) * (1 - fx) + at(x0 + 1, yy, zz) * fx;
      values[plane][pixel] =
        (along(y0, z0) * (1 - fy) + along(y0 + 1, z0) * fy) * (1 - fz) +
        (along(y0, z0 + 1) * (1 - fy) + along(y0 + 1, z0 + 1) * fy) * fz;
    },
    [half, half, half],
  );
  const signal = VIEW_PLANES.flatMap((plane) => [...values[plane]].filter((value) => value > 0));
  signal.sort((a, b) => a - b);
  const top = signal[Math.floor(signal.length * 0.995)] ?? 0;
  const bytes = emptyPlanes(() => new Uint8Array(N * N));
  if (top > 0)
    for (const plane of VIEW_PLANES)
      for (let p = 0; p < N * N; p++)
        bytes[plane][p] = Math.min(255, Math.round((values[plane][p]! / top) * 255));
  return bytes;
}

/** The voxel in the middle of the labelled brain: the mean position of every labelled voxel. */
export function brainCentre(codes: Uint16Array): Dims {
  const sum = [0, 0, 0];
  let count = 0;
  for (let k = 0, v = 0; k < N; k++)
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++, v++) {
        if (!codes[v]) continue;
        sum[0]! += i;
        sum[1]! += j;
        sum[2]! += k;
        count++;
      }
  if (!count) return [N / 2, N / 2, N / 2];
  return [sum[0]!, sum[1]!, sum[2]!].map((total) => Math.round(total / count)) as [
    number,
    number,
    number,
  ];
}

const colourOf = (code: number) =>
  isCortex(code) ? DESIKAN_LABELS.get(code % 1000)?.color : ASEG_LABELS.get(code)?.color;

/** The conformed scan and its labels' colours (FreeSurfer's, opaque where a voxel is labelled) through `at`. */
export function labelPlanes(
  t1: Uint8Array,
  codes: Uint16Array,
  at: Dims,
): Extract<ScanViewUpdate, { kind: 'labels' }> {
  const grey = emptyPlanes(() => new Uint8Array(N * N));
  const labels = emptyPlanes(() => new Uint8ClampedArray(N * N * 4));
  eachPixel((plane, pixel, [i, j, k]) => {
    const voxel = i + N * (j + N * k);
    grey[plane][pixel] = t1[voxel]!;
    const colour = colourOf(codes[voxel]!);
    if (colour) labels[plane].set([...colour, 255], pixel * 4);
  }, at);
  return { kind: 'labels', t1: grey, labels };
}

/** A plane's pixel position of a conformed voxel position: pixel centres are half a pixel in. */
const PIXEL_OF: Planes<(i: number, j: number, k: number) => [number, number]> = {
  sagittal: (_, j, k) => [N - 0.5 - k, j + 0.5],
  coronal: (i, j) => [i + 0.5, j + 0.5],
  axial: (i, _, k) => [i + 0.5, N - 0.5 - k],
};
/** The voxel axis each plane holds fixed. */
const AXIS_OF: Planes<0 | 1 | 2> = { sagittal: 0, coronal: 2, axial: 1 };

/** Where a surface (surface RAS millimetres) crosses the plane of each view: one segment a triangle. */
function crossings(positions: Float32Array, faces: Uint32Array, at: Dims): Planes<Float32Array> {
  // Surface RAS to conformed voxel positions, the inverse of anatomy.ts `VOXEL_TO_SURFACE`.
  const voxels = new Float32Array(positions.length);
  for (let p = 0; p < positions.length; p += 3) {
    voxels[p] = N / 2 - positions[p]!;
    voxels[p + 1] = N / 2 - positions[p + 2]!;
    voxels[p + 2] = positions[p + 1]! + N / 2;
  }
  const segments = emptyPlanes<number[]>(() => []);
  for (const plane of VIEW_PLANES) {
    const axis = AXIS_OF[plane];
    const level = at[axis];
    const out = segments[plane];
    const cross = (p: number, q: number) => {
      const [dp, dq] = [voxels[p + axis]! - level, voxels[q + axis]! - level];
      const t = dp / (dp - dq);
      const point = [0, 1, 2].map((c) => voxels[p + c]! + t * (voxels[q + c]! - voxels[p + c]!));
      out.push(...PIXEL_OF[plane](point[0]!, point[1]!, point[2]!));
    };
    for (let f = 0; f < faces.length; f += 3) {
      const [a, b, c] = [faces[f]! * 3, faces[f + 1]! * 3, faces[f + 2]! * 3];
      const [above, bove, cove] = [a, b, c].map((v) => voxels[v + axis]! >= level);
      if (above === bove && bove === cove) continue;
      // The corner alone on its side of the plane, and the two edges that leave it.
      const [lone, p, q] = above === bove ? [c, a, b] : above === cove ? [b, c, a] : [a, b, c];
      cross(lone, p);
      cross(lone, q);
    }
  }
  return {
    sagittal: Float32Array.from(segments.sagittal),
    coronal: Float32Array.from(segments.coronal),
    axial: Float32Array.from(segments.axial),
  };
}

/** One hemisphere's white and pial surfaces where they cross the planes through `at`. */
export function surfaceOutlines(
  side: 'left' | 'right',
  { white, pial, faces }: HemisphereSurfaces,
  at: Dims,
): Extract<ScanViewUpdate, { kind: 'surfaces' }> {
  return {
    kind: 'surfaces',
    side,
    white: crossings(white, faces, at),
    pial: crossings(pial, faces, at),
  };
}
