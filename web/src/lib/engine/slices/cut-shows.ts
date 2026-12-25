import { Vector3 } from 'three';
import type { Mesh } from 'three';
import { anatomicalMatrixWorld } from '../model/explode.ts';
import { SIGHT_SHOWN } from '../sight.ts';
import { worldToRas } from './coordinates.ts';
import type { Frame, Ras } from './coordinates.ts';
import type { Volume } from './volume.ts';

/** Whether a plane has more than a sliver of these points on each side of it. */
export function planeDivides(points: Iterable<Ras>, { center, normal }: Frame): boolean {
  const offset = center.dot(normal);
  let [total, beyond] = [0, 0];
  for (const [r, a, s] of points) {
    total += 1;
    if (r * normal.x + a * normal.y + s * normal.z > offset) beyond += 1;
  }
  return total > 0 && Math.min(beyond, total - beyond) >= total * SIGHT_SHOWN;
}

function* verticesOf(meshes: readonly Mesh[]): Generator<Ras> {
  const point = new Vector3();
  for (const mesh of meshes) {
    const position = mesh.geometry.attributes['position']!;
    const matrix = anatomicalMatrixWorld(mesh);
    for (let i = 0; i < position.count; i++)
      yield worldToRas(point.fromBufferAttribute(position, i).applyMatrix4(matrix));
  }
}

/** Whether a cut shows a region: by its drawn surface, or by its label where only cuts draw it. */
export function cutShows(
  frame: Frame,
  meshes: readonly Mesh[],
  labels: { volume: Volume; code: number } | null,
): boolean {
  if (meshes.length) return planeDivides(verticesOf(meshes), frame);
  return labels !== null && planeDivides(labels.volume.labelCentres(labels.code), frame);
}
