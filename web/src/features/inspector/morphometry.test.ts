import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { Manifest, Region } from '../../lib/types/index.ts';
import { readModel } from '../../lib/core/catalog/test-support.ts';
import { readRegionThickness } from '../../lib/core/catalog/cortical-thickness.ts';
import {
  compareSides,
  measures,
  selectPairs,
  pairsCsv,
  morphometrySources,
  sets,
  type Pair,
} from './morphometry.ts';

const cdmd = readModel<Manifest>('cdmd/manifest.json');
const mni = readModel<Manifest>('mni152/manifest.json');
const regions = new Map(cdmd.regions.map((r) => [r.id, r]));
const thickness = readRegionThickness(readModel('cdmd/cortical-thickness.json'), regions);
const deep = compareSides(cdmd, 'aseg', 'volume', 'en');
const hip = deep.pairs.find((r) => r.left.id === 'aseg:left:17')!;
const subset = (...regions: Region[]): Manifest => ({ ...cdmd, regions });
const first = regions.get('desikan:left:1')!;
const other = regions.get('desikan:right:1')!;

test('only explicitly supported sets pair, with surface coverage accounted for separately on each anatomy', () => {
  assert.deepEqual(sets, [
    'destrieux',
    'desikan',
    'hcp-mmp',
    'julich',
    'learning',
    'aseg',
    'nextbrain',
  ]);
  for (const m of [cdmd, mni]) {
    assert.deepEqual(measures(m, 'schaefer'), []);
    assert.throws(() => compareSides(m, 'schaefer', 'area', 'en'), RangeError);
    // One HCP-MMP and five Julich-Brain pairs hold an area projected over the hippocampus.
    const expected = [74, 34, 179, 133, 48, 12, m === cdmd ? 120 : 125];
    for (const [i, atlas] of sets.entries()) {
      const result = compareSides(m, atlas, i < 4 ? 'area' : 'volume', 'en');
      assert.equal(result.pairs.length, expected[i], atlas);
      const ids = [
        ...result.pairs.flatMap((p) => [p.left.id, p.right.id]),
        ...result.omitted.map((o) => o.region.id),
      ];
      assert.equal(new Set(ids).size, ids.length);
      assert.deepEqual(
        new Set(ids),
        new Set(
          m.regions
            .filter((r) => r.atlas === atlas && (r.kind === 'structure' || r.kind === 'cortex'))
            .map((r) => r.id),
        ),
      );
      for (const p of result.pairs) {
        assert.equal(p.left.hemisphere, 'left');
        assert.equal(p.right.hemisphere, 'right');
        assert.equal(p.left.source_atlas, p.right.source_atlas);
        assert.equal(
          p.left.source_name!.replace(/^(Left-|L_)/, ''),
          p.right.source_name!.replace(/^(Right-|R_)/, ''),
        );
      }
    }
  }
});

test('aseg joins across different numeric IDs by side-checked names and uses voxel volumes, with midline excluded', () => {
  assert.deepEqual([hip.right.id, hip.a, hip.b, hip.delta], ['aseg:right:53', 4086, 4045, 41]);
  assert.ok(Math.abs(hip.index - 8200 / 8131) < 1e-12);
  assert.equal(deep.omitted.filter((o) => o.reason === 'midline').length, 8);
  const result = compareSides(
    subset(hip.left, { ...hip.right, source_name: hip.left.source_name }),
    'aseg',
    'volume',
    'en',
  );
  assert.equal(result.omitted.find((o) => o.region.id === hip.right.id)?.reason, 'label');
  assert.equal(result.pairs.length, 0);
});

test('a repeated name, wrong source or even a punctuation mismatch is never resolved by order or numeric ID', () => {
  const dup = compareSides(
    subset(first, other, { ...first, id: 'third', surface_area_mm2: 0 }),
    'desikan',
    'area',
    'en',
  );
  assert.equal(dup.pairs.length, 0);
  assert.deepEqual(
    dup.omitted.map((o) => o.reason),
    ['unpaired', 'unpaired', 'unpaired'],
  );
  const c = compareSides(cdmd, 'learning', 'volume', 'en').pairs.find(
    (p) => p.left.source_atlas === 'cerebnet',
  )!;
  assert.equal(
    compareSides(subset(c.left, { ...c.right, source_atlas: 'aseg' }), 'learning', 'volume', 'en')
      .pairs.length,
    0,
  );
  assert.deepEqual(
    compareSides(cdmd, 'julich', 'area', 'en')
      .omitted.map((r) => r.region.id)
      .sort(),
    ['left', 'right']
      .flatMap((side) => [23, 24, 26, 27, 64, 145].map((n) => `julich:${side}:${n}`))
      .sort(),
  );
});

test('a NextBrain structure is compared on its own volume, not on the voxels drawn', () => {
  const pair = compareSides(cdmd, 'learning', 'volume', 'en').pairs[0]!;
  const own = { posterior_volume_mm3: 30 };
  const [compared] = compareSides(
    subset({ ...pair.left, ...own }, { ...pair.right, posterior_volume_mm3: 10 }),
    'learning',
    'volume',
    'en',
  ).pairs;
  assert.deepEqual([compared!.a, compared!.b, compared!.index], [30, 10, 100]);
});

test('surface area uses the mesh, signs reverse and the denominator is the mean even on strongly unequal sides', () => {
  const get = (a: number, b: number) =>
    compareSides(
      subset({ ...first, surface_area_mm2: a }, { ...other, surface_area_mm2: b }),
      'desikan',
      'area',
      'en',
    );
  assert.equal(get(3, 1).pairs[0]!.index, 100);
  assert.equal(get(1, 3).pairs[0]!.index, -100);
  assert.equal(get(5, 5).extent, 0);
  assert.equal(get(1, 3).extent, 100);
  for (const x of [0, -1, NaN, Infinity]) {
    assert.equal(get(x, 3).pairs.length, 0);
    assert.deepEqual(
      get(1, x).omitted.map((o) => o.reason),
      ['invalid', 'invalid'],
    );
  }
  const a = compareSides(cdmd, 'desikan', 'area', 'en').pairs.find((r) => r.left.id === first.id)!;
  assert.deepEqual([a.a, a.b], [915.659717706024, 655.2344410751786]);
});

test('mean thickness carries vertex SD and drops whole pairs for nonpositive, absent or invalid readings', () => {
  const data = compareSides(cdmd, 'desikan', 'thickness', 'fr', thickness);
  const p = data.pairs.find((r) => r.left.id === first.id)!;
  assert.deepEqual([p.a, p.b, p.sd], [2.575, 2.612, [0.475, 0.442]]);
  const sub = subset(first, other);
  for (const bad of [
    undefined,
    { mean: 5.001, sd: 0.1 },
    { mean: 3, sd: -0.1 },
    { mean: 3, sd: Infinity },
  ]) {
    const changed = new Map(thickness);
    if (bad) changed.set(first.id, bad);
    else changed.delete(first.id);
    assert.equal(compareSides(sub, 'desikan', 'thickness', 'fr', changed).pairs.length, 0);
  }
  const j = compareSides(cdmd, 'julich', 'thickness', 'en', thickness);
  assert.equal(j.pairs.length, 133);
  // CA2, CA3, DG, CA1 and the subicular complex: under half measured on one side or both.
  assert.deepEqual(
    j.omitted
      .filter((o) => o.reason === 'invalid')
      .map((o) => o.region.id)
      .sort(),
    ['left', 'right'].flatMap((side) =>
      [23, 24, 26, 27, 64].map((area) => `julich:${side}:${area}`),
    ),
  );
  assert.throws(() => compareSides(mni, 'julich', 'thickness', 'en', thickness), RangeError);
  assert.throws(() => compareSides(cdmd, 'julich', 'thickness', 'en'), RangeError);
  assert.throws(() => compareSides(cdmd, 'learning', 'area', 'en'), RangeError);
});

test('ID columns accept either side, deduplicate pairs, report misses and intersect with accented bilingual search', () => {
  const select = (q: string, ids: string) => selectPairs(deep, q, ids, 'name', 'en');
  const list =
    'id\r\naseg:right:53\naseg:left:17,aseg:left:17;aseg:left:11\taseg:midline:14\naseg:left:999';
  const all = select('', list);
  assert.equal(all.requested, 5);
  assert.deepEqual(
    all.rows.map((p) => p.left.id),
    ['aseg:left:11', 'aseg:left:17'],
  );
  assert.deepEqual(all.missing, ['aseg:midline:14', 'aseg:left:999']);
  assert.deepEqual(
    select('caude', list).rows.map((p) => p.left.id),
    ['aseg:left:11'],
  );
  assert.deepEqual(select('hippo', 'region_id\naseg:right:53').rows, [hip]);
  assert.equal(select('', 'id').rows.length, 0);
  assert.equal(select('', 'aseg:left:1').rows.length, 0);
  assert.equal(select('', 'aseg:left:17no').rows.length, 0);
});

test('signed, relative and absolute orderings use unrounded measurements on one stable scale', () => {
  const initial = deep.pairs.slice();
  assert.equal(selectPairs(deep, '', '', 'current', 'en', hip.right.id).rows[0], hip);
  assert.equal(selectPairs(deep, '', '', 'current', 'fr', hip.left.id).rows[0], hip);
  for (const [order, key] of [
    ['left', (r: Pair) => r.index],
    ['right', (r: Pair) => -r.index],
    ['magnitude', (r: Pair) => Math.abs(r.index)],
    ['difference', (r: Pair) => Math.abs(r.delta)],
  ] as const) {
    const { rows } = selectPairs(deep, '', '', order, 'en');
    assert.deepEqual(
      rows.map(key),
      initial.map(key).sort((a, b) => b - a),
    );
  }
  assert.equal(
    deep.extent,
    Math.max(...initial.map((r) => Math.abs((200 * (r.a - r.b)) / (r.a + r.b)))),
  );
  assert.deepEqual(deep.pairs, initial);
});

test('filtered exports preserve both exact source IDs, precision, scale, method, anatomy and required HCP credit', () => {
  const raw = pairsCsv(cdmd, deep, [hip], '');
  assert.equal(raw.trim().split('\r\n').length, 2);
  assert.ok(
    raw.includes(
      'aseg:left:17,aseg:right:53,Left-Hippocampus,Right-Hippocampus,volume,mm³,4086,4045,41,' +
        hip.index,
    ),
  );
  assert.ok(raw.includes('models/cdmd/manifest.json'));
  assert.ok(raw.includes('10.1073/pnas.1718418115'));
  assert.equal(pairsCsv(cdmd, deep, [], ''), '');
  const h = compareSides(cdmd, 'hcp-mmp', 'thickness', 'en', thickness);
  assert.throws(() => pairsCsv(cdmd, h, h.pairs.slice(0, 1), ''), /credit/);
  const row = h.pairs[0]!;
  const csv = pairsCsv(cdmd, h, [row], 'Acknowledged, fully');
  assert.ok(csv.includes(',' + row.sd!.join(',') + ',models/cdmd/cortical-thickness.json'));
  assert.ok(csv.includes('10.1073/pnas.200033797'));
  assert.ok(csv.includes('"Acknowledged, fully"'));
  assert.ok(
    morphometrySources(mni, 'desikan', 'area').some((url) => url.endsWith('s00429-025-02989-3')),
  );
  assert.ok(morphometrySources(mni, 'learning', 'volume').some((url) => url.endsWith('119703')));
});

test('surface areas of the parcels projected over the hippocampus are not compared', () => {
  const { pairs, omitted } = compareSides(cdmd, 'hcp-mmp', 'area', 'en');
  assert.ok(pairs.length > 170);
  assert.deepEqual(
    omitted
      .filter(({ region }) => region.source_name!.endsWith('_H_ROI'))
      .map(({ reason }) => reason),
    ['invalid', 'invalid'],
  );
});
