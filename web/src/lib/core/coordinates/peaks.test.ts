import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readModel } from '../catalog/test-support.ts';
import type { JulichTable } from '../../types/index.ts';
import { type JulichField, type Probability } from './julich-probabilities.ts';
import { parsePeaks, PEAK_LIMIT, peakSource, samplePeaks, filterPeaks, peaksCsv } from './peaks.ts';

test('paper punctuation, spreadsheet tabs, decimals and blank lines preserve original line numbers', () => {
  const data = parsePeaks('X Y Z\r\n\n(−42, 22, 6)\n−41,5\t22,5\t5,5\n[1; 2; 3] mm\n-8 -90 0');
  assert.deepEqual(data, {
    peaks: [
      { line: 3, id: '', point: [-42, 22, 6] },
      { line: 4, id: '', point: [-41.5, 22.5, 5.5] },
      { line: 5, id: '', point: [1, 2, 3] },
      { line: 6, id: '', point: [-8, -90, 0] },
    ],
    invalid: [],
    tooMany: false,
  });
});
test('IDs require a header. Missing columns, leading statistics and unsafe workbook labels never shift coordinates', () => {
  const sheet = parsePeaks('ID\tx\ty\tz\nRégion 1\t1\t2\t3\n=1\t1\t2\t3\nA\t\t1\t2\n2\t3\t4\t5\t6');
  assert.deepEqual(sheet.peaks, [{ id: 'Région 1', line: 2, point: [1, 2, 3] }]);
  assert.deepEqual(sheet.invalid, [3, 4, 5]);
  assert.deepEqual(parsePeaks('ID;x;y;z\nA;1,5;0;6').peaks[0].point, [1.5, 0, 6]);
  assert.deepEqual(
    parsePeaks('1 2 3 4\n1\t\t2\t3\n1,,2,3\n1,2 3\nA,1,2,3\nNaN 0 0\n' + '9'.repeat(315) + ' 0 0')
      .invalid,
    [1, 2, 3, 4, 5, 6, 7],
  );
});
test('the row limit never truncates a published table silently', () => {
  const full = '1 2 3\n'.repeat(PEAK_LIMIT);
  assert.equal(parsePeaks(full).peaks.length, PEAK_LIMIT);
  assert.deepEqual(parsePeaks(full + '1 2 3'), { peaks: [], invalid: [], tooMany: true });
});
test('reader attribution accepts a bare or linked DOI and PMID, and declines a malformed citation', () => {
  assert.equal(
    peakSource('https://doi.org/10.1126/science.abb4588'),
    'doi:10.1126/science.abb4588',
  );
  assert.equal(peakSource('10.25493/KNSN-XB4'), 'doi:10.25493/KNSN-XB4');
  assert.equal(peakSource('pmid: 32732281'), 'pmid:32732281');
  assert.equal(peakSource(' '), '');
  assert.equal(peakSource('10.1234/has spaces'), null);
  assert.equal(peakSource('0'), null);
});

const table = readModel<JulichTable>('mni152nlin2009casym/julich-probabilities.json');
const locations = parsePeaks(
  'id,x,y,z\nA,-24,-4,-20\nB,0,0,0\nC,-24.1,-4,-20\nD,100,0,0\nE,105,0,0\nF,-42,22,6',
).peaks;
// The same map indexes and bytes as the checked-in source reference points. Sampling itself
// is checked against all eleven coordinates in julich-probabilities.test.ts.
const map = (i: number, value: number): Probability => ({
  area: table.areas[i],
  probability: value / 255,
});
const field: JulichField = {
  table,
  at: (point) => field.sample(point).rows,
  sample: ([x]) => {
    if (x > 96) return { status: 'outside-grid', centre: null, rows: [] };
    if (!x) return { status: 'below-floor', centre: [0, 0, 0], rows: [] };
    if (x === -42)
      return { status: 'listed', centre: [-42, 22, 6], rows: [map(176, 138), map(178, 58)] };
    return {
      status: 'listed',
      centre: [-24, -4, -20],
      rows: [map(312, 253), map(6, 161), map(4, 80)],
    };
  },
};
const rows = samplePeaks(field, locations);
test('voxel reuse is symmetric without merging peaks, and two grid misses are never duplicates', () => {
  assert.deepEqual(
    rows.map((row) => row.sameVoxel),
    [[4], [], [2], [], [], []],
  );
  assert.deepEqual(rows[2].point, [-24.1, -4, -20]);
  assert.throws(
    () => samplePeaks({ ...field, table: { ...table, space: 'different' } }, locations),
    /template/,
  );
});
test('a gap can overlap mapped areas. Filters preserve every qualifying line in paper order', () => {
  const ids = (filter: Parameters<typeof filterPeaks>[1]) =>
    filterPeaks(rows, filter)
      .map((row) => row.id)
      .join('');
  assert.equal(ids('all'), 'ABCDEF');
  assert.equal(ids('multiple'), 'ACF');
  assert.equal(ids('gap'), 'AC');
  assert.equal(ids('shared'), 'AC');
  assert.equal(ids('empty'), 'BDE');
});
test('long CSV includes both grid misses and the below-floor row, exact map values, original and sampled mm, credits and reuse terms', () => {
  const csv = peaksCsv(rows, table, 'pmid:32732281');
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 12);
  assert.match(lines[1], /2,A,pmid:32732281,MNI152NLin2009cAsym,-24,-4,-20,-24,-4,-20,4,listed/);
  assert.ok(lines[1].includes(',gap,' + 253 / 255 + ',253,255,0.1,'));
  assert.ok(lines[2].includes(',' + 161 / 255 + ',161,255,'));
  assert.match(lines[4], /below-floor,,,,,,255/);
  assert.match(lines[5], /,-24.1,-4,-20,-24,-4,-20,2,listed/);
  assert.match(lines[8], /100,0,0,,,,,outside-grid/);
  assert.match(lines[9], /105,0,0,,,,,outside-grid/);
  for (const name of [table.dataset, table.citations[0], table.license, 'Amunts', '1/255'])
    assert.ok(lines[1].includes(name));
  assert.throws(() => peaksCsv([], table, ''), RangeError);
});
