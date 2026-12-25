import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  angleWeightedNormals,
  castOpenness,
  castSurfaces,
  checkCast,
  occlusionOf,
  sphereDirections,
  type OcclusionJob,
  type OcclusionReply,
  type OcclusionSurface,
} from './occlusion.ts';
import { octahedron, roofedFloor, stubOcclusionWorkers } from './occlusion-test-support.ts';
import { ScanError } from './scan-error.ts';

const CDMD = { radius_mm: 10, direction_count: 256 };

describe('the directions of a cast', () => {
  it('are a Fibonacci lattice: evenly stepped in height, a golden angle apart, of unit length', () => {
    const directions = sphereDirections(4);
    expect([...directions].filter((_, k) => k % 3 === 2)).toEqual([0.75, 0.25, -0.25, -0.75]);
    for (let d = 0; d < 12; d += 3)
      expect(Math.hypot(directions[d]!, directions[d + 1]!, directions[d + 2]!)).toBeCloseTo(1, 12);
    const azimuth = (d: number) => Math.atan2(directions[d + 1]!, directions[d]!);
    const golden = (Math.PI * (1 + Math.sqrt(5))) % (2 * Math.PI);
    expect((azimuth(3) - azimuth(0) + 4 * Math.PI) % (2 * Math.PI)).toBeCloseTo(golden, 12);
  });
});

describe('the normals of a cast', () => {
  it('weight each face by its angle at the vertex, not by its area', () => {
    // At the origin: a small face in the z = 0 plane with a right angle, a large one in the x = 0 plane with 10°.
    const [c, s] = [Math.cos(Math.PI / 18), Math.sin(Math.PI / 18)];
    const surface: OcclusionSurface = {
      positions: Float32Array.from([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0, 0, 1, 0, 0, c, s]),
      index: Uint32Array.from([0, 1, 2, 0, 3, 4]),
    };
    const [x, y, z] = angleWeightedNormals(surface);
    expect(x).toBeCloseTo(1 / Math.sqrt(82), 6);
    expect(y).toBeCloseTo(0, 6);
    expect(z).toBeCloseTo(9 / Math.sqrt(82), 6);
  });

  it('refuse a vertex that no triangle holds', () => {
    const { positions, index } = octahedron();
    expect(() =>
      castOpenness({ positions: Float32Array.from([...positions, 0, 0, 0]), index }, CDMD),
    ).toThrow('Vertex 6 has no normal');
  });
});

describe('the openness of a surface', () => {
  /** What the floor's middle sees under a ceiling `gap` m above: a ray at cosine w is stopped at gap / w. */
  const underCeiling = (gap: number) => {
    const directions = sphereDirections(CDMD.direction_count);
    const clear = Math.fround(gap) - 0.00001;
    let open = 0;
    let sky = 0;
    for (let d = 2; d < directions.length; d += 3) {
      const w = directions[d]!;
      if (w <= 0) continue;
      sky += w;
      open += w * Math.min(clear / w / 0.01, 1);
    }
    return open / sky;
  };
  const middle = (surface: OcclusionSurface) => castOpenness(surface, CDMD, 0, 8)[0]!;

  it('is 1 all over a convex solid', () => {
    expect([...castOpenness(octahedron(), CDMD)]).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('counts a ray stopped at distance d as d over the radius open, weighted by its cosine', () => {
    expect(underCeiling(0.004)).toBeGreaterThan(0.4);
    expect(underCeiling(0.004)).toBeLessThan(0.7);
    expect(middle(roofedFloor(0.004))).toBeCloseTo(underCeiling(0.004), 6);
    expect(middle(roofedFloor(0.008))).toBeCloseTo(underCeiling(0.008), 6);
  });

  it('is stopped by a triangle within its three edges alone', () => {
    // A 5 mm triangle 3 mm above the floor's middle, off-centre: rays pass beyond each of its edges.
    const roof = [
      [-0.001, -0.002, 0.003],
      [0.004, -0.001, 0.003],
      [0.0005, 0.003, 0.003],
    ] as const;
    const surface: OcclusionSurface = {
      positions: Float32Array.from([...roofedFloor(1).positions.slice(0, 15), ...roof.flat()]),
      index: roofedFloor(1).index,
    };
    // Each ray from 0.01 mm above the middle meets the roof's plane at a point: inside the roof
    // where the point lies on the same side of its three edges.
    const directions = sphereDirections(CDMD.direction_count);
    let open = 0;
    let sky = 0;
    let stopped = 0;
    for (let d = 0; d < directions.length; d += 3) {
      const [x, y, w] = [directions[d]!, directions[d + 1]!, directions[d + 2]!];
      if (w <= 0) continue;
      const t = (Math.fround(0.003) - 0.00001) / w;
      const sides = roof.map(([ax, ay], k) => {
        const [bx, by] = roof[(k + 1) % 3]!;
        return (
          (Math.fround(bx) - Math.fround(ax)) * (t * y - Math.fround(ay)) -
          (Math.fround(by) - Math.fround(ay)) * (t * x - Math.fround(ax))
        );
      });
      const inside = sides.every((side) => side > 0) && t < 0.01;
      stopped += inside ? 1 : 0;
      sky += w;
      open += w * (inside ? t / 0.01 : 1);
    }
    // The roof stops some rays, and rays miss it past each edge.
    expect(stopped).toBeGreaterThan(10);
    expect(stopped).toBeLessThan(100);
    expect(middle(surface)).toBeCloseTo(open / sky, 6);
  });

  it('is stopped by either face of a triangle', () => {
    expect(middle(roofedFloor(0.004, true))).toBeCloseTo(underCeiling(0.004), 6);
  });

  it('is not shut by a fold past the radius', () => {
    expect(middle(roofedFloor(0.0101))).toBe(1);
  });

  it('takes its radius and the number of its directions from the occlusion given', () => {
    const half = middle(roofedFloor(0.004));
    expect(castOpenness(roofedFloor(0.004), { ...CDMD, radius_mm: 4 }, 0, 8)[0]).toBe(1);
    expect(castOpenness(roofedFloor(0.004), { ...CDMD, direction_count: 16 }, 0, 8)[0]).not.toBe(
      half,
    );
    for (const occlusion of [
      { ...CDMD, radius_mm: 0 },
      { ...CDMD, direction_count: 0 },
      { ...CDMD, direction_count: 2.5 },
    ])
      expect(() => castOpenness(octahedron(), occlusion)).toThrow(
        'The occlusion needs a radius and a number of directions',
      );
  });

  it('tests a triangle for each ray that reaches it, whichever vertex was cast before', () => {
    // Two floor vertices 0.05 mm apart, and 9 mm along the first direction a 0.4 mm triangle that
    // stops that ray of both and lies off every other ray.
    const [dx, dy, dz] = sphereDirections(CDMD.direction_count);
    const [cx, cy, cz] = [0.009 * dx!, 0.009 * dy!, 0.009 * dz!];
    const speck = [
      [cx + 0.0002, cy, cz],
      [cx - 0.0001, cy + 0.000173, cz],
      [cx - 0.0001, cy - 0.000173, cz],
    ];
    const surface: OcclusionSurface = {
      positions: Float32Array.from(
        [
          [0, 0, 0],
          [0.00005, 0, 0],
          [0.02, 0.02, 0],
          [-0.02, 0.02, 0],
          [0, -0.02, 0],
          ...speck,
        ].flat(),
      ),
      index: Uint32Array.from([0, 1, 2, 0, 2, 3, 0, 4, 1, 5, 6, 7]),
    };
    const whole = castOpenness(surface, CDMD);
    expect(whole[0]).toBeLessThan(1);
    expect(whole[0]).toBeGreaterThan(0.99);
    expect(whole[1]).toBe(castOpenness(surface, CDMD, 1, 8)[0]);
    expect(whole[1]).toBeCloseTo(whole[0]!, 5);
  });

  it('casts every stride-th vertex from the first asked for, as the whole cast does', () => {
    const surface = roofedFloor(0.004, true);
    const whole = castOpenness(surface, CDMD);
    // The floor's corners and the ceiling's see different shares of the sky.
    expect(new Set(whole).size).toBeGreaterThan(4);
    const split = new Float32Array(whole.length);
    for (let first = 0; first < 3; first++)
      castOpenness(surface, CDMD, first, 3).forEach((value, k) => (split[first + k * 3] = value));
    expect(split).toEqual(whole);
    expect(castOpenness(surface, CDMD, 8, 3)).toHaveLength(0);
  });
});

describe('the occlusion of an appearance', () => {
  it('is the radius and the directions it records, and is refused without them', () => {
    expect(occlusionOf({ occlusion: { ...CDMD, other: 1 }, folds: {} })).toEqual(CDMD);
    expect(() => occlusionOf({ folds: {} })).toThrow('The appearance records no occlusion');
    expect(() => occlusionOf({ occlusion: { radius_mm: 10 } })).toThrow(
      'The appearance records no occlusion',
    );
  });
});

describe('a cast split over workers', () => {
  afterEach(() => vi.unstubAllGlobals());
  const surfaces = [roofedFloor(0.004, true), octahedron()];
  const cast = (job: OcclusionJob) => ({
    openness: job.surfaces.map((surface) =>
      castOpenness(surface, job.occlusion, job.first, job.stride),
    ),
  });

  it.each([1, 3, 8])(
    'gives each surface the whole cast’s values on %i workers',
    async (workers) => {
      const record = stubOcclusionWorkers(cast);
      const { started, openness } = castSurfaces(surfaces, CDMD, workers);
      await started;
      expect(record.jobs).toHaveLength(workers);
      expect(await openness).toEqual(surfaces.map((surface) => castOpenness(surface, CDMD)));
      expect(
        record.jobs.every(
          (job) => job.stride === workers && job.occlusion === CDMD && job.surfaces === surfaces,
        ),
      ).toBe(true);
      expect(record.jobs.map(({ first }) => first)).toEqual([...Array(workers).keys()]);
      expect(record.terminated).toBe(workers);
    },
  );

  it('fails with a worker’s error, and with an answer for other vertices, and ends its workers', async () => {
    let record = stubOcclusionWorkers((job) =>
      job.first === 1 ? { error: 'no triangles' } : cast(job),
    );
    await expect(castSurfaces(surfaces, CDMD, 2).openness).rejects.toThrow(
      'Occlusion: no triangles',
    );
    expect(record.terminated).toBe(2);
    record = stubOcclusionWorkers((job) => ({ openness: [cast(job).openness[0]!] }));
    await expect(castSurfaces(surfaces, CDMD, 2).openness).rejects.toThrow(
      'An occlusion worker answered for other vertices',
    );
    expect(record.terminated).toBe(2);
    expect(() => castSurfaces(surfaces, CDMD, 0)).toThrow('A cast needs a worker');
  });

  it('refuses a surface it cannot cast before any ray, as `checkCast` does without casting', async () => {
    stubOcclusionWorkers((job) => {
      try {
        return cast(job);
      } catch (error) {
        return { error: (error as Error).message };
      }
    });
    const loose = octahedron();
    // No triangle holds the last vertex; one vertex lies so far off that no grid holds the surface.
    const unheld = { ...loose, positions: Float32Array.of(...loose.positions, 0, 0, 0) };
    const far = { ...loose, positions: loose.positions.map((x, n) => (n ? x : 1e9)) };
    for (const [surface, message] of [
      [unheld, 'Occlusion: Vertex 6 has no normal'],
      [far, /^Occlusion: (Array buffer allocation failed|Invalid typed array length)/],
    ] as const) {
      await expect(castSurfaces([loose, surface], CDMD, 2).openness).rejects.toThrow(message);
      expect(() => checkCast([loose, surface], CDMD)).toThrow(message);
    }
    expect(() => checkCast(surfaces, CDMD)).not.toThrow();
  });

  it('ends every worker as soon as one fails, those still casting too', async () => {
    const terminated = new Set<object>();
    vi.stubGlobal(
      'Worker',
      class {
        onmessage: ((event: { data: OcclusionReply }) => void) | null = null;
        postMessage({ first }: OcclusionJob) {
          // The first worker never answers; the second fails at once.
          queueMicrotask(() => {
            this.onmessage?.({ data: { started: true } });
            if (first === 1) this.onmessage?.({ data: { error: 'no triangles' } });
          });
        }
        terminate() {
          terminated.add(this);
        }
      },
    );
    await expect(castSurfaces(surfaces, CDMD, 2).openness).rejects.toThrow(
      'Occlusion: no triangles',
    );
    expect(terminated.size).toBe(2);
  });

  it('has started once every worker has its job, before any answers', async () => {
    let posted = 0;
    vi.stubGlobal(
      'Worker',
      class {
        onmessage: ((event: { data: { started: true } }) => void) | null = null;
        postMessage() {
          // The second worker takes its job later, and neither answers.
          const late = posted++ === 1;
          setTimeout(() => this.onmessage?.({ data: { started: true } }), late ? 20 : 0);
        }
        terminate() {}
      },
    );
    const { started } = castSurfaces(surfaces, CDMD, 2);
    let ready = false;
    void started.then(() => (ready = true));
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(ready).toBe(false);
    await started;
    expect(ready).toBe(true);
  });

  it('names the scan’s code where a worker’s script could not be fetched', async () => {
    vi.stubGlobal(
      'Worker',
      class {
        onerror: ((event: Event) => void) | null = null;
        postMessage() {
          // The browser's error event for a script it did not load carries no message.
          queueMicrotask(() => this.onerror?.(new Event('error')));
        }
        terminate() {}
      },
    );
    const { started, openness } = castSurfaces(surfaces, CDMD, 2);
    await expect(started).rejects.toEqual(new ScanError('chunk'));
    await expect(openness).rejects.toEqual(new ScanError('chunk'));
  });

  it('fails its start where a worker fails before it has its job', async () => {
    vi.stubGlobal(
      'Worker',
      class {
        onerror: ((event: { message: string }) => void) | null = null;
        postMessage() {
          queueMicrotask(() => this.onerror?.({ message: 'no script' }));
        }
        terminate() {}
      },
    );
    const { started, openness } = castSurfaces(surfaces, CDMD, 2);
    await expect(started).rejects.toThrow('no script');
    await expect(openness).rejects.toThrow('no script');
  });
});
