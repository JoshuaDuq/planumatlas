import { afterEach, expect, test, vi } from 'vitest';
import { loadCerebNet } from './lobules.ts';

vi.mock('onnxruntime-web/webgpu', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

afterEach(() => vi.unstubAllGlobals());

test('onnxruntime’s code not fetched refuses the lobules as a model not downloaded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(4)));
  expect(await loadCerebNet()).toBe('download');
});

test('a model whose download drops mid-stream is refused as not downloaded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const dropped = () =>
    new ReadableStream({ start: (stream) => stream.error(new TypeError('network error')) });
  vi.stubGlobal('fetch', async () => new Response(dropped()));
  expect(await loadCerebNet()).toBe('download');
});
