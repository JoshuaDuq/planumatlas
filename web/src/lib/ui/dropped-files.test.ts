import { expect, test } from 'vitest';
import { droppedFiles } from './dropped-files.ts';

/** A file entry; one given an error cannot be read, as a broken link cannot. */
const file = (name: string, error?: Error) =>
  ({
    isFile: true,
    isDirectory: false,
    name,
    file: (done: (file: File) => void, failed: (error: Error) => void) =>
      error ? failed(error) : done(new File([name], name)),
  }) as unknown as FileSystemEntry;
/**
 * A folder whose reader gives its entries two at a time, as a browser gives them in batches; one
 * given an error fails at the batch `at`.
 */
const folder = (name: string, children: FileSystemEntry[], fails?: { error: Error; at: number }) =>
  ({
    isFile: false,
    isDirectory: true,
    name,
    createReader() {
      let at = 0;
      return {
        readEntries: (done: (batch: FileSystemEntry[]) => void, failed: (error: Error) => void) =>
          fails && at / 2 === fails.at ? failed(fails.error) : done(children.slice(at, (at += 2))),
      };
    },
  }) as unknown as FileSystemEntry;
const path = (found: File) => (found as File & { _webkitRelativePath: string })._webkitRelativePath;
const missing = () => new DOMException('A requested file could not be found', 'NotFoundError');

test('walks dropped folders to every file, each with its path', async () => {
  const dropped = [
    folder('session', [
      folder('t1', [file('IM1'), file('IM2'), file('IM3')]),
      folder('localizer', [file('IM1')]),
      file('DICOMDIR'),
    ]),
    file('loose.dcm'),
  ];
  const files = await droppedFiles(dropped);
  expect(files.map(path)).toEqual([
    'session/t1/IM1',
    'session/t1/IM2',
    'session/t1/IM3',
    'session/localizer/IM1',
    'session/DICOMDIR',
    'loose.dcm',
  ]);
  expect(await files[3]!.text()).toBe('IM1');
});

test('a folder that cannot be read rejects', async () => {
  const locked = {
    isFile: false,
    isDirectory: true,
    name: 'locked',
    createReader: () => ({
      readEntries: (_: unknown, failed: (error: Error) => void) => failed(new Error('NotReadable')),
    }),
  } as unknown as FileSystemEntry;
  await expect(droppedFiles([locked])).rejects.toThrow('NotReadable');
  // So does one the entry API refuses, and a file dropped that cannot be read.
  const refused = missing();
  await expect(droppedFiles([folder('bert', [], { error: refused, at: 0 })])).rejects.toBe(refused);
  await expect(droppedFiles([file('T1w.nii.gz', refused)])).rejects.toBe(refused);
});

test('leaves out a file or folder within that cannot be read at all, as a broken link', async () => {
  const bert = folder('bert', [
    file('orig.mgz'),
    // A SUBJECTS_DIR's fsaverage, linked where the copy does not reach, and a broken surface link.
    folder('fsaverage', [file('lh.white')], { error: missing(), at: 0 }),
    folder('surf', [file('lh.pial', missing()), file('lh.white')]),
  ]);
  expect((await droppedFiles([bert])).map(path)).toEqual(['bert/orig.mgz', 'bert/surf/lh.white']);
});

test('rejects a folder whose listing fails partway, rather than give some of its files', async () => {
  const refused = missing();
  const series = folder('t1', [file('IM1'), file('IM2'), file('IM3')], { error: refused, at: 1 });
  await expect(droppedFiles([folder('session', [series])])).rejects.toBe(refused);
});

test('fails on an error of its own', async () => {
  const broken = new TypeError('not an entry error');
  await expect(droppedFiles([folder('bert', [file('orig.mgz', broken)])])).rejects.toBe(broken);
});
