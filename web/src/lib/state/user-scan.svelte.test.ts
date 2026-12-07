import { afterEach, expect, test, vi } from 'vitest';
import { localAnatomy } from '../core/assets/local-anatomy.ts';
import type { ScanListener } from '../core/user-scan/open.ts';
import { ScanError } from '../core/user-scan/scan-error.ts';
import type { Planes } from '../core/user-scan/view.ts';
import { createUserScanStore, type ScanWork } from './user-scan.svelte.ts';

const file = (name = 'T1w.nii.gz') => new File([new Uint8Array(4)], name);
const planes = <T>(make: () => T): Planes<T> => ({
  sagittal: make(),
  coronal: make(),
  axial: make(),
});
const MANIFEST = {
  anatomy: { id: 'your-scan', display_name: 'Your scan', label: 'Your scan', individual: true },
};
const built = () =>
  new Map([['manifest.json', new TextEncoder().encode(JSON.stringify(MANIFEST)).buffer]]);

/** A scan whose build waits to be driven: its listener, its abort signal, and how it ends. */
function setup() {
  let listener!: ScanListener;
  let signal!: AbortSignal;
  let settle!: {
    resolve: (files: Map<string, ArrayBuffer>) => void;
    reject: (error: unknown) => void;
  };
  const opened = vi.fn();
  const store = createUserScanStore({
    open: opened,
    build: (_, on, aborts) => {
      listener = on;
      signal = aborts;
      return new Promise((resolve, reject) => {
        settle = { resolve, reject };
        aborts.addEventListener('abort', () => reject(aborts.reason), { once: true });
      });
    },
  });
  const work = () => store.state as ScanWork;
  return { store, opened, work, on: () => listener, signal: () => signal, settle: () => settle };
}

afterEach(() => vi.useRealTimers());

test('a scan runs its stages once, each with its time, and opens when it is built', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
  const { store, opened, work, on, settle } = setup();
  expect(store.state).toEqual({ status: 'idle' });
  const reading = store.read(file('sub-01_T1w.nii.gz'));
  expect(work()).toMatchObject({
    status: 'working',
    name: 'sub-01_T1w.nii.gz',
    progress: { stage: 'reading' },
    share: 0,
    input: null,
    fitFailed: false,
  });
  // A second file waits for the first: the dialog offers no chooser meanwhile.
  await expect(store.read(file())).rejects.toThrow('already being segmented');

  // The worker says what the file is and whether this device fits surfaces.
  on().onRead({
    input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1.2] },
    fits: true,
  });
  expect(work().stages).toEqual(['reading', 'segmenting', 'fitting', 'building']);
  expect(work().input).toEqual({
    file: 'sub-01_T1w.nii.gz',
    shape: [176, 256, 256],
    voxel_mm: [1, 1, 1.2],
  });
  vi.advanceTimersByTime(2000);
  on().onProgress({ stage: 'segmenting', fraction: 0 });
  expect(work().took.reading).toBeCloseTo(2, 3);
  vi.advanceTimersByTime(9000);
  // The clock and the running stage's time tick with the interval, without a report.
  expect(work().elapsed).toBeCloseTo(11, 3);
  expect(work().stageSeconds).toBeCloseTo(9, 3);
  on().onProgress({ stage: 'segmenting', fraction: 1 });
  const segmented = work().share;
  on().onProgress({ stage: 'fitting', fraction: 0, until: 0.1 });
  expect(work().took.segmenting).toBeCloseTo(9, 3);
  // A step that says nothing until it ends counts up with time.
  vi.advanceTimersByTime(3000);
  expect(work().share).toBeGreaterThan(segmented);
  on().onProgress({ stage: 'fitting', fraction: 0.1, until: 0.55, side: 'left' });
  expect(work().progress.side).toBe('left');
  on().onProgress({ stage: 'building', fraction: null });
  expect(Object.keys(work().took)).toEqual(['reading', 'segmenting', 'fitting']);

  settle().resolve(built());
  await reading;
  expect(store.state).toEqual({ status: 'idle' });
  expect(opened).toHaveBeenCalledOnce();
  expect(localAnatomy()).toEqual(MANIFEST.anatomy);
});

test('the figure never falls, even when the worker finds no WebGPU where the page expected it', async () => {
  const { store, work, on, settle } = setup();
  const reading = store.read(file());
  on().onProgress({ stage: 'segmenting', fraction: 0.5 });
  const before = work().share;
  on().onRead({ input: { file: 'scan.nii', shape: [1, 1, 1], voxel_mm: [1, 1, 1] }, fits: false });
  expect(work().stages).toEqual(['reading', 'segmenting', 'building']);
  expect(work().share).toBeGreaterThanOrEqual(before);
  on().onProgress({ stage: 'segmenting', fraction: 0.4 });
  expect(work().share).toBeGreaterThanOrEqual(before);
  settle().resolve(built());
  await reading;
});

test('keeps what the dialog draws: the scan as read, then its labels, then each hemisphere’s surfaces', async () => {
  const { store, work, on, settle } = setup();
  const reading = store.read(file());
  const asRead = planes(() => new Uint8Array(4));
  on().onView({ kind: 'scan', t1: asRead });
  expect(work().view).toEqual({ t1: asRead, labels: null, surfaces: {} });
  const conformed = planes(() => new Uint8Array(4));
  const labels = planes(() => new Uint8ClampedArray(16));
  on().onView({ kind: 'labels', t1: conformed, labels });
  expect(work().view.t1).toBe(conformed);
  expect(work().view.labels).toBe(labels);
  const lines = () => planes(() => new Float32Array(4));
  const left = { kind: 'surfaces' as const, side: 'left' as const, white: lines(), pial: lines() };
  on().onView(left);
  // The parts already drawn are the same objects, so the dialog draws each once.
  expect(work().view.labels).toBe(labels);
  expect(work().view.surfaces).toEqual({ left });
  on().onView({ ...left, side: 'right' });
  expect(Object.keys(work().view.surfaces)).toEqual(['left', 'right']);
  // A fit that fails after a hemisphere is drawn takes its outlines back: the cortex is the labels'.
  on().onFitFailed();
  expect(work().fitFailed).toBe(true);
  expect(work().view.surfaces).toEqual({});
  expect(work().view.labels).toBe(labels);
  settle().resolve(built());
  await reading;
});

test('cancelling stops the build and leaves nothing said; a later report changes nothing', async () => {
  const { store, opened, on, signal } = setup();
  const reading = store.read(file());
  store.cancel();
  await reading;
  expect(signal().aborted).toBe(true);
  expect(store.state).toEqual({ status: 'idle' });
  on().onProgress({ stage: 'segmenting', fraction: 0.5 });
  expect(store.state).toEqual({ status: 'idle' });
  expect(opened).not.toHaveBeenCalled();
});

test('leaving the page asks first while a scan runs, and not once it has ended', async () => {
  const leaves = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return !event.defaultPrevented;
  };
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(leaves()).toBe(true);
  for (const end of ['fails', 'is cancelled'] as const) {
    const { store, settle } = setup();
    const reading = store.read(file());
    expect(leaves(), end).toBe(false);
    if (end === 'fails') settle().reject(new ScanError('input'));
    else store.cancel();
    await reading;
    expect(leaves(), end).toBe(true);
  }
  error.mockRestore();
});

test('a scan that fails names its file and its reason until it is dismissed', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { store, opened, settle } = setup();
  const reading = store.read(file('bold.nii.gz'));
  const reason = new ScanError('series');
  settle().reject(reason);
  await reading;
  expect(store.state).toEqual({ status: 'error', error: reason, name: 'bold.nii.gz' });
  expect(error).toHaveBeenCalledWith(reason);
  expect(opened).not.toHaveBeenCalled();
  store.dismiss();
  expect(store.state).toEqual({ status: 'idle' });
  // Another file can be read once one has failed.
  const again = store.read(file());
  expect(store.state.status).toBe('working');
  store.cancel();
  await again;
  error.mockRestore();
});

test('a stage the scan does not run stops it, rather than leaving it waiting', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { store, on, settle } = setup();
  const reading = store.read(file());
  on().onRead({ input: { file: 'scan.nii', shape: [1, 1, 1], voxel_mm: [1, 1, 1] }, fits: false });
  // open.ts turns a listener that throws into the build's failure.
  let thrown: unknown;
  try {
    on().onProgress({ stage: 'fitting', fraction: 0 });
  } catch (caught) {
    thrown = caught;
  }
  expect(thrown).toEqual(new Error('fitting is not a stage of this scan'));
  settle().reject(thrown);
  await reading;
  expect(store.state.status).toBe('error');
  error.mockRestore();
});
