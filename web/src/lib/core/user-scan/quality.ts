// FreeSurfer 8.2's own quality measures of a reconstruction: pctsurfcon's grey–white contrast,
// mri_cnr's contrast-to-noise ratios and wm-anat-snr's white-matter SNR; and, of a subject folder, the
// Euler number of the surface before topology correction and the defects mris_fix_topology labelled.
// Each follows the tool's source (v8.2.0), single-precision steps included where they move the
// printed digits.
import type { ScanAnatomy } from './anatomy.ts';
import { targetToSource, type Grid } from './conform.ts';
import type { Dims } from './mesh.ts';
import type { ScanStatistics, Side } from './statistics.ts';
import type { HemisphereSurfaces, TopoFitSurfaces } from './topofit/surfaces.ts';

/** A measure's value, or why there is none. */
export type Measured<T> = T | Absent;

/**
 * Why a measure is not given: the cortex was meshed from the labels, so there is no white or pial
 * surface (`meshed`); TopoFit keeps its template's topology, so there is no surface before
 * correction (`template`); a scan processed here does not give it (`scan`); an archive Planum saved
 * holds none of the files it is read or computed from (`archive`); or the folder lacks the file it is
 * read from (`missing`, the path in the folder).
 */
export type Absent = { absent: 'meshed' | 'template' | 'scan' } | { missing: string };

export interface ScanQuality {
  /**
   * pctsurfcon's w-g.pct, percent: each hemisphere's mean over the vertices of its Desikan-Killiany
   * cortical regions, and each region's mean and SD by region id, as ?h.w-g.pct.stats gives them.
   */
  contrast: Measured<{
    hemispheres: Record<Side, number>;
    regions: Record<string, [mean: number, sd: number]>;
  }>;
  /** mri_cnr's gray/white and gray/csf CNR of each hemisphere. */
  cnr: Measured<Record<Side, { gray_white: number; gray_csf: number }>>;
  /** wm-anat-snr: the mean over the SD of the eroded white matter, and the voxels it covers. */
  wm_snr: Measured<{ snr: number; mean: number; sd: number; voxels: number }>;
  /** The Euler number of each ?h.orig.nofix. */
  euler: Measured<Record<Side, number>>;
  /** The defects mris_fix_topology labelled on each ?h.orig.nofix (?h.defect_labels). */
  defects: Measured<Record<Side, number>>;
}

/**
 * The measures a scan segmented and fitted in the browser gives: those that agreed with FreeSurfer's
 * on the test heads (docs/features/your-scan.md › Quality measures). The CNR and the SNR differed by
 * more than 20% on two of three.
 */
export const SCAN_QUALITY: readonly ('contrast' | 'cnr' | 'wm_snr')[] = ['contrast'];

const SIDES: readonly Side[] = ['left', 'right'];
const HEMI = { left: 'lh', right: 'rh' } as const;

/** Surface RAS of the conformed grid to its voxel indices: the inverse of anatomy.ts VOXEL_TO_SURFACE. */
const SURFACE_TO_VOXEL = [
  [-1, 0, 0, 128],
  [0, 0, -1, 128],
  [0, 1, 0, 128],
] as const;

type Rows = readonly (readonly number[])[];

/**
 * Surface RAS of the conformed grid whose voxels `conformed` places to the voxel indices of a volume
 * that `voxelToWorld` places: mri_vol2surf --regheader, through both headers' scanner coordinates.
 */
export function surfaceToVoxel(voxelToWorld: Rows, conformed: Rows): number[][] {
  const surfaceToWorld = [0, 1, 2, 3].map((r) =>
    [0, 1, 2, 3].map(
      (c) =>
        conformed[r]![0]! * (SURFACE_TO_VOXEL[0][c] ?? 0) +
        conformed[r]![1]! * (SURFACE_TO_VOXEL[1][c] ?? 0) +
        conformed[r]![2]! * (SURFACE_TO_VOXEL[2][c] ?? 0) +
        (c === 3 ? conformed[r]![3]! : 0),
    ),
  );
  return targetToSource(
    { dims: [1, 1, 1], voxelToWorld },
    { dims: [1, 1, 1], voxelToWorld: surfaceToWorld },
  );
}

/** `v` made unit length in place, unless it is 0. */
const unit = (v: Float64Array): Float64Array => {
  const length = Math.hypot(v[0]!, v[1]!, v[2]!);
  if (length > 0) for (let k = 0; k < 3; k++) v[k]! /= length;
  return v;
};

/**
 * FreeSurfer's vertex normals (mrisurf_metricProperties: mrismp_NormalFace with UnitizeNormalFace):
 * the sum, over the vertex's triangles, of each one's unit normal there, made unit length. A vertex
 * whose sum is 0 keeps a zero normal, where FreeSurfer would retry with a random nudge.
 */
export function freesurferNormals(vertices: Float32Array, faces: Uint32Array): Float32Array {
  const sums = new Float64Array(vertices.length);
  // Three buffers serve every corner: a surface has some 800,000, and an array for each took a second.
  const u = new Float64Array(3);
  const w = new Float64Array(3);
  const normal = new Float64Array(3);
  for (let f = 0; f < faces.length; f += 3) {
    for (let n = 0; n < 3; n++) {
      const before = faces[f + ((n + 2) % 3)]! * 3;
      const here = faces[f + n]! * 3;
      const after = faces[f + ((n + 1) % 3)]! * 3;
      for (let k = 0; k < 3; k++) {
        u[k] = vertices[here + k]! - vertices[before + k]!;
        w[k] = vertices[after + k]! - vertices[here + k]!;
      }
      unit(u);
      unit(w);
      normal[0] = u[1]! * w[2]! - u[2]! * w[1]!;
      normal[1] = u[2]! * w[0]! - u[0]! * w[2]!;
      normal[2] = u[0]! * w[1]! - u[1]! * w[0]!;
      unit(normal);
      for (let k = 0; k < 3; k++) sums[here + k]! += normal[k]!;
    }
  }
  const normals = new Float32Array(vertices.length);
  for (let v = 0; v < sums.length; v += 3) normals.set(unit(sums.subarray(v, v + 3)), v);
  return normals;
}

/**
 * FreeSurfer's normals of a hemisphere's surface, which must point out of it: away from its
 * centroid on the whole. Inward normals would swap what each measure reads inside and outside.
 */
function outwardNormals(positions: Float32Array, faces: Uint32Array): Float32Array {
  const normals = freesurferNormals(positions, faces);
  const centre = [0, 1, 2].map((k) => {
    let sum = 0;
    for (let v = k; v < positions.length; v += 3) sum += positions[v]!;
    return sum / (positions.length / 3);
  });
  let outward = 0;
  for (let v = 0; v < positions.length; v += 3) {
    for (let k = 0; k < 3; k++) outward += normals[v + k]! * (positions[v + k]! - centre[k]!);
  }
  if (!(outward > 0)) throw new Error('The surface is wound inward');
  return normals;
}

/**
 * A volume at a voxel position as MRIsampleVolume reads it: trilinear, the position held to the
 * volume, 0 where it is more than half a voxel outside.
 */
export function sampleVolume(
  volume: ArrayLike<number>,
  [nx, ny, nz]: Dims,
  x: number,
  y: number,
  z: number,
): number {
  if (
    !(x >= 0 && x <= nx - 1 && y >= 0 && y <= ny - 1 && z >= 0 && z <= nz - 1) &&
    !inside(Math.round(x), Math.round(y), Math.round(z), [nx, ny, nz])
  ) {
    return 0;
  }
  x = Math.min(Math.max(x, 0), nx - 1);
  y = Math.min(Math.max(y, 0), ny - 1);
  z = Math.min(Math.max(z, 0), nz - 1);
  const xm = Math.floor(x),
    ym = Math.floor(y),
    zm = Math.floor(z);
  const xp = Math.min(nx - 1, xm + 1),
    yp = Math.min(ny - 1, ym + 1),
    zp = Math.min(nz - 1, zm + 1);
  const dx = x - xm,
    dy = y - ym,
    dz = z - zm;
  const at = (i: number, j: number, k: number) => volume[i + nx * (j + ny * k)]!;
  return (
    (1 - dx) * (1 - dy) * (1 - dz) * at(xm, ym, zm) +
    (1 - dx) * (1 - dy) * dz * at(xm, ym, zp) +
    (1 - dx) * dy * (1 - dz) * at(xm, yp, zm) +
    (1 - dx) * dy * dz * at(xm, yp, zp) +
    dx * (1 - dy) * (1 - dz) * at(xp, ym, zm) +
    dx * (1 - dy) * dz * at(xp, ym, zp) +
    dx * dy * (1 - dz) * at(xp, yp, zm) +
    dx * dy * dz * at(xp, yp, zp)
  );
}

const inside = (i: number, j: number, k: number, [nx, ny, nz]: Dims) =>
  i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz;

const apply = (m: Rows, x: number, y: number, z: number): [number, number, number] => {
  const [a, b, c] = m as [number[], number[], number[]];
  return [
    a[0]! * x + a[1]! * y + a[2]! * z + a[3]!,
    b[0]! * x + b[1]! * y + b[2]! * z + b[3]!,
    c[0]! * x + c[1]! * y + c[2]! * z + c[3]!,
  ];
};

/** pctsurfcon's depths: white matter 1 mm inside the white surface, grey matter at 0.3 of the thickness outside it. */
const WHITE_DEPTH_MM = -1;
const GRAY_FRACTION = 0.3;

/**
 * pctsurfcon's grey–white contrast at each vertex of a white surface, percent: 100 (W − G) / ((W + G) / 2),
 * W and G read from `volume` along the vertex normal (mri_vol2surf --interp trilinear, --projdist -1
 * and --projfrac 0.3 of `thickness`), 0 where W + G is 0, outside `cortex` (--cortex), or where the
 * point's nearest voxel lies outside the volume.
 */
export function grayWhiteContrast(
  white: Pick<HemisphereSurfaces, 'white' | 'faces'>,
  thickness: Float32Array,
  cortex: (vertex: number) => boolean,
  volume: { data: ArrayLike<number>; dims: Dims },
  toVoxel: Rows,
): Float32Array {
  const count = white.white.length / 3;
  if (thickness.length !== count) throw new Error('The thickness does not hold a value per vertex');
  const normals = outwardNormals(white.white, white.faces);
  const read = (v: number, mm: number) => {
    const [x, y, z] = apply(
      toVoxel,
      ...([0, 1, 2].map((k) => Math.fround(white.white[v * 3 + k]! + mm * normals[v * 3 + k]!)) as [
        number,
        number,
        number,
      ]),
    );
    return inside(Math.round(x), Math.round(y), Math.round(z), volume.dims)
      ? sampleVolume(volume.data, volume.dims, x, y, z)
      : 0;
  };
  const pct = new Float32Array(count);
  for (let v = 0; v < count; v++) {
    if (!cortex(v)) continue;
    const w = Math.fround(read(v, WHITE_DEPTH_MM));
    const g = Math.fround(read(v, Math.fround(GRAY_FRACTION * thickness[v]!)));
    const mean = (w + g) / 2;
    pct[v] = mean === 0 ? 0 : Math.fround((w - g) / mean) * 100;
  }
  return pct;
}

/**
 * MRIsegStats over the values at `indices`: their count, mean and SD (n − 1), the mean and the
 * first term of the sum of squares in single precision, as FreeSurfer stores and computes them.
 * That rounding can take the sum of squares of equal values below 0; the SD is then 0, not NaN.
 */
export function segStats(
  values: ArrayLike<number>,
  indices: Iterable<number>,
): { count: number; mean: number; sd: number } {
  let count = 0;
  let sum = 0;
  let squares = 0;
  for (const i of indices) {
    const value = values[i]!;
    count++;
    sum += value;
    squares += value * value;
  }
  if (!count) return { count, mean: 0, sd: 0 };
  const mean = Math.fround(sum / count);
  const sd =
    count > 1
      ? Math.fround(
          Math.sqrt(
            Math.max(
              0,
              (Math.fround(Math.fround(count * mean) * mean) - 2 * mean * sum + squares) /
                (count - 1),
            ),
          ),
        )
      : 0;
  return { count, mean, sd };
}

const decimals = (value: number, digits: number) => +value.toFixed(digits);

/**
 * Each Desikan-Killiany cortical region's w-g.pct mean and SD over all its vertices (mri_segstats
 * --annot aparc), and each hemisphere's mean over those regions' vertices. Of a scan fitted here,
 * given its `thickness`: a vertex without one has no contrast and is left out, as its regions'
 * thickness leaves it out. fsaverage's labels reach such vertices once the scan is registered.
 */
export function contrastByRegion(
  pct: Record<Side, Float32Array>,
  anatomy: ScanAnatomy,
  thickness?: Record<Side, Float32Array>,
): Extract<ScanQuality['contrast'], { hemispheres: unknown }> {
  const atlas = anatomy.atlases.find(({ entry }) => entry.id === 'desikan');
  if (!atlas?.vertexLabels) throw new Error('The Desikan-Killiany atlas has no vertex labels');
  const regions: Record<string, [number, number]> = {};
  const hemispheres = {} as Record<Side, number>;
  for (const side of SIDES) {
    const labels = atlas.vertexLabels[side];
    if (labels.length !== pct[side].length)
      throw new Error(`${side}: the contrast and the labels differ in their vertices`);
    const ids = new Map(
      atlas.meshes
        .filter(({ region }) => region.kind === 'cortex' && region.hemisphere === side)
        .map(({ region }) => [region.source_label_id!, region.id]),
    );
    const members = new Map<number, number[]>();
    for (let v = 0; v < labels.length; v++) {
      if (!ids.has(labels[v]!) || thickness?.[side][v] === 0) continue;
      const list = members.get(labels[v]!);
      if (list) list.push(v);
      else members.set(labels[v]!, [v]);
    }
    for (const [label, vertices] of members) {
      const { mean, sd } = segStats(pct[side], vertices);
      regions[ids.get(label)!] = [decimals(mean, 6), decimals(sd, 6)];
    }
    hemispheres[side] = decimals(segStats(pct[side], [...members.values()].flat()).mean, 6);
  }
  return { hemispheres, regions };
}

/**
 * mri_cnr on one volume of the conformed grid: on the pial surface, CSF 1 mm outside it and grey matter
 * at it; on the white surface, white matter 1 mm inside it and grey matter at it, each along its own
 * surface's normals at every vertex. gray_white = (G − W)² / (σG² + σW²) and gray_csf =
 * (G − C)² / (σG² + σC²), the means and population variances over the vertices.
 */
export function contrastToNoise(
  volume: ArrayLike<number>,
  dims: Dims,
  surfaces: Pick<HemisphereSurfaces, 'white' | 'pial' | 'faces'>,
): { gray_white: number; gray_csf: number } {
  const moments = () => ({ sum: 0, squares: 0, count: 0 });
  const [csf, gray, white] = [moments(), moments(), moments()];
  const add = (m: ReturnType<typeof moments>, value: number) => {
    m.sum += value;
    m.squares += value * value;
    m.count++;
  };
  const [a, b, c] = SURFACE_TO_VOXEL;
  const walk = (positions: Float32Array, beyond: ReturnType<typeof moments>, mm: number) => {
    const normals = outwardNormals(positions, surfaces.faces);
    // `apply` written out: four reads a vertex, with no array for each.
    const at = (v: number, depth: number) => {
      const x = positions[v]! + depth * normals[v]!;
      const y = positions[v + 1]! + depth * normals[v + 1]!;
      const z = positions[v + 2]! + depth * normals[v + 2]!;
      return sampleVolume(
        volume,
        dims,
        a[0]! * x + a[1]! * y + a[2]! * z + a[3]!,
        b[0]! * x + b[1]! * y + b[2]! * z + b[3]!,
        c[0]! * x + c[1]! * y + c[2]! * z + c[3]!,
      );
    };
    for (let v = 0; v < positions.length; v += 3) {
      add(beyond, at(v, mm));
      add(gray, at(v, 0));
    }
  };
  walk(surfaces.pial, csf, 1);
  walk(surfaces.white, white, -1);
  const mean = (m: ReturnType<typeof moments>) => m.sum / m.count;
  const variance = (m: ReturnType<typeof moments>) => m.squares / m.count - mean(m) ** 2;
  return {
    gray_white: (mean(gray) - mean(white)) ** 2 / (variance(gray) + variance(white)),
    gray_csf: (mean(gray) - mean(csf)) ** 2 / (variance(gray) + variance(csf)),
  };
}

/** wm-anat-snr's codes of aparc+aseg: cerebral and cerebellar white matter, the callosum, hypointensities. */
export const WM_SNR_CODES: readonly number[] = [2, 41, 7, 46, 251, 252, 253, 254, 255, 77, 78, 79];
/** wm-anat-snr's erosions (--nerode 3). */
const WM_SNR_EROSIONS = 3;

/**
 * A mask eroded once over the 26-neighbourhood (mri_binarize --erode: MRIerodeNN, corner neighbours):
 * a voxel stays only if every in-volume voxel of its 3×3×3 cube is set. The cube's minimum is taken
 * along each axis in turn, inside the mask's bounds.
 */
function erode(mask: Uint8Array, [nx, ny, nz]: Dims): Uint8Array {
  const low = [nx, ny, nz];
  const high = [-1, -1, -1];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const x = i % nx;
    const y = Math.floor(i / nx) % ny;
    const z = Math.floor(i / (nx * ny));
    low[0] = Math.min(low[0]!, x);
    low[1] = Math.min(low[1]!, y);
    low[2] = Math.min(low[2]!, z);
    high[0] = Math.max(high[0]!, x);
    high[1] = Math.max(high[1]!, y);
    high[2] = Math.max(high[2]!, z);
  }
  const out = mask.slice();
  if (high[0]! < 0) return out;
  const strides = [1, nx, nx * ny];
  const dims = [nx, ny, nz];
  for (let axis = 0; axis < 3; axis++) {
    const source = out.slice();
    const stride = strides[axis]!;
    for (let z = low[2]!; z <= high[2]!; z++)
      for (let y = low[1]!; y <= high[1]!; y++)
        for (let x = low[0]!; x <= high[0]!; x++) {
          const i = x + nx * (y + ny * z);
          if (!source[i]) continue;
          const along = axis === 0 ? x : axis === 1 ? y : z;
          if (
            (along > 0 && !source[i - stride]) ||
            (along < dims[axis]! - 1 && !source[i + stride])
          )
            out[i] = 0;
        }
  }
  return out;
}

/** wm-anat-snr: mri_segstats --snr of `volume` over WM_SNR_CODES of `codes`, eroded three times. */
export function whiteMatterSnr(
  codes: ArrayLike<number>,
  volume: ArrayLike<number>,
  dims: Dims,
): { snr: number; mean: number; sd: number; voxels: number } {
  // Every code of WM_SNR_CODES is below 256.
  const wanted = new Uint8Array(256);
  for (const code of WM_SNR_CODES) wanted[code] = 1;
  let mask: Uint8Array = new Uint8Array(codes.length);
  for (let i = 0; i < codes.length; i++) {
    const code = codes[i]!;
    if (code < 256) mask[i] = wanted[code]!;
  }
  for (let n = 0; n < WM_SNR_EROSIONS; n++) mask = erode(mask, dims);
  const voxels: number[] = [];
  for (let i = 0; i < mask.length; i++) if (mask[i]) voxels.push(i);
  const { count, mean, sd } = segStats(volume, voxels);
  if (!count || !sd) throw new Error('No white matter is left after the erosions');
  return { snr: Math.fround(mean / sd), mean, sd, voxels: count };
}

/** A triangle surface's Euler number: vertices − distinct edges + triangles (mris_euler_number). */
export function eulerNumber({
  vertices,
  faces,
}: {
  vertices: Float32Array;
  faces: Uint32Array;
}): number {
  const count = vertices.length / 3;
  const edges = new Float64Array(faces.length);
  for (let f = 0; f < faces.length; f += 3) {
    for (let n = 0; n < 3; n++) {
      const a = faces[f + n]!;
      const b = faces[f + ((n + 1) % 3)]!;
      edges[f + n] = Math.min(a, b) * count + Math.max(a, b);
    }
  }
  edges.sort();
  let distinct = 0;
  for (let e = 0; e < edges.length; e++) if (e === 0 || edges[e] !== edges[e - 1]) distinct++;
  return count - distinct + faces.length / 3;
}

/**
 * An uncompressed MGH file of one float per vertex, as mri_concat writes ?h.w-g.pct.mgh: a header of
 * the vertex count by 1 by 1, one frame, then the values big-endian. (A NIfTI-1 header cannot hold a
 * count over 32,767, so it is not read as a volume.)
 */
export function readVertexMgh(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const header = [0, 4, 8, 12, 16, 20].map((at) => (bytes.length >= 284 ? view.getInt32(at) : NaN));
  const [version, count, height, depth, frames, type] = header as [number, ...number[]];
  // MGH version 1, MRI_FLOAT.
  if (version !== 1 || height !== 1 || depth !== 1 || frames !== 1 || type !== 3)
    throw new Error('Not an MGH file of one float per vertex');
  if (count! < 0 || bytes.length < 284 + 4 * count!) throw new Error('Invalid MGH vertex count');
  const values = new Float32Array(count!);
  for (let v = 0; v < values.length; v++) {
    values[v] = view.getFloat32(284 + 4 * v);
    if (!Number.isFinite(values[v])) throw new Error(`A non-finite contrast at vertex ${v}`);
  }
  return values;
}

/**
 * One float per vertex as readVertexMgh reads it, with the voxel sizes and direction cosines
 * FreeSurfer gives a surface's values.
 */
export function writeVertexMgh(values: Float32Array): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(284 + 4 * values.length));
  [1, values.length, 1, 1, 1, 3, 0].forEach((value, n) => view.setInt32(4 * n, value));
  view.setInt16(28, 1);
  [1, 1, 1, -1, 0, 0, 0, 0, -1, 0, 1, 0].forEach((value, n) => view.setFloat32(30 + 4 * n, value));
  values.forEach((value, v) => view.setFloat32(284 + 4 * v, value));
  return view.buffer;
}

/** The defects of ?h.defect_labels: its distinct positive labels, 0 marking a vertex outside any. */
export function defectCount(labels: Float32Array): number {
  return new Set(labels.filter((label) => label > 0)).size;
}

const bySide = <T>(of: (side: Side, hemi: 'lh' | 'rh') => T): Record<Side, T> => ({
  left: of('left', HEMI.left),
  right: of('right', HEMI.right),
});

/**
 * pctsurfcon's w-g.pct at each vertex of TopoFit's surfaces, read on the reader's file as acquired
 * (rawavg.mgz); none where the cortex was meshed from the labels. The ratio is of signal, so the
 * file is read above its `zero`, and a voxel without a value as no signal: a magnitude image with
 * every voxel a number is read as it stands.
 */
export function scanContrast({
  scan,
  conformed,
  surfaces,
  anatomy,
}: {
  /** The reader's file as read, in its own voxels: pctsurfcon's rawavg.mgz. */
  scan: {
    data: ArrayLike<number>;
    /** The value read as no signal (`scanBytes`). */
    zero: number;
    dims: Dims;
    voxelToWorld: Rows;
  };
  /** The conformed grid, the labels'. */
  conformed: Grid;
  surfaces: TopoFitSurfaces | undefined;
  anatomy: ScanAnatomy;
}): Record<Side, Float32Array> | null {
  const thickness = anatomy.thickness?.fields;
  if (!surfaces || !thickness) return null;
  const toVoxel = surfaceToVoxel(scan.voxelToWorld, conformed.voxelToWorld);
  const { data, zero, dims } = scan;
  const asRead = zero === 0 && !Array.prototype.some.call(data, (value) => value !== value);
  const signal = asRead
    ? data
    : Float32Array.from(data, (value) => (value === value ? value - zero : 0));
  return bySide((side, hemi) =>
    grayWhiteContrast(
      surfaces[hemi],
      thickness[side],
      (v) => thickness[side][v]! > 0,
      { data: signal, dims },
      toVoxel,
    ),
  );
}

/** The quality of a scan segmented in the browser, on its fitted surfaces where TopoFit ran. */
export function scanQuality({
  contrast,
  conformed,
  codes,
  t1,
  surfaces,
  anatomy,
}: {
  /** The w-g.pct at each vertex (`scanContrast`). */
  contrast: Record<Side, Float32Array> | null;
  /** The conformed grid, the labels'. */
  conformed: Grid;
  codes: ArrayLike<number>;
  /** The conformed bytes: recon-all's orig.mgz and norm.mgz both stand for them. */
  t1: Uint8Array;
  surfaces: TopoFitSurfaces | undefined;
  anatomy: ScanAnatomy;
}): ScanQuality {
  const given = (measure: (typeof SCAN_QUALITY)[number]) => SCAN_QUALITY.includes(measure);
  const meshed = { absent: 'meshed' } as const;
  const notGiven = { absent: 'scan' } as const;
  return {
    contrast: !given('contrast')
      ? notGiven
      : contrast
        ? contrastByRegion(contrast, anatomy, anatomy.thickness?.fields)
        : meshed,
    cnr: !given('cnr')
      ? notGiven
      : surfaces
        ? bySide((_, hemi) => cnrDecimals(contrastToNoise(t1, conformed.dims, surfaces[hemi])))
        : meshed,
    wm_snr: given('wm_snr') ? snrDecimals(whiteMatterSnr(codes, t1, conformed.dims)) : notGiven,
    euler: surfaces ? { absent: 'template' } : meshed,
    defects: surfaces ? { absent: 'template' } : meshed,
  };
}

/** Each hemisphere's w-g.pct as the ?h.w-g.pct.mgh FreeSurfer writes, by its path in a subject. */
export const contrastFiles = (contrast: Record<Side, Float32Array>): Map<string, ArrayBuffer> =>
  new Map(
    SIDES.map((side) => [QUALITY_PATHS.contrast(HEMI[side]), writeVertexMgh(contrast[side])]),
  );

/**
 * The quality of a fitted or meshed scan's archive read back (export.ts), as the scan's was: a fitted
 * scan's contrast from the ?h.w-g.pct.mgh it holds, its other measures absent as they were.
 */
export function archiveQuality(
  cortex: ScanStatistics['cortex'],
  contrast: QualityFiles['contrast'],
  anatomy: ScanAnatomy,
): ScanQuality {
  const notGiven = { absent: 'scan' } as const;
  if (cortex !== 'fitted') {
    const meshed = { absent: 'meshed' } as const;
    return { contrast: meshed, cnr: notGiven, wm_snr: notGiven, euler: meshed, defects: meshed };
  }
  const template = { absent: 'template' } as const;
  return {
    contrast: contrastByRegion(
      bySide((_, hemi) => {
        const values = contrast[hemi];
        if (!values) throw new Error(`The archive has no ${QUALITY_PATHS.contrast(hemi)}`);
        return values;
      }),
      anatomy,
      anatomy.thickness?.fields,
    ),
    cnr: notGiven,
    wm_snr: notGiven,
    euler: template,
    defects: template,
  };
}

/** The bytes of the files a subject folder gives the measures from; undefined where it lacks one. */
export interface QualityFiles {
  contrast: Record<'lh' | 'rh', Float32Array | undefined>;
  nofix: Record<'lh' | 'rh', { vertices: Float32Array; faces: Uint32Array } | undefined>;
  defects: Record<'lh' | 'rh', Float32Array | undefined>;
  /** mri/norm.mgz's values on the labels' grid. */
  norm: Float32Array | undefined;
}

/** The paths a subject folder gives the measures from. */
export const QUALITY_PATHS = {
  contrast: (hemi: 'lh' | 'rh') => `surf/${hemi}.w-g.pct.mgh`,
  nofix: (hemi: 'lh' | 'rh') => `surf/${hemi}.orig.nofix`,
  defects: (hemi: 'lh' | 'rh') => `surf/${hemi}.defect_labels`,
  norm: 'mri/norm.mgz',
} as const;

/**
 * The quality of a FreeSurfer subject: the contrast read from ?h.w-g.pct.mgh, the topology from
 * ?h.orig.nofix and ?h.defect_labels; mri_cnr on orig.mgz and wm-anat-snr on norm.mgz computed, since
 * recon-all runs neither.
 */
export function subjectQuality({
  files,
  dims,
  codes,
  orig,
  surfaces,
  anatomy,
}: {
  files: QualityFiles;
  /** The conformed grid's voxels per axis, which the labels, orig.mgz and norm.mgz share. */
  dims: Dims;
  /** aparc+aseg's codes as the folder gives them. */
  codes: ArrayLike<number>;
  /** mri/orig.mgz's values. */
  orig: ArrayLike<number>;
  surfaces: TopoFitSurfaces;
  anatomy: ScanAnatomy;
}): ScanQuality {
  const missing = (path: string) => ({ missing: path });
  const firstMissing = <T>(read: Record<'lh' | 'rh', T | undefined>) =>
    (['lh', 'rh'] as const).find((hemi) => read[hemi] === undefined) ?? null;
  const count = (hemi: 'lh' | 'rh') => surfaces[hemi].white.length / 3;
  const contrastMissing = firstMissing(files.contrast);
  const nofixMissing = firstMissing(files.nofix);
  const defectsMissing = firstMissing(files.defects);
  return {
    contrast:
      contrastMissing !== null
        ? missing(QUALITY_PATHS.contrast(contrastMissing))
        : contrastByRegion(
            bySide((_, hemi) => {
              const values = files.contrast[hemi]!;
              if (values.length !== count(hemi))
                throw new Error(`${QUALITY_PATHS.contrast(hemi)} does not hold a value per vertex`);
              return values;
            }),
            anatomy,
          ),
    cnr: bySide((_, hemi) => cnrDecimals(contrastToNoise(orig, dims, surfaces[hemi]))),
    wm_snr:
      files.norm === undefined
        ? missing(QUALITY_PATHS.norm)
        : snrDecimals(whiteMatterSnr(codes, files.norm, dims)),
    euler:
      nofixMissing !== null
        ? missing(QUALITY_PATHS.nofix(nofixMissing))
        : bySide((_, hemi) => eulerNumber(files.nofix[hemi]!)),
    defects:
      defectsMissing !== null
        ? missing(QUALITY_PATHS.defects(defectsMissing))
        : nofixMissing !== null
          ? missing(QUALITY_PATHS.nofix(nofixMissing))
          : bySide((_, hemi) => {
              const labels = files.defects[hemi]!;
              if (labels.length !== files.nofix[hemi]!.vertices.length / 3)
                throw new Error(`${QUALITY_PATHS.defects(hemi)} does not hold a value per vertex`);
              return defectCount(labels);
            }),
  };
}

const cnrDecimals = ({ gray_white, gray_csf }: { gray_white: number; gray_csf: number }) => ({
  gray_white: decimals(gray_white, 6),
  gray_csf: decimals(gray_csf, 6),
});

const snrDecimals = ({ snr, mean, sd, voxels }: ReturnType<typeof whiteMatterSnr>) => ({
  snr: decimals(snr, 6),
  mean: decimals(mean, 6),
  sd: decimals(sd, 6),
  voxels,
});
