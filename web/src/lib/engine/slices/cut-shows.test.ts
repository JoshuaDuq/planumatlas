import assert from 'node:assert/strict';
import { test } from 'vitest';
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial } from 'three';
import { createFrame, rasToWorld } from './coordinates.ts';
import type { Ras } from './coordinates.ts';
import { cutShows, planeDivides } from './cut-shows.ts';
import { Volume } from './volume.ts';

/** Twenty points 1 mm apart along the anterior axis, from A 0.5 to A 19.5. */
const row = Array.from({ length: 20 }, (_, i): Ras => [0, i + 0.5, 0]);
const coronal = (a: number) => createFrame('coronal', [0, a, 0]);

test('a plane divides points with a tenth of them or more on each side', () => {
  assert.equal(planeDivides(row, coronal(10)), true);
  assert.equal(planeDivides(row, coronal(2)), true);
  assert.equal(planeDivides(row, coronal(1)), false, 'one point in twenty is a sliver');
  assert.equal(planeDivides(row, coronal(19)), false);
  assert.equal(planeDivides(row, coronal(30)), false);
  assert.equal(planeDivides([], coronal(10)), false);
});

test('a cut shows a region by its drawn surface, wherever its mesh stands', () => {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(row.flatMap((point) => rasToWorld(point).toArray()));
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  const mesh = new Mesh(geometry, new MeshBasicMaterial());
  assert.equal(cutShows(coronal(10), [mesh], null), true);
  assert.equal(cutShows(coronal(-10), [mesh], null), false);
  mesh.position.copy(rasToWorld([0, -20, 0]));
  assert.equal(cutShows(coronal(-10), [mesh], null), true);
});

test('a region without a surface is shown by its label, on the volume’s own grid', () => {
  // Ten 2 mm voxels along the anterior axis from A 100; label 7 fills the first five, to A 108.
  const volume = new Volume(
    {
      shape: [1, 10, 1],
      order: 'F',
      voxel_to_surface_ras_mm: [
        [1, 0, 0, 0],
        [0, 2, 0, 100],
        [0, 0, 1, 0],
        [0, 0, 0, 1],
      ],
    },
    Uint8Array.from([7, 7, 7, 7, 7, 3, 3, 3, 3, 3]),
  );
  const labels = { volume, code: 7 };
  assert.equal(cutShows(coronal(103), [], labels), true);
  assert.equal(cutShows(coronal(113), [], labels), false);
  assert.equal(cutShows(coronal(103), [], null), false);
});
