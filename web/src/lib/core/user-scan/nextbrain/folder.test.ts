import { expect, test } from 'vitest';
import { pathOf } from '../path-of.ts';
import { nextbrainFolder } from './folder.ts';

const file = (path: string) =>
  Object.assign(new File([Uint8Array.of(1)], path.split('/').at(-1)!), {
    _webkitRelativePath: path,
  });
const NAMES = ['seg.left.nii.gz', 'seg.right.nii.gz', 'lut.txt', 'SuperSynth/segmentation.mgz'];
const folder = (root: string, names = NAMES) => names.map((name) => file(root + name));

test('a NextBrain folder is read by its paths, wherever it lies in what was given', () => {
  const found = nextbrainFolder([
    file('sub/out/vols.left.csv'),
    // Another tool's table of the same name is not the folder's.
    file('sub/lut.txt'),
    ...folder('sub/out/'),
  ])!;
  expect(
    Object.fromEntries(Object.entries(found).map(([key, given]) => [key, pathOf(given)])),
  ).toEqual({
    left: 'sub/out/seg.left.nii.gz',
    right: 'sub/out/seg.right.nii.gz',
    lut: 'sub/out/lut.txt',
    outlines: 'sub/out/SuperSynth/segmentation.mgz',
  });
  // Files chosen without their folder have names alone.
  expect(nextbrainFolder(folder(''))?.left.name).toBe('seg.left.nii.gz');
});

test('files that hold no hemisphere’s labels are no NextBrain folder', () => {
  expect(nextbrainFolder([])).toBeNull();
  expect(
    nextbrainFolder([
      file('out/lut.txt'),
      file('out/SuperSynth/segmentation.mgz'),
      file('out/myseg.left.nii.gz'),
      file('out/seg.left.mgz'),
    ]),
  ).toBeNull();
});

test.each(NAMES)('a folder without %s is refused by it', (missing) => {
  const names = NAMES.filter((name) => name !== missing);
  expect(() => nextbrainFolder(folder('out/', names))).toThrow(
    expect.objectContaining({ code: 'nextbrainFile', file: missing }),
  );
});

test('two folders, or two copies of a hemisphere, are refused', () => {
  const ambiguous = expect.objectContaining({ code: 'nextbrainAmbiguous' });
  expect(() => nextbrainFolder([...folder('a/'), ...folder('b/')])).toThrow(ambiguous);
  expect(() => nextbrainFolder([...folder('a/'), file('a/seg.left.nii.gz')])).toThrow(ambiguous);
});
