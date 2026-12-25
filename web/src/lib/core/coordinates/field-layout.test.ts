import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { compressField, coordinateFields } from '../../../../build/coordinate-files.ts';
import { mulberry32 } from '../../../../test/mulberry32.ts';
import { repoRoot } from '../../../../test/repo.ts';
import { fieldLayout, isFieldLayout, restoreField } from './field-layout.ts';

const publicDirectory = resolve(repoRoot, 'public');
const bytesOf = (data: Int16Array) => new Uint8Array(data.buffer);

test('a value is served as its difference from the seven neighbours before it, the axes apart', () => {
  // 2 × 2 × 2 nodes, x fastest; y and z displacements zero.
  const x = [10, 13, 9, 14, 12, 17, 8, -20000];
  const data = new Int16Array(24);
  x.forEach((value, node) => (data[3 * node] = value));
  // Each value minus the plane through its neighbours: 13−10; 9−10; 14−(13+9−10); 12−10;
  // 17−(13+12−10); 8−(9+12−10); −20000−(14+17+8−13−9−12+10).
  const steps = [10, 3, -1, 2, 2, 2, -3, -20015];
  const zigzag = steps.map((step) => (step < 0 ? -2 * step - 1 : 2 * step));
  const layout = fieldLayout(bytesOf(data), [2, 2, 2]);
  assert.equal(new TextDecoder().decode(layout.subarray(0, 8)), 'PLFIELD1');
  assert.deepEqual([...new Uint32Array(layout.slice(8, 20).buffer)], [2, 2, 2]);
  assert.deepEqual(
    [...layout.subarray(20)],
    [...zigzag.map((v) => v & 255), ...zigzag.map((v) => v >> 8), ...Array<number>(32).fill(0)],
  );
});

test('every displacement comes back, from one end of int16 to the other', () => {
  const shape = [7, 5, 6];
  const random = mulberry32(3);
  const extremes = [-32768, 32767, 0, -1, 1];
  const data = Int16Array.from({ length: 3 * 7 * 5 * 6 }, () =>
    random() < 0.5 ? extremes[Math.floor(random() * 5)]! : Math.floor(random() * 65536) - 32768,
  );
  const layout = fieldLayout(bytesOf(data), shape);
  assert.ok(isFieldLayout(layout));
  assert.deepEqual(restoreField(layout), bytesOf(data));
});

test('a field as the pipeline wrote it is not taken for the served layout', () => {
  assert.equal(isFieldLayout(bytesOf(new Int16Array(24).fill(-32768))), false);
  assert.equal(isFieldLayout(new Uint8Array(3)), false);
});

test('a layout cut short, or a shape that does not fit the field, is refused', () => {
  const layout = fieldLayout(bytesOf(new Int16Array(24)), [2, 2, 2]);
  assert.throws(() => restoreField(layout.slice(0, -1)), /nodes its header counts/);
  assert.throws(() => restoreField(layout.slice(0, 12)), /nodes its header counts/);
  assert.throws(() => fieldLayout(bytesOf(new Int16Array(24)), [2, 2, 3]), /shape/);
});

test('the site serves every published field in half its size, and it comes back byte for byte', () => {
  const fields = coordinateFields(publicDirectory);
  expect([...fields.keys()].sort()).toEqual([
    'models/cdmd/coordinates-mni152nlin2009casym.field',
    'models/cdmd/coordinates-spm12.field',
    'models/mni152/coordinates-spm12.field',
  ]);
  for (const [path, shape] of fields) {
    const source = readFileSync(resolve(publicDirectory, path));
    const served = compressField(source, shape);
    assert.ok(served.byteLength < source.byteLength / 2, `${path}: ${served.byteLength} bytes`);
    const layout = gunzipSync(served);
    assert.ok(isFieldLayout(layout), path);
    assert.ok(gunzipSync(source).equals(restoreField(layout)), path);
  }
});
