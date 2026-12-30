import { stagedFiles } from '../core/assets/local-anatomy.ts';
import type { BatchScan, BatchState } from '../core/user-scan/batch.ts';
import type { LobuleRefusal } from '../core/user-scan/cerebnet/lobules.ts';
import type {
  AcceptedLesion,
  LesionAnswer,
  LesionRequest,
  LesionReview,
} from '../core/user-scan/lesion/review.ts';
import type { ScanListener } from '../core/user-scan/open.ts';
import type { ScanInput, ScanProgress, ScanStage } from '../core/user-scan/scan.ts';
import type { RegistrationFailure } from '../core/user-scan/scan-error.ts';
import { ScanError, scanChunk } from '../core/user-scan/scan-failure.ts';
import type { NextbrainFolder } from '../core/user-scan/nextbrain/folder.ts';
import type { Subject } from '../core/user-scan/subject.ts';
import type { TractFolder } from '../core/user-scan/tracts/folder.ts';
import type { Planes, ScanViewUpdate } from '../core/user-scan/view.ts';
import { keepsOpenScan, keptFiles, keptScan, type KeptScan } from './kept-scan.ts';
import { defaultStorage, PREF_KEYS, readPref, writePref } from './prefs.ts';
import type { ScanHost } from './scan-run.ts';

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
  /** The lesion's outline the scan waits for its reader to check. */
  review: { shown: LesionReview; answer: (answer: LesionAnswer) => void } | null;
  /** The outline was used or ignored, so no other review follows. */
  reviewed: boolean;
  view: ScanView;
}

/** What a reader's own folder added to the open scan. */
export type Placed = 'tracts' | 'nextbrain';

/** What the app does for the scan: the app opens again on each anatomy, the scan's store does not. */
export interface ScanFollower {
  /** Open the scan just built as the subject. */
  open: () => void;
  /** Open the scan again with what a folder added, the view kept, where the app shows the scan. */
  showPlaced: (placed: Placed) => void;
  /**
   * A later build of the open scan is staged, to be drawn when the app next opens: its registered
   * atlases, or its cerebellar lobules alone. An app that shows the scan opens again on it.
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
 * aborts. FreeSurfer's code runs only under `licence`. A scan is registered and its lobules
 * labelled after it opens (open.ts `buildScan`). `lesion` asks for a lesion's outline first.
 */
export type BuildScan = (
  file: File,
  licence: string | null,
  lesion: LesionRequest,
  listener: ScanListener,
  signal: AbortSignal,
) => Promise<Map<string, ArrayBuffer> | null>;

/** The scan's own chunk: what reads the file, runs brainchop and starts the scan worker. */
const loadPipeline = () => scanChunk(import('../core/user-scan/open.ts'));

const buildInBrowser: BuildScan = async (file, licence, lesion, listener, signal) => {
  const { buildScan, scanCompanions } = await loadPipeline();
  return buildScan(file, await scanCompanions(), licence, lesion, listener, signal);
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

/** What runs a scan (scan-run.ts), loaded as the dialog opens and awaited as a scan starts. */
export type RunScan = typeof import('./scan-run.ts');

const loadRunScan = () => import('./scan-run.ts');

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
  runScan = loadRunScan,
}: {
  follower: ScanFollower;
  build?: BuildScan;
  buildSubject?: BuildSubject;
  check?: CheckLicence;
  storage?: Storage | null;
  keeper?: ScanKeeper;
  runScan?: () => Promise<RunScan>;
}) {
  let state = $state.raw<UserScanState>({ status: 'idle' });
  /** What the build staged for the app's next opening adds to the open scan, until it is said. */
  let staged: 'atlases' | 'lobules' | null = null;
  /** Why the scan last processed has no lobules, until another is. */
  let lobulesRefused = $state<LobuleRefusal | null>(null);
  let running: AbortController | null = null;
  let runs: RunScan | undefined;
  const loaded = async () => (runs ??= await runScan());
  /** The file of the open scan whose registration failed, and why: `registerAgain` runs on it. */
  let unregistered = $state.raw<{
    file: File;
    failure: RegistrationFailure;
    lesion: AcceptedLesion | null;
  } | null>(null);
  /** A failed registration no app has yet said. */
  let unsaid: RegistrationFailure | null = null;
  /** What was placed on the open scan that the app, about to open again, has yet to say. */
  let placed: Placed | null = null;
  let licence = $state(readPref(PREF_KEYS.freesurferLicence, storage));
  let checked = $state<Exclude<LicenceState, 'none' | 'loaded'> | null>(null);
  let kept = $state.raw(keeper.kept());
  let keepsOpen = $state(keeper.keepsOpen());
  let keeping = $state.raw<'saving' | ScanError | null>(null);
  let batch = $state.raw<BatchState | null>(null);
  // Another tab kept a scan in this one's place or removed the kept one, or loaded or removed the
  // licence. A running scan keeps the licence it began with. A null key is another tab's clear of
  // the whole storage.
  globalThis.addEventListener('storage', ({ key }) => {
    if (key === null || key === PREF_KEYS.freesurferLicence) {
      licence = readPref(PREF_KEYS.freesurferLicence, storage);
      // What this tab said of its own file gives way; a check under way says how it ends.
      if (checked !== 'checking') checked = null;
    }
    if (key === null || key === PREF_KEYS.keptScan) {
      kept = keeper.kept();
      keepsOpen = keeper.keepsOpen();
    }
  });
  /** Keepings asked and not yet ended: the last to end says how it went. */
  let keepings = 0;
  const keep = async () => {
    keepings++;
    keeping = 'saving';
    try {
      kept = await keeper.keep();
      if (keepings === 1) keeping = null;
    } catch (error) {
      // A write the browser refused leaves the scan kept before it, or none.
      kept = keeper.kept();
      if (keepings === 1) keeping = error instanceof ScanError ? error : null;
      if (!(error instanceof ScanError)) throw error;
    } finally {
      keepings--;
      // Another scan may have opened meanwhile.
      keepsOpen = keeper.keepsOpen();
    }
  };
  const host: ScanHost = {
    get follower() {
      return follower;
    },
    set state(next: UserScanState) {
      state = next;
    },
    set batch(next: BatchState | null) {
      batch = next;
    },
    set staged(next: ScanHost['staged']) {
      staged = next;
    },
    set lobulesRefused(next: LobuleRefusal | null) {
      lobulesRefused = next;
    },
    set unregistered(next: null) {
      unregistered = next;
    },
    get keepsOpen() {
      return keepsOpen;
    },
    set keepsOpen(next) {
      keepsOpen = next;
    },
    set keeping(next: ScanHost['keeping']) {
      keeping = next;
    },
    get running() {
      return running;
    },
    set running(next) {
      running = next;
    },
    keep,
  };
  /** The code that runs a scan; null where it cannot be fetched, the scan `name` ended for that. */
  const ready = async (name: string) => {
    try {
      return await loaded();
    } catch (cause) {
      console.error(cause);
      state = { status: 'error', error: new ScanError('chunk', { cause }), name };
      return null;
    }
  };
  /**
   * Runs one scan to its open anatomy (scan-run.ts `run`): at once where `prepare` has fetched the
   * code that runs it, `stopped` where that code cannot be fetched.
   */
  const run = async (
    name: string,
    flags: Pick<ScanWork, 'licensed' | 'subject' | 'opened'> & { outlines: boolean },
    start: (
      listener: ScanListener,
      signal: AbortSignal,
    ) => Promise<Map<string, ArrayBuffer> | null>,
  ) => {
    const waited = !runs;
    const code = runs ?? (await ready(name));
    // A file taken while the code came down, after one that began first: the dialog takes no other
    // file while a scan runs.
    if (!code || (waited && running)) return 'stopped';
    return code.run(host, name, flags, start);
  };
  /**
   * Reads `file` as the scan, asking for the `lesion` outlined; `again` on the scan already open,
   * whose registration failed.
   */
  const read = async (file: File, lesion: LesionRequest = null, again = false) => {
    // The licence as the scan begins: one loaded or removed meanwhile is the next scan's.
    const held = licence;
    // The outline this scan is built around: a registration run again takes it as it was accepted.
    let accepted = lesion === 'search' ? null : lesion;
    const ended = await run(
      file.name,
      { licensed: held !== null, subject: false, opened: again, outlines: lesion !== null },
      (listener, signal) =>
        build(
          file,
          held,
          lesion,
          {
            ...listener,
            onReview: async (review) => {
              const answer = await listener.onReview(review);
              if (answer === 'use') accepted = review.lesion;
              return answer;
            },
          },
          signal,
        ),
    );
    if (ended === 'built' || ended === 'stopped') return;
    // A scan left open without its atlases can be registered again, under a licence FreeSurfer takes.
    unregistered = { file, failure: ended, lesion: accepted };
    if (ended.cause === 'licence') {
      licence = null;
      writePref(PREF_KEYS.freesurferLicence, null, storage);
      checked = 'refused';
    }
    // The reader's own cancel is not said again.
    if (ended.cause !== 'cancelled') unsaid = follower.registrationFailed(ended) ? null : ended;
  };
  // An open scan takes a folder while its lobules or registration run; a subject folder being
  // measured holds its files whole only once it is.
  const requireWhole = () => {
    if (state.status === 'working' && !(state.opened && !state.subject))
      throw new Error('A scan is being processed.');
  };
  const added = (what: Placed) => {
    if (keepsOpen) void keep();
    placed = what;
    follower.showPlaced(what);
  };
  return {
    get state() {
      return state;
    },
    /** Why the open scan has no lobules, or null. */
    get lobulesRefused() {
      return lobulesRefused;
    },
    /** The open folder is being measured: its statistics, MNI152 space and ribbon labels follow. */
    get measuring() {
      return state.status === 'working' && state.subject && state.opened;
    },
    /**
     * The app opened again and follows the scan from here. It is told what it missed as it opened:
     * the failed registration not yet said, a build staged after it adopted one, the folder measured.
     */
    follow(next: ScanFollower) {
      follower = next;
      if (unsaid && follower.registrationFailed(unsaid)) unsaid = null;
      if (stagedFiles()) {
        if (staged) follower.registered(staged);
        else if (placed) follower.showPlaced(placed);
      }
      follower.measured();
    },
    /**
     * Once after the app adopted a staged build: what it added, its atlases or its lobules. A build
     * staged since is said by the opening that adopts it.
     */
    takeAdopted() {
      if (stagedFiles()) return null;
      const was = staged;
      staged = null;
      return was;
    },
    /** The scan kept in this browser, the open one or an earlier one. */
    get kept() {
      return kept;
    },
    /** The open scan is the kept one. */
    get keepsOpen() {
      return keepsOpen;
    },
    /** The open scan is being saved, or why the browser did not keep or remove it. */
    get keeping() {
      return keeping;
    },
    /** Keeps the open scan's built anatomy in this browser, in place of any kept before. */
    keep,
    /** Deletes the kept scan from this browser. */
    async forget() {
      const file = kept?.name;
      try {
        await keeper.forget();
      } catch (cause) {
        keeping =
          cause instanceof ScanError ? cause : new ScanError('removeFailed', { file, cause });
        return;
      }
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
      return read(unregistered.file, unregistered.lesion, true);
    },
    /** Opens a FreeSurfer subject's folder as the scan: its own surfaces and labels, read as they are. */
    async readSubject(subject: Subject) {
      await run(
        subject.name,
        { licensed: licence !== null, subject: true, opened: false, outlines: false },
        (listener, signal) => buildSubject(subject, listener, signal, true),
      );
    },
    /**
     * Places a TractSeg output folder's tracts on the open scan (tracts/open.ts), then opens the app
     * again on the scan with them; the app next open on the scan says so (`takePlaced`).
     * `onProgress` is told the share done, 0 to 1.
     */
    async readTracts(
      folder: TractFolder,
      name: string,
      onProgress: (share: number) => void,
      signal: AbortSignal,
    ) {
      requireWhole();
      const { placeTracts } = await scanChunk(import('../core/user-scan/tracts/open.ts'));
      if (await placeTracts(folder, name, onProgress, signal)) added('tracts');
    },
    /** Adds a NextBrain output folder to the open scan as a detail level, as `readTracts` its tracts. */
    async readNextbrain(
      folder: NextbrainFolder,
      onProgress: (share: number) => void,
      signal: AbortSignal,
    ) {
      requireWhole();
      const { placeNextbrain } = await scanChunk(import('../core/user-scan/nextbrain/open.ts'));
      if (await placeNextbrain(folder, onProgress, signal)) added('nextbrain');
    },
    /** Once after a folder was added: what it added, for the app that opened again to say. */
    takePlaced() {
      if (stagedFiles()) return null;
      const was = placed;
      placed = null;
      return was;
    },
    /** Several scans measured into one table, while they run and once they have. */
    get batch() {
      return batch;
    },
    /**
     * Measures the subject folders `scans` one at a time into one table (batch.ts). Nothing is
     * opened; the masthead follows the queue's figure. `name` names them where the code that runs
     * them cannot be fetched.
     */
    async readBatch(scans: readonly BatchScan[], name: string) {
      const waited = !runs;
      const code = runs ?? (await ready(name));
      if (!code || (waited && running)) return;
      await code.runBatch(host, name, scans, buildSubject);
    },
    /** Puts an ended batch's table away. */
    dismissBatch() {
      if (!batch?.running) batch = null;
    },
    /**
     * Fetches the scan's code ahead of a file, as the dialog opens: the pipeline, and what runs a
     * scan, which settles once that is in or failed. A chunk a deploy has replaced is said when a
     * scan is read, by the page's own preload-error notice.
     */
    async prepare() {
      void loadPipeline().catch(() => {});
      await loaded().catch(() => {});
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

/**
 * The page's one scan: it keeps registering while the app opens again. The app that makes it
 * follows it at once; a later one once it has opened (`follow`).
 */
export function pageUserScan(follower: ScanFollower): UserScanStore {
  return (page ??= createUserScanStore({ follower }));
}
