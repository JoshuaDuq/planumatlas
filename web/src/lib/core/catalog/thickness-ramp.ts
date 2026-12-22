// The stage key draws the thickness ramp before anything else of the thickness has loaded.
import type { CorticalThickness, Rgb } from '../../types/index.ts';

/**
 * matplotlib's viridis from 0.2 to 1, nine even stops: lightness rises from L* 32 to 91, so the thinnest
 * cortex stays legible on the dark stage, where viridis's own near-black start would sink.
 */
export const THICKNESS_RAMP: readonly Rgb[] = [
  [65, 68, 135],
  [52, 95, 141],
  [42, 120, 142],
  [33, 144, 140],
  [34, 168, 132],
  [67, 191, 113],
  [122, 209, 81],
  [188, 223, 39],
  [253, 231, 37],
];

/** The thickness a published byte stands for, in mm; null for the unmeasured. */
export function thicknessOf(code: number, { encoding }: Pick<CorticalThickness, 'encoding'>) {
  return code === encoding.unmeasured ? null : (code / encoding.levels) * encoding.maximum_mm;
}
