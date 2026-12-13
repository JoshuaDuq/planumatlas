// Language overlap by region: one figure per region, the voxels certain to reach the threshold,
// ranked by share of the region.
import { afterEach, expect, test } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import published from '../../../../public/models/cdmd/manifest.json';
import type { LanguageGrids } from '../../lib/core/learning/language-parcels.ts';
import type { Manifest } from '../../lib/types/index.ts';
import '../../styles/index.css';
import LanguageParcels from './LanguageParcels.svelte';

afterEach(cleanup);

const cdmd = published as unknown as Manifest;
const ids = ['destrieux:left:74', 'destrieux:right:34', 'destrieux:left:1'];
const affine = (r: number, a: number, s: number) => [
  [-1, 0, 0, r],
  [0, 0, 1, a],
  [0, -1, 0, s],
  [0, 0, 0, 1],
];
// A 4³ label crop holding a 2³ language crop. The left region has six voxels: bytes 127, 128, 128
// and three zeros. The right has two: 192 and a zero.
const labels = new Uint8Array(64);
[21, 22, 25, 26, 37, 38, 41, 42].forEach((at, i) => (labels[at] = [1, 2, 3, 1, 1, 2, 1, 3][i]!));
labels[0] = 1;
labels[63] = 1;
const grids: LanguageGrids = {
  labels: [null, ids[0]!, ids[1]!, null, ids[2]!].map((region_id, i) => ({
    region_id,
    source_label_id: i,
    kind: i === 0 ? 'tissue' : 'cortex',
    color: [0, 0, 0],
    hemisphere: i === 2 ? 'right' : 'left',
  })),
  anatomy: { shape: [4, 4, 4], data: labels, affine: affine(4, 1, 5), file: 'tiny' },
  language: {
    shape: [2, 2, 2],
    data: new Uint8Array([127, 192, 26, 0, 128, 0, 128, 64]),
    affine: affine(3, 2, 4),
    file: cdmd.language_network!.volume.file,
  },
};

test('shows the certain count alone and ranks by share of the region', async () => {
  await render(LanguageParcels, {
    open: true,
    lang: 'en',
    tools: {
      manifest: { ...cdmd, regions: cdmd.regions.filter((r) => ids.includes(r.id)) },
      initial: 'destrieux',
      read: async () => grids,
      prepare: async () => {},
      open: async () => {},
    },
  });
  const rows = () =>
    [...document.querySelectorAll('dialog[open] .entry')].map((row) => [
      row.querySelector('span')!.textContent.split(' · ')[0],
      row.querySelector('.measure')!.firstChild!.textContent!.trim(),
      row.querySelector('.measure small')?.textContent.trim() ?? '',
    ]);
  // At 50%, 402 of 804 people. Byte 128 is certain to reach it; byte 127 only might, and is left out.
  await expect.poll(rows).toEqual([
    ['Right', '1', '50.0%'],
    ['Left', '2', '33.3%'],
    // No voxel of the crop carries the third label: it has no share.
    ['Left', '—', ''],
  ]);
});
