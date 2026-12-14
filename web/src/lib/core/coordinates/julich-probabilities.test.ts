import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { afterEach, test, vi } from 'vitest';
import { readRepoJson, repoRoot } from '../../../../test/repo.ts';
import type { JulichArea, JulichTable, Manifest } from '../../types/index.ts';
import { createJulichField, loadJulichField } from './julich-probabilities.ts';
import type { Coordinate } from './parse.ts';

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const area = (name: string, hemisphere: 'left' | 'right', kind: JulichArea['kind']) => ({
  name,
  hemisphere,
  kind,
  brains: 10,
});
const AREAS = [
  area('A', 'left', 'cortical'),
  area('A', 'right', 'cortical'),
  area('Gap', 'left', 'gap'),
  area('Gap', 'right', 'gap'),
];

/** A 4 × 3 × 2 grid at x = −2…1 mm, its crop the first two rows of y; `cells` maps a crop cell to its (map, value) pairs. */
function synthetic(cells: Record<number, [number, number][]>) {
  const shape = [4, 2, 2];
  const counts = new Uint8Array(16);
  const entries = Object.entries(cells)
    .sort(([a], [b]) => Number(a) - Number(b))
    .flatMap(([cell, pairs]) => {
      counts[Number(cell)] = pairs.length;
      return pairs;
    });
  const payload = new Uint8Array(16 + 3 * entries.length);
  payload.set(counts);
  const view = new DataView(payload.buffer);
  entries.forEach(([map, value], i) => {
    view.setUint16(16 + 2 * i, map, true);
    payload[16 + 2 * entries.length + i] = value;
  });
  const table = {
    label: 'Julich-Brain probability maps',
    version: '3.1',
    space: 'mni152nlin2009casym',
    dataset: 'https://doi.org/x',
    citations: [],
    license: 'CC BY-NC-SA 4.0',
    grid: {
      shape: [4, 3, 2],
      voxel_to_mni_mm: [
        [1, 0, 0, -2],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
        [0, 0, 0, 1],
      ],
    },
    steps: 255,
    display_floor: 0.1,
    field: {
      file: 'julich-probabilities.field',
      compression: 'gzip',
      byte_length: payload.byteLength,
      sha256: '',
      decoded_sha256: sha(payload),
      corner: [0, 0, 0],
      shape,
      entries: entries.length,
    },
    areas: AREAS,
    method: '',
  } satisfies JulichTable;
  return { table, payload };
}

// Cell = x + 4 (y + 2 z).
const CELLS: Record<number, [number, number][]> = {
  0: [
    [0, 204],
    [2, 230],
  ],
  // Under the floor (25/255) and just over it (26/255).
  9: [
    [0, 25],
    [2, 26],
  ],
  15: [
    [1, 255],
    [3, 255],
  ],
};

const names = (rows: { area: JulichArea; probability: number }[]) =>
  rows.map(({ area, probability }) => `${area.name} ${area.hemisphere} ${probability.toFixed(3)}`);

test('a coordinate reads its nearest voxel, rounding halves up, the most probable area first', () => {
  const { table, payload } = synthetic(CELLS);
  const field = createJulichField(table, payload.buffer);
  assert.deepEqual(names(field.at([-2.4, 0.4, -0.4])), ['Gap left 0.902', 'A left 0.800']);
  // −2.5 mm is voxel −0.5, rounded up to 0; −1.5 mm and z 0.5 round up to x 1 and z 1.
  assert.deepEqual(names(field.at([-2.5, 0, 0])), names(field.at([-2.4, 0.4, -0.4])));
  assert.deepEqual(names(field.at([-1.5, 0, 0.5])), ['Gap left 0.102']);
  // Equal probabilities keep the maps' order.
  assert.deepEqual(names(field.at([1, 1, 1])), ['A right 1.000', 'Gap right 1.000']);
  // Off the grid, and on the grid but beyond the crop.
  assert.deepEqual(field.at([-2.51, 0, 0]), []);
  assert.deepEqual(field.at([0, 2, 0]), []);
});

test('peak sampling distinguishes a grid miss, a crop miss and no listed map at the nearest voxel', () => {
  const { table, payload } = synthetic(CELLS);
  const field = createJulichField(table, payload.buffer);
  assert.deepEqual(field.sample([-2.51, 0, 0]), { status: 'outside-grid', centre: null, rows: [] });
  assert.deepEqual(field.sample([0, 2, 0]), {
    status: 'outside-crop',
    centre: [0, 2, 0],
    rows: [],
  });
  assert.deepEqual(field.sample([-0.5, 0, 0]), {
    status: 'below-floor',
    centre: [0, 0, 0],
    rows: [],
  });
  const hit = field.sample([-1.5, 0, 0.5]);
  assert.deepEqual(hit.centre, [-1, 0, 1]);
  assert.equal(hit.status, 'listed');
  assert.deepEqual(names(hit.rows), ['Gap left 0.102']);
});

test('the first and last voxel of an offset block read their own entries, including across empty blocks', () => {
  const { table } = synthetic({});
  const size = 6146;
  const points = [0, 2047, 2048, 4095, 6144, 6145];
  const payload = new Uint8Array(size + 3 * points.length);
  const view = new DataView(payload.buffer);
  points.forEach((index, i) => {
    payload[index] = 1;
    view.setUint16(size + i * 2, i % 4, true);
    payload[size + points.length * 2 + i] = 100 + i;
  });
  table.grid.shape = table.field.shape = [size, 1, 1];
  table.field.entries = points.length;
  const field = createJulichField(table, payload.buffer);
  for (const i of [4, 2, 5, 0, 3, 1]) {
    assert.deepEqual(field.sample([points[i]! - 2, 0, 0]).rows, [
      { area: AREAS[i % 4], probability: (100 + i) / 255 },
    ]);
  }
});

test('a field whose bytes do not match its table is refused', () => {
  const { table, payload } = synthetic(CELLS);
  assert.throws(() => createJulichField(table, payload.slice(1).buffer), /length/);
  const shifted = payload.slice();
  shifted[0] = 3;
  shifted[1] = 0;
  assert.throws(() => createJulichField(table, shifted.buffer), /counts/);
  const unlisted = synthetic({ 0: [[4, 255]] });
  assert.throws(
    () => createJulichField(unlisted.table, unlisted.payload.buffer).at([-2, 0, 0]),
    /unlisted/,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('the table and field are checked before use, and a failed download is tried again', async () => {
  const { table, payload } = synthetic(CELLS);
  const compressed = gzipSync(payload);
  const published = { ...table, field: { ...table.field, sha256: sha(compressed) } };
  const tableBytes = new TextEncoder().encode(JSON.stringify(published));
  const record = {
    label: table.label,
    table_file: '../shared/julich-probabilities.json',
    sha256: sha(tableBytes),
    space: table.space,
    named_on_surface: 2,
  };
  let failing = true;
  const fetched: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    fetched.push(new URL(url).pathname);
    if (failing) throw new TypeError('offline');
    return new Response(url.endsWith('.json') ? tableBytes : new Uint8Array(compressed));
  });
  const manifest = 'https://example.test/models/cdmd/manifest.json';
  await assert.rejects(loadJulichField(record, manifest), /download failed/);
  failing = false;
  const field = await loadJulichField(record, manifest);
  assert.deepEqual(names(field.at([1, 1, 1])), ['A right 1.000', 'Gap right 1.000']);
  // Another anatomy's manifest names the same files: they are not fetched again.
  await loadJulichField(record, 'https://example.test/models/mni152/manifest.json');
  assert.deepEqual(fetched, [
    '/models/shared/julich-probabilities.json',
    '/models/shared/julich-probabilities.json',
    '/models/shared/julich-probabilities.field',
  ]);
  await assert.rejects(
    loadJulichField({ ...record, sha256: '0'.repeat(64) }, manifest),
    /table checksum/,
  );
  const tampered = (field: Partial<JulichTable['field']>) => {
    const bytes = new TextEncoder().encode(
      JSON.stringify({ ...published, field: { ...published.field, ...field } }),
    );
    vi.stubGlobal(
      'fetch',
      async (url: string) =>
        new Response(url.endsWith('.json') ? bytes : new Uint8Array(compressed)),
    );
    return loadJulichField({ ...record, sha256: sha(bytes) }, manifest);
  };
  await assert.rejects(tampered({ sha256: '0'.repeat(64) }), /field checksum/);
  await assert.rejects(tampered({ decoded_sha256: '0'.repeat(64) }), /integrity/);
});

/*
 * `julich-probabilities-reference.json` holds every value scripts/fetch_julich_probabilities.py read
 * from the source maps at 11 points, at its own nearest voxels: published coordinates, a half-voxel
 * point, a grid corner beyond the crop and a point off the grid. The published field must give the
 * same values at the same voxels.
 */
test('the published field lists the source maps’ values at the reference points', () => {
  const { julich_probabilities: record } = readRepoJson<Manifest>(
    'public/models/cdmd/manifest.json',
  );
  const directory = resolve(repoRoot, 'public/models/cdmd', record!.table_file, '..');
  const tableBytes = readFileSync(resolve(repoRoot, 'public/models/cdmd', record!.table_file));
  assert.equal(sha(tableBytes), record!.sha256);
  const table = JSON.parse(tableBytes.toString('utf8')) as JulichTable;
  const compressed = readFileSync(resolve(directory, table.field.file));
  assert.equal(sha(compressed), table.field.sha256);
  const payload = gunzipSync(compressed);
  assert.equal(sha(payload), table.field.decoded_sha256);
  const field = createJulichField(
    table,
    payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength),
  );
  const { points } = readRepoJson<{ points: { mni_mm: Coordinate; values: [number, number][] }[] }>(
    'web/src/lib/core/coordinates/julich-probabilities-reference.json',
  );
  assert.equal(points.length, 11);
  let listed = 0;
  for (const { mni_mm: point, values } of points) {
    const expected = values
      .filter(([, value]) => value / table.steps >= table.display_floor)
      .sort(([, a], [, b]) => b - a)
      .map(([map, value]) => ({ area: table.areas[map]!, probability: value / table.steps }));
    assert.deepEqual(field.at(point), expected, String(point));
    listed += expected.length;
  }
  assert.ok(listed > 10);
});
