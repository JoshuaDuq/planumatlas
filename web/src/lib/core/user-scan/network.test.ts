import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceFailure, fetchModel, openNetwork, type Runtime } from './network.ts';

describe('fetchModel', () => {
  const published = new Uint8Array([1, 2, 3, 4]);
  const model = {
    url: new URL('https://planumatlas.com/model.onnx'),
    sha256: createHash('sha256').update(published).digest('hex'),
  };
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  const served = (respond: () => Promise<Response>) => {
    vi.stubGlobal('fetch', respond);
    return fetchModel(model);
  };

  it('gives the bytes that were published', async () => {
    expect(await served(async () => new Response(published))).toEqual(published);
  });

  it('refuses other bytes', async () => {
    expect(await served(async () => new Response(new Uint8Array([1, 2, 3, 5])))).toBe('checksum');
  });

  it('says that it was not downloaded: refused by the server, not reached, or cut short', async () => {
    expect(await served(async () => new Response(published, { status: 404 }))).toBe('download');
    expect(await served(() => Promise.reject(new TypeError('Failed to fetch')))).toBe('download');
    const dropped = () =>
      new ReadableStream({ start: (stream) => stream.error(new TypeError('network error')) });
    expect(await served(async () => new Response(dropped()))).toBe('download');
  });
});

describe('openNetwork', () => {
  const values = Float32Array.of(1, 2, 3, 4);
  const failure = (cause: Error) => expect.objectContaining({ constructor: DeviceFailure, cause });

  /** onnxruntime on a device whose sessions double their input `t1` as `lesion`. */
  function device(broken: { create?: Error; run?: Promise<never>; read?: Error } = {}) {
    let lose: (loss: { reason: string; message: string }) => void = () => {};
    const dispose = vi.fn();
    const release = vi.fn(async () => {});
    const ort = {
      env: {
        wasm: {},
        webgpu: { device: Promise.resolve({ lost: new Promise((resolve) => (lose = resolve)) }) },
      },
      Tensor: class {
        data: Float32Array;
        dims: readonly number[];
        constructor(_type: string, data: Float32Array, dims: readonly number[]) {
          this.data = data;
          this.dims = dims;
        }
      },
      InferenceSession: {
        create: async () => {
          if (broken.create) throw broken.create;
          return {
            run: async ({ t1 }: { t1: { data: Float32Array; dims: number[] } }) => {
              if (broken.run) return broken.run;
              expect(t1.dims).toEqual([1, 4]);
              const getData = async () => {
                if (broken.read) throw broken.read;
                return t1.data.map((value) => 2 * value);
              };
              return { other: {}, lesion: { getData, dispose } };
            },
            release,
          };
        },
      },
    } as unknown as Runtime;
    return { ort, dispose, release, lose: () => lose({ reason: 'unknown', message: 'reset' }) };
  }
  const run = async (ort: Runtime) =>
    (await openNetwork(ort, new Uint8Array(1))).run('t1', values, [1, 4], 'lesion');

  it('gives the named output of one input, and frees it on the device', async () => {
    const { ort, dispose, release } = device();
    const network = await openNetwork(ort, new Uint8Array(1));
    expect(await network.run('t1', values, [1, 4], 'lesion')).toEqual(Float32Array.of(2, 4, 6, 8));
    expect(dispose).toHaveBeenCalledOnce();
    expect(release).not.toHaveBeenCalled();
    await network.release();
    expect(release).toHaveBeenCalledOnce();
  });

  it('fails as the device where a session is not made, a run fails or its values are not read', async () => {
    const cause = new Error('Out of memory');
    await expect(run(device({ create: cause }).ort)).rejects.toEqual(failure(cause));
    await expect(run(device({ run: Promise.reject(cause) }).ort)).rejects.toEqual(failure(cause));
    const unread = device({ read: cause });
    await expect(run(unread.ort)).rejects.toEqual(failure(cause));
    expect(unread.dispose).toHaveBeenCalledOnce();
  });

  it('fails a run whose device is lost, which onnxruntime never answers', async () => {
    const { ort, lose } = device({ run: new Promise<never>(() => {}) });
    const running = run(ort);
    lose();
    await expect(running).rejects.toThrow(DeviceFailure);
    await expect(running).rejects.toHaveProperty(
      'cause.message',
      'The GPU device was lost (unknown): reset',
    );
  });
});
