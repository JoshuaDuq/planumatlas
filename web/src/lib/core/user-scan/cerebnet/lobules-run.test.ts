import { readFileSync } from 'node:fs';
import { afterAll, expect, test, vi } from 'vitest';
import { scanLobules } from './lobules.ts';

// The unit files share one module cache (isolate: false): import this file's modules afresh under its
// mock, and leave none built on it to the next file.
vi.hoisted(() => vi.resetModules());
afterAll(() => {
  vi.resetModules();
});

/** onnxruntime on a device whose every logit is NaN, each view by its own model's class count. */
vi.mock('onnxruntime-web/webgpu', async () => {
  const { readFileSync: read } = await import('node:fs');
  const sagittal = read(new URL('./cerebnet-sagittal.onnx', import.meta.url)).byteLength;
  return {
    env: { wasm: {}, webgpu: { device: { lost: new Promise(() => {}) } } },
    Tensor: class {
      dims: number[];
      constructor(_type: string, _data: Float32Array, dims: number[]) {
        this.dims = dims;
      }
    },
    InferenceSession: {
      create: async (model: Uint8Array) => ({
        run: async ({ stack }: { stack: { dims: number[] } }) => ({
          logits: {
            getData: async () =>
              new Float32Array(
                stack.dims[0]! * (model.byteLength === sagittal ? 17 : 28) * 128 * 128,
              ).fill(Number.NaN),
            dispose() {},
          },
        }),
        release: async () => {},
      }),
    },
  };
});

const N = 256;
const GRID = {
  dims: [N, N, N] as [number, number, number],
  voxelToWorld: [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ],
};

test('a cerebellum the networks label nowhere, as NaN logits do, is refused as failed on the device', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  // The models as published, so their checksums hold.
  vi.stubGlobal('fetch', async (url: URL) => new Response(readFileSync(url)));
  const codes = new Uint16Array(N ** 3);
  for (let z = 100; z < 140; z++)
    for (let y = 100; y < 140; y++) for (let x = 100; x < 140; x++) codes[x + N * (y + N * z)] = 8;
  expect(await scanLobules(new Uint8Array(N ** 3), codes, GRID, GRID)).toBe('failed');
  expect(error).toHaveBeenCalledOnce();
  vi.unstubAllGlobals();
  error.mockRestore();
}, 60_000);
