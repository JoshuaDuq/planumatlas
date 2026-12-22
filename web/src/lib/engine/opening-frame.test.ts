import assert from 'node:assert/strict';
import { BoxGeometry, Mesh } from 'three';
import { describe, it } from 'vitest';
import { openingFrame } from './opening-frame.ts';

describe('the first cortex, before the internal anatomy is in', () => {
  it('is framed with room for the structures still downloading, by their published centroids and volumes', () => {
    const cortex = new Mesh(new BoxGeometry(0.13, 0.1, 0.15));
    cortex.position.set(0, 0.03, 0);
    // One cubic centimetre, its centre 40 mm below the origin: surface RAS z is the world's y.
    const medulla = {
      centroid_ras_mm: [0, -20, -40] as [number, number, number],
      segmentation_volume_mm3: 1000,
    };
    const radius = Math.cbrt(750 / Math.PI) / 1000;
    const { bounds, points } = openingFrame([cortex], [medulla, {}], 700);
    assert.ok(Math.abs(bounds.min.y - (-0.04 - radius)) < 1e-9, 'the structure sets the foot');
    assert.ok(Math.abs(bounds.max.y - 0.08) < 1e-9, 'the placed cortex sets the top');
    const lowest = Math.min(...points.filter((_, index) => index % 3 === 1));
    assert.equal(lowest, bounds.min.y, 'the fit holds the structure as well as the box');
  });
});
