import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { test } from 'vitest';
import { spliced } from '../src/lib/core/assets/spliced.ts';
import { repoRoot } from '../test/repo.ts';
import { compressGlb } from './meshopt-glb.ts';
import { sharingLevels, splitLevels } from './shared-structures.ts';

const publicDirectory = resolve(repoRoot, 'public');
const anatomies = sharingLevels(publicDirectory);
const gzipped = (bytes: Uint8Array) => gzipSync(bytes, { level: 5 }).length;

test('BUILD-14 each anatomy’s teaching set and NextBrain level share one file', () => {
  assert.deepEqual(anatomies, [
    {
      shared: 'models/cdmd/shared-structures.bin',
      levels: ['models/cdmd/learning.glb', 'models/cdmd/nextbrain.glb'],
    },
    {
      shared: 'models/mni152/shared-structures.bin',
      levels: ['models/mni152/learning.glb', 'models/mni152/nextbrain.glb'],
    },
  ]);
});

test.each(anatomies)(
  'BUILD-14 the two levels beside $shared come back byte for byte, and no mesh is sent twice',
  { timeout: 120_000 },
  async ({ levels }) => {
    const layers = await Promise.all(
      levels.map((path) => compressGlb(readFileSync(resolve(publicDirectory, path)))),
    );
    const { shared, parts } = splitLevels(layers);
    parts.forEach((part, index) =>
      assert.ok(Buffer.from(spliced(part, shared)).equals(layers[index]!), levels[index]),
    );
    const sizes = layers.map(gzipped);
    const [learning, nextbrain] = parts.map(gzipped);
    // One level alone costs what it did; the second, all that the first brought less.
    assert.ok(gzipped(shared) + learning! < 1.01 * sizes[0]!);
    assert.ok(gzipped(shared) + nextbrain! < 1.01 * sizes[1]!);
    assert.ok(nextbrain! < 0.8 * sizes[1]!);
  },
);
