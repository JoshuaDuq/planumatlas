import { afterEach, expect, onTestFinished, test, vi } from 'vitest';
import {
  adoptStagedFiles,
  localAnatomy,
  stageLocalFiles,
  localFile,
  measuredLocalFile,
} from '../core/assets/local-anatomy.ts';
import type { NextbrainFolder } from '../core/user-scan/nextbrain/folder.ts';
import type { LesionAnswer, LesionRequest, LesionReview } from '../core/user-scan/lesion/review.ts';
import type { ScanListener } from '../core/user-scan/open.ts';
import { ScanError, type RegistrationFailure } from '../core/user-scan/scan-error.ts';
import { STATISTICS_FILE } from '../core/user-scan/statistics.ts';
import type { Subject } from '../core/user-scan/subject.ts';
import type { Planes } from '../core/user-scan/view.ts';
import { setOpenKept } from './kept-scan.ts';
import { PREF_KEYS } from './prefs.ts';
import { fakeStorage } from './test-support.ts';
import {
  createUserScanStore,
  type CheckLicence,
  type RunScan,
  type ScanKeeper,
  type ScanWork,
} from './user-scan.svelte.ts';

// The TractSeg folder's placing (core/user-scan/tracts/open.ts) is driven here: it needs a worker.
const placeTracts = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock('../core/user-scan/tracts/open.ts', () => ({ placeTracts }));
const placeNextbrain = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock('../core/user-scan/nextbrain/open.ts', () => ({ placeNextbrain }));

const file = (name = 'T1w.nii.gz') => new File([new Uint8Array(4)], name);
const planes = <T>(make: () => T): Planes<T> => ({
  sagittal: make(),
  coronal: make(),
  axial: make(),
});
const MANIFEST = {
  anatomy: { id: 'your-scan', display_name: 'Your scan', label: 'Your scan', individual: true },
};
const built = (atlases: string[] = []) =>
  new Map([
    ['manifest.json', new TextEncoder().encode(JSON.stringify({ ...MANIFEST, atlases })).buffer],
  ]);
const servedAtlases = () =>
  (
    JSON.parse(
      new TextDecoder().decode(localFile(new URL('models/your-scan/manifest.json', location.href))),
    ) as { atlases: string[] }
  ).atlases;

/** Whether the page is left unasked. A scan an earlier test left open counts as kept, so only a run asks. */
function leavesWithKeptScan() {
  const note = { id: 'kept', name: 'T1w.nii.gz', bytes: 1, anatomy: MANIFEST.anatomy };
  localStorage.setItem(PREF_KEYS.keptScan, JSON.stringify(note));
  onTestFinished(() => localStorage.removeItem(PREF_KEYS.keptScan));
  setOpenKept(note.id);
  return () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return !event.defaultPrevented;
  };
}

const LICENCE = 'reader@example.org\n12345\n *Cabcdefghijk\n FSabcdefghijk\n abcdefgh\n';
const licenceFile = (text = LICENCE) => new File([text], 'license.txt');

/**
 * A scan whose build waits to be driven: its listener, its abort signal, and how it ends. The
 * reader holds a FreeSurfer licence from an earlier visit unless `licence` is null.
 */
async function setup({
  licence = LICENCE,
  check = async () => true,
  keeper,
  runScan,
}: {
  licence?: string | null;
  check?: CheckLicence;
  keeper?: ScanKeeper;
  runScan?: () => Promise<RunScan>;
} = {}) {
  let listener!: ScanListener;
  let signal!: AbortSignal;
  let ranUnder: string | null | undefined;
  const ranOn: string[] = [];
  const askedFor: LesionRequest[] = [];
  const storage = fakeStorage(licence === null ? {} : { [PREF_KEYS.freesurferLicence]: licence });
  let settle!: {
    resolve: (files: Map<string, ArrayBuffer> | null) => void;
    reject: (error: unknown) => void;
  };
  const builtSubjects: Subject[] = [];
  const waits = (on: ScanListener, aborts: AbortSignal) => {
    listener = on;
    signal = aborts;
    return new Promise<Map<string, ArrayBuffer> | null>((resolve, reject) => {
      settle = { resolve, reject };
      aborts.addEventListener('abort', () => reject(aborts.reason), { once: true });
    });
  };
  const opened = vi.fn();
  const shown = vi.fn();
  const registered = vi.fn();
  // The app open shows the scan, so it says a failed registration itself.
  const registrationFailed = vi.fn(() => true);
  const measured = vi.fn();
  const subjectOpens: boolean[] = [];
  const store = createUserScanStore({
    follower: {
      open: opened,
      showPlaced: shown,
      registered,
      registrationFailed,
      measured,
    },
    check,
    storage: storage as unknown as Storage,
    ...(keeper && { keeper }),
    ...(runScan && { runScan }),
    build: (given, under, lesion, on, aborts) => {
      askedFor.push(lesion);
      ranOn.push(given.name);
      ranUnder = under;
      return waits(on, aborts);
    },
    buildSubject: (subject, on, aborts, opening) => {
      builtSubjects.push(subject);
      subjectOpens.push(opening);
      return waits(on, aborts) as Promise<Map<string, ArrayBuffer>>;
    },
  });
  // As the dialog opens: a scan then starts at once.
  await store.prepare();
  const work = () => store.state as ScanWork;
  return {
    store,
    opened,
    shown,
    registered,
    registrationFailed,
    measured,
    subjectOpens,
    work,
    kept: storage.store,
    ranUnder: () => ranUnder,
    ranOn,
    askedFor,
    builtSubjects,
    on: () => listener,
    signal: () => signal,
    settle: () => settle,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

test('a scan runs its stages once, each with its time, and opens when it is built', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
  const { store, opened, work, on, settle } = await setup();
  expect(store.state).toEqual({ status: 'idle' });
  const reading = store.read(file('sub-01_T1w.nii.gz'));
  expect(work()).toMatchObject({
    status: 'working',
    name: 'sub-01_T1w.nii.gz',
    progress: { stage: 'reading' },
    share: 0,
    input: null,
    fitFailed: false,
    licensed: true,
  });
  // A second file waits for the first: the dialog offers no chooser meanwhile.
  await expect(store.read(file())).rejects.toThrow('already being segmented');

  // The worker says what the file is and whether this device fits surfaces.
  on().onRead({
    input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1.2] },
    fits: true,
  });
  expect(work().stages).toEqual(['reading', 'segmenting', 'fitting', 'building', 'lobules']);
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
  const { store, work, on, settle } = await setup();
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
  const { store, work, on, settle } = await setup();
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

test('a registered scan opens as its registration begins; its atlases wait for the app’s next opening', async () => {
  const { store, opened, registered, work, on, settle } = await setup();
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  expect(opened).toHaveBeenCalledOnce();
  expect(work()).toMatchObject({ status: 'working', opened: true });
  expect(servedAtlases()).toEqual(['desikan']);

  settle().resolve(built(['desikan', 'destrieux']));
  await reading;
  expect(store.state).toEqual({ status: 'idle' });
  expect(registered).toHaveBeenCalledExactlyOnceWith('atlases');
  expect(opened).toHaveBeenCalledOnce();
  // The scene open on the first build never reads the second.
  expect(servedAtlases()).toEqual(['desikan']);
  // The app adopts the staged build as it opens, follows the scan again, and says what it added once.
  adoptStagedFiles();
  store.follow({
    open: opened,
    showPlaced: vi.fn(),
    registered,
    registrationFailed: vi.fn(() => true),
    measured: vi.fn(),
  });
  expect(servedAtlases()).toEqual(['desikan', 'destrieux']);
  expect(store.takeAdopted()).toBe('atlases');
  expect(store.takeAdopted()).toBeNull();
});

test('the app that follows is told of a build staged as it opened, which only the opening that adopts it says', async () => {
  const { store, on, settle } = await setup();
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  settle().resolve(built(['desikan', 'destrieux']));
  await reading;
  const next = {
    open: vi.fn(),
    showPlaced: vi.fn(),
    registered: vi.fn(),
    registrationFailed: vi.fn(() => true),
    measured: vi.fn(),
  };
  // Staged after the app opening now adopted its build: it is told, and says nothing yet.
  store.follow(next);
  expect(next.registered).toHaveBeenCalledExactlyOnceWith('atlases');
  expect(next.measured).toHaveBeenCalledOnce();
  expect(store.takeAdopted()).toBeNull();
  adoptStagedFiles();
  store.follow(next);
  expect(next.registered).toHaveBeenCalledOnce();
  expect(store.takeAdopted()).toBe('atlases');

  // Tracts placed as the app opened, likewise.
  placeTracts.mockImplementationOnce(async () => {
    stageLocalFiles(built(['desikan', 'destrieux']));
    return true;
  });
  await store.readTracts(
    { masks: [], tracks: new Map() },
    'out',
    () => {},
    new AbortController().signal,
  );
  next.showPlaced.mockClear();
  store.follow(next);
  expect(next.showPlaced).toHaveBeenCalledOnce();
  expect(store.takePlaced()).toBeNull();
  adoptStagedFiles();
  expect(store.takePlaced()).toBe('tracts');
});

test('the lobules follow the open scan: staged for the app’s next opening, and kept with it', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
  const { keeper, calls } = fakeKeeper();
  const { store, opened, registered, registrationFailed, measured, work, on, settle } = await setup(
    { licence: null, keeper },
  );
  const reading = store.read(file());
  // Without the registration's tools the scan still opens, so its lobules are labelled.
  on().onRead({ input: { file: 'T1w.nii.gz', shape: [1, 1, 1], voxel_mm: [1, 1, 1] }, fits: true });
  expect(work().stages).toEqual(['reading', 'segmenting', 'building', 'lobules']);
  on().onProgress({ stage: 'building', fraction: null });
  on().onOpen(built(['desikan']));
  expect(opened).toHaveBeenCalledOnce();
  await store.keep();
  on().onProgress({ stage: 'lobules', fraction: null });
  expect(work().progress.stage).toBe('lobules');
  expect(work().lobules).toEqual({ started: expect.any(Number) });
  vi.advanceTimersByTime(6000);
  on().onLobules(built(['desikan', 'lobules']));
  expect(work().lobules?.seconds).toBeCloseTo(6, 3);
  expect(registered).toHaveBeenCalledExactlyOnceWith('lobules');
  expect(servedAtlases()).toEqual(['desikan']);

  // Nothing follows the lobules: the scan ends built, its registration not failed.
  settle().resolve(null);
  await reading;
  expect(store.state).toEqual({ status: 'idle' });
  expect(registrationFailed).not.toHaveBeenCalled();
  expect(store.registrationFailed).toBe(false);
  // A scan kept as it opens is kept again with its lobules.
  expect(calls).toEqual(['keep', 'keep']);
  adoptStagedFiles();
  store.follow({ open: opened, showPlaced: vi.fn(), registered, registrationFailed, measured });
  expect(servedAtlases()).toEqual(['desikan', 'lobules']);
  expect(store.takeAdopted()).toBe('lobules');
});

test('a first scan whose fit fails where the registration would run ends built, with its lobules', async () => {
  vi.stubEnv('SCAN_TOOLS', '/scan-tools/');
  const { store, opened, registered, registrationFailed, work, on, settle } = await setup();
  const reading = store.read(file());
  on().onRead({ input: { file: 'T1w.nii.gz', shape: [1, 1, 1], voxel_mm: [1, 1, 1] }, fits: true });
  on().onProgress({ stage: 'fitting', fraction: 0 });
  expect(work().stages).toContain('registering');
  on().onFitFailed();
  // The labels' meshed cortex opens, then its lobules; nothing is registered, so no step says so.
  expect(work().stages).toEqual(['reading', 'segmenting', 'fitting', 'building', 'lobules']);
  on().onProgress({ stage: 'building', fraction: null });
  on().onOpen(built(['desikan']));
  on().onProgress({ stage: 'lobules', fraction: null });
  on().onLobules(built(['desikan', 'lobules']));
  settle().resolve(null);
  await reading;
  expect(opened).toHaveBeenCalledOnce();
  expect(registered).toHaveBeenCalledExactlyOnceWith('lobules');
  expect(registrationFailed).not.toHaveBeenCalled();
  expect(store.registrationFailed).toBe(false);
  adoptStagedFiles();
  expect(store.takeAdopted()).toBe('lobules');
});

test('beside the registration the lobules keep a row of their own, and the registration its stage', async () => {
  vi.stubEnv('SCAN_TOOLS', '/scan-tools/');
  const { store, registered, work, on, settle } = await setup();
  const reading = store.read(file());
  on().onRead({ input: { file: 'T1w.nii.gz', shape: [1, 1, 1], voxel_mm: [1, 1, 1] }, fits: true });
  expect(work().stages).toEqual([
    'reading',
    'segmenting',
    'fitting',
    'registering',
    'lobules',
    'building',
  ]);
  on().onOpen(built(['desikan']));
  on().onProgress({ stage: 'registering', fraction: 0 });
  on().onProgress({ stage: 'lobules', fraction: null });
  expect(work().progress.stage).toBe('registering');
  expect(work().lobules).toEqual({ started: expect.any(Number) });
  on().onLobules(built(['desikan', 'lobules']));
  expect(registered).toHaveBeenCalledExactlyOnceWith('lobules');
  // The registration that then fails leaves the scan open with its lobules staged.
  settle().resolve(null);
  await reading;
  expect(store.registrationFailed).toBe(true);
  adoptStagedFiles();
  expect(store.takeAdopted()).toBe('lobules');
});

test('a scan whose lobules are refused stays open as it is and says why, until the next scan', async () => {
  const { store, opened, registered, registrationFailed, work, on, settle } = await setup({
    licence: null,
  });
  const reading = store.read(file());
  on().onRead({ input: { file: 'T1w.nii.gz', shape: [1, 1, 1], voxel_mm: [1, 1, 1] }, fits: true });
  on().onOpen(built(['desikan']));
  on().onProgress({ stage: 'lobules', fraction: null });
  on().onLobules('field-of-view');
  expect(work().lobules?.refused).toBe('field-of-view');
  expect(store.lobulesRefused).toBe('field-of-view');
  expect(store.takeAdopted()).toBeNull();
  expect(registered).not.toHaveBeenCalled();
  settle().resolve(null);
  await reading;
  expect(store.state).toEqual({ status: 'idle' });
  expect(registrationFailed).not.toHaveBeenCalled();
  expect(opened).toHaveBeenCalledOnce();
  expect(servedAtlases()).toEqual(['desikan']);

  // Without WebGPU no lobules run: the next scan says so as soon as it is read.
  const next = store.read(file());
  expect(store.lobulesRefused).toBeNull();
  on().onRead({
    input: { file: 'T1w.nii.gz', shape: [1, 1, 1], voxel_mm: [1, 1, 1] },
    fits: false,
  });
  expect(store.lobulesRefused).toBe('no-webgpu');
  expect(work().stages).toEqual(['reading', 'segmenting', 'building']);
  settle().resolve(built(['desikan']));
  await next;
});

const EXITED: RegistrationFailure = { cause: 'exit', tool: 'mris_sphere', status: 1, side: 'left' };

test('a registration that fails leaves the scan open on the files it has, and says why', async () => {
  const { store, opened, registered, registrationFailed, on, settle } = await setup();
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  on().onRegistrationFailed(EXITED);
  settle().resolve(null);
  await reading;
  expect(store.state).toEqual({ status: 'idle' });
  expect(registrationFailed).toHaveBeenCalledExactlyOnceWith(EXITED);
  expect(store.registrationFailure).toEqual(EXITED);
  expect(registered).not.toHaveBeenCalled();
  expect(opened).toHaveBeenCalledOnce();
  expect(store.takeAdopted()).toBeNull();
  expect(servedAtlases()).toEqual(['desikan']);
});

test('a registration that fails before the app shows the scan is said once, by the app that then follows', async () => {
  const { store, opened, shown, registered, registrationFailed, on, settle } = await setup();
  // The app open as the scan opens still shows the subject before it, and has no word for a scan.
  registrationFailed.mockReturnValue(false);
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  settle().resolve(null);
  await reading;
  expect(store.state).toEqual({ status: 'idle' });
  expect(registrationFailed).toHaveBeenCalledOnce();

  const says = vi.fn(() => true);
  const next = {
    open: opened,
    showPlaced: shown,
    registered,
    registrationFailed: says,
    measured: vi.fn(),
  };
  store.follow(next);
  expect(says).toHaveBeenCalledExactlyOnceWith({ cause: 'unexpected' });
  store.follow(next);
  expect(says).toHaveBeenCalledOnce();
});

test('a failed registration runs again from the scan’s file, on the scan as it is open', async () => {
  const { store, opened, registered, ranOn, work, on, settle } = await setup();
  expect(store.registrationFailed).toBe(false);
  expect(() => store.registerAgain()).toThrow('No registration failed');
  const reading = store.read(file('sub-01_T1w.nii.gz'));
  on().onOpen(built(['desikan']));
  settle().resolve(null);
  await reading;
  expect(store.registrationFailed).toBe(true);

  const again = store.registerAgain();
  expect(store.registrationFailed).toBe(false);
  expect(ranOn).toEqual(['sub-01_T1w.nii.gz', 'sub-01_T1w.nii.gz']);
  expect(work()).toMatchObject({ status: 'working', name: 'sub-01_T1w.nii.gz', opened: true });
  // The files the scan opened on stand: the app does not open again on the same build.
  on().onOpen(built(['desikan', 'built-again']));
  expect(opened).toHaveBeenCalledOnce();
  expect(servedAtlases()).toEqual(['desikan']);

  settle().resolve(built(['desikan', 'destrieux']));
  await again;
  expect(store.state).toEqual({ status: 'idle' });
  expect(registered).toHaveBeenCalledExactlyOnceWith('atlases');
  adoptStagedFiles();
  expect(store.takeAdopted()).toBe('atlases');
  expect(store.registrationFailed).toBe(false);
});

test('a second run that is cancelled or fails leaves the registration failed', async () => {
  const { store, on, settle } = await setup();
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  settle().resolve(null);
  await reading;

  const cancelled = store.registerAgain();
  store.cancel();
  await cancelled;
  expect(store.state).toEqual({ status: 'idle' });
  expect(store.registrationFailed).toBe(true);

  const failing = store.registerAgain();
  settle().resolve(null);
  await failing;
  expect(store.registrationFailed).toBe(true);
});

test('another scan puts a failed registration away', async () => {
  const { store, on, settle } = await setup();
  const reading = store.read(file('first.nii.gz'));
  on().onOpen(built(['desikan']));
  settle().resolve(null);
  await reading;
  expect(store.registrationFailed).toBe(true);
  void store.read(file('second.nii.gz'));
  expect(store.registrationFailed).toBe(false);
  store.cancel();
});

test('cancelling the registration of an open scan keeps the scan, and it can run again', async () => {
  const { store, registered, registrationFailed, on } = await setup();
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  store.cancel();
  await reading;
  expect(store.state).toEqual({ status: 'idle' });
  expect(registered).not.toHaveBeenCalled();
  expect(servedAtlases()).toEqual(['desikan']);
  // The reader's own cancel is said under Atlas, not again as an error.
  expect(store.registrationFailure).toEqual({ cause: 'cancelled' });
  expect(registrationFailed).not.toHaveBeenCalled();
});

test('a licence FreeSurfer refused as the cortex is registered is no longer kept, nor run under again', async () => {
  const { store, kept, on, settle } = await setup();
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  on().onRegistrationFailed({ cause: 'licence' });
  settle().resolve(null);
  await reading;
  expect(store.registrationFailure).toEqual({ cause: 'licence' });
  expect(store.licence).toBe('refused');
  expect(kept[PREF_KEYS.freesurferLicence]).toBeUndefined();
  expect(() => store.registerAgain()).toThrow('No FreeSurfer licence is loaded');
  await store.useLicence(licenceFile());
  expect(store.licence).toBe('loaded');
  void store.registerAgain();
  expect(store.registrationFailed).toBe(false);
  store.cancel();
});

test('a registration run again whose fit does not run this time gives no atlases', async () => {
  const { store, registered, on, settle } = await setup();
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  settle().resolve(null);
  await reading;
  const again = store.registerAgain();
  // No files are offered to open on: the build is the labels' meshed cortex, without atlases.
  on().onFitFailed();
  settle().resolve(built(['desikan']));
  await again;
  expect(store.registrationFailure).toEqual({ cause: 'fit' });
  expect(store.takeAdopted()).toBeNull();
  expect(registered).not.toHaveBeenCalled();
});

test('a registration run again whose fit fails this time stages no lobules over the open scan', async () => {
  const { store, registered, on, settle } = await setup();
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  settle().resolve(null);
  await reading;
  const again = store.registerAgain();
  // The labels' meshed cortex opens nothing over the fitted one, with or without lobules.
  on().onFitFailed();
  on().onOpen(built(['meshed']));
  on().onProgress({ stage: 'lobules', fraction: null });
  on().onLobules(built(['meshed', 'lobules']));
  settle().resolve(null);
  await again;
  expect(store.registrationFailure).toEqual({ cause: 'fit' });
  expect(store.takeAdopted()).toBeNull();
  expect(registered).not.toHaveBeenCalled();
  expect(servedAtlases()).toEqual(['desikan']);
});

test('an open scan whose worker stops during its registration stays open, the reason named', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { store, on, settle } = await setup();
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  settle().reject(new ScanError('worker'));
  await reading;
  expect(store.state).toEqual({ status: 'idle' });
  expect(store.registrationFailure).toEqual({ cause: 'worker' });
  expect(error).not.toHaveBeenCalled();

  const again = store.registerAgain();
  const unexpected = new Error('a bug');
  settle().reject(unexpected);
  await again;
  expect(store.state).toEqual({ status: 'idle' });
  expect(store.registrationFailure).toEqual({ cause: 'unexpected' });
  expect(error).toHaveBeenCalledWith(unexpected);

  // Code it fetches once the scan is open, as the shading's workers, names the code.
  const third = store.registerAgain();
  settle().reject(new ScanError('chunk'));
  await third;
  expect(store.state).toEqual({ status: 'idle' });
  expect(store.registrationFailure).toEqual({ cause: 'chunk' });
  error.mockRestore();
});

test('cancelling stops the build and leaves nothing said; a later report changes nothing', async () => {
  const { store, opened, on, signal } = await setup();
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
  const leaves = leavesWithKeptScan();
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(leaves()).toBe(true);
  for (const end of ['fails', 'is cancelled'] as const) {
    const { store, settle } = await setup();
    const reading = store.read(file());
    expect(leaves(), end).toBe(false);
    if (end === 'fails') settle().reject(new ScanError('input'));
    else store.cancel();
    await reading;
    expect(leaves(), end).toBe(true);
  }
  error.mockRestore();
});

test('a scan whose running code cannot be fetched ends with that reason, and the next scan fetches it again', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const unfetched = new TypeError('Failed to fetch dynamically imported module');
  const runScan = vi.fn<() => Promise<RunScan>>().mockRejectedValue(unfetched);
  const { store, ranOn, work, on, settle } = await setup({ runScan });
  const chunk = () => {
    const ended = store.state as { status: 'error'; error: ScanError; name: string };
    expect(ended.error).toBeInstanceOf(ScanError);
    expect(ended.error).toMatchObject({ code: 'chunk', cause: unfetched });
    return ended.name;
  };
  await store.read(file('sub-01_T1w.nii.gz'));
  expect(chunk()).toBe('sub-01_T1w.nii.gz');
  await store.readSubject({ name: 'bert', files: new Map() });
  expect(chunk()).toBe('bert');
  // A batch is named as the reader chose it.
  await store.readBatch([{ name: 'bert', subject: { name: 'bert', files: new Map() } }], 'scans');
  expect(chunk()).toBe('scans');
  expect(ranOn).toEqual([]);
  runScan.mockImplementation(() => import('./scan-run.ts'));
  const reading = store.read(file());
  await vi.waitFor(() => expect(ranOn).toEqual(['T1w.nii.gz']));
  expect(work()).toMatchObject({ status: 'working', name: 'T1w.nii.gz' });
  on().onOpen(built());
  settle().resolve(built());
  await reading;
  expect(store.state).toEqual({ status: 'idle' });
  expect(runScan).toHaveBeenCalledTimes(5);
  error.mockRestore();
});

test('a second file taken while the running code comes down is let go, the first one runs', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  // The dialog opened before the code could be fetched.
  const runScan = vi
    .fn<() => Promise<RunScan>>()
    .mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
    .mockImplementation(async () => {
      await gate;
      return import('./scan-run.ts');
    });
  const { store, ranOn, on, settle } = await setup({ runScan });
  const first = store.read(file('first.nii.gz'));
  const second = store.read(file('second.nii.gz'));
  const batch = store.readBatch(
    [{ name: 'bert', subject: { name: 'bert', files: new Map() } }],
    'scans',
  );
  release();
  await expect(second).resolves.toBeUndefined();
  await expect(batch).resolves.toBeUndefined();
  expect(ranOn).toEqual(['first.nii.gz']);
  on().onOpen(built());
  settle().resolve(built());
  await first;
  expect(store.state).toEqual({ status: 'idle' });
});

test('a batch measures each subject folder, one at a time, opens none, and keeps its measurements', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { store, opened, settle, ranOn, builtSubjects, subjectOpens, signal } = await setup();
  const [bert, ernie, fred] = ['bert', 'ernie', 'fred'].map((name): Subject => ({
    name,
    files: new Map(),
  }));
  const bytes = (value: object) => new TextEncoder().encode(JSON.stringify(value)).buffer;
  const sheet = (name: string) =>
    new Map([
      ['manifest.json', bytes({ ...MANIFEST, regions: [] })],
      [
        STATISTICS_FILE,
        bytes({
          input: { file: name },
          white_to_cortex: 1,
          surfaces: null,
          cortex: 'subject',
          volumes: {},
          surface_measures: null,
          quality: {
            contrast: { absent: 'meshed' },
            cnr: { absent: 'scan' },
            wm_snr: { absent: 'scan' },
            euler: { absent: 'meshed' },
            defects: { absent: 'meshed' },
          },
        }),
      ],
    ]);
  const measuring = store.readBatch(
    [
      { name: 'bert', subject: bert! },
      { name: 'ernie', subject: ernie! },
      { name: 'fred', subject: fred! },
    ],
    'subjects',
  );
  await vi.waitFor(() => expect(builtSubjects).toEqual([bert]));
  // The masthead follows the queue as it follows a scan: its name, its figure, nothing opened.
  expect(store.state).toMatchObject({
    status: 'working',
    name: 'bert',
    subject: true,
    opened: false,
  });
  expect(store.batch).toMatchObject({ running: true });
  await expect(store.read(file())).rejects.toThrow('already being segmented');
  const leaves = leavesWithKeptScan();
  expect(leaves()).toBe(false);
  settle().resolve(sheet('bert'));
  await vi.waitFor(() => expect(builtSubjects).toEqual([bert, ernie]));
  expect(store.state).toMatchObject({ name: 'ernie', subject: true });
  store.cancel();
  await measuring;
  expect(signal().aborted).toBe(true);
  expect(subjectOpens).toEqual([false, false]);
  expect(store.state).toEqual({ status: 'idle' });
  expect(store.batch!.running).toBe(false);
  expect(store.batch!.scans.map(({ status }) => status)).toEqual([
    'measured',
    'cancelled',
    'cancelled',
  ]);
  expect(opened).not.toHaveBeenCalled();
  expect(leaves()).toBe(true);
  expect(error).not.toHaveBeenCalled();
  // A scan is read alone afterwards.
  const reading = store.read(file('d.nii'));
  await vi.waitFor(() => expect(ranOn).toEqual(['d.nii']));
  store.cancel();
  await reading;
  // The table stays until it is put away.
  expect(store.batch!.scans).toHaveLength(3);
  store.dismissBatch();
  expect(store.batch).toBeNull();
  error.mockRestore();
});

test('a scan that fails names its file and its reason until it is dismissed', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { store, opened, settle } = await setup();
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
  const { store, on, settle } = await setup();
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

test('without a FreeSurfer licence, the scan is built without one and runs no FreeSurfer stage', async () => {
  const { store, work, on, settle, ranUnder } = await setup({ licence: null });
  expect(store.licence).toBe('none');
  const reading = store.read(file());
  expect(ranUnder()).toBeNull();
  expect(work().licensed).toBe(false);
  on().onRead({ input: { file: 'scan.nii', shape: [1, 1, 1], voxel_mm: [1, 1, 1] }, fits: true });
  expect(work().stages).toEqual(['reading', 'segmenting', 'building', 'lobules']);
  settle().resolve(built());
  await reading;
});

test('a FreeSurfer subject’s folder opens once built, its measures completing its files in place', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { store, opened, measured, work, on, settle, ranUnder, builtSubjects, subjectOpens } =
    await setup({ licence: null });
  const subject: Subject = { name: 'bert', files: new Map([['surf/lh.white', file('lh.white')]]) };
  const reading = store.readSubject(subject);
  expect(builtSubjects).toEqual([subject]);
  expect(subjectOpens).toEqual([true]);
  // The scan's own build is not started.
  expect(ranUnder()).toBeUndefined();
  expect(work()).toMatchObject({
    status: 'working',
    name: 'bert',
    subject: true,
    stages: ['reading', 'building', 'measuring'],
    progress: { stage: 'reading' },
  });
  // A second one waits, as a second file does.
  await expect(store.readSubject(subject)).rejects.toThrow('already being segmented');
  on().onProgress({ stage: 'building', fraction: null });
  expect(Object.keys(work().took)).toEqual(['reading']);
  on().onOpen(built(['desikan', 'destrieux']));
  expect(opened).toHaveBeenCalledOnce();
  expect(servedAtlases()).toEqual(['desikan', 'destrieux']);
  expect(store.measuring).toBe(true);
  on().onProgress({ stage: 'measuring', fraction: null });
  // What the measures give is waited for, and nothing else of the scan is.
  const url = new URL(`models/your-scan/${STATISTICS_FILE}`, location.href);
  const statistics = measuredLocalFile(url)!;
  expect(
    measuredLocalFile(new URL('models/your-scan/manifest.json', location.href)),
  ).toBeUndefined();
  const sheet = new TextEncoder().encode('{}').buffer;
  settle().resolve(new Map([[STATISTICS_FILE, sheet]]));
  await reading;
  expect(await statistics).toBe(sheet);
  expect(localFile(url)).toBe(sheet);
  expect(measured).toHaveBeenCalledOnce();
  expect(store.measuring).toBe(false);
  expect(store.state).toEqual({ status: 'idle' });
  expect(opened).toHaveBeenCalledOnce();

  // A folder whose measures fail stays open without them; what waits on them is told.
  const failing = store.readSubject(subject);
  on().onOpen(built(['desikan']));
  const waiting = measuredLocalFile(url)!;
  const reason = new Error('The ribbon labels do not cut the parcels drawn');
  settle().reject(reason);
  await failing;
  await expect(waiting).rejects.toBe(reason);
  expect(error).toHaveBeenCalledWith(reason);
  expect(store.measuring).toBe(false);
  expect(store.state).toEqual({ status: 'idle' });
  expect(measured).toHaveBeenCalledOnce();
  expect(servedAtlases()).toEqual(['desikan']);

  // A measure the reader cancelled is told to what waits on it, and is no error.
  error.mockClear();
  const cancelled = store.readSubject(subject);
  on().onOpen(built(['desikan']));
  const dropped = measuredLocalFile(url)!;
  store.cancel();
  await cancelled;
  await expect(dropped).rejects.toBeDefined();
  expect(error).not.toHaveBeenCalled();
  expect(store.state).toEqual({ status: 'idle' });

  // A folder that lacks a file fails as a scan does, with the file named.
  const again = store.readSubject(subject);
  const missing = new ScanError('subjectFile', { file: 'surf/rh.sphere.reg' });
  settle().reject(missing);
  await again;
  expect(store.state).toEqual({ status: 'error', error: missing, name: 'bert' });
  expect(opened).toHaveBeenCalledTimes(3);
  error.mockRestore();
});

test('a licence FreeSurfer accepts is kept in this browser and the next scan runs under it', async () => {
  let accept!: (accepted: boolean) => void;
  const check = vi.fn<CheckLicence>(() => new Promise((resolve) => (accept = resolve)));
  const { store, kept, settle, ranUnder } = await setup({ licence: null, check });
  const using = store.useLicence(licenceFile());
  expect(store.licence).toBe('checking');
  await expect(store.useLicence(licenceFile())).rejects.toThrow('already being checked');
  await vi.waitFor(() => expect(check).toHaveBeenCalledExactlyOnceWith(LICENCE));
  expect(kept).toEqual({});
  accept(true);
  await using;
  expect(store.licence).toBe('loaded');
  expect(kept).toEqual({ 'planum.freesurfer-licence': LICENCE });
  const reading = store.read(file());
  expect(ranUnder()).toBe(LICENCE);
  // Removed while a scan runs, the licence is gone for the next one.
  store.forgetLicence();
  expect(store.licence).toBe('none');
  expect(kept).toEqual({});
  settle().resolve(built());
  await reading;
});

test('a licence removed or loaded in another tab is read again for the next scan', async () => {
  const { store, kept, settle, ranUnder } = await setup();
  // Another tab removes it, then loads it again: the browser tells this page.
  const elsewhere = (licence: string | null) => {
    if (licence === null) delete kept[PREF_KEYS.freesurferLicence];
    else kept[PREF_KEYS.freesurferLicence] = licence;
    globalThis.dispatchEvent(new StorageEvent('storage', { key: PREF_KEYS.freesurferLicence }));
  };
  elsewhere(null);
  expect(store.licence).toBe('none');
  const reading = store.read(file());
  expect(ranUnder()).toBeNull();
  settle().resolve(built());
  await reading;
  elsewhere(LICENCE);
  expect(store.licence).toBe('loaded');
});

test('a licence loaded in another tab replaces this tab’s refusal, not its check under way', async () => {
  let accept!: (accepted: boolean) => void;
  const check = vi.fn<CheckLicence>(() => new Promise((resolve) => (accept = resolve)));
  const { store, kept } = await setup({ licence: null, check });
  const elsewhere = () => {
    kept[PREF_KEYS.freesurferLicence] = LICENCE;
    globalThis.dispatchEvent(new StorageEvent('storage', { key: PREF_KEYS.freesurferLicence }));
  };
  let using = store.useLicence(licenceFile());
  await vi.waitFor(() => expect(check).toHaveBeenCalledOnce());
  accept(false);
  await using;
  expect(store.licence).toBe('refused');
  elsewhere();
  expect(store.licence).toBe('loaded');
  using = store.useLicence(licenceFile());
  await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(2));
  elsewhere();
  expect(store.licence).toBe('checking');
  accept(true);
  await using;
  expect(store.licence).toBe('loaded');
});

test('a licence FreeSurfer refuses, or a file too large to be one, is not kept', async () => {
  const check = vi.fn<CheckLicence>(async () => false);
  const { store, kept, settle, ranUnder } = await setup({ licence: null, check });
  await store.useLicence(licenceFile());
  expect(store.licence).toBe('refused');
  expect(check).toHaveBeenCalledOnce();
  await store.useLicence(licenceFile('x'.repeat(4097)));
  expect(store.licence).toBe('refused');
  expect(check).toHaveBeenCalledOnce();
  expect(kept).toEqual({});
  const reading = store.read(file());
  expect(ranUnder()).toBeNull();
  settle().resolve(built());
  await reading;
});

test('a licence that could not be checked is not kept, and says so', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const offline = new Error('mris_curvature.wasm: HTTP 503');
  const { store, kept } = await setup({ licence: null, check: () => Promise.reject(offline) });
  await store.useLicence(licenceFile());
  expect(store.licence).toBe('unchecked');
  expect(error).toHaveBeenCalledWith(offline);
  expect(kept).toEqual({});
  error.mockRestore();
});

/** A keeper that records what it is asked, with the scan a browser already keeps. */
function fakeKeeper(before: { name: string; open: boolean } | null = null) {
  const scan = (name: string) => ({ anatomy: MANIFEST.anatomy, name, bytes: 2_097_152, id: name });
  const calls: string[] = [];
  let fails = false;
  const keeper: ScanKeeper = {
    kept: () => before && scan(before.name),
    keepsOpen: () => before?.open ?? false,
    async keep() {
      calls.push('keep');
      if (fails) throw new ScanError('keepFull', { file: 'now.nii.gz' });
      before = { name: 'now.nii.gz', open: true };
      return scan('now.nii.gz');
    },
    async forget() {
      calls.push('forget');
    },
  };
  return {
    keeper,
    calls,
    fail: () => void (fails = true),
    /** Another tab kept a scan, or removed the kept one: the browser tells this page. */
    elsewhere(now: { name: string; open: boolean } | null) {
      before = now;
      globalThis.dispatchEvent(new StorageEvent('storage', { key: 'planum.kept-scan' }));
    },
  };
}

test('a scan kept or removed in another tab is read again, and its own no longer saved again', async () => {
  const { keeper, calls, elsewhere } = fakeKeeper();
  const { store, on, settle } = await setup({ keeper });
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  await store.keep();
  expect(store.keepsOpen).toBe(true);

  elsewhere({ name: 'theirs.nii.gz', open: false });
  expect(store.keepsOpen).toBe(false);
  expect(store.kept!.name).toBe('theirs.nii.gz');
  // Another key of the browser's storage is not the kept scan's.
  globalThis.dispatchEvent(new StorageEvent('storage', { key: 'planum.theme' }));
  expect(store.kept!.name).toBe('theirs.nii.gz');

  // The registration ends: the scan kept from the other tab is left as it is.
  settle().resolve(built(['desikan', 'destrieux']));
  await reading;
  expect(calls).toEqual(['keep']);
  elsewhere(null);
  expect(store.kept).toBeNull();
});

test('the open scan is kept at the reader’s word, kept again with its atlases, and removed', async () => {
  const { keeper, calls } = fakeKeeper();
  const { store, on, settle } = await setup({ keeper });
  expect([store.kept, store.keepsOpen, store.keeping]).toEqual([null, false, null]);
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  const keeping = store.keep();
  expect(store.keeping).toBe('saving');
  await keeping;
  expect(store.kept).toMatchObject({ name: 'now.nii.gz', bytes: 2_097_152 });
  expect([store.keepsOpen, store.keeping]).toEqual([true, null]);
  expect(calls).toEqual(['keep']);

  // The registration ends: the kept copy takes the staged atlases without being asked.
  settle().resolve(built(['desikan', 'destrieux']));
  await reading;
  expect(calls).toEqual(['keep', 'keep']);

  await store.forget();
  expect([store.kept, store.keepsOpen]).toEqual([null, false]);
  expect(calls).toEqual(['keep', 'keep', 'forget']);
});

test('a kept scan the browser could not remove is said, and stays listed', async () => {
  const { keeper } = fakeKeeper({ name: 'then.nii.gz', open: false });
  keeper.forget = () => Promise.reject(new DOMException('', 'UnknownError'));
  const { store } = await setup({ keeper });
  await store.forget();
  expect(store.kept!.name).toBe('then.nii.gz');
  expect(store.keeping).toMatchObject({ code: 'removeFailed', file: 'then.nii.gz' });
});

test('a kept scan saved again as its registration ends is no longer being processed', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
  const scan = { anatomy: MANIFEST.anatomy, name: 'now.nii.gz', bytes: 2_097_152, id: 'now' };
  const saves: (() => void)[] = [];
  let open = false;
  const keeper: ScanKeeper = {
    kept: () => null,
    keepsOpen: () => open,
    keep: () =>
      new Promise((resolve) =>
        saves.push(() => {
          open = true;
          resolve(scan);
        }),
      ),
    forget: async () => {},
  };
  const { store, on, settle } = await setup({ keeper });
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  const keeping = store.keep();
  saves.shift()!();
  await keeping;

  settle().resolve(built(['desikan', 'destrieux']));
  // The second save outlasts the clock's next tick.
  await vi.advanceTimersByTimeAsync(1000);
  expect(saves).toHaveLength(1);
  expect(store.state).toEqual({ status: 'idle' });
  saves.shift()!();
  await reading;
  expect(store.state).toEqual({ status: 'idle' });
});

test('a scan that is not kept is not saved when its registration ends', async () => {
  const { keeper, calls } = fakeKeeper();
  const { store, on, settle } = await setup({ keeper });
  const reading = store.read(file());
  on().onOpen(built(['desikan']));
  settle().resolve(built(['desikan', 'destrieux']));
  await reading;
  expect(calls).toEqual([]);
});

test('a scan read back from this browser is the kept one, until another scan opens', async () => {
  const { keeper, calls } = fakeKeeper({ name: 'earlier.mgz', open: true });
  const { store, settle } = await setup({ keeper });
  expect(store.kept).toMatchObject({ name: 'earlier.mgz' });
  expect(store.keepsOpen).toBe(true);
  const reading = store.read(file());
  settle().resolve(built(['desikan']));
  await reading;
  // The earlier scan stays kept; the open one is not it.
  expect(store.kept).toMatchObject({ name: 'earlier.mgz' });
  expect(store.keepsOpen).toBe(false);
  expect(calls).toEqual([]);
});

test('a scan the browser does not keep is named with why, and the scan kept before stands', async () => {
  const { keeper, fail } = fakeKeeper({ name: 'earlier.mgz', open: false });
  const { store, settle } = await setup({ keeper });
  const reading = store.read(file());
  settle().resolve(built(['desikan']));
  await reading;
  fail();
  await store.keep();
  expect(store.keeping).toEqual(new ScanError('keepFull', { file: 'now.nii.gz' }));
  expect((store.keeping as ScanError).file).toBe('now.nii.gz');
  expect(store.kept).toMatchObject({ name: 'earlier.mgz' });
  expect(store.keepsOpen).toBe(false);
});

test('each keeping reads the open scan as it is asked, and is said until the last one ends', async () => {
  const scan = { anatomy: MANIFEST.anatomy, name: 'now.nii.gz', bytes: 2_097_152, id: 'now' };
  const saves: (() => void)[] = [];
  const keeper: ScanKeeper = {
    kept: () => null,
    keepsOpen: () => false,
    keep: () => new Promise((resolve) => saves.push(() => resolve(scan))),
    forget: async () => {},
  };
  const { store } = await setup({ keeper });
  const first = store.keep();
  const second = store.keep();
  // Asked of the keeper at once: kept-files.ts reads the files then and queues their write.
  expect(saves).toHaveLength(2);
  saves.shift()!();
  await first;
  expect(store.keeping).toBe('saving');
  saves.shift()!();
  await second;
  expect([store.kept, store.keeping]).toEqual([scan, null]);
});

test('another tab’s clear of the whole storage removes the kept scan and the licence', async () => {
  const scan = { anatomy: MANIFEST.anatomy, name: 'earlier.mgz', bytes: 2_097_152, id: 'earlier' };
  let cleared = false;
  const keeper: ScanKeeper = {
    kept: () => (cleared ? null : scan),
    keepsOpen: () => false,
    keep: async () => scan,
    forget: async () => {},
  };
  const { store, kept } = await setup({ keeper });
  expect([store.kept, store.licence]).toEqual([scan, 'loaded']);
  cleared = true;
  delete kept[PREF_KEYS.freesurferLicence];
  globalThis.dispatchEvent(new StorageEvent('storage', { key: null }));
  expect([store.kept, store.licence]).toEqual([null, 'none']);
});

test('a keeper’s own mistake is thrown, not said as the browser’s refusal', async () => {
  const keeper: ScanKeeper = {
    kept: () => null,
    keepsOpen: () => false,
    keep: () => Promise.reject(new Error('No scan is open.')),
    forget: async () => {},
  };
  const { store } = await setup({ keeper });
  await expect(store.keep()).rejects.toThrow('No scan is open.');
  expect(store.keeping).toBeNull();
});

test('another scan can be read while a kept scan is saved again as its registration ends', async () => {
  const scan = { anatomy: MANIFEST.anatomy, name: 'now.nii.gz', bytes: 2_097_152, id: 'now' };
  // Each save says whether the scan it wrote is still the one open (kept-scan.ts `keepScan`).
  const saves: ((stillOpen: boolean) => void)[] = [];
  let open = false;
  const keeper: ScanKeeper = {
    kept: () => scan,
    keepsOpen: () => open,
    keep: () =>
      new Promise((resolve) =>
        saves.push((stillOpen) => {
          open = stillOpen;
          resolve(scan);
        }),
      ),
    forget: async () => {},
  };
  const { store, on, settle } = await setup({ keeper });
  const reading = store.read(file('first.nii.gz'));
  on().onOpen(built(['desikan']));
  const keeping = store.keep();
  saves.shift()!(true);
  await keeping;
  settle().resolve(built(['desikan', 'destrieux']));
  await reading;
  expect(store.keeping).toBe('saving');

  // The next scan opens while the first is written: the kept one is not the scan open.
  const next = store.read(file('second.nii.gz'));
  expect(store.state.status).toBe('working');
  on().onOpen(built(['desikan']));
  saves.shift()!(false);
  await Promise.resolve();
  await Promise.resolve();
  expect(store.keepsOpen).toBe(false);
  expect(store.kept).toEqual(scan);
  store.cancel();
  await next;
});

test('a TractSeg folder placed on the open scan opens the app again, which says so once, and is kept with a kept scan', async () => {
  const folder = { masks: [], tracks: new Map<string, File>() };
  const signal = new AbortController().signal;
  const { keeper, calls } = fakeKeeper();
  const { store, shown, on, settle } = await setup({ keeper });
  const reading = store.read(file());
  // A scan not yet open takes no folder.
  await expect(store.readTracts(folder, 'out', () => {}, signal)).rejects.toThrow(
    'A scan is being processed.',
  );
  // Once the scan is open it does, while its lobules run.
  on().onOpen(built());
  placeTracts.mockResolvedValueOnce(true);
  await store.readTracts(folder, 'out', () => {}, signal);
  expect(shown).toHaveBeenCalledOnce();
  adoptStagedFiles();
  expect(store.takePlaced()).toBe('tracts');
  shown.mockClear();
  settle().resolve(built());
  await reading;
  await store.keep();

  // Nothing placed (cancelled, or the scan replaced): the app stays as it is.
  placeTracts.mockResolvedValueOnce(false);
  await store.readTracts(folder, 'out', () => {}, signal);
  expect(shown).not.toHaveBeenCalled();
  expect(store.takePlaced()).toBeNull();
  const before = calls.length;

  placeTracts.mockResolvedValueOnce(true);
  const progress = () => {};
  await store.readTracts(folder, 'out', progress, signal);
  expect(placeTracts).toHaveBeenLastCalledWith(folder, 'out', progress, signal);
  expect(shown).toHaveBeenCalledOnce();
  expect(calls.slice(before)).toEqual(['keep']);
  // The app that opens again on the scan says so once.
  adoptStagedFiles();
  expect(store.takePlaced()).toBe('tracts');
  expect(store.takePlaced()).toBeNull();
});

test('a NextBrain folder joins the open scan as a TractSeg folder does, and is said as itself', async () => {
  const folder = {} as NextbrainFolder;
  const signal = new AbortController().signal;
  const progress = () => {};
  const { keeper, calls } = fakeKeeper();
  const { store, shown, on, settle } = await setup({ keeper });
  const reading = store.read(file());
  await expect(store.readNextbrain(folder, progress, signal)).rejects.toThrow(
    'A scan is being processed.',
  );
  on().onOpen(built());
  settle().resolve(built());
  await reading;
  await store.keep();
  const before = calls.length;

  placeNextbrain.mockResolvedValueOnce(false);
  await store.readNextbrain(folder, progress, signal);
  expect(shown).not.toHaveBeenCalled();
  expect(store.takePlaced()).toBeNull();

  placeNextbrain.mockResolvedValueOnce(true);
  await store.readNextbrain(folder, progress, signal);
  expect(placeNextbrain).toHaveBeenLastCalledWith(folder, progress, signal);
  expect(shown).toHaveBeenCalledExactlyOnceWith('nextbrain');
  expect(calls.slice(before)).toEqual(['keep']);
  adoptStagedFiles();
  expect(store.takePlaced()).toBe('nextbrain');
  expect(store.takePlaced()).toBeNull();
});

const REVIEW: LesionReview = {
  t1: new Uint8Array(1),
  voxelToWorld: [],
  scan: { dims: [1, 1, 1], voxelToWorld: [] },
  centre: [0, 0, 0],
  search: 'found',
  lesion: { from: 'suggestion', outline: Uint8Array.of(1) },
  refused: null,
};

test('the clock and the figure stand while the scan waits for its lesion to be reviewed', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
  const { store, work, on, settle, askedFor } = await setup({ licence: null });
  const reading = store.read(file(), 'search');
  expect(askedFor).toEqual(['search']);
  on().onRead({ input: { file: 'T1w.nii.gz', shape: [1, 1, 1], voxel_mm: [1, 1, 1] }, fits: true });
  expect(work().stages).toEqual(['reading', 'segmenting', 'outlining', 'building', 'lobules']);
  vi.advanceTimersByTime(4000);
  on().onProgress({ stage: 'segmenting', fraction: 0 });
  on().onProgress({ stage: 'outlining', fraction: null });
  vi.advanceTimersByTime(3000);
  const before = work();
  expect(before.review).toBeNull();
  expect(before.elapsed).toBeCloseTo(7, 3);

  const answered = on().onReview(REVIEW);
  expect(work().review!.shown).toBe(REVIEW);
  vi.advanceTimersByTime(600_000);
  expect(work()).toMatchObject({
    elapsed: before.elapsed,
    stageSeconds: before.stageSeconds,
    share: before.share,
  });
  work().review!.answer('use');
  expect(await answered).toBe('use');
  expect(work()).toMatchObject({ review: null, reviewed: true });
  expect(work().elapsed).toBeCloseTo(7, 3);
  expect(work().share).toBeCloseTo(before.share, 6);

  // Running again, it counts from where it stood, and the stage's time leaves the review out.
  vi.advanceTimersByTime(2000);
  expect(work().elapsed).toBeCloseTo(9, 3);
  expect(work().stageSeconds).toBeCloseTo(5, 3);
  on().onProgress({ stage: 'building', fraction: null });
  expect(work().took.outlining).toBeCloseTo(5, 3);
  settle().resolve(built());
  await reading;
});

test('the outline stays up while a mask file is read in its place', async () => {
  const { store, work, on } = await setup();
  const reading = store.read(file(), 'search');
  const replaced = on().onReview(REVIEW);
  work().review!.answer(file('mask.nii'));
  await replaced;
  expect(work().review!.shown).toBe(REVIEW);
  const next = { ...REVIEW, refused: { file: 'mask.nii', problem: 'empty' } } as const;
  const answered = on().onReview(next);
  expect(work().review!.shown).toBe(next);
  work().review!.answer('ignore');
  await answered;
  expect(work().review).toBeNull();
  store.cancel();
  await reading;
});

test('a search run again leaves the outline to be reviewed', async () => {
  const { store, work, on } = await setup();
  const reading = store.read(file(), 'search');
  const answered = on().onReview({ ...REVIEW, search: 'download', lesion: null });
  work().review!.answer('search');
  expect(await answered).toBe('search');
  expect(work()).toMatchObject({ review: null, reviewed: false });
  store.cancel();
  await reading;
});

test('a scan cancelled during the review of its lesion ends idle', async () => {
  const { store, work, on } = await setup();
  const reading = store.read(file(), 'search');
  void on().onReview(REVIEW);
  const { answer } = work().review!;
  store.cancel();
  await reading;
  expect(store.state).toEqual({ status: 'idle' });
  answer('use');
  await Promise.resolve();
  expect(store.state).toEqual({ status: 'idle' });
});

test('a registration run again takes the outline last accepted, and none where it was ignored', async () => {
  const given = { from: 'file', file: 'mask.nii', outline: Uint8Array.of(2) } as const;
  const { store, work, on, settle, askedFor } = await setup();
  const answer = async (review: LesionReview, said: LesionAnswer) => {
    const answered = on().onReview(review);
    work().review!.answer(said);
    await answered;
  };
  const failsRegistration = async (reading: Promise<void>) => {
    on().onOpen(built());
    on().onRegistrationFailed(EXITED);
    settle().resolve(null);
    await reading;
  };
  const first = store.read(file(), 'search');
  await answer(REVIEW, file('mask.nii'));
  await answer({ ...REVIEW, lesion: given }, 'use');
  await failsRegistration(first);

  const again = store.registerAgain();
  expect(askedFor).toEqual(['search', given]);
  expect(work().stages).toContain('outlining');
  // Failed again, it is still the outline the scan is built around.
  await failsRegistration(again);
  const third = store.registerAgain();
  expect(askedFor[2]).toBe(given);
  store.cancel();
  await third;

  const ignored = store.read(file(), 'search');
  await answer(REVIEW, 'ignore');
  await failsRegistration(ignored);
  const without = store.registerAgain();
  expect(askedFor.slice(3)).toEqual(['search', null]);
  expect(work().stages).not.toContain('outlining');
  store.cancel();
  await without;
});
