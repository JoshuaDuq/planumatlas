import assert from 'node:assert/strict';
import { test } from 'vitest';
import { partlyDrawnVolume, regionVolume } from './region-volume.ts';

test('a region’s volume is NextBrain’s own where it gives one, else its label’s voxels', () => {
  assert.equal(regionVolume({ posterior_volume_mm3: 42.1, segmentation_volume_mm3: 4.6 }), 42.1);
  assert.equal(regionVolume({ segmentation_volume_mm3: 3185 }), 3185);
  assert.equal(regionVolume({}), undefined);
  assert.equal(regionVolume({ segmentation_volume_mm3: 3185, mostly_csf: true }), undefined);
});

test('the drawn volume is given only where it is under half of the region’s own', () => {
  const drawn = (segmentation_volume_mm3: number) =>
    partlyDrawnVolume({ posterior_volume_mm3: 10, segmentation_volume_mm3 });
  assert.equal(drawn(4.9), 4.9);
  assert.equal(drawn(5), null);
  assert.equal(drawn(12), null);
  assert.equal(partlyDrawnVolume({ segmentation_volume_mm3: 4.9 }), null);
  const whole = { posterior_volume_mm3: 10, segmentation_volume_mm3: 4.9 };
  assert.equal(partlyDrawnVolume({ ...whole, whole_shape: { method: 'atlas' } }), null);
});
