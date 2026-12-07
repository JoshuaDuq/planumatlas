// The scan dialog in Chromium: the chooser, a scan being processed with its planes and steps, a fit
// that failed, a file that could not be opened, and axe. The pipeline itself is core/user-scan's.
import { beforeEach, describe, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { MapFileError } from '../../lib/core/user-map/map-file-error.ts';
import { ScanError } from '../../lib/core/user-scan/scan-error.ts';
import type { ScanProgress, ScanStage } from '../../lib/core/user-scan/scan.ts';
import { VIEW_SIZE, type Planes } from '../../lib/core/user-scan/view.ts';
import type { ScanWork, UserScanState } from '../../lib/state/user-scan.svelte.ts';
import { expectAxeCleanOnce } from '../../lib/ui/a11y-test-support.ts';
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
    view: { t1: null, labels: null, surfaces: {} },
    ...change,
  };
}

function store(initial: UserScanState = { status: 'idle' }) {
  const read: string[] = [];
  const counts = { cancelled: 0, dismissed: 0, prepared: 0 };
  const scan = $state({
    state: initial,
    read: async (file: File) => void read.push(file.name),
    cancel: () => void counts.cancelled++,
    prepare: () => void counts.prepared++,
    dismiss: () => {
      counts.dismissed++;
      if (scan.state.status === 'error') scan.state = { status: 'idle' };
    },
  });
  return { scan, read, counts };
}

beforeEach(() => page.viewport(1280, 800));

const dialog = () => document.querySelector('dialog') as HTMLDialogElement;
const text = (selector: string) => dialog().querySelector(selector)?.textContent?.trim() ?? null;
async function open() {
  (document.querySelector('button') as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => dialog().open).toBe(true);
}
const fileList = (name: string) => {
  const chosen = new DataTransfer();
  chosen.items.add(new File([new Uint8Array(4)], name));
  return chosen;
};

describe('Scan dialog', () => {
  test('says what a scan takes and what stays on the device, and reads the file chosen', async () => {
    const { scan, read, counts } = store();
    render(Fixture, { lang: 'en', scan });
    expect(counts.prepared).toBe(0);
    await open();
    // The scan's code is fetched while the reader chooses a file.
    expect(counts.prepared).toBe(1);
    expect(document.activeElement).toBe(dialog().querySelector('h2'));
    expect(text('h2')).toBe('Open your scan');
    expect([...dialog().querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual([
      'Stays on this device',
      'What opens',
      'This browser',
      'Time',
      'Limits',
    ]);
    // The counts are mindsnap's own: Desikan-Killiany's regions and the aseg structures drawn.
    expect(dialog().querySelector('dd:nth-of-type(2)')!.textContent).toMatch(
      /^68 cortical regions \(Desikan-Killiany\) and 32 subcortical structures/,
    );
    // Whether TopoFit can run here is asked of the browser, and said either way.
    await expect
      .poll(() => dialog().querySelector('dd:nth-of-type(3)')!.textContent)
      .toMatch(/^Has (no )?WebGPU: /);
    await expect
      .element(page.getByRole('link', { name: /^Method and limits/ }))
      .toHaveAttribute('href', expect.stringMatching(/docs\/features\/your-scan\.html$/));

    const choose = page.getByRole('button', { name: 'Choose a file…' });
    await expect
      .element(choose)
      .toHaveAccessibleDescription(
        'One T1-weighted 3-D volume: NIfTI (.nii, .nii.gz) or FreeSurfer (.mgz, .mgh)',
      );
    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(input.accept.split(',')).toEqual(['.nii', '.nii.gz', '.gz', '.mgz', '.mgh']);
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
    await expect.poll(() => text('.scan-drop-line')).toBe('Drop the file to open it');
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
    const pixel = (layer: number, plane = 0) => {
      const canvas = dialog()
        .querySelectorAll<HTMLCanvasElement>('.scan-plane')
        [plane]!.querySelectorAll('canvas')[layer]!;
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
    await expect.poll(() => text('.scan-drop-line')).toBe('Drop the file to open it');
    // The hint ends once the file is no longer held over the page.
    await expect.poll(() => text('.scan-drop-line')).toMatch(/^Drop a file here, or/);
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

  test('a folder or several files dropped are told that a scan is one file', async () => {
    const { scan, read, counts } = store({
      status: 'error',
      error: new ScanError('input'),
      name: 'earlier.nii',
    });
    render(Fixture, { lang: 'en', scan });
    await open();
    const several = new DataTransfer();
    for (const name of ['IM-0001.dcm', 'IM-0002.dcm', 'IM-0003.dcm']) {
      several.items.add(new File([new Uint8Array(4)], name));
    }
    document.body.dispatchEvent(
      new DragEvent('drop', { dataTransfer: several, bubbles: true, cancelable: true }),
    );
    // The earlier failure is put away: one reason is said at a time.
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        '3 files were dropped. Open one file: a scan is a single NIfTI or FreeSurfer volume. dcm2niix converts a DICOM series to NIfTI.',
      );
    expect(counts.dismissed).toBe(1);

    // A folder arrives as one file whose entry is a directory.
    const folder = Object.assign(new Event('drop', { bubbles: true, cancelable: true }), {
      dataTransfer: {
        types: ['Files'],
        files: [new File([], 'DICOM')],
        items: [{ webkitGetAsEntry: () => ({ isDirectory: true }) }],
      },
    });
    document.body.dispatchEvent(folder);
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'DICOM is a folder. Open one file: a scan is a single NIfTI or FreeSurfer volume. dcm2niix converts a DICOM series to NIfTI.',
      );
    expect(read).toEqual([]);

    // One file chosen after it is read, and the refusal is put away.
    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    input.files = fileList('T1w.nii.gz').files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(read).toEqual(['T1w.nii.gz']);
    await expect.poll(() => dialog().querySelector('[role="alert"]')).toBeNull();
  });

  test('a file in another format is told what converts it to NIfTI', async () => {
    const { scan } = store({
      status: 'error',
      error: new MapFileError('notNifti'),
      name: 'IM-0001.dcm',
    });
    render(Fixture, { lang: 'en', scan });
    await open();
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'IM-0001.dcm could not be opened. This file is not a NIfTI image. dcm2niix converts a DICOM series to NIfTI.',
      );
    // A NIfTI file that fails for another reason is not told to convert.
    scan.state = { status: 'error', error: new MapFileError('nifti2'), name: 'T1.nii' };
    await expect.element(page.getByRole('alert')).not.toHaveTextContent('dcm2niix');
  });

  test('a FreeSurfer volume that cannot be read is told why, in its own terms', async () => {
    const { scan } = store({ status: 'error', error: new ScanError('mghGrid'), name: 'orig.mgz' });
    render(Fixture, { lang: 'en', scan });
    await open();
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'orig.mgz could not be opened. This FreeSurfer volume states no orientation (its goodRASFlag is 0), so it cannot be placed.',
      );
    scan.state = { status: 'error', error: new ScanError('mgh'), name: 'notes.mgz' };
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'notes.mgz could not be opened. This file is not a FreeSurfer MGH volume.',
      );
    await expect.element(page.getByRole('alert')).not.toHaveTextContent('dcm2niix');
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
    'axe is clean on the chooser and on a scan being processed, %s, %s, %i px',
    async (lang, theme, width) => {
      const { scan } = store({ status: 'error', error: new ScanError('input'), name: 'x.nii' });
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
    },
  );
});
