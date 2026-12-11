import { Box3, BufferAttribute } from 'three';
import type { BufferGeometry } from 'three';

/**
 * `geometry.computeBoundingBox()`, to the last bit, for plain float positions read where they lie.
 * three reads every vertex through an accessor, and the cut's solids are a million and a half
 * vertices bounded as they are made. Any other geometry, and one holding a vertex that is no number
 * (which three reports), is three's to bound.
 */
export function boundVertices(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position');
  if (
    !(position instanceof BufferAttribute) ||
    !(position.array instanceof Float32Array) ||
    position.itemSize !== 3 ||
    position.normalized ||
    position.array.length % 3 !== 0 ||
    geometry.morphAttributes['position']
  ) {
    geometry.computeBoundingBox();
    return;
  }
  const { array } = position;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (let at = 0; at < array.length; at += 3) {
    const x = array[at]!;
    const y = array[at + 1]!;
    const z = array[at + 2]!;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }
  if (Number.isNaN(minX) || Number.isNaN(minY) || Number.isNaN(minZ)) {
    geometry.computeBoundingBox();
    return;
  }
  const box = (geometry.boundingBox ??= new Box3());
  box.min.set(minX, minY, minZ);
  box.max.set(maxX, maxY, maxZ);
}
