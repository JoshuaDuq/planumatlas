import { expect, test } from 'vitest';
import { droppedFiles } from './dropped-files.ts';

const file = (name: string) =>
  ({
    isFile: true,
    isDirectory: false,
    name,
    file: (done: (file: File) => void) => done(new File([name], name)),
  }) as unknown as FileSystemEntry;
/** A folder whose reader gives its entries two at a time, as a browser gives them in batches. */
const folder = (name: string, children: FileSystemEntry[]) =>
  ({
    isFile: false,
    isDirectory: true,
    name,
    createReader() {
      let at = 0;
      return {
        readEntries: (done: (batch: FileSystemEntry[]) => void) =>
          done(children.slice(at, (at += 2))),
      };
    },
  }) as unknown as FileSystemEntry;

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
  const path = (found: File) =>
    (found as File & { _webkitRelativePath: string })._webkitRelativePath;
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
});
