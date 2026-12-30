import { DiffusionInputError } from '../../core/diffusion/validation.ts';
import type { DiffusionInputCode } from '../../core/diffusion/validation.ts';

/** `DiffusionInputCode` does not list this code; only `instanceof` is read downstream. */
const STREAMLINES = 'streamlines' as DiffusionInputCode;

export interface LengthSummary {
  total: number;
  shown: number;
  mean: number | null;
  min: number | null;
  max: number | null;
}

export function streamlineLengths(points: Float32Array, offsets: Uint32Array): Float64Array {
  if (
    !points?.length ||
    points.length % 3 ||
    !offsets ||
    offsets.length < 2 ||
    offsets[0] !== 0 ||
    offsets.at(-1) !== points.length / 3
  ) {
    throw new DiffusionInputError(STREAMLINES, 'Invalid streamline points or offsets.');
  }
  const lengths = new Float64Array(offsets.length - 1);
  for (let tract = 0; tract < lengths.length; tract++) {
    const start = offsets[tract]!;
    const end = offsets[tract + 1]!;
    if (!Number.isInteger(start) || !Number.isInteger(end) || end - start < 2) {
      throw new DiffusionInputError(
        STREAMLINES,
        'Each streamline must contain at least two points.',
      );
    }
    let length = 0;
    for (let point = start * 3; point < (end - 1) * 3; point += 3) {
      const segment = Math.hypot(
        points[point + 3]! - points[point]!,
        points[point + 4]! - points[point + 1]!,
        points[point + 5]! - points[point + 2]!,
      );
      if (!Number.isFinite(segment)) {
        throw new DiffusionInputError(STREAMLINES, 'Streamline coordinates must be finite.');
      }
      length += segment;
    }
    if (length === 0) {
      throw new DiffusionInputError(STREAMLINES, 'A streamline must have nonzero length.');
    }
    lengths[tract] = length;
  }
  return lengths;
}

// Direction colours are display values, as in NiiVue; three.js reads vertex colours as linear and
// encodes them to sRGB on output, so each 8-bit display level is stored as its linear value.
// 8-bit linear storage would display 73 of the 256 levels wrongly, so they stay 16-bit.
const LINEAR_LEVELS = Uint16Array.from({ length: 256 }, (_, level) => {
  const value = level / 255;
  return Math.round(65535 * (value < 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
});

export function directionColors(
  points: Float32Array,
  offsets: Uint32Array,
): Uint16Array<ArrayBuffer> {
  const colors = new Uint16Array(points.length);
  for (let line = 0; line < offsets.length - 1; line++) {
    const start = offsets[line]!;
    const end = offsets[line + 1]! - 1;
    for (let point = start; point <= end; point++) {
      const before = Math.max(start, point - 1) * 3;
      const after = Math.min(end, point + 1) * 3;
      const right = points[after]! - points[before]!;
      const anterior = points[after + 1]! - points[before + 1]!;
      const superior = points[after + 2]! - points[before + 2]!;
      const magnitude = Math.hypot(right, anterior, superior);
      if (magnitude === 0) continue;
      colors[point * 3] = LINEAR_LEVELS[Math.round((255 * Math.abs(right)) / magnitude)]!;
      colors[point * 3 + 1] = LINEAR_LEVELS[Math.round((255 * Math.abs(anterior)) / magnitude)]!;
      colors[point * 3 + 2] = LINEAR_LEVELS[Math.round((255 * Math.abs(superior)) / magnitude)]!;
    }
  }
  return colors;
}

export function summarizeLengths(lengths: Float64Array, minimum: number): LengthSummary {
  if (!Number.isFinite(minimum) || minimum < 0) throw new RangeError('Invalid minimum length.');
  let shown = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const length of lengths) {
    if (length < minimum) continue;
    shown++;
    sum += length;
    min = Math.min(min, length);
    max = Math.max(max, length);
  }
  return {
    total: lengths.length,
    shown,
    mean: shown ? sum / shown : null,
    min: shown ? min : null,
    max: shown ? max : null,
  };
}
