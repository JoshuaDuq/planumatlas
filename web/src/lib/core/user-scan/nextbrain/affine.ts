export type Matrix = readonly (readonly number[])[];

/** The first three rows of `a` × `b`; a fourth row of `b` is never read. */
export const multiply = (a: Matrix, b: Matrix): number[][] =>
  [0, 1, 2].map((r) =>
    [0, 1, 2, 3].map(
      (c) =>
        a[r]![0]! * b[0]![c]! +
        a[r]![1]! * b[1]![c]! +
        a[r]![2]! * b[2]![c]! +
        (c === 3 ? a[r]![3]! : 0),
    ),
  );
export const apply = (m: Matrix, x: number, y: number, z: number) =>
  m.map(([a, b, c, d]) => a! * x + b! * y + c! * z + d!) as [number, number, number];
/** A grid's voxels scaled by `scale` from `origin`. */
export const scaled = (scale: number, [x, y, z]: readonly number[]): number[][] => [
  [scale, 0, 0, x!],
  [0, scale, 0, y!],
  [0, 0, scale, z!],
];
