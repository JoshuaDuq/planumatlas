import { expect, it } from 'vitest';
import { castOpenness, castSurfaces } from './occlusion.ts';
import { octahedron, roofedFloor } from './occlusion-test-support.ts';

it('casts a surface’s openness in real workers, to the values of one thread', async () => {
  const occlusion = { radius_mm: 10, direction_count: 256 };
  const surfaces = [roofedFloor(0.004, true), octahedron()];
  const { started, openness } = castSurfaces(surfaces, occlusion, 3);
  await started;
  expect(await openness).toEqual(surfaces.map((surface) => castOpenness(surface, occlusion)));
});
