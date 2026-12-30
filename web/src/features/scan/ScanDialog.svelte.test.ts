// The scan dialog in Chromium: the chooser, a scan being processed with its planes and steps, a fit
// that failed, a file that could not be opened, and axe. The pipeline itself is core/user-scan's.
import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { BatchScan, BatchState } from '../../lib/core/user-scan/batch.ts';
import type { NextbrainFolder } from '../../lib/core/user-scan/nextbrain/folder.ts';
import type {
  LesionAnswer,
  LesionRequest,
  LesionReview,
} from '../../lib/core/user-scan/lesion/review.ts';
import { pathOf } from '../../lib/core/user-scan/path-of.ts';
import { ScanError } from '../../lib/core/user-scan/scan-error.ts';
import { zip } from '../../lib/core/user-scan/zip.ts';
import type { ScanProgress, ScanStage } from '../../lib/core/user-scan/scan.ts';
import type { Subject } from '../../lib/core/user-scan/subject.ts';
import type { TractFolder } from '../../lib/core/user-scan/tracts/folder.ts';
import { VIEW_SIZE, type Planes } from '../../lib/core/user-scan/view.ts';
import type { LicenceState, ScanWork, UserScanState } from '../../lib/state/user-scan.svelte.ts';
import { expectAxeCleanOnce } from '../../lib/ui/a11y-test-support.ts';
import { resetGraphics } from '../../lib/ui/canvas-test-support.ts';
import '../../app/layout.css';
import Fixture from './scan-test-support.svelte';

const N = VIEW_SIZE;
const planes = <T>(make: () => T): Planes<T> => ({
  sagittal: make(),
  coronal: make(),
  axial: make(),
});
const FITTED: readonly ScanStage[] = ['reading', 'segmenting', 'fitting', 'building'];

function working(progress: ScanProgress, change: Partial<ScanWork> = {}): ScanWork {
  return {
    status: 'working',
    name: 'sub-01_T1w.nii.gz',
    progress,
    share: 0.42,
    stages: FITTED,
    took: { reading: 0.6, segmenting: 9.4 },
    stageSeconds: 12.2,
    elapsed: 83,
    input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1.2] },
    fitFailed: false,
    licensed: true,
    subject: false,
    opened: false,
    lobules: null,
    view: { t1: null, labels: null, surfaces: {} },
    review: null,
    reviewed: false,
    ...change,
  };
}

function store(initial: UserScanState = { status: 'idle' }, licence: LicenceState = 'loaded') {
  const read: string[] = [];
  /** What was asked of the lesion as each file was read. */
  const lesions: LesionRequest[] = [];
  const subjects: Subject[] = [];
  const batches: (readonly BatchScan[])[] = [];
  const counts = { cancelled: 0, dismissed: 0, prepared: 0 };
  /** The TractSeg folders given: each one's name and bundles, and how its placing is ended. */
  const tracts: { name: string; bundles: string[]; progress: (share: number) => void }[] = [];
  /** The NextBrain folders given: each one's own files. */
  const nextbrain: string[][] = [];
  const placed = { end: (_error?: unknown) => {} };
  const scan = $state({
    state: initial,
    batch: null as BatchState | null,
    licence,
    /** What the check of the next licence chosen ends in. */
    checks: 'loaded' as LicenceState,
    useLicence: async (file: File) => {
      scan.licence = 'checking';
      await file.text();
      scan.licence = scan.checks;
    },
    forgetLicence: () => void (scan.licence = 'none'),
    read: async (file: File, lesion: LesionRequest = null) => {
      read.push(file.name);
      lesions.push(lesion);
    },
    readSubject: async (subject: Subject) => void subjects.push(subject),
    readBatch: async (scans: readonly BatchScan[]) => void batches.push(scans),
    readTracts: (folder: TractFolder, name: string, progress: (share: number) => void) => {
      tracts.push({ name, bundles: [...folder.tracks.keys()].sort(), progress });
      return new Promise<void>((resolve, reject) => {
        placed.end = (error) => (error ? reject(error) : resolve());
      });
    },
    readNextbrain: (folder: NextbrainFolder) => {
      nextbrain.push(Object.values(folder).map(pathOf));
      return new Promise<void>((resolve, reject) => {
        placed.end = (error) => (error ? reject(error) : resolve());
      });
    },
    dismissBatch: () => void (scan.batch = null),
    cancel: () => void counts.cancelled++,
    prepare: async () => void counts.prepared++,
    dismiss: () => {
      counts.dismissed++;
      if (scan.state.status === 'error') scan.state = { status: 'idle' };
    },
  });
  return { scan, read, lesions, subjects, batches, counts, tracts, nextbrain, placed };
}

beforeEach(() => page.viewport(1280, 800));

/** The browser's answer to the dialog, which asks for a WebGPU adapter once as it opens. */
const withAdapter = (adapter: object | null) => {
  Object.defineProperty(navigator, 'gpu', {
    value: { requestAdapter: async () => adapter },
    configurable: true,
  });
  onTestFinished(() => void delete (navigator as { gpu?: unknown }).gpu);
};
const dialog = () => document.querySelector('dialog') as HTMLDialogElement;
const text = (selector: string) => dialog().querySelector(selector)?.textContent?.trim() ?? null;
async function open() {
  (document.querySelector('button') as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => dialog().open).toBe(true);
}
const series = (id: string, number: number, description: string, images: number, rows: number) => ({
  id,
  number,
  description,
  images,
  rows,
  columns: rows === 240 ? 256 : rows,
  t1w: id === 'a1',
  files: [] as File[],
});
// The second is the one dcm2niix takes for a T1-weighted series.
const LOCALIZER = series('b2', 1, 'localizer', 3, 256);
const T1 = series('a1', 5, 't1_mprage_sag', 176, 240);
const BOLD = series('c3', 9, 'bold_rest', 1, 64);
/** A dcm2niix that waits to be settled: what it was given, and each call's abort signal. */
function dicom(series: (typeof T1)[]) {
  const waiting = () => {
    let settle!: { resolve: () => void; reject: (error: unknown) => void };
    const next = () => new Promise<void>((resolve, reject) => (settle = { resolve, reject }));
    return { next, resolve: () => settle.resolve(), reject: (e: unknown) => settle.reject(e) };
  };
  const [list, convert] = [waiting(), waiting()];
  const listed: File[] = [];
  const converted: string[] = [];
  const signals: AbortSignal[] = [];
  let onRead: (share: number) => void = () => {};
  const stops = (signal: AbortSignal) =>
    new Promise<never>((_, reject) =>
      signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
    );
  return {
    list,
    convert,
    listed,
    converted,
    signals,
    read: (share: number) => onRead(share),
    tool: {
      async list(files: File[], signal: AbortSignal, told: (share: number) => void) {
        listed.splice(0, Infinity, ...files);
        signals.push(signal);
        onRead = told;
        await Promise.race([list.next(), stops(signal)]);
        return series;
      },
      async convert(chosen: typeof T1, signal: AbortSignal) {
        converted.push(chosen.id);
        await Promise.race([convert.next(), stops(signal)]);
        return new File([new Uint8Array(4)], `${chosen.number}_${chosen.description}.nii`);
      },
    },
  };
}
const T1_BYTES = new Uint8Array(N ** 3).fill(90);
/** A box of 10 × 20 × 30 mm on the conformed grid, 6 cm³: rightward, downward, forward. */
const BOX = new Uint8Array(N ** 3);
for (let k = 100; k < 130; k++)
  for (let j = 80; j < 100; j++) for (let i = 60; i < 70; i++) BOX[i + N * (j + N * k)] = 1;
const AFFINE = [
  [-1, 0, 0, 128],
  [0, 0, 1, -128],
  [0, -1, 0, 128],
  [0, 0, 0, 1],
];
/** A scan waiting for the reader's answer on a lesion's outline, and the answers given. */
function reviewed(change: Partial<LesionReview> = {}) {
  const answers: LesionAnswer[] = [];
  const work = working(
    { stage: 'outlining', fraction: 1 },
    {
      stages: ['reading', 'segmenting', 'outlining', 'fitting', 'building'],
      review: {
        shown: {
          t1: T1_BYTES,
          voxelToWorld: AFFINE,
          scan: { dims: [N, N, N], voxelToWorld: AFFINE },
          centre: [128, 120, 110],
          search: 'found',
          lesion: { from: 'suggestion', outline: BOX },
          refused: null,
          ...change,
        },
        answer: (answer) => void answers.push(answer),
      },
    },
  );
  return { work, answers };
}
const sliders = () =>
  [...dialog().querySelectorAll<HTMLInputElement>('input[type="range"]')].map((input) => [
    input.getAttribute('aria-label'),
    input.valueAsNumber,
  ]);
const folder = (name: string): Subject => ({ name, files: new Map() });
/** Three subjects measured: the first measured, the second as `second`, the third waiting. */
function queue(second: BatchState['scans'][number], running: boolean): BatchState {
  return {
    scans: [
      {
        name: 'bert',
        subject: folder('bert'),
        status: 'measured',
        cortex: 'subject',
        software: 'FreeSurfer 7.4.1',
        review: true,
        csv: '',
      },
      second,
      { name: 'fred', subject: folder('fred'), status: running ? 'waiting' : 'cancelled' },
    ],
    share: running ? 0.5 : 1,
    elapsed: 125,
    running,
  };
}
const RUNNING = queue(
  {
    name: 'ernie',
    subject: folder('ernie'),
    status: 'working',
    progress: { stage: 'building', fraction: 0.4 },
    stages: ['reading', 'building'],
    share: 0.5,
  },
  true,
);
const ENDED = queue(
  {
    name: 'ernie',
    subject: folder('ernie'),
    status: 'failed',
    error: new ScanError('subjectGrid'),
  },
  false,
);
const fileList = (name: string) => {
  const chosen = new DataTransfer();
  chosen.items.add(new File([new Uint8Array(4)], name));
  return chosen;
};

describe('Scan dialog', () => {
  test('says what a scan takes and what stays on the device, and reads the file chosen', async () => {
    withAdapter({});
    const { scan, read, counts } = store();
    render(Fixture, { lang: 'en', scan });
    expect(counts.prepared).toBe(0);
    await open();
    // The scan's code is fetched while the reader chooses a file.
    expect(counts.prepared).toBe(1);
    expect(document.activeElement).toBe(dialog().querySelector('h2'));
    expect(text('h2')).toBe('Open your scan');
    expect(text('.scan-methods')).toContain('No files are uploaded or shared in links.');
    expect(dialog().querySelector('.scan-opens')!.getAttribute('aria-label')).toBe('T1 processing');
    expect(
      [...dialog().querySelectorAll('.scan-part-name')].map((name) => name.textContent.trim()),
    ).toEqual(['Segmentation', 'Cortical surfaces and registration', 'Outline an old stroke']);
    expect([...dialog().querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual([
      'Files',
      'Folders',
      'T1-weighted MRI',
      'Subject folder',
      'Segmentation',
      'Cortical surfaces and registration',
    ]);
    // The rest is one closed section: what a T1 and a subject folder give, and what each part does.
    const more = dialog().querySelector('details')!;
    expect(more.open).toBe(false);
    expect(more.querySelector('summary')!.textContent.trim()).toBe('Inputs and processing');
    const facts = [...more.querySelectorAll('dd')].map((dd) => dd.textContent);
    expect(facts[2]).toContain('Estimates only, without CSV export.');
    expect(facts[3]).toContain('Export one subject or a batch as CSV.');
    // The counts are mindsnap's own: Desikan-Killiany's regions and the aseg structures drawn.
    expect(facts[4]).toMatch(
      /68 Desikan-Killiany cortical regions and estimates volumes for 32 subcortical structures/,
    );
    expect(text('.scan-methods')).toContain('Not for diagnosis.');
    // Whether TopoFit can run here is asked of the browser, and said only where it cannot.
    await expect.poll(() => part(1).status).toBe('Ready');
    expect(dialog().querySelector('p.scan-need')).toBeNull();
    await expect
      .element(page.getByRole('link', { name: /^Method and limits/ }))
      .toHaveAttribute('href', expect.stringMatching(/docs\/features\/your-scan\.html$/));

    const choose = page.getByRole('button', { name: 'Choose a file…' });
    const taken =
      'A T1-weighted MRI as NIfTI, MGH or DICOM, a FreeSurfer or FastSurfer subject folder, or a Planum archive.';
    await expect.element(choose).toHaveAccessibleDescription(taken);
    await expect
      .element(page.getByRole('button', { name: 'Choose a folder…' }))
      .toHaveAccessibleDescription(taken);
    // The extensions and the folders taken are spelled out in the closed section.
    expect(facts[0]).toContain('(.nii, .nii.gz)');
    expect(facts[1]).toMatch(/FreeSurfer or FastSurfer subject.*SUBJECTS_DIR/);
    const input = dialog().querySelector<HTMLInputElement>('input[accept^=".nii"]')!;
    expect(input.accept.split(',')).toEqual([
      '.nii',
      '.nii.gz',
      '.gz',
      '.mgz',
      '.mgh',
      '.zip',
      '.dcm',
      '.ima',
      'application/dicom',
    ]);
    let chooser = 0;
    input.click = () => void chooser++;
    await userEvent.click(choose);
    expect(chooser).toBe(1);
    input.files = fileList('T1w.nii.gz').files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(read).toEqual(['T1w.nii.gz']);
    expect(input.value).toBe('');
  });

  test('takes a file dropped on the chooser', async () => {
    const { scan, read } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    const drop = dialog().querySelector<HTMLElement>('.scan-drop')!;
    const dataTransfer = fileList('dropped.nii');
    drop.dispatchEvent(
      new DragEvent('dragover', { dataTransfer, bubbles: true, cancelable: true }),
    );
    await expect.poll(() => text('.scan-drop-line')).toBe('Drop the file or folder to open it');
    drop.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
    expect(read).toEqual(['dropped.nii']);
    await expect.poll(() => drop.hasAttribute('data-dropping')).toBe(false);
  });

  test('while a scan is processed, shows each step with its time, one figure, and the scan’s planes', async () => {
    const { scan, counts } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    const grey = planes(() => new Uint8Array(N * N).fill(90));
    scan.state = working(
      { stage: 'segmenting', fraction: 0.5 },
      { view: { t1: grey, labels: null, surfaces: {} } },
    );
    await expect.poll(() => text('h2')).toBe('Processing your scan');
    // The chooser is gone, so focus is on the heading that names what replaced it.
    expect(document.activeElement).toBe(dialog().querySelector('h2'));
    expect(text('.scan-file')).toMatch(
      /^sub-01_T1w\.nii\.gz · 176\s×\s256\s×\s256 voxels of 1\s×\s1\s×\s1\.2\s?mm$/,
    );
    const steps = () =>
      [...dialog().querySelectorAll<HTMLElement>('.scan-step')].map((step) => [
        step.dataset.status,
        step.querySelector('.scan-step-name')!.textContent!.trim(),
        step.querySelector('.scan-step-time')!.textContent!.replace(/\s/g, ' ').trim(),
      ]);
    expect(steps()).toEqual([
      ['done', 'Read the file', '1 s'],
      ['running', 'Segment the structures', '12 s'],
      ['pending', 'Fit the cortical surfaces', ''],
      ['pending', 'Build the 3D view', ''],
    ]);
    expect(dialog().querySelector('[aria-current="step"]')!.textContent).toContain('Segment');
    const progress = dialog().querySelector('progress')!;
    expect(progress.value).toBeCloseTo(0.42, 5);
    await expect
      .element(page.getByRole('progressbar'))
      .toHaveAccessibleName('Processing your scan');
    expect(text('.scan-figure')!.replace(/\s+/g, ' ')).toMatch(/^42\s?% 1:23 elapsed$/);
    // Only the stage is announced; the figures tick every second.
    expect(dialog().querySelector('[role="status"]')!.textContent).toBe('Segmenting…');

    // The scan as read is drawn at once, with each plane's edge letters.
    const layerCanvas = (layer: number, plane = 0) =>
      dialog()
        .querySelectorAll<HTMLCanvasElement>('.scan-plane')
        [plane]!.querySelectorAll('canvas')[layer]!;
    const pixel = (layer: number, plane = 0) => {
      const canvas = layerCanvas(layer, plane);
      const at = Math.floor(canvas.width / 2);
      return [...canvas.getContext('2d')!.getImageData(at, at, 1, 1).data];
    };
    await expect.poll(() => pixel(0)).toEqual([90, 90, 90, 255]);
    expect(text('.scan-key')).toBe('Your scan as read');
    expect(
      [...dialog().querySelectorAll('.scan-plane')].map((plane) =>
        [...plane.querySelectorAll('.scan-edge')].map((edge) => edge.textContent).join(''),
      ),
    ).toEqual(['SPIA', 'SLIR', 'ALPR']);
    await expect
      .element(page.getByRole('group', { name: 'Three planes of your scan' }))
      .toBeVisible();

    // Then the labels over it, and each hemisphere's surfaces as they are fitted.
    const labels = planes(() => {
      const rgba = new Uint8ClampedArray(N * N * 4);
      for (let p = 0; p < rgba.length; p += 4) rgba.set([0, 118, 14, 255], p);
      return rgba;
    });
    const across = () => planes(() => Float32Array.of(0, N / 2 + 0.5, N, N / 2 + 0.5));
    scan.state = working(
      { stage: 'fitting', fraction: 0.55, until: 1, side: 'right' },
      {
        took: { reading: 0.6, segmenting: 9.4 },
        view: { t1: grey, labels, surfaces: { left: { white: across(), pial: across() } } },
      },
    );
    await expect.poll(() => pixel(1)).toEqual([0, 118, 14, 255]);
    await expect.poll(() => pixel(2)[3]).toBeGreaterThan(0);
    // The right hemisphere is not fitted yet.
    expect(pixel(3)[3]).toBe(0);
    // The scan, the labels and the surfaces come back after the graphics process restarts.
    for (const layer of [0, 1, 2]) resetGraphics(layerCanvas(layer));
    await expect.poll(() => pixel(0)).toEqual([90, 90, 90, 255]);
    await expect.poll(() => pixel(1)).toEqual([0, 118, 14, 255]);
    await expect.poll(() => pixel(2)[3]).toBeGreaterThan(0);
    expect(text('.scan-key')!.replace(/\s+/g, ' ')).toBe(
      'MindSnap’s labels White surface Pial surface',
    );
    expect(steps()[2]).toEqual(['running', 'Fit the cortical surfaces · right hemisphere', '12 s']);
    expect(dialog().querySelector('.scan-caution')).toBeNull();

    await userEvent.click(page.getByRole('button', { name: 'Cancel processing' }));
    expect(counts.cancelled).toBe(1);
    await expect
      .poll(() => document.getElementById('announcer')!.textContent)
      .toBe('Processing cancelled.');
    scan.state = { status: 'idle' };
    await expect.poll(() => text('h2')).toBe('Open your scan');
  });

  test('a fit that failed on this device is said on its step, and what the scan opens with', async () => {
    const { scan } = store(
      working(
        { stage: 'building', fraction: null },
        { fitFailed: true, took: { reading: 1, segmenting: 9, fitting: 20 } },
      ),
    );
    render(Fixture, { lang: 'en', scan });
    await open();
    const step = dialog().querySelectorAll<HTMLElement>('.scan-step')[2]!;
    expect(step.dataset.status).toBe('failed');
    expect(step.querySelector('.scan-step-time')!.textContent).toBe('Did not run');
    expect(text('.scan-caution')).toBe(
      'The surface fit stopped on this device’s graphics. The cortex is meshed from the labels instead, and no surface area is measured.',
    );
  });

  const part = (index: number) => {
    const row = dialog().querySelectorAll<HTMLElement>('.scan-part')[index]!;
    return {
      status: row.querySelector('.scan-part-status')!.textContent,
      mark: row.querySelector<HTMLElement>('.scan-mark')!.dataset.mark,
    };
  };

  test('the second part needs a licence where the browser has WebGPU, and opens with both', async () => {
    withAdapter({});
    const { scan } = store({ status: 'idle' }, 'none');
    render(Fixture, { lang: 'en', scan });
    await open();
    await expect
      .poll(() => part(1))
      .toEqual({ status: 'Needs a FreeSurfer licence', mark: 'pending' });
    scan.licence = 'checking';
    await expect.poll(() => part(1)).toEqual({ status: 'Checking…', mark: 'pending' });
    scan.licence = 'loaded';
    await expect.poll(() => part(1)).toEqual({ status: 'Ready', mark: 'done' });
    // The first part opens whatever the second needs.
    expect(part(0)).toEqual({ status: 'Included', mark: 'done' });
  });

  test.each([
    ['without WebGPU', null],
    // brainchop and the scan worker refuse to run a model on it (webgpu.ts).
    ['with a software adapter alone', { info: { vendor: 'google', description: 'SwiftShader' } }],
  ])('%s the second part does not open, licence or not', async (_, adapter) => {
    withAdapter(adapter);
    const { scan } = store({ status: 'idle' }, 'loaded');
    render(Fixture, { lang: 'en', scan });
    await open();
    await expect.poll(() => part(1)).toEqual({ status: 'Needs WebGPU', mark: 'pending' });
    expect(text('p.scan-need')).toBe(
      'This browser has none: the cortex is meshed from the labels, and no surface area is measured.',
    );
  });

  test('the licence row takes a license.txt, says what FreeSurfer answered, and removes it', async () => {
    const { scan } = store({ status: 'idle' }, 'none');
    render(Fixture, { lang: 'en', scan });
    await open();
    const row = () => dialog().querySelector<HTMLElement>('.scan-licence')!;
    const status = () => row().querySelector('[role="status"]')!.textContent;
    expect(status()).toMatch(/^Without a licence, the cortex shows only Desikan-Killiany labels/);
    await expect
      .element(page.getByRole('link', { name: /^Get a free licence/ }))
      .toHaveAttribute('href', 'https://surfer.nmr.mgh.harvard.edu/registration.html');
    const input = dialog().querySelector<HTMLInputElement>('input[accept^=".txt"]')!;
    const choose = (name: string) => {
      input.files = fileList(name).files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    let chooser = 0;
    input.click = () => void chooser++;
    await userEvent.click(page.getByRole('button', { name: 'Choose license.txt…' }));
    expect(chooser).toBe(1);

    scan.checks = 'refused';
    choose('notes.txt');
    await expect.poll(status).toMatch(/^FreeSurfer’s licence check did not accept this file\./);
    expect(input.value).toBe('');
    // The command shown after the check has focus, so the keyboard stays in the row.
    const again = page.getByRole('button', { name: 'Choose license.txt…' });
    await expect.element(again).toHaveFocus();

    scan.checks = 'loaded';
    choose('license.txt');
    await expect.poll(status).toBe('FreeSurfer licence loaded and kept in this browser.');
    const remove = page.getByRole('button', { name: 'Remove licence' });
    await expect.element(remove).toHaveFocus();
    expect(row().querySelector('a')).toBeNull();
    await userEvent.click(remove);
    await expect
      .poll(status)
      .toMatch(/^Without a licence, the cortex shows only Desikan-Killiany labels/);
    await expect.element(again).toHaveFocus();
  });

  test('a scan that is open while it is registered says that its atlases follow', async () => {
    const registering = (opened: boolean) =>
      working(
        { stage: 'registering', fraction: 0.4 },
        { stages: ['reading', 'segmenting', 'fitting', 'registering', 'building'], opened },
      );
    const { scan } = store(registering(false));
    render(Fixture, { lang: 'en', scan });
    await open();
    expect(text('.scan-note')).toBe(
      'You can close this window. Processing continues, and the scan opens when it is ready.',
    );
    scan.state = registering(true);
    await expect
      .poll(() => text('.scan-note'))
      .toBe(
        'Your scan is open. Destrieux, HCP-MMP, Julich-Brain and Schaefer follow when the registration ends.',
      );
  });

  test('the lobules of an open scan have their own step, and say why where there are none', async () => {
    const lobules = (change: Partial<NonNullable<ScanWork['lobules']>> = {}) =>
      working(
        { stage: 'lobules', fraction: null },
        {
          stages: ['reading', 'segmenting', 'fitting', 'building', 'lobules'],
          took: { reading: 1, segmenting: 9, fitting: 20, building: 4 },
          opened: true,
          lobules: { started: performance.now(), ...change },
        },
      );
    const { scan } = store(lobules());
    render(Fixture, { lang: 'en', scan });
    await open();
    const step = () => {
      const last = [...dialog().querySelectorAll<HTMLElement>('.scan-step')].at(-1)!;
      return [last.dataset.status, last.querySelector('.scan-step-name')!.textContent!.trim()];
    };
    expect(step()).toEqual(['running', 'Label the cerebellar lobules']);
    expect(text('.scan-note')).toBe('Your scan is open. Its cerebellar lobules follow.');
    expect(dialog().querySelector('.scan-caution')).toBeNull();

    scan.state = lobules({ seconds: 2, refused: 'field-of-view' });
    await expect.poll(step).toEqual(['failed', 'Label the cerebellar lobules']);
    expect(text('.scan-caution')).toBe(
      'No CerebNet lobules: the cerebellum comes within 5 mm of the edge of the scan.',
    );
  });

  test('without a licence, a scan being processed says what the cortex is', async () => {
    const { scan } = store(
      working(
        { stage: 'reading', fraction: null },
        { stages: ['reading', 'segmenting', 'building'], licensed: false, input: null },
      ),
    );
    render(Fixture, { lang: 'en', scan });
    await open();
    expect(text('.scan-caution')).toBe(
      'No FreeSurfer licence is loaded: the cortex is meshed from the labels, and no surface area is measured.',
    );
  });

  test('without WebGPU, the steps leave the fit out and say what the cortex is', async () => {
    const { scan } = store(
      working(
        { stage: 'segmenting', fraction: 0.1 },
        { stages: ['reading', 'segmenting', 'building'] },
      ),
    );
    render(Fixture, { lang: 'fr', scan });
    await open();
    expect(dialog().querySelectorAll('.scan-step')).toHaveLength(3);
    expect(text('.scan-caution')).toBe(
      'Ce navigateur n’a pas WebGPU : le cortex est maillé à partir des étiquettes, et aucune aire de surface n’est mesurée.',
    );
    // Until the worker has read the scan, nothing is known of this device or the file.
    scan.state = working({ stage: 'reading', fraction: null }, { input: null });
    await expect.poll(() => dialog().querySelector('.scan-caution')).toBeNull();
    expect(text('.scan-file')).toBe('sub-01_T1w.nii.gz');
  });

  test('a file that could not be opened is named with its reason, and put away once read', async () => {
    const { scan, counts } = store({
      status: 'error',
      error: new ScanError('series'),
      name: 'bold.nii.gz',
    });
    render(Fixture, { lang: 'en', scan });
    await open();
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'bold.nii.gz could not be opened. This file holds a series of volumes. Open one T1-weighted 3-D scan.',
      );
    // Another file can be chosen at once.
    await expect.element(page.getByRole('button', { name: 'Choose a file…' })).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => dialog().open).toBe(false);
    await expect.poll(() => counts.dismissed).toBe(1);
    expect(scan.state.status).toBe('idle');
  });

  test('takes a file dropped anywhere on the page while it is open, and only then', async () => {
    const { scan, read } = store();
    render(Fixture, { lang: 'en', scan });
    const dragged = (type: 'dragover' | 'drop', dataTransfer = fileList('beside.mgz')) => {
      const event = new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true });
      document.body.dispatchEvent(event);
      return event;
    };
    // Closed, the dialog leaves a drop to the page.
    expect(dragged('dragover').defaultPrevented).toBe(false);
    expect(dragged('drop').defaultPrevented).toBe(false);
    expect(read).toEqual([]);

    await open();
    expect(dragged('dragover').defaultPrevented).toBe(true);
    await expect.poll(() => text('.scan-drop-line')).toBe('Drop the file or folder to open it');
    // The hint ends once the file is no longer held over the page.
    await expect.poll(() => text('.scan-drop-line')).toBe('Drop a file or a folder here');
    // Text dragged over the page is not a file.
    expect(dragged('dragover', new DataTransfer()).defaultPrevented).toBe(false);
    expect(dragged('drop').defaultPrevented).toBe(true);
    expect(read).toEqual(['beside.mgz']);
  });

  test('a file dropped while a scan runs is not read, and the page does not leave for it', async () => {
    const { scan, read } = store(working({ stage: 'segmenting', fraction: 0.5 }));
    render(Fixture, { lang: 'en', scan });
    await open();
    const dataTransfer = fileList('second.nii');
    for (const type of ['dragover', 'drop'] as const) {
      const event = new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true });
      document.body.dispatchEvent(event);
      expect(event.defaultPrevented, type).toBe(true);
    }
    expect(read).toEqual([]);
    expect(scan.state.status).toBe('working');
  });

  test('a dropped folder is let go once a later file is dropped, or the dialog closed, before its walk ends', async () => {
    const { scan, read } = store();
    render(Fixture, { lang: 'en', scan, dicomTool: dicom([T1]).tool });
    await open();
    /** A folder of one volume, whose files are listed once `list` is called. */
    const slowFolder = (name: string) => {
      let list = () => {};
      const entry = {
        isFile: false,
        isDirectory: true,
        name,
        createReader() {
          let given = false;
          return {
            readEntries(done: (batch: object[]) => void) {
              if (given) return done([]);
              given = true;
              list = () =>
                done([
                  {
                    isFile: true,
                    isDirectory: false,
                    name: `${name}.nii`,
                    file: (take: (file: File) => void) =>
                      take(new File([new Uint8Array(4)], `${name}.nii`)),
                  },
                ]);
            },
          };
        },
      };
      document.body.dispatchEvent(
        Object.assign(new Event('drop', { bubbles: true, cancelable: true }), {
          dataTransfer: {
            types: ['Files'],
            files: [new File([], name)],
            items: [{ webkitGetAsEntry: () => entry }],
          },
        }),
      );
      return () => list();
    };
    const first = slowFolder('first');
    document.body.dispatchEvent(
      new DragEvent('drop', {
        dataTransfer: fileList('later.nii'),
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(read).toEqual(['later.nii']);
    first();
    const closed = slowFolder('closed');
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => dialog().open).toBe(false);
    closed();
    await open();
    const current = slowFolder('current');
    current();
    await expect.poll(() => read).toEqual(['later.nii', 'current.nii']);
  });

  test('DICOM files of one series are converted, then read as the scan', async () => {
    const { scan, read, counts } = store({
      status: 'error',
      error: new ScanError('input'),
      name: 'earlier.nii',
    });
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    const several = new DataTransfer();
    for (const name of ['IM-0001.dcm', 'IM-0002.dcm', 'IM-0003.dcm']) {
      several.items.add(new File([new Uint8Array(4)], name));
    }
    document.body.dispatchEvent(
      new DragEvent('drop', { dataTransfer: several, bubbles: true, cancelable: true }),
    );
    // The earlier failure is put away: one thing is said at a time.
    await expect.poll(() => text('.scan-drop-line [role="status"]')).toMatch(/^Reading 3 files…$/);
    expect(counts.dismissed).toBe(1);
    expect(dialog().querySelector('[role="alert"]')).toBeNull();
    expect(tool.listed.map(({ name }) => name)).toEqual([
      'IM-0001.dcm',
      'IM-0002.dcm',
      'IM-0003.dcm',
    ]);
    // The share of the files read is shown once a folder of several is, and not read out.
    const figure = () => dialog().querySelector('.scan-drop-line .scan-percent');
    expect(figure()).toBeNull();
    tool.read(0.4);
    await expect.poll(() => figure()?.textContent).toBe('40%');
    expect(figure()!.getAttribute('aria-hidden')).toBe('true');
    // A lone series needs no choice.
    tool.list.resolve();
    await expect
      .poll(() => text('.scan-drop-line [role="status"]'))
      .toBe('Converting 5 · t1_mprage_sag…');
    expect(figure()).toBeNull();
    expect(tool.converted).toEqual([T1.id]);
    expect(read).toEqual([]);
    tool.convert.resolve();
    await expect.poll(() => read).toEqual(['5_t1_mprage_sag.nii']);
    await expect.poll(() => text('.scan-drop-line')).toMatch(/^Drop a file or a folder/);
  });

  test('a dropped folder’s series are listed, and the one chosen is converted', async () => {
    const { scan, read } = store();
    const tool = dicom([LOCALIZER, T1, BOLD]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    const entry = (name: string) => ({
      isFile: true,
      isDirectory: false,
      name,
      file: (done: (file: File) => void) => done(new File([new Uint8Array(4)], name)),
    });
    const folder = (name: string, children: object[]) => ({
      isFile: false,
      isDirectory: true,
      name,
      createReader() {
        let given = false;
        return {
          readEntries(done: (batch: object[]) => void) {
            done(given ? [] : children);
            given = true;
          },
        };
      },
    });
    const session = folder('session', [
      folder('a', [entry('IM1'), entry('IM2')]),
      folder('b', [entry('IM1')]),
    ]);
    // A folder arrives as one file whose entry is a directory.
    document.body.dispatchEvent(
      Object.assign(new Event('drop', { bubbles: true, cancelable: true }), {
        dataTransfer: {
          types: ['Files'],
          files: [new File([], 'session')],
          items: [{ webkitGetAsEntry: () => session }],
        },
      }),
    );
    await expect.poll(() => text('.scan-drop-line [role="status"]')).toBe('Reading 3 files…');
    // Each file keeps its path, so that the two IM1 stay apart.
    expect(
      tool.listed.map(
        (file) => (file as File & { _webkitRelativePath: string })._webkitRelativePath,
      ),
    ).toEqual(['session/a/IM1', 'session/a/IM2', 'session/b/IM1']);
    tool.list.resolve();

    await expect.poll(() => text('.scan-series legend')).toBe('Choose the T1-weighted series');
    const rows = () =>
      [...dialog().querySelectorAll('.scan-series-row')].map((row) =>
        row.textContent.replace(/\s+/g, ' ').trim(),
      );
    expect(rows()).toEqual([
      '1 · localizer 3 files, 256 × 256',
      '5 · t1_mprage_sag 176 files, 256 × 240',
      '9 · bold_rest 1 file, 64 × 64',
    ]);
    const radios = () => [...dialog().querySelectorAll<HTMLInputElement>('.scan-series input')];
    // The series dcm2niix takes for the T1 is the one offered; the reader's choice is the one opened.
    expect(radios().map(({ checked }) => checked)).toEqual([false, true, false]);
    await expect.poll(() => document.activeElement).toBe(radios()[1]);
    await userEvent.click(radios()[2]!);
    await userEvent.click(page.getByRole('button', { name: 'Open series' }));
    await expect
      .poll(() => text('.scan-drop-line [role="status"]'))
      .toBe('Converting 9 · bold_rest…');
    expect(tool.converted).toEqual([BOLD.id]);
    tool.convert.resolve();
    await expect.poll(() => read).toEqual(['9_bold_rest.nii']);
  });

  test('a folder chosen is listed too, and the reader can go back to choose other files', async () => {
    const { scan, read } = store();
    const tool = dicom([LOCALIZER, BOLD]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    const input = dialog().querySelector<HTMLInputElement>('input[webkitdirectory]')!;
    let chooser = 0;
    input.click = () => void chooser++;
    await userEvent.click(page.getByRole('button', { name: 'Choose a folder…' }));
    expect(chooser).toBe(1);
    const choose = () => {
      const chosen = new DataTransfer();
      for (const name of ['IM1', 'IM2']) {
        const file = new File([new Uint8Array(4)], name);
        Object.defineProperty(file, 'webkitRelativePath', { value: `session/${name}` });
        chosen.items.add(file);
      }
      input.files = chosen.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    // A failure names the folder.
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    choose();
    await expect.poll(() => tool.signals.length).toBe(1);
    tool.list.reject(new ScanError('dicom'));
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'session could not be opened. dcm2niix could not convert these DICOM files.',
      );
    logged.mockRestore();
    choose();
    await expect.poll(() => tool.signals.length).toBe(2);
    tool.list.resolve();
    await expect.poll(() => text('.scan-series legend')).toBe('Choose the T1-weighted series');
    // No T1-weighted series was identified. Do not offer the localizer by default.
    expect(
      [...dialog().querySelectorAll<HTMLInputElement>('.scan-series input')].map(
        ({ checked }) => checked,
      ),
    ).toEqual([false, false]);
    await expect.element(page.getByRole('button', { name: 'Open series' })).toBeDisabled();
    await userEvent.click(page.getByRole('button', { name: 'Choose other files' }));
    await expect.poll(() => text('.scan-drop-line')).toMatch(/^Drop a file or a folder/);
    expect(tool.converted).toEqual([]);
    expect(read).toEqual([]);
  });

  test.each([[LOCALIZER], [T1, { ...T1, id: 'repeat', number: 7 }]])(
    'requires a choice when the T1 series is uncertain (%o)',
    async (...series) => {
      const { scan, read } = store();
      const tool = dicom(series);
      render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
      await open();
      const input = dialog().querySelector<HTMLInputElement>('input[accept^=".nii"]')!;
      input.files = fileList('IM1.dcm').files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await expect.poll(() => tool.signals.length).toBe(1);
      tool.list.resolve();
      const submit = page.getByRole('button', { name: 'Open series' });
      await expect.element(submit).toBeDisabled();
      expect(read).toEqual([]);
      expect(tool.converted).toEqual([]);
      await userEvent.click(page.getByRole('radio').first());
      await expect.element(submit).toBeEnabled();
      await userEvent.click(submit);
      expect(tool.converted).toEqual([series[0]!.id]);
      tool.convert.resolve();
      await expect.poll(() => read.length).toBe(1);
    },
  );

  test('files dropped while DICOM files are read are left alone, and closing the dialog stops the reading', async () => {
    const { scan, read } = store();
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    const drop = (...names: string[]) => {
      const dropped = new DataTransfer();
      for (const name of names) dropped.items.add(new File([new Uint8Array(4)], name));
      document.body.dispatchEvent(
        new DragEvent('drop', { dataTransfer: dropped, bubbles: true, cancelable: true }),
      );
    };
    drop('IM1', 'IM2');
    await expect.poll(() => tool.signals.length).toBe(1);
    drop('scan.nii.gz');
    drop('IM3', 'IM4', 'IM5');
    expect(read).toEqual([]);
    expect(tool.signals).toHaveLength(1);
    expect(text('.scan-drop-line [role="status"]')).toMatch(/^Reading 2 files…/);

    await userEvent.keyboard('{Escape}');
    await expect.poll(() => dialog().open).toBe(false);
    expect(tool.signals[0]!.aborted).toBe(true);
    await open();
    expect(text('.scan-drop-line')).toMatch(/^Drop a file or a folder/);
    expect(dialog().querySelector('[role="alert"]')).toBeNull();
  });

  test('files that hold no DICOM image are told so, and a conversion can be cancelled', async () => {
    const { scan, read } = store();
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const input = dialog().querySelector<HTMLInputElement>('input[accept^=".nii"]')!;
    const choose = (name: string) => {
      input.files = fileList(name).files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    // One file that is no NIfTI or FreeSurfer volume by its name is read as DICOM.
    choose('notes.txt');
    await expect.poll(() => text('.scan-drop-line [role="status"]')).toBe('Reading 1 file…');
    tool.read(0.6);
    await expect.poll(() => text('.scan-drop-line .scan-percent')).toBe('60%');
    tool.list.reject(new ScanError('dicomNone'));
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'notes.txt could not be opened. No DICOM image was found, and this is not a NIfTI or FreeSurfer volume.',
      );
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();

    // Cancelling stops dcm2niix and says nothing more.
    choose('IM-0001.dcm');
    await expect.poll(() => dialog().querySelector('[role="alert"]')).toBeNull();
    await expect.poll(() => tool.signals.length).toBe(2);
    // The next files start from none read.
    expect(text('.scan-drop-line [role="status"]')).toBe('Reading 1 file…');
    expect(dialog().querySelector('.scan-drop-line .scan-percent')).toBeNull();
    await userEvent.click(page.getByRole('button', { name: 'Cancel', exact: true }));
    expect(tool.signals[1]!.aborted).toBe(true);
    await expect.poll(() => text('.scan-drop-line')).toMatch(/^Drop a file or a folder/);
    expect(dialog().querySelector('[role="alert"]')).toBeNull();
    expect(read).toEqual([]);

    // A series that converts to several volumes is refused in its own words.
    choose('IM-0001.dcm');
    await expect.poll(() => tool.signals.length).toBe(3);
    tool.list.resolve();
    const again = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect.poll(() => tool.converted).toEqual([T1.id]);
    tool.convert.reject(new ScanError('dicomVolumes'));
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'IM-0001.dcm could not be opened. This series converts to several volumes. Open one T1-weighted 3-D series.',
      );
    again.mockRestore();
    // Read once, it is not said again.
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => dialog().open).toBe(false);
    await open();
    expect(dialog().querySelector('[role="alert"]')).toBeNull();
  });

  /** Chooses a folder through the dialog's folder input, each file under its path. */
  const chooseFolder = (paths: string[]) => {
    const input = dialog().querySelector<HTMLInputElement>('input[webkitdirectory]')!;
    const chosen = new DataTransfer();
    for (const path of paths) {
      const file = new File([new Uint8Array(4)], path.slice(path.lastIndexOf('/') + 1));
      Object.defineProperty(file, 'webkitRelativePath', { value: path });
      chosen.items.add(file);
    }
    input.files = chosen.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  test('a folder that holds one volume beside other files is read as that volume', async () => {
    const { scan, read, subjects } = store();
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    // A BIDS anat folder as a reader's file manager gives it: the volume, its sidecar, a hidden file.
    chooseFolder(['anat/sub-01_T1w.json', 'anat/.DS_Store', 'anat/sub-01_T1w.nii.gz']);
    await expect.poll(() => read).toEqual(['sub-01_T1w.nii.gz']);
    expect(tool.listed).toEqual([]);
    expect(subjects).toEqual([]);
  });

  test('a volume beside the AppleDouble file macOS writes for it on a FAT drive is read alone', async () => {
    const { scan, read } = store();
    render(Fixture, { lang: 'en', scan, dicomTool: dicom([T1]).tool });
    await open();
    chooseFolder(['anat/._sub-01_T1w.nii.gz', 'anat/sub-01_T1w.nii.gz']);
    await expect.poll(() => read).toEqual(['sub-01_T1w.nii.gz']);
  });

  test('a folder that holds no subject and one volume among other files, as a BIDS dataset of one T1, is read as that volume', async () => {
    const { scan, read, subjects, batches } = store();
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    chooseFolder([
      'ds/README',
      'ds/CHANGES',
      'ds/dataset_description.json',
      'ds/participants.tsv',
      'ds/sub-01/anat/sub-01_T1w.json',
      'ds/sub-01/anat/sub-01_T1w.nii.gz',
    ]);
    await expect.poll(() => read).toEqual(['sub-01_T1w.nii.gz']);
    expect(tool.listed).toEqual([]);
    expect(subjects).toEqual([]);
    expect(batches).toEqual([]);
  });

  test('a TractSeg output folder is placed on the open scan, its many volumes read as no scan', async () => {
    const { scan, read, subjects, batches, tracts, placed } = store();
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    chooseFolder([
      'tractseg_output/bundle_segmentations/AF_left.nii.gz',
      'tractseg_output/bundle_segmentations/CST_right.nii.gz',
      'tractseg_output/TOM/AF_left.nii.gz',
      'tractseg_output/TOM_trackings/AF_left.tck',
      'tractseg_output/TOM_trackings/CST_right.tck',
    ]);
    await expect
      .poll(() => tracts.map(({ name, bundles }) => ({ name, bundles })))
      .toEqual([{ name: 'tractseg_output', bundles: ['AF_left', 'CST_right'] }]);
    const status = page.getByRole('status').filter({ hasText: 'tractseg_output' });
    await expect
      .element(status)
      .toHaveTextContent('Placing the tracts of tractseg_output on your scan…');
    tracts[0]!.progress(0.4);
    await expect.poll(() => dialog().querySelector('.scan-percent')?.textContent).toBe('40%');
    // Without an open scan the folder is refused, and the chooser is back with the reason.
    placed.end(new ScanError('tractScan'));
    await expect
      .poll(() => dialog().querySelector('[role="alert"]')?.textContent)
      .toContain('Tracts are added to an open scan.');
    await expect.element(page.getByRole('button', { name: 'Choose a folder…' })).toBeVisible();
    expect([read, subjects, batches, tool.listed]).toEqual([[], [], [], []]);
  });

  test('an open scan whose lobules run takes its TractSeg folder, and no other file', async () => {
    const lobules = working(
      { stage: 'lobules', fraction: null },
      { opened: true, stages: ['reading', 'segmenting', 'building', 'lobules'] },
    );
    const { scan, read, tracts, placed } = store(lobules);
    render(Fixture, { lang: 'en', scan, dicomTool: dicom([T1]).tool });
    await open();
    await expect
      .element(page.getByRole('button', { name: 'Add a folder…' }))
      .toHaveAccessibleDescription(
        'This scan’s TractSeg output folder adds its tracts, and its NextBrain folder adds its labels.',
      );
    // A volume given meanwhile is not read: the scan is still being processed, and is told so.
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    chooseFolder(['sub-02/anat/T1w.nii.gz']);
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'sub-02 could not be opened. While your scan is processed, only its TractSeg or NextBrain folder is added. Open another scan once it is ready.',
      );
    logged.mockRestore();
    chooseFolder(['out/bundle_segmentations/AF_left.nii.gz', 'out/TOM_trackings/AF_left.tck']);
    await expect.poll(() => tracts.map(({ name }) => name)).toEqual(['out']);
    expect(read).toEqual([]);
    await expect
      .element(page.getByRole('status').filter({ hasText: 'Placing the tracts of out' }))
      .toBeVisible();
    // Its own cancel, beside the one that stops the scan's processing.
    await expect.element(page.getByRole('button', { name: 'Cancel this folder' })).toBeVisible();
    placed.end(new ScanError('tractFolder'));
    await expect
      .poll(() => dialog().querySelector('[role="alert"]')?.textContent)
      .toContain('holds none of the bundles Planum draws');
    await expect.element(page.getByRole('button', { name: 'Add a folder…' })).toBeVisible();
  });

  test('a NextBrain output folder is added to the open scan; with TractSeg results it is refused', async () => {
    const { scan, read, subjects, batches, tracts, nextbrain, placed } = store();
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    const files = ['seg.left.nii.gz', 'seg.right.nii.gz', 'lut.txt', 'SuperSynth/segmentation.mgz'];
    const folder = files.map((name) => `nb/${name}`);
    chooseFolder([...folder, 'nb/vols.left.csv', 'nb/SuperSynth/mni_deformation.mgz']);
    await expect.poll(() => nextbrain).toEqual([folder]);
    await expect
      .element(page.getByRole('status').filter({ hasText: 'nb' }))
      .toHaveTextContent('Adding the NextBrain labels of nb to your scan…');
    placed.end(new ScanError('nextbrainMatch'));
    await expect
      .poll(() => dialog().querySelector('[role="alert"]')?.textContent)
      .toContain('does not match the open scan');
    chooseFolder([
      ...folder,
      'nb/bundle_segmentations/AF_left.nii.gz',
      'nb/TOM_trackings/AF_left.tck',
    ]);
    await expect
      .poll(() => dialog().querySelector('[role="alert"]')?.textContent)
      .toContain('no TractSeg results');
    // A folder short of a file is refused before the scan is asked.
    chooseFolder(folder.filter((path) => !path.endsWith('lut.txt')));
    await expect
      .poll(() => dialog().querySelector('[role="alert"]')?.textContent)
      .toContain('This NextBrain folder has no lut.txt.');
    expect(nextbrain).toHaveLength(1);
    expect([read, subjects, batches, tracts, tool.listed]).toEqual([[], [], [], [], []]);
  });

  test('a zipped TractSeg folder is placed on the open scan, and zipped DICOM files are listed', async () => {
    const { scan, read, tracts, placed } = store();
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    const input = dialog().querySelector<HTMLInputElement>('input[accept^=".nii"]')!;
    const chooseZip = async (name: string, paths: string[]) => {
      const bytes = await zip(
        paths.map((path) => ({ name: path, bytes: new Uint8Array(4) })),
        new Date(2026, 11, 17),
      );
      const chosen = new DataTransfer();
      chosen.items.add(new File([bytes as BlobPart], name));
      input.files = chosen.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    await chooseZip('out.zip', [
      'out/bundle_segmentations/AF_left.nii.gz',
      'out/bundle_segmentations/CST_right.nii.gz',
      'out/TOM_trackings/AF_left.tck',
    ]);
    await expect
      .poll(() => tracts.map(({ name, bundles }) => ({ name, bundles })))
      .toEqual([{ name: 'out.zip', bundles: ['AF_left'] }]);
    placed.end();
    await expect.poll(() => text('.scan-drop-line')).toMatch(/^Drop a file or a folder/);
    await chooseZip('session.zip', ['session/IM1', 'session/IM2']);
    await expect.poll(() => text('.scan-drop-line [role="status"]')).toBe('Reading 2 files…');
    expect(
      tool.listed.map(
        (file) => (file as File & { _webkitRelativePath: string })._webkitRelativePath,
      ),
    ).toEqual(['session.zip/session/IM1', 'session.zip/session/IM2']);
    expect(read).toEqual([]);
  });

  test('a TractSeg folder given while a series is chosen replaces the chooser', async () => {
    const { scan, tracts } = store();
    const tool = dicom([LOCALIZER, T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    chooseFolder(['session/IM1', 'session/IM2']);
    await expect.poll(() => tool.signals.length).toBe(1);
    tool.list.resolve();
    await expect.poll(() => text('.scan-series legend')).toBe('Choose the T1-weighted series');
    chooseFolder(['out/bundle_segmentations/AF_left.nii.gz', 'out/TOM_trackings/AF_left.tck']);
    await expect.poll(() => tracts.map(({ name }) => name)).toEqual(['out']);
    await expect
      .element(page.getByRole('status').filter({ hasText: 'Placing the tracts of out' }))
      .toBeVisible();
    expect(dialog().querySelector('.scan-series')).toBeNull();
  });

  test('a volume given as the open scan ends its processing is read once that has ended', async () => {
    const lobules = working(
      { stage: 'lobules', fraction: null },
      { opened: true, stages: ['reading', 'segmenting', 'building', 'lobules'] },
    );
    const { scan, read } = store(lobules);
    render(Fixture, { lang: 'en', scan, dicomTool: dicom([T1]).tool });
    await open();
    chooseFolder(['sub-02/anat/T1w.nii.gz']);
    // The lobules end while the folder's files are unpacked.
    scan.state = { status: 'idle' };
    await expect.poll(() => read).toEqual(['T1w.nii.gz']);
    expect(dialog().querySelector('[role="alert"]')).toBeNull();
  });

  test('a scan not yet open, or a folder being measured, offers no TractSeg folder', async () => {
    const { scan } = store(working({ stage: 'segmenting', fraction: 0.2 }));
    render(Fixture, { lang: 'en', scan, dicomTool: dicom([T1]).tool });
    await open();
    expect(dialog().textContent).not.toContain('Add a folder…');
    scan.state = working({ stage: 'building', fraction: null }, { opened: true, subject: true });
    await expect.poll(() => dialog().textContent).toContain('sub-01_T1w.nii.gz');
    expect(dialog().textContent).not.toContain('Add a folder…');
  });

  test('a .hdr/.img pair is read from its header, which says what it is, and not listed as DICOM', async () => {
    const { scan, read } = store();
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    chooseFolder(['anat/T1.img', 'anat/T1.hdr']);
    await expect.poll(() => read).toEqual(['T1.hdr']);
    expect(tool.listed).toEqual([]);
  });

  test('a folder of several volumes is refused in the batch’s words, not read as one of them', async () => {
    const { scan, read, batches } = store();
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    chooseFolder(['anat/sub-01_T2w.nii.gz', 'anat/sub-01_T1w.nii.gz']);
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'anat could not be opened. Only FreeSurfer or FastSurfer subject folders are measured into one table: a T1’s figures are estimates. Choose the folders without other volumes, or open one T1 alone.',
      );
    logged.mockRestore();
    expect(batches).toEqual([]);
    expect(tool.listed).toEqual([]);
    expect(read).toEqual([]);
  });

  test('several volumes chosen together are refused in the batch’s words', async () => {
    const { scan, batches } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    const input = dialog().querySelector<HTMLInputElement>(
      'input[type="file"]:not([webkitdirectory])',
    )!;
    expect(input.multiple).toBe(true);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const chosen = new DataTransfer();
    for (const name of ['b.mgz', 'a.nii.gz', 'notes.txt'])
      chosen.items.add(new File([new Uint8Array(4)], name));
    input.files = chosen.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        '3 files could not be opened. Only FreeSurfer or FastSurfer subject folders are measured into one table: a T1’s figures are estimates. Choose the folders without other volumes, or open one T1 alone.',
      );
    logged.mockRestore();
    expect(batches).toEqual([]);
  });

  test('a folder of DICOM files without a volume is left to dcm2niix', async () => {
    const { scan, read } = store();
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    chooseFolder(['session/README', 'session/IM0001', 'session/IM0002']);
    await expect.poll(() => tool.listed.length).toBe(3);
    expect(read).toEqual([]);
  });

  test('a subject missing its surfaces is not opened as a raw T1', async () => {
    const { scan, read, subjects } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    chooseFolder(['bert/mri/orig.mgz']);
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'bert could not be opened. This FreeSurfer subject has no surf/lh.white. recon-all writes it before it ends.',
      );
    logged.mockRestore();
    expect(read).toEqual([]);
    expect(subjects).toEqual([]);
  });

  test('a FreeSurfer subject’s folder is read from its own files, and dcm2niix is not asked', async () => {
    const { scan, read, subjects } = store({ status: 'idle' }, 'none');
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    chooseFolder(['bert/mri/orig.mgz', 'bert/surf/lh.white', 'bert/surf/rh.white']);
    await expect.poll(() => subjects.length).toBe(1);
    expect(subjects[0]!.name).toBe('bert');
    expect([...subjects[0]!.files.keys()]).toEqual([
      'mri/orig.mgz',
      'surf/lh.white',
      'surf/rh.white',
    ]);
    expect(tool.listed).toEqual([]);
    expect(read).toEqual([]);
  });

  test('a subject’s folder that holds its TractSeg output opens as the subject', async () => {
    const { scan, subjects, tracts } = store({ status: 'idle' }, 'none');
    render(Fixture, { lang: 'en', scan, dicomTool: dicom([T1]).tool });
    await open();
    chooseFolder([
      'bert/mri/orig.mgz',
      'bert/surf/lh.white',
      'bert/surf/rh.white',
      'bert/tractseg_output/bundle_segmentations/AF_left.nii.gz',
      'bert/tractseg_output/TOM_trackings/AF_left.tck',
    ]);
    await expect.poll(() => subjects.map(({ name }) => name)).toEqual(['bert']);
    expect(tracts).toEqual([]);
  });

  test('a subject being read names its three steps and whose labels the planes show, with no word on a licence', async () => {
    const { scan } = store({ status: 'idle' }, 'none');
    render(Fixture, { lang: 'en', scan });
    await open();
    const grey = planes(() => new Uint8Array(N * N).fill(90));
    const colours = planes(() => new Uint8ClampedArray(N * N * 4).fill(200));
    scan.state = working(
      { stage: 'building', fraction: null },
      {
        name: 'bert',
        subject: true,
        licensed: false,
        input: null,
        stages: ['reading', 'building', 'measuring'],
        took: { reading: 0.4 },
        view: { t1: grey, labels: colours, surfaces: {} },
      },
    );
    await expect.poll(() => text('.scan-file')).toBe('bert');
    expect(
      [...dialog().querySelectorAll<HTMLElement>('.scan-step-name')].map((name) =>
        name.textContent!.trim(),
      ),
    ).toEqual(['Read the subject folder', 'Build the 3D view', 'Measure the folder']);
    expect(dialog().querySelector('.scan-foot button')).not.toBeNull();
    expect(text('.scan-key')).toContain('FreeSurfer’s labels');
    expect(text('.scan-key')).not.toContain('MindSnap');
    expect(dialog().textContent).not.toContain('No FreeSurfer licence is loaded');
    // Open, it is measured in a few seconds and cannot be cancelled.
    scan.state = {
      ...(scan.state as ScanWork),
      opened: true,
      progress: { stage: 'measuring', fraction: null },
    };
    await expect
      .poll(() => text('.scan-note'))
      .toBe('The folder is open. Its statistics and coordinate spaces follow.');
    expect(dialog().querySelector('.scan-foot button')).toBeNull();
    // A scan without a licence still says what its cortex is.
    scan.state = working({ stage: 'segmenting', fraction: 0.2 }, { licensed: false });
    await expect.poll(() => dialog().textContent).toContain('No FreeSurfer licence is loaded');
  });

  test('a subject folder that lacks a file is told which one', async () => {
    const { scan } = store({
      status: 'error',
      error: new ScanError('subjectFile', { file: 'surf/rh.sphere.reg' }),
      name: 'bert',
    });
    render(Fixture, { lang: 'en', scan });
    await open();
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'bert could not be opened. This FreeSurfer subject has no surf/rh.sphere.reg. recon-all writes it before it ends.',
      );
  });

  test('a SUBJECTS_DIR’s subjects are measured into one table, fsaverage left out', async () => {
    const { scan, subjects, batches } = store();
    const tool = dicom([T1]);
    render(Fixture, { lang: 'en', scan, dicomTool: tool.tool });
    await open();
    chooseFolder([
      'subjects/fsaverage/surf/lh.white',
      'subjects/ernie/surf/lh.white',
      'subjects/bert/surf/lh.white',
    ]);
    await expect.poll(() => batches.length).toBe(1);
    expect(batches[0]!.map(({ name }) => name)).toEqual(['bert', 'ernie']);
    expect(subjects).toEqual([]);
    expect(tool.listed).toEqual([]);
  });

  test('a SUBJECTS_DIR with a T1 beside its subjects is refused whole', async () => {
    const { scan, subjects, batches } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    chooseFolder([
      'subjects/ernie/surf/lh.white',
      'subjects/bert/surf/lh.white',
      'subjects/sub-01_T1w.nii.gz',
    ]);
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'subjects could not be opened. Only FreeSurfer or FastSurfer subject folders are measured into one table: a T1’s figures are estimates. Choose the folders without other volumes, or open one T1 alone.',
      );
    logged.mockRestore();
    expect(batches).toEqual([]);
    expect(subjects).toEqual([]);
  });

  test('a FreeSurfer volume that cannot be read is told why, in its own terms', async () => {
    const { scan } = store({ status: 'error', error: new ScanError('mghGrid'), name: 'orig.mgz' });
    render(Fixture, { lang: 'en', scan });
    await open();
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'orig.mgz could not be opened. This FreeSurfer volume states no valid orientation or voxel size, so it cannot be placed.',
      );
    scan.state = { status: 'error', error: new ScanError('mgh'), name: 'notes.mgz' };
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'notes.mgz could not be opened. This file is not a FreeSurfer MGH volume.',
      );
    await expect.element(page.getByRole('alert')).not.toHaveTextContent('dcm2niix');
  });

  test('a batch shows the queue’s figure and each scan’s state, says each scan as it begins, and cancels', async () => {
    const { scan, counts } = store(working({ stage: 'segmenting', fraction: 0.4 }));
    scan.batch = RUNNING;
    render(Fixture, { lang: 'en', scan });
    await open();
    await expect.poll(() => text('.scan-title')).toBe('Measuring your scans');
    // The single scan's planes are not shown: the batch keeps no view.
    expect(dialog().querySelector('.scan-view')).toBeNull();
    await expect
      .element(page.getByRole('progressbar', { name: 'Scans measured' }))
      .toHaveValue(0.5);
    expect(text('.batch-figure')).toBe('50% 1 of 3 scans · 2:05 elapsed');
    const rows = () =>
      [...dialog().querySelectorAll('.batch-row')].map((row) => [
        row.querySelector('.batch-name')!.textContent!.trim(),
        row.querySelector('.batch-state')!.textContent!.replace(/\s+/g, ' ').trim(),
      ]);
    expect(rows()).toEqual([
      ['bert', 'Measured · FreeSurfer 7.4.1 · Review warnings in Statistics'],
      ['ernie', 'Building the 3D view… 50%'],
      ['fred', 'Waiting'],
    ]);
    expect(dialog().querySelector('[aria-current="step"] .batch-name')!.textContent).toBe('ernie');
    expect(text('.batch-summary [role="status"]')).toBe('Scan 2 of 3: ernie');
    // Nothing is opened or downloaded while the queue runs.
    expect(dialog().querySelectorAll('.batch-open')).toHaveLength(0);
    expect(page.getByRole('button', { name: 'Download CSV' }).elements()).toEqual([]);
    await userEvent.click(page.getByRole('button', { name: 'Cancel processing' }));
    expect(counts.cancelled).toBe(1);
  });

  test('an ended batch gives its table, names why a subject was not measured, and opens a measured one', async () => {
    const { scan, read, subjects } = store();
    scan.batch = ENDED;
    render(Fixture, { lang: 'en', scan });
    await open();
    await expect.poll(() => text('.scan-title')).toBe('Measurements of your scans');
    // The batch's table is a chunk of its own, mounted after the title.
    await expect.poll(() => text('.batch-summary [role="status"]')).toBe('1 of 3 scans measured.');
    expect(
      dialog()
        .querySelector('.batch-summary [role="status"]')!
        .classList.contains('visually-hidden'),
    ).toBe(false);
    expect(text('.batch-row[data-status="failed"] .batch-state')).toBe(
      'Not measured. This subject’s volumes are not on FreeSurfer’s conformed grid, 256³ voxels of 1 mm. A subject run with -hires is not read.',
    );
    expect(text('.batch-row[data-status="cancelled"] .batch-state')).toBe('Cancelled');
    const saved: string[] = [];
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      saved.push(this.download);
    };
    try {
      await userEvent.click(page.getByRole('button', { name: 'Download CSV' }));
    } finally {
      HTMLAnchorElement.prototype.click = click;
    }
    expect(saved).toEqual(['planum-statistics-3-scans.csv']);
    await expect
      .poll(() => document.querySelector('#announcer')!.textContent)
      .toBe('Statistics downloaded as CSV');
    // Only the measured subject opens, read as a subject folder; while it is read its view is shown.
    await userEvent.click(page.getByRole('button', { name: 'Open bert' }));
    expect(subjects).toEqual([ENDED.scans[0]!.subject]);
    expect(read).toEqual([]);
    expect(dialog().querySelectorAll('.batch-open')).toHaveLength(1);
    scan.state = working(
      { stage: 'reading', fraction: null },
      { name: 'bert', input: null, subject: true, stages: ['reading', 'building', 'measuring'] },
    );
    await expect.poll(() => text('.scan-file')).toBe('bert');
    scan.state = { status: 'idle' };
    await expect.poll(() => text('.scan-title')).toBe('Measurements of your scans');
    // Choosing other files puts the table away and keeps focus in the dialog.
    await userEvent.click(page.getByRole('button', { name: 'Choose other files' }));
    expect(scan.batch).toBeNull();
    await expect.poll(() => document.activeElement?.className).toContain('scan-title');
    expect(text('.scan-title')).toBe('Open your scan');
  });

  test('closing it leaves a scan running', async () => {
    const { scan, counts } = store(working({ stage: 'segmenting', fraction: 0.5 }));
    render(Fixture, { lang: 'en', scan });
    await open();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => dialog().open).toBe(false);
    expect(counts.cancelled).toBe(0);
    expect(scan.state.status).toBe('working');
  });

  test.each([
    ['en', 'light', 1280],
    ['fr', 'dark', 390],
  ] as const)(
    'axe is clean on the chooser, a scan being processed and a batch, %s, %s, %i px',
    async (lang, theme, width) => {
      const { scan } = store(
        { status: 'error', error: new ScanError('input'), name: 'x.nii' },
        'none',
      );
      render(Fixture, { lang, scan });
      await open();
      await expectAxeCleanOnce(theme, width);
      scan.state = working(
        { stage: 'fitting', fraction: 0.1, until: 0.55, side: 'left' },
        {
          fitFailed: false,
          view: { t1: planes(() => new Uint8Array(N * N)), labels: null, surfaces: {} },
        },
      );
      await expect.poll(() => dialog().querySelector('progress')).not.toBeNull();
      await expectAxeCleanOnce(theme, width);
      scan.batch = RUNNING;
      await expect.poll(() => dialog().querySelector('.batch-list')).not.toBeNull();
      await expectAxeCleanOnce(theme, width);
      scan.state = { status: 'idle' };
      scan.batch = ENDED;
      await expect.poll(() => dialog().querySelector('.batch-open')).not.toBeNull();
      await expectAxeCleanOnce(theme, width);
    },
  );

  test('asks for a stroke’s outline only where the reader switches it on', async () => {
    withAdapter({});
    const { scan, read, lesions } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    const ask = page.getByRole('switch', { name: 'Outline an old stroke' });
    await expect.element(ask).not.toBeChecked();
    const input = dialog().querySelector<HTMLInputElement>('input[accept^=".nii"]')!;
    const give = (name: string) => {
      input.files = fileList(name).files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    give('healthy.nii');
    await userEvent.click(ask);
    await expect
      .poll(() => text('p.scan-need'))
      .toMatch(/^For a T1 scan with a chronic stroke, not a subject folder or a Planum archive\./);
    give('stroke.nii');
    expect(read).toEqual(['healthy.nii', 'stroke.nii']);
    expect(lesions).toEqual([null, 'search']);
  });

  test('without WebGPU, says that a mask file is needed for an outline', async () => {
    withAdapter(null);
    const { scan } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    await expect.poll(() => part(1).status).not.toBe('Ready');
    await userEvent.click(page.getByRole('switch', { name: 'Outline an old stroke' }));
    await expect
      .poll(() => [...dialog().querySelectorAll('p.scan-need')].at(-1)?.textContent)
      .toMatch(/This browser has no WebGPU, so no outline is suggested/);
  });

  test('shows a suggested outline at its largest sections, and gives the reader’s answer', async () => {
    const { scan, counts } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    const { work, answers } = reviewed();
    scan.state = work;
    await expect.poll(() => text('h2')).toBe('Check the lesion outline');
    expect(document.activeElement).toBe(dialog().querySelector('h2'));
    expect(text('.review-lead')).toMatch(/^SynthStroke suggests this outline\./);
    expect(text('.scan-key')!.replace(/\s/g, ' ')).toBe('Lesion outline, 6.0 cm³');
    // The first slice across the box on each axis: i 69 and j 99 count from the other end.
    const [sagittal, coronal, axial] = sliders();
    expect(sagittal![0]).toBe('Sagittal slice, left to right');
    expect(sagittal![1]).toBeGreaterThanOrEqual(255 - 69);
    expect(sagittal![1]).toBeLessThanOrEqual(255 - 60);
    expect(coronal![1]).toBe(100);
    expect(axial![1]).toBeGreaterThanOrEqual(255 - 99);
    expect(axial![1]).toBeLessThanOrEqual(255 - 80);
    // Each track is coloured across the box's slices, i and j counting from the other end.
    const coloured = [...dialog().querySelectorAll<HTMLInputElement>('input[type="range"]')].map(
      ({ style, min, max }) => {
        const share = (name: string) => Number(style.getPropertyValue(name)) * (+max - +min);
        return [share('--from') + +min, share('--to') + +min].map((at) => Math.round(at * 2) / 2);
      },
    );
    expect(coloured).toEqual([
      [255 - 69.5, 255 - 59.5],
      [99.5, 129.5],
      [255 - 99.5, 255 - 79.5],
    ]);
    const inked = () =>
      [...dialog().querySelectorAll<HTMLCanvasElement>('.scan-plane canvas:last-of-type')].map(
        (canvas) =>
          canvas
            .getContext('2d')!
            .getImageData(0, 0, canvas.width, canvas.height)
            .data.some((value, at) => at % 4 === 3 && value > 0),
      );
    expect(inked()).toEqual([true, true, true]);
    // A plane past the lesion shows no line, and the others keep theirs.
    const slider = dialog().querySelectorAll<HTMLInputElement>('input[type="range"]')[1]!;
    slider.value = '131';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    await expect.poll(inked).toEqual([true, false, true]);

    await userEvent.click(page.getByRole('button', { name: 'Continue without an outline' }));
    await userEvent.click(page.getByRole('button', { name: 'Use this outline' }));
    expect(answers).toEqual(['ignore', 'use']);
    await userEvent.click(page.getByRole('button', { name: 'Cancel processing' }));
    expect(counts.cancelled).toBe(1);
  });

  test('shows one plane at a time on a phone, the one chosen', async () => {
    await page.viewport(390, 844);
    const { scan } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    scan.state = reviewed().work;
    const drawn = () =>
      [...dialog().querySelectorAll<HTMLInputElement>('input[type="range"]')]
        .filter((slider) => slider.checkVisibility())
        .map((slider) => slider.getAttribute('aria-label'));
    await expect.poll(drawn).toEqual(['Axial slice, bottom to top']);
    await userEvent.click(page.getByRole('radio', { name: 'Coronal' }));
    await expect.poll(drawn).toEqual(['Coronal slice, back to front']);
    await page.viewport(1280, 800);
    await expect.poll(() => drawn().length).toBe(3);
    expect(page.getByRole('radio', { name: 'Coronal' }).elements()).toHaveLength(0);
  });

  test('saves the outline as a mask on the scan’s own file, for an editor', async () => {
    const saved: { name: string; blob: Blob }[] = [];
    let blob!: Blob;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((given) => {
      blob = given as Blob;
      return 'blob:outline';
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push({ name: this.download, blob });
    });
    onTestFinished(() => void vi.restoreAllMocks());
    const { scan } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    scan.state = reviewed().work;
    await userEvent.click(page.getByText('Correct the outline'));
    await userEvent.click(page.getByRole('button', { name: 'Save the outline' }));
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]!.name).toBe('sub-01_T1w-lesion.nii.gz');
    const bytes = await new Response(
      saved[0]!.blob.stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer();
    const voxels = new Uint8Array(bytes, new DataView(bytes).getFloat32(108, true));
    expect(voxels.length).toBe(N ** 3);
    expect(voxels.reduce((sum, value) => sum + value, 0)).toBe(6000);
  });

  test.each([
    ['light', 1280],
    ['dark', 390],
  ] as const)('axe: the outline’s check in the %s theme at %i px', async (theme, width) => {
    const { scan } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    scan.state = reviewed({ refused: { file: 'a.nii', problem: 'extent' } }).work;
    await expect.poll(() => text('h2')).toBe('Check the lesion outline');
    await expectAxeCleanOnce(theme, width);
  });

  test('takes a mask file in the outline’s place, and says why one cannot be used', async () => {
    const { scan } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    const { work, answers } = reviewed({ search: 'none', lesion: null });
    scan.state = work;
    await expect.poll(() => text('.review-lead')).toMatch(/^SynthStroke suggests no outline\./);
    // The middle of the brain, where there is no outline to open on.
    expect(sliders().map(([, slice]) => slice)).toEqual([255 - 128, 110, 255 - 120]);
    expect(page.getByRole('button', { name: 'Use this outline' }).elements()).toHaveLength(0);
    expect(page.getByText('Correct the outline').elements()).toHaveLength(0);
    const input = dialog().querySelector<HTMLInputElement>(
      'input[accept=".nii,.nii.gz,.gz,.mgz,.mgh"]',
    )!;
    const choose = page.getByRole('button', { name: 'Use a mask file…' });
    (choose.element() as HTMLElement).focus();
    input.files = fileList('lesion.nii.gz').files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect((answers[0] as File).name).toBe('lesion.nii.gz');
    await expect.poll(() => text('.review-note[role="status"]')).toBe('Reading lesion.nii.gz…');
    // The buttons take no answer while the file is read, and the one pressed keeps the focus.
    const ignore = page.getByRole('button', { name: 'Continue without an outline' });
    await expect.element(ignore).toHaveAttribute('aria-disabled', 'true');
    (ignore.element() as HTMLElement).click();
    expect(answers).toHaveLength(1);
    expect(document.activeElement).toBe(choose.element());

    scan.state = reviewed({
      search: 'none',
      lesion: null,
      refused: { file: 'lesion.nii.gz', problem: 'off-brain' },
    }).work;
    await expect
      .poll(() => text('[role="alert"]')?.replace(/\s+/g, ' '))
      .toBe(
        'lesion.nii.gz cannot be used. Less than half of it lies in the brain. Choose a mask drawn on this scan’s own file.',
      );
    await expect.element(ignore).not.toHaveAttribute('aria-disabled');
    const alert = dialog().querySelector('[role="alert"]');
    // The same file refused again is announced again, by an alert of its own.
    scan.state = reviewed({
      search: 'none',
      lesion: null,
      refused: { file: 'lesion.nii.gz', problem: 'off-brain' },
    }).work;
    await expect.poll(() => dialog().querySelector('[role="alert"]') === alert).toBe(false);
    expect(text('[role="alert"]')).toContain('lesion.nii.gz cannot be used.');

    scan.state = reviewed({
      search: 'none',
      lesion: { from: 'file', file: 'lesion2.nii.gz', outline: BOX },
    }).work;
    await expect
      .poll(() => text('.review-lead'))
      .toBe('The outline in lesion2.nii.gz. Check that it lies on the lesion.');
    expect(dialog().querySelector('[role="alert"]')).toBeNull();
    // SynthStroke's limits say nothing of the reader's own mask.
    expect(page.getByText('Limits of SynthStroke').elements()).toHaveLength(0);
  });

  test.each([
    ['no-webgpu', 'this browser has no WebGPU', false],
    ['download', 'could not be downloaded', true],
    ['checksum', 'did not download intact', true],
    ['failed', 'stopped on this device’s graphics', true],
    ['stopped', 'stopped responding', true],
  ] as const)(
    'says that a search that ended in %s did not run, and offers another where one can',
    async (search, reason, retried) => {
      const { scan } = store();
      render(Fixture, { lang: 'en', scan });
      await open();
      const { work, answers } = reviewed({ search, lesion: null });
      scan.state = work;
      await expect.poll(() => text('.review-lead')).toContain('The scan was not searched');
      expect(text('.review-lead')).toContain(reason);
      const again = page.getByRole('button', { name: 'Search again' });
      expect(again.elements()).toHaveLength(retried ? 1 : 0);
      if (!retried) return;
      await userEvent.click(again);
      expect(answers).toEqual(['search']);
    },
  );

  test('opens again once when the outline is ready to check', async () => {
    const { scan } = store();
    render(Fixture, { lang: 'en', scan });
    await open();
    scan.state = working(
      { stage: 'segmenting', fraction: 0.5 },
      { stages: ['reading', 'segmenting', 'outlining', 'building'] },
    );
    await expect
      .poll(() => text('.scan-foot'))
      .toContain('It opens again when the outline is ready');
    // Once the outline is answered no other check follows, and the scan opens by itself.
    scan.state = working(
      { stage: 'outlining', fraction: null },
      { stages: ['reading', 'segmenting', 'outlining', 'building'], reviewed: true },
    );
    await expect.poll(() => text('.scan-foot')).toContain('the scan opens when it is ready');
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => dialog().open).toBe(false);
    scan.state = reviewed().work;
    await expect.poll(() => dialog().open).toBe(true);
    // Closed on purpose, it stays closed while the same outline waits.
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => dialog().open).toBe(false);
    scan.state = reviewed({ refused: { file: 'a.nii', problem: 'empty' } }).work;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    expect(dialog().open).toBe(false);
  });
});
