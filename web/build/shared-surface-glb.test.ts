import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { describe, test } from 'vitest';
import { glbChunks, parseJson } from '../src/lib/core/assets/glb.ts';
import { readSurface, restoreGlb } from '../src/lib/core/assets/shared-surface.ts';
import type { LayerGltf } from '../src/lib/core/assets/shared-surface.ts';
import { modelLayers } from './meshopt-glb.ts';
import { shareSurface, sharingLayers } from './shared-surface-glb.ts';

const publicDirectory = fileURLToPath(new URL('../../public/', import.meta.url));
const read = (path: string) => new Uint8Array(readFileSync(resolve(publicDirectory, path)));
const gzipped = (bytes: Uint8Array) => gzipSync(bytes, { level: 5 }).length;
const anatomies = sharingLayers(publicDirectory);

test('BUILD-14 every anatomy’s cortical atlases, envelopes and atlas overlaps share one surface', () => {
  assert.deepEqual(
    anatomies.flatMap(({ envelopes, atlases }) => [envelopes, ...atlases]).sort(),
    modelLayers(publicDirectory).filter((path) => /\/(cortex-|tissue-envelopes)/.test(path)),
  );
  for (const { surface, overlaps } of anatomies) {
    const directory = dirname(surface);
    assert.deepEqual(
      overlaps.toSorted(),
      readdirSync(resolve(publicDirectory, directory))
        .filter((file) => /^atlas-overlaps.*\.glb$/.test(file))
        .map((file) => `${directory}/${file}`)
        .sort(),
    );
  }
});

describe.each(anatomies)('$surface', (layers) => {
  test(
    'BUILD-14 gives back every cortical atlas, the envelopes and every overlap as published, byte for byte',
    { timeout: 120_000 },
    async () => {
      const served = await shareSurface(layers, read);
      const paths = [layers.envelopes, ...layers.atlases, ...layers.overlaps];
      assert.deepEqual([...served.keys()], [layers.surface, ...paths]);
      for (const path of paths) {
        // Decoded anew for each, as each worker does.
        const surfaces = await readSurface(served.get(layers.surface)!);
        const restored = await restoreGlb(served.get(path)!, surfaces);
        assert.ok(Buffer.from(restored).equals(read(path)), path);
        // An atlas or an overlap adds its labels and little else; the envelopes, the white surface.
        assert.ok(
          gzipped(served.get(path)!) < (path === layers.envelopes ? 2_500_000 : 500_000),
          path,
        );
      }
    },
  );
});

/** The atlas with one byte of one mesh's values changed: one copy of a point its neighbours hold too. */
function altered(path: string, name: string, vertex: 'first' | 'last'): Uint8Array {
  const glb = read(path);
  const { json, bin } = glbChunks(glb);
  const { meshes, accessors, bufferViews } = parseJson<LayerGltf>(json);
  const { byteOffset, byteLength } =
    bufferViews[accessors[meshes[3]!.primitives[0].attributes[name]!]!.bufferView]!;
  bin[byteOffset + (vertex === 'first' ? 0 : byteLength - 1)]! ^= 1;
  return glb;
}

test.each([
  ['POSITION', 'first', /^Error: Mesh 0 is not the shared surface cut by the atlas's labels/],
  ['POSITION', 'last', /cortex-hcp-mmp.glb does not come back from the shared surface/],
  ['NORMAL', 'first', /cortex-hcp-mmp.glb does not come back from the shared surface/],
  ['_SULC', 'last', /cortex-hcp-mmp.glb does not come back from the shared surface/],
  ['_NETWORK', 'last', /cortex-hcp-mmp.glb does not come back from the shared surface/],
] as const)(
  'BUILD-14 an atlas whose %s is not the surface’s at its %s vertex stops the build',
  async (name, vertex, reason) => {
    const { surface, envelopes, atlases } = anatomies[0]!;
    const [first, second] = atlases as [string, string];
    await assert.rejects(
      shareSurface({ surface, envelopes, atlases: [first, second], overlaps: [] }, (path) =>
        path === second ? altered(path, name, vertex) : read(path),
      ),
      reason,
    );
  },
);

test('BUILD-14 an overlap that does not come back stops the build', async () => {
  const { surface, envelopes, atlases, overlaps } = anatomies[0]!;
  const overlap = overlaps[0]!;
  await assert.rejects(
    shareSurface({ surface, envelopes, atlases: [atlases[0]!], overlaps: [overlap] }, (path) =>
      path === overlap ? altered(path, 'POSITION', 'last') : read(path),
    ),
    /atlas-overlaps.glb does not come back from the shared surface/,
  );
});
