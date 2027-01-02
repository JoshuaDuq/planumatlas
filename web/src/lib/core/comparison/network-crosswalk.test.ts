import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { Manifest } from '../../types/index.ts';
import { readModel } from '../catalog/test-support.ts';
import { readNetworks17Shares } from '../catalog/networks-17.ts';
import type { CabNpPartition } from '../catalog/networks.ts';
import { withoutBuild } from '../csv-test-support.ts';
import {
  crosswalk,
  networkCsv,
  networkIndex,
  networkLabel,
  outside,
  pairFiles,
  partitions,
  partnerOf,
  rankedRow,
} from './network-crosswalk.ts';
import type { ComparisonData } from './catalog.ts';

function published(id: string) {
  const m = readModel<Manifest>(id + '/manifest.json');
  const d = readModel<ComparisonData>(id + '/' + pairFiles(m)!.file);
  const cab = readModel<CabNpPartition>(id + '/' + m.cab_np!.file);
  const shares = readNetworks17Shares(
    readModel(id + '/' + m.networks_17!.file),
    new Map(m.regions.map((r) => [r.id, r])),
    m.networks_17!,
  );
  return { m, d, cab, shares, index: networkIndex(m, d, cab, shares) };
}
const cdmd = published('cdmd');
const mni = published('mni152');

test('a painted map is first compared with the independently derived one', () => {
  assert.deepEqual(
    (['yeo7', 'yeo17', 'cab'] as const).map((painted) => partnerOf(painted)),
    ['cab', 'cab', 'yeo7'],
  );
});
const sum = (list: number[]) => list.reduce((s, x) => s + x, 0);
function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' vs ' + expected);
}

test('reject a split parcel, conflicting name, lost CAB assignment or nonconserving source', () => {
  const { m, d, cab, shares } = cdmd;
  const bad = new Map(shares);
  const id = 'schaefer:left:1';
  bad.set(id, [
    { network: 'DorsAttnA', fraction: 0.9 },
    { network: 'DefaultA', fraction: 0.1 },
  ]);
  assert.throws(() => networkIndex(m, d, cab, bad), /Ambiguous/);
  bad.set(id, [{ network: 'DefaultA', fraction: 1 }]);
  assert.throws(() => networkIndex(m, d, cab, bad), /Ambiguous/);
  const reduced = { ...cab.regions };
  delete reduced['hcp-mmp:left:1'];
  assert.throws(() => networkIndex(m, d, { ...cab, regions: reduced }, shares), /Missing CAB/);
  assert.throws(
    () => networkIndex(m, { ...d, totals: { ...d.totals, [id]: 1 } }, cab, shares),
    /conserve/,
  );
});

test('all ordered pairs conserve the two published marginals in each anatomy and hemisphere', () => {
  for (const { index, d } of [cdmd, mni]) {
    for (const from of partitions)
      for (const to of partitions) {
        if (from === to) continue;
        for (const side of ['left', 'right', 'both'] as const) {
          const matrix = crosswalk(index, from, to, side);
          for (const axis of ['a', 'b'] as const) {
            const map = axis === 'a' ? from : to;
            // Independently add whole parcels from the original marginal, including the non-region.
            const expected = new Map<string, number>();
            for (const [id, part] of index.index[map]) {
              if (side === 'both' || part.region.hemisphere === side)
                expected.set(part.key, (expected.get(part.key) ?? 0) + d.totals[id]!);
            }
            for (const [k, n] of expected) {
              const band = matrix.cells.filter((c) => c[axis] === k);
              close(sum(band.map((c) => c.area)), n);
              close(sum(band.map((c) => (axis === 'a' ? c.shareA : c.shareB)!)), 1);
            }
          }
        }
      }
  }
});

test('Yeo 17 temporal parietal spans three Yeo 7 networks and counts each parcel once', () => {
  const matrix = crosswalk(cdmd.index, 'yeo17', 'yeo7', 'both');
  const positive = rankedRow(matrix, 'TempPar', 'area').filter((c) => c.area);
  assert.deepEqual(positive.map((c) => [c.b, c.patches.length]).sort(), [
    ['Default', 10],
    ['SalVentAttn', 4],
    ['SomMot', 2],
  ]);
  assert.equal(positive[0]!.b, 'Default');
  close(positive[0]!.area, 3796.085881948148);
  close(positive[0]!.totalA, 6040.624081877622);
  assert.ok(positive.every((c) => c.patches.every((p) => p.a.region.id === p.b.region.id)));
});

test('CDMD left temporal parietal against CAB language uses the original areas and asymmetric denominators', () => {
  const matrix = crosswalk(cdmd.index, 'yeo17', 'cab', 'left');
  const cell = matrix.cells.find((c) => c.a === 'TempPar' && c.b === 'Language')!;
  const a = 2714.4375592158385,
    b = 6187.517642046861,
    shared = 1842.8003426649052;
  close(cell.shareA!, shared / a);
  close(cell.shareB!, shared / b);
  close(cell.dice!, (2 * shared) / (a + b));
  assert.equal(cell.patches.length, 16);
  assert.equal(cell.patches[0]!.a.region.id, 'schaefer:left:159');
  assert.equal(cell.patches[0]!.b.region.id, 'hcp-mmp:left:28');
  close(cell.patches[0]!.area, 350.27511946529944);
});

test('switching the map direction preserves Dice, swaps contributions and reranks the rows', () => {
  const forward = crosswalk(mni.index, 'yeo17', 'cab', 'both');
  const reverse = crosswalk(mni.index, 'cab', 'yeo17', 'both');
  const x = forward.cells.find((c) => c.a === 'TempPar' && c.b === 'Language')!;
  const y = reverse.cells.find((c) => c.b === 'TempPar' && c.a === 'Language')!;
  close(y.area, 4022.455453862327);
  close(y.totalA, 11340.20841229754);
  close(y.totalB, 7082.944431867025);
  assert.deepEqual(
    y.patches.map((p) => p.a.region.id),
    x.patches.map((p) => p.b.region.id),
  );
  close(x.dice!, y.dice!);
  close(x.shareB!, y.shareA!);
  for (const key of reverse.rows) {
    const ranked = rankedRow(reverse, key, 'dice');
    assert.ok(ranked.every((c, i) => !i || (ranked[i - 1]!.dice ?? -1) >= (c.dice ?? -1)));
  }
});

test('unassigned labels keep asymmetric uncovered areas without a network Dice score', () => {
  const { cells } = crosswalk(cdmd.index, 'yeo7', 'cab', 'both');
  close(
    sum(cells.filter((c) => c.a !== outside && c.b === outside).map((c) => c.area)),
    1076.4967629772052,
  );
  close(
    sum(cells.filter((c) => c.a === outside && c.b !== outside).map((c) => c.area)),
    1702.83819153505,
  );
  assert.ok(cells.every((c) => (c.a !== outside && c.b !== outside) || c.dice === null));
  const empty = cells.find((c) => c.a !== outside && c.b !== outside && !c.area)!;
  assert.equal(empty.dice, 0);
  assert.equal(empty.shareA, 0);
});

test('the matrix CSV gives the scale its areas are drawn at: 1 on CDMD', () => {
  const csv = withoutBuild(networkCsv(cdmd.m, crosswalk(cdmd.index, 'yeo7', 'yeo17', 'both'), ''));
  const [header, ...rows] = csv.trimEnd().split('\r\n');
  assert.ok(header!.endsWith(',drawn_scale'));
  assert.ok(rows.length && rows.every((row) => row.endsWith(',1')));
});

test('the matrix CSV includes all zero cells, blank scores for margins, provenance and terms', () => {
  const matrix = crosswalk(mni.index, 'cab', 'yeo7', 'right');
  const csv = withoutBuild(networkCsv(mni.m, matrix, 'HCP credit'));
  const lines = csv.trimEnd().split('\r\n');
  assert.equal(lines.length, 1 + 13 * 8);
  assert.match(lines[0]!, /fraction_a,fraction_b,dice/);
  for (let i = 0; i < matrix.cells.length; i++) {
    const c = matrix.cells[i]!,
      row = lines[i + 1]!;
    assert.deepEqual(
      row.split(',').slice(0, 12),
      [
        'mni152',
        'right',
        'CAB-NP',
        c.a,
        'Yeo 7',
        c.b,
        c.totalA,
        c.totalB,
        c.area,
        c.shareA,
        c.shareB,
        c.dice ?? '',
      ].map(String),
    );
    assert.ok(row.includes(pairFiles(mni.m)!.sha256!));
    assert.match(
      row,
      /10\.1016\/j\.neuroimage\.2018\.10\.006.*10\.2307\/1932409.*non-commercial.*HCP credit,0.9$/,
    );
  }
});

test('localised names follow the chosen partition even when keys coincide', () => {
  assert.equal(networkLabel('cab', 'Language', 'fr'), 'Langage');
  assert.equal(networkLabel('yeo17', 'TempPar', 'en'), 'Temporal parietal');
  assert.equal(networkLabel('yeo7', 'SomMot', 'en'), 'Somatomotor');
  assert.equal(networkLabel('yeo7', outside, 'fr'), 'Sans attribution');
});
