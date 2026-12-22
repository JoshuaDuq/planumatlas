import { afterEach, expect, test, vi } from 'vitest';
import {
  SCAN_ANATOMY,
  serveLocalAnatomy,
  stagedFiles,
  stageLocalFiles,
} from '../../assets/local-anatomy.ts';
import { writeGlb } from '../glb.ts';
import type { NextbrainInput } from './build.ts';
import { nextbrainFolder } from './folder.ts';
import type { NextbrainLevel } from './level.ts';
import { placeNextbrain } from './open.ts';
import type { NextbrainReply } from './worker.ts';

const json = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer;
const bytes = (...values: number[]) => Uint8Array.from(values).buffer;
const GRID = [
  [-1, 0, 0, 128],
  [0, 0, 1, -128],
  [0, -1, 0, 128],
  [0, 0, 0, 1],
];
const scan = (t1 = 1): Map<string, ArrayBuffer> =>
  new Map([
    ['manifest.json', json({ detail_levels: [{ id: 'aseg' }], regions: [], cut_atlases: [] })],
    ['tissue-labels.json', json({ atlases: {} })],
    ['structures.glb', writeGlb([])],
    ['volumes.json', json({ grid_to_scanner_ras_mm: GRID })],
    ['aseg.volume', bytes(2)],
    ['mri.volume', bytes(t1)],
  ]);
const open = (files: ReadonlyMap<string, ArrayBuffer>) =>
  serveLocalAnatomy(
    { id: SCAN_ANATOMY, display_name: 'Your scan', label: 'Your scan', individual: true },
    new URL('https://planum.test/models/your-scan/'),
    files,
  );
const level = (value: number): NextbrainLevel => ({
  regions: [],
  glb: writeGlb([]),
  level: { id: 'nextbrain', label: 'NextBrain', display_geometry: {} },
  cutAtlas: { id: 'nextbrain', label: 'NextBrain', citation: 'doi', surface: false },
  tissues: { file: 'tissues-nextbrain.volume', labels: [] },
  volume: bytes(value),
});
const folder = () =>
  nextbrainFolder(
    ['seg.left.nii.gz', 'seg.right.nii.gz', 'lut.txt', 'SuperSynth/segmentation.mgz'].map(
      (path, n) =>
        Object.assign(new File([Uint8Array.of(48 + n)], path.split('/').at(-1)!), {
          _webkitRelativePath: `out/${path}`,
        }),
    ),
  )!;

/** A worker that answers each input with `reply`, and keeps what it was given. */
function worker(reply: () => NextbrainReply[]) {
  const given: NextbrainInput[] = [];
  vi.stubGlobal(
    'Worker',
    class {
      onmessage: ((event: { data: NextbrainReply }) => void) | null = null;
      terminate() {}
      postMessage(input: NextbrainInput) {
        given.push(input);
        queueMicrotask(() => reply().forEach((data) => this.onmessage?.({ data })));
      }
    },
  );
  return given;
}
const place = (signal = new AbortController().signal) => placeNextbrain(folder(), () => {}, signal);
const staged = () => [...new Uint8Array(stagedFiles()!.get('tissues-nextbrain.volume')!)];

afterEach(() => vi.unstubAllGlobals());

test('a folder’s level is staged with the open scan’s files, and one added again replaces it', async () => {
  const files = scan();
  open(files);
  const given = worker(() => [{ kind: 'built', level: level(1) }]);
  expect(await place()).toBe(true);
  expect(staged()).toEqual([1]);
  // Each file goes to the worker as the part it is, the scan's own as copies.
  const [input] = given;
  expect([input!.left, input!.right, input!.outlines].map((b) => [...new Uint8Array(b)])).toEqual([
    [48],
    [49],
    [51],
  ]);
  expect(input!.lut).toBe('2');
  expect(input!.labels).toEqual(files.get('aseg.volume'));
  expect(input!.labels).not.toBe(files.get('aseg.volume'));
  worker(() => [{ kind: 'built', level: level(2) }]);
  expect(await place()).toBe(true);
  expect(staged()).toEqual([2]);
});

test('nothing is staged without an open scan, for a folder refused, or once another scan is open', async () => {
  open(new Map());
  const given = worker(() => []);
  await expect(place()).rejects.toMatchObject({ code: 'nextbrainScan' });
  expect(given).toEqual([]);

  open(scan());
  worker(() => [{ kind: 'error', error: 'no', scan: 'nextbrainFile', file: 'lut.txt' }]);
  await expect(place()).rejects.toMatchObject({ code: 'nextbrainFile', file: 'lut.txt' });
  expect(stagedFiles()).toBeNull();

  worker(() => {
    open(scan(9));
    return [{ kind: 'built', level: level(1) }];
  });
  expect(await place()).toBe(false);
  expect(stagedFiles()).toBeNull();
});

test('a build of the same scan staged while the folder is read takes the level', async () => {
  open(scan());
  worker(() => {
    stageLocalFiles(new Map([...scan(), ['cortex-destrieux.glb', bytes(6)]]));
    return [{ kind: 'built', level: level(1) }];
  });
  expect(await place()).toBe(true);
  expect(stagedFiles()!.has('cortex-destrieux.glb')).toBe(true);
  expect(staged()).toEqual([1]);
});
