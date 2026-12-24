import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Manifest } from '../../types/index.ts';
import { HIPPOCAMPAL_PROJECTIONS } from './hippocampal-projection.ts';
import { noteOf } from './region-definitions.ts';
import { readModel } from './test-support.ts';

test('the projected areas are the cortical regions FreeSurfer measures no thickness on, and their sheets say why', () => {
  const { regions } = readModel<Manifest>('cdmd/manifest.json');
  const measured = readModel<{ regions: Record<string, unknown> }>('cdmd/cortical-thickness.json');
  const unmeasured = regions
    .filter(({ id, kind }) => kind === 'cortex' && !(id in measured.regions))
    .map(({ id }) => id);
  assert.equal(unmeasured.length, 10);
  assert.deepEqual([...HIPPOCAMPAL_PROJECTIONS].sort(), unmeasured.sort());
  for (const id of unmeasured) assert.match(noteOf(id)!.en, /^The hippocampus lies beneath/);
});
