import type { Rgb } from '../types/index.ts';

/** Round each interpolated sRGB channel once, in byte units. */
export function rgbBytes(channel: (index: 0 | 1 | 2) => number): Rgb {
  return [Math.round(channel(0)), Math.round(channel(1)), Math.round(channel(2))];
}
