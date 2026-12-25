import { ASSET_BASE } from '../../../build/site.ts';
import { SCAN_ANATOMY, serveLocalAnatomy } from '../core/assets/local-anatomy.ts';
import type { PublishedAnatomy } from '../core/assets/published-anatomy.ts';
import { scanChunk } from '../core/user-scan/scan-failure.ts';
import { defaultStorage, PREF_KEYS, readPref } from './prefs.ts';

/** The scan kept in this browser: how it is listed, the file it was built from, and its size. */
export interface KeptScan {
  anatomy: PublishedAnatomy;
  name: string;
  bytes: number;
  /** The `SCAN_FORMAT` of the build that kept it; none before the format was stamped. */
  format?: number;
  /** Each kept file's size in bytes, by name. */
  files?: Record<string, number>;
  /** Names this keeping: another tab that keeps a scan writes its own. */
  id: string;
}

/** The keeping the scan open in this page is, while the browser's note still names it. */
let openKept: string | null = null;

/** Marks the scan open in this page as the keeping `id`, or as none. */
export const setOpenKept = (id: string | null): void => {
  openKept = id;
};

/** The kept scan's files and their checks (kept-files.ts), loaded once a scan is kept or found kept. */
export const keptFiles = () => scanChunk(import('./kept-files.ts'));

/** The anatomy a scan's built files open as, and the name of the file it was built from. */
export function describe(files: ReadonlyMap<string, ArrayBuffer>) {
  const { anatomy, scan_statistics } = JSON.parse(
    new TextDecoder().decode(files.get('manifest.json')),
  ) as { anatomy: PublishedAnatomy; scan_statistics?: { input_file: string } };
  const { id, display_name, label, individual } = anatomy;
  return { anatomy: { id, display_name, label, individual }, name: scan_statistics?.input_file };
}

// Leaving the page loses an open scan that is not the kept one, so the browser asks first.
const asks = (event: BeforeUnloadEvent) => {
  if (!keepsOpenScan()) event.preventDefault();
};

/**
 * Serves a scan's built files as this page's anatomy: one just built, not the kept one; files still
 * to be `measured` follow (local-anatomy.ts `completeLocalFiles`).
 */
export function serveScan(files: ReadonlyMap<string, ArrayBuffer>, measured = true): void {
  serveLocalAnatomy(
    describe(files).anatomy,
    new URL(`${ASSET_BASE}models/${SCAN_ANATOMY}/`, globalThis.location.href),
    files,
    measured,
  );
  openKept = null;
  globalThis.addEventListener('beforeunload', asks);
}

/** The scan kept in this browser, read from its note alone: the files stay where they are. */
export function keptScan(storage: Storage | null = defaultStorage()): KeptScan | null {
  const note = readPref(PREF_KEYS.keptScan, storage);
  if (!note) return null;
  let kept: Partial<KeptScan> | null;
  try {
    kept = JSON.parse(note) as Partial<KeptScan> | null;
  } catch {
    // An unreadable note must not stop a published anatomy opening.
    return null;
  }
  // What the Subject list reads; kept-files.ts checks the format and files before any are served.
  return typeof kept?.id === 'string' &&
    typeof kept.name === 'string' &&
    Number.isSafeInteger(kept.bytes) &&
    kept.anatomy?.id === SCAN_ANATOMY
    ? (kept as KeptScan)
    : null;
}

/** The scan open in this page is the kept one: no other tab has kept another or removed it since. */
export const keepsOpenScan = (storage: Storage | null = defaultStorage()): boolean =>
  openKept !== null && keptScan(storage)?.id === openKept;
