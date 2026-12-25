import { afterEach, expect, test, vi } from 'vitest';
import { scanExport } from './export.ts';
import { ScanError } from './scan-error.ts';
import { writeArchive } from './write-archive.ts';

const BrowserWorker = Worker;
const AT = new Date(2026, 11, 8, 9, 30, 12);

/** The workers made from here on, each started from `url` where one is given. */
function workers(url?: string) {
  const made: Worker[] = [];
  vi.stubGlobal(
    'Worker',
    class extends BrowserWorker {
      constructor(script: URL, options: WorkerOptions) {
        super(url ?? script, options);
        made.push(this);
        vi.spyOn(this as Worker, 'terminate');
      }
    },
  );
  return made;
}

/** A worker that holds the lock it is given and says so, then ends as `end` does. */
const workerThat = (end: string) =>
  workers(
    URL.createObjectURL(
      new Blob(
        [
          `onmessage = ({ data }) => navigator.locks.request(data.lock, () => {
            postMessage({ kind: 'held' });
            setTimeout(() => { ${end} });
            return new Promise(() => {});
          });`,
        ],
        { type: 'text/javascript' },
      ),
    ),
  );

/** A scan meshed from its labels: one voxel of the left hippocampus on a 2-voxel grid. */
async function scan(): Promise<Map<string, ArrayBuffer>> {
  const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).buffer;
  const gzipped = (bytes: BlobPart) =>
    new Response(
      new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')),
    ).arrayBuffer();
  return new Map([
    [
      'statistics.json',
      json({
        input: { file: 'sub-01_T1w.nii.gz', shape: [2, 2, 2], voxel_mm: [1, 1, 1] },
        cortex: 'no-webgpu',
        seconds: {},
        registration: null,
      }),
    ],
    [
      'manifest.json',
      json({ anatomy: { reconstruction: 'Test labels' }, atlases: [], regions: [] }),
    ],
    ['provenance.json', json({ schema_version: 1, made_by: 'Test labels' })],
    ['tissue-labels.json', json({ atlases: {} })],
    ['aseg.volume', await gzipped(Uint16Array.of(17))],
    ['mri.volume', await gzipped(new Uint8Array(8).fill(144))],
    [
      'volumes.json',
      json({
        grid_to_scanner_ras_mm: [
          [-1, 0, 0, 1],
          [0, 0, 1, -1],
          [0, -1, 0, 1],
          [0, 0, 0, 1],
        ],
        segmentation: { shape: [1, 1, 1], crop_corner_voxel: [1, 0, 1], source_shape: [2, 2, 2] },
      }),
    ],
  ]);
}

/** What the archive's writing ends with, or a hang said as one. */
const ended = (files: ReadonlyMap<string, ArrayBuffer>) =>
  Promise.race([
    writeArchive(files, AT).catch((error: unknown) => error),
    new Promise((resolve) => setTimeout(() => resolve('still waiting'), 5000)),
  ]);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('the worker writes the archive the page would, byte for byte, and ends', async () => {
  const files = await scan();
  const sizes = [...files.values()].map(({ byteLength }) => byteLength);
  const made = workers();
  const written = await writeArchive(files, AT);
  expect(written).toEqual(await scanExport(files, AT));
  expect(written.name).toBe('sub-01_T1w-planum.zip');
  expect(made).toHaveLength(1);
  expect(made[0]!.terminate).toHaveBeenCalled();
  // The scan stays open on its files.
  expect([...files.values()].map(({ byteLength }) => byteLength)).toEqual(sizes);
});

test('a scan that cannot be written fails with the error the page would meet', async () => {
  const files = await scan();
  files.delete('mri.volume');
  const made = workers();
  expect(await ended(files)).toEqual(new Error('The scan has no file mri.volume'));
  expect(made[0]!.terminate).toHaveBeenCalled();
});

test('files the browser cannot copy fail the archive', async () => {
  const files = await scan();
  // Detached, as a copy it has no memory for fails: the job is never sent.
  structuredClone(files.get('mri.volume'), { transfer: [files.get('mri.volume')!] });
  const made = workers();
  expect(await ended(files)).toMatchObject({ name: 'DataCloneError' });
  expect(made[0]!.terminate).toHaveBeenCalled();
});

test('a worker the browser ends, as one out of memory, fails the archive', async () => {
  const made = workerThat('close();');
  expect(await ended(new Map())).toEqual(new ScanError('worker'));
  expect(made[0]!.terminate).toHaveBeenCalled();
});

test('an error the worker does not catch, or a script that was not fetched, fails the archive', async () => {
  workerThat("throw new Error('a bug');");
  expect(await ended(new Map())).toMatchObject({ code: 'worker' });
  // As a deploy that replaced the script, or a connection lost: its URL no longer answers.
  workers('/assets/gone-worker-0000.js');
  expect(await ended(new Map())).toMatchObject({ code: 'chunk' });
});
