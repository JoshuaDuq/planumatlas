import assert from 'node:assert/strict';
import { anatomySource } from '../../lib/core/catalog/label-sources.ts';
import { test } from 'vitest';
import { readModel } from '../../lib/core/catalog/test-support.ts';
import type { Manifest } from '../../lib/types/index.ts';
import { labelSources } from '../../lib/core/catalog/label-sources.ts';
import {
  territoryChoices,
  partners,
  territoryRegions,
  filterTerritories,
  shareText,
  territoriesCsv,
} from './territory-regions.ts';

const cdmd = readModel<Manifest>('cdmd/manifest.json');
const mni = readModel<Manifest>('mni152/manifest.json');
const groups = territoryChoices(cdmd.arterial_territories!, 'en', 'All');
const get = (value: string) => groups.flatMap((g) => g.options).find((o) => o.value === value)!;
const mca = get('group:mca');
const pca = get('group:pca');
const single = territoryRegions(cdmd, 'destrieux', 'learning', 'en', mca);
const pair = territoryRegions(cdmd, 'destrieux', 'learning', 'en', mca, pca);

test('a major territory and the branch of the same name are distinct, and partners cannot overlap', () => {
  assert.deepEqual(get('aca').ids, ['aca']);
  assert.deepEqual(get('group:aca').ids, ['aca', 'medial-lenticulostriate']);
  assert.ok(pca.ids.includes('anterior-choroidal-thalamoperforating'));
  const choices = partners(groups, get('aca')).flatMap((g) => g.options.map((o) => o.value));
  assert.ok(!choices.includes('aca') && !choices.includes('group:aca'));
  assert.ok(choices.includes('medial-lenticulostriate'));
  assert.ok(!partners(groups, mca).some((g) => g.options.some((o) => o.value === 'mca-frontal')));
});

test('each cortical or internal row is drawn from the requested atlas or level, including hidden regions', () => {
  assert.ok(single.cortex.length && single.structures.length && single.near.length);
  for (const row of single.cortex) assert.equal(row.region.atlas, 'destrieux');
  for (const row of [...single.structures, ...single.near])
    assert.equal(row.region.atlas, 'learning');
  const template = territoryRegions(mni, 'desikan', 'aseg', 'fr', mca);
  assert.equal(template.near.length, 0);
  assert.ok(template.cortex.length);
  for (const row of template.cortex) assert.equal(row.region.atlas, 'desikan');
  assert.ok(single.cortex[0].a! > single.cortex.at(-1)!.a!);
});

test('an area projected over the hippocampus is listed under no territory', () => {
  for (const choice of groups.flatMap(({ options }) => options)) {
    const { cortex } = territoryRegions(cdmd, 'julich', 'learning', 'en', choice);
    assert.ok(!cortex.some(({ region }) => /^CA[123] /.test(region.source_name!)), choice.value);
  }
});

test('group shares add the listed branches without dividing by labelled tissue or absorbing the residue', () => {
  const row = pair.cortex.find((r) => r.region.id === 'destrieux:left:23')!;
  assert.equal(row.a, 0.38748137108792846);
  assert.equal(row.b, 0.2846497764530551 + 0.05886736214605067 + 0.045454545454545456);
  // A territory under the 1% listing threshold.
  assert.ok(Math.abs(row.omitted! - 0.0081967) < 1e-6);
  const sliver = single.cortex.find((r) => r.region.id === 'destrieux:left:1')!;
  assert.equal(sliver.region.territory_unassigned, 0);
  assert.equal(sliver.omitted, 1 - 0.9981600735970562);
});

test('both shares must be reported, with larger minor shares first regardless of query direction', () => {
  assert.ok(pair.cortex.length > 2 && pair.cortex.length < single.cortex.length);
  const scores = pair.cortex.map((r) => Math.min(r.a!, r.b!));
  assert.ok(scores.every((s) => s > 0));
  assert.deepEqual(
    scores,
    [...scores].sort((a, b) => b - a),
  );
  const reversed = territoryRegions(cdmd, 'destrieux', 'learning', 'en', pca, mca);
  assert.deepEqual(
    pair.cortex.map((r) => r.region.id),
    reversed.cortex.map((r) => r.region.id),
  );
});

test('small structures have proximity only, independently requiring both of the selected labels', () => {
  const near = (b: string) =>
    territoryRegions(cdmd, 'julich', 'nextbrain', 'en', get('mca-frontal'), get(b)).near.find(
      (r) => r.region.id === 'nextbrain:left:99',
    );
  const row = near('mca-temporal')!;
  assert.deepEqual([row.a, row.b, row.omitted], [null, null, null]);
  assert.equal(near('aca'), undefined);
  const csv = territoriesCsv(cdmd, [row], get('mca-frontal'), get('mca-temporal'));
  assert.match(csv, /,nearby,3,mca-frontal,,mca-temporal,,mca-frontal,/);
  assert.match(csv, /,mca,,,,https:\/\/doi.org\/10.1038/);
  assert.equal(csv.trim().split('\r\n').length, 4);
});

test('accent-insensitive region search and hemisphere must both match', () => {
  const rows = [
    ...single.cortex.slice(0, 2).map((r) => ({
      ...r,
      name: 'Région médiane',
      region: { ...r.region, hemisphere: 'left' as const },
    })),
    {
      ...single.cortex[2],
      name: 'Région médiane',
      region: { ...single.cortex[2].region, hemisphere: 'right' as const },
    },
  ];
  assert.deepEqual(filterTerritories(rows, 'region med', 'right', 'fr'), [rows[2]]);
  assert.equal(filterTerritories(rows, 'region xyz', '', 'fr').length, 0);
  assert.equal(filterTerritories(rows, '', '', 'fr').length, 3);
});

test('a rounded share cannot turn a real sliver into zero or apparent total coverage', () => {
  assert.equal(shareText(0.00001, 'en'), '<0.1%');
  assert.equal(shareText(0.999999, 'fr'), '>99,9\u202f%');
  assert.equal(shareText(1, 'en'), '100.0%');
  assert.equal(shareText(0.4512, 'fr'), '45,1\u202f%');
});

test('the export retains the entire composition for each match and both anatomy and map provenance', () => {
  const row = pair.structures.find((r) => r.region.id === 'learning:left:caudate')!;
  const csv = territoriesCsv(cdmd, [row], mca, pca);
  assert.equal(csv.trim().split('\r\n').length, 6);
  assert.ok(csv.includes(',voxels,,group:mca,0.7545985810708817,group:pca,'));
  assert.ok(csv.includes(',medial-lenticulostriate,'));
  assert.ok(csv.includes('0.20419209453776982,'));
  assert.ok(csv.includes('10.1038/s41597-022-01923-0,CC BY-SA 4.0,https://doi.org/10.6084/'));
  assert.ok(csv.includes('10.1038/s41586-025-09708-2 https://doi.org/10.1162/imag.a.1244'));
  assert.equal(anatomySource(mni), 'https://doi.org/10.1016/S1053-8119(09)70884-5');
});

test('every region with an arterial observation has a primary label citation and a counted unassigned bin for shares', () => {
  for (const manifest of [cdmd, mni]) {
    for (const r of manifest.regions) {
      if (!['structure', 'cortex'].includes(r.kind) || (!r.territories && !r.territories_near))
        continue;
      assert.ok(labelSources(manifest, r).length, r.id);
      if (r.territories) {
        assert.ok(typeof r.territory_unassigned === 'number', r.id);
        assert.ok(
          r.territories.every((entry) => entry.fraction >= 0.01),
          r.id,
        );
      }
    }
  }
});
