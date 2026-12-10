import { describe, expect, it } from 'vitest';
import {
  displayRange,
  meanThickness,
  regionThickness,
  thicknessByte,
  THICKNESS_ENCODING,
  vertexThickness,
} from './thickness.ts';

describe('vertexThickness', () => {
  // Two flat sheets 2.5 mm apart on a 1 mm lattice. Each vertex's pial position is shifted 3 mm
  // along the sheet, so its own white-to-pial distance is 3.9 mm.
  const lattice = (z: number, shift: number) =>
    Float32Array.from(
      Array.from({ length: 100 }, (_, n) => [(n % 10) + shift, Math.floor(n / 10), z]).flat(),
    );
  const white = lattice(0, 0);
  const pial = lattice(2.5, 3);

  it('is the distance to the nearest vertex of the other surface, not to the vertex’s own', () => {
    const thickness = vertexThickness(white, pial);
    // Vertex 5, at x = 5: a pial vertex lies straight above it, and a white one straight below its pial position.
    expect(thickness[5]).toBeCloseTo(2.5, 6);
    expect(Math.hypot(pial[15]! - white[15]!, pial[17]! - white[17]!)).toBeCloseTo(3.905, 3);
  });

  it('averages the two directions where they differ', () => {
    // Vertex 0, at x = 0: the nearest pial vertex is at x = 3 (3.905 mm), and its pial position has a white vertex straight below (2.5 mm).
    expect(vertexThickness(white, pial)[0]).toBeCloseTo((Math.hypot(3, 2.5) + 2.5) / 2, 5);
  });
});

describe('vertexThickness, where the surfaces lie far apart', () => {
  it('stops at FreeSurfer’s 5 mm', () => {
    const sheet = (z: number) =>
      Float32Array.from(Array.from({ length: 25 }, (_, n) => [n % 5, Math.floor(n / 5), z]).flat());
    expect(THICKNESS_ENCODING.maximum_mm).toBe(5);
    expect([...new Set(vertexThickness(sheet(0), sheet(4.5)))]).toEqual([4.5]);
    expect([...new Set(vertexThickness(sheet(0), sheet(6.5)))]).toEqual([5]);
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
