import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Manifest } from '../../types/index.ts';
import { HIPPOCAMPAL_PROJECTIONS } from './hippocampal-projection.ts';
import { noteOf } from './region-definitions.ts';
import { readModel } from './test-support.ts';

test('the projected areas are the cortical regions FreeSurfer measures no thickness on and the left dentate gyrus, and their sheets say why', () => {
  const { regions } = readModel<Manifest>('cdmd/manifest.json');
  const measured = readModel<{ regions: Record<string, unknown> }>('cdmd/cortical-thickness.json');
  const unmeasured = regions
    .filter(({ id, kind }) => kind === 'cortex' && !(id in measured.regions))
    .map(({ id }) => id);
  assert.equal(unmeasured.length, 10);
  // Drawn on the parahippocampal gyrus, so FreeSurfer measures a thickness there, but not the area's.
  const projected = [...unmeasured, 'julich:left:26'];
  assert.deepEqual([...HIPPOCAMPAL_PROJECTIONS].sort(), projected.sort());
  for (const id of projected) assert.match(noteOf(id, 'cdmd')!.en, /^The hippocampus lies beneath/);
});
