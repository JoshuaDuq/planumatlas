import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test, vi } from 'vitest';
import { Box3, Mesh } from 'three';
import type { BufferGeometry } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as assetCache from '../../core/assets/asset-cache.ts';
import { anatomies, readModel } from '../../core/catalog/test-support.ts';
import type { Manifest } from '../../types/index.ts';
import { modelDirectory, publishedLoader } from '../model/test-support.ts';
import { smoothBorders } from '../render/border-smooth.ts';
import { loadRibbonSources } from './solid-assets.ts';
import { ribbonPatches, ribbonWedges } from './ribbon-wedges.ts';
import type { RibbonSurfaces } from './ribbon-wedges.ts';

const solids = (surfaces: RibbonSurfaces, whole: boolean) =>
  new Map(ribbonWedges(ribbonPatches(surfaces, whole)));

/** Two triangles spanning a unit square, extruded one unit towards white. */
function square(...labels: number[]) {
  return {
    faces: new Uint32Array([0, 1, 2, 0, 2, 3]),
    pial: new Float32Array([0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]),
    white: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]),
    labels: new Uint16Array(labels),
  };
}

/** A hole is an edge only one triangle carries; the stencil leaks through it. */
function openEdges(geometry: BufferGeometry): number {
  const index = geometry.getIndex()!.array;
  const counts = new Map<string, number>();
  for (let i = 0; i < index.length; i += 3) {
    for (const [a, b] of [
      [0, 1],
      [1, 2],
      [2, 0],
    ]) {
      const key = [index[i + a]!, index[i + b]!].sort((x, y) => x - y).join(':');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.values()].filter((count) => count !== 2).length;
}

/** Every directed edge appears exactly once, which is what the stencil counts. */
function windingConsistent(geometry: BufferGeometry): boolean {
  const index = geometry.getIndex()!.array;
  const seen = new Set<string>();
  for (let i = 0; i < index.length; i += 3) {
    for (const [a, b] of [
      [0, 1],
      [1, 2],
      [2, 0],
    ]) {
      const key = `${index[i + a]}:${index[i + b]}`;
      if (seen.has(key)) return false;
      seen.add(key);
    }
  }
  return true;
}

/** Six times the volume a closed solid encloses, positive when it is wound outwards. */
function volume(geometry: BufferGeometry): number {
  const index = geometry.getIndex()!.array;
  const { array } = geometry.getAttribute('position');
  let sum = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    const [ax, ay, az] = [array[a]!, array[a + 1]!, array[a + 2]!];
    const [bx, by, bz] = [array[b]!, array[b + 1]!, array[b + 2]!];
    const [cx, cy, cz] = [array[c]!, array[c + 1]!, array[c + 2]!];
    sum += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  return sum;
}

test('a single-parcel patch extrudes to one closed solid', () => {
  const wedges = solids(square(7, 7, 7, 7), false);
  assert.deepEqual([...wedges.keys()], [7]);
  assert.equal(openEdges(wedges.get(7)!), 0);
  assert.ok(windingConsistent(wedges.get(7)!));
});

test.each([
  ['at the borders', [3, 3, 9, 9]],
  ['where three parcels meet', [3, 5, 9, 9]],
])('triangles cut %s leave no solid open and no gap between them', (_, labels) => {
  const wedges = solids(square(...labels), false);
  assert.deepEqual(
    [...wedges.keys()].sort((a, b) => a - b),
    [...new Set(labels)],
  );
  let sum = 0;
  for (const wedge of wedges.values()) {
    assert.equal(openEdges(wedge), 0);
    assert.ok(windingConsistent(wedge));
    assert.ok(volume(wedge) > 0);
    sum += volume(wedge);
  }
  assert.ok(Math.abs(sum - 6) < 1e-6, `the unit cube, whole: ${sum / 6}`);
});

test('majority vote splits whole triangles between parcels without opening either', () => {
  const wedges = solids(square(3, 3, 9, 9), true);
  assert.deepEqual(
    [...wedges.keys()].sort((a, b) => a - b),
    [3, 9],
  );
  for (const wedge of wedges.values()) {
    assert.equal(openEdges(wedge), 0);
    assert.ok(windingConsistent(wedge));
  }
});

test('a whole three-way triangle falls to the lowest label, as the build does', () => {
  const surfaces = {
    faces: new Uint32Array([0, 1, 2]),
    pial: new Float32Array([0, 0, 1, 1, 0, 1, 1, 1, 1]),
    white: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0]),
    labels: new Uint16Array([8, 2, 5]),
  };
  assert.deepEqual([...solids(surfaces, true).keys()], [2]);
  assert.deepEqual([...solids(surfaces, false).keys()], [8, 2, 5]);
});

test('the wall carries pial and white coordinates unchanged', () => {
  const position = solids(square(7, 7, 7, 7), false)
    .get(7)!
    .getAttribute('position');
  assert.equal(position.count, 8);
  assert.deepEqual(Array.from(position.array.slice(0, 3)), [0, 0, 1]);
  assert.deepEqual(Array.from(position.array.slice(12, 15)), [0, 0, 0]);
});

/**
 * Closed and consistently wound where the stencil counts it: every undirected edge is carried by an
 * even number of triangles, and each directed edge as often as its reverse. A parcel's patch that
 * pinches at a vertex breaks the stricter two-triangles-per-edge test (TISSUE-08) and still passes.
 */
function closedAndWound(geometry: BufferGeometry): boolean {
  const index = geometry.getIndex()!.array;
  const directed = new Map<string, number>();
  for (let i = 0; i < index.length; i += 3) {
    for (const [a, b] of [
      [0, 1],
      [1, 2],
      [2, 0],
    ]) {
      const key = `${index[i + a]}:${index[i + b]}`;
      directed.set(key, (directed.get(key) ?? 0) + 1);
    }
  }
  for (const [key, count] of directed) {
    const [a, b] = key.split(':');
    if ((directed.get(`${b}:${a}`) ?? 0) !== count) return false;
  }
  return true;
}

test('TISSUE-10 surfaces that do not share one labelled vertex set are refused', () => {
  const input = square(7, 7, 7, 7);
  const message = 'Ribbon surfaces must share one labelled vertex set.';
  assert.throws(() => ribbonPatches({ ...input, white: input.white.slice(0, 9) }, false), {
    message,
  });
  assert.throws(() => ribbonPatches({ ...input, labels: new Uint16Array(5) }, false), { message });
});

// The published ribbon: the envelopes and the label files of the default anatomy.
const directory = modelDirectory(anatomies.default);
const manifest = readModel<Manifest>(`${anatomies.default}/manifest.json`);
const bytes = async (file: string) => {
  const buffer = await readFile(new URL(file, directory));
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
};
const envelopes = (async () => {
  const { scene } = await new GLTFLoader().parseAsync(await bytes('tissue-envelopes.glb'), '');
  const meshes: Mesh[] = [];
  scene.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  return meshes;
})();

/** The label that owns a whole triangle: the one two vertices share, else the lowest. */
const owner = ([a, b, c]: number[]) =>
  a === b || a === c ? a! : b === c ? b! : Math.min(a!, b!, c!);

test.each([
  ['destrieux', 'cut at the borders'],
  ['hcp-mmp', 'cut at the borders'],
  ['destrieux', 'in whole triangles, as a scan’s'],
])(
  'TISSUE-11 and TISSUE-12 the published %s ribbon %s gives one solid per label inside its hemisphere, named by its region',
  async (atlas, how) => {
    const whole = how !== 'cut at the borders';
    const meshes = await envelopes;
    vi.spyOn(assetCache, 'fetchAsset').mockImplementation(async (url) =>
      bytes(String(url).split('/').pop()!),
    );
    const record = manifest.atlases.find((entry) => entry.id === atlas)!.ribbon_labels as {
      file: string;
      vertex_counts: Record<'left' | 'right', number>;
      region_ids: string[];
    };
    const labels = new Uint16Array(await bytes(record.file));
    const atlases = manifest.atlases.map((entry) =>
      whole ? { ...entry, native_vertices: { file: 'x.vertices', vertex_count: 1 } } : entry,
    );
    const sources = await loadRibbonSources({ atlases }, 'http://x/', atlas, meshes);

    let at = 0;
    let expectedCount = 0;
    const hemispheres = ['left', 'right'] as const;
    for (const hemisphere of hemispheres) {
      const count = record.vertex_counts[hemisphere];
      const own = labels.subarray(at, at + count);
      at += count;
      const pial = meshes.find(
        (mesh) =>
          mesh.userData['hemisphere'] === hemisphere && mesh.userData['boundary'] === 'pial',
      )!;
      const faces = pial.geometry.getIndex()!.array;
      const owners = new Set<number>();
      for (let face = 0; face < faces.length; face += 3) {
        const corners = [own[faces[face]!]!, own[faces[face + 1]!]!, own[faces[face + 2]!]!];
        for (const label of whole ? [owner(corners)] : corners) owners.add(label);
      }
      expectedCount += owners.size;
      const mine = sources.filter((source) => source.userData['hemisphere'] === hemisphere);
      assert.equal(mine.length, owners.size, `${hemisphere}: one wedge per label`);
      pial.updateWorldMatrix(true, false);
      const outer = mine.reduce((sum, { geometry }) => {
        const patch = geometry.getAttribute('position').count / 2;
        const index = geometry.getIndex()!.array;
        for (let i = 0; i < index.length; i += 3) {
          if (Math.max(index[i]!, index[i + 1]!, index[i + 2]!) < patch) sum++;
        }
        return sum;
      }, 0);
      if (whole) assert.equal(outer, faces.length / 3, `${hemisphere}: no triangle is cut`);
      else assert.ok(outer > faces.length / 3, `${hemisphere}: triangles are cut`);
      const hull = new Box3().setFromObject(pial).expandByScalar(1e-6);
      assert.deepEqual(
        mine.map((source) => source.userData['region_id']).sort(),
        [...owners].map((label) => record.region_ids[label]).sort(),
        `${hemisphere}: each wedge is named by its label's region`,
      );
      for (const source of mine) {
        assert.ok(closedAndWound(source.geometry), `${source.userData['region_id']} is not closed`);
        source.geometry.computeBoundingBox();
        assert.ok(hull.containsBox(source.geometry.boundingBox!), source.userData['region_id']);
        assert.equal(source.userData['atlas'], atlas);
        assert.equal(source.userData['kind'], 'ribbon');
        assert.ok(record.region_ids.includes(source.userData['region_id']));
      }
    }
    assert.equal(sources.length, expectedCount);
    // Left solids come first.
    const firstRight = sources.findIndex((source) => source.userData['hemisphere'] === 'right');
    assert.ok(
      sources.slice(0, firstRight).every((source) => source.userData['hemisphere'] === 'left'),
    );
  },
  120_000,
);

test('a cut face meets the border drawn on the surface: each published solid’s outer patch is its parcel’s, smoothed', async () => {
  vi.spyOn(assetCache, 'fetchAsset').mockImplementation(async (url) =>
    bytes(String(url).split('/').pop()!),
  );
  const { scene } = await publishedLoader(directory).loadAsync('cortex-destrieux.glb');
  const parcels: Mesh[] = [];
  scene.traverse((object) => {
    if (object instanceof Mesh) parcels.push(object);
  });
  smoothBorders(parcels);
  /** The area of the triangles on a geometry's first `vertices`: a solid's pial patch, or a whole parcel. */
  const area = ({ geometry }: Mesh, vertices: number) => {
    const index = geometry.getIndex()!.array;
    const { array } = geometry.getAttribute('position');
    let sum = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
      if (Math.max(a, b, c) >= vertices) continue;
      const [ux, uy, uz] = [0, 1, 2].map((k) => array[b * 3 + k]! - array[a * 3 + k]!);
      const [vx, vy, vz] = [0, 1, 2].map((k) => array[c * 3 + k]! - array[a * 3 + k]!);
      sum += Math.hypot(uy! * vz! - uz! * vy!, uz! * vx! - ux! * vz!, ux! * vy! - uy! * vx!);
    }
    return sum;
  };
  const sources = await loadRibbonSources(manifest, 'http://x/', 'destrieux', await envelopes);
  const solidOf = new Map(sources.map((source) => [source.userData['region_id'], source]));
  assert.ok(parcels.length >= 148);
  for (const parcel of parcels) {
    const region = parcel.userData['region_id'];
    const solid = solidOf.get(region)!;
    const outer = area(solid, solid.geometry.getAttribute('position').count / 2);
    const drawn = area(parcel, Infinity);
    assert.ok(Math.abs(outer / drawn - 1) < 1e-4, `${region}: ${outer} for ${drawn}`);
  }
}, 120_000);

test('built ahead at low priority, the ribbon’s solids are the same ones, with turns given to the page between them', async () => {
  const meshes = await envelopes;
  vi.spyOn(assetCache, 'fetchAsset').mockImplementation(async (url) =>
    bytes(String(url).split('/').pop()!),
  );
  const turns = vi.spyOn(globalThis, 'setTimeout');
  const waited = await loadRibbonSources(manifest, 'http://x/', 'destrieux', meshes);
  assert.equal(turns.mock.calls.length, 0, 'a cut that waits is built in one go');

  // A clock on which every piece of the work outlasts a slice: a turn follows each.
  let clock = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (clock += 20));
  const ahead = await loadRibbonSources(manifest, 'http://x/', 'destrieux', meshes, 'low');
  // After each hemisphere's two surfaces, their parcels and each solid.
  assert.equal(turns.mock.calls.length, 6 + ahead.length);
  // A clock that never reaches a slice asks for none.
  vi.spyOn(performance, 'now').mockReturnValue(0);
  turns.mockClear();
  const quick = await loadRibbonSources(manifest, 'http://x/', 'destrieux', meshes, 'low');
  assert.equal(turns.mock.calls.length, 0);

  const bytesOf = ({ buffer, byteOffset, byteLength }: ArrayBufferView) =>
    Buffer.from(buffer, byteOffset, byteLength);
  for (const built of [ahead, quick]) {
    assert.equal(built.length, waited.length);
    for (const [at, source] of built.entries()) {
      const twin = waited[at]!;
      assert.deepEqual(source.userData, twin.userData);
      const [index, twinIndex] = [
        source.geometry.getIndex()!.array,
        twin.geometry.getIndex()!.array,
      ];
      assert.equal(index.constructor, twinIndex.constructor);
      assert.ok(bytesOf(index).equals(bytesOf(twinIndex)), `solid ${at}: triangles`);
      assert.ok(
        bytesOf(source.geometry.getAttribute('position').array).equals(
          bytesOf(twin.geometry.getAttribute('position').array),
        ),
        `solid ${at}: vertices`,
      );
      assert.ok(source.geometry.boundingBox!.equals(twin.geometry.boundingBox!));
    }
  }
}, 120_000);

test('TISSUE-12 an atlas without ribbon labels gets no parcel solids, and a missing envelope is named', async () => {
  const meshes = await envelopes;
  assert.deepEqual(await loadRibbonSources(manifest, 'http://x/', 'nextbrain', meshes), []);
  vi.spyOn(assetCache, 'fetchAsset').mockImplementation(async (url) =>
    bytes(String(url).split('/').pop()!),
  );
  await assert.rejects(loadRibbonSources(manifest, 'http://x/', 'destrieux', []), {
    message: 'Missing the left pial envelope.',
  });
});
