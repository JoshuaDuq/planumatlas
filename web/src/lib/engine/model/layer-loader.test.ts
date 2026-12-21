import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compressGlb } from '../../../../build/meshopt-glb.ts';
import { createLayerLoader } from './layer-loader.ts';

test('BUILD-17 a layer’s normals are restored over several tasks, so frames are drawn meanwhile', async () => {
  const path = new URL('../../../../../public/models/cdmd/learning.glb', import.meta.url);
  const served = await compressGlb(readFileSync(path));
  let tasks = 0;
  let waiting = setImmediate(function next() {
    tasks += 1;
    waiting = setImmediate(next);
  });
  await createLayerLoader().parseAsync(served.slice().buffer, '');
  clearImmediate(waiting);
  // 560,750 vertices, 100,000 or so to a task.
  expect(tasks).toBeGreaterThanOrEqual(5);
});
