// The Statistics sheet in Chromium: what it shows with and without registration, the CSV and axe.
// The tables' content is core/panels/statistics.test.ts's.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { SCAN_ANATOMY, serveLocalAnatomy } from '../../lib/core/assets/local-anatomy.ts';
import { describeRegion } from '../../lib/core/user-scan/mindsnap.ts';
import type { ScanStatistics } from '../../lib/core/user-scan/statistics.ts';
import type { Region } from '../../lib/types/index.ts';
import { expectAxeCleanOnce } from '../../lib/ui/a11y-test-support.ts';
import '../../app/layout.css';
import Fixture from './statistics-test-support.svelte';

const regions = [
  { ...describeRegion(10), segmentation_volume_mm3: 7412 },
  { ...describeRegion(16), segmentation_volume_mm3: 20_586 },
  { ...describeRegion(2028), surface_area_mm2: 4321 },
];
const registered: ScanStatistics = {
  schema_version: 1,
  input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1] },
  white_to_cortex: 1.5,
  cortex: 'fitted',
  seconds: { segmentation: 31, surfaces: 7, registration: 131, building: 12 },
  surfaces: {
    left: { white_mm2: 80_000, pial_mm2: 190_000, vertices: 245_762 },
    right: { white_mm2: 81_000, pial_mm2: 191_000, vertices: 245_762 },
  },
  unparcelled: { left: 0.05, right: 0.06 },
  thickness: { hemispheres: { left: 2.49, right: 2.5 }, regions: {} },
  registration: {
    left: { distance_error_percent: 18.5, folds: 0 },
    right: { distance_error_percent: 18.0, folds: 0 },
  },
  volumes: {
    BrainSegVolNotVent: 1_181_641,
    lhCortexVol: 262_892.8,
    rhCortexVol: 261_848.3,
    CortexVol: 524_741,
    CerebralWhiteMatterVol: 466_968,
    TotalGrayVol: 689_945,
  },
  gray_volumes: null,
  quality: {
    contrast: { hemispheres: { left: 21.5, right: 20.25 }, regions: {} },
    cnr: { absent: 'scan' },
    wm_snr: { absent: 'scan' },
    euler: { absent: 'template' },
    defects: { absent: 'template' },
  },
  surface_measures: null,
};
// A fold on the right, which no test scan left.
const folded: ScanStatistics = {
  ...registered,
  registration: { ...registered.registration!, right: { distance_error_percent: 18, folds: 1 } },
};
const unregistered: ScanStatistics = {
  ...registered,
  cortex: 'no-webgpu',
  surfaces: null,
  thickness: null,
  registration: null,
  volumes: { BrainSegVolNotVent: 1_181_641, CerebralWhiteMatterVol: 466_968 },
  quality: {
    contrast: { absent: 'meshed' },
    cnr: { absent: 'scan' },
    wm_snr: { absent: 'scan' },
    euler: { absent: 'meshed' },
    defects: { absent: 'meshed' },
  },
};
// A fit whose left pial surface the labels mostly leave without a parcel, on 2 mm voxels of another contrast.
// The scan's own record: 60,000 of the left hemisphere's 190,000 mm² took no parcel.
const coarse: ScanStatistics = {
  ...folded,
  unparcelled: { left: 60_000 / 190_000, right: 0.06 },
  input: { ...folded.input, shape: [88, 128, 128], voxel_mm: [2, 2, 2] },
  white_to_cortex: 0.82,
};
// FreeSurfer's quality measures of a subject folder that lacks one file.
const quality: NonNullable<ScanStatistics['quality']> = {
  contrast: { hemispheres: { left: 19.1, right: 18.65 }, regions: {} },
  cnr: {
    left: { gray_white: 1.892, gray_csf: 0.838 },
    right: { gray_white: 1.832, gray_csf: 0.886 },
  },
  wm_snr: { snr: 21.448, mean: 102.861, sd: 4.796, voxels: 51_816 },
  euler: { left: -30, right: -32 },
  defects: { missing: 'surf/rh.defect_labels' },
};
// A FreeSurfer 8.2 subject folder, with coarse voxels and FreeSurfer's quality measures.
const subject: ScanStatistics = {
  ...coarse,
  input: { ...coarse.input, file: 'bert', freesurfer: '8.2.0' },
  cortex: 'subject',
  seconds: { segmentation: null, surfaces: null, registration: null, building: 6 },
  registration: null,
  volumes: { ...coarse.volumes, EstimatedTotalIntraCranialVol: 1_654_070.7 },
  quality,
};
const props = (statistics: ScanStatistics, lang: 'en' | 'fr' = 'en') => ({
  lang,
  regions,
  statistics,
  atlas: 'desikan',
});

beforeEach(() => page.viewport(1280, 800));

const dialog = () => document.querySelector('dialog') as HTMLDialogElement;
const headings = () => [...dialog().querySelectorAll('h3, h4')].map((h) => h.textContent);
async function open() {
  (document.querySelector('button') as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => dialog().open).toBe(true);
}

/** Serves a scan of one labelled voxel, on a 2-voxel grid, as the open anatomy. */
async function serveScan() {
  const text = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).buffer;
  // One labelled voxel of a 2-voxel grid.
  const gzipped = (bytes: BlobPart) =>
    new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')));
  serveLocalAnatomy(
    { id: SCAN_ANATOMY, display_name: 'Your scan', label: 'Your scan', individual: true },
    new URL('models/your-scan/', location.href),
    new Map([
      ['statistics.json', text(unregistered)],
      ['manifest.json', text({ anatomy: { reconstruction: 'Test labels' }, regions })],
      ['provenance.json', text({ schema_version: 1, made_by: 'Test labels' })],
      ['tissue-labels.json', text({ schema_version: 1, atlases: {} })],
      ['aseg.volume', await gzipped(Uint16Array.of(17)).arrayBuffer()],
      // The T1 on the whole grid.
      ['mri.volume', await gzipped(new Uint8Array(8).fill(144)).arrayBuffer()],
      [
        'volumes.json',
        text({
          grid_to_scanner_ras_mm: [
            [-1, 0, 0, 1],
            [0, 0, 1, -1],
            [0, -1, 0, 1],
            [0, 0, 0, 1],
          ],
          segmentation: {
            shape: [1, 1, 1],
            crop_corner_voxel: [1, 0, 1],
            source_shape: [2, 2, 2],
          },
        }),
      ],
    ]),
  );
}

describe('Statistics sheet', () => {
  test('with registration, it shows the surfaces and the scan’s own checks', async () => {
    render(Fixture, props(registered));
    await open();
    expect(headings()).toEqual([
      'Processing',
      'Registration',
      'Measurements',
      'Brain volumes',
      'Cortical surfaces',
      'Subcortical structures',
      'Midline structures',
      'Quality measures',
    ]);
    expect(document.activeElement).toBe(dialog().querySelector('h2'));
    // A T1's figures are estimates, and the sheet says so first.
    expect(dialog().querySelector('.statistics-lead')!.textContent).toBe(
      'Estimates from your T1, made in this browser and not for diagnosis. Unoutlined lesions are labelled as normal tissue or omitted.',
    );
    expect(dialog().querySelector('.statistics-warning')).toBeNull();
    // Its estimates leave in no table: the archive alone, with its labels and surfaces.
    expect(
      [...dialog().querySelectorAll('.statistics-actions button')].map((b) => b.textContent.trim()),
    ).toEqual(['Download labels and surfaces (ZIP)']);
    expect(dialog().querySelector('summary')!.textContent).toBe('Desikan-Killiany regions (1)');
    expect(dialog().querySelector('.statistics-regions .statistics-note')).toBeNull();
    expect(dialog().querySelector('.statistics-after')!.textContent!.trim()).toBe(
      'As in FreeSurfer 8.2’s aseg.stats, computed on MindSnap’s labels and TopoFit’s surfaces. Only some of its measures are given for a T1.',
    );
    // Under the midline structures: which volumes they are.
    const midline = [...dialog().querySelectorAll('h4')].find(
      (h) => h.textContent === 'Midline structures',
    )!;
    expect(midline.nextElementSibling!.nextElementSibling!.textContent).toMatch(
      /^Voxel counts at 1\u202fmm³, without the partial-volume correction of aseg\.stats’ Volume_mm3\. The accumbens and the hippocampus are usually smaller than .* Do not read asymmetry from them\.$/,
    );
  });

  test('around an outlined lesion the volumes are said to come from the labels alone', async () => {
    render(
      Fixture,
      props({
        ...registered,
        lesion: {
          from: 'suggestion',
          volumes_mm3: { left: 1200, right: 0 },
          filled: true,
          mirrored_in_lesion: 0,
        },
      }),
    );
    await open();
    expect(dialog().querySelector('.statistics-after')!.textContent!.trim()).toBe(
      'As in FreeSurfer 8.2’s aseg.stats, computed on MindSnap’s labels. Only some of its measures are given for a T1.',
    );
  });

  test('a registration past the test scans is said before the measurements', async () => {
    render(Fixture, props(folded));
    await open();
    const warning = page.getByText(
      'The cortex registration left more distance error or folds than expected.',
      {
        exact: false,
      },
    );
    await expect.element(warning).toBeVisible();
    expect(
      warning.element().compareDocumentPosition(dialog().querySelector('h3')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test('another contrast, surfaces the labels disagree with, and coarse voxels are said before the measurements', async () => {
    render(Fixture, props(coarse));
    await open();
    const warnings = [...dialog().querySelectorAll('.statistics-warning')].map(
      (p) => p.textContent,
    );
    // After the fold the registration left.
    expect(warnings).toHaveLength(4);
    expect(warnings[1]).toMatch(/^White matter reads 0\.82 times as bright as the cortex/);
    expect(warnings[2]).toMatch(
      /^No Desikan-Killiany parcel was found on 31\.6% of the left pial surface\. /,
    );
    expect(warnings[3]).toMatch(/^Voxels over 1\.5 mm are coarse for this method/);
    expect(
      dialog()
        .querySelectorAll('.statistics-warning')[3]!
        .compareDocumentPosition(dialog().querySelector('h3')!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test('without fitted surfaces, the sections that did not run and the region areas are absent', async () => {
    render(Fixture, props(unregistered));
    await open();
    expect(headings()).toEqual([
      'Processing',
      'Measurements',
      'Brain volumes',
      'Subcortical structures',
      'Midline structures',
      'Quality measures',
    ]);
    expect(dialog().querySelector('details')).toBeNull();
    // Its volumes are measured on the labels alone.
    expect(dialog().querySelector('.statistics-after')!.textContent!.trim()).toBe(
      'As in FreeSurfer 8.2’s aseg.stats, computed on MindSnap’s labels. Only some of its measures are given for a T1.',
    );
  });

  test('a subject folder’s CerebNet lobules follow the aseg structures, under their family', async () => {
    const cerebellum = { en: 'Cerebellum', fr: 'Cervelet' };
    const lobule = (side: Region['hemisphere'], code: number, en: string, volume: number) =>
      ({
        id: `subregions:${side}:${code}`,
        label: en,
        atlas: 'subregions',
        hemisphere: side,
        source_label_id: code,
        kind: 'structure',
        display_names: { en, fr: en },
        system_names: cerebellum,
        family_names: cerebellum,
        segmentation_volume_mm3: volume,
      }) as Region;
    render(Fixture, {
      ...props(unregistered),
      regions: [
        ...regions,
        lobule('left', 603, 'Lobule V', 64),
        lobule('right', 604, 'Lobule V', 70),
        lobule('midline', 606, 'Vermis VI (declive)', 50),
      ],
    });
    await open();
    expect(headings()).toEqual([
      'Processing',
      'Measurements',
      'Brain volumes',
      'Subcortical structures',
      'Midline structures',
      'Cerebellum',
      'Quality measures',
    ]);
    const rows = (table: Element) =>
      [...table.querySelectorAll('tbody tr')].map((row) =>
        [...row.children].map((cell) => cell.textContent!.replace(/\s+/gu, ' ').trim()),
      );
    const tables = [...dialog().querySelectorAll('table')].slice(-2);
    expect(tables.map(rows)).toEqual([
      [['Lobule V', '64 mm³', '70 mm³']],
      [['Vermis VI (declive)', '50 mm³']],
    ]);
  });

  test('Download CSV saves a subject folder’s every measurement and says so', async () => {
    render(Fixture, props(subject));
    await open();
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
    // The folder's surfaces go in the archive, and the control says so.
    expect(
      [...dialog().querySelectorAll('.statistics-actions button')].map((b) => b.textContent.trim()),
    ).toEqual(['Download CSV', 'Download labels and surfaces (ZIP)']);
    // The sheet names the folder it measured, and its CSV is named after it.
    expect(dialog().querySelector('.statistics-file')!.textContent).toBe('bert');
    expect(saved).toEqual(['bert-planum-statistics.csv']);
    await expect
      .poll(() => document.querySelector('[role="status"]')!.textContent)
      .toBe('Statistics downloaded as CSV');
  });

  test('a failed ZIP shows an error and leaves the download available', async () => {
    serveLocalAnatomy(
      { id: SCAN_ANATOMY, display_name: 'Your scan', label: 'Your scan', individual: true },
      new URL('models/your-scan/', location.href),
      new Map(),
    );
    render(Fixture, props(unregistered));
    await open();
    const download = page.getByRole('button', { name: 'Download labels (ZIP)' });
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await userEvent.click(download);
      await expect
        .element(page.getByRole('alert'))
        .toHaveTextContent('The ZIP could not be created. Try again or reopen the scan.');
      await expect.element(download).toBeEnabled();
      expect(logged).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'The scan has no file volumes.json' }),
      );
    } finally {
      logged.mockRestore();
    }
  });

  test('Download labels saves the open scan’s files as a ZIP archive and says so', async () => {
    await serveScan();
    render(Fixture, props(unregistered));
    await open();
    const saved: { name: string; bytes: Promise<ArrayBuffer> }[] = [];
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      saved.push({
        name: this.download,
        bytes: fetch(this.href).then((file) => file.arrayBuffer()),
      });
    };
    try {
      await userEvent.click(page.getByRole('button', { name: 'Download labels (ZIP)' }));
      await expect.poll(() => saved.map(({ name }) => name)).toEqual(['sub-01_T1w-planum.zip']);
    } finally {
      HTMLAnchorElement.prototype.click = click;
    }
    const archive = new Uint8Array(await saved[0]!.bytes);
    expect([...archive.subarray(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
    for (const file of ['provenance.json', 'mri/orig.mgz', 'mri/aparc+aseg.mindsnap.nii.gz'])
      expect(new TextDecoder('latin1').decode(archive)).toContain(`sub-01_T1w-planum/${file}`);
    await expect
      .poll(() => document.querySelector('[role="status"]')!.textContent)
      .toBe('Files downloaded as a ZIP archive');
  });

  test('while the ZIP is written its button says so and is held; closing the sheet does not stop it', async () => {
    await serveScan();
    // The worker is given its job once the test says so.
    const BrowserWorker = Worker;
    let start!: () => void;
    const started = new Promise<void>((resolve) => (start = resolve));
    const made: Worker[] = [];
    vi.stubGlobal(
      'Worker',
      class extends BrowserWorker {
        constructor(url: URL, options: WorkerOptions) {
          super(url, options);
          made.push(this);
          vi.spyOn(this as Worker, 'terminate');
        }
        override postMessage(job: unknown) {
          void started.then(() => super.postMessage(job));
        }
      },
    );
    const saved: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download);
    });
    try {
      render(Fixture, props(unregistered));
      await open();
      await userEvent.click(page.getByRole('button', { name: 'Download labels (ZIP)' }));
      const button = page.getByRole('button', { name: 'Preparing ZIP…' });
      await expect.element(button).toBeDisabled();
      await expect.element(button).toHaveAttribute('aria-busy', 'true');
      await userEvent.keyboard('{Escape}');
      await expect.poll(() => dialog().open).toBe(false);
      expect(saved).toEqual([]);
      start();
      await expect.poll(() => saved).toEqual(['sub-01_T1w-planum.zip']);
      await expect
        .poll(() => document.querySelector('[role="status"]')!.textContent)
        .toBe('Files downloaded as a ZIP archive');
      expect(made).toHaveLength(1);
      expect(made[0]!.terminate).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });

  test('a FreeSurfer subject offers its archive, and shows no caution', async () => {
    render(Fixture, props(subject));
    await open();
    expect(headings()[0]).toBe('Source');
    expect(dialog().querySelector('.statistics-facts')!.textContent).toContain('FreeSurfer 8.2.0');
    expect(dialog().querySelector('.statistics-intro a')?.textContent).toContain(
      'Method and limits',
    );
    // A folder's figures are measured from its files.
    expect(dialog().querySelector('.statistics-lead')!.textContent).toBe(
      'Measured in this browser from the subject folder. Not for diagnosis.',
    );
    expect(
      [...dialog().querySelectorAll('.statistics-actions button')].map((b) => b.textContent.trim()),
    ).toEqual(['Download CSV', 'Download labels and surfaces (ZIP)']);
    expect(dialog().querySelector('.statistics-actions + .statistics-note')!.textContent).toBe(
      'The ZIP includes the MRI, labels, surfaces, thickness and available atlases. Review the MRI and file names for identifying information before sharing.',
    );
    // Its volumes are FreeSurfer's own computation on its own files, with the intracranial volume.
    expect(dialog().textContent).toContain(
      'As in FreeSurfer 8.2’s aseg.stats, computed from the folder’s labels and surfaces.',
    );
    expect(dialog().textContent).toContain('EstimatedTotalIntraCranialVol');
    expect(dialog().querySelector('.statistics-warning')).toBeNull();
    expect(dialog().textContent).toContain('White and pial surfaces from the subject folder');
    expect(headings()).not.toContain('Registration');
    // Last, its quality measures: each over FreeSurfer's file or tool, the SNR apart, and the file it lacks.
    expect(headings().at(-1)).toBe('Quality measures');
    const table =
      dialog().querySelectorAll('table')[dialog().querySelectorAll('table').length - 1]!;
    expect(
      [...table.querySelectorAll('tbody tr')].map((row) =>
        [...row.querySelectorAll('th, td')].map((cell) => cell.textContent.trim()),
      ),
    ).toEqual([
      ['Grey–white contrast pctsurfcon', '19.10%', '18.65%'],
      ['Grey/white CNR mri_cnr', '1.89', '1.83'],
      ['Grey/CSF CNR mri_cnr', '0.84', '0.89'],
      ['Euler number orig.nofix', '−30', '−32'],
    ]);
    const snr = [...dialog().querySelectorAll('.statistics-facts')].at(-1)!;
    expect(snr.querySelector('dt')!.textContent).toBe('White-matter SNRwm-anat-snr');
    expect(snr.querySelector('dd')!.textContent).toBe('21.45');
    expect(dialog().textContent).toContain(
      'Topological defects: the folder has no surf/rh.defect_labels.',
    );
  });

  test('a scan read back from an archive says so above the sheet', async () => {
    render(Fixture, { ...props(registered), archive: 'sub-01_T1w-planum' });
    await open();
    expect(dialog().querySelector('.statistics-note')!.textContent).toBe(
      'Read back from the archive sub-01_T1w-planum, which Planum saved. The times are those of the run that made it, but for building the 3D view.',
    );
    // The archive's own statistics: its fit and registration, with their checks.
    expect(headings()).toContain('Registration');
  });

  test.each([
    ['en', 'light', 1280],
    ['fr', 'dark', 390],
  ] as const)('axe is clean with the sheet open, %s, %s, %i px', async (lang, theme, width) => {
    render(
      Fixture,
      props(
        {
          ...coarse,
          quality: { ...quality, cnr: { absent: 'scan' }, euler: { absent: 'template' } },
        },
        lang,
      ),
    );
    await open();
    (dialog().querySelector('details') as HTMLDetailsElement).open = true;
    await expectAxeCleanOnce(theme, width);
  });
});
