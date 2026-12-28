import type { Catalogue } from './regions.ts';
import { type Plane, PLANES } from './section.ts';

/** Streamlines in the scan's R, A, S millimetres; `starts` counts points, the end included. */
export interface Tract {
  points: Float32Array;
  starts: Uint32Array;
}

/** Points are whole steps, each written as its distance from the one before. */
export const TRACT_STEP_MM = 0.2;

/** Reads dist/tracts.gz, inflated: for each tract its point counts, then all R, all A, all S. */
export function readTracts(bytes: ArrayBuffer, tracts: Catalogue['tracts']) {
  const words = new Int16Array(bytes);
  let word = 0;
  return new Map(
    tracts.map(({ id, lines, points: count }): [string, Tract] => {
      const starts = new Uint32Array(lines + 1);
      for (let line = 0; line < lines; line++) starts[line + 1] = starts[line]! + words[word++]!;
      const points = new Float32Array(count * 3);
      for (const axis of [0, 1, 2]) {
        let step = 0;
        for (let point = 0; point < count; point++) {
          step += words[word++]!;
          points[point * 3 + axis] = step * TRACT_STEP_MM;
        }
      }
      return [id, { points, starts }];
    }),
  );
}

/** The colour of a direction in R, A, S: red left–right, green front–back, blue up–down. */
export function colorOf(direction: number[]): [number, number, number] {
  const length = Math.hypot(...direction);
  return direction.map((step) => Math.abs(step) / length) as [number, number, number];
}

/** Where a streamline crosses the plane, in picture millimetres, and the way it runs there. */
export interface Pass {
  x: number;
  y: number;
  direction: number[];
}
export function passes({ points, starts }: Tract, plane: Plane, at: number) {
  const { normal, across, up } = PLANES[plane];
  const found: Pass[] = [];
  for (let line = 0; line + 1 < starts.length; line++) {
    for (let point = starts[line]!; point + 1 < starts[line + 1]!; point++) {
      const a = points[point * 3 + normal]! - at;
      const b = points[point * 3 + 3 + normal]! - at;
      if (a >= 0 === b >= 0) continue;
      const direction = [0, 1, 2].map(
        (axis) => points[point * 3 + 3 + axis]! - points[point * 3 + axis]!,
      );
      const along = (axis: number) => points[point * 3 + axis]! + (a / (a - b)) * direction[axis]!;
      found.push({ x: across[1] * along(across[0]), y: up[1] * along(up[0]), direction });
    }
  }
  return found;
}
