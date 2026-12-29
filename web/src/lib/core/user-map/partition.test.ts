import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Mesh } from 'three';
import type { BufferGeometry } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { test } from 'vitest';
import { cutAtEdges } from '../../engine/model/layers.ts';
import { modelDirectory } from '../../engine/model/test-support.ts';
import { smoothBorders } from '../../engine/render/border-smooth.ts';
import type { Manifest } from '../../types/index.ts';
import { anatomies, readModel } from '../catalog/test-support.ts';
import {
  largestMagnitude,
  listedParents,
  partitionField,
  partitionParents,
  partitionPoints,
} from './partition.ts';

// One triangle whose corners are parcels 1, 1 and 2: its three edges and its centre are added.
const corners = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0],
];
const mean = (...vertices: number[]) =>
  [0, 1, 2].map(
    (axis) => vertices.reduce((sum, v) => sum + corners[v]![axis]!, 0) / vertices.length,
  );
const surface = { faces: [0, 1, 2], pial: corners.flat(), labels: [1, 1, 2] };

test('a parcel keeps its native vertices, then its edge midpoints in sorted order, then the centre', () => {
  // Parcel 1: vertices 0 and 1, edges (0,1), (0,2), (1,2), the centre. Parcel 2: vertex 2, edges (0,2), (1,2), the centre.
  const parcels = new Map([
    [
      1,
      [
        ...corners[0]!,
        ...corners[1]!,
        ...mean(0, 1),
        ...mean(0, 2),
        ...mean(1, 2),
        ...mean(0, 1, 2),
      ],
    ],
    [2, [...corners[2]!, ...mean(0, 2), ...mean(1, 2), ...mean(0, 1, 2)]],
  ]);
  const fields = partitionField(partitionParents(surface, parcels), [4, NaN, 10]);
  // (sum over parents with a value / parents, share of parents with a value)
  assert.deepEqual(
    [...fields.get(1)!],
    [4, 1, 0, 0, 2, 0.5, 7, 1, 5, 0.5, 14 / 3, 2 / 3].map(Math.fround),
  );
  assert.deepEqual([...fields.get(2)!], [10, 1, 7, 1, 5, 0.5, 14 / 3, 2 / 3].map(Math.fround));
});

test('a field’s largest magnitude divides out its weights, and is null without a value', () => {
  assert.equal(largestMagnitude(Float32Array.of(2, 1, -3, 0.5, 0, 0)), 6);
  assert.equal(largestMagnitude(Float32Array.of(0, 0, 0, 0)), null);
});

test('a point slid along its edge or within its triangle takes its parents by where it lies', () => {
  // The edge points a quarter of the way from vertex 0 to 2 and from 1 to 2, and one between them.
  const slid = new Map([[2, [...corners[2]!, 0, 0.25, 0, 0.75, 0.25, 0, 0.375, 0.25, 0]]]);
  const parents = partitionParents(surface, slid);
  const { starts, vertices, shares } = parents.get(2)!;
  // Its own vertex, two edge points and the triangle's: one, two, two and three parents.
  assert.deepEqual([...starts], [0, 1, 3, 5, 8]);
  assert.deepEqual([...vertices], [2, 0, 2, 1, 2, 0, 1, 2]);
  assert.deepEqual([...shares], [1, 0.75, 0.25, 0.75, 0.25, 0.375, 0.375, 0.25]);
  assert.deepEqual(
    [...partitionField(parents, [4, NaN, 12]).get(2)!],
    [12, 1, 6, 1, 3, 0.25, 4.5, 0.625],
  );
  // Beyond the edge's end is no point of it.
  const beyond = new Map([[2, [...corners[2]!, 0, -0.25, 0, 0.75, 0.25, 0, 0.375, 0.25, 0]]]);
  assert.throws(() => partitionParents(surface, beyond), /vertex 1 is not where/);
});

test('a parcel whose vertices are not where its native surface puts them is refused', () => {
  const swapped = new Map([[2, [...corners[2]!, ...mean(1, 2), ...mean(0, 2), ...mean(0, 1, 2)]]]);
  assert.throws(() => partitionParents(surface, swapped), /vertex 1 is not where/);
  const short = new Map([[2, [...corners[2]!, ...mean(0, 2), ...mean(1, 2)]]]);
  assert.throws(
    () => partitionParents(surface, short),
    /has 3 vertices; its native surface gives 4/,
  );
});

// Every published cortical atlas tiles the published native pial surface the way the build did.
const directory = modelDirectory(anatomies.default);
const manifest = readModel<Manifest>(`${anatomies.default}/manifest.json`);
const scene = async (file: string) => {
  const bytes = await readFile(new URL(file, directory));
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const meshes: Mesh<BufferGeometry>[] = [];
  (await new GLTFLoader().parseAsync(buffer as ArrayBuffer, '')).scene.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  return meshes;
};
const envelopes = scene(manifest.solid_envelopes!.file);

test.each(manifest.atlases.map((atlas) => atlas.id))(
  'the published %s parcels, their borders smoothed, lie on the native pial surface its ribbon labels cut',
  async (id) => {
    const atlas = manifest.atlases.find((entry) => entry.id === id)!;
    const record = atlas.ribbon_labels as {
      file: string;
      vertex_counts: Record<'left' | 'right', number>;
      region_ids: string[];
    };
    const labels = new Uint16Array(
      (await readFile(new URL(record.file, directory))).buffer.slice(0),
    );
    const [native, parcels] = await Promise.all([envelopes, scene(atlas.file)]);
    assert.ok(cutAtEdges(manifest, id));
    smoothBorders(parcels);
    let at = 0;
    let checked = 0;
    let slid = 0;
    for (const hemisphere of ['left', 'right'] as const) {
      const count = record.vertex_counts[hemisphere];
      const own = labels.subarray(at, at + count);
      at += count;
      const pial = native.find(
        ({ userData }) => userData['hemisphere'] === hemisphere && userData['boundary'] === 'pial',
      )!.geometry;
      const byLabel = new Map<number, ArrayLike<number>>();
      for (const mesh of parcels) {
        const index = record.region_ids.indexOf(mesh.userData['region_id'] as string);
        if (index >= 0 && record.region_ids[index]!.includes(`:${hemisphere}:`)) {
          byLabel.set(index, mesh.geometry.getAttribute('position').array);
        }
      }
      const fields = partitionParents(
        { faces: pial.getIndex()!.array, pial: pial.getAttribute('position').array, labels: own },
        byLabel,
      );
      checked += fields.size;
      for (const { starts, shares } of fields.values()) {
        for (let point = 0; point + 1 < starts.length; point++) {
          const share = shares.subarray(starts[point], starts[point + 1]);
          if (share.length !== 2) continue;
          if (Math.abs(share[0]! - 0.5) > 0.01) slid++;
          // No border reaches a surface vertex, so each keeps the parcel the atlas gives it.
          assert.ok(Math.max(...share) < 0.901, `${id}: ${share}`);
        }
      }
    }
    assert.ok(slid > 1000, `${id}: ${slid} border points slid`);
    assert.equal(checked, parcels.length, id);
  },
);

test('a parcel vertex lies on another native surface where its parents do, and its normal is their mean made unit', () => {
  const parcels = new Map([[2, [...corners[2]!, ...mean(0, 2), ...mean(1, 2), ...mean(0, 1, 2)]]]);
  const parents = partitionParents(surface, parcels);
  // The white surface one millimetre under the pial, as a mid-thickness or white surface is.
  const white = corners.flatMap(([x, y, z]) => [x!, y!, z! - 1]);
  assert.deepEqual(
    [...partitionPoints(parents, white).get(2)!],
    [0, 1, -1, 0, 0.5, -1, 0.5, 0.5, -1, 1 / 3, 1 / 3, -1].map(Math.fround),
  );
  const normals = [0, 0, 1, 1, 0, 0, 0, 0, 1];
  const unit = partitionPoints(parents, normals, true).get(2)!;
  assert.deepEqual(Array.from(unit.slice(0, 3)), [0, 0, 1]);
  assert.deepEqual(Array.from(unit.slice(6, 9)), [Math.SQRT1_2, 0, Math.SQRT1_2].map(Math.fround));
});

test('a scan’s parcel takes each vertex from the surface vertex listed for it', () => {
  // Whole triangles: the parcel holds vertices 2 and 0 of the surface, in its own order.
  const parcels = new Map([
    [7, { position: [...corners[2]!, ...corners[0]!], vertices: Uint32Array.of(2, 0) }],
  ]);
  const parents = listedParents(surface.pial, parcels);
  const { starts, vertices, shares } = parents.get(7)!;
  assert.deepEqual(
    [[...starts], [...vertices], [...shares]],
    [
      [0, 1, 2],
      [2, 0],
      [1, 1],
    ],
  );
  assert.deepEqual([...partitionField(parents, [4, NaN, 10]).get(7)!], [10, 1, 4, 1]);
});

test('a listed vertex away from its parcel’s, beyond the surface, or one too few is refused', () => {
  const position = [...corners[2]!, ...corners[0]!];
  const listed = (vertices: number[]) =>
    listedParents(surface.pial, new Map([[7, { position, vertices }]]));
  assert.throws(
    () => listed([2, 1]),
    /Parcel 7's vertex 1 is not where its native surface puts it/,
  );
  assert.throws(
    () => listed([2, 3]),
    /Parcel 7's vertex 1 is not where its native surface puts it/,
  );
  assert.throws(() => listed([2]), /Parcel 7 has 2 vertices; its native surface gives 1/);
});
