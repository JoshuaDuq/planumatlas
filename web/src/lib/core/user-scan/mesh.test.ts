import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readRepoJson, readRepoYaml } from '../../../../test/repo.ts';
import {
  SMOOTHING,
  labelBoxes,
  march,
  meshLabels,
  misclassifiedVoxels,
  smoothDisplay,
  taubin,
  type Dims,
} from './mesh.ts';

interface Case {
  size: [number, number, number];
  mask: number[];
  positions: number[];
  index: number[];
  taubin: number[];
  display: number[];
  crossings: number[];
}

/** brain_model's extract_structure, filter_taubin and smooth_display on two masks, from make-mesh.py. */
const cases = readRepoJson<Record<'sphere' | 'noise', Case>>(
  'web/test/fixtures/user-scan/mesh.json',
);

function maxDifference(a: ArrayLike<number>, b: ArrayLike<number>) {
  assert.equal(a.length, b.length);
  let max = 0;
  for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i]! - b[i]!));
  return max;
}

function signedVolume(positions: Float32Array, index: Uint32Array) {
  let six = 0;
  for (let f = 0; f < index.length; f += 3) {
    const [a, b, c] = [index[f]! * 3, index[f + 1]! * 3, index[f + 2]! * 3];
    const p = positions;
    six +=
      p[a]! * (p[b + 1]! * p[c + 2]! - p[b + 2]! * p[c + 1]!) -
      p[a + 1]! * (p[b]! * p[c + 2]! - p[b + 2]! * p[c]!) +
      p[a + 2]! * (p[b]! * p[c + 1]! - p[b + 1]! * p[c]!);
  }
  return six / 6;
}

/** Every undirected edge is shared by exactly two faces. */
function closed(index: Uint32Array) {
  const edges = new Map<string, number>();
  for (let f = 0; f < index.length; f += 3)
    for (let e = 0; e < 3; e++) {
      const a = index[f + e]!,
        b = index[f + ((e + 1) % 3)]!;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  return [...edges.values()].every((n) => n === 2);
}

test('the smoothing settings are config/model.yaml structures.smoothing', () => {
  const config = readRepoYaml<{
    structures: { smoothing: { iterations: number; maximum_displacement_mm: number } };
  }>('config/model.yaml');
  assert.deepEqual(
    { iterations: SMOOTHING.iterations, maximumDisplacement: SMOOTHING.maximumDisplacement },
    {
      iterations: config.structures.smoothing.iterations,
      maximumDisplacement: config.structures.smoothing.maximum_displacement_mm,
    },
  );
});

test('taubin matches filter_taubin over unique neighbours', () => {
  for (const c of Object.values(cases)) {
    const out = taubin(
      new Float32Array(c.positions),
      new Uint32Array(c.index),
      SMOOTHING.iterations,
    );
    assert.ok(maxDifference(out, c.taubin) < 1e-4);
  }
});

test('smoothDisplay matches smooth_display, including its pullback', () => {
  // The noise mask is the one the smoothing carries across voxel centres.
  assert.deepEqual(cases.sphere.crossings, [0]);
  assert.ok(cases.noise.crossings[0]! > 0);
  for (const c of Object.values(cases)) {
    const out = smoothDisplay(
      new Float32Array(c.positions),
      new Uint32Array(c.index),
      new Uint8Array(c.mask),
      c.size,
    );
    assert.ok(maxDifference(out, c.display) < 1e-4);
    assert.ok(maxDifference(out, c.positions) > 0.3, 'the surface was smoothed');
  }
});

test('a marching-cubes surface puts every voxel centre on its own side; one shifted a voxel does not', () => {
  for (const c of Object.values(cases)) {
    const mask = new Uint8Array(c.mask);
    const { positions, index } = march(mask, c.size);
    assert.ok(closed(index));
    assert.deepEqual(misclassifiedVoxels(positions, index, mask, c.size), []);
    const shifted = positions.map((v, q) => (q % 3 === 0 ? v + 1 : v));
    assert.ok(misclassifiedVoxels(shifted, index, mask, c.size).length > 0);
  }
});

test('labelBoxes gives each label its inclusive voxel bounds', () => {
  const dims: Dims = [5, 6, 7];
  const labels = new Uint8Array(5 * 6 * 7);
  // A deterministic scatter of three labels.
  for (let i = 0; i < labels.length; i++) labels[i] = (i * 7919) % 11 < 3 ? ((i * 31) % 3) + 1 : 0;
  const boxes = labelBoxes(labels, dims);
  for (const label of [1, 2, 3]) {
    const lower = [Infinity, Infinity, Infinity];
    const upper = [-1, -1, -1];
    labels.forEach((v, i) => {
      if (v !== label) return;
      const p = [i % 5, Math.floor(i / 5) % 6, Math.floor(i / 30)];
      p.forEach((x, a) => {
        lower[a] = Math.min(lower[a]!, x);
        upper[a] = Math.max(upper[a]!, x);
      });
    });
    assert.deepEqual(boxes.get(label), { lower, upper });
  }
});

test('meshLabels gives each present label an outward closed surface in whole-volume voxel coordinates', () => {
  const dims: Dims = [20, 16, 12];
  const labels = new Uint16Array(20 * 16 * 12);
  const box = (label: number, [x0, y0, z0]: number[], [x1, y1, z1]: number[]) => {
    for (let z = z0!; z <= z1!; z++)
      for (let y = y0!; y <= y1!; y++)
        for (let x = x0!; x <= x1!; x++) labels[x + 20 * (y + 16 * z)] = label;
  };
  box(1001, [0, 2, 3], [5, 9, 8]); // touches the volume's edge
  box(17, [9, 4, 2], [15, 12, 7]);
  const meshes = meshLabels(labels, dims, [17, 1001, 2]);
  assert.deepEqual(
    meshes.map((m) => m.label),
    [17, 1001],
  );
  const [hippocampus] = meshes;
  assert.ok(closed(hippocampus!.index));
  // A 7×9×6 block, chamfered by marching cubes and shrunk a little by smoothing.
  const volume = signedVolume(hippocampus!.positions, hippocampus!.index);
  assert.ok(volume > 0.75 * 7 * 9 * 6 && volume < 7 * 9 * 6, `volume ${volume}`);
  const xs = hippocampus!.positions.filter((_, q) => q % 3 === 0);
  assert.ok(Math.min(...xs) > 9 - 0.5 - 0.6 && Math.max(...xs) < 15 + 0.5 + 0.6);
  for (const m of meshes) assert.ok(signedVolume(m.positions, m.index) > 0);
});
