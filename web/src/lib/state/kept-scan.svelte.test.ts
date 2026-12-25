import { afterEach, expect, test, vi } from 'vitest';
import {
  completeLocalFiles,
  failLocalFiles,
  localAnatomy,
  localFile,
  stageLocalFiles,
} from '../core/assets/local-anatomy.ts';
import { ScanError } from '../core/user-scan/scan-error.ts';
import { forgetScan, keepScan, openKeptScan, SCAN_FORMAT } from './kept-files.ts';
import { keepsOpenScan, keptScan, serveScan } from './kept-scan.ts';
import { PREF_KEYS, writePref } from './prefs.ts';
import { fakeStorage } from './test-support.ts';

const ANATOMY = {
  id: 'your-scan',
  display_name: 'Your scan',
  label: 'Your scan',
  individual: true,
};
const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const built = (file: string, more: Record<string, string> = {}) =>
  new Map([
    [
      'manifest.json',
      bytes(JSON.stringify({ anatomy: ANATOMY, scan_statistics: { input_file: file } })),
    ],
    ...Object.entries(more).map(([name, text]): [string, ArrayBuffer] => [name, bytes(text)]),
  ]);
const served = (name: string) => {
  const file = localFile(new URL(`models/your-scan/${name}`, location.href));
  return file && new TextDecoder().decode(file);
};
const storage = () => fakeStorage({}) as unknown as Storage;
const sizes = (files: Map<string, ArrayBuffer>) =>
  Object.fromEntries([...files].map(([name, file]) => [name, file.byteLength]));

/** Runs `work` on the kept files as the browser would on its own: a file lost, or cut short. */
async function storedFiles(work: (store: IDBObjectStore) => void) {
  const opening = indexedDB.open('planum-kept-scan', 1);
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error!);
  });
  const transaction = database.transaction('files', 'readwrite');
  work(transaction.objectStore('files'));
  await new Promise((resolve) => (transaction.oncomplete = resolve));
  database.close();
}

/** The kept scan's refusal: its code and the scan it names. */
const refusal = (opened: unknown) =>
  opened instanceof ScanError ? { code: opened.code, file: opened.file } : opened;

afterEach(() => forgetScan(storage()));

test('keeps the open scan’s files with their format, and reads them back as the anatomy after the page has lost them', async () => {
  const kept = storage();
  const files = built('sub-01_T1w.nii.gz', { 'aseg.volume': 'labels' });
  serveScan(files);
  expect(keepsOpenScan(kept)).toBe(false);
  const size = [...files.values()].reduce((sum, file) => sum + file.byteLength, 0);
  const note = {
    anatomy: ANATOMY,
    name: 'sub-01_T1w.nii.gz',
    bytes: size,
    format: SCAN_FORMAT,
    files: sizes(files),
    id: expect.any(String),
  };
  expect(await keepScan(kept)).toEqual(note);
  expect(keepsOpenScan(kept)).toBe(true);
  expect(keptScan(kept)).toEqual(note);

  // Another scan takes the page's memory, as a reload would empty it.
  serveScan(built('other.mgz'));
  expect(keepsOpenScan(kept)).toBe(false);
  expect(served('aseg.volume')).toBeUndefined();

  // Listed from the names of its files alone; read back when it is the subject asked for.
  expect(await openKeptScan(false, kept)).toEqual(ANATOMY);
  expect(served('aseg.volume')).toBeUndefined();
  expect(await openKeptScan(true, kept)).toEqual(ANATOMY);
  expect(localAnatomy()).toEqual(ANATOMY);
  expect(served('aseg.volume')).toBe('labels');
  expect(keepsOpenScan(kept)).toBe(true);
});

test('keeps the registered build once it is staged, and none of an earlier scan’s files', async () => {
  const kept = storage();
  serveScan(built('first.nii.gz', { 'cortex-julich.glb': 'first' }));
  await keepScan(kept);
  serveScan(built('second.nii.gz', { 'cortex-desikan.glb': 'opened' }));
  stageLocalFiles(built('second.nii.gz', { 'cortex-desikan.glb': 'registered' }));
  expect((await keepScan(kept)).name).toBe('second.nii.gz');
  serveScan(built('third.nii.gz'));
  await openKeptScan(true, kept);
  expect(served('cortex-desikan.glb')).toBe('registered');
  expect(served('cortex-julich.glb')).toBeUndefined();
});

test('keeps a folder once it is measured, with the files its measures give', async () => {
  const kept = storage();
  serveScan(built('bert', { 'cortex-desikan.glb': 'drawn' }), false);
  const keeping = keepScan(kept);
  completeLocalFiles(new Map([['statistics.json', bytes('measured')]]));
  expect(Object.keys((await keeping).files!).sort()).toEqual([
    'cortex-desikan.glb',
    'manifest.json',
    'statistics.json',
  ]);
  serveScan(built('other.nii.gz'));
  await openKeptScan(true, kept);
  expect(served('statistics.json')).toBe('measured');
});

test('a folder whose measures fail as it waits to be kept is not kept, and says why', async () => {
  const kept = storage();
  serveScan(built('bert'), false);
  const keeping = keepScan(kept).catch((error: unknown) => error);
  const reason = new Error('The ribbon labels do not cut the parcels drawn');
  failLocalFiles(reason);
  const error = await keeping;
  expect(refusal(error)).toEqual({ code: 'keepFailed', file: 'bert' });
  expect((error as ScanError).cause).toBe(reason);
  expect(keptScan(kept)).toBeNull();
});

test('a folder whose measures failed before it is kept leaves the scan kept before', async () => {
  const kept = storage();
  serveScan(built('sub-01_T1w.nii.gz'));
  const before = await keepScan(kept);
  serveScan(built('bert'), false);
  const reason = new Error('The ribbon labels do not cut the parcels drawn');
  failLocalFiles(reason);
  const error = await keepScan(kept).catch((error: unknown) => error);
  expect(refusal(error)).toEqual({ code: 'keepFailed', file: 'bert' });
  expect((error as ScanError).cause).toBe(reason);
  expect(keptScan(kept)).toEqual(before);
});

test.each(['{', 'null', '{}', '{"files":[]}'])(
  'a note that names no kept scan reads as none: %s',
  (note) => {
    expect(keptScan({ getItem: () => note } as unknown as Storage)).toBeNull();
  },
);

test('keepings and forgettings are written in the order asked, each of the scan open when asked', async () => {
  const kept = storage();
  serveScan(built('first.nii.gz'));
  const first = keepScan(kept);
  serveScan(built('second.nii.gz'));
  const second = keepScan(kept);
  // Opened while the first is written: not the scan the second keeping was asked for.
  serveScan(built('third.nii.gz'));
  expect([(await first).name, (await second).name]).toEqual(['first.nii.gz', 'second.nii.gz']);
  expect(keptScan(kept)!.name).toBe('second.nii.gz');

  // Forgotten as it is written: nothing stays kept.
  const third = keepScan(kept);
  const forgetting = forgetScan(kept);
  await Promise.all([third, forgetting]);
  expect(keptScan(kept)).toBeNull();
  expect(await openKeptScan(false, kept)).toBeNull();
});

test('a scan kept from another tab takes the place: this page’s scan is no longer the kept one', async () => {
  const kept = storage();
  serveScan(built('mine.nii.gz'));
  const mine = await keepScan(kept);
  expect(keepsOpenScan(kept)).toBe(true);
  // Simulate the other tab publishing its files and matching note.
  await storedFiles((store) => store.put('theirs', 0));
  writePref(
    PREF_KEYS.keptScan,
    JSON.stringify({ ...mine, name: 'theirs.nii.gz', id: 'theirs' }),
    kept,
  );
  expect(keepsOpenScan(kept)).toBe(false);
  // Read back after a reload, the kept scan is the one open again.
  expect(await openKeptScan(true, kept)).toEqual(ANATOMY);
  expect(keepsOpenScan(kept)).toBe(true);
  writePref(PREF_KEYS.keptScan, null, kept);
  expect(keepsOpenScan(kept)).toBe(false);
});

test('a scan opened while the kept one is written is not the kept one', async () => {
  const kept = storage();
  serveScan(built('kept.nii.gz'));
  const keeping = keepScan(kept);
  serveScan(built('opened meanwhile.nii.gz'));
  expect((await keeping).name).toBe('kept.nii.gz');
  expect(keepsOpenScan(kept)).toBe(false);
});

test('leaving the page asks first while the open scan is not kept in this browser', async () => {
  const leaves = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return !event.defaultPrevented;
  };
  // The page reads its own browser's note, so this one keeps in localStorage.
  serveScan(built('sub-01_T1w.nii.gz'));
  expect(leaves()).toBe(false);
  await keepScan(localStorage);
  expect(leaves()).toBe(true);
  serveScan(built('sub-02_T1w.nii.gz'));
  expect(leaves()).toBe(false);
  expect(await openKeptScan(true, localStorage)).toEqual(ANATOMY);
  expect(leaves()).toBe(true);
  await forgetScan(localStorage);
  expect(leaves()).toBe(false);
});

test('forgets the kept scan', async () => {
  const kept = storage();
  serveScan(built('sub-01_T1w.nii.gz'));
  await keepScan(kept);
  await forgetScan(kept);
  expect(keptScan(kept)).toBeNull();
  expect(keepsOpenScan(kept)).toBe(false);
  expect(kept.getItem(PREF_KEYS.keptScan)).toBeNull();
  expect(await openKeptScan(true, kept)).toBeNull();
});

test('a scan whose files could not be deleted stays listed', async () => {
  const kept = storage();
  serveScan(built('sub-01_T1w.nii.gz'));
  await keepScan(kept);
  const clear = vi.spyOn(IDBObjectStore.prototype, 'clear').mockImplementationOnce(() => {
    throw new DOMException('', 'UnknownError');
  });
  await expect(forgetScan(kept)).rejects.toThrow(DOMException);
  clear.mockRestore();
  expect(keptScan(kept)!.name).toBe('sub-01_T1w.nii.gz');
});

test('refuses and removes a scan kept under an earlier format, or before the format was stamped', async () => {
  for (const format of [undefined, 1, 3]) {
    const kept = storage();
    serveScan(built('sub-01_T1w.nii.gz', { 'aseg.volume': 'labels' }));
    const note = await keepScan(kept);
    writePref(PREF_KEYS.keptScan, JSON.stringify({ ...note, format }), kept);
    expect(refusal(await openKeptScan(false, kept)), String(format)).toEqual({
      code: 'keptOld',
      file: 'sub-01_T1w.nii.gz',
    });
    expect(keptScan(kept)).toBeNull();
    // Its files go with it.
    writePref(PREF_KEYS.keptScan, JSON.stringify(note), kept);
    expect(refusal(await openKeptScan(false, kept))).toEqual({
      code: 'keptFiles',
      file: 'sub-01_T1w.nii.gz',
    });
  }
});

test('a version 2 scan, whose files carry no id, is refused and its files go with it', async () => {
  const kept = storage();
  serveScan(built('legacy.nii.gz'));
  const note = await keepScan(kept);
  await storedFiles((store) => store.delete(0));
  writePref(PREF_KEYS.keptScan, JSON.stringify({ ...note, format: 2 }), kept);
  expect(refusal(await openKeptScan(true, kept))).toEqual({
    code: 'keptOld',
    file: 'legacy.nii.gz',
  });
  expect(keptScan(kept)).toBeNull();
  let left: IDBRequest<number>;
  await storedFiles((store) => {
    left = store.count();
  });
  expect(left!.result).toBe(0);
});

test('leaves a scan kept by a later Planum to it, and a page asked to open it says it is out of date', async () => {
  const kept = storage();
  serveScan(built('sub-01_T1w.nii.gz'));
  const note = await keepScan(kept);
  const later = JSON.stringify({ ...note, format: SCAN_FORMAT + 1 });
  writePref(PREF_KEYS.keptScan, later, kept);
  expect(await openKeptScan(false, kept)).toBeNull();
  await expect(openKeptScan(true, kept)).rejects.toMatchObject({ code: 'asset-updated' });
  expect(kept.getItem(PREF_KEYS.keptScan)).toBe(later);
});

test('refuses and removes a scan whose files the browser has cleared, or lost one of', async () => {
  const kept = storage();
  serveScan(built('sub-01_T1w.nii.gz', { 'aseg.volume': 'labels' }));
  await keepScan(kept);
  // The files go, the note of them stays: as when the browser clears a site's database alone.
  await forgetScan(storage());
  expect(keptScan(kept)).not.toBeNull();
  expect(refusal(await openKeptScan(false, kept))).toEqual({
    code: 'keptFiles',
    file: 'sub-01_T1w.nii.gz',
  });
  expect(keptScan(kept)).toBeNull();

  serveScan(built('sub-02_T1w.nii.gz', { 'aseg.volume': 'labels' }));
  await keepScan(kept);
  await storedFiles((store) => store.delete('aseg.volume'));
  expect(refusal(await openKeptScan(false, kept))).toEqual({
    code: 'keptFiles',
    file: 'sub-02_T1w.nii.gz',
  });
});

test('refuses a scan whose stored files are not the ones its note lists', async () => {
  const kept = storage();
  // One more file than listed; then as many, one of them another's.
  for (const change of [
    (store: IDBObjectStore) => store.put(bytes('more'), 'cortex-julich.glb'),
    (store: IDBObjectStore) => {
      store.delete('aseg.volume');
      store.put(bytes('labels'), 'aseg.other');
    },
  ]) {
    serveScan(built('sub-01_T1w.nii.gz', { 'aseg.volume': 'labels' }));
    await keepScan(kept);
    await storedFiles(change);
    expect(refusal(await openKeptScan(false, kept))).toEqual({
      code: 'keptFiles',
      file: 'sub-01_T1w.nii.gz',
    });
  }
});

test('a file cut short is found as the scan is read back, and the scan is refused unserved', async () => {
  const kept = storage();
  serveScan(built('sub-01_T1w.nii.gz', { 'aseg.volume': 'labels' }));
  await keepScan(kept);
  serveScan(built('open.nii.gz'));
  await storedFiles((store) => store.put(bytes('lab'), 'aseg.volume'));
  // Its names are all there: it is listed.
  expect(await openKeptScan(false, kept)).toEqual(ANATOMY);
  expect(refusal(await openKeptScan(true, kept))).toEqual({
    code: 'keptFiles',
    file: 'sub-01_T1w.nii.gz',
  });
  expect(served('manifest.json')).toContain('open.nii.gz');
  expect(keptScan(kept)).toBeNull();
  expect(await openKeptScan(true, kept)).toBeNull();
});

test('a write the browser refuses keeps no part of the scan, and leaves the one kept before', async () => {
  const kept = storage();
  serveScan(built('before.nii.gz', { 'aseg.volume': 'labels' }));
  const before = await keepScan(kept);
  // A file the browser cannot store, after the store was cleared for the scan's files.
  const refused = built('refused.nii.gz', { 'aseg.volume': 'labels' });
  const lost = refused.get('aseg.volume')!;
  structuredClone(lost, { transfer: [lost] });
  serveScan(refused);
  expect(refusal(await keepScan(kept).catch((error: unknown) => error))).toEqual({
    code: 'keepFailed',
    file: 'refused.nii.gz',
  });
  expect(keptScan(kept)).toEqual(before);
  expect(keepsOpenScan(kept)).toBe(false);
  serveScan(built('open.nii.gz'));
  expect(await openKeptScan(true, kept)).toEqual(ANATOMY);
  expect(served('aseg.volume')).toBe('labels');
});

test('a note the browser does not store takes its files with it; with no storage nothing is written', async () => {
  const full = {
    ...fakeStorage({}),
    setItem() {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    },
  } as unknown as Storage;
  serveScan(built('sub-01_T1w.nii.gz', { 'aseg.volume': 'labels' }));
  expect(refusal(await keepScan(full).catch((error: unknown) => error))).toEqual({
    code: 'keepFull',
    file: 'sub-01_T1w.nii.gz',
  });
  let names: IDBValidKey[] = [];
  await storedFiles((store) => {
    const keys = store.getAllKeys();
    keys.onsuccess = () => (names = keys.result);
  });
  expect(names).toEqual([]);
  expect(refusal(await keepScan(null).catch((error: unknown) => error))).toEqual({
    code: 'keepFailed',
    file: 'sub-01_T1w.nii.gz',
  });
});
