import type { LesionSphere } from '../../types/index.ts';

export function requireRadius({ radius }: LesionSphere): void {
  if (!(Number.isFinite(radius) && radius > 0)) {
    throw new RangeError(
      `A lesion radius must be a positive number of millimetres, not ${radius}.`,
    );
  }
}
