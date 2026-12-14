import { expect, test } from 'vitest';
import type { Manifest } from '../../types/index.ts';
import { readRepoJson } from '../../../../test/repo.ts';
import { readModel } from '../catalog/test-support.ts';
import { tractCatalog } from './catalogs.ts';
import { tractEnds } from './ends.ts';
import {
  endpointIndex,
  endpointRows,
  endpointShare,
  endpointsCsv,
  findRegions,
  opposite,
  toggleDrawn,
  type TractRun,
} from './endpoint-search.ts';

const manifest = readModel<Manifest>('cdmd/manifest.json');
const catalog = tractCatalog('cdmd');
const ends = tractEnds(catalog)!;
const runs = readRepoJson<{ files: TractRun[] }>('public/diffusion/' + catalog.provenance).files;
const index = endpointIndex(manifest, catalog, ends, runs, 'en')!;
const { regions, bundles } = index;
const frontal = regions.find((r) => r.id === 'destrieux:left:15')!;
const temporal = regions.find((r) => r.id === 'destrieux:left:38')!;

test('index includes every labelled Destrieux area and counts only thresholded matches', () => {
  expect(regions).toHaveLength(148);
  expect(regions.filter((r) => r.count === 0)).toHaveLength(30);
  expect(frontal.count).toBe(8);
  expect(temporal.count).toBe(2);
  expect(bundles.filter((b) => b.method === 'RecoBundles')).toHaveLength(17);
  expect(bundles.filter((b) => b.method === 'TractSeg')).toHaveLength(18);
  expect(bundles.find((b) => b.id === 'callosum-2')?.shares.get('destrieux:right:53')).toBe(0.05);
});
test('the index refuses the wrong anatomy, an inconsistent denominator, duplicated or unrecognised labels', () => {
  expect(endpointIndex(manifest, { ...catalog, anatomy: 'mni152' }, ends, runs, 'en')).toBeNull();
  const bad = structuredClone(ends);
  const first = bad.bundles['af-left']!;
  first.ends += 2;
  expect(endpointIndex(manifest, catalog, bad, runs, 'en')).toBeNull();
  first.ends -= 2;
  first.regions.push(first.regions[0]!);
  expect(endpointIndex(manifest, catalog, bad, runs, 'en')).toBeNull();
  first.regions.pop();
  first.regions[0] = ['destrieux:left:-1', 0.3];
  expect(endpointIndex(manifest, catalog, bad, runs, 'en')).toBeNull();
});
test('alias and accent search respects tokens, side, and already selected labels', () => {
  const fr = endpointIndex(manifest, catalog, ends, runs, 'fr')!;
  expect(findRegions(fr.regions, 'GFM   moyen', 'left', [], 'fr').map((x) => x.id)).toEqual([
    frontal.id,
  ]);
  expect(
    findRegions(fr.regions, 'frontal superieur', 'right', [], 'fr').some((r) =>
      r.name.includes('supérieur'),
    ),
  ).toBe(true);
  expect(findRegions(fr.regions, 'GFM', '', [frontal.id], 'fr').map((x) => x.id)).toEqual([
    'destrieux:right:15',
  ]);
});
test('the other side matches the source label, across all cortical names', () => {
  for (const r of regions) {
    const other = opposite(regions, r)!;
    expect(other.source).toBe(r.source);
    expect(other.side).not.toBe(r.side);
    expect(opposite(regions, other)).toBe(r);
  }
});
test('any and each test separate marginals, preserving sides, segments and censored cells', () => {
  const either = endpointRows(bundles, [frontal, temporal], 'any');
  expect(either).toHaveLength(9);
  expect(either.find((r) => r.bundle.id === 'ilf-left')?.values).toEqual([null, 0.07]);
  const both = endpointRows(bundles, [frontal, temporal], 'each');
  expect(both.map((r) => [r.bundle.id, r.values, r.bundle.ends])).toEqual([
    ['af-left', [0.191, 0.269], 7278],
  ]);
  expect(
    endpointRows(bundles, [frontal, opposite(regions, frontal)!], 'each').map((r) => r.bundle.id),
  ).toEqual(['callosum-3', 'callosum-2', 'cc-1']);
  expect(endpointRows(bundles, [frontal, temporal, opposite(regions, frontal)!], 'each')).toEqual(
    [],
  );
});
test('ranking follows the chosen column with omitted shares last, including empty bundles', () => {
  const first = endpointRows(bundles, [frontal, temporal], 'all');
  const second = endpointRows(bundles, [frontal, temporal], 'all', 1);
  expect(first[0]?.bundle.id).toBe('slf2-left');
  expect(second.slice(0, 3).map((r) => r.values[1])).toEqual([0.269, 0.07, null]);
  expect(first.find((r) => r.bundle.id === 'mcp')?.values).toEqual([null, null]);
});
test('render the stored precision, distinguishing exactly at the floor from below it', () => {
  expect(endpointShare(null, 0.05, 'en')).toBe('<5%');
  expect(endpointShare(0.05, 0.05, 'en')).toBe('5%');
  expect(endpointShare(0.269, 0.05, 'fr')).toBe('26,9\u202f%');
});
test('drawing is reversible and bounded at four bundles', () => {
  const four = ['a', 'b', 'c', 'd'];
  expect(toggleDrawn(four, 'e')).toEqual(four);
  expect(toggleDrawn(four, 'c')).toEqual(['a', 'b', 'd']);
  expect(toggleDrawn(['a'], 'b')).toEqual(['a', 'b']);
});
test('long export keeps omissions blank and includes measurement provenance for every bundle and selected area', () => {
  const csv = endpointsCsv(index, [frontal, temporal]);
  const lines = csv.trimEnd().split('\r\n');
  expect(lines).toHaveLength(71);
  expect(
    lines.filter(
      (l) => l.startsWith('mcp,') && l.includes(',,true,0.05,3,full_bundle_unpaired_endpoints'),
    ),
  ).toHaveLength(2);
  const af = lines.find((l) => l.startsWith('af-left,') && l.includes(frontal.id))!;
  expect(af).toContain('RecoBundles,7278,destrieux:left:15');
  expect(af).toContain('G_front_middle,0.191,false');
  expect(af).toContain('nearest_voxel_centre');
  for (const part of [
    catalog.source,
    index.atlas,
    '10.1016/j.neuroimage.2017.07.015',
    'tract-ends.json',
    'provenance.json',
  ])
    expect(af).toContain(part);
});
