import { expect, test } from 'vitest';
import { readGlb, writeGlb, type GlbMesh } from './glb.ts';

test('the meshes read from a GLB are those it was written from', () => {
  const triangle = (at: number) => ({
    positions: Float32Array.of(at, 0, 0, at + 1, 0, 0, at, 1, 0),
    normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1),
    index: Uint32Array.of(0, 1, 2),
  });
  // Every sRGB value a colour can hold comes back from the linear factor the file stores.
  const greys = Array.from({ length: 256 }, (_, value) => ({
    name: `grey ${value}`,
    extras: { region_id: `grey ${value}`, segmentation_volume_mm3: value },
    color: [value, 255 - value, 7] as [number, number, number],
    ...triangle(value),
  }));
  const meshes: GlbMesh[] = [
    ...greys,
    { name: 'plain', extras: {}, nodeExtras: false, ...triangle(-3) },
    {
      name: 'shaded',
      extras: {},
      attributes: { _OPENNESS: Float32Array.of(0, 1, 2) },
      ...triangle(-6),
    },
  ];
  const read = readGlb(writeGlb(meshes));
  expect(read).toEqual(meshes);
  expect(readGlb(writeGlb(read))).toEqual(meshes);
});
