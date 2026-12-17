import { afterEach, expect, test, vi } from 'vitest';
import { ScanError } from '../scan-error.ts';
import { fitSurfaces, loadTopoFit } from './surfaces.ts';
import template from './template.json';

/**
 * onnxruntime as the tests give it: none fetched until `run` is set. The fit keeps the module it
 * fetched first, so each test sets what its sessions answer and when their device is lost.
 */
const ort = vi.hoisted(() => ({
  run: null as null | (() => Promise<Record<string, { data: Float32Array }>>),
  lost: new Promise<{ reason: string; message: string }>(() => {}),
}));
vi.mock('onnxruntime-web/webgpu', () => {
  if (!ort.run) throw new TypeError('Failed to fetch dynamically imported module');
  return {
    env: {
      wasm: {},
      webgpu: {
        get device() {
          return Promise.resolve({ lost: ort.lost });
        },
      },
    },
    Tensor: class {},
    InferenceSession: {
      create: async () => ({ run: () => ort.run!(), release: async () => {} }),
    },
  };
});

afterEach(() => vi.unstubAllGlobals());

test('onnxruntime’s code not fetched stops the fit as the scan’s code, not its weights', async () => {
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(4)));
  const failure = await loadTopoFit().catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(ScanError);
  expect((failure as ScanError).code).toBe('chunk');
});

/**
 * Sessions whose alignment places the template where it is and whose TopoFit answers `fit`;
 * TopoFit's device is lost if `lose` gives the loss.
 */
function stubOnnxruntime(
  fit: () => Promise<Record<string, { data: Float32Array }>>,
  lose?: { reason: string; message: string },
) {
  const tensor = (data: Float32Array) => ({ data, dispose() {} });
  let runs = 0;
  ort.lost = new Promise(() => {});
  ort.run = async () => {
    if (runs++) return fit();
    // TopoFit's session comes next, on a device of its own.
    if (lose) ort.lost = Promise.resolve(lose);
    return {
      target: tensor(Float32Array.from(template.align_source.flat())),
      mass: tensor(new Float32Array(template.align_source.length).fill(1)),
    };
  };
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(4)));
}

const T1 = new Uint8Array(256 ** 3).fill(1);
const LIA = [
  [-1, 0, 0, 128],
  [0, 0, 1, -128],
  [0, -1, 0, 128],
  [0, 0, 0, 1],
];

test('a fit with a vertex out of TopoFit that is not a number fails', async () => {
  const vertices = Float32Array.of(1, 2, 3, 4, NaN, 6);
  stubOnnxruntime(async () => ({ interior: { data: vertices }, exterior: { data: vertices } }));
  await expect(fitSurfaces(T1, LIA)).rejects.toThrow('TopoFit gave a non-finite vertex');
});

test('a fit whose GPU device is lost while it runs fails rather than waits', async () => {
  stubOnnxruntime(() => new Promise(() => {}), {
    reason: 'unknown',
    message: 'DXGI_ERROR_DEVICE_HUNG',
  });
  await expect(fitSurfaces(T1, LIA)).rejects.toThrow(
    'The GPU device was lost (unknown): DXGI_ERROR_DEVICE_HUNG',
  );
});
