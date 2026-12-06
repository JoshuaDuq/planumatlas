import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import layers from './layers.json';
import { carrySphere, FSAVERAGE_ATLASES, nearestPoints, readAtlases } from './read.ts';

// A deterministic stream in [0, 1).
function stream(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

describe('carrySphere', () => {
  it('adds each edge’s midpoint at the coarse sphere’s mean radius, after the coarse vertices', () => {
    // Radii 1, 1, 1 and 3: the mean is 1.5, unlike either edge's own.
    const coarse = Float32Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, -3, 0);
    const carried = carrySphere(coarse, Int32Array.of(0, 1, 2, 3));
    expect([...carried.subarray(0, 12)]).toEqual([...coarse]);
    // Midpoints (0.5, 0.5, 0) and (0, -1.5, 0.5), each scaled to length 1.5.
    const s = 1.5 / Math.SQRT2;
    const t = 1.5 / Math.sqrt(2.5);
    for (const [at, expected] of [
      [4, [s, s, 0]],
      [5, [0, -1.5 * t, 0.5 * t]],
    ] as const) {
      expect([...carried.subarray(at * 3, at * 3 + 3)]).toEqual(
        expected.map((v) => expect.closeTo(v, 6)),
      );
    }
  });
});

describe('nearestPoints', () => {
  it('finds the nearest target exhaustive search finds, for points inside and far outside the targets', () => {
    const next = stream(7);
    const targets = Float32Array.from({ length: 3000 }, () => (next() - 0.5) * 100);
    const points = Float32Array.from({ length: 1500 }, () => (next() - 0.5) * 300);
    const nearest = nearestPoints(points, targets, 2);
    let differ = 0;
    for (let p = 0; p < points.length / 3; p++) {
      let best = Infinity;
      let found = -1;
      for (let t = 0; t < targets.length / 3; t++) {
        const d =
          (targets[t * 3]! - points[p * 3]!) ** 2 +
          (targets[t * 3 + 1]! - points[p * 3 + 1]!) ** 2 +
          (targets[t * 3 + 2]! - points[p * 3 + 2]!) ** 2;
        if (d < best) [best, found] = [d, t];
      }
      if (nearest[p] !== found) differ++;
    }
    expect(differ).toBe(0);
  });
});

describe('readAtlases', () => {
  const read = (file: string) => readFileSync(new URL(file, import.meta.url));
  const sphere = new Float32Array(read('./sphere.bin').buffer.slice(0));
  const labels = new Int16Array(read('./labels.bin').buffer.slice(0));
  const layer = (a: number, h: number) =>
    labels.subarray((a * 2 + h) * layers.vertices, (a * 2 + h + 1) * layers.vertices);

  it('reads each hemisphere’s own layers on a sphere.reg that is fsaverage’s', () => {
    let asymmetric = 0;
    for (const [h, hemi] of (['lh', 'rh'] as const).entries()) {
      const atlases = readAtlases({ sphere, labels }, hemi, sphere);
      FSAVERAGE_ATLASES.forEach((atlas, a) => {
        const own = layer(a, h);
        expect(atlases[atlas].length).toBe(own.length);
        expect(
          atlases[atlas].filter((label, v) => label !== own[v]).length,
          `${hemi} ${atlas}`,
        ).toBe(0);
        if (h === 1 && layer(a, 0).some((label, v) => label !== layer(a, 1)[v])) asymmetric++;
      });
    }
    // Every atlas differs between hemispheres somewhere, so reading the wrong one fails.
    expect(asymmetric).toBe(FSAVERAGE_ATLASES.length);
  });
});
