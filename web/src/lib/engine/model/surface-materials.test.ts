import assert from 'node:assert/strict';
import { afterEach, test, vi } from 'vitest';
import type { Material } from 'three';
import { COARSE_POINTER_QUERY, PHONE_DEVICE_QUERY } from '../../types/constants.ts';
import type { Region } from '../../types/index.ts';
import { appearance, corticalMesh, publishedCortex } from '../render/test-support.ts';
import { setUserMapDisplay } from '../user-map/overlay.ts';
import { SurfaceMaterials } from './surface-materials.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

test.each([
  { device: 'a computer', queries: [], reduced: false },
  { device: 'a phone', queries: [PHONE_DEVICE_QUERY, COARSE_POINTER_QUERY], reduced: true },
  { device: 'a tablet', queries: [COARSE_POINTER_QUERY], reduced: true },
])(
  'on $device the cortex, and the programs compiled ahead, take only the active maps: $reduced',
  ({ queries, reduced }) => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: queries.includes(query) }));
    const region = { id: 'r', kind: 'cortex' } as Region;
    const materials = new SurfaceMaterials({ appearance } as never, new Map([['r', region]]));
    const shown = materials.dress(corticalMesh(false) as never, region, true);
    shown.userData['region_id'] = 'r';
    const layers = [{ meshes: [shown] }] as never;
    const samples = [
      ...materials.programSamples(layers, null),
      ...materials.cutProgramSamples(layers, null),
    ];
    assert.equal(samples.length, 4);
    assert.deepEqual(shown.material.defines, {
      STANDARD: '',
      PHYSICAL: '',
      ...(reduced ? { PLANUM_LAYERS: 0 } : {}),
    });
    for (const { material } of samples) {
      assert.deepEqual((material as Material).defines, shown.material.defines);
    }
    materials.dispose();
  },
);

const beforeRender = (material: Material) => Reflect.apply(material.onBeforeRender, material, []);
const mask = (m: Material) => m.defines!['PLANUM_LAYERS'];
const asLayer = (...materials: Material[]) =>
  [
    {
      meshes: materials.map((material) => ({
        material,
        geometry: corticalMesh(true).geometry,
        userData: { cortical: true },
      })),
    },
  ] as never;

test('a phone cut prepared before the next draw has the layer just turned on', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { material, materials } = publishedCortex();
  material.userData['networkMix'].value = 1;
  const samples = materials.cutProgramSamples(asLayer(material), null);
  beforeRender(material);
  assert.deepEqual(
    samples.map((s) => mask(s.material as Material)),
    [mask(material), mask(material)],
  );
});

test('a phone cut prepares a program for each layer mask in use', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { material, materials } = publishedCortex();
  const other = publishedCortex().material;
  material.userData['thicknessMix'].value = 1;
  beforeRender(material);
  beforeRender(other);
  assert.deepEqual([mask(material), mask(other)], [4, 0]);
  const samples = materials.cutProgramSamples(asLayer(material, other), null);
  assert.deepEqual([...new Set(samples.map((s) => mask(s.material as Material)))].sort(), [0, 4]);
});

test('a phone cortex returns to the program without maps once the last map is hidden', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { material, materials } = publishedCortex();
  material.userData['userMapReady'][0].value = true;
  setUserMapDisplay(materials.userMap, 0, {
    threshold: 1,
    max: 3,
    opacity: 1,
    colours: 'red-yellow',
  });
  beforeRender(material);
  assert.notEqual(mask(material), 0);
  setUserMapDisplay(materials.userMap, 0, null);
  beforeRender(material);
  assert.equal(mask(material), 0);
});
