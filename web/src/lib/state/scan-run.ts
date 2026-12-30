/**
 * What runs the reader's scan for its store (user-scan.svelte.ts): one scan to its open anatomy, or
 * a batch into one table. A chunk of its own, off the first visit: the store fetches it
 * as the scan dialog opens, and awaits it as a scan starts.
 */
import {
  completeLocalFiles,
  failLocalFiles,
  measuringLocalFiles,
  stageLocalFiles,
} from '../core/assets/local-anatomy.ts';
import { withScanTracts } from '../core/diffusion/scan-catalog.ts';
import { withScanNextbrain } from '../core/user-scan/nextbrain/level.ts';
import type { BatchScan, BatchState } from '../core/user-scan/batch.ts';
import type { LobuleRefusal } from '../core/user-scan/cerebnet/lobules.ts';
import type { LesionAnswer } from '../core/user-scan/lesion/review.ts';
import type { ScanListener } from '../core/user-scan/open.ts';
import { scanShare, scanStages, SUBJECT_STAGES } from '../core/user-scan/progress.ts';
import { ScanError, scanChunk, type RegistrationFailure } from '../core/user-scan/scan-error.ts';
import { serveScan } from './kept-scan.ts';
import type { BuildSubject, ScanFollower, ScanWork, UserScanState } from './user-scan.svelte.ts';

/** What a run reads and sets of its store. */
export interface ScanHost {
  readonly follower: ScanFollower;
  state: UserScanState;
  batch: BatchState | null;
  staged: 'atlases' | 'lobules' | null;
  lobulesRefused: LobuleRefusal | null;
  unregistered: null;
  keepsOpen: boolean;
  keeping: 'saving' | ScanError | null;
  running: AbortController | null;
  keep: () => Promise<void>;
}

/** A later build of the open scan with what its reader's folders added, which no build makes. */
const withAdded = (files: ReadonlyMap<string, ArrayBuffer>) =>
  withScanNextbrain(withScanTracts(files));

// A reload or a closed tab ends the scan, so the browser asks before either while it runs.
const asks = (event: BeforeUnloadEvent) => event.preventDefault();

/**
 * Runs one scan to its open anatomy: `start` builds its files, reporting to the listener it is given.
 * A scan `opened` already keeps the files it is open on, and only its registration is awaited.
 * Says how it ended: `built`, `stopped`, or why the registration of the open scan failed.
 */
export async function run(
  host: ScanHost,
  name: string,
  {
    licensed,
    subject,
    opened,
    outlines,
  }: Pick<ScanWork, 'licensed' | 'subject' | 'opened'> & { outlines: boolean },
  start: (listener: ScanListener, signal: AbortSignal) => Promise<Map<string, ArrayBuffer> | null>,
): Promise<'built' | 'stopped' | RegistrationFailure> {
  if (host.running) throw new Error('A scan is already being segmented.');
  const { signal } = (host.running = new AbortController());
  host.unregistered = null;
  // A folder is read and built, then measured; a scan's stages follow its device and licence.
  const registers = Boolean(import.meta.env.SCAN_TOOLS);
  const stages = (fits: boolean, registered = registers) =>
    subject ? SUBJECT_STAGES : scanStages(fits, licensed, registered, outlines);
  let started = performance.now();
  // When the stage began, and when its step now running did.
  let stageStarted = started;
  let since = started;
  const secondsSince = (from: number) => (performance.now() - from) / 1000;
  let work: ScanWork = {
    status: 'working',
    name,
    progress: { stage: 'reading', fraction: null },
    share: 0,
    // Until the worker has asked for a WebGPU adapter, the page's own answer stands in.
    stages: stages('gpu' in navigator),
    took: {},
    stageSeconds: 0,
    elapsed: 0,
    input: null,
    fitFailed: false,
    licensed,
    subject,
    opened,
    lobules: null,
    review: null,
    reviewed: false,
    view: { t1: null, labels: null, surfaces: {} },
  };
  host.lobulesRefused = null;
  const report = (change: Partial<ScanWork> = {}) => {
    if (signal.aborted) return;
    work = { ...work, ...change };
    // The clock stands while the scan waits for its reader.
    if (work.review) return void (host.state = work);
    const share = scanShare(work.stages, work.progress, secondsSince(since));
    work = {
      ...work,
      share: Math.max(work.share, share),
      stageSeconds: secondsSince(stageStarted),
      elapsed: secondsSince(started),
    };
    host.state = work;
  };
  // A step that reports nothing until it ends counts up with time, and so does the clock.
  const ticking = setInterval(report, 1000);
  globalThis.addEventListener('beforeunload', asks);
  report();
  const serve = (files: Map<string, ArrayBuffer>) => {
    // A folder's measures follow its first view.
    serveScan(files, !subject);
    host.keepsOpen = false;
    host.keeping = null;
  };
  // Why the registration failed, as the worker says it; null where it did not.
  let failure: RegistrationFailure | null = null;
  // The build gave the files a registered scan opens on.
  let offered = false;
  try {
    const files = await start(
      {
        onRead: ({ input, fits }) => {
          if (!subject && !fits) host.lobulesRefused = 'no-webgpu';
          report({ input, stages: stages(fits) });
        },
        onProgress: (next) => {
          const { stage, fraction } = work.progress;
          if (next.stage === 'lobules') {
            // Beside the registration they have a row of their own; after the building, the stage.
            const after = work.stages.indexOf('lobules') > work.stages.indexOf(stage);
            report({ lobules: { started: performance.now() } });
            if (!after || stage === 'registering') return;
          }
          const took =
            next.stage === stage
              ? work.took
              : { ...work.took, [stage]: secondsSince(stageStarted) };
          if (next.stage !== stage) stageStarted = performance.now();
          if (next.stage !== stage || next.fraction !== fraction) since = performance.now();
          report({ progress: next, took });
        },
        onReview: async (shown) => {
          const asked = performance.now();
          const answer = await new Promise<LesionAnswer>((resolve) =>
            report({ review: { shown, answer: resolve } }),
          );
          const waited = performance.now() - asked;
          started += waited;
          stageStarted += waited;
          since += waited;
          // The outline stays up while a mask file is read in its place.
          if (!(answer instanceof File)) report({ review: null, reviewed: answer !== 'search' });
          return answer;
        },
        onView: (update) => {
          const { view } = work;
          report({
            view:
              update.kind === 'surfaces'
                ? { ...view, surfaces: { ...view.surfaces, [update.side]: update } }
                : {
                    ...view,
                    t1: update.t1,
                    labels: update.kind === 'labels' ? update.labels : null,
                  },
          });
        },
        // A hemisphere fitted before the failure is not used: its outlines leave the planes. A fit
        // that failed registers nothing, so the registration is not listed.
        onFitFailed: () =>
          report({
            fitFailed: true,
            stages: stages(true, false),
            view: { ...work.view, surfaces: {} },
          }),
        onRegistrationFailed: (said) => (failure = said),
        onOpen: (first) => {
          offered = true;
          if (signal.aborted || work.opened) return;
          serve(first);
          report({ opened: true });
          host.follower.open();
        },
        onLobules: (lobules) => {
          if (signal.aborted || !work.lobules) return;
          const took = secondsSince(work.lobules.started);
          if (typeof lobules === 'string') {
            host.lobulesRefused = lobules;
            report({ lobules: { ...work.lobules, seconds: took, refused: lobules } });
            return;
          }
          report({ lobules: { ...work.lobules, seconds: took } });
          // Run again with a fit that failed, they would replace the open scan's fitted cortex.
          if (opened && work.fitFailed) return;
          stageLocalFiles(withAdded(lobules));
          host.staged = 'lobules';
          host.follower.registered('lobules');
          if (host.keepsOpen) void host.keep();
        },
      },
      signal,
    );
    // A folder is measured once it reads so: its consumers then find what they wait for.
    if (subject) {
      completeLocalFiles(files!);
      host.follower.measured();
    }
    // The clock stops with the scan: a later tick would say it is still being processed.
    clearInterval(ticking);
    host.state = { status: 'idle' };
    if (subject) return 'built';
    if (!files) {
      if (failure) return failure;
      // A fit that failed registers nothing: run again, the open scan stands without atlases.
      if (work.fitFailed) return opened ? { cause: 'fit' } : 'built';
      // Nothing follows the open scan: the lobules were its last stage.
      return work.progress.stage === 'lobules' ? 'built' : { cause: 'unexpected' };
    }
    if (!work.opened) {
      serve(files);
      host.follower.open();
      return 'built';
    }
    // Registered again, a fit that did not run this time gives no atlases: the open scan stands.
    if (!offered) return { cause: 'fit' };
    stageLocalFiles(withAdded(files));
    host.staged = 'atlases';
    host.follower.registered('atlases');
    // A kept scan is kept with its atlases, before the reader asks to see them. The scan has
    // ended: another may begin while they are saved.
    if (host.keepsOpen) void host.keep();
    return 'built';
  } catch (error) {
    host.state = { status: 'idle' };
    // A folder that opened stays open without its measures; what waits on them is given the error.
    if (subject && measuringLocalFiles()) {
      failLocalFiles(error);
      if (!signal.aborted) console.error(error);
      return { cause: 'unexpected' };
    }
    // An open scan stays open, without the atlases its registration would have given.
    if (signal.aborted) return work.opened ? { cause: 'cancelled' } : 'stopped';
    // The scan's worker stopped, or code it fetched once the scan opened could not be fetched.
    if (
      work.opened &&
      error instanceof ScanError &&
      (error.code === 'worker' || error.code === 'chunk')
    ) {
      return { cause: error.code };
    }
    console.error(error);
    if (work.opened) return { cause: 'unexpected' };
    host.state = { status: 'error', error, name };
    return 'stopped';
  } finally {
    clearInterval(ticking);
    globalThis.removeEventListener('beforeunload', asks);
    host.running = null;
  }
}

/**
 * Measures the subject folders `scans` one at a time into one table (batch.ts), each through
 * `buildSubject`. Nothing is opened; the masthead follows the queue's figure. Where the code that
 * measures them cannot be fetched, the batch `name` ends for that.
 */
export async function runBatch(
  host: ScanHost,
  name: string,
  scans: readonly BatchScan[],
  buildSubject: BuildSubject,
): Promise<void> {
  if (host.running) throw new Error('A scan is already being segmented.');
  const { signal } = (host.running = new AbortController());
  globalThis.addEventListener('beforeunload', asks);
  try {
    const batch = await scanChunk(import('../core/user-scan/batch.ts')).catch((error: unknown) => {
      console.error(error);
      host.state = { status: 'error', error, name };
      return null;
    });
    if (!batch) return;
    await batch.runBatch(
      scans,
      (subject, listener, aborts) => buildSubject(subject, listener, aborts, false),
      (next) => {
        host.batch = next;
        const scan = next.scans.find((entry) => entry.status === 'working');
        host.state =
          scan?.status === 'working'
            ? {
                status: 'working',
                name: scan.name,
                progress: scan.progress,
                share: next.share,
                stages: scan.stages,
                took: {},
                stageSeconds: 0,
                elapsed: next.elapsed,
                input: null,
                fitFailed: false,
                licensed: false,
                subject: true,
                opened: false,
                view: { t1: null, labels: null, surfaces: {} },
                lobules: null,
                review: null,
                reviewed: false,
              }
            : { status: 'idle' };
      },
      signal,
    );
  } finally {
    globalThis.removeEventListener('beforeunload', asks);
    host.running = null;
  }
}
