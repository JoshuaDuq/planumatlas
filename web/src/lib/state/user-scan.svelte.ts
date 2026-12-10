import {
  completeLocalFiles,
  failLocalFiles,
  measuringLocalFiles,
  stageLocalFiles,
} from '../core/assets/local-anatomy.ts';
import type { BatchScan, BatchState } from '../core/user-scan/batch.ts';
import type { LobuleRefusal } from '../core/user-scan/cerebnet/lobules.ts';
import type { ScanListener } from '../core/user-scan/open.ts';
import { scanShare, scanStages, SUBJECT_STAGES } from '../core/user-scan/progress.ts';
import type { ScanInput, ScanProgress, ScanStage } from '../core/user-scan/scan.ts';
import type { RegistrationFailure, ScanError } from '../core/user-scan/scan-error.ts';
import type { Subject } from '../core/user-scan/subject.ts';
import type { Planes, ScanViewUpdate } from '../core/user-scan/view.ts';
import { keepsOpenScan, keptFiles, keptScan, serveScan, type KeptScan } from './kept-scan.ts';
import { defaultStorage, PREF_KEYS, readPref, writePref } from './prefs.ts';

type Outlines = Pick<Extract<ScanViewUpdate, { kind: 'surfaces' }>, 'white' | 'pial'>;

/** What the scan dialog draws of the scan being processed; each part arrives once and is then kept. */
export interface ScanView {
  /** The scan's three planes: as read, then on the labels' grid through the middle of the brain. */
  t1: Planes<Uint8Array> | null;
  /** The labels' colours on the same planes, RGBA. */
  labels: Planes<Uint8ClampedArray> | null;
  /** Each fitted hemisphere's white and pial surfaces where they cross the planes. */
  surfaces: Partial<Record<'left' | 'right', Outlines>>;
}

export interface ScanWork {
  status: 'working';
  /** The file's name. */
  name: string;
  progress: ScanProgress;
  /** How far the whole scan has run, 0 to 1; it never falls. */
  share: number;
  /** The stages this scan runs, in order; a guess until the worker has read the scan. */
  stages: readonly ScanStage[];
  /** How long each finished stage took, in seconds, and how long the one running has. */
  took: Partial<Record<ScanStage, number>>;
  stageSeconds: number;
  /** Seconds since the file was chosen. */
  elapsed: number;
  /** The file's grid, once read. */
  input: ScanInput | null;
  /** TopoFit failed on this device, so the cortex is meshed from the labels. */
  fitFailed: boolean;
  /** The scan runs under a FreeSurfer licence; without one the cortex is meshed from the labels. */
  licensed: boolean;
  /** A FreeSurfer subject's folder, read as it is: no licence or WebGPU bears on it. */
  subject: boolean;
  /** The scan is open as the subject while its cortex is still registered, or a folder measured. */
  opened: boolean;
  /**
   * The cerebellar lobules, which run once the scan is open: when they began, then how long they
   * took and why there are none, where there are none.
   */
  lobules: { started: number; seconds?: number; refused?: LobuleRefusal } | null;
  view: ScanView;
}

/** What the app does for the scan: the app opens again on each anatomy, the scan's store does not. */
export interface ScanFollower {
  /** Open the scan just built as the subject. */
  open: () => void;
  /** Open the scan again on its staged atlases, the view kept. */
  showAtlases: () => void;
  /**
   * A later build of the open scan is staged, to be drawn when the app next opens: its registered
   * atlases, or its cerebellar lobules alone.
   */
  registered: (staged: 'atlases' | 'lobules') => void;
  /**
   * The registration failed, for `failure`; the scan stays open without fsaverage's atlases. False
   * where this app shows another subject and said nothing: the app that next follows the scan is told.
   */
  registrationFailed: (failure: RegistrationFailure) => boolean;
  /** The open folder's measures are among its files, its manifest whole (local-anatomy.ts). */
  measured: () => void;
}

/**
 * The reader's FreeSurfer licence: none, one FreeSurfer's check is reading, one it refused, one
 * that could not be checked (the tools did not load), or one it accepted, kept in this browser.
 */
export type LicenceState = 'none' | 'checking' | 'refused' | 'unchecked' | 'loaded';

export type UserScanState =
  { status: 'idle' } | ScanWork | { status: 'error'; error: unknown; name: string };

/**
 * Builds the files of the reader's anatomy from their scan, reporting to `listener` until `signal`
 * aborts. FreeSurfer's code runs only under `licence`. A scan that `opens` is registered and its
 * lobules labelled after it opens; a batch's only measures (open.ts `buildScan`).
 */
export type BuildScan = (
  file: File,
  licence: string | null,
  listener: ScanListener,
  signal: AbortSignal,
  opens: boolean,
) => Promise<Map<string, ArrayBuffer> | null>;

/** The scan's own chunk: what reads the file, runs brainchop and starts the scan worker. */
const loadPipeline = () => import('../core/user-scan/open.ts');

const buildInBrowser: BuildScan = async (file, licence, listener, signal, opens) => {
  const { buildScan, scanCompanions } = await loadPipeline();
  return buildScan(file, await scanCompanions(), licence, listener, signal, opens);
};

/**
 * Builds the files of the anatomy of a FreeSurfer subject from its folder's own files. One that
 * `opens` gives `onOpen` its first files and returns those its measures give (open.ts `buildSubject`).
 */
export type BuildSubject = (
  subject: Subject,
  listener: ScanListener,
  signal: AbortSignal,
  opens: boolean,
) => Promise<Map<string, ArrayBuffer>>;

const buildSubjectInBrowser: BuildSubject = async (subject, listener, signal, opens) => {
  const { buildSubject, scanCompanions } = await loadPipeline();
  return buildSubject(subject, await scanCompanions(), listener, signal, opens);
};

/** Whether FreeSurfer's own check accepts the text of a license.txt. */
export type CheckLicence = (licence: string) => Promise<boolean>;

const checkInBrowser: CheckLicence = async (licence) =>
  (await loadPipeline()).checkLicence(licence);

/** Keeps the open scan's built files in this browser, and deletes them (kept-scan.ts). */
export interface ScanKeeper {
  kept: () => KeptScan | null;
  keepsOpen: () => boolean;
  keep: () => Promise<KeptScan>;
  forget: () => Promise<void>;
}

/** A ScanError, told apart by its name: its module loads with the scan, not with the page. */
const isScanError = (error: unknown): error is ScanError =>
  error instanceof Error && error.name === 'ScanError';

// A license.txt is five short lines; a larger file is not read.
const LICENCE_BYTES = 4096;

/**
 * The reader's own T1 scan: segmented and meshed in this browser, then opened as an anatomy of this
 * page by `follower.open`. Its files stay in memory; nothing is uploaded or carried in a link, and
 * nothing is stored unless the reader keeps the built anatomy in this browser (`keep`).
 * FreeSurfer's surface fit and registration run under the reader's own licence, which `check` has
 * FreeSurfer accept before `storage` keeps it. A registered scan opens as its registration begins
 * and the atlases it gives are staged for the app's next opening.
 */
export function createUserScanStore({
  follower,
  build = buildInBrowser,
  buildSubject = buildSubjectInBrowser,
  check = checkInBrowser,
  storage = defaultStorage(),
  keeper = {
    kept: () => keptScan(storage),
    keepsOpen: () => keepsOpenScan(storage),
    keep: async () => (await keptFiles()).keepScan(storage),
    forget: async () => (await keptFiles()).forgetScan(storage),
  },
}: {
  follower: ScanFollower;
  build?: BuildScan;
  buildSubject?: BuildSubject;
  check?: CheckLicence;
  storage?: Storage | null;
  keeper?: ScanKeeper;
}) {
  let state = $state.raw<UserScanState>({ status: 'idle' });
  /** What the build staged for the app's next opening adds to the open scan. */
  let staged = $state<'atlases' | 'lobules' | null>(null);
  /** Why the scan last processed has no lobules, until another is. */
  let lobulesRefused = $state<LobuleRefusal | null>(null);
  let running: AbortController | null = null;
  /** The file of the open scan whose registration failed, and why: `registerAgain` runs on it. */
  let unregistered = $state.raw<{ file: File; failure: RegistrationFailure } | null>(null);
  /** A failed registration no app has yet said. */
  let unsaid: RegistrationFailure | null = null;
  let licence = $state(readPref(PREF_KEYS.freesurferLicence, storage));
  let checked = $state<Exclude<LicenceState, 'none' | 'loaded'> | null>(null);
  let kept = $state.raw(keeper.kept());
  let keepsOpen = $state(keeper.keepsOpen());
  let keeping = $state.raw<'saving' | ScanError | null>(null);
  let batch = $state.raw<BatchState | null>(null);
  // A reload or a closed tab ends the scan, so the browser asks before either while it runs.
  const asks = (event: BeforeUnloadEvent) => event.preventDefault();
  // Another tab kept a scan in this one's place, or removed the kept one.
  globalThis.addEventListener('storage', ({ key }) => {
    if (key !== PREF_KEYS.keptScan) return;
    kept = keeper.kept();
    keepsOpen = keeper.keepsOpen();
  });
  const keep = async () => {
    keeping = 'saving';
    try {
      kept = await keeper.keep();
      keeping = null;
    } catch (error) {
      // A write the browser refused leaves the scan kept before it, or none.
      kept = keeper.kept();
      keeping = isScanError(error) ? error : null;
      if (!isScanError(error)) throw error;
    } finally {
      // Another scan may have opened meanwhile.
      keepsOpen = keeper.keepsOpen();
    }
  };
  /**
   * Runs one scan to its open anatomy: `start` builds its files, reporting to the listener it is given.
   * A scan `opened` already keeps the files it is open on, and only its registration is awaited.
   * Says how it ended: `built`, `stopped`, or why the registration of the open scan failed.
   */
  const run = async (
    name: string,
    { licensed, subject, opened }: Pick<ScanWork, 'licensed' | 'subject' | 'opened'>,
    stages: (fits: boolean) => readonly ScanStage[],
    start: (
      listener: ScanListener,
      signal: AbortSignal,
    ) => Promise<Map<string, ArrayBuffer> | null>,
  ): Promise<'built' | 'stopped' | RegistrationFailure> => {
    if (running) throw new Error('A scan is already being segmented.');
    const { signal } = (running = new AbortController());
    unregistered = null;
    const started = performance.now();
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
      view: { t1: null, labels: null, surfaces: {} },
    };
    lobulesRefused = null;
    const report = (change: Partial<ScanWork> = {}) => {
      if (signal.aborted) return;
      work = { ...work, ...change };
      const share = scanShare(work.stages, work.progress, secondsSince(since));
      work = {
        ...work,
        share: Math.max(work.share, share),
        stageSeconds: secondsSince(stageStarted),
        elapsed: secondsSince(started),
      };
      state = work;
    };
    // A step that reports nothing until it ends counts up with time, and so does the clock.
    const ticking = setInterval(report, 1000);
    globalThis.addEventListener('beforeunload', asks);
    report();
    const serve = (files: Map<string, ArrayBuffer>) => {
      // A folder's measures follow its first view.
      serveScan(files, !subject);
      keepsOpen = false;
      keeping = null;
    };
    // Why the registration failed, as the worker says it; null where it did not.
    let failure: RegistrationFailure | null = null;
    // The build gave the files a registered scan opens on.
    let offered = false;
    try {
      const files = await start(
        {
          onRead: ({ input, fits }) => {
            if (!subject && !fits) lobulesRefused = 'no-webgpu';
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
          // A hemisphere fitted before the failure is not used: its outlines leave the planes.
          onFitFailed: () => report({ fitFailed: true, view: { ...work.view, surfaces: {} } }),
          onRegistrationFailed: (said) => (failure = said),
          onOpen: (first) => {
            offered = true;
            if (signal.aborted || work.opened) return;
            serve(first);
            report({ opened: true });
            follower.open();
          },
          onLobules: (lobules) => {
            if (signal.aborted || !work.lobules) return;
            const took = secondsSince(work.lobules.started);
            if (typeof lobules === 'string') {
              lobulesRefused = lobules;
              report({ lobules: { ...work.lobules, seconds: took, refused: lobules } });
              return;
            }
            report({ lobules: { ...work.lobules, seconds: took } });
            // Run again with a fit that failed, they would replace the open scan's fitted cortex.
            if (opened && work.fitFailed) return;
            stageLocalFiles(lobules);
            staged = 'lobules';
            follower.registered('lobules');
            if (keepsOpen) void keep();
          },
        },
        signal,
      );
      // A folder is measured once it reads so: its consumers then find what they wait for.
      if (subject) {
        completeLocalFiles(files!);
        follower.measured();
      }
      // The clock stops with the scan: a later tick would say it is still being processed.
      clearInterval(ticking);
      state = { status: 'idle' };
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
        follower.open();
        return 'built';
      }
      // Registered again, a fit that did not run this time gives no atlases: the open scan stands.
      if (!offered) return { cause: 'fit' };
      stageLocalFiles(files);
      staged = 'atlases';
      follower.registered('atlases');
      // A kept scan is kept with its atlases, before the reader asks to see them. The scan has
      // ended: another may begin while they are saved.
      if (keepsOpen) void keep();
      return 'built';
    } catch (error) {
      state = { status: 'idle' };
      // A folder that opened stays open without its measures; what waits on them is given the error.
      if (subject && measuringLocalFiles()) {
        failLocalFiles(error);
        console.error(error);
        return { cause: 'unexpected' };
      }
      // An open scan stays open, without the atlases its registration would have given.
      if (signal.aborted) return work.opened ? { cause: 'cancelled' } : 'stopped';
      if (work.opened && isScanError(error) && error.code === 'worker') {
        return { cause: 'worker' };
      }
      console.error(error);
      if (work.opened) return { cause: 'unexpected' };
      state = { status: 'error', error, name };
      return 'stopped';
    } finally {
      clearInterval(ticking);
      globalThis.removeEventListener('beforeunload', asks);
      running = null;
    }
  };
  /** Reads `file` as the scan; `again` on the scan already open, whose registration failed. */
  const read = async (file: File, again = false) => {
    const registers = Boolean(import.meta.env.SCAN_TOOLS);
    // The licence as the scan begins: one loaded or removed meanwhile is the next scan's.
    const held = licence;
    const ended = await run(
      file.name,
      { licensed: held !== null, subject: false, opened: again },
      (fits) => scanStages(fits, held !== null, registers),
      (listener, signal) => build(file, held, listener, signal, true),
    );
    if (ended === 'built' || ended === 'stopped') return;
    // A scan left open without its atlases can be registered again, under a licence FreeSurfer takes.
    unregistered = { file, failure: ended };
    if (ended.cause === 'licence') {
      licence = null;
      writePref(PREF_KEYS.freesurferLicence, null, storage);
      checked = 'refused';
    }
    // The reader's own cancel is not said again.
    if (ended.cause !== 'cancelled') unsaid = follower.registrationFailed(ended) ? null : ended;
  };
  return {
    get state() {
      return state;
    },
    /** Registered atlases wait for the app's next opening. */
    get atlasesStaged() {
      return staged === 'atlases';
    },
    /** The cerebellar lobules alone wait for the app's next opening. */
    get lobulesStaged() {
      return staged === 'lobules';
    },
    /** Why the open scan has no lobules, or null. */
    get lobulesRefused() {
      return lobulesRefused;
    },
    /** The open folder is being measured: its statistics, MNI152 space and ribbon labels follow. */
    get measuring() {
      return state.status === 'working' && state.subject && state.opened;
    },
    /** The app opened again: it follows the scan from here, and has adopted any staged build. */
    follow(next: ScanFollower) {
      follower = next;
      staged = null;
      if (unsaid && follower.registrationFailed(unsaid)) unsaid = null;
    },
    /** Opens the app again on the scan, with the atlases its registration staged. */
    showAtlases() {
      follower.showAtlases();
    },
    /** The scan kept in this browser, the open one or an earlier one. */
    get kept() {
      return kept;
    },
    /** The open scan is the kept one. */
    get keepsOpen() {
      return keepsOpen;
    },
    /** The open scan is being saved, or why the browser did not keep it. */
    get keeping() {
      return keeping;
    },
    /** Keeps the open scan's built anatomy in this browser, in place of any kept before. */
    keep,
    /** Deletes the kept scan from this browser. */
    async forget() {
      await keeper.forget();
      kept = null;
      keepsOpen = false;
      keeping = null;
    },
    get licence(): LicenceState {
      return checked ?? (licence === null ? 'none' : 'loaded');
    },
    /** Has FreeSurfer check the reader's license.txt, and keeps it in this browser once accepted. */
    async useLicence(file: File) {
      if (checked === 'checking') throw new Error('A licence is already being checked.');
      checked = 'checking';
      try {
        const text = file.size > LICENCE_BYTES ? null : await file.text();
        if (text === null || !(await check(text))) {
          checked = 'refused';
          return;
        }
        licence = text;
        writePref(PREF_KEYS.freesurferLicence, text, storage);
        checked = null;
      } catch (error) {
        console.error(error);
        checked = 'unchecked';
      }
    },
    forgetLicence() {
      licence = null;
      checked = null;
      writePref(PREF_KEYS.freesurferLicence, null, storage);
    },
    read,
    /** The open scan's registration failed, and can run again. */
    get registrationFailed() {
      return unregistered !== null;
    },
    /** Why the open scan's registration failed. */
    get registrationFailure() {
      return unregistered?.failure ?? null;
    },
    /** Processes the scan's file again for its registration; the scan stays open as it is. */
    registerAgain() {
      if (!unregistered) throw new Error('No registration failed.');
      if (licence === null) throw new Error('No FreeSurfer licence is loaded.');
      return read(unregistered.file, true);
    },
    /** Opens a FreeSurfer subject's folder as the scan: its own surfaces and labels, read as they are. */
    async readSubject(subject: Subject) {
      await run(
        subject.name,
        { licensed: licence !== null, subject: true, opened: false },
        () => SUBJECT_STAGES,
        (listener, signal) => buildSubject(subject, listener, signal, true),
      );
    },
    /** Several scans measured into one table, while they run and once they have. */
    get batch() {
      return batch;
    },
    /**
     * Measures `scans` one at a time into one table (batch.ts), each through this route without the
     * registration. Nothing is opened; the masthead follows the queue's figure.
     */
    async readBatch(scans: readonly BatchScan[]) {
      if (running) throw new Error('A scan is already being segmented.');
      const { signal } = (running = new AbortController());
      const held = licence;
      globalThis.addEventListener('beforeunload', asks);
      try {
        const { runBatch } = await import('../core/user-scan/batch.ts');
        await runBatch(
          scans,
          {
            scan: (file, listener, aborts) => build(file, held, listener, aborts, false),
            subject: (subject, listener, aborts) => buildSubject(subject, listener, aborts, false),
          },
          held !== null,
          (next) => {
            batch = next;
            const scan = next.scans.find((entry) => entry.status === 'working');
            state =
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
                    licensed: held !== null,
                    subject: 'subject' in scan,
                    opened: false,
                    view: { t1: null, labels: null, surfaces: {} },
                    lobules: null,
                  }
                : { status: 'idle' };
          },
          signal,
        );
      } finally {
        globalThis.removeEventListener('beforeunload', asks);
        running = null;
      }
    },
    /** Puts an ended batch's table away. */
    dismissBatch() {
      if (!batch?.running) batch = null;
    },
    /**
     * Fetches the scan's chunk ahead of a file, as the dialog opens. A chunk a deploy has replaced
     * is said when a scan is read, by the page's own preload-error notice.
     */
    prepare() {
      void loadPipeline().catch(() => {});
    },
    /** Stops the scan being segmented, with every worker it runs. */
    cancel() {
      running?.abort();
    },
    /** Puts a failed scan's error away, as the dialog does when the reader chooses another file. */
    dismiss() {
      if (state.status === 'error') state = { status: 'idle' };
    },
  };
}

export type UserScanStore = ReturnType<typeof createUserScanStore>;

let page: UserScanStore | undefined;

/** The page's one scan, followed by the app now open: it keeps registering while the app opens again. */
export function pageUserScan(follower: ScanFollower): UserScanStore {
  if (page) page.follow(follower);
  else page = createUserScanStore({ follower });
  return page;
}
