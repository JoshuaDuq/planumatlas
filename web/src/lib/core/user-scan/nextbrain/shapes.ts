// The published levels' rules for a structure its own label draws badly
// (brain_model/labels/whole_shapes.py, scripts/fit_whole_shapes.py `tissue_side`).
import { surfaceRas } from '../anatomy.ts';
import { invert } from '../conform.ts';
import {
  boxOf,
  crop,
  labelBoxes,
  meshLabels,
  misclassifiedVoxels,
  SMOOTHING,
  type Box,
  type Dims,
} from '../mesh.ts';
import { apply, multiply, type Matrix } from './affine.ts';
import { SETTINGS } from './settings.ts';

/** Labels, and their voxels in the scan's conformed grid, whose voxels are 1 mm. */
export interface LabelGrid {
  labels: ArrayLike<number>;
  shape: Dims;
  toGrid: Matrix;
}

export interface TissueShape {
  /** In the conformed grid's voxels. */
  positions: Float32Array<ArrayBuffer>;
  index: Uint32Array;
  /** Surface RAS mm: the label's voxel nearest its centroid that the shape encloses. */
  anchor: [number, number, number];
}

const rule = SETTINGS.whole_shapes;
const spacingOf = ([x, y, z]: Matrix) => Math.hypot(x![0]!, y![0]!, z![0]!);
const det = ([a, b, c]: Matrix) =>
  a![0]! * (b![1]! * c![2]! - b![2]! * c![1]!) -
  a![1]! * (b![0]! * c![2]! - b![2]! * c![0]!) +
  a![2]! * (b![0]! * c![1]! - b![1]! * c![0]!);

/** The largest piece's share of a surface's area; pieces meet where exactly two faces share an edge. */
export function mainPiece(positions: Float32Array, index: Uint32Array): number {
  const faces = index.length / 3;
  const parent = Uint32Array.from({ length: faces }, (_, face) => face);
  const root = (face: number) => {
    while (parent[face] !== face) face = parent[face] = parent[parent[face]!]!;
    return face;
  };
  const vertices = positions.length / 3;
  const edges = new Map<number, number[]>();
  for (let q = 0; q < index.length; q++) {
    const [a, b] = [index[q]!, index[q % 3 === 2 ? q - 2 : q + 1]!];
    const key = Math.min(a, b) * vertices + Math.max(a, b);
    const face = Math.floor(q / 3);
    const sharing = edges.get(key);
    if (sharing) sharing.push(face);
    else edges.set(key, [face]);
  }
  for (const sharing of edges.values())
    if (sharing.length === 2) parent[root(sharing[0]!)] = root(sharing[1]!);
  const areas = new Float64Array(faces);
  let total = 0;
  for (let face = 0; face < faces; face++) {
    const [a, b, c] = [0, 1, 2].map((corner) => index[3 * face + corner]! * 3);
    const [ux, uy, uz, vx, vy, vz] = [b!, c!].flatMap((q) =>
      [0, 1, 2].map((axis) => positions[q + axis]! - positions[a! + axis]!),
    );
    const area = Math.hypot(uy! * vz! - uz! * vy!, uz! * vx! - ux! * vz!, ux! * vy! - uy! * vx!);
    areas[root(face)]! += area;
    total += area;
  }
  return areas.reduce((most, area) => Math.max(most, area), 0) / total;
}

/** The share of one label's voxel centres within the agreement distance of one of another grid's. */
function shareNear(
  of: LabelGrid & { label: number; box: Box },
  to: LabelGrid & { label: number },
): number {
  const m = multiply(invert(to.toGrid), of.toGrid);
  const spacing = spacingOf(to.toGrid);
  const reach = rule.agreement_distance_mm / spacing;
  const [nx, ny] = of.shape;
  const [mx, my, mz] = to.shape;
  let voxels = 0;
  let near = 0;
  const isNear = ([x, y, z]: readonly [number, number, number]) => {
    for (let k = Math.max(0, Math.ceil(z - reach)); k <= Math.min(mz - 1, z + reach); k++)
      for (let j = Math.max(0, Math.ceil(y - reach)); j <= Math.min(my - 1, y + reach); j++)
        for (let i = Math.max(0, Math.ceil(x - reach)); i <= Math.min(mx - 1, x + reach); i++)
          if (
            to.labels[i + mx * (j + my * k)] === to.label &&
            (x - i) ** 2 + (y - j) ** 2 + (z - k) ** 2 <= reach ** 2
          )
            return true;
    return false;
  };
  for (let k = of.box.lower[2]; k <= of.box.upper[2]; k++)
    for (let j = of.box.lower[1]; j <= of.box.upper[1]; j++)
      for (let i = of.box.lower[0]; i <= of.box.upper[0]; i++) {
        if (of.labels[i + nx * (j + ny * k)] !== of.label) continue;
        voxels++;
        if (isNear(apply(m, i, j, k))) near++;
      }
  return near / voxels;
}

function enclosedAnchor(
  { positions, index }: Pick<TissueShape, 'positions' | 'index'>,
  { labels, shape, toGrid, label, box }: LabelGrid & { label: number; box: Box },
  centroid: readonly number[],
): TissueShape['anchor'] | null {
  const m = invert(toGrid);
  const local = new Float32Array(positions.length);
  const bounds: Box = {
    lower: [Infinity, Infinity, Infinity],
    upper: [-Infinity, -Infinity, -Infinity],
  };
  for (let v = 0; v < positions.length; v += 3)
    apply(m, positions[v]!, positions[v + 1]!, positions[v + 2]!).forEach((value, axis) => {
      local[v + axis] = value;
      bounds.lower[axis] = Math.min(bounds.lower[axis]!, Math.floor(value));
      bounds.upper[axis] = Math.max(bounds.upper[axis]!, Math.ceil(value));
    });
  const { mask, origin, size } = crop(
    labels,
    shape,
    (value) => value === label,
    boxOf([box, bounds])!,
  );
  for (let q = 0; q < local.length; q++) local[q]! -= origin[q % 3]!;
  for (const voxel of misclassifiedVoxels(local, index, mask, size)) mask[voxel] = 0;
  let anchor: TissueShape['anchor'] | null = null;
  let least = Infinity;
  for (let voxel = 0; voxel < mask.length; voxel++) {
    if (!mask[voxel]) continue;
    const [x, y] = [voxel % size[0], Math.floor(voxel / size[0]) % size[1]];
    const z = Math.floor(voxel / (size[0] * size[1]));
    const point = surfaceRas(...apply(toGrid, x + origin[0], y + origin[1], z + origin[2]));
    const distance = point.reduce((sum, value, axis) => sum + (value - centroid[axis]!) ** 2, 0);
    if (distance < least) [least, anchor] = [distance, point];
  }
  return anchor;
}

function tissueShape(
  grid: LabelGrid & { label: number; box: Box },
  tissue: LabelGrid & { label: number; box: Box | undefined },
  centroid: readonly number[],
): TissueShape | null {
  if (!tissue.box) return null;
  const [mesh] = meshLabels(
    tissue.labels,
    tissue.shape,
    [tissue.label],
    SMOOTHING.maximumDisplacement / spacingOf(tissue.toGrid),
  );
  const positions = new Float32Array(mesh!.positions.length);
  for (let v = 0; v < positions.length; v += 3)
    positions.set(
      apply(
        tissue.toGrid,
        ...(mesh!.positions.subarray(v, v + 3) as unknown as [number, number, number]),
      ),
      v,
    );
  // A map that turns the axes over turns the surface inside out.
  const index =
    det(tissue.toGrid) < 0
      ? mesh!.index.map((_, q, all) => all[q % 3 ? q + (q % 3 === 1 ? 1 : -1) : q]!)
      : mesh!.index;
  if (
    mainPiece(positions, index) < rule.minimum_main_piece ||
    shareNear(grid, tissue) < rule.minimum_agreement ||
    shareNear({ ...tissue, box: tissue.box }, grid) < rule.minimum_shape_on_label
  )
    return null;
  const anchor = enclosedAnchor({ positions, index }, grid, centroid);
  return anchor && { positions, index, anchor };
}

/**
 * The shapes SuperSynth's segmentation gives the labels in `drawn` that the published levels take from
 * it. Left and right take theirs together or not at all, so that they never differ by method.
 */
export function tissueShapes(
  grid: LabelGrid,
  tissue: LabelGrid,
  drawn: ReadonlyMap<number, readonly number[]>,
  right: number,
): Map<number, TissueShape> {
  const taken = new Map<number, TissueShape>();
  const boxes = labelBoxes(grid.labels, grid.shape);
  const tissueBoxes = labelBoxes(tissue.labels, tissue.shape);
  for (const [code, pair] of Object.entries(rule.tissue_labels)) {
    const shapes = pair.flatMap((tissueLabel, side) => {
      const label = Number(code) + side * right;
      const centroid = drawn.get(label);
      if (!centroid) return [];
      const shape = tissueShape(
        { ...grid, label, box: boxes.get(label)! },
        { ...tissue, label: tissueLabel, box: tissueBoxes.get(tissueLabel) },
        centroid,
      );
      return [[label, shape] as const];
    });
    if (shapes.length === pair.length && shapes.every(([, shape]) => shape))
      for (const [label, shape] of shapes) taken.set(label, shape!);
  }
  return taken;
}
