import { afterEach, expect, test, vi } from 'vitest';
import { ScanError } from '../scan-error.ts';
import { loadTopoFit } from './surfaces.ts';

vi.mock('onnxruntime-web/webgpu', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

afterEach(() => vi.unstubAllGlobals());

test('onnxruntime’s code not fetched stops the fit as the scan’s code, not its weights', async () => {
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(4)));
  const failure = await loadTopoFit().catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(ScanError);
  expect((failure as ScanError).code).toBe('chunk');
});
