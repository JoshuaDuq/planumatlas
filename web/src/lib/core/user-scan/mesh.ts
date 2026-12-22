// Port of brain_model/surfaces/geometry.py extract_structure + smooth_display:
// marching cubes at 0.5 on each label's padded mask, Taubin smoothing with the
// displacement clamped, then pulled back around any voxel centre it crossed.
import { edgeTable, triTable } from 'three/addons/objects/MarchingCubes.js';

/** config/model.yaml structures.smoothing; voxel units, for a grid of 1 mm voxels. */
export const SMOOTHING = { iterations: 16, maximumDisplacement: 0.6 } as const;

/** How a level's structures are meshed from their labels. */
export const DISPLAY_GEOMETRY = {
  method:
    'Marching cubes, then bounded Taubin smoothing that moves no voxel centre across the surface',
  iterations: SMOOTHING.iterations,
  maximum_displacement_mm: SMOOTHING.maximumDisplacement,
  source_volumes_unchanged: true,
};

const PULLBACK_STEPS = 12;
// The farthest vertex of a cube touching a voxel centre is 1.5 away.
const PULLBACK_RADIUS = 1.75;
// Rays run a hair off the lattice, where marching-cubes vertices sit.
const RAY_OFFSET = [1.3e-4, 2.7e-4] as const;

const CORNERS = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
] as const;
// Bourke's edge order: [corner offset x, y, z, axis].
const EDGES = [
  [0, 0, 0, 0],
  [1, 0, 0, 1],
  [0, 1, 0, 0],
  [0, 0, 0, 1],
  [0, 0, 1, 0],
  [1, 0, 1, 1],
  [0, 1, 1, 0],
  [0, 0, 1, 1],
  [0, 0, 0, 2],
  [1, 0, 0, 2],
  [1, 1, 0, 2],
  [0, 1, 0, 2],
] as const;

export type Dims = readonly [number, number, number];

export interface LabelMesh {
  label: number;
  /** Voxel coordinates. */
  positions: Float32Array;
  index: Uint32Array;
}

export interface Box {
  lower: [number, number, number];
  upper: [number, number, number];
}

/** Each label's inclusive voxel bounds, found in one pass. */
export function labelBoxes(labels: ArrayLike<number>, [nx, ny, nz]: Dims): Map<number, Box> {
  const boxes = new Map<number, Box>();
  let i = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++, i++) {
        const label = labels[i]!;
        if (!label) continue;
        const box = boxes.get(label);
        if (!box) {
          boxes.set(label, { lower: [x, y, z], upper: [x, y, z] });
          continue;
        }
        if (x < box.lower[0]) box.lower[0] = x;
        if (x > box.upper[0]) box.upper[0] = x;
        if (y < box.lower[1]) box.lower[1] = y;
        if (y > box.upper[1]) box.upper[1] = y;
        if (z > box.upper[2]) box.upper[2] = z;
      }
  return boxes;
}

/** Three voxels of margin hold the 0.5 surface plus its 0.6 displacement. */
const CROP_MARGIN = 3;

/** The union of boxes. */
export function boxOf(boxes: Iterable<Box | undefined>): Box | undefined {
  let union: Box | undefined;
  for (const box of boxes) {
    if (!box) continue;
    if (!union) union = { lower: [...box.lower], upper: [...box.upper] };
    else
      for (let a = 0; a < 3; a++) {
        union.lower[a] = Math.min(union.lower[a]!, box.lower[a]!);
        union.upper[a] = Math.max(union.upper[a]!, box.upper[a]!);
      }
  }
  return union;
}

/** A crop of the voxels whose label `inside` holds, with CROP_MARGIN voxels on every side; outside the volume is empty. */
export function crop(
  labels: ArrayLike<number>,
  dims: Dims,
  inside: (label: number) => boolean,
  box: Box,
) {
  const origin = box.lower.map((v) => v - CROP_MARGIN) as [number, number, number];
  const size = box.upper.map((v, a) => v - box.lower[a]! + 1 + 2 * CROP_MARGIN) as [
    number,
    number,
    number,
  ];
  const mask = new Uint8Array(size[0] * size[1] * size[2]);
  for (let k = 0; k < size[2]; k++) {
    const z = origin[2] + k;
    if (z < 0 || z >= dims[2]) continue;
    for (let j = 0; j < size[1]; j++) {
      const y = origin[1] + j;
      if (y < 0 || y >= dims[1]) continue;
      const row = dims[0] * (y + dims[1] * z);
      const out = size[0] * (j + size[1] * k);
      for (let i = 0; i < size[0]; i++) {
        const x = origin[0] + i;
        if (x >= 0 && x < dims[0] && inside(labels[row + x]!)) mask[out + i] = 1;
      }
    }
  }
  return { mask, origin, size };
}

/** Marching cubes at 0.5 on a padded mask: edge-midpoint vertices, shared between faces. */
export function march(mask: Uint8Array, [nx, ny, nz]: Dims) {
  const edgeVertex = new Int32Array(mask.length * 3).fill(-1);
  const positions: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let cube = 0;
        for (let c = 0; c < 8; c++) {
          const [dx, dy, dz] = CORNERS[c]!;
          if (!mask[i + dx + nx * (j + dy + ny * (k + dz))]) cube |= 1 << c;
        }
        if (!edgeTable[cube]) continue;
        for (let t = cube * 16; triTable[t] !== -1; t++) {
          const [dx, dy, dz, axis] = EDGES[triTable[t]!]!;
          const edge = (i + dx + nx * (j + dy + ny * (k + dz))) * 3 + axis;
          if (edgeVertex[edge]! < 0) {
            edgeVertex[edge] = positions.length / 3;
            positions.push(
              i + dx + (axis === 0 ? 0.5 : 0),
              j + dy + (axis === 1 ? 0.5 : 0),
              k + dz + (axis === 2 ? 0.5 : 0),
            );
          }
          index.push(edgeVertex[edge]!);
        }
      }
  return { positions: new Float32Array(positions), index: new Uint32Array(index) };
}

/** Each vertex's unique neighbours, as offsets into one array. */
function neighbours(index: Uint32Array, count: number) {
  const offsets = new Uint32Array(count + 1);
  for (let f = 0; f < index.length; f++) offsets[index[f]! + 1]! += 2;
  for (let v = 0; v < count; v++) offsets[v + 1]! += offsets[v]!;
  const fill = offsets.slice(0, count);
  const all = new Uint32Array(offsets[count]!);
  for (let f = 0; f < index.length; f += 3) {
    const a = index[f]!,
      b = index[f + 1]!,
      c = index[f + 2]!;
    all[fill[a]!++] = b;
    all[fill[a]!++] = c;
    all[fill[b]!++] = a;
    all[fill[b]!++] = c;
    all[fill[c]!++] = a;
    all[fill[c]!++] = b;
  }
  const unique = new Uint32Array(count + 1);
  let n = 0;
  for (let v = 0; v < count; v++) {
    const list = all.subarray(offsets[v]!, offsets[v + 1]!).sort();
    for (let e = 0; e < list.length; e++)
      if (e === 0 || list[e] !== list[e - 1]) all[n++] = list[e]!;
    unique[v + 1] = n;
  }
  return { offsets: unique, list: all.subarray(0, n) };
}

/** trimesh.smoothing.filter_taubin with equal neighbour weights. */
export function taubin(positions: Float32Array, index: Uint32Array, iterations: number) {
  const { offsets, list } = neighbours(index, positions.length / 3);
  const out = positions.slice();
  const mean = new Float32Array(positions.length);
  for (let it = 0; it < iterations; it++) {
    for (let v = 0; v < offsets.length - 1; v++) {
      let x = 0,
        y = 0,
        z = 0;
      for (let e = offsets[v]!; e < offsets[v + 1]!; e++) {
        const u = list[e]! * 3;
        x += out[u]!;
        y += out[u + 1]!;
        z += out[u + 2]!;
      }
      const w = 1 / (offsets[v + 1]! - offsets[v]!);
      mean[v * 3] = x * w;
      mean[v * 3 + 1] = y * w;
      mean[v * 3 + 2] = z * w;
    }
    const step = it % 2 === 0 ? 0.5 : -0.53;
    for (let q = 0; q < out.length; q++) out[q]! += step * (mean[q]! - out[q]!);
  }
  return out;
}

/**
 * Local voxel indices whose centre the closed surface puts on the wrong side
 * of `mask`, by ray parity along x (geometry.py misclassified_voxels).
 */
export function misclassifiedVoxels(
  positions: Float32Array,
  index: Uint32Array,
  mask: Uint8Array,
  [nx, ny, nz]: Dims,
): number[] {
  const crossings = new Int32Array((nx + 1) * ny * nz);
  const [oy, oz] = RAY_OFFSET;
  for (let f = 0; f < index.length; f += 3) {
    const a = index[f]! * 3,
      b = index[f + 1]! * 3,
      c = index[f + 2]! * 3;
    const x0 = positions[a]!,
      y0 = positions[a + 1]!,
      z0 = positions[a + 2]!;
    const x1 = positions[b]!,
      y1 = positions[b + 1]!,
      z1 = positions[b + 2]!;
    const x2 = positions[c]!,
      y2 = positions[c + 1]!,
      z2 = positions[c + 2]!;
    const area = (y1 - y0) * (z2 - z0) - (y2 - y0) * (z1 - z0);
    if (area === 0) continue;
    const j0 = Math.max(Math.ceil(Math.min(y0, y1, y2) - oy), 0);
    const j1 = Math.min(Math.floor(Math.max(y0, y1, y2) - oy), ny - 1);
    const k0 = Math.max(Math.ceil(Math.min(z0, z1, z2) - oz), 0);
    const k1 = Math.min(Math.floor(Math.max(z0, z1, z2) - oz), nz - 1);
    for (let k = k0; k <= k1; k++) {
      const pz = k + oz;
      for (let j = j0; j <= j1; j++) {
        const py = j + oy;
        const u = ((y1 - py) * (z2 - pz) - (y2 - py) * (z1 - pz)) / area;
        const v = ((y2 - py) * (z0 - pz) - (y0 - py) * (z2 - pz)) / area;
        const w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        const x = Math.ceil(u * x0 + v * x1 + w * x2);
        if (x < 0 || x > nx) throw new Error('A surface crossing falls outside its crop');
        crossings[(k * ny + j) * (nx + 1) + x]!++;
      }
    }
  }
  const wrong: number[] = [];
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++) {
      const row = (k * ny + j) * (nx + 1);
      let parity = 0;
      for (let i = 0; i < nx; i++) {
        parity ^= crossings[row + i]! & 1;
        if (parity !== mask[i + nx * (j + ny * k)]) wrong.push(i + nx * (j + ny * k));
      }
    }
  return wrong;
}

/** Source vertices within `radius` of each crossed voxel centre, via a 1-voxel bucket grid. */
function verticesNear(source: Float32Array, centres: number[], [nx, ny]: Dims, radius: number) {
  const buckets = new Map<number, number[]>();
  const key = (x: number, y: number, z: number) => (z * 4096 + y) * 4096 + x;
  for (let v = 0; v < source.length / 3; v++) {
    const k = key(
      Math.round(source[v * 3]!),
      Math.round(source[v * 3 + 1]!),
      Math.round(source[v * 3 + 2]!),
    );
    const list = buckets.get(k);
    if (list) list.push(v);
    else buckets.set(k, [v]);
  }
  const near = new Set<number>();
  const reach = Math.ceil(radius);
  for (const c of centres) {
    const x = c % nx,
      y = Math.floor(c / nx) % ny,
      z = Math.floor(c / (nx * ny));
    for (let dz = -reach; dz <= reach; dz++)
      for (let dy = -reach; dy <= reach; dy++)
        for (let dx = -reach; dx <= reach; dx++)
          for (const v of buckets.get(key(x + dx, y + dy, z + dz)) ?? []) {
            const ex = source[v * 3]! - x,
              ey = source[v * 3 + 1]! - y,
              ez = source[v * 3 + 2]! - z;
            if (ex * ex + ey * ey + ez * ez <= radius * radius) near.add(v);
          }
  }
  return near;
}

/** Taubin-smoothed surface across which no voxel centre of `mask` moves; the cap is in voxels. */
export function smoothDisplay(
  source: Float32Array,
  index: Uint32Array,
  mask: Uint8Array,
  size: Dims,
  maximumDisplacement: number = SMOOTHING.maximumDisplacement,
) {
  const smoothed = taubin(source, index, SMOOTHING.iterations);
  const displacement = new Float32Array(source.length);
  for (let v = 0; v < source.length; v += 3) {
    const dx = smoothed[v]! - source[v]!,
      dy = smoothed[v + 1]! - source[v + 1]!,
      dz = smoothed[v + 2]! - source[v + 2]!;
    const length = Math.hypot(dx, dy, dz);
    const scale = length > maximumDisplacement ? maximumDisplacement / length : 1;
    displacement[v] = dx * scale;
    displacement[v + 1] = dy * scale;
    displacement[v + 2] = dz * scale;
  }
  const moved = new Float32Array(source.length);
  for (let step = 0; ; step++) {
    for (let q = 0; q < moved.length; q++) moved[q] = source[q]! + displacement[q]!;
    const crossed = misclassifiedVoxels(moved, index, mask, size);
    if (!crossed.length) return moved;
    if (step === PULLBACK_STEPS)
      throw new Error('Display smoothing moved the surface across a voxel centre');
    for (const v of verticesNear(source, crossed, size, PULLBACK_RADIUS)) {
      displacement[v * 3]! *= 0.5;
      displacement[v * 3 + 1]! *= 0.5;
      displacement[v * 3 + 2]! *= 0.5;
    }
  }
}

/** One smoothed closed surface per label present, in voxel coordinates of the whole volume. */
export function meshLabels(
  labels: ArrayLike<number>,
  dims: Dims,
  wanted: Iterable<number>,
  maximumDisplacement?: number,
): LabelMesh[] {
  const boxes = labelBoxes(labels, dims);
  const meshes: LabelMesh[] = [];
  for (const label of wanted) {
    const box = boxes.get(label);
    if (!box) continue;
    const { mask, origin, size } = crop(labels, dims, (value) => value === label, box);
    const raw = march(mask, size);
    const positions = smoothDisplay(raw.positions, raw.index, mask, size, maximumDisplacement);
    for (let q = 0; q < positions.length; q++) positions[q]! += origin[q % 3]!;
    meshes.push({ label, positions, index: raw.index });
  }
  return meshes;
}
