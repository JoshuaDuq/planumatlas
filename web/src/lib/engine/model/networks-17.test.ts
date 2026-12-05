// How a published 17-network file is laid on an atlas's cortex meshes.
import { describe, expect, test } from 'vitest';
import { BufferAttribute, BufferGeometry, Mesh, MeshPhysicalMaterial } from 'three';
import type { Region } from '../../types/index.ts';
import type { AnatomicalUserData } from '../render/materials.ts';
import { attachNetworks17 } from './networks-17.ts';

function mesh(id: string, vertices: number) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices * 3), 3));
  const material = new MeshPhysicalMaterial();
  material.userData = {
    network17: {
      network17Codes: { value: null },
      network17Width: { value: 1 },
      network17Ready: { value: false },
    },
  } satisfies Pick<AnatomicalUserData, 'network17'>;
  const shown = new Mesh(geometry, material);
  shown.userData['region_id'] = id;
  return shown;
}

const region = (id: string, atlas: string, vertexCount?: number) =>
  ({ id, atlas, vertex_count: vertexCount }) as Region;
const uniforms = (shown: Mesh) =>
  (shown.material as MeshPhysicalMaterial).userData['network17'] as AnatomicalUserData['network17'];
const texels = (shown: Mesh) => [
  ...(uniforms(shown)!.network17Codes.value!.image.data as Uint8Array),
];
const ready = (meshes: Mesh[]) => meshes.map((shown) => uniforms(shown)!.network17Ready.value);

describe('a 17-network file on its cortex', () => {
  // Meshes in another order than the regions: the regions' order decides.
  const regions = [
    region('a:left:1', 'a', 3),
    region('b:left:1', 'b', 9),
    region('a:left:-1', 'a', 2),
    region('a:right:1', 'a', 4),
  ];
  const cortex = () => [mesh('a:right:1', 4), mesh('a:left:-1', 2), mesh('a:left:1', 3)];

  test("gives each mesh its region's bytes, in the published regions' order", () => {
    const meshes = cortex();
    attachNetworks17({ meshes }, Uint8Array.from([1, 17, 3, 0, 0, 7, 8, 9, 10]), regions, 'a', 17);
    expect(texels(meshes[2]!)).toEqual([1, 17, 3]);
    expect(texels(meshes[1]!)).toEqual([0, 0]);
    expect(texels(meshes[0]!)).toEqual([7, 8, 9, 10]);
    expect(ready(meshes)).toEqual([true, true, true]);
  });

  test('refuses a byte past the published networks, and draws none of the file', () => {
    const meshes = cortex();
    expect(() =>
      attachNetworks17(
        { meshes },
        Uint8Array.from([1, 2, 3, 0, 0, 7, 8, 18, 10]),
        regions,
        'a',
        17,
      ),
    ).toThrow(/Vertex index 18 has no published network/);
    expect(ready(meshes)).toEqual([false, false, false]);
  });

  test.each([
    ['bytes left over', 10],
    ['too few bytes', 8],
  ])('refuses %s, and draws none of it', (_, bytes) => {
    const meshes = cortex();
    expect(() => attachNetworks17({ meshes }, new Uint8Array(bytes), regions, 'a', 17)).toThrow(
      /does not cover its cortex|its mesh is not the cortex the 17 networks/,
    );
    expect(ready(meshes)).toEqual([false, false, false]);
  });
});
