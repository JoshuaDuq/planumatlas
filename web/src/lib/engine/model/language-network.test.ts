import assert from 'node:assert/strict';
import { test } from 'vitest';
import { languageColour } from '../../core/learning/language-network.ts';
import type { LanguageNetwork } from '../../types/index.ts';
import { Volume } from '../slices/volume.ts';
import { languageOnPlanes } from './language-network.ts';

const IDENTITY = [
  [1, 0, 0, 0],
  [0, 1, 0, 0],
  [0, 0, 1, 0],
  [0, 0, 0, 1],
];
const DISPLAY: LanguageNetwork['display'] = [0.1, 0.9];

test('LANG-09 the planes read the share between the ribbon voxels that hold one, and draw it from the floor', () => {
  // Along x at y = 0: 0.8, off the ribbon, 0.4, 0.8; at y = 1 a share under the floor throughout.
  const rows = [
    [204, 0, 102, 204],
    [20, 20, 20, 20],
  ];
  const data = Uint8Array.from({ length: 16 }, (_, index) => rows[(index >> 2) & 1]![index % 4]!);
  const volume = new Volume(
    { shape: [4, 2, 2], order: 'F', voxel_to_surface_ras_mm: IDENTITY },
    data,
  );
  const at = languageOnPlanes(volume, {
    volume: { voxel_to_surface_ras_mm: IDENTITY },
    levels: 255,
    display: DISPLAY,
  } as never);
  const share = (byte: number) => languageColour(byte / 255, DISPLAY);

  assert.deepEqual(at(0, 0, 0), share(204));
  assert.deepEqual(at(2.5, 0, 0), share(153));
  // The ribbon's edge lies halfway to the voxel off it: up to there the share is the ribbon's own.
  assert.deepEqual(at(0.5, 0, 0), share(204));
  assert.equal(at(0.6, 0, 0), null);
  assert.equal(at(0, 1, 0), null);
});
