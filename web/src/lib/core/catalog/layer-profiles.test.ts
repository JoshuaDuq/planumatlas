import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Manifest } from '../../types/index.ts';
import { readModel } from './test-support.ts';
import type { CorticalLayers } from './cortical-layers.ts';
import {
  layerBands,
  atDepth,
  layerProfiles,
  initialContrast,
  filterProfiles,
  toggleProfile,
  patchSamples,
  differencePoints,
  profilesCsv,
} from './layer-profiles.ts';

const data = readModel<CorticalLayers>('cdmd/cortical-layers.json');
const manifest = readModel<Manifest>('cdmd/manifest.json');
const hcp = layerProfiles(data, manifest, 'hcp-mmp', 'en');
const julich = layerProfiles(data, manifest, 'julich', 'fr');
const leftV1 = hcp.find((p) => p.id === 'hcp-mmp:left:1')!;
const left4 = hcp.find((p) => p.id === 'hcp-mmp:left:8')!;
const hoc1 = julich.find((p) => p.id === 'julich:left:8')!;
const other = julich.find((p) => p.id === 'julich:right:8')!;
const citation = manifest.atlases.find((a) => a.id === 'julich')!.citation;

test('one profile per published parcel of the selected atlas in both anatomies', () => {
  for (const id of ['cdmd', 'mni152']) {
    const model = id === 'cdmd' ? manifest : readModel<Manifest>('mni152/manifest.json');
    const layers = readModel<CorticalLayers>(id + '/cortical-layers.json');
    for (const atlas of model.atlases) {
      const list = layerProfiles(layers, model, atlas.id, 'en');
      assert.deepEqual(
        list.map((p) => p.id).sort(),
        Object.keys(layers.regions)
          .filter((k) => k.startsWith(atlas.id + ':'))
          .sort(),
      );
    }
  }
  assert.equal(hcp.length, 352);
  assert.equal(leftV1.name, 'V1 · left');
  assert.equal(leftV1.cells, null);
});

test('left V1 boundaries from the published shares stay exact down to a tenth of a percent', () => {
  assert.deepEqual(
    leftV1.bands.map((b) => b.end),
    [120, 206, 445, 651, 801, 1000],
  );
  assert.deepEqual(leftV1.bands[3], { layer: 'IV', start: 445, end: 651, width: 206 });
  assert.equal(atDepth(leftV1.bands, 445).layer, 'IV');
  assert.equal(atDepth(leftV1.bands, 444).layer, 'III');
  assert.equal(atDepth(leftV1.bands, 651).layer, 'V');
  assert.equal(atDepth(left4.bands, 600).layer, 'V');
  assert.equal(atDepth(leftV1.bands, 600).layer, 'IV');
});

test('empty bands are skipped even at the two endpoints and invalid cursors fail', () => {
  const bands = layerBands([0, 120, 0, 880, 0, 0]);
  assert.deepEqual(
    [0, 119, 120, 1000].map((n) => atDepth(bands, n).layer),
    ['II', 'II', 'IV', 'IV'],
  );
  for (const n of [-1, 1001, 0.5, NaN]) assert.throws(() => atDepth(bands, n), RangeError);
});

test('the initial comparison maximises the absolute layer IV difference and excludes the reference', () => {
  assert.equal(initialContrast(hcp, leftV1)?.id, 'hcp-mmp:right:170');
  assert.equal(initialContrast(hcp, left4)?.id, 'hcp-mmp:right:1');
  assert.equal(initialContrast([left4], left4), undefined);
  assert.equal(differencePoints(left4, leftV1, 3), -12.6);
  assert.equal(differencePoints(leftV1, left4, 4), -4);
});

test('order depends on the requested layer and filters combine without losing accents or sides', () => {
  const filtered = filterProfiles(julich, 'fr', 3, 'HOC1 gáUche', 'left', true, false);
  assert.deepEqual(
    filtered.map((p) => p.id),
    [hoc1.id],
  );
  assert.equal(filterProfiles(julich, 'fr', 3, '', 'right', true, false).length, 12);
  assert.equal(filterProfiles(hcp, 'en', 3, '', '', true, false).length, 0);
  assert.deepEqual(filterProfiles([left4, leftV1], 'en', 3, '', '', false, true), [left4, leftV1]);
  assert.deepEqual(filterProfiles([left4, leftV1], 'en', 3, '', '', false, false), [leftV1, left4]);
  assert.deepEqual(filterProfiles([left4, leftV1], 'en', 4, '', '', false, false), [left4, leftV1]);
});

test('a full set can lose a comparison but cannot change the pinned parcel or grow past six', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  assert.deepEqual(toggleProfile(ids, 'a'), ids);
  assert.equal(toggleProfile(ids, 'g').length, 6);
  const free = toggleProfile(ids, 'c');
  assert.deepEqual(free, ['a', 'b', 'd', 'e', 'f']);
  assert.deepEqual(toggleProfile(free, 'g'), ['a', 'b', 'd', 'e', 'f', 'g']);
});

test('bilateral hOc1 shares remain distinct while patch counts refer to a single sample', () => {
  const samples = patchSamples([hoc1, other, left4]);
  assert.equal(samples.length, 1);
  assert.deepEqual(samples[0]!.names, [hoc1.name, other.name]);
  assert.equal(samples[0]!.dataset.patches, 10);
  assert.equal(samples[0]!.dataset.mean[3], 98.2);
  assert.deepEqual(
    [hoc1, other].map((p) => p.bands[3]!.width),
    [219, 236],
  );
  assert.equal(patchSamples(julich).length, 12);
});

test('the export carries six rows per parcel, exact intervals, patch sources and empty unmeasured values', () => {
  const lines = profilesCsv(data, citation, [hoc1, other], 500).trim().split('\r\n');
  assert.equal(lines.length, 13);
  assert.ok(
    lines[4]!.includes(
      '"Area hOc1 (V1, 17, CalcS)",left,IV,21.9,44.1,66,julich:left:8,0,50,IV,Visual_hOc1,10,98.2,7.4,https://doi.org/10.25493/evpc-mvh',
    ),
  );
  assert.ok(lines[10]!.includes(',right,IV,23.6,43.1,66.7,julich:left:8,1.7,50,IV,'));
  for (const url of [
    citation,
    data.source.paper,
    data.source.collection,
    'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  ])
    assert.ok(lines[1]!.includes(url));
  const hcpRows = profilesCsv(
    data,
    manifest.atlases.find((a) => a.id === 'hcp-mmp')!.citation,
    [left4],
    600,
  );
  assert.ok(hcpRows.includes(',60,V,,,,,,https://doi.org/10.1038/nature18933'));
});
