import { afterEach, expect, test } from 'vitest';
import { localAnatomy, localFile, stageLocalFiles } from '../core/assets/local-anatomy.ts';
import {
  forgetScan,
  keepScan,
  keepsOpenScan,
  keptScan,
  restoreKeptScan,
  serveScan,
} from './kept-scan.ts';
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

afterEach(() => forgetScan(storage()));

test('keeps the open scan’s files, and reads them back as the anatomy after the page has lost them', async () => {
  const kept = storage();
  const files = built('sub-01_T1w.nii.gz', { 'aseg.volume': 'labels' });
  serveScan(files);
  expect(keepsOpenScan(kept)).toBe(false);
  const size = [...files.values()].reduce((sum, file) => sum + file.byteLength, 0);
  const note = { anatomy: ANATOMY, name: 'sub-01_T1w.nii.gz', bytes: size, id: expect.any(String) };
  expect(await keepScan(kept)).toEqual(note);
  expect(keepsOpenScan(kept)).toBe(true);
  expect(keptScan(kept)).toEqual(note);

  // Another scan takes the page's memory, as a reload would empty it.
  serveScan(built('other.mgz'));
  expect(keepsOpenScan(kept)).toBe(false);
  expect(served('aseg.volume')).toBeUndefined();

  expect(await restoreKeptScan(kept)).toEqual(ANATOMY);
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
  await restoreKeptScan(kept);
  expect(served('cortex-desikan.glb')).toBe('registered');
  expect(served('cortex-julich.glb')).toBeUndefined();
});

test('a scan kept from another tab takes the place: this page’s scan is no longer the kept one', async () => {
  const kept = storage();
  serveScan(built('mine.nii.gz'));
  const mine = await keepScan(kept);
  expect(keepsOpenScan(kept)).toBe(true);
  // The other tab's files replace this one's, and the note is the other tab's.
  writePref(
    PREF_KEYS.keptScan,
    JSON.stringify({ ...mine, name: 'theirs.nii.gz', id: 'theirs' }),
    kept,
  );
  expect(keepsOpenScan(kept)).toBe(false);
  // Read back after a reload, the kept scan is the one open again.
  expect(await restoreKeptScan(kept)).toEqual(ANATOMY);
  expect(keepsOpenScan(kept)).toBe(true);
  writePref(PREF_KEYS.keptScan, null, kept);
  expect(keepsOpenScan(kept)).toBe(false);
});

test('forgets the kept scan', async () => {
  const kept = storage();
  serveScan(built('sub-01_T1w.nii.gz'));
  await keepScan(kept);
  await forgetScan(kept);
  expect(keptScan(kept)).toBeNull();
  expect(keepsOpenScan(kept)).toBe(false);
  expect(kept.getItem(PREF_KEYS.keptScan)).toBeNull();
  expect(await restoreKeptScan(kept)).toBeNull();
});

test('forgets a scan whose files the browser has cleared', async () => {
  const kept = storage();
  serveScan(built('sub-01_T1w.nii.gz'));
  await keepScan(kept);
  // The files go, the note of them stays: as when the browser clears a site's database alone.
  await forgetScan(storage());
  expect(keptScan(kept)).not.toBeNull();
  expect(await restoreKeptScan(kept)).toBeNull();
  expect(keptScan(kept)).toBeNull();
});
