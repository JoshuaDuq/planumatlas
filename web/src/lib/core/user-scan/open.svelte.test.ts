import { BrainchopError, segment } from '@brainchop/core/mindsnap';
import { afterEach, expect, test, vi } from 'vitest';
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
      true,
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
    [
      'inference-failed',
      'the segmentation worker failed to start or threw: a bug',
      true,
      'segmentation',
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
