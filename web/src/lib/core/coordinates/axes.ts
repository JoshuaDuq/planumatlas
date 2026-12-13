/** Evaluate the three spatial axes in x, y, z order, retaining the tuple type. */
export function byAxis(value: (axis: 0 | 1 | 2) => number): [number, number, number] {
  return [value(0), value(1), value(2)];
}
