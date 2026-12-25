import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { test } from 'vitest';
import { repoRoot } from '../test/repo.ts';
import { restoreRuns } from '../src/lib/core/assets/runs-layout.ts';
import { layRuns, maskFiles } from './stroke-masks.ts';

const publicDirectory = resolve(repoRoot, 'public');
const bytesOf = (values: number[]) => new Uint8Array(Uint32Array.from(values).buffer);
const bufferOf = (bytes: Uint8Array) => new Uint8Array(bytes).buffer;

test('BUILD-14 a run is served as its gap from the last one’s end and its length, low bytes first', () => {
  // Runs 5–7 and 40, then the next lesion's 7–8, which starts 34 before the last run's end.
  const published = bytesOf([5, 3, 40, 1, 7, 2]);
  const served = layRuns(published);
  assert.deepEqual(
    [...served],
    [
      [5, 3, 32, 1, 0xde, 2],
      [0, 0, 0, 0, 0xff, 0],
      [0, 0, 0, 0, 0xff, 0],
      [0, 0, 0, 0, 0xff, 0],
    ].flat(),
  );
  assert.deepEqual(new Uint8Array(restoreRuns(bufferOf(served))), published);
});

test('BUILD-14 bytes that are not whole runs are refused', () => {
  assert.throws(() => restoreRuns(new ArrayBuffer(12)), /whole runs/);
});

test('BUILD-14 the published masks come back byte for byte from half their size or less', () => {
  assert.deepEqual(maskFiles(publicDirectory), ['models/cdmd/stroke-cases.masks']);
  const published = readFileSync(resolve(publicDirectory, 'models/cdmd/stroke-cases.masks'));
  const served = layRuns(published);
  assert.ok(Buffer.from(restoreRuns(bufferOf(served))).equals(published));
  assert.ok(gzipSync(served).length < gzipSync(published).length / 2);
});
