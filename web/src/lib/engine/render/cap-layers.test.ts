import { afterEach, expect, test, vi } from 'vitest';
import { MeshPhysicalMaterial } from 'three';
import { CAP_LAYER, WHOLE_CAP, inCapLayer, selectCapLayers } from './cap-layers.ts';

const FIREFOX_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:152.0) Gecko/20100101 Firefox/152.0';
const { labels, hiddenGyri, scan, light, userMap0 } = CAP_LAYER;

afterEach(() => vi.unstubAllGlobals());

const render = (material: MeshPhysicalMaterial) =>
  (material.onBeforeRender as unknown as () => void)();

test('SHADER-38 in Firefox on a Mac, a cap that discards compiles only what it draws, and one that does not keeps every layer without a discard', () => {
  vi.stubGlobal('navigator', { userAgent: FIREFOX_MAC });
  const material = new MeshPhysicalMaterial();
  let drawn = light;
  selectCapLayers(material, () => drawn);
  const layers = () => material.defines!['CAP_LAYERS'] as number;
  expect(layers()).toBe(WHOLE_CAP);
  expect(layers() & (labels | hiddenGyri)).toBe(0);

  // An overlay turned on where nothing is discarded compiles nothing.
  const { version } = material;
  drawn = light | userMap0;
  render(material);
  expect([layers(), material.version]).toEqual([WHOLE_CAP, version]);

  for (const discarding of [labels | light, labels | scan | userMap0, hiddenGyri | light]) {
    const before = material.version;
    drawn = discarding;
    render(material);
    expect([layers(), material.version]).toEqual([discarding, before + 1]);
    render(material);
    expect(material.version).toBe(before + 1);
  }
});

test.each([
  [
    'Chrome on a Mac',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
  ],
  [
    'Firefox on Windows',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:152.0) Gecko/20100101 Firefox/152.0',
  ],
  [
    'Firefox on an iPad',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/152.0 Safari/605.1.15',
  ],
])('SHADER-38 %s keeps one program for every cap', (_, userAgent) => {
  vi.stubGlobal('navigator', { userAgent });
  const material = new MeshPhysicalMaterial();
  selectCapLayers(material, () => labels);
  expect(material.defines).not.toHaveProperty('CAP_LAYERS');
  expect(inCapLayer(labels, 'x')).toContain('!defined(CAP_LAYERS)');
});
