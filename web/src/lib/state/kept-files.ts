import { localFiles, measuredLocalFiles, stagedFiles } from '../core/assets/local-anatomy.ts';
import type { PublishedAnatomy } from '../core/assets/published-anatomy.ts';
import { ScanError } from '../core/user-scan/scan-error.ts';
import { describe, keptScan, serveScan, setOpenKept, type KeptScan } from './kept-scan.ts';
import { defaultStorage, PREF_KEYS, writePref } from './prefs.ts';

const DATABASE = 'planum-kept-scan';
const STORE = 'files';

/**
 * The format of a scan's built files (core/user-scan/files.ts). Raise it with any change to what a
 * scan builds: a scan kept under an earlier format is then refused and removed, not opened.
 */
export const SCAN_FORMAT = 3;
/** Format 2 has the same files without the keeping's id, and is read until the next keeping. */
const LEGACY_FORMAT = 2;
/** The key of the keeping's id beside its files, which are keyed by name. */
const SAVE_ID = 0;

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

// Keepings and forgettings are written one at a time, in the order asked: each changes the
// browser's note and its files together.
let writing: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const done = writing.then(work);
  writing = done.catch(() => {});
  return done;
}

// Serialize the two storage APIs across tabs when Web Locks are available.
// The ID stored with the files also protects against older tabs and interrupted writes.
function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request(DATABASE, work) : work();
}

/**
 * Keeps the open scan's built files in this browser, in place of any scan kept before: its staged
 * build, with the registered atlases, once there is one; a folder's once it is measured. The scan
 * file itself is not kept. A write the browser refuses throws a `keepFull` or `keepFailed`
 * ScanError, and leaves no part of the scan.
 */
export async function keepScan(storage: Storage | null = defaultStorage()): Promise<KeptScan> {
  const open = localFiles();
  if (!open) throw new Error('No scan is open.');
  // Read now unless measures are due: a scan opened meanwhile, or while an earlier keeping is
  // written, is not the one kept.
  const staged = stagedFiles();
  const measures = measuredLocalFiles();
  // Observe a failure immediately, and report it once this save reaches the front of the queue.
  measures.catch(() => {});
  return inTurn(async () => {
    const files = await measures.catch((cause: unknown) => {
      throw new ScanError('keepFailed', { file: describe(open).name, cause });
    });
    return exclusive(() => written(staged ?? files, storage));
  });
}

/** Writes `files` as the kept scan, in place of the one kept before. */
async function written(
  files: ReadonlyMap<string, ArrayBuffer>,
  storage: Storage | null,
): Promise<KeptScan> {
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
      store.put(kept.id, SAVE_ID);
      for (const [file, bytes] of files) store.put(bytes, file);
    });
    try {
      storage.setItem(PREF_KEYS.keptScan, JSON.stringify(kept));
    } catch (error) {
      // The scan kept before is cleared already: without a note, the files written go too.
      await removeVersion(kept, storage, true);
      throw error;
    }
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    const code = error.name === 'QuotaExceededError' ? 'keepFull' : 'keepFailed';
    throw new ScanError(code, { file: name, cause: error });
  }
  // Another scan may have opened while these files were written.
  if ((stagedFiles() ?? localFiles()) === files) setOpenKept(kept.id);
  return kept;
}

/** Deletes the kept scan from this browser; the scan open in the page stays open. */
export function forgetScan(storage: Storage | null = defaultStorage()): Promise<void> {
  return inTurn(() =>
    exclusive(async () => {
      writePref(PREF_KEYS.keptScan, null, storage);
      setOpenKept(null);
      await inStore('readwrite', (store) => store.clear());
    }),
  );
}

/** A failed restore may only discard the version it checked. A failed save still owns its files. */
async function removeVersion(kept: KeptScan, storage: Storage | null, failedSave = false) {
  await inStore('readwrite', (store) => {
    const owner = store.get(SAVE_ID);
    owner.onsuccess = () => {
      if (owner.result !== undefined && owner.result !== kept.id) return;
      if (!failedSave && keptScan(storage)?.id !== kept.id) return;
      store.clear();
      writePref(PREF_KEYS.keptScan, null, storage);
      setOpenKept(null);
    };
  });
}

/** Forgets the kept scan that cannot be opened, and says why. */
async function refuse(
  code: 'keptOld' | 'keptFiles',
  kept: KeptScan,
  storage: Storage | null,
): Promise<ScanError> {
  await removeVersion(kept, storage);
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
  return inTurn(() => exclusive(() => readKeptScan(restore, storage)));
}

async function readKeptScan(restore: boolean, storage: Storage | null) {
  const kept = keptScan(storage);
  if (!kept) return null;
  if ((kept.format ?? 0) > SCAN_FORMAT) {
    if (!restore) return null;
    throw Object.assign(new Error(`The kept scan is of format ${kept.format}`), {
      code: 'asset-updated',
    });
  }
  if ((kept.format !== SCAN_FORMAT && kept.format !== LEGACY_FORMAT) || !kept.files)
    return refuse('keptOld', kept, storage);
  let stored: Map<string, ArrayBuffer | null>;
  try {
    const [names, owner, contents] = await inStore(
      'readonly',
      (store) =>
        [
          store.getAllKeys(),
          store.get(SAVE_ID) as IDBRequest<string | undefined>,
          restore ? (store.getAll() as IDBRequest<ArrayBuffer[]>) : null,
        ] as const,
    );
    if (keptScan(storage)?.id !== kept.id) return null;
    if (owner.result !== undefined && owner.result !== kept.id) {
      // The note and the files belong to different saves. Leave both untouched.
      return new ScanError('keptFiles', { file: kept.name });
    }
    if (kept.format === SCAN_FORMAT && owner.result === undefined)
      return refuse('keptFiles', kept, storage);
    stored = new Map();
    names.result.forEach((name, at) => {
      if (name !== SAVE_ID) stored.set(String(name), contents?.result[at] ?? null);
    });
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    // A transient read failure is not evidence that the stored scan has gone.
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
    setOpenKept(kept.id);
  }
  return kept.anatomy;
}
