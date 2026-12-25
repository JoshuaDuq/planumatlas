import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { test } from 'vitest';
import { readRepoJson, readRepoYaml, repoRoot } from '../../../../test/repo.ts';
import type { CoordinateField, Manifest, RegisteredSpace } from '../../types/index.ts';
import { createField } from '../coordinates/field.ts';
import { placeNative } from '../coordinates/spaces.ts';
import { invertField, nativeInverse } from './inverse-field.ts';
import type { InverseField } from './inverse-field.ts';
import { MapFileError } from './map-file-error.ts';
import { volumeGrid } from './sampling.ts';

const models = 'public/models/cdmd/';
const { coordinate_spaces: published } = readRepoJson<Manifest>(`${models}manifest.json`);
// The limit the build set for the published field's own grid against SynthMorph's full field.
const GRID_P95 = readRepoYaml<{ acceptance: { grid_error_p95_max_mm: number } }>(
  'config/coordinate-spaces.yaml',
).acceptance.grid_error_p95_max_mm;

function decoded(file: string): Int16Array {
  const bytes = gunzipSync(readFileSync(resolve(repoRoot, models, file)));
  return new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One point's template millimetres, or null where it has none. */
function templateOf(inverse: InverseField, ...point: [number, number, number]) {
  const out = new Float64Array(3);
  inverse.map(Float64Array.from(point), 1, out);
  return out.some(Number.isNaN) ? null : ([...out] as [number, number, number]);
}

const percentile = (values: number[], share: number) =>
  values.sort((a, b) => a - b)[Math.floor(share * (values.length - 1))]!;

for (const { id, field: record } of published!.spaces as RegisteredSpace[]) {
  const data = decoded(record.file);
  const forward = createField(record, data);
  const inverse = invertField(record, data);

  test(`${id}: the published field carries every solved node back onto itself`, () => {
    const [mx, my, mz] = inverse.shape;
    let solved = 0;
    for (let n = 0; n < mx * my * mz; n++) {
      const p = [inverse.nodes[3 * n]!, inverse.nodes[3 * n + 1]!, inverse.nodes[3 * n + 2]!];
      if (Number.isNaN(p[0]!)) continue;
      solved++;
      const q = [n % mx, Math.floor(n / mx) % my, Math.floor(n / (mx * my))].map(
        (index, axis) => inverse.origin[axis]! + inverse.spacing * index,
      );
      const landed = forward.map(p as [number, number, number]);
      assert.ok(landed, `${id}: node ${n} solved beyond the field`);
      // Newton's tolerance, plus the float32 the nodes are stored in.
      assert.ok(Math.hypot(...landed.map((v, axis) => v - q[axis]!)) < 2e-3, `${id}: node ${n}`);
    }
    // Not vacuous: the solved nodes fill more than a litre of this brain.
    assert.ok(solved * inverse.spacing ** 3 > 1e6, `${id}: ${solved} nodes`);
  });

  // Measured as the build measured the published grid: in this brain's millimetres.
  test(`${id}: a point of this brain read through the inverse lands back within the field’s grid error`, () => {
    const next = random(7);
    const [nx, ny, nz] = record.shape as [number, number, number];
    const affine = record.node_to_template_mm;
    const errors: number[] = [];
    while (errors.length < 20_000) {
      const node = [next() * (nx - 1), next() * (ny - 1), next() * (nz - 1)];
      const p = node.map((value, axis) => affine[axis]![axis]! * value + affine[axis]![3]!) as [
        number,
        number,
        number,
      ];
      const q = forward.map(p);
      const template = q && templateOf(inverse, ...q);
      if (!template) continue;
      const back = forward.map(template);
      assert.ok(back, `${id}: ${q} read beyond the field`);
      errors.push(Math.hypot(back[0] - q[0], back[1] - q[1], back[2] - q[2]));
    }
    assert.ok(percentile(errors, 0.95) <= GRID_P95, `${id}: p95 ${percentile(errors, 0.95)} mm`);
    assert.ok(percentile(errors, 1) < 1, `${id}: max ${percentile(errors, 1)} mm`);
  });
}

test('a point off the inverse grid, or needing a node beyond the brain, has no template point', () => {
  const { field: record } = published!.spaces[0] as RegisteredSpace;
  const inverse = invertField(record, decoded(record.file));
  const [x, y, z] = inverse.origin;
  assert.equal(templateOf(inverse, x - 1, y, z), null);
  // A grid corner lies far outside the head.
  assert.equal(templateOf(inverse, x, y, z), null);
  assert.ok(templateOf(inverse, 0, 0, 0));
  // Points read together are each read as they are alone.
  const together = new Float64Array(9);
  inverse.map(Float64Array.of(x, y, z, 0, 0, 0, x - 1, y, z), 3, together);
  assert.deepEqual(
    [...together].map((value) => (Number.isNaN(value) ? null : value)),
    [null, null, null, ...templateOf(inverse, 0, 0, 0)!, null, null, null],
  );
});

// A field over x = 0…40 mm whose forward x is `forward(x)`, y and z carried unchanged.
function constructed(forward: (x: number) => number): [CoordinateField, Int16Array] {
  const shape = [41, 3, 3];
  const data = new Int16Array(41 * 3 * 3 * 3);
  for (let n = 0; n < 41 * 3 * 3; n++) data[3 * n] = Math.round((forward(n % 41) - (n % 41)) * 100);
  const identity = [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => +(r === c)));
  const record = {
    ...(published!.spaces[0] as RegisteredSpace).field,
    shape,
    node_to_template_mm: identity as CoordinateField['node_to_template_mm'],
    unit_mm: 0.01,
  };
  return [record, data];
}

test('a node the full Newton step cycles on is solved from its seed with shorter steps', () => {
  // Steep (slope 4) within 1 mm of x = 20 and shallow (0.5) beyond: the full step from the shallow side
  // overshoots onto the other and back.
  const forward = (x: number) =>
    Math.abs(x - 20) <= 1 ? 4 * x - 60 : 20 + Math.sign(x - 20) * (3.5 + 0.5 * Math.abs(x - 20));
  const [record, data] = constructed(forward);
  const inverse = invertField(record, data);
  const [mx, my] = inverse.shape;
  const solved = new Set<number>();
  for (let n = 0; n < mx * my * inverse.shape[2]; n++) {
    const x = inverse.nodes[3 * n]!;
    if (Number.isNaN(x)) continue;
    const q = inverse.origin[0] + inverse.spacing * (n % mx);
    assert.ok(
      Math.abs(forward(x) - q) < 1e-3,
      `node ${n}: ${x} carried to ${forward(x)}, not ${q}`,
    );
    solved.add(q);
  }
  // The targets the full step cycles on.
  for (const q of [21, 22, 18, 19]) assert.ok(solved.has(q), `${q} unsolved`);
});

test('a field folded on itself, with targets it cannot reach, cannot be inverted', () => {
  // Forward x is |x − 20| + 2: nothing reaches x < 2, and the halves mirror each other.
  const [record, data] = constructed((x) => Math.abs(x - 20) + 2);
  assert.throws(
    () => invertField(record, data),
    (error) =>
      error instanceof MapFileError && error.code === 'inversion' && Number(error.params[0]) > 0,
  );
});

test('a native space reads this brain’s points back in the template’s millimetres, over its brain only', () => {
  const native = {
    scale: 0.9,
    template_to_surface_ras_mm: [
      [0.9, 0, 0, -0.45],
      [0, 0.9, 0, 15.75],
      [0, 0, 0.9, -16.65],
      [0, 0, 0, 1],
    ],
    bounds_ras_mm: [
      [-71, -87, -91],
      [70, 89, 66],
    ] as const,
  };
  const inverse = nativeInverse(native);
  const template = [-42, 22, 6];
  const point = placeNative(native, template as [number, number, number])!;
  templateOf(inverse, ...point)!.forEach((value, axis) =>
    assert.ok(Math.abs(value - template[axis]!) < 1e-9),
  );
  assert.equal(templateOf(inverse, 0, 0, -91.5), null);
  assert.deepEqual(volumeGrid(inverse), {
    origin: [-71, -87, -91],
    shape: [142, 177, 158],
    spacing: 1,
  });
});
