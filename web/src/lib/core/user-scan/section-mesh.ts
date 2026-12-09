/**
 * Where a triangle mesh crosses the plane on which coordinate `axis` equals `level`: for each
 * triangle with corners on both sides, the two points where its edges meet the plane, x y z each, so
 * six numbers a segment. A corner on the plane counts as above it. `triangles` limits the search to
 * those triangles; every triangle is searched without it.
 */
export function sectionMesh(
  positions: ArrayLike<number>,
  faces: ArrayLike<number>,
  axis: 0 | 1 | 2,
  level: number,
  triangles?: ArrayLike<number>,
): number[] {
  const out: number[] = [];
  const cross = (p: number, q: number) => {
    const dp = positions[p + axis]! - level;
    const t = dp / (dp - (positions[q + axis]! - level));
    for (let c = 0; c < 3; c++)
      out.push(positions[p + c]! + t * (positions[q + c]! - positions[p + c]!));
  };
  const count = triangles ? triangles.length : faces.length / 3;
  for (let n = 0; n < count; n++) {
    const f = (triangles ? triangles[n]! : n) * 3;
    const a = faces[f]! * 3;
    const b = faces[f + 1]! * 3;
    const c = faces[f + 2]! * 3;
    const above = positions[a + axis]! >= level;
    const bove = positions[b + axis]! >= level;
    const cove = positions[c + axis]! >= level;
    if (above === bove && bove === cove) continue;
    // The corner alone on its side of the plane, and the two edges that leave it.
    if (above === bove) {
      cross(c, a);
      cross(c, b);
    } else if (above === cove) {
      cross(b, c);
      cross(b, a);
    } else {
      cross(a, b);
      cross(a, c);
    }
  }
  return out;
}
