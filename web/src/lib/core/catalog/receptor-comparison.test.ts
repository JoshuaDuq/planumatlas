import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Manifest } from '../../types/index.ts';
import { withoutBuild } from '../csv-test-support.ts';
import { readModel } from './test-support.ts';
import { fingerprintsOf, type ReceptorFingerprints } from './receptor-fingerprints.ts';
import {
  RECEPTOR_LICENCE,
  receptorSeries,
  receptorPairs,
  sampleInfo,
  profileCsv,
  seriesCsv,
} from './receptor-comparison.ts';

const data = readModel<ReceptorFingerprints>('cdmd/receptor-fingerprints.json');
const series = receptorSeries(data);
const sample = (key: string) => data.datasets.find((d) => d.key === key)!;
const [dorsal, ventral] = fingerprintsOf(data, 'julich:left:2');
const pair = receptorPairs(series, dorsal, ventral);
const find = (id: string) => series.find((s) => s.receptor.id === id)!;
const value = (id: string, key: string) => find(id).readings.find((r) => r.sample.key === key)!;

test('isolates the original datasets from repeated atlas, hemisphere and subdivision labels', () => {
  const all = find('AMPA');
  assert.equal(all.readings.length, 36);
  assert.equal(all.readings.filter((r) => r.sample.key === 'Pu').length, 1);
  assert.equal(all.readings[0].sample.key, 'Pu');
  assert.equal(value('AMPA', '3b').share, 327 / 632);
  assert.equal(all.measured, 36);
  assert.deepEqual(series.map((s) => s.transmitter.id).slice(0, 5), [
    'glutamate',
    'glutamate',
    'glutamate',
    'glutamate',
    'gaba',
  ]);
});

test('orders the measured subset, keeps missing observations and preserves equal-mean source order', () => {
  const a1 = find('A1');
  assert.equal(a1.measured, 6);
  assert.deepEqual(
    a1.readings.slice(0, 6).map((r) => r.sample.key),
    ['ifj2', 'ifj1', 'ifs3', 'ifs2', 'ifs4', 'ifs1'],
  );
  assert.ok(
    a1.readings
      .slice(6)
      .every((r) => r.status === 'unmeasured' && r.share === null && r.mean === null),
  );
  const tied = receptorSeries({
    ...data,
    datasets: [sample('44v'), { ...sample('44d'), receptors: sample('44v').receptors }],
  });
  assert.deepEqual(
    tied[0].readings.map((r) => r.sample.key),
    ['44v', '44d'],
  );
});

test('subtracts means in the chosen direction for the same receptor, including a measured zero difference', () => {
  assert.equal(pair.length, 17);
  assert.equal(pair[0].difference, 295 - 492);
  assert.equal(pair.find((p) => p.series.receptor.id === 'alpha2')!.difference, 417 - 179);
  assert.equal(receptorPairs(series, ventral, dorsal)[0].difference, 197);
  const same = receptorPairs(series, dorsal, dorsal);
  assert.equal(same[0].b, null);
  const equal = receptorSeries({
    ...data,
    datasets: [dorsal, { ...ventral, receptors: dorsal.receptors }],
  });
  assert.equal(receptorPairs(equal, dorsal, ventral)[0].difference, 0);
});

test('missing means suppress a difference in either direction and missing SDs do not', () => {
  const withA1 = sample('ifs1');
  for (const [a, b] of [
    [withA1, dorsal],
    [dorsal, withA1],
    [dorsal, ventral],
  ]) {
    assert.equal(
      receptorPairs(series, a, b).find((p) => p.series.receptor.id === 'A1')!.difference,
      null,
    );
  }
  const rows = receptorPairs(series, withA1, sample('PF'));
  assert.equal(rows.find((p) => p.series.receptor.id === 'D1')!.difference, 35);
  assert.equal(rows.find((p) => p.series.receptor.id === 'alpha2')!.difference, 368);
});

test('a withheld SD stays separate from an unpublished SD, an unmeasured receptor and a published zero', () => {
  assert.equal(value('D1', 'ifs1').status, 'withheld');
  assert.equal(value('D1', 'ifs1').sd, null);
  assert.equal(value('alpha2', 'PF').status, 'unpublished');
  assert.equal(value('A1', 'PF').status, 'unmeasured');
  const zero = receptorSeries({
    ...data,
    datasets: [{ ...dorsal, receptors: { AMPA: { mean: 1, sd: 0 } } }],
  })[0].readings[0];
  assert.equal(zero.sd, 0);
  assert.equal(zero.status, 'reported');
});

test('sample summaries count donors independently of the number of hemispheres', () => {
  assert.deepEqual(sampleInfo(dorsal), { donors: 3, ages: '72–77', left: 1, right: 3 });
  assert.deepEqual(sampleInfo({ ...dorsal, donors: [dorsal.donors[0]] }), {
    donors: 1,
    ages: '77',
    left: 1,
    right: 3,
  });
});

test('paired exports preserve distinct sample DOIs, raw SDs and one signed difference per receptor', () => {
  const lines = withoutBuild(profileCsv(data, pair)).trim().split('\r\n');
  assert.equal(lines.length, 35);
  assert.ok(lines[1].includes(',492,70,reported,3,72–77,1,3,' + dorsal.doi));
  assert.ok(lines[1].endsWith(',A,'));
  assert.ok(lines[2].includes(ventral.doi));
  assert.ok(lines[2].includes('Zilles, Palomero-Gallagher et al. · EBRAINS · tabulated by Planum'));
  assert.ok(lines[2].endsWith(',B,-197'));
  assert.ok(lines.at(-1)!.includes(',fmol/mg,,,unmeasured,'));
  assert.ok(lines.at(-1)!.endsWith(',B,'));
  assert.equal(profileCsv(data, receptorPairs(series, dorsal)).trim().split('\r\n').length, 18);
});

test('one-receptor exports include unavailable samples and never publish the suppressed SD', () => {
  const lines = withoutBuild(seriesCsv(data, find('D1')))
    .trim()
    .split('\r\n');
  assert.equal(lines.length, 37);
  const ifs1 = lines.find((line) => line.startsWith('ifs1,'))!;
  assert.ok(ifs1.includes(',78,,withheld,'));
  assert.ok(ifs1.includes('Ruland, Palomero-Gallagher, Amunts · EBRAINS'));
  assert.ok(seriesCsv(data, find('A1')).includes(',fmol/mg,,,unmeasured,'));
  assert.ok(lines.every((line, i) => !i || line.endsWith(',' + RECEPTOR_LICENCE)));
  for (const id of ['mni152', 'cdmd']) {
    const manifest = readModel<Manifest>(id + '/manifest.json');
    assert.equal(manifest.receptor_fingerprints!.license, RECEPTOR_LICENCE);
    assert.deepEqual(
      readModel<ReceptorFingerprints>(id + '/receptor-fingerprints.json').datasets,
      data.datasets,
    );
  }
});
