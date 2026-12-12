import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import layers from './layers.json';
import { carrySphere, carryValues, FSAVERAGE_ATLASES, nearestPoints, readLayers } from './read.ts';

// A deterministic stream in [0, 1).
function stream(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

describe('carrySphere', () => {
  // Two triangles sharing the edge (1, 0, 0)-(0, 1, 0), in the plane z = 0.
  const mesh = {
    vertices: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0),
    faces: Uint32Array.of(0, 1, 2, 1, 3, 2),
  };
  // Radii 1, 1, 1 and 3: the mean is 1.5, unlike any vertex's own.
  const sphere = Float32Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, -3, 0);

  it('gives a point the registered position of its closest point on the surface, at the sphere’s mean radius', () => {
    const carried = carrySphere(
      // A vertex; a point above the first triangle's middle; one beyond the second's far corner.
      Float32Array.of(0, 0, 0, 0.25, 0.25, 0.4, 2, 2, -1),
      mesh,
      sphere,
    );
    // (1, 0, 0); half of vertex 0 and a quarter each of 1 and 2: (0.5, 0.25, 0.25); vertex 3.
    const t = 1.5 / Math.hypot(0.5, 0.25, 0.25);
    expect([...carried]).toEqual(
      [1.5, 0, 0, 0.5 * t, 0.25 * t, 0.25 * t, 0, -1.5, 0].map((v) => expect.closeTo(v, 6)),
    );
  });

  it('reaches a triangle its nearest vertex is a corner of, across the shared edge', () => {
    // Nearest vertex 1, closest point (0.9, 0.3, 0) inside the second triangle.
    const carried = carrySphere(Float32Array.of(0.9, 0.3, 0.1), mesh, sphere);
    // Weights 0.7, 0.2 and 0.1 on vertices 1, 3 and 2.
    const at = [0, 0.7 - 0.6, 0.1];
    const t = 1.5 / Math.hypot(...at);
    expect([...carried]).toEqual(at.map((v) => expect.closeTo(v * t, 6)));
  });
});

describe('carryValues', () => {
  // The two triangles of carrySphere's mesh, with a value at each vertex.
  const mesh = {
    vertices: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0),
    faces: Uint32Array.of(0, 1, 2, 1, 3, 2),
  };
  const values = Float32Array.of(0, 10, 20, 40);

  it('reads a vertex’s value at a vertex, and the triangle’s weighted mean at a point above it', () => {
    const carried = carryValues(
      // A vertex; above the first triangle's middle; beyond the far corner; across the shared edge.
      Float32Array.of(0, 0, 0, 0.25, 0.25, 0.4, 2, 2, -1, 0.9, 0.3, 0.1),
      mesh,
      values,
    );
    // Half of vertex 0 and a quarter each of 1 and 2; then 0.7, 0.2 and 0.1 of vertices 1, 3 and 2.
    expect([...carried]).toEqual([0, 7.5, 40, 17].map((v) => expect.closeTo(v, 5)));
  });

  it('refuses values that are not one per vertex', () => {
    expect(() => carryValues(Float32Array.of(0, 0, 0), mesh, values.subarray(1))).toThrow(
      'does not hold a value per vertex',
    );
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

  it('finds the nearest target `accept` accepts, -1 where it accepts none', () => {
    const next = stream(11);
    const targets = Float32Array.from({ length: 900 }, () => (next() - 0.5) * 100);
    const points = Float32Array.from({ length: 300 }, () => (next() - 0.5) * 100);
    // Point p accepts the targets of its own parity; point 0 accepts none.
    const accept = (p: number, t: number) => p > 0 && t % 2 === p % 2;
    const nearest = nearestPoints(points, targets, 2, accept);
    expect(nearest[0]).toBe(-1);
    let differ = 0;
    for (let p = 1; p < points.length / 3; p++) {
      let best = Infinity;
      let found = -1;
      for (let t = 0; t < targets.length / 3; t++) {
        const d =
          (targets[t * 3]! - points[p * 3]!) ** 2 +
          (targets[t * 3 + 1]! - points[p * 3 + 1]!) ** 2 +
          (targets[t * 3 + 2]! - points[p * 3 + 2]!) ** 2;
        if (d < best && accept(p, t)) [best, found] = [d, t];
      }
      if (nearest[p] !== found) differ++;
    }
    expect(differ).toBe(0);
  });
});

describe('readLayers', () => {
  const read = (file: string) => readFileSync(new URL(file, import.meta.url));
  const sphere = new Float32Array(read('./sphere.bin').buffer.slice(0));
  const labels = new Int16Array(read('./labels.bin').buffer.slice(0));
  const language = new Uint8Array(read('./language.bin').buffer.slice(0));
  const body = new Uint8Array(read('./body.bin').buffer.slice(0));
  const layer = (a: number, h: number) =>
    labels.subarray((a * 2 + h) * layers.vertices, (a * 2 + h + 1) * layers.vertices);

  it('reads each hemisphere’s own layers on a sphere.reg that is fsaverage’s', () => {
    let asymmetric = 0;
    for (const [h, hemi] of (['lh', 'rh'] as const).entries()) {
      const carried = readLayers({ sphere, labels, language, body }, hemi, sphere);
      const atlases = carried.labels;
      const own = language.subarray(h * layers.vertices, (h + 1) * layers.vertices);
      expect(carried.language.filter((byte, v) => byte !== own[v]).length, hemi).toBe(0);
      const ownBody = body.subarray(h * layers.vertices, (h + 1) * layers.vertices);
      expect(carried.body.filter((byte, v) => byte !== ownBody[v]).length, hemi).toBe(0);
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
    // So does the language atlas, whose maxima are the published 0.90 on the left and 0.80 on the right.
    const maximum = (h: number) =>
      language
        .subarray(h * layers.vertices, (h + 1) * layers.vertices)
        .reduce((a, b) => Math.max(a, b));
    expect([maximum(0), maximum(1)]).toEqual([230, 203]);
    // And the body map: the vertices the foot, the hand and the tongue win, as the build's maps give them.
    const won = (h: number) => {
      const counts = [0, 0, 0, 0];
      for (const byte of body.subarray(h * layers.vertices, (h + 1) * layers.vertices)) {
        counts[byte & 3]!++;
        // A part wins only where its own z reaches the floor, and some part wins wherever one does.
        expect(byte & 3 ? (byte >> (1 + (byte & 3))) & 1 : byte).toBe(byte & 3 ? 1 : 0);
      }
      return counts.slice(1);
    };
    expect([won(0), won(1)]).toEqual([
      [11429, 5096, 7634],
      [13632, 4989, 7276],
    ]);
  });
});
