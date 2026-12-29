export type Plane = 'sagittal' | 'coronal' | 'axial';

/**
 * How each plane is drawn. Axes count R, A, S; a sign of -1 puts the axis's high end at the left.
 * Coronal and axial sections are radiological: the person's right is at the left.
 */
export const PLANES: Record<
  Plane,
  { normal: number; across: [axis: number, sign: number]; up: [axis: number, sign: number] }
> = {
  sagittal: { normal: 0, across: [1, -1], up: [2, 1] },
  coronal: { normal: 1, across: [0, -1], up: [2, 1] },
  axial: { normal: 2, across: [0, -1], up: [1, 1] },
};

/**
 * The hemisphere a sagittal plane runs through, or null near the midline: the head is turned a
 * little, and its midline lies between -6 and 6 mm.
 */
export const sideAt = (at: number) => (Math.abs(at) <= 6 ? null : at < 0 ? 'left' : 'right');

/** Of the cortical solids and their cuts: 16-bit steps reach ±327 mm. */
export const STEP_MM = 0.01;

/**
 * Of what the tools answer. A conversation keeps its answers, and a page of another version may be
 * given them: raise the number with any change to `Shown`, `Section`, `STEP_MM`, the values of
 * `View` or the order of `Catalogue.parcels`.
 */
export const FORMAT = 1;

/** A section of the scan, as the view receives it. Millimetres are the scan's own R, A, S. */
export interface Section {
  plane: Plane;
  at: number;
  /** First and last pixel centres, left to right and bottom to top. */
  across: [number, number];
  up: [number, number];
  /** Grey levels, one byte each, from the top left: gzip, then base64. */
  pixels: string;
  /** The cortical region of each pixel, packed likewise: its place in `Catalogue.parcels`, from 1. */
  parcels: string;
  /** The segments of each cortical mesh asked for, in steps of `STEP_MM` as 16-bit integers. */
  cuts: Record<string, string>;
}

/**
 * Where a closed surface crosses the plane: x1, y1, x2, y2 of each segment, in picture
 * millimetres. Segments keep the inside on the same hand, so their areas add up.
 */
export function crossing(
  points: ArrayLike<number>,
  index: ArrayLike<number>,
  plane: Plane,
  at: number,
) {
  const { normal, across, up } = PLANES[plane];
  const segments: number[] = [];
  const crossed = (from: number, to: number) => {
    const a = points[from * 3 + normal]! - at;
    const t = a / (a - (points[to * 3 + normal]! - at));
    const along = (axis: number) =>
      points[from * 3 + axis]! + t * (points[to * 3 + axis]! - points[from * 3 + axis]!);
    return [across[1] * along(across[0]), up[1] * along(up[0])];
  };
  for (let i = 0; i < index.length; i += 3) {
    const a = points[index[i]! * 3 + normal]! >= at;
    const b = points[index[i + 1]! * 3 + normal]! >= at;
    const c = points[index[i + 2]! * 3 + normal]! >= at;
    if (a === b && b === c) continue;
    const corners = [index[i]!, index[i + 1]!, index[i + 2]!];
    const above = [a, b, c];
    const down = [0, 1, 2].find((k) => above[k] && !above[(k + 1) % 3])!;
    const rise = [0, 1, 2].find((k) => !above[k] && above[(k + 1) % 3])!;
    segments.push(
      ...crossed(corners[down]!, corners[(down + 1) % 3]!),
      ...crossed(corners[rise]!, corners[(rise + 1) % 3]!),
    );
  }
  return segments;
}

/** Whether these closed outlines go around a point: the turns they make about it. */
export function surrounds(segments: ArrayLike<number>, x: number, y: number) {
  let turns = 0;
  for (let i = 0; i < segments.length; i += 4) {
    const [x1, y1, x2, y2] = [segments[i]!, segments[i + 1]!, segments[i + 2]!, segments[i + 3]!];
    if (y1 <= y === y2 <= y) continue;
    if (x1 + ((y - y1) / (y2 - y1)) * (x2 - x1) > x) turns += y1 <= y ? 1 : -1;
  }
  return turns !== 0;
}

export function areaOf(segments: number[]) {
  let twice = 0;
  for (let i = 0; i < segments.length; i += 4) {
    twice += segments[i]! * segments[i + 3]! - segments[i + 2]! * segments[i + 1]!;
  }
  return Math.abs(twice / 2);
}
