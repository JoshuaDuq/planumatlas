import assert from 'node:assert/strict';
import { test } from 'vitest';
import archived from '../../../../../data/disorder-effects.json' with { type: 'json' };
import type { Manifest } from '../../types/index.ts';
import { readModel } from './test-support.ts';
import type { DisorderEffects } from './disorder-effects.ts';
import { axisPosition, rowsFor, studyCsv, studyGrid, LICENCE } from './bilateral-effects.ts';

const m = readModel<Manifest>('cdmd/manifest.json');
const data = readModel<DisorderEffects>('cdmd/disorder-effects.json');
const volume = studyGrid(m, data, 'volume', 'en');
const cortex = studyGrid(m, data, 'thickness', 'en');
const find = (id: string) => volume.studies.find((s) => s.disorder.id === id)!;

test('both anatomies agree on the identity, coverage and threshold decisions for all 21 tables', () => {
  for (const lang of ['en', 'fr'] as const) {
    const anatomy = lang === 'en' ? m : readModel<Manifest>('mni152/manifest.json');
    const effects =
      lang === 'en' ? data : readModel<DisorderEffects>('mni152/disorder-effects.json');
    const all = [
      ...studyGrid(anatomy, effects, 'volume', lang).studies,
      ...studyGrid(anatomy, effects, 'thickness', lang).studies,
    ];
    const estimates = all.flatMap((s) => [...s.values.values()]);
    assert.equal(all.length, 21);
    assert.equal(estimates.length, 906);
    assert.equal(estimates.filter((v) => v.significant).length, 425);
    assert.equal(all.filter((s) => s.bh).length, 7);
    // One value on both sides throughout: these studies pooled the hemispheres.
    assert.deepEqual(
      all.filter((s) => s.meta.pooled).map((s) => s.disorder.id + ' ' + s.measure),
      [
        'bipolar volume',
        'depression volume',
        'ocd volume',
        'adhd volume',
        'adhd thickness',
        'autism thickness',
      ],
    );
    assert.ok(all.every((s) => s.sha256.length === 64));
  }
});

test('a withheld table gives its reason and is not a failed verification', () => {
  assert.equal(
    volume.studies.some((s) => s.disorder.id === 'autism'),
    false,
  );
  assert.equal(volume.omitted, 0);
  assert.deepEqual(volume.withheld, [
    'Autism spectrum disorder: volumes withheld. The ENIGMA Toolbox table does not match the results in its paper.',
  ]);
  assert.deepEqual(cortex.withheld, []);
});

test('a significant row that fails its paper’s own correction is marked, in the table and the CSV', () => {
  const beyond = (grid: typeof volume, id: string) => {
    const values = [...grid.studies.find((s) => s.disorder.id === id)!.values.values()];
    return [
      values.filter((v) => v.significant).length,
      values.filter((v) => v.significant && v.inPaper === false).length,
    ];
  };
  assert.deepEqual(beyond(cortex, 'parkinson'), [53, 15]);
  assert.deepEqual(beyond(volume, 'parkinson'), [9, 5]);
  assert.deepEqual(beyond(volume, 'bipolar'), [8, 2]);
  // Whelan et al. (2018): P < 1.49 × 10⁻⁴ keeps 15, 6 and 2 regions, and 7, 5 and 1 volumes.
  assert.deepEqual(beyond(cortex, 'tle-left'), [34, 19]);
  assert.deepEqual(beyond(cortex, 'tle-right'), [27, 21]);
  assert.deepEqual(beyond(cortex, 'gge'), [4, 2]);
  assert.deepEqual(beyond(volume, 'tle-left'), [10, 3]);
  assert.deepEqual(beyond(volume, 'tle-right'), [9, 4]);
  assert.deepEqual(beyond(volume, 'gge'), [7, 6]);
  assert.deepEqual(beyond(volume, 'schizophrenia'), [12, 0]);
  const csv = studyCsv(data, rowsFor(volume, 'study', 'parkinson'));
  assert.match(csv, /Left-Putamen,left,-0\.136,passed_fdr,[^\n]*,true,false,/);
  assert.match(csv, /Left-Caudate,left,-0\.071,passed_fdr,[^\n]*,false,false,/);
  const copy = structuredClone(data);
  copy.disorders.find((d) => d.id === 'parkinson')!.beyond_paper!.pop();
  assert.equal(studyGrid(m, copy, 'volume', 'en').omitted, 1);
});

test('a different source revision, threshold, failed original gate or ambiguous label blocks the affected data', () => {
  const copy = structuredClone(archived);
  copy.derivation.commit = 'unrelated';
  assert.equal(studyGrid(m, data, 'volume', 'en', copy).studies.length, 0);
  const threshold = { ...data, false_discovery_rate: 0.1 };
  assert.equal(studyGrid(m, threshold, 'volume', 'en').studies.length, 0);
  const failed = structuredClone(archived);
  failed.validation[0]!.passed = false;
  assert.equal(studyGrid(m, data, 'thickness', 'en', failed).studies.length, 0);
  const ambiguous = { regions: [...m.regions, m.regions.find((r) => r.id === 'aseg:left:17')!] };
  assert.equal(studyGrid(ambiguous, data, 'volume', 'en').studies.length, 0);
});

test('quarantine a single study on a changed estimate, flag, row, cohort, route or source file', () => {
  type Table = NonNullable<(typeof archived.disorders)[number]['measures']['volume']>;
  for (const breakTable of [
    (t: Table) => {
      t.rows[0]!.d += 0.04;
    },
    (t: Table) => {
      t.rows[0]!.significant = false;
    },
    (t: Table) => {
      t.rows[1] = t.rows[0]!;
    },
    (t: Table) => {
      t.rows[0]!.region[0] = 'none';
    },
    (t: Table) => {
      t.rows.pop();
    },
    (t: Table) => {
      t.patients = 100;
    },
    (t: Table) => {
      t.route = 'uncorrected';
    },
    (t: Table) => {
      t.file = 'another.csv';
    },
    (t: Table) => {
      t.rows[2]!.d = NaN;
    },
  ]) {
    const copy = structuredClone(archived);
    breakTable(copy.disorders[0]!.measures.volume!);
    const result = studyGrid(m, data, 'volume', 'en', copy);
    assert.equal(result.omitted, 1);
    assert.equal(
      result.studies.some((s) => s.disorder.id === 'schizophrenia'),
      false,
    );
    assert.equal(studyGrid(m, data, 'thickness', 'en', copy).omitted, 0);
  }
});

test('a reported zero, a missing estimate and an estimate below the display threshold remain distinct', () => {
  const adhd = find('adhd');
  assert.deepEqual(adhd.values.get('aseg:left:13'), { d: 0, significant: false, inPaper: null });
  assert.equal(adhd.values.has('aseg:right:43'), false);
  assert.equal(adhd.values.has('aseg:left:4'), false);
  assert.deepEqual(find('tle-left').values.get('aseg:right:53'), {
    d: -0.204,
    significant: false,
    inPaper: false,
  });
  assert.deepEqual(find('tle-left').values.get('aseg:left:17'), {
    d: -1.728,
    significant: true,
    inPaper: true,
  });
});

test('pivoting uses each source label and side, including missing paired reports and French names', () => {
  const rows = rowsFor(volume, 'pair', 'hippo');
  assert.equal(rows.length, 10);
  assert.deepEqual(
    [rows[0]!.pair.left.id, rows[0]!.pair.right.id],
    ['aseg:left:17', 'aseg:right:53'],
  );
  const frontal = rowsFor(cortex, 'pair', 'medialorbitofrontal');
  assert.equal(frontal[0]!.pair.right.id, 'desikan:right:14');
  assert.equal(rowsFor(cortex, 'study', 'depression').length, 34);
  const study = rowsFor(studyGrid(m, data, 'volume', 'fr'), 'study', 'adhd');
  assert.equal(study.length, 8);
  assert.equal(study.find((r) => r.pair.key === 'LatVent')!.pair.name, 'Ventricule latéral');
  assert.deepEqual(rowsFor(volume, 'pair', 'absent'), []);
});

test('study-specific populations, correction notices and adjustment methods stay with the right measure', () => {
  assert.equal(find('bipolar').meta.population?.en, 'bipolar I disorder');
  assert.equal(
    cortex.studies.find((s) => s.disorder.id === 'bipolar')!.meta.population?.en,
    'adults',
  );
  assert.equal(find('schizophrenia').bh, true);
  assert.equal(cortex.studies.find((s) => s.disorder.id === 'schizophrenia')!.bh, false);
  assert.deepEqual(find('adhd').corrections, ['10.1016/S2215-0366(17)30213-4']);
  assert.equal(find('ocd').corrections.length, 2);
  assert.equal(find('tle-left').corrections.length, 0);
  assert.deepEqual(find('schizophrenia').moved, ['LLatVent', 'Lpal', 'Lput', 'Lthal']);
  assert.equal(volume.studies.filter((s) => s.moved.length).length, 1);
  assert.deepEqual(
    [...volume.studies, ...cortex.studies].filter((s) => s.swapped).map((s) => s.disorder.id),
    ['autism'],
  );
});

test('one centred scale covers both extrema and keeps equal effects aligned', () => {
  assert.equal(volume.limit, 2);
  assert.deepEqual(
    [-2, -1, 0, 0.5, 2].map((d) => axisPosition(d, volume.limit)),
    [0, 25, 50, 62.5, 100],
  );
  assert.ok(axisPosition(-1.906, volume.limit) > 0);
});

test('CSV includes a licence, original files and articles, preserving zeros and both missing ventricles', () => {
  const text = studyCsv(data, rowsFor(volume, 'study', 'adhd'));
  assert.ok(text.includes('Left-Pallidum,left,0,did_not_pass_fdr'));
  assert.ok(text.includes('Right-Lateral-Ventricle,right,,not_reported'));
  assert.ok(text.includes('Left-Lateral-Ventricle,left,,not_reported'));
  assert.ok(text.includes('https://pubmed.ncbi.nlm.nih.gov/28219628/'));
  assert.ok(text.includes('https://doi.org/10.1016/S2215-0366(17)30213-4'));
  assert.ok(text.includes('adhdallages_case-controls_SubVol.csv'));
  assert.equal(text.split('Copyright (c) 2020, saratheriver').length, 2);
  assert.ok(text.includes(LICENCE.replaceAll('"', '""')));
});
