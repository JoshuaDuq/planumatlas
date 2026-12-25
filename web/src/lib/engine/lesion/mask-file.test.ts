import assert from 'node:assert/strict';
import { beforeEach, test, vi } from 'vitest';
import { layRuns } from '../../../../build/stroke-masks.ts';
import { publish, recordOf } from '../../core/assets/published-test-support.ts';
import { fetchMasks } from './mask-file.ts';

const PATH = 'models/cdmd/stroke-cases.masks';
const url = new URL(`https://planum.test/neuroatlas/${PATH}`);
// Two people's runs: voxels 5–7 and 40, then 7–8.
const published = new Uint8Array(Uint32Array.from([5, 3, 40, 1, 7, 2]).buffer);
const served = layRuns(published);
let answer: () => Response;

beforeEach(() => {
  vi.stubGlobal('location', { href: 'https://planum.test/neuroatlas/' });
  vi.stubGlobal('fetch', async () => answer());
});

test('BUILD-14 masks served in the site’s layout are read as published', async () => {
  publish({ [PATH]: { ...recordOf(served), laid: true } });
  answer = () => new Response(served.slice());
  assert.deepEqual(new Uint8Array(await fetchMasks(url)), published);
});

test('BUILD-14 masks served as published are read as they are', async () => {
  publish({ [PATH]: recordOf(published) });
  answer = () => new Response(published.slice());
  assert.deepEqual(new Uint8Array(await fetchMasks(url)), published);
});

test('ASSET-06 masks that do not download fail as asset-fetch, and the next try reads them', async () => {
  publish({ [PATH]: { ...recordOf(served), laid: true } });
  answer = () => new Response(null, { status: 503 });
  await assert.rejects(fetchMasks(url), { code: 'asset-fetch', status: 503 });
  answer = () => new Response(served.slice());
  assert.deepEqual(new Uint8Array(await fetchMasks(url)), published);
});
