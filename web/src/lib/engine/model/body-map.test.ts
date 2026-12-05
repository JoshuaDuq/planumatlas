// How a published body-map file is laid on an atlas's cortex meshes.
import { describe, expect, test, vi } from 'vitest';
import { BufferAttribute, BufferGeometry, Mesh, MeshPhysicalMaterial } from 'three';
import type { Region } from '../../types/index.ts';
import type { AnatomicalUserData } from '../render/materials.ts';
import { attachBodyMap } from './body-map.ts';
import { attachLanguageNetwork } from './language-network.ts';

function mesh(id: string, vertices: number, withCircuitMap = true) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices * 3), 3));
  const material = new MeshPhysicalMaterial();
  material.userData = {
    circuitMap: withCircuitMap
      ? {
          circuitMapCodes: { value: null },
          circuitMapWidth: { value: 1 },
          circuitMapReady: { value: false },
        }
      : null,
  } satisfies Pick<AnatomicalUserData, 'circuitMap'>;
  const shown = new Mesh(geometry, material);
  shown.userData['region_id'] = id;
  return shown;
}

const region = (id: string, vertexCount: number) =>
  ({ id, atlas: 'a', vertex_count: vertexCount }) as Region;
const slot = (shown: Mesh) =>
  (shown.material as MeshPhysicalMaterial).userData[
    'circuitMap'
  ] as AnatomicalUserData['circuitMap'];

describe("BODY-01 an atlas's body map lies on its own cortex's vertices, codes 0 to 3, all of it or none", () => {
  const regions = [region('a:left:1', 3), region('a:right:1', 2)];

  test("gives each mesh its region's codes, read by vertex index", () => {
    const meshes = [mesh('a:right:1', 2), mesh('a:left:1', 3)];
    attachBodyMap({ meshes }, Uint8Array.from([1, 2, 3, 0, 2]), regions, 'a');
    expect([...(slot(meshes[1]!)!.circuitMapCodes.value!.image.data as Uint8Array)]).toEqual([
      1, 2, 3,
    ]);
    expect([...(slot(meshes[0]!)!.circuitMapCodes.value!.image.data as Uint8Array)]).toEqual([
      0, 2,
    ]);
    expect(meshes.map((shown) => slot(shown)!.circuitMapReady.value)).toEqual([true, true]);
  });

  test.each([
    ['a code no part has', [mesh('a:right:1', 2), mesh('a:left:1', 3)], [1, 2, 4, 0, 0]],
    ['too few codes', [mesh('a:right:1', 2), mesh('a:left:1', 3)], [1, 2, 3, 0]],
    [
      'a cortex built without the map',
      [mesh('a:right:1', 2, false), mesh('a:left:1', 3, false)],
      [1, 2, 3, 0, 0],
    ],
  ])('refuses %s, and draws none of it', (_, meshes, codes) => {
    expect(() => attachBodyMap({ meshes }, Uint8Array.from(codes), regions, 'a')).toThrow(
      /body map/,
    );
    expect(meshes.map((shown) => slot(shown)?.circuitMapReady.value ?? false)).toEqual([
      false,
      false,
    ]);
  });
});

test('LANG-04 the language network replaces the body map in the slot, and the mesh frees the last bytes once', () => {
  const regions = [region('a:left:1', 3)];
  const shown = mesh('a:left:1', 3);
  const listen = vi.spyOn(shown.geometry, 'addEventListener');
  const freed: unknown[] = [];
  const watch = () => {
    const texture = slot(shown)!.circuitMapCodes.value!;
    texture.addEventListener('dispose', () => freed.push(texture));
    return texture;
  };
  attachBodyMap({ meshes: [shown] }, Uint8Array.from([1, 2, 3]), regions, 'a');
  const body = watch();
  attachLanguageNetwork({ meshes: [shown] }, Uint8Array.from([0, 26, 255]), regions, 'a');
  const language = watch();
  attachBodyMap({ meshes: [shown] }, Uint8Array.from([1, 2, 3]), regions, 'a');
  const again = watch();
  expect(freed).toEqual([body, language]);
  expect([...(again.image.data as Uint8Array)]).toEqual([1, 2, 3]);
  shown.geometry.dispose();
  expect(freed).toEqual([body, language, again]);
  expect(listen.mock.calls.filter(([type]) => type === 'dispose')).toHaveLength(1);
});
