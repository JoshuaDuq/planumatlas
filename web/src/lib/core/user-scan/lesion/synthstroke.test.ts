import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';

// The unit files share one module cache (isolate: false): this file's modules are imported afresh for
// each test, and none built on its mock is left to the next file.
const device = vi.hoisted(() => {
  vi.resetModules();
  return {
    /** What a run gives, from the input it was fed. */
    answer: (values: Float32Array): Float32Array => values,
    fed: [] as { name: string; dims: readonly number[] }[],
    released: 0,
    stuck: false,
  };
});
afterAll(() => {
  vi.resetModules();
});

vi.mock('onnxruntime-web/webgpu', () => {
  return {
    env: { wasm: {}, webgpu: { device: { lost: new Promise(() => {}) } } },
    Tensor: class {
      data: Float32Array;
      dims: readonly number[];
      constructor(_type: string, data: Float32Array, dims: readonly number[]) {
        this.data = data;
        this.dims = dims;
      }
    },
    InferenceSession: {
      create: async () => ({
        run: async (feeds: Record<string, { data: Float32Array; dims: readonly number[] }>) => {
          const [[name, { data, dims }]] = Object.entries(feeds) as [
            [string, { data: Float32Array; dims: readonly number[] }],
          ];
          device.fed.push({ name, dims });
          return { lesion: { getData: async () => device.answer(data), dispose() {} } };
        },
        release: async () => {
          if (device.stuck) throw new Error('The device was lost');
          device.released++;
        },
      }),
    },
  };
});

// The model as published, so its checksum holds.
const model = readFileSync(new URL('./synthstroke.onnx', import.meta.url));
const values = Float32Array.of(0, 0.25, 1);
let fetched: ReturnType<typeof vi.fn<() => Promise<Response>>>;
let lesionProbability: typeof import('./synthstroke.ts').lesionProbability;
let error: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  Object.assign(device, { answer: (v: Float32Array) => v, fed: [], released: 0, stuck: false });
  error = vi.spyOn(console, 'error').mockImplementation(() => {});
  fetched = vi.fn(async () => new Response(model));
  vi.stubGlobal('fetch', fetched);
  vi.resetModules();
  ({ lesionProbability } = await import('./synthstroke.ts'));
});

test('the network is fed the box of 192³ voxels, and gives each voxel’s probability', async () => {
  device.answer = (v) => v.map((p) => p / 2);
  expect(await lesionProbability(values)).toEqual(Float32Array.of(0, 0.125, 0.5));
  expect(device.fed).toEqual([{ name: 't1', dims: [1, 1, 192, 192, 192] }]);
  expect(device.released).toBe(1);
  expect(error).not.toHaveBeenCalled();
});

test('values that are no probability are refused as failed on the device', async () => {
  for (const wrong of [Number.NaN, -0.01, 1.01]) {
    device.answer = () => Float32Array.of(0.5, wrong, 0.5);
    expect(await lesionProbability(values), `${wrong}`).toBe('failed');
  }
  expect(error).toHaveBeenCalledTimes(3);
});

test('a device that fails under the network refuses the search', async () => {
  device.answer = () => {
    throw new Error('Out of memory');
  };
  expect(await lesionProbability(values)).toBe('failed');
});

test('an answer stands where the device then does not let the network go, and the failure is logged', async () => {
  device.stuck = true;
  expect(await lesionProbability(values)).toEqual(values);
  expect(error).toHaveBeenCalledOnce();
});

test('a model other than the one published is refused', async () => {
  fetched.mockImplementation(async () => new Response(model.subarray(1)));
  expect(await lesionProbability(values)).toBe('checksum');
});

test('a model that was not downloaded is fetched again by the next run, and one that was is kept', async () => {
  fetched.mockImplementationOnce(async () => new Response(null, { status: 503 }));
  expect(await lesionProbability(values)).toBe('download');
  expect(await lesionProbability(values)).toEqual(values);
  expect(await lesionProbability(values)).toEqual(values);
  expect(fetched).toHaveBeenCalledTimes(2);
});

// Last, since its mock stays.
test('onnxruntime’s code not fetched refuses the search as a model not downloaded', async () => {
  vi.doMock('onnxruntime-web/webgpu', () => {
    throw new TypeError('Failed to fetch dynamically imported module');
  });
  expect(await lesionProbability(values)).toBe('download');
});
