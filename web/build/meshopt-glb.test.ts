import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { test } from 'vitest';
import type { BufferAttribute, Mesh, Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createLayerLoader } from '../src/lib/engine/model/layer-loader.ts';
import { compressGlb, modelLayers } from './meshopt-glb.ts';

const publicDirectory = fileURLToPath(new URL('../../public/', import.meta.url));
const published = (path: string) => new Uint8Array(readFileSync(resolve(publicDirectory, path)));
const parse = (bytes: Uint8Array, loader = createLayerLoader()) =>
  loader.parseAsync(bytes.slice().buffer, '');

function meshes(scene: Object3D): Mesh[] {
  const found: Mesh[] = [];
  scene.traverse((object) => {
    if ((object as Mesh).isMesh) found.push(object as Mesh);
  });
  return found;
}

/** Type, layout and every byte of an attribute or index. */
function exactly(attribute: BufferAttribute) {
  const { array, itemSize, normalized, count } = attribute;
  const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength).toString('base64');
  return { type: array.constructor.name, itemSize, normalized, count, bytes };
}

// A cortical atlas carries every attribute kind the layers publish; the envelopes share one index
// accessor between each hemisphere's pial and white surfaces.
test.each(['models/cdmd/cortex-destrieux.glb', 'models/cdmd/tissue-envelopes.glb'])(
  'BUILD-14 %s, as the site serves it, loads into the published geometry',
  { timeout: 60_000 },
  async (path) => {
    const source = published(path);
    const served = await compressGlb(source);
    assert.ok(served.byteLength < source.byteLength);
    const [before, after] = await Promise.all([parse(source), parse(served)]);
    const [expected, actual] = [meshes(before.scene), meshes(after.scene)];
    assert.equal(actual.length, expected.length);
    expected.forEach((mesh, at) => {
      const other = actual[at]!;
      assert.equal(other.name, mesh.name);
      assert.deepEqual(other.userData, mesh.userData);
      assert.deepEqual(other.matrixWorld.elements, mesh.matrixWorld.elements);
      // Decoded positions and normals arrive last, so they are added last; attributes are bound by name.
      const names = Object.keys(mesh.geometry.attributes).sort();
      assert.deepEqual(Object.keys(other.geometry.attributes).sort(), names);
      for (const name of names) {
        assert.deepEqual(
          exactly(other.geometry.getAttribute(name) as BufferAttribute),
          exactly(mesh.geometry.getAttribute(name) as BufferAttribute),
          `${mesh.name} ${name}`,
        );
      }
      assert.deepEqual(exactly(other.geometry.index!), exactly(mesh.geometry.index!), mesh.name);
    });
    // A reader without the decoder refuses the file rather than reading the empty fallback.
    await assert.rejects(parse(served, new GLTFLoader()), /setMeshoptDecoder/);
  },
);

/** The bytes the normals of every mesh take in a served file, gzipped as the host sends them. */
function normalBytes(glb: Uint8Array): number {
  const length = new DataView(glb.buffer, glb.byteOffset).getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + length)));
  const views = gltf.meshes.map(
    (mesh: { primitives: { attributes: Record<string, number> }[] }) => {
      const view =
        gltf.bufferViews[gltf.accessors[mesh.primitives[0]!.attributes['NORMAL']!].bufferView];
      const { byteOffset, byteLength } = view.extensions?.PLANUM_mesh_normals ?? view;
      return glb.subarray(28 + length + byteOffset, 28 + length + byteOffset + byteLength);
    },
  );
  return gzipSync(Buffer.concat(views)).length;
}

test('BUILD-17 a structure’s normals are its mesh’s own, so the site serves next to nothing for them', async () => {
  const source = published('models/cdmd/structures.glb');
  const served = await compressGlb(source);
  assert.ok(normalBytes(served) < normalBytes(source) / 20);
});

test('BUILD-14 every published GLB is either a model layer or comparison geometry, never both', () => {
  const layers = modelLayers(publicDirectory);
  assert.ok(layers.includes('models/cdmd/learning.glb'));
  const { anatomies } = JSON.parse(
    readFileSync(resolve(publicDirectory, 'models/anatomies.json'), 'utf8'),
  ) as { anatomies: { id: string }[] };
  for (const { id } of anatomies) {
    const directory = resolve(publicDirectory, `models/${id}`);
    const files = readdirSync(directory);
    const comparison = files
      .filter((file) => /^atlas-comparison.*\.json$/.test(file))
      .map(
        (file) =>
          JSON.parse(readFileSync(resolve(directory, file), 'utf8')) as {
            geometry: { file: string };
          },
      )
      .map(({ geometry }) => `models/${id}/${geometry.file}`);
    const own = layers.filter((path) => path.startsWith(`models/${id}/`));
    assert.ok(
      comparison.every((path) => !own.includes(path)),
      id,
    );
    assert.deepEqual(
      [...own, ...comparison].sort(),
      files.filter((file) => file.endsWith('.glb')).map((file) => `models/${id}/${file}`),
      id,
    );
  }
});
