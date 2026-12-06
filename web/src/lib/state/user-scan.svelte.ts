import { ASSET_BASE } from '../../../build/site.ts';
import { SCAN_ANATOMY, serveLocalAnatomy } from '../core/assets/local-anatomy.ts';
import type { PublishedAnatomy } from '../core/assets/published-anatomy.ts';
import { scanShare, scanStages } from '../core/user-scan/progress.ts';
import type { ScanProgress } from '../core/user-scan/scan.ts';

export type UserScanState =
  | { status: 'idle' }
  /** `share`: how far the whole scan has run, 0 to 1. */
  | { status: 'working'; progress: ScanProgress; share: number }
  | { status: 'error'; error: unknown };

/**
 * The reader's own T1 scan: segmented and meshed in this browser, then opened as an anatomy of this
 * page by `open`. Its files stay in memory; nothing is uploaded, stored or carried in a link.
 */
export function createUserScanStore({ open }: { open: () => void }) {
  let state = $state.raw<UserScanState>({ status: 'idle' });
  let running: AbortController | null = null;
  return {
    get state() {
      return state;
    },
    async read(file: File) {
      if (running) throw new Error('A scan is already being segmented.');
      const { signal } = (running = new AbortController());
      const stages = scanStages('gpu' in navigator, Boolean(import.meta.env.SCAN_TOOLS));
      let progress: ScanProgress = { stage: 'reading', fraction: null };
      let since = performance.now();
      const report = () => {
        const seconds = (performance.now() - since) / 1000;
        state = { status: 'working', progress, share: scanShare(stages, progress, seconds) };
      };
      // A stage without a fraction of its own counts up with time.
      const ticking = setInterval(report, 1000);
      report();
      try {
        const { buildScan, scanCompanions } = await import('../core/user-scan/open.ts');
        const onProgress = (next: ScanProgress) => {
          if (signal.aborted) return;
          if (next.stage !== progress.stage) since = performance.now();
          progress = next;
          report();
        };
        const files = await buildScan(file, await scanCompanions(), onProgress, signal);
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
        state = { status: 'error', error };
      } finally {
        clearInterval(ticking);
        running = null;
      }
    },
    /** Stops the scan being segmented, with every worker it runs. */
    cancel() {
      running?.abort();
    },
  };
}

export type UserScanStore = ReturnType<typeof createUserScanStore>;
