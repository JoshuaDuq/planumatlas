import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Material } from 'three';
import type { Region } from '../../types/index.ts';
import { appearance, corticalMesh } from '../render/test-support.ts';
import { SurfaceMaterials } from './surface-materials.ts';

test('the programs compiled ahead define what the dressed surface draws with, PHYSICAL included', () => {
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
  assert.deepEqual(shown.material.defines, { STANDARD: '', PHYSICAL: '' });
  for (const { material } of samples) {
    assert.deepEqual((material as Material).defines, shown.material.defines);
  }
});
