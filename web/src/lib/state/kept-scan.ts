import { ASSET_BASE } from '../../../build/site.ts';
import {
  localFiles,
  SCAN_ANATOMY,
  serveLocalAnatomy,
  stagedFiles,
} from '../core/assets/local-anatomy.ts';
import type { PublishedAnatomy } from '../core/assets/published-anatomy.ts';
import { ScanError } from '../core/user-scan/scan-error.ts';
import { defaultStorage, PREF_KEYS, readPref, writePref } from './prefs.ts';

const DATABASE = 'planum-kept-scan';
const STORE = 'files';

/**
 * The format of a scan's built files (core/user-scan/files.ts). Raise it with any change to what a
 * scan builds: a scan kept under an earlier format is then refused and removed, not opened.
 */
export const SCAN_FORMAT = 1;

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

const settled = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error!);
  });

/** Runs `work` on the kept files in one transaction, and ends once it is committed. */
async function inStore<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => T,
): Promise<T> {
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
  const database = await settled(opening);
  try {
    const transaction = database.transaction(STORE, mode);
    let result: T;
    try {
      result = work(transaction.objectStore(STORE));
    } catch (error) {
      // Whatever `work` asked before it threw, a clear above all, is not committed.
      transaction.abort();
      throw error;
    }
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error!);
    });
    return result;
  } finally {
    database.close();
  }
}

function describe(files: ReadonlyMap<string, ArrayBuffer>) {
  const { anatomy, scan_statistics } = JSON.parse(
    new TextDecoder().decode(files.get('manifest.json')),
  ) as { anatomy: PublishedAnatomy; scan_statistics?: { input_file: string } };
  const { id, display_name, label, individual } = anatomy;
  return { anatomy: { id, display_name, label, individual }, name: scan_statistics?.input_file };
}

/** Serves a scan's built files as this page's anatomy: one just built, not the kept one. */
export function serveScan(files: ReadonlyMap<string, ArrayBuffer>): void {
  serveLocalAnatomy(
    describe(files).anatomy,
    new URL(`${ASSET_BASE}models/${SCAN_ANATOMY}/`, globalThis.location.href),
    files,
  );
  openKept = null;
}

/** The scan kept in this browser, read from its note alone: the files stay where they are. */
export function keptScan(storage: Storage | null = defaultStorage()): KeptScan | null {
  const note = readPref(PREF_KEYS.keptScan, storage);
  return note === null ? null : (JSON.parse(note) as KeptScan);
}

/** The scan open in this page is the kept one: no other tab has kept another or removed it since. */
export const keepsOpenScan = (storage: Storage | null = defaultStorage()): boolean =>
  openKept !== null && keptScan(storage)?.id === openKept;

/**
 * Keeps the open scan's built files in this browser, in place of any scan kept before: its staged
 * build, with the registered atlases, once there is one. The scan file itself is not kept. A write
 * the browser refuses throws a `keepFull` or `keepFailed` ScanError, and leaves no part of the scan.
 */
export async function keepScan(storage: Storage | null = defaultStorage()): Promise<KeptScan> {
  const files = stagedFiles() ?? localFiles();
  if (!files) throw new Error('No scan is open.');
  const { anatomy, name } = describe(files);
  if (name === undefined) throw new Error('The open anatomy is not a scan.');
  if (!storage) throw new ScanError('keepFailed', { file: name });
  const sizes = Object.fromEntries([...files].map(([file, bytes]) => [file, bytes.byteLength]));
  const kept: KeptScan = {
    anatomy,
    name,
    bytes: Object.values(sizes).reduce((sum, size) => sum + size, 0),
    format: SCAN_FORMAT,
    files: sizes,
    id: crypto.randomUUID(),
  };
  try {
    await inStore('readwrite', (store) => {
      store.clear();
      for (const [file, bytes] of files) store.put(bytes, file);
    });
    try {
      storage.setItem(PREF_KEYS.keptScan, JSON.stringify(kept));
    } catch (error) {
      // The scan kept before is cleared already: without a note, the files written go too.
      storage.removeItem(PREF_KEYS.keptScan);
      await inStore('readwrite', (store) => store.clear());
      throw error;
    }
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    const code = error.name === 'QuotaExceededError' ? 'keepFull' : 'keepFailed';
    throw new ScanError(code, { file: name, cause: error });
  }
  // Another scan may have opened while these files were written.
  if ((stagedFiles() ?? localFiles()) === files) openKept = kept.id;
  return kept;
}

/** Deletes the kept scan from this browser; the scan open in the page stays open. */
export async function forgetScan(storage: Storage | null = defaultStorage()): Promise<void> {
  writePref(PREF_KEYS.keptScan, null, storage);
  openKept = null;
  await inStore('readwrite', (store) => store.clear());
}

/** Forgets the kept scan that cannot be opened, and says why. */
async function refuse(
  code: 'keptOld' | 'keptFiles',
  kept: KeptScan,
  storage: Storage | null,
): Promise<ScanError> {
  await forgetScan(storage);
  return new ScanError(code, { file: kept.name });
}

/**
 * The kept scan's anatomy, listed with the published ones, or why it cannot be opened. One kept
 * under an earlier format, or whose files are not all stored, is removed. `restore` reads it back
 * as this page's anatomy, each file's size checked; a truncated file is only found then. A scan
 * kept by a later Planum is left to it: not listed here, and a page asked to open it is out of date.
 */
export async function openKeptScan(
  restore: boolean,
  storage: Storage | null = defaultStorage(),
): Promise<PublishedAnatomy | ScanError | null> {
  const kept = keptScan(storage);
  if (!kept) return null;
  if ((kept.format ?? 0) > SCAN_FORMAT) {
    if (!restore) return null;
    throw Object.assign(new Error(`The kept scan is of format ${kept.format}`), {
      code: 'asset-updated',
    });
  }
  if (kept.format !== SCAN_FORMAT || !kept.files) return refuse('keptOld', kept, storage);
  let stored: Map<string, ArrayBuffer | null>;
  try {
    const [names, contents] = await inStore(
      'readonly',
      (store) =>
        [
          store.getAllKeys(),
          restore ? (store.getAll() as IDBRequest<ArrayBuffer[]>) : null,
        ] as const,
    );
    stored = new Map(names.result.map((name, at) => [String(name), contents?.result[at] ?? null]));
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    // The browser cannot read its own files back: the note goes, the files are beyond reach.
    writePref(PREF_KEYS.keptScan, null, storage);
    return new ScanError('keptFiles', { file: kept.name, cause: error });
  }
  const sizes = Object.entries(kept.files);
  const whole =
    stored.size === sizes.length &&
    sizes.every(
      ([name, size]) => stored.has(name) && (!restore || stored.get(name)!.byteLength === size),
    );
  if (!whole) return refuse('keptFiles', kept, storage);
  if (restore) {
    serveScan(stored as Map<string, ArrayBuffer>);
    openKept = kept.id;
  }
  return kept.anatomy;
}
