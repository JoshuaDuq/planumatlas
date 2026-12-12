import { describe, expect, it } from 'vitest';
import {
  displayRange,
  meanThickness,
  regionThickness,
  thicknessByte,
  THICKNESS_ENCODING,
  vertexThickness,
} from './thickness.ts';

// A flat sheet of size × size vertices 1 mm apart at height z, shifted `shift` mm along x.
const lattice = (z: number, shift: number, size = 10) =>
  Float32Array.from(
    Array.from({ length: size * size }, (_, n) => [
      (n % size) + shift,
      Math.floor(n / size),
      z,
    ]).flat(),
  );
// Its triangles, wound so that the normal points +z, or −z when `down`.
const latticeFaces = (size = 10, down = false) =>
  Uint32Array.from(
    Array.from({ length: (size - 1) ** 2 }, (_, q) => {
      const v = (q % (size - 1)) + size * Math.floor(q / (size - 1));
      const faces = [v, v + 1, v + size, v + 1, v + size + 1, v + size];
      return down ? faces.map((_, k) => faces[k - (k % 3) + [0, 2, 1][k % 3]!]!) : faces;
    }).flat(),
  );
// Two sheets as one surface, the second's vertices after the first's.
const joined = (a: Float32Array, b: Float32Array) => Float32Array.from([...a, ...b]);
const joinedFaces = (a: Uint32Array, b: Uint32Array, offset: number) =>
  Uint32Array.from([...a, ...b.map((v) => v + offset)]);

describe('vertexThickness', () => {
  // Two flat sheets 2.5 mm apart on a 1 mm lattice. Each vertex's pial position is shifted 3 mm
  // along the sheet, so its own white-to-pial distance is 3.9 mm.
  const white = lattice(0, 0);
  const pial = lattice(2.5, 3);
  const faces = latticeFaces();

  it('is the distance to the nearest vertex of the other surface, not to the vertex’s own', () => {
    const thickness = vertexThickness(white, pial, faces);
    // Vertex 5, at x = 5: a pial vertex lies straight above it, and a white one straight below its pial position.
    expect(thickness[5]).toBeCloseTo(2.5, 6);
    expect(Math.hypot(pial[15]! - white[15]!, pial[17]! - white[17]!)).toBeCloseTo(3.905, 3);
  });

  it('averages the two directions where they differ', () => {
    // Vertex 0, at x = 0: the nearest pial vertex is at x = 3 (3.905 mm), and its pial position has a white vertex straight below (2.5 mm).
    expect(vertexThickness(white, pial, faces)[0]).toBeCloseTo((Math.hypot(3, 2.5) + 2.5) / 2, 5);
  });

  it('leaves out a vertex inward of the white position', () => {
    // A second sheet, 3 mm thick, under the first: its pial vertices lie 1 mm below the first's white.
    const both = vertexThickness(
      joined(lattice(0, 0), lattice(-4, 0)),
      joined(lattice(3, 0), lattice(-1, 0)),
      joinedFaces(faces, faces, 100),
    );
    expect([...new Set(both)]).toEqual([3]);
  });

  it('leaves out a vertex whose normal points the other way', () => {
    // A second sheet facing down, its pial vertices 1 mm above the first's white and its white 1 mm above the first's pial.
    const both = vertexThickness(
      joined(lattice(0, 0), lattice(4, 0)),
      joined(lattice(3, 0), lattice(1, 0)),
      joinedFaces(faces, latticeFaces(10, true), 100),
    );
    expect([...new Set(both)]).toEqual([3]);
  });

  it('refuses surfaces of different sizes', () => {
    expect(() => vertexThickness(white, pial.subarray(3), faces)).toThrow('differ in size');
  });
});

describe('vertexThickness, where the surfaces lie far apart', () => {
  const faces = latticeFaces(5);

  it('stops at FreeSurfer’s 5 mm', () => {
    expect(THICKNESS_ENCODING.maximum_mm).toBe(5);
    expect([...new Set(vertexThickness(lattice(0, 0, 5), lattice(4.5, 0, 5), faces))]).toEqual([
      4.5,
    ]);
    expect([...new Set(vertexThickness(lattice(0, 0, 5), lattice(6.5, 0, 5), faces))]).toEqual([5]);
  });

  it('stops each direction at 5 mm before the mean', () => {
    // Vertex 0: its nearest pial vertex is its own, 6.98 mm away; a white vertex lies 3.02 mm below its pial position.
    const thickness = vertexThickness(lattice(0, 0), lattice(3, 6.3), latticeFaces());
    expect(thickness[0]).toBeCloseTo((5 + Math.hypot(0.3, 3)) / 2, 5);
  });
});

describe('meanThickness', () => {
  const thickness = Float32Array.of(2, 0, 4, 3, 9);

  it('is over the measured vertices of a region alone', () => {
    const [mean, sd] = meanThickness(thickness, [0, 1, 2, 3])!;
    expect(mean).toBeCloseTo(3, 6);
    expect(sd).toBeCloseTo(Math.sqrt(2 / 3), 6);
  });

  it('is null for a region with no measured vertex', () => {
    expect(meanThickness(thickness, [1])).toBeNull();
    expect(meanThickness(thickness, [])).toBeNull();
  });
});

describe('regionThickness', () => {
  it('is the mean of a region measured on half of its vertices or more, and null below', () => {
    expect(regionThickness(Float32Array.of(0, 0, 3, 5), [0, 1, 2, 3], false)).toEqual([4, 1]);
    // An atlas's region over the hippocampus, where the segmentation labels no cortex.
    expect(regionThickness(Float32Array.of(0, 0, 0, 3), [0, 1, 2, 3], false)).toBeNull();
    expect(regionThickness(Float32Array.of(0, 0), [0, 1], false)).toBeNull();
    // A hemisphere's mean is over whatever was measured.
    expect(meanThickness(Float32Array.of(0, 0, 0, 3), [0, 1, 2, 3])).toEqual([3, 0]);
  });

  it('counts every vertex, 0 included, as aparc.stats’ ThickAvg and ThickStd, where asked', () => {
    // The SD over the count: sqrt(((0 − 3)² + (2 − 3)² + (4 − 3)² + (6 − 3)²) / 4).
    const [mean, sd] = regionThickness(Float32Array.of(0, 2, 4, 6), [0, 1, 2, 3], true)!;
    expect(mean).toBeCloseTo(3, 6);
    expect(sd).toBeCloseTo(Math.sqrt(5), 6);
    // A region mostly over the medial wall still has none.
    expect(regionThickness(Float32Array.of(0, 0, 0, 3), [0, 1, 2, 3], true)).toBeNull();
  });
});

describe('thicknessByte', () => {
  it('spreads 0 to 5 mm over 1 to 255 and keeps 0 for the unmeasured', () => {
    expect(thicknessByte(0)).toBe(THICKNESS_ENCODING.unmeasured);
    expect(thicknessByte(0.001)).toBe(1);
    expect(thicknessByte(2.5)).toBe(128);
    expect(thicknessByte(5)).toBe(255);
    expect(thicknessByte(7)).toBe(255);
  });
});

describe('displayRange', () => {
  it('spans the measured vertices’ 1st to 99th percentile, out to the half millimetre', () => {
    const field = Float32Array.from({ length: 1001 }, (_, n) => 1.2 + (n / 1000) * 2.5);
    expect(displayRange([Float32Array.of(0, 0), field])).toEqual([1, 4]);
  });

  it('fails where nothing was measured', () => {
    expect(() => displayRange([new Float32Array(3)])).toThrow('No vertex has a thickness');
  });
});
