import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Manifest, Region } from '../../types/index.ts';
import { DESIKAN_LOBES } from './desikan-labels.ts';
import { labelOf } from './labels.ts';
import { nextbrainSystem } from './nextbrain-systems.ts';
import { anatomies, readModel } from './test-support.ts';

// A subject segmentation can carry labels the MNI volume never had, and a
// region without a system would throw when the catalog files it.
for (const { id } of anatomies.anatomies) {
  test(`every published NextBrain region of ${id} belongs to an anatomical system`, () => {
    const manifest = readModel<Manifest>(`${id}/manifest.json`);
    const regions = manifest.regions.filter((region) => region.atlas === 'nextbrain');
    for (const region of regions) {
      assert.doesNotThrow(() => nextbrainSystem(region), region.id);
      assert.ok(nextbrainSystem(region, 'fr'), region.id);
    }
  });
}

// The supraoptic commissures cross above the chiasm but carry no retinal fibres;
// Terminologia Anatomica files them under the hypothalamus.
test('the supraoptic decussation is hypothalamic, not a visual pathway', () => {
  assert.equal(nextbrainSystem({ source_label_id: 209 }), 'Hypothalamus');
  assert.equal(nextbrainSystem({ source_label_id: 10209 }, 'fr'), 'Hypothalamus');
});

test('a field drawn over several labels is grouped by them and named in both languages', () => {
  const region = {
    kind: 'structure',
    atlas: 'nextbrain',
    hemisphere: 'left',
    source_name: 'dentate_gyrus',
    source_label_id: null,
    source_label_ids: [364, 365],
  } as Region;
  assert.equal(labelOf(region)!.name, 'Dentate gyrus');
  assert.equal(labelOf(region, 'fr')!.name, 'Gyrus denté');
  assert.equal(nextbrainSystem(region), 'Hippocampus');
});

// NextBrain's cortex labels are Desikan-Killiany's regions, so they take the lobe that atlas lists them under.
test('NextBrain cortex takes the Desikan-Killiany lobe of the same region', () => {
  const manifest = readModel<Manifest>('cdmd/manifest.json');
  const cortex = manifest.regions.filter(
    (region) =>
      region.atlas === 'nextbrain' &&
      (region.source_label_id as number) % 10000 > 2000 &&
      (region.source_label_id as number) % 10000 < 2036,
  );
  assert.equal(cortex.length, 68);
  for (const region of cortex) {
    assert.equal(nextbrainSystem(region), DESIKAN_LOBES[region.source_name as string], region.id);
  }
});
