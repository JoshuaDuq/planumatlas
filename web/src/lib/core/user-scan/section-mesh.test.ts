import { describe, expect, it } from 'vitest';
import { sectionMesh } from './section-mesh.ts';

describe('sectionMesh', () => {
  // Two triangles: one rising through z = 0, one lying across it with an edge in the plane.
  // prettier-ignore
  const positions = Float32Array.of(
    0, 0, -1, 4, 0, 3, 0, 4, 3,
    10, 0, 0, 14, 0, 0, 10, 4, -2,
  );
  const faces = Uint32Array.of(0, 1, 2, 3, 4, 5);

  it('cuts each edge that leaves the corner alone on its side, where it meets the plane', () => {
    // The first corner is alone below; both edges from it cross a quarter of the way along.
    expect(sectionMesh(positions, faces, 2, 0, [0])).toEqual([1, 0, 0, 0, 1, 0]);
  });

  it('counts a corner on the plane as above it, so an edge in the plane is drawn once', () => {
    expect(sectionMesh(positions, faces, 2, 0, [1])).toEqual([10, 0, 0, 14, 0, 0]);
    // Raised past the edge, the triangle lies wholly below.
    expect(sectionMesh(positions, faces, 2, 1e-6, [1])).toEqual([]);
  });

  it('searches only the triangles it is given, and every one without them', () => {
    expect(sectionMesh(positions, faces, 2, 0)).toHaveLength(12);
    expect(sectionMesh(positions, faces, 2, 0, [])).toEqual([]);
    expect(sectionMesh(positions, faces, 2, 5)).toEqual([]);
  });
});
