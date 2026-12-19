import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import type { Material } from 'three';
import type { Region } from '../../types/index.ts';
import { appearance, corticalMesh } from '../render/test-support.ts';
import { SurfaceMaterials } from './surface-materials.ts';

test.each([false, true])(
  'the programs compiled ahead keep the surface defines (phone %s)',
  (phone) => {
    vi.stubGlobal('matchMedia', () => ({ matches: phone }));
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
      ...(phone ? { PLANUM_LAYERS: 0 } : {}),
    });
    for (const { material } of samples) {
      assert.deepEqual((material as Material).defines, shown.material.defines);
    }
    materials.dispose();
  },
);
