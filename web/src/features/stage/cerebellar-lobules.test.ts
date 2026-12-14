import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readModel } from '../../lib/core/catalog/test-support.ts';
import type { Manifest, Region } from '../../lib/types/index.ts';
import {
  compareLobules,
  displayBounds,
  lobulesCsv,
  sampleLobules,
  selection,
  startingMap,
  type Bounds,
} from './cerebellar-lobules.ts';

const cdmd = readModel<Manifest>('cdmd/manifest.json');
const mni = readModel<Manifest>('mni152/manifest.json');
const data = cdmd.cerebellar_functions!;
const sample = sampleLobules(cdmd)!;
const hand = selection(data, 'm3', 'left');
const v = 'learning:lobule-v-left';

test('CerebNet source labels only, with the published left M3 counts on each anatomy', () => {
  for (const [manifest, expected] of [
    [cdmd, [3190, 1575]],
    [mni, [3884, 1631]],
  ] as const) {
    const units = sampleLobules(manifest)!;
    assert.equal(units.length, 25);
    assert.ok(
      units.every(
        (unit) => unit.region.source_atlas === 'cerebnet' && unit.region.atlas === 'learning',
      ),
    );
    const result = compareLobules(units, hand, 'ofSample');
    const row = result.rows.find((r) => r.region.id === v)!;
    assert.deepEqual([row.n, row.matches[0]], expected);
    assert.equal(row.matches[1], expected[1]);
    assert.deepEqual(row.ofLobule, [expected[1] / expected[0], expected[1] / expected[0]]);
    assert.deepEqual(row.ofSample, [expected[1] / result.total[1], expected[1] / result.total[0]]);
    assert.ok(result.total[0] < result.total[1]);
    assert.equal(
      result.rows.find((r) => r.region.id === 'learning:vermis-vii')!.matches[0],
      manifest === cdmd ? 11 : 13,
    );
  }
});

test('a noninteger, missing coverage, duplicated source, different grid or impossible residual rejects the sample', () => {
  const row = sample[0]!;
  const other = sample[1]!;
  const bad = (overrides: Partial<Region>) =>
    sampleLobules({
      ...cdmd,
      regions: cdmd.regions.map((r) => (r === row.region ? { ...r, ...overrides } : r)),
    });
  assert.equal(bad({ cerebellar_functions_unassigned: 0.25 / row.n }), null);
  assert.equal(bad({ cerebellar_functions_unassigned: undefined }), null);
  assert.equal(bad({ source_label_ids: other.region.source_label_ids }), null);
  assert.equal(bad({ voxel_size_mm: [1, 1, 0.9] }), null);
  assert.equal(
    bad({
      cerebellar_functions: [{ region: 'nettekoven:left:m1', fraction: 0.5 }],
      cerebellar_functions_unassigned: 0,
    }),
    null,
  );
  assert.equal(
    bad({
      cerebellar_functions: [
        ...row.region.cerebellar_functions!,
        row.region.cerebellar_functions![0]!,
      ],
    }),
    null,
  );
  assert.equal(bad({ source_atlas: 'aseg' }), null);
});

test('exactly one percent must be reported, even for an integral threshold', () => {
  const r = sample[0]!.region;
  const replace = (reported: number) =>
    sampleLobules({
      ...cdmd,
      regions: cdmd.regions.map((unit) =>
        unit === r
          ? {
              ...r,
              voxel_count: 200,
              cerebellar_functions_unassigned: 0,
              cerebellar_functions: [{ region: 'nettekoven:left:m3', fraction: reported / 200 }],
            }
          : unit,
      ),
    });
  assert.equal(replace(168), null); // 31 missing slots, one voxel each.
  const small = replace(169)!;
  assert.equal(small[0]!.cap, 1);
  assert.deepEqual(
    compareLobules(small, selection(data, 'm2', 'both'), 'ofLobule').rows.find(
      (x) => x.region.id === r.id,
    )!.matches,
    [2, 2],
  );
});

test('map choices include only the correct domains and sides and retain the inspector context', () => {
  assert.deepEqual([...hand], ['nettekoven:left:m3']);
  assert.deepEqual(
    [...selection(data, 'domain:motor', 'right')],
    ['nettekoven:right:m1', 'nettekoven:right:m2', 'nettekoven:right:m3', 'nettekoven:right:m4'],
  );
  assert.equal(selection(data, 'domain:social', 'both').size, 10);
  assert.deepEqual(startingMap(), { value: 'm3', side: 'both' });
  assert.deepEqual(startingMap(cdmd.regions.find((r) => r.id === v)), {
    value: 'm3',
    side: 'left',
  });
  assert.deepEqual(startingMap(cdmd.regions.find((r) => r.id === 'nettekoven:right:d4')), {
    value: 'd4',
    side: 'right',
  });
});

test('every extreme agrees with exhaustive allocations including known and unknown targets', () => {
  // Three missing labels with capacities two each. Target the known label plus the first unknown.
  function possibilities(rest: number, known: number) {
    const matches: number[] = [];
    for (let a = 0; a <= 2; a++)
      for (let b = 0; b <= 2; b++)
        for (let c = 0; c <= 2; c++) if (a + b + c === rest) matches.push(known + a);
    return matches;
  }
  const row = (index: number, omitted: number, known: number) => ({
    ...sample[index]!,
    n: 300,
    cap: 2,
    missing: 3,
    omitted,
    reported: new Map([['a', known]]),
    unassigned: 300 - omitted - known,
  });
  const extremes = (xs: number[]) => [Math.min(...xs), Math.max(...xs)];
  for (let x = 0; x <= 6; x++)
    for (let y = 0; y <= 6; y++) {
      const a = possibilities(x, 9),
        b = possibilities(y, 4);
      const result = compareLobules([row(0, x, 9), row(1, y, 4)], new Set(['a', 'b']), 'ofSample');
      const first = result.rows[0]!;
      assert.deepEqual(first.matches, extremes(a));
      assert.deepEqual(result.total, extremes(a.flatMap((i) => b.map((j) => i + j))));
      assert.deepEqual(first.ofSample, extremes(a.flatMap((i) => b.map((j) => i / (i + j)))));
    }
});

test('changing denominators changes the order, and a possibly empty sample has no reverse fraction', () => {
  const a = compareLobules(sample, hand, 'ofSample');
  const b = compareLobules(sample, hand, 'ofLobule');
  assert.equal(a.rows[2]!.region.id, 'learning:lobule-viiia-left');
  assert.equal(b.rows[2]!.region.id, 'learning:vermis-viii');
  const possible = compareLobules(
    [{ ...sample[0]!, reported: new Map(), omitted: 1, missing: 32 }],
    hand,
    'ofSample',
  );
  assert.deepEqual(possible.total, [0, 1]);
  assert.equal(possible.rows[0]!.ofSample, null);
});

test('outward decimal limits cannot erase a small nonzero span', () => {
  const range: Bounds = [0.29499, 0.29501];
  assert.equal(displayBounds(range, 'en'), '29.4–29.6%');
  assert.equal(displayBounds([0, 0.00000001], 'fr'), '0,0–0,1\u202f%');
  assert.equal(displayBounds([0.29, 0.3], 'en'), '29.0–30.0%');
  assert.equal(displayBounds([0.0001, 0.0001], 'en'), '<0.1%');
  assert.equal(displayBounds(null, 'en'), '—');
});

test('CSV keeps both denominators, the two types of missing counts and primary sources', () => {
  const result = compareLobules(sample, hand, 'ofSample');
  const lines = lobulesCsv(cdmd, result).trim().split('\r\n');
  assert.equal(lines.length, 26);
  const columns = lines[0]!.split(',');
  const cells = lines.find((line) => line.includes(v))!.split(',');
  const get = (key: string) => cells[columns.indexOf(key)];
  const row = sample.find((u) => u.region.id === v)!;
  assert.equal(get('target_labels'), 'nettekoven:left:m3');
  assert.equal(get('lobule_voxels'), '3190');
  assert.equal(get('no_functional_label'), String(row.unassigned));
  assert.equal(get('all_omitted_under_1_percent'), String(row.omitted));
  assert.equal(get('sample_matching_max'), String(result.total[1]));
  assert.equal(get('fraction_of_sample_min'), String(1575 / result.total[1]));
  assert.equal(get('fraction_of_lobule_max'), String(1575 / 3190));
  assert.ok(get('functional_source')!.includes('s41467-024-52371-w'));
  assert.equal(get('functional_license'), 'CC BY-NC 3.0');
  assert.ok(get('lobule_method')!.includes('119703'));
});
