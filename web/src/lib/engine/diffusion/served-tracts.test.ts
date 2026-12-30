import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { test } from 'vitest';
import { compressTract, tractVertices } from '../../../../build/tract-files.ts';
import { repoRoot } from '../../../../test/repo.ts';
import { restoreTrk, tractLayout } from '../../core/assets/tract-layout.ts';
import { countTract } from './tract-count.ts';
import { decodeTract } from './tract-decode.ts';

const bufferOf = (bytes: Uint8Array) => new Uint8Array(bytes).buffer;
const published = (file: string) => readFileSync(resolve(repoRoot, 'public/diffusion', file));

/** A little-endian TRK file: a 1000-byte header, then each streamline's count and coordinates. */
function trkOf(lines: number[][], edit: (view: DataView) => void = () => {}): ArrayBuffer {
  const words = lines.reduce((sum, line) => sum + 1 + line.length, 0);
  const buffer = new ArrayBuffer(1000 + 4 * words);
  const view = new DataView(buffer);
  new Uint8Array(buffer).set(new TextEncoder().encode('TRACK'));
  view.setInt32(996, 1000, true);
  let at = 1000;
  for (const line of lines) {
    view.setInt32(at, line.length / 3, true);
    at += 4;
    for (const value of line) {
      view.setFloat32(at, value, true);
      at += 4;
    }
  }
  edit(view);
  return buffer;
}

// The build checks every file as it writes it; these are read through the app's own decoder.
test.each([
  ['cdmd-sub-013/callosum_1.trk.gz', 0.6],
  ['mni152-hcp1065/uf.left.trk.gz', 0.2],
])(
  'BUILD-24 %s, as the site serves it, is under %d of its size and decodes to the published streamlines',
  async (file, share) => {
    const source = published(file);
    const served = compressTract(source, tractVertices(`diffusion/${file}`));
    assert.ok(served.byteLength < source.byteLength * share, `${served.byteLength} bytes`);
    const trk = gunzipSync(source);
    assert.ok(!gunzipSync(served).equals(trk), 'served in another layout');
    // Compressed as Pages sends it, and inflated on the way by a server that says it is gzip.
    const decoded = async (bytes: Uint8Array) => {
      const { reply } = await decodeTract({ token: 1, buffer: bufferOf(bytes) });
      if (!('pts' in reply)) throw new Error(JSON.stringify(reply));
      return [reply.pts, reply.offsetPt0, reply.lengths, reply.colors].map((array) =>
        Buffer.from(array.buffer),
      );
    };
    const expected = await decoded(trk);
    for (const bytes of [served, gunzipSync(served)]) {
      (await decoded(bytes)).forEach((array, index) => assert.ok(array.equals(expected[index]!)));
    }
    const sphere = { centre: [0, 0, 0] as [number, number, number], radius: 1000 };
    const total = expected[1]!.length / 4 - 1;
    assert.deepEqual(await countTract({ token: 2, file, sphere, buffer: bufferOf(served) }), {
      token: 2,
      crossing: total,
      total,
    });
  },
);

test('BUILD-24 every float32 comes back by its bits: signed zeros, extremes and jumps', () => {
  const max = 3.4028234663852886e38;
  const trk = trkOf([
    [1.5, -0, 0],
    [-0, max, -1e-45, 0, -max, 1e-45, -0, max, -0, 12.25, max, 1e-38, 12.5, -max, -1e-38],
    Array.from({ length: 3 * 300 }, (_, index) => Math.sin(index) * 90),
  ]);
  assert.deepEqual(Buffer.from(restoreTrk(tractLayout(trk).buffer)), Buffer.from(trk));
});

test('BUILD-24 a TRK the layout cannot hold stops the build', () => {
  const line = [1, 2, 3, 4, 5, 6];
  const scalars = trkOf([line], (view) => view.setInt16(36, 1, true));
  const properties = trkOf([line], (view) => view.setInt16(238, 1, true));
  for (const trk of [scalars, properties]) assert.throws(() => tractLayout(trk), /points alone/);
  const big = trkOf([line], (view) => view.setInt32(996, 1000, false));
  assert.throws(() => tractLayout(big), /little-endian/);
  assert.throws(() => tractLayout(trkOf([[1, NaN, 3]])), /not finite/);
  assert.throws(() => tractLayout(trkOf([[]])), /has 0 points/);
  assert.throws(
    () => tractLayout(trkOf([Array.from({ length: 3 * 65536 }, () => 1)])),
    /has 65536 points/,
  );
});

test('BUILD-24 vertices that do not give back the published TRK stop the build', () => {
  const file = 'mni152-hcp1065/atr.right.trk.gz';
  const layout = gunzipSync(tractVertices(`diffusion/${file}`)!);
  layout[layout.length - 1]! ^= 1;
  assert.throws(() => compressTract(published(file), gzipSync(layout)), /tract file/);
});

test('BUILD-24 a served tract file cut short is refused', async () => {
  const vertices = gunzipSync(tractVertices('diffusion/mni152-hcp1065/atr.right.trk.gz')!);
  for (const layout of [tractLayout(trkOf([[1, 2, 3, 4, 5, 6]])).buffer, bufferOf(vertices)]) {
    for (const size of [layout.byteLength - 1, 900]) {
      const { reply } = await decodeTract({ token: 3, buffer: layout.slice(0, size) });
      assert.match('error' in reply ? reply.error : '', /tract file (ends|does not hold)/);
    }
  }
});
