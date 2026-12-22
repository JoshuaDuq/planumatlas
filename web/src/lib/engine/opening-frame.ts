import { Box3, Vector3 } from 'three';
import type { Mesh } from 'three';
import type { Region } from '../types/index.ts';
import { MM_PER_M, THINNED_STRIDE } from './framing.ts';
import { rasToWorld } from './slices/coordinates.ts';

/** The height the orientation letters take at a desktop stage's top and bottom, which the first cortex is framed before. */
const OPENING_LETTERS_PX = 58;

/**
 * What the opening view will hold, known once the cortex alone is in: the cortex's own vertices, and
 * each structure of the detail level still downloading as a ball of its published volume about its
 * published centroid. The first cortex is framed on it, so the brain is drawn at the size it keeps.
 */
export function openingFrame(
  cortex: readonly Mesh[],
  structures: Iterable<Pick<Region, 'centroid_ras_mm' | 'segmentation_volume_mm3'>>,
  height: number,
): { bounds: Box3; points: number[]; fit: { horizontal: number; vertical: number } } {
  const bounds = new Box3();
  const points: number[] = [];
  const point = new Vector3();
  const hold = () => {
    bounds.expandByPoint(point);
    points.push(point.x, point.y, point.z);
  };
  for (const mesh of cortex) {
    const position = mesh.geometry.attributes['position']!;
    mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < position.count; i += THINNED_STRIDE) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      hold();
    }
  }
  for (const { centroid_ras_mm: centroid, segmentation_volume_mm3: volume } of structures) {
    if (!centroid || !volume) continue;
    const radius = Math.cbrt((3 * volume) / (4 * Math.PI)) / MM_PER_M;
    for (const axis of ['x', 'y', 'z'] as const) {
      for (const reach of [-radius, radius]) {
        point.copy(rasToWorld(centroid));
        point[axis] += reach;
        hold();
      }
    }
  }
  return { bounds, points, fit: { horizontal: 1, vertical: 1 - OPENING_LETTERS_PX / height } };
}
