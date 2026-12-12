import { afterEach, expect, test, vi } from 'vitest';
import {
  SCAN_ANATOMY,
  localFiles,
  serveLocalAnatomy,
  stagedFiles,
  stageLocalFiles,
} from '../../assets/local-anatomy.ts';
import type { TractInput } from './build.ts';
import { tractFolder } from './folder.ts';
import { placeTracts } from './open.ts';
import type { TractReply } from './worker.ts';

const ANATOMY = {
  id: SCAN_ANATOMY,
  display_name: 'Your scan',
  label: 'Your scan',
  individual: true,
};
const BASE = new URL('https://planum.test/models/your-scan/');
const bytes = (...values: number[]) => Uint8Array.from(values).buffer;
const open = (files: [string, ArrayBuffer][]) => serveLocalAnatomy(ANATOMY, BASE, new Map(files));
const SCAN: [string, ArrayBuffer][] = [
  ['volumes.json', bytes(1)],
  ['aseg.volume', bytes(2)],
];
const file = (path: string) =>
  Object.assign(new File([Uint8Array.of(7)], path.split('/').at(-1)!), {
    _webkitRelativePath: path,
  });
const folder = () =>
  tractFolder([
    file('out/TOM_trackings/AF_left.tck'),
    file('out/TOM_trackings/FX_left.tck'),
    file('out/bundle_segmentations/AF_left.nii.gz'),
  ])!;

/** A worker that answers each input with `reply`, and keeps what it was given. */
function worker(reply: (input: TractInput) => TractReply[]) {
  const given: TractInput[] = [];
  const ended = vi.fn();
  vi.stubGlobal(
    'Worker',
    class {
      onmessage: ((event: { data: TractReply }) => void) | null = null;
      terminate = ended;
      postMessage(input: TractInput) {
        given.push(input);
        queueMicrotask(() => reply(input).forEach((data) => this.onmessage?.({ data })));
      }
    },
  );
  return { given, ended };
}

afterEach(() => vi.unstubAllGlobals());

test('the tracts built join the scan’s files for its next opening, in place of earlier ones', async () => {
  open([...SCAN, ['tracts/cst.left.trk', bytes(3)], ['tracts/catalog.json', bytes(4)]]);
  const { given, ended } = worker(() => [
    { kind: 'progress', share: 0.5 },
    { kind: 'built', files: [['tracts/af.left.trk', bytes(5)]] },
  ]);
  const shares: number[] = [];
  const placed = await placeTracts(
    folder(),
    'out',
    (share) => shares.push(share),
    new AbortController().signal,
  );
  expect(placed).toBe(true);
  expect(shares).toEqual([0.5]);
  expect([...stagedFiles()!.keys()]).toEqual(['volumes.json', 'aseg.volume', 'tracts/af.left.trk']);
  // The open scan's own files stay as they were until the app opens again.
  expect([...localFiles()!.keys()]).toContain('tracts/cst.left.trk');
  expect(localFiles()!.get('volumes.json')!.byteLength).toBe(1);
  // The worker gets the bundles the catalog names by their paths, and the names of the others.
  expect(given).toHaveLength(1);
  expect(given[0]).toMatchObject({
    folder: 'out',
    tracks: [{ bundle: 'AF_left', name: 'out/TOM_trackings/AF_left.tck' }],
    masks: [{ name: 'out/bundle_segmentations/AF_left.nii.gz' }],
    others: ['FX_left'],
  });
  expect(ended).toHaveBeenCalledOnce();
});

test('a folder is refused without an open scan, and without a bundle the catalog names or a mask', async () => {
  const { given } = worker(() => []);
  const signal = new AbortController().signal;
  open([['manifest.json', bytes(1)]]);
  await expect(placeTracts(folder(), 'out', () => {}, signal)).rejects.toMatchObject({
    code: 'tractScan',
  });
  open(SCAN);
  const unnamed = tractFolder([
    file('out/TOM_trackings/FX_left.tck'),
    file('out/bundle_segmentations/FX_left.nii.gz'),
  ])!;
  await expect(placeTracts(unnamed, 'out', () => {}, signal)).rejects.toMatchObject({
    code: 'tractFolder',
  });
  const maskless = tractFolder([file('out/TOM_trackings/AF_left.tck')])!;
  await expect(placeTracts(maskless, 'out', () => {}, signal)).rejects.toMatchObject({
    code: 'tractFolder',
  });
  expect(given).toEqual([]);
});

test('the worker’s refusal is the reader’s, with the file it names', async () => {
  open(SCAN);
  const { ended } = worker(() => [
    { kind: 'error', error: 'bad', scan: 'tractFile', file: 'out/TOM_trackings/AF_left.tck' },
  ]);
  await expect(
    placeTracts(folder(), 'out', () => {}, new AbortController().signal),
  ).rejects.toMatchObject({ code: 'tractFile', file: 'out/TOM_trackings/AF_left.tck' });
  expect(stagedFiles()).toBeNull();
  expect(ended).toHaveBeenCalledOnce();
});

test('nothing is staged once the reader cancels, or another scan has taken the open one’s place', async () => {
  open(SCAN);
  const controller = new AbortController();
  worker(() => {
    controller.abort();
    return [{ kind: 'built', files: [['tracts/af.left.trk', bytes(5)]] }];
  });
  expect(await placeTracts(folder(), 'out', () => {}, controller.signal)).toBe(false);
  expect(stagedFiles()).toBeNull();

  worker(() => {
    // Another scan: other labels.
    open([SCAN[0]!, ['aseg.volume', bytes(9)]]);
    return [{ kind: 'built', files: [['tracts/af.left.trk', bytes(5)]] }];
  });
  expect(await placeTracts(folder(), 'out', () => {}, new AbortController().signal)).toBe(false);
  expect(stagedFiles()).toBeNull();
});

test('a build of the same scan staged while the tracts are placed takes them too', async () => {
  open(SCAN);
  worker(() => {
    // The scan's lobules arrive meanwhile: its files again, as other buffers, with one more.
    stageLocalFiles(
      new Map([
        ['volumes.json', bytes(1)],
        ['aseg.volume', bytes(2)],
        ['lobules.glb', bytes(6)],
      ]),
    );
    return [{ kind: 'built', files: [['tracts/af.left.trk', bytes(5)]] }];
  });
  expect(await placeTracts(folder(), 'out', () => {}, new AbortController().signal)).toBe(true);
  expect([...stagedFiles()!.keys()]).toEqual([
    'volumes.json',
    'aseg.volume',
    'lobules.glb',
    'tracts/af.left.trk',
  ]);
});
