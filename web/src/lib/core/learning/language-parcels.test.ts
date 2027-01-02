import { test } from 'vitest';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { repoRoot } from '../../../../test/repo.ts';
import type { Manifest, ManifestVolume, Vec3 } from '../../types/index.ts';
import { readModel } from '../catalog/test-support.ts';
import { withoutBuild } from '../csv-test-support.ts';
import {
  coverage,
  csv,
  cutoff,
  overview,
  peopleAt,
  profile,
  rank,
  series,
  type LanguageGrids,
} from './language-parcels.ts';

function published(id: string, atlas: string) {
  const m = readModel<Manifest>(id + '/manifest.json');
  const d = readModel<{
    atlases: Record<string, ManifestVolume & { labels: LanguageGrids['labels'] }>;
  }>(id + '/tissue-labels.json').atlases[atlas]!;
  const load = (meta: ManifestVolume) => {
    const raw = gunzipSync(readFileSync(resolve(repoRoot, 'public/models', id, meta.file)));
    const data =
      meta.dtype === '<u2'
        ? new Uint16Array(raw.buffer, raw.byteOffset, raw.length / 2)
        : new Uint8Array(raw);
    return {
      data,
      shape: meta.shape as Vec3,
      affine: meta.voxel_to_surface_ras_mm,
      file: meta.file,
    };
  };
  return {
    m,
    result: profile(m, atlas, {
      anatomy: load(d),
      language: load(m.language_network!.volume),
      labels: d.labels,
    }),
  };
}
const { m, result } = published('cdmd', 'destrieux');
function tiny() {
  const ids = ['destrieux:left:74', 'destrieux:right:34', 'destrieux:left:1'];
  const manifest = { ...m, regions: m.regions.filter((r) => ids.includes(r.id)) };
  const affine = (r: number, a: number, s: number) => [
    [-1, 0, 0, r],
    [0, 0, 1, a],
    [0, -1, 0, s],
    [0, 0, 0, 1],
  ];
  const data = new Uint8Array(4 * 4 * 4);
  const labels: LanguageGrids['labels'] = [null, ids[0]!, ids[1]!, null, ids[2]!].map(
    (region_id, i) => ({
      region_id,
      source_label_id: i,
      kind: i === 0 ? 'tissue' : 'cortex',
      color: [0, 0, 0],
      hemisphere: i === 2 ? 'right' : 'left',
    }),
  );
  // Eight centres from (3,2,4) through (2,3,3) in the inner cube.
  const inner = [21, 22, 25, 26, 37, 38, 41, 42];
  inner.forEach((i, j) => (data[i] = [1, 2, 3, 1, 1, 2, 1, 3][j]!));
  data[0] = 1;
  data[63] = 1;
  const grids: LanguageGrids = {
    labels,
    anatomy: { shape: [4, 4, 4], data, affine: affine(4, 1, 5), file: 'tiny' },
    language: {
      shape: [2, 2, 2],
      data: new Uint8Array([127, 192, 26, 0, 128, 0, 128, 64]),
      affine: affine(3, 2, 4),
      file: m.language_network!.volume.file,
    },
  };
  const compute = () => profile(manifest, 'destrieux', grids);
  return { grids, compute };
}

test('conservative group bounds cover every permitted count, including the half-byte tie', () => {
  assert.deepEqual(peopleAt(127), { low: 399, high: 402 });
  assert.deepEqual(peopleAt(128), { low: 402, high: 405 });
  assert.equal(cutoff(50), 402);
  assert.equal(cutoff(10), 81);
  for (let q = 1; q <= 255; q++) {
    const possible = [];
    for (let n = 0; n <= 804; n++)
      if (Math.abs(q - (255 * n) / 804) <= 0.5 + (0.01 * 255) / 804 + 1e-12) possible.push(n);
    assert.deepEqual(peopleAt(q), { low: possible[0], high: possible.at(-1) });
  }
  assert.throws(() => peopleAt(0));
  assert.throws(() => cutoff(9));
});

test('offset crops use centres and all labelled voxels, including zero or outside the LanA crop', () => {
  const { compute } = tiny();
  const row = overview(compute(), 'both', 50, 'en').rows.find(
    (r) => r.p.id === 'destrieux:left:74',
  )!;
  assert.equal(row.p.voxels, 6);
  assert.deepEqual(row.count, { low: 2, high: 3 });
  assert.deepEqual(row.share, { low: 1 / 3, high: 0.5 });
  assert.deepEqual(row.p.position, [3, 3, 4]);
  assert.equal(row.p.max, 128);
  assert.equal(row.p.bins[128], 2);
  assert.deepEqual(series(row.p)[4], { floor: 50, low: 2, high: 3 });
  assert.deepEqual(coverage(row.p, 90), { low: 0, high: 0 });
});
test('retain explicit gaps by side, keep unsupported parcels separate from sampled zeros', () => {
  const { compute } = tiny();
  const left = overview(compute(), 'left', 25, 'fr');
  assert.deepEqual(left.total, { low: 4, high: 4 });
  assert.deepEqual(left.gap, { low: 1, high: 1 });
  assert.equal(left.rows.find((r) => r.p.id === 'destrieux:left:1')!.share, null);
  const right = overview(compute(), 'right', 90, 'en');
  assert.deepEqual(right.total, { low: 0, high: 0 });
  assert.deepEqual(right.rows.find((r) => r.p.region)!.share, { low: 0, high: 0 });
  assert.ok(left.rows.every((r) => r.p.side === 'left'));
});

test('reject fractional registration, a flipped basis, crop overflow, tissue hits and duplicate codes', () => {
  for (const [i, j, value] of [
    [0, 3, 3.1],
    [2, 1, 1],
    [1, 3, 8],
  ] as const) {
    const { grids, compute } = tiny();
    (grids.language.affine as number[][])[i]![j] = value;
    assert.throws(compute, /orientation|outside/);
  }
  const { grids, compute } = tiny();
  grids.anatomy.data[21] = 0;
  assert.throws(compute, /without a cortical/);
  const next = tiny();
  next.grids.labels = [...next.grids.labels, next.grids.labels[1]!];
  assert.throws(next.compute, /Ambiguous/);
});

test('the two original Destrieux dictionaries reproduce direct LanA byte counts and maximum coordinates', () => {
  for (const [data, at10, at25, above, ambiguous, largest, peak, center] of [
    [result, 117676, 43641, 14246, 197, 4385, 229, [-46, 2, 18]],
    [published('mni152', 'destrieux').result, 144639, 55310, 18434, 302, 5084, 230, [-48, 6, -27]],
  ] as const) {
    assert.deepEqual(overview(data, 'both', 10, 'en').total, { low: at10, high: at10 });
    assert.deepEqual(overview(data, 'both', 25, 'en').total, { low: at25, high: at25 });
    const rows = overview(data, 'both', 50, 'fr');
    assert.deepEqual(rows.total, { low: above, high: above + ambiguous });
    const top = rank(rows.rows, '', 'count')[0]!;
    assert.equal(top.p.id, 'destrieux:left:74');
    assert.equal(top.count.low, largest);
    assert.equal(top.p.max, peak);
    assert.deepEqual(top.p.position, center);
  }
});

test('Julich gaps keep the total for each side unchanged on CDMD', () => {
  const julich = published('cdmd', 'julich').result;
  let unassigned = 0;
  for (const side of ['left', 'right'] as const) {
    const x = overview(julich, side, 50, 'en');
    assert.deepEqual(x.total, overview(result, side, 50, 'en').total);
    assert.ok(x.gap.low > 0 && x.gap.low < x.total.low);
    unassigned += x.rows
      .filter((r) => !r.p.region)
      .reduce((n, r) => n + r.p.bins.reduce((a, b) => a + b, 0), 0);
  }
  assert.equal(unassigned, 90829);
});

test('sort by the selected quantity, fold accents and look up a label by exact id', () => {
  const { compute } = tiny();
  const { rows } = overview(compute(), 'both', 50, 'fr');
  const ranked = rank(rows, '', 'peak');
  assert.equal(ranked[0]!.p.id, 'destrieux:right:34');
  assert.equal(rank(rows, '', 'count')[0]!.p.id, 'destrieux:left:74');
  assert.equal(rank(rows, '', 'share')[0]!.p.id, 'destrieux:right:34');
  assert.equal(rank(rows, 'destrieux:left:74', 'count').length, 1);
  assert.equal(rank([{ ...ranked[0]!, name: 'Pôle de l’insula' }], "l'insula", 'share').length, 1);
  assert.equal(
    rank([{ ...ranked[0]!, name: 'Région témoin' }], 'REGION temoin', 'share').length,
    1,
  );
  assert.equal(ranked.length, 3);
});

test('a complete ID takes precedence over longer labels with the same prefix', () => {
  const { rows } = overview(result, 'both', 50, 'en');
  assert.deepEqual(
    rank(rows, '  Destrieux:left:1  ', 'count').map((x) => x.p.id),
    ['destrieux:left:1'],
  );
});

test('CSV keeps both endpoints, distinguishes missing denominators, and carries the map attribution', () => {
  const data = tiny().compute();
  const lines = csv(m, data, 'left', 50, '').trim().split('\r\n');
  assert.equal(lines.length, 4);
  assert.match(lines[0]!, /minimum_people,cortical_label_voxels,above_min_voxels,above_max_voxels/);
  const hit = lines.find((x) => x.includes('destrieux:left:74'))!;
  assert.match(hit, /,804,50,402,6,2,3,0.3333333333333333,0.5,128,402,405,2,3,3,4,1,/);
  assert.match(hit, /10\.6084\/m9\.figshare\.20425209\.v1.*Lipkin et al. 2022.*CC BY 4.0/);
  assert.match(
    lines.find((x) => x.includes('unassigned:left'))!,
    /,804,50,402,,0,0,,,/,
  );
  assert.throws(
    () => csv(m, { ...data, atlas: 'hcp-mmp' }, 'both', 50, ''),
    /credit|acknowledgement/,
  );
});

test('CSV gives the scale its voxels are drawn at: 0.9 on the MNI template, 1 on a person', () => {
  const data = tiny().compute();
  const { coordinate_spaces } = readModel<Manifest>('mni152/manifest.json');
  for (const [manifest, scale] of [
    [m, '1'],
    [{ ...m, coordinate_spaces }, '0.9'],
  ] as const) {
    const [header, ...rows] = withoutBuild(csv(manifest, data, 'left', 50, ''))
      .trimEnd()
      .split('\r\n');
    assert.ok(header!.endsWith(',drawn_scale'));
    assert.ok(rows.every((row) => row.endsWith(`,${scale}`)));
  }
});

test('CSV gives the first maximum in MNI millimetres too on the template, and in surface RAS alone on a person', () => {
  const data = tiny().compute();
  const { coordinate_spaces } = readModel<Manifest>('mni152/manifest.json');
  const first = (manifest: Manifest) => {
    const [header, ...rows] = csv(manifest, data, 'left', 50, '').trim().split('\r\n');
    // No cell before the positions holds a comma.
    const row = rows.find((line) => line.includes('destrieux:left:74'))!.split(',');
    return Object.fromEntries(
      header!
        .split(',')
        .map((key, index) => [key, row[index]!] as const)
        .filter(([key]) => key.startsWith('first_max')),
    );
  };
  const person = first(m);
  assert.deepEqual(Object.keys(person), [
    'first_max_surface_r_mm',
    'first_max_surface_a_mm',
    'first_max_surface_s_mm',
  ]);
  const template = first({ ...m, coordinate_spaces });
  assert.deepEqual({ ...template, ...person }, template);
  for (const [axis, shift, surface] of [
    ['x', -0.45, 'r'],
    ['y', 15.75, 'a'],
    ['z', -16.65, 's'],
  ] as const) {
    const mni = template[`first_max_mni152nlin2009casym_${axis}_mm`]!;
    assert.notEqual(mni, '');
    const ras = Number(template[`first_max_surface_${surface}_mm`]);
    assert.ok(Math.abs(0.9 * Number(mni) + shift - ras) < 1e-4, `${mni} ${ras}`);
  }
});
