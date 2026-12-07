import { ASSET_BASE } from '../../../build/site.ts';
import { SCAN_ANATOMY, serveLocalAnatomy } from '../core/assets/local-anatomy.ts';
import type { PublishedAnatomy } from '../core/assets/published-anatomy.ts';
import type { ScanListener } from '../core/user-scan/open.ts';
import { scanShare, scanStages } from '../core/user-scan/progress.ts';
import type { ScanInput, ScanProgress, ScanStage } from '../core/user-scan/scan.ts';
import type { Planes, ScanViewUpdate } from '../core/user-scan/view.ts';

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
  view: ScanView;
}

export type UserScanState =
  { status: 'idle' } | ScanWork | { status: 'error'; error: unknown; name: string };

/** Builds the files of the reader's anatomy from their scan, reporting to `listener` until `signal` aborts. */
export type BuildScan = (
  file: File,
  listener: ScanListener,
  signal: AbortSignal,
) => Promise<Map<string, ArrayBuffer>>;

/** The scan's own chunk: what reads the file, runs brainchop and starts the scan worker. */
const loadPipeline = () => import('../core/user-scan/open.ts');

const buildInBrowser: BuildScan = async (file, listener, signal) => {
  const { buildScan, scanCompanions } = await loadPipeline();
  return buildScan(file, await scanCompanions(), listener, signal);
};

/**
 * The reader's own T1 scan: segmented and meshed in this browser, then opened as an anatomy of this
 * page by `open`. Its files stay in memory; nothing is uploaded, stored or carried in a link.
 */
export function createUserScanStore({
  open,
  build = buildInBrowser,
}: {
  open: () => void;
  build?: BuildScan;
}) {
  let state = $state.raw<UserScanState>({ status: 'idle' });
  let running: AbortController | null = null;
  return {
    get state() {
      return state;
    },
    async read(file: File) {
      if (running) throw new Error('A scan is already being segmented.');
      const { signal } = (running = new AbortController());
      const registers = Boolean(import.meta.env.SCAN_TOOLS);
      const started = performance.now();
      // When the stage began, and when its step now running did.
      let stageStarted = started;
      let since = started;
      const secondsSince = (from: number) => (performance.now() - from) / 1000;
      let work: ScanWork = {
        status: 'working',
        name: file.name,
        progress: { stage: 'reading', fraction: null },
        share: 0,
        // Until the worker has asked for a WebGPU adapter, the page's own answer stands in.
        stages: scanStages('gpu' in navigator, registers),
        took: {},
        stageSeconds: 0,
        elapsed: 0,
        input: null,
        fitFailed: false,
        view: { t1: null, labels: null, surfaces: {} },
      };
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
      // A reload or a closed tab ends the scan, so the browser asks before either while it runs.
      const asks = (event: BeforeUnloadEvent) => event.preventDefault();
      globalThis.addEventListener('beforeunload', asks);
      report();
      try {
        const files = await build(
          file,
          {
            onRead: ({ input, fits }) => report({ input, stages: scanStages(fits, registers) }),
            onProgress: (next) => {
              const { stage, fraction } = work.progress;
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
          },
          signal,
        );
        const { anatomy } = JSON.parse(new TextDecoder().decode(files.get('manifest.json'))) as {
          anatomy: PublishedAnatomy;
        };
        const { id, display_name, label, individual } = anatomy;
        serveLocalAnatomy(
          { id, display_name, label, individual },
          new URL(`${ASSET_BASE}models/${SCAN_ANATOMY}/`, globalThis.location.href),
          files,
        );
        state = { status: 'idle' };
        open();
      } catch (error) {
        if (signal.aborted) {
          state = { status: 'idle' };
          return;
        }
        console.error(error);
        state = { status: 'error', error, name: file.name };
      } finally {
        clearInterval(ticking);
        globalThis.removeEventListener('beforeunload', asks);
        running = null;
      }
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
