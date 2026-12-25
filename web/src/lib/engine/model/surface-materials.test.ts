import assert from 'node:assert/strict';
import { afterEach, test, vi } from 'vitest';
import { MeshBasicMaterial } from 'three';
import type { Material, Mesh } from 'three';
import { COARSE_POINTER_QUERY, PHONE_DEVICE_QUERY } from '../../types/constants.ts';
import type { Region } from '../../types/index.ts';
import { cutSamples, openingSamples, programKinds, surfaceSamples } from '../programs-ahead.ts';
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
    const layers = new Map([['layer', { meshes: [shown] }]]) as never;
    const samples = [
      ...openingSamples(programKinds({ layers, whiteMatterSurfaces: null }), {
        materials,
        whiteMatterSurfaces: null,
      }),
      ...cutSamples(programKinds({ layers, whiteMatterSurfaces: null })).filter(
        ({ name }) => name !== 'cut depth',
      ),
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
const cutMasks = (samples: Mesh[]) =>
  samples.filter(({ name }) => name !== 'cut depth').map((s) => mask(s.material as Material));
const asLayer = (...materials: Material[]) =>
  new Map([
    [
      'layer',
      {
        meshes: materials.map((material) => ({
          material,
          geometry: corticalMesh(true).geometry,
          userData: { cortical: true },
        })),
      },
    ],
  ]) as never;

test('a phone cut prepared before the next draw has the layer just turned on', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { material } = publishedCortex();
  material.userData['networkMix'].value = 1;
  const samples = cutSamples(
    programKinds({ layers: asLayer(material), whiteMatterSurfaces: null }),
  );
  beforeRender(material);
  assert.deepEqual(cutMasks(samples), [mask(material), mask(material)]);
});

test.each([true, false])(
  'a device that compiles one map at a time (%s) has a program ahead for each published map, and any the depth of a see-through cortex',
  (reduced) => {
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
    const { material, materials } = publishedCortex();
    const samples = surfaceSamples(
      programKinds({ layers: asLayer(material), whiteMatterSurfaces: null }),
      {
        retinotopy: {},
      } as never,
    );
    const [, depth, ...maps] = samples.map((s) => s.material as Material);
    assert.ok(depth instanceof MeshBasicMaterial && !depth.colorWrite && !depth.clippingPlanes);
    // Each map turned on alone, as its colour draws it.
    const mixes = [
      ...['networkMix', 'territoryMix', 'thicknessMix', 'network17Mix', 'sulcMix'].map(
        (name) => material.userData[name],
      ),
      materials.circuitMap!.circuitMapMix,
      materials.visualField!.visualMix,
    ];
    const drawn = mixes.map((mix) => {
      mix.value = 1;
      beforeRender(material);
      mix.value = 0;
      return mask(material);
    });
    assert.deepEqual(maps.map(mask), reduced ? drawn : []);
  },
);

test('a map the brain does not publish has no program ahead', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { material } = publishedCortex();
  material.userData['thicknessMix'] = null;
  const kinds = programKinds({ layers: asLayer(material), whiteMatterSurfaces: null });
  const maps = surfaceSamples(kinds, {} as never).slice(2);
  assert.deepEqual(
    maps.map((s) => mask(s.material as Material)),
    [1, 2, 8, 16, 32],
  );
});

test('the cut’s programs include the depth of a see-through cortex, clipped as it is', () => {
  const { material } = publishedCortex();
  const samples = cutSamples(
    programKinds({ layers: asLayer(material), whiteMatterSurfaces: null }),
  );
  const [depth] = samples.filter((s) => s.material instanceof MeshBasicMaterial);
  assert.equal((depth!.material as Material).clippingPlanes!.length, 1);
});

test('a phone cut prepares a program for each layer mask in use', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { material } = publishedCortex();
  const other = publishedCortex().material;
  material.userData['thicknessMix'].value = 1;
  beforeRender(material);
  beforeRender(other);
  assert.deepEqual([mask(material), mask(other)], [4, 0]);
  const samples = cutSamples(
    programKinds({ layers: asLayer(material, other), whiteMatterSurfaces: null }),
  );
  assert.deepEqual([...new Set(cutMasks(samples))].sort(), [0, 4]);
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
