import { ASSET_BASE } from '../../../build/site.ts';
import {
  localFiles,
  SCAN_ANATOMY,
  serveLocalAnatomy,
  stagedFiles,
} from '../core/assets/local-anatomy.ts';
import type { PublishedAnatomy } from '../core/assets/published-anatomy.ts';
import { defaultStorage, PREF_KEYS, readPref, writePref } from './prefs.ts';

const DATABASE = 'planum-kept-scan';
const STORE = 'files';

/** The scan kept in this browser: how it is listed, the file it was built from, and its size. */
export interface KeptScan {
  anatomy: PublishedAnatomy;
  name: string;
  bytes: number;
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
    const result = work(transaction.objectStore(STORE));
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
 * build, with the registered atlases, once there is one. The scan file itself is not kept.
 */
export async function keepScan(storage: Storage | null = defaultStorage()): Promise<KeptScan> {
  const files = stagedFiles() ?? localFiles();
  if (!files) throw new Error('No scan is open.');
  const { anatomy, name } = describe(files);
  if (name === undefined) throw new Error('The open anatomy is not a scan.');
  await inStore('readwrite', (store) => {
    store.clear();
    for (const [file, bytes] of files) store.put(bytes, file);
  });
  const bytes = [...files.values()].reduce((sum, file) => sum + file.byteLength, 0);
  const kept = { anatomy, name, bytes, id: crypto.randomUUID() };
  writePref(PREF_KEYS.keptScan, JSON.stringify(kept), storage);
  openKept = kept.id;
  return kept;
}

/** Deletes the kept scan from this browser; the scan open in the page stays open. */
export async function forgetScan(storage: Storage | null = defaultStorage()): Promise<void> {
  writePref(PREF_KEYS.keptScan, null, storage);
  openKept = null;
  await inStore('readwrite', (store) => store.clear());
}

/**
 * Reads the kept scan back as this page's anatomy. A browser may clear a site's files on its own:
 * a scan whose files are gone is forgotten, and null is returned as when none was kept.
 */
export async function restoreKeptScan(
  storage: Storage | null = defaultStorage(),
): Promise<PublishedAnatomy | null> {
  const kept = keptScan(storage);
  if (!kept) return null;
  const [names, contents] = await inStore('readonly', (store) => [
    store.getAllKeys(),
    store.getAll() as IDBRequest<ArrayBuffer[]>,
  ]);
  const files = new Map(names.result.map((name, at) => [String(name), contents.result[at]!]));
  if (!files.has('manifest.json')) {
    writePref(PREF_KEYS.keptScan, null, storage);
    return null;
  }
  serveScan(files);
  openKept = kept.id;
  return describe(files).anatomy;
}
