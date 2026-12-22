import { expect, test, vi } from 'vitest';
import type { PlaneSlice } from '../../lib/engine/api.ts';
import { createPlaneCache } from './mpr-plane-cache.ts';
import type { PlanesView } from './mpr-plane-cache.ts';

test('LANG-09 a plane is sampled again when the language network comes to or leaves the linked MRI', () => {
  const size = 4;
  const slice = vi.fn(() => ({}) as PlaneSlice);
  const pixels = vi.fn(() => new Uint8ClampedArray(size * size * 4));
  const cache = createPlaneCache<'axial'>({
    engine: () => ({ sections: { slice, pixels }, tracts: { onPlane: vi.fn() } }),
    fa: () => null,
  });
  const view = (languageNetwork: boolean): PlanesView<'axial'> => ({
    display: {
      size,
      fieldOfView: 4,
      windowCenter: 127.5,
      windowWidth: 255,
      box: { min: [-2, -2, -2], max: [2, 2, 2] },
    },
    shown: ['axial'],
    canvases: { axial: document.createElement('canvas') },
    frames: {
      axial: { center: [0, 0, 0], normal: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], edges: [] },
    },
    sections: { overlay: false, agreement: null, paint: null, labels: null, languageNetwork },
    mapKey: undefined,
    tractsKey: null,
    faOpacity: null,
  });
  const canvas = view(false).canvases;
  const draw = (languageNetwork: boolean) =>
    cache.draw({ ...view(languageNetwork), canvases: canvas });
  draw(false);
  draw(false);
  expect(slice).toHaveBeenCalledTimes(1);
  draw(true);
  expect(slice).toHaveBeenCalledTimes(2);
  draw(false);
  expect(slice).toHaveBeenCalledTimes(3);
});
