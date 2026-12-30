import { BrainchopError, disposeWorker, segment } from '@brainchop/core/mindsnap';
import { afterEach, expect, test, vi } from 'vitest';
import { deferred } from '../../../../test/deferred.ts';
import type { AcceptedLesion, LesionAnswer, LesionRequest, LesionReview } from './lesion/review.ts';
import { buildScan, type ScanListener } from './open.ts';
import { ScanError } from './scan-error.ts';
import type { ScanJob } from './scan-worker.ts';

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
  onProgress: vi.fn<ScanListener['onProgress']>(),
  onView: vi.fn(),
  onFitFailed: vi.fn(),
  onRegistrationFailed: vi.fn(),
  onOpen: vi.fn(),
  onLobules: vi.fn(),
  onRead: vi.fn(),
  onReview: vi.fn<ScanListener['onReview']>(),
});

/** The scan's end, or a hang said as one. */
const ended = (listening: ReturnType<typeof listener>) =>
  Promise.race([
    buildScan(
      new File([new Uint8Array(352)], 'T1w.nii'),
      {} as never,
      null,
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
    const built = buildScan(file, {} as never, null, null, listener(), controller.signal);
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
  const error = await buildScan(file, {} as never, null, null, listening, controller.signal).catch(
    (cause: unknown) => cause,
  );
  expect(error).toBe(controller.signal.reason);
  expect(segment).not.toHaveBeenCalled();
});

/**
 * A scan worker that answers each job of a scan with a lesion, and keeps what it was asked. Its
 * suggestion is three voxels; a mask file's outline is its bytes past the header, `outside.nii` is
 * off the brain, and `mirrored.nii` cannot be filled.
 */
function lesionWorker(suggests = true) {
  const source = `
    const answers = {
      read: () => ({ input: {}, fits: true }),
      outline: () => ({
        t1: Uint8Array.of(9, 8, 7), voxelToWorld: [[1]], scan: { dims: [1, 2, 3], voxelToWorld: [[2]] },
        centre: [4, 5, 6], search: ${suggests ? "'found'" : "'none'"},
        outline: ${suggests ? 'Uint8Array.of(1, 1, 1)' : 'null'},
      }),
      mask: ({ file, mask }) => ({
        mask: file === 'outside.nii' ? 'off-brain' : new Uint8Array(mask).slice(352),
      }),
      fill: ({ outline }) => ({ scan: outline[0] === 2 ? null : Uint8Array.of(5, 5).buffer }),
      build: () => ({ files: [['manifest.json', new ArrayBuffer(1)]] }),
    };
    onmessage = ({ data }) => {
      const answer = () => postMessage({ kind: data.kind, ...answers[data.kind](data) });
      if (!data.lock) return answer();
      navigator.locks.request(data.lock, () => (answer(), new Promise(() => {})));
    };`;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  const jobs: ScanJob[] = [];
  const terminated = vi.fn();
  vi.stubGlobal(
    'Worker',
    class extends Worker {
      constructor(_: URL, options: WorkerOptions) {
        super(url, options);
      }
      override postMessage(
        job: ScanJob,
        transfer: Transferable[] | StructuredSerializeOptions = [],
      ) {
        jobs.push(structuredClone(job));
        super.postMessage(job, transfer as Transferable[]);
      }
      override terminate() {
        terminated();
        super.terminate();
      }
    },
  );
  return { jobs, kinds: () => jobs.map(({ kind }) => kind), terminated };
}

/** Labels brainchop gives in turn: 1 for the scan, 2 for the scan filled. */
function segmentsInTurn() {
  const given: Uint8Array[] = [];
  vi.mocked(segment).mockReset();
  vi.mocked(segment).mockImplementation(async (volume) => {
    given.push(new Uint8Array(volume as ArrayBuffer).slice());
    return { image: Uint8Array.of(given.length).buffer, backend: 'webgpu' } as never;
  });
  return given;
}

/** A scan whose reviews are answered in turn by `answers`. */
function reviewed(lesion: LesionRequest, answers: LesionAnswer[]) {
  const shown: LesionReview[] = [];
  const listening = {
    ...listener(),
    onReview: vi.fn(async (review: LesionReview) => {
      shown.push(review);
      return answers.shift()!;
    }),
  };
  const files = buildScan(
    new File([new Uint8Array(352)], 'T1w.nii'),
    {} as never,
    null,
    lesion,
    listening,
    new AbortController().signal,
  );
  return { files, shown, listening };
}
const jobOf = <Kind extends ScanJob['kind']>(jobs: ScanJob[], kind: Kind) =>
  jobs.find((job): job is Extract<ScanJob, { kind: Kind }> => job.kind === kind)!;
const maskFile = (name: string, ...outline: number[]) =>
  new File([new Uint8Array(352), Uint8Array.from(outline)], name);

test('a suggested outline is shown, filled once accepted, and the scan labelled again before it is built', async () => {
  const { jobs, kinds } = lesionWorker();
  const segmented = segmentsInTurn();
  const { files, shown, listening } = reviewed('search', ['use']);
  expect([...(await files)!.keys()]).toEqual(['manifest.json']);
  expect(shown).toEqual([
    {
      t1: Uint8Array.of(9, 8, 7),
      voxelToWorld: [[1]],
      scan: { dims: [1, 2, 3], voxelToWorld: [[2]] },
      centre: [4, 5, 6],
      search: 'found',
      lesion: { from: 'suggestion', outline: Uint8Array.of(1, 1, 1) },
      refused: null,
    },
  ]);
  expect(kinds()).toEqual(['read', 'outline', 'fill', 'build']);
  expect(jobOf(jobs, 'read').searches).toBe(true);
  expect(new Uint8Array(jobOf(jobs, 'outline').labels)).toEqual(Uint8Array.of(1));
  expect(jobOf(jobs, 'fill').outline).toEqual(Uint8Array.of(1, 1, 1));
  expect(segmented).toHaveLength(2);
  expect(segmented[1]).toEqual(Uint8Array.of(5, 5));
  const build = jobOf(jobs, 'build');
  expect(new Uint8Array(build.labels)).toEqual(Uint8Array.of(2));
  expect(build.lesion).toEqual({
    origin: { from: 'suggestion' },
    seconds: expect.any(Number) as number,
  });
  const stages = listening.onProgress.mock.calls.map(([progress]) => progress.stage);
  expect([...new Set(stages)]).toEqual(['reading', 'segmenting', 'outlining']);
});

test('a scan whose suggestion is ignored is built from its first labels, without a lesion', async () => {
  const { jobs, kinds } = lesionWorker();
  const segmented = segmentsInTurn();
  await reviewed('search', ['ignore']).files;
  expect(kinds()).toEqual(['read', 'outline', 'build']);
  expect(segmented).toHaveLength(1);
  const build = jobOf(jobs, 'build');
  expect(new Uint8Array(build.labels)).toEqual(Uint8Array.of(1));
  expect(build).not.toHaveProperty('lesion');
});

test('a mask file that cannot be used is named over the suggestion, and one that can takes its place', async () => {
  const { jobs, kinds } = lesionWorker();
  segmentsInTurn();
  // Moved on the disk once chosen, so the browser cannot read it: the worker is not asked.
  const lost = maskFile('lost.nii');
  const gone = new DOMException('', 'NotFoundError');
  lost.arrayBuffer = () => Promise.reject(gone);
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { files, shown } = reviewed('search', [
    maskFile('outside.nii'),
    lost,
    maskFile('mask.nii', 1, 0, 1),
    'use',
  ]);
  await files;
  const suggestion = { from: 'suggestion', outline: Uint8Array.of(1, 1, 1) };
  expect(shown.map(({ lesion, refused }) => ({ lesion, refused }))).toEqual([
    { lesion: suggestion, refused: null },
    { lesion: suggestion, refused: { file: 'outside.nii', problem: 'off-brain' } },
    { lesion: suggestion, refused: { file: 'lost.nii', problem: 'unread' } },
    {
      lesion: { from: 'file', file: 'mask.nii', outline: Uint8Array.of(1, 0, 1) },
      refused: null,
    },
  ]);
  expect(logged.mock.calls).toEqual([[gone]]);
  expect(kinds()).toEqual(['read', 'outline', 'mask', 'mask', 'fill', 'build']);
  expect(jobOf(jobs, 'fill').outline).toEqual(Uint8Array.of(1, 0, 1));
  expect(jobOf(jobs, 'build').lesion!.origin).toEqual({ from: 'file', file: 'mask.nii' });
});

test('a lesion accepted before is filled without a search or a review, and one that cannot be is built on the first labels', async () => {
  const { jobs, kinds } = lesionWorker();
  const segmented = segmentsInTurn();
  const accepted: AcceptedLesion = { from: 'file', file: 'mask.nii', outline: Uint8Array.of(2) };
  const { files, shown } = reviewed(accepted, []);
  await files;
  expect(shown).toEqual([]);
  expect(kinds()).toEqual(['read', 'outline', 'fill', 'build']);
  expect(jobOf(jobs, 'read').searches).toBe(false);
  expect(segmented).toHaveLength(1);
  const build = jobOf(jobs, 'build');
  expect(new Uint8Array(build.labels)).toEqual(Uint8Array.of(1));
  expect(build.lesion!.origin).toEqual({ from: 'file', file: 'mask.nii' });
  // Kept for the next run of its registration.
  expect(accepted.outline).toEqual(Uint8Array.of(2));
});

test('a search run again shows its outline for review in the first one’s place', async () => {
  const { jobs, kinds } = lesionWorker();
  segmentsInTurn();
  const { files, shown } = reviewed('search', ['search', 'use']);
  await files;
  expect(kinds()).toEqual(['read', 'outline', 'outline', 'fill', 'build']);
  expect(jobs.flatMap((job) => (job.kind === 'outline' ? [job.again] : []))).toEqual([false, true]);
  expect(shown[1]).toEqual(shown[0]);
});

test('a scan not asked for a lesion is neither searched nor reviewed', async () => {
  const { jobs, kinds } = lesionWorker();
  segmentsInTurn();
  const { files, listening } = reviewed(null, []);
  await files;
  expect(kinds()).toEqual(['read', 'build']);
  expect(jobOf(jobs, 'read').searches).toBe(false);
  expect(listening.onReview).not.toHaveBeenCalled();
  expect(jobOf(jobs, 'build')).not.toHaveProperty('lesion');
});

test('the time the reader takes over an outline is not counted as the lesion’s', async () => {
  const { jobs } = lesionWorker(false);
  segmentsInTurn();
  // The page's clock, an hour on once the review is answered.
  let added = 0;
  const clock = performance.now.bind(performance);
  vi.spyOn(performance, 'now').mockImplementation(() => clock() + added);
  const listening = {
    ...listener(),
    onReview: vi.fn(async ({ lesion }: LesionReview): Promise<LesionAnswer> => {
      added += 3_600_000;
      return lesion ? 'use' : maskFile('mask.nii', 1);
    }),
  };
  await buildScan(
    new File([new Uint8Array(352)], 'T1w.nii'),
    {} as never,
    null,
    'search',
    listening,
    new AbortController().signal,
  );
  expect(listening.onReview).toHaveBeenCalledTimes(2);
  expect(listening.onReview.mock.calls[0]![0]).toMatchObject({ search: 'none', lesion: null });
  expect(jobOf(jobs, 'build').lesion!.seconds).toBeLessThan(3600);
});

test('a scan cancelled as its outline is reviewed ends at once, its worker stopped', async () => {
  const { kinds, terminated } = lesionWorker();
  segmentsInTurn();
  const controller = new AbortController();
  const asked = deferred();
  const listening = {
    ...listener(),
    onReview: () => {
      asked.resolve();
      return new Promise<never>(() => {});
    },
  };
  const built = buildScan(
    new File([new Uint8Array(352)], 'T1w.nii'),
    {} as never,
    null,
    'search',
    listening,
    controller.signal,
  ).catch((error: unknown) => error);
  await asked.promise;
  controller.abort();
  expect(await built).toBe(controller.signal.reason);
  expect(terminated).toHaveBeenCalledOnce();
  expect(kinds()).toEqual(['read', 'outline']);
});
