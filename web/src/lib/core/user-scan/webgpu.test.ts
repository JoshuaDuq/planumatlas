import { afterEach, expect, test, vi } from 'vitest';
import { hardwareAdapter } from './webgpu.ts';

/** A browser whose WebGPU answers a request for an adapter with `answer`. */
const gpuAnswering = (answer: () => Promise<unknown>) =>
  vi.stubGlobal('navigator', { gpu: { requestAdapter: answer } });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('a hardware adapter is the one the models run on; a fallback or software one is none', async () => {
  const info = (vendor: string, description = '', isFallbackAdapter = false) => ({
    info: { vendor, architecture: '', description, isFallbackAdapter },
  });
  const cases: [object, boolean][] = [
    [info('apple', 'Apple M2'), true],
    [info('nvidia', 'NVIDIA GeForce RTX 4070'), true],
    [info('google', 'Google SwiftShader'), false],
    [info('mesa', 'llvmpipe (LLVM 15.0.7, 256 bits)'), false],
    [info('microsoft', 'Microsoft Basic Render Driver'), false],
    [info('intel', 'Intel UHD Graphics', true), false],
    // Before GPUAdapterInfo carried it, the adapter itself said it was a fallback.
    [{ isFallbackAdapter: true, info: { vendor: '', architecture: '' } }, false],
  ];
  const kept = [];
  for (const [adapter] of cases) {
    gpuAnswering(async () => adapter);
    kept.push((await hardwareAdapter()) === adapter);
  }
  expect(kept).toEqual(cases.map(([, hardware]) => hardware));
});

test('a browser without WebGPU, or one that refuses the request, has no adapter', async () => {
  vi.stubGlobal('navigator', {});
  expect(await hardwareAdapter()).toBeNull();
  gpuAnswering(() => Promise.reject(new Error('WebGPU is disabled')));
  expect(await hardwareAdapter()).toBeNull();
});

test('a request the GPU process leaves unanswered is no adapter after 10 s', async () => {
  vi.useFakeTimers();
  gpuAnswering(() => new Promise(() => {}));
  let answer: unknown = 'waiting';
  void hardwareAdapter().then((adapter) => (answer = adapter));
  await vi.advanceTimersByTimeAsync(9_999);
  expect(answer).toBe('waiting');
  await vi.advanceTimersByTimeAsync(1);
  expect(answer).toBeNull();
});
