import { BrainchopError, disposeWorker, segment } from '@brainchop/core/mindsnap';
import { afterEach, expect, test, vi } from 'vitest';
import { deferred } from '../../../../test/deferred.ts';
import { buildScan } from './open.ts';
import { ScanError } from './scan-error.ts';

vi.mock('@brainchop/core/mindsnap', () => ({
  BrainchopError: class extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  },
  segment: vi.fn(),
  disposeWorker: vi.fn(),
}));

/** A scan worker that holds the lock it is given, replies, then ends as `end` does. */
function workerThat(
  end: string,
  reply = `postMessage({ kind: 'progress', progress: { stage: 'reading', fraction: null } });`,
) {
  const source = `onmessage = ({ data }) => navigator.locks.request(data.lock, () => {
    ${reply}
    setTimeout(() => { ${end} }, 50);
    return new Promise(() => {});
  });`;
  workerAt(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
}

/** The scan worker started from `url`, in place of its own script. */
function workerAt(url: string) {
  vi.stubGlobal(
    'Worker',
    class extends Worker {
      constructor(_: URL, options: WorkerOptions) {
        super(url, options);
      }
    },
  );
}

const listener = () => ({
  onProgress: vi.fn(),
  onView: vi.fn(),
  onFitFailed: vi.fn(),
  onRegistrationFailed: vi.fn(),
  onOpen: vi.fn(),
  onLobules: vi.fn(),
  onRead: vi.fn(),
});

/** The scan's end, or a hang said as one. */
const ended = (listening: ReturnType<typeof listener>) =>
  Promise.race([
    buildScan(
      new File([new Uint8Array(352)], 'T1w.nii'),
      {} as never,
      null,
      listening,
      new AbortController().signal,
    ),
    new Promise((resolve) => setTimeout(() => resolve('still waiting'), 5000)),
  ]).catch((error: unknown) => error);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('a scan worker that closes itself ends the scan with the worker named', async () => {
  workerThat('close();');
  const listening = listener();
  const error = await ended(listening);
  expect(listening.onProgress).toHaveBeenCalledWith({ stage: 'reading', fraction: null });
  expect(error).toEqual(new ScanError('worker'));
});

test('an error the scan worker does not catch ends the scan with the worker named', async () => {
  workerThat("throw new Error('a bug');");
  const error = await ended(listener());
  expect(error).toBeInstanceOf(ScanError);
  expect((error as ScanError).code).toBe('worker');
});

test('a scan worker whose script could not be fetched ends the scan with its code named', async () => {
  // As a deploy that replaced the script, or a connection lost: its URL no longer answers.
  workerAt('/assets/gone-worker-0000.js');
  const error = await ended(listener());
  expect(error).toBeInstanceOf(ScanError);
  expect((error as ScanError).code).toBe('chunk');
});

test('a segmentation brainchop refuses is named by its cause: the file, the model, its download or the device', async () => {
  // The scan worker reads the scan; brainchop then refuses it.
  workerThat('', `postMessage({ kind: 'read', input: {}, fits: false });`);
  const cases: [string, string, boolean, string][] = [
    ['bad-input', 'The volume is not 3D.', true, 'input'],
    ['inference-failed', 'The model stopped.', true, 'segmentation'],
    // Its worker's error event without a message: the script did not load.
    [
      'inference-failed',
      'the segmentation worker failed to start or threw: unknown',
      true,
      'chunk',
    ],
    ['inference-failed', 'the segmentation worker failed to start or threw: ', true, 'chunk'],
    [
      'inference-failed',
      'the segmentation worker failed to start or threw: a bug',
      true,
      'segmentation',
    ],
    // The WebGL2 module's script or .wasm, which brainchop fetches as it falls back.
    [
      'inference-failed',
      'Failed to fetch dynamically imported module: https://planumatlas.com/assets/brainchop-mindsnap-gl-0000.js',
      true,
      'chunk',
    ],
    ['inference-failed', 'Importing a module script failed.', true, 'chunk'],
    [
      'inference-failed',
      'Aborted(both async and sync fetching of the wasm failed). Build with -sASSERTIONS for more info.',
      true,
      'chunk',
    ],
    ['initialization-failed', 'failed to load mindsnap weights from /models/x', true, 'download'],
    ['initialization-failed', 'Error fetching weights for mindsnap', true, 'download'],
    ['initialization-failed', 'The session could not be made.', false, 'download'],
    ['initialization-failed', 'The session could not be made.', true, 'device'],
    ['device-too-small', 'This GPU has 1 GB; 2 GB are needed.', true, 'device'],
  ];
  const named = [];
  for (const [code, message, online] of cases) {
    vi.mocked(segment).mockRejectedValueOnce(new BrainchopError(code as never, message));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
    named.push(((await ended(listener())) as ScanError).code);
  }
  expect(named).toEqual(cases.map(([, , , failure]) => failure));

  // An option mindsnap lacks is Planum's own mistake, thrown as it is.
  const mistake = new BrainchopError('unsupported-option', 'mindsnap has no option crop.');
  vi.mocked(segment).mockRejectedValueOnce(mistake);
  expect(await ended(listener())).toBe(mistake);
});

test('a cancelled segmentation runs out before brainchop releases its worker, which the next one reuses', async () => {
  // Terminated mid-job, brainchop's worker never settles the job, and the next one queues behind it.
  workerThat('', `postMessage({ kind: 'read', input: {}, fits: false });`);
  vi.mocked(disposeWorker).mockClear();
  const jobs: ReturnType<typeof deferred<never>>[] = [];
  const job = () => {
    jobs.push(deferred<never>());
    return jobs.at(-1)!.promise;
  };
  vi.mocked(segment).mockImplementationOnce(job).mockImplementationOnce(job);
  const scan = () => {
    const controller = new AbortController();
    const file = new File([new Uint8Array(352)], 'T1w.nii');
    const built = buildScan(file, {} as never, null, listener(), controller.signal);
    return { controller, built: built.catch((error: unknown) => error) };
  };
  const settle = async (index: number) => {
    jobs[index]!.reject(new BrainchopError('inference-failed', 'The model stopped.'));
    await jobs[index]!.promise.catch(() => {});
  };

  const first = scan();
  await vi.waitFor(() => expect(jobs).toHaveLength(1));
  expect(segment).toHaveBeenCalledWith(
    expect.any(ArrayBuffer),
    expect.objectContaining({ worker: true, gzipOutput: false }),
  );
  first.controller.abort();
  expect(await first.built).toBe(first.controller.signal.reason);
  const second = scan();
  await vi.waitFor(() => expect(jobs).toHaveLength(2));
  await settle(0);
  expect(disposeWorker).not.toHaveBeenCalled();

  second.controller.abort();
  await second.built;
  await settle(1);
  expect(disposeWorker).toHaveBeenCalledOnce();
});

test('a scan cancelled before brainchop has loaded starts no segmentation', async () => {
  workerThat('', `postMessage({ kind: 'read', input: {}, fits: false });`);
  vi.mocked(segment).mockClear();
  const controller = new AbortController();
  const listening = { ...listener(), onRead: () => controller.abort() };
  const file = new File([new Uint8Array(352)], 'T1w.nii');
  const error = await buildScan(file, {} as never, null, listening, controller.signal).catch(
    (cause: unknown) => cause,
  );
  expect(error).toBe(controller.signal.reason);
  expect(segment).not.toHaveBeenCalled();
});
