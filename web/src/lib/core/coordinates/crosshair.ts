import type { Vec3 } from '../../types/index.ts';

/**
 * The crosshair for a plane with this normal through a point, clamped to the cut's range: the point
 * itself unless clamped, so the linked MRI opens on it.
 */
export function crosshairThrough(
  point: Vec3,
  normal: Vec3,
  [minimum, maximum]: readonly [number, number],
): Vec3 {
  const offset = point[0] * normal[0] + point[1] * normal[1] + point[2] * normal[2];
  if (![offset, minimum, maximum].every(Number.isFinite)) {
    throw new Error('A cut through a point needs finite coordinates and a finite range.');
  }
  const shift = Math.min(maximum, Math.max(minimum, offset)) - offset;
  return [point[0] + shift * normal[0], point[1] + shift * normal[1], point[2] + shift * normal[2]];
}
