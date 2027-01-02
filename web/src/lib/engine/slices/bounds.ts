import { Box3 } from 'three';
import type { Vector3 } from 'three';
import type { CutModel } from '../tissues/gpu-sections.ts';
import { rasToWorld, worldToRas } from './coordinates.ts';
import type { Ras } from './coordinates.ts';
import { worldBounds } from './region-at.ts';

/** The least and the greatest corner of a box, in RAS millimetres. */
export type Bounds = [[number, number, number], [number, number, number]];

/** What a box spans along a plane's normal. */
export function projectBounds(bounds: Bounds, normal: Vector3): [number, number] {
  const [min, max] = bounds;
  const corners = [
    [min[0], min[1], min[2]],
    [min[0], min[1], max[2]],
    [min[0], max[1], min[2]],
    [min[0], max[1], max[2]],
    [max[0], min[1], min[2]],
    [max[0], min[1], max[2]],
    [max[0], max[1], min[2]],
    [max[0], max[1], max[2]],
  ] as const;
  const projections = corners.map(([x, y, z]) => x * normal.x + y * normal.y + z * normal.z);
  return [Math.min(...projections), Math.max(...projections)];
}

/** The brain's box, with the shown cord's, in whole millimetres; null while no surface is loaded. */
export function anatomyBounds(model: CutModel): Bounds | null {
  const layers = model.manifest.supplemental_layers ?? [];
  const cord = model.state.spinalCordVisible && layers.find(({ id }) => id === 'pam50');
  const box = new Box3();
  for (const [id, { meshes }] of model.layers) {
    if (layers.some((layer) => layer.id === id)) continue;
    for (const mesh of meshes) box.union(worldBounds(mesh));
  }
  if (box.isEmpty()) return null;
  if (cord) {
    for (const corner of cord.bounds_ras_mm ?? []) box.expandByPoint(rasToWorld(corner as Ras));
  }
  // The z axis turns over between the two frames, so each end is read from both corners.
  const [a, b] = [worldToRas(box.min), worldToRas(box.max)];
  const end = (pick: (...values: number[]) => number, round: (value: number) => number) =>
    a.map((value, axis) => round(pick(value, b[axis]!))) as [number, number, number];
  return [end(Math.min, Math.floor), end(Math.max, Math.ceil)];
}
