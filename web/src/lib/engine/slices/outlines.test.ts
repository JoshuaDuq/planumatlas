import { BufferAttribute, BufferGeometry, Mesh, SphereGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { sectionMesh } from '../../core/user-scan/section-mesh.ts';
import type { PlaneFrame } from '../../types/index.ts';
import { envelopeOutlines } from './outlines.ts';

/** An envelope as a GLB holds it: world metres, x right, y superior, z posterior. */
function envelope(boundary: string, ras: readonly number[], index: readonly number[]): Mesh {
  const world = new Float32Array(ras.length);
  for (let p = 0; p < ras.length; p += 3) {
    world[p] = ras[p]! / 1000;
    world[p + 1] = ras[p + 2]! / 1000;
    world[p + 2] = -ras[p + 1]! / 1000;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(world, 3));
  geometry.setIndex([...index]);
  const mesh = new Mesh(geometry);
  mesh.userData = { hemisphere: 'left', boundary };
  return mesh;
}

const axial = (level: number, u: PlaneFrame['u'] = [1, 0, 0]): PlaneFrame => ({
  center: [0, 0, level],
  normal: [0, 0, 1],
  u,
  v: [0, 1, 0],
  edges: [],
});

describe('envelopeOutlines', () => {
  // In surface RAS: one corner below z = 0 and two above, so both edges from it cross half-way.
  const triangle = [0, 10, -10, 20, 10, 10, 0, 30, 10];

  it('cuts each surface where it crosses the plane, in millimetres across and up it', () => {
    const outlines = envelopeOutlines([
      envelope('white', triangle, [0, 1, 2]),
      envelope(
        'pial',
        triangle.map((value) => value * 2),
        [0, 1, 2],
      ),
    ]);
    const { white, pial } = outlines(axial(0));
    expect([...white]).toEqual([10, 10, 0, 20]);
    expect([...pial]).toEqual([20, 20, 0, 40]);
    // Seen from below, across runs the other way; from a centre above, the ends sit lower.
    expect([...outlines(axial(0, [-1, 0, 0])).white]).toEqual([-10, 10, 0, 20]);
    expect(outlines({ ...axial(5), center: [0, 4, 5] }).white).toHaveLength(4);
  });

  it('places a mesh where the anatomy places it', () => {
    const moved = envelope('white', triangle, [0, 1, 2]);
    moved.position.set(0.005, 0, 0);
    expect([...envelopeOutlines([moved])(axial(0)).white]).toEqual([15, 10, 5, 20]);
  });

  it('finds what a search of every triangle finds, at any level', () => {
    const sphere = new SphereGeometry(60, 96, 48);
    // Displaced, so slabs hold triangles of every size and corners fall on whole millimetres.
    const ras = Array.from(sphere.getAttribute('position').array as Float32Array, (value, n) =>
      n % 7 === 0 ? Math.round(value) : value + 3 * Math.sin(n * 12.9898),
    );
    const index = [...sphere.getIndex()!.array];
    const outlines = envelopeOutlines([envelope('pial', ras, index)]);
    const positions = Float32Array.from(ras, (value) => Math.fround(value / 1000) * 1000);
    const levels = [-58, -40, -12.5, -1, 0, 0.25, 7, 31.999, 32, 48.75, 58];
    for (const level of levels) {
      const every = sectionMesh(positions, index, 2, level);
      const across = every.filter((_, n) => n % 3 === 0);
      const up = every.filter((_, n) => n % 3 === 1);
      // Signed zeros aside: −0 and 0 are one place.
      const expected = across
        .flatMap((value, n) => [value, up[n]!])
        .map((value) => Math.fround(value) + 0);
      const found = [...outlines(axial(level)).pial].map((value) => value + 0);
      expect(found.length).toBeGreaterThan(0);
      expect(found).toEqual(expected);
    }
  });

  it('cuts only sagittal, coronal and axial planes, and only white and pial envelopes', () => {
    const outlines = envelopeOutlines([envelope('white', triangle, [0, 1, 2])]);
    const oblique = { ...axial(0), normal: [0, Math.SQRT1_2, Math.SQRT1_2] as const };
    expect(() => outlines(oblique)).toThrow(RangeError);
    expect(() => envelopeOutlines([envelope('ribbon', triangle, [0, 1, 2])])).toThrow(
      'An envelope is neither white nor pial: ribbon.',
    );
  });
});
