// How a published 17-network file is laid on an atlas's cortex meshes.
import { describe, expect, test } from 'vitest';
import { attachNetworks17 } from './networks-17.ts';
import { region, vertexMesh } from './vertex-test-support.ts';
import type { VertexMesh } from './vertex-test-support.ts';

function mesh(id: string, vertices: number) {
  return vertexMesh(id, vertices, {
    network17: {
      network17Codes: { value: null },
      network17Width: { value: 1 },
      network17Ready: { value: false },
    },
  });
}

const uniforms = (shown: VertexMesh) => shown.material.userData.network17;
const texels = (shown: VertexMesh) => [
  ...(uniforms(shown)!.network17Codes.value!.image.data as Uint8Array),
];
const ready = (meshes: VertexMesh[]) =>
  meshes.map((shown) => uniforms(shown)!.network17Ready.value);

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
