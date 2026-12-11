import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  batchCsv,
  batchScans,
  measuredScan,
  runBatch,
  type BatchEntry,
  type BatchRoute,
  type BatchScan,
  type BatchState,
} from './batch.ts';
import type { ScanListener } from './open.ts';
import { ScanError } from './scan-error.ts';
import { STATISTICS_FILE, type ScanStatistics } from './statistics.ts';
import type { Subject } from './subject.ts';
import type { Region } from '../../types/index.ts';

/** A file as a chosen folder gives it: its path from the folder's parent. */
function placed(path: string): File {
  const file = new File([path], path.slice(path.lastIndexOf('/') + 1));
  Object.defineProperty(file, 'webkitRelativePath', { value: path });
  return file;
}
const names = (scans: readonly BatchScan[]) => scans.map(({ name }) => name);

describe('the scans among the files given', () => {
  it('are the volumes where there are several, in the order of their paths', () => {
    const files = [
      placed('study/sub-10.nii.gz'),
      placed('study/notes.txt'),
      placed('study/sub-2.mgz'),
      placed('study/sub-1.nii'),
      placed('study/sub-1.json'),
      placed('study/archive.tar.gz'),
      placed('study/orig.mgh.gz'),
    ];
    const scans = batchScans(files);
    expect(names(scans)).toEqual(['orig.mgh.gz', 'sub-1.nii', 'sub-2.mgz', 'sub-10.nii.gz']);
    expect(scans.map((scan) => 'file' in scan && scan.file)).toEqual([
      files[6],
      files[3],
      files[2],
      files[0],
    ]);
    // One volume, or none as DICOM files are, is no batch.
    expect(batchScans([placed('s/t1.nii.gz'), placed('s/IM0001')])).toEqual([]);
    expect(batchScans([placed('s/IM0001'), placed('s/IM0002')])).toEqual([]);
  });

  it('are named by their path where two share a name', () => {
    const scans = batchScans([
      placed('study/b/T1.nii.gz'),
      placed('study/a/T1.nii.gz'),
      placed('study/c/orig.mgz'),
    ]);
    expect(names(scans)).toEqual(['study/a/T1.nii.gz', 'study/b/T1.nii.gz', 'orig.mgz']);
    // The scan's own name is the one its rows carry.
    expect(scans.map((scan) => 'file' in scan && scan.file.name)).toEqual(names(scans));
  });

  it('are the subjects of a SUBJECTS_DIR, fsaverage left out, before its volumes', () => {
    const scans = batchScans([
      placed('subjects/fsaverage/surf/lh.white'),
      placed('subjects/ernie/surf/lh.white'),
      placed('subjects/ernie/mri/orig.mgz'),
      placed('subjects/bert/mri/orig.mgz'),
      placed('subjects/bert/surf/lh.white'),
    ]);
    expect(names(scans)).toEqual(['bert', 'ernie']);
    expect(scans.map((scan) => 'subject' in scan && [...scan.subject.files.keys()].sort())).toEqual(
      [
        ['mri/orig.mgz', 'surf/lh.white'],
        ['mri/orig.mgz', 'surf/lh.white'],
      ],
    );
    // Two sites' subjects of the same name are told apart by their path.
    const sites = batchScans([
      placed('data/site2/bert/surf/lh.white'),
      placed('data/site1/bert/surf/lh.white'),
    ]);
    expect(names(sites)).toEqual(['data/site1/bert', 'data/site2/bert']);
    expect(sites.map((scan) => 'subject' in scan && scan.subject.name)).toEqual(names(sites));
  });

  it('are the archive Planum saved, alone, whether or not it holds surfaces', () => {
    const meshed = ['README.txt', 'provenance.json', 'mri/orig.mgz', 'stats/planum-statistics.csv'];
    const scans = batchScans(meshed.map((path) => placed(`t1-planum.zip/t1-planum/${path}`)));
    expect(names(scans)).toEqual(['t1-planum']);
    expect(scans.map((scan) => 'subject' in scan && scan.subject.archive)).toEqual([true]);
  });

  it('are a BIDS dataset’s T1w files, named by their entities as BIDS names them, and no other', () => {
    const dataset = [
      'ds/dataset_description.json',
      'ds/participants.tsv',
      'ds/T1.nii.gz',
      'ds/sub-01/anat/sub-01_T1w.nii.gz',
      'ds/sub-01/anat/sub-01_T1w.json',
      'ds/sub-01/anat/sub-01_T2w.nii.gz',
      'ds/sub-01/func/sub-01_task-rest_bold.nii.gz',
      'ds/sub-10/anat/sub-10_T1w.nii',
      'ds/sub-02/ses-2/anat/sub-02_ses-2_acq-mprage_run-1_T1w.nii.gz',
      'ds/sub-02/ses-1/anat/sub-02_ses-1_T1w.nii.gz',
      'ds/sub-02/ses-1/anat/sub-02_ses-1_rec-norm_echo-1_part-mag_chunk-2_T1w.nii.gz',
      // Not BIDS names: an entity out of order or unknown, a suffix after T1w, a label with a hyphen.
      'ds/sub-03/anat/sub-03_run-1_acq-fast_T1w.nii.gz',
      'ds/sub-03/anat/sub-03_desc-preproc_T1w.nii.gz',
      'ds/sub-03/anat/sub-03_T1w_defaced.nii.gz',
      'ds/sub-03/anat/sub-03_acq-mp-rage_T1w.nii.gz',
      'ds/sub-03/anat/sub-03_T1w.mgz',
      // A file whose subject or session is not its folder's.
      'ds/sub-04/anat/sub-05_T1w.nii.gz',
      'ds/sub-04/ses-1/anat/sub-04_ses-2_T1w.nii.gz',
      'ds/sub-04/anat/sub-04_ses-1_T1w.nii.gz',
      'ds/sub-04/ses-1/sub-04_ses-1_T1w.nii.gz',
      // Derivatives are a dataset of their own, within this one.
      'ds/derivatives/fmriprep/dataset_description.json',
      'ds/derivatives/fmriprep/sub-01/anat/sub-01_T1w.nii.gz',
    ].map(placed);
    expect(names(batchScans(dataset))).toEqual([
      'sub-01_T1w.nii.gz',
      'sub-02_ses-1_rec-norm_echo-1_part-mag_chunk-2_T1w.nii.gz',
      'sub-02_ses-1_T1w.nii.gz',
      'sub-02_ses-2_acq-mprage_run-1_T1w.nii.gz',
      'sub-10_T1w.nii',
    ]);
    // The dataset itself, chosen or dropped, and a dataset with one T1w file.
    expect(
      names(batchScans([placed('dataset_description.json'), placed('sub-01/anat/sub-01_T1w.nii')])),
    ).toEqual(['sub-01_T1w.nii']);
  });

  it('refuses a subject’s folder without surfaces, as FastSurfer’s --seg_only writes it, naming the file', () => {
    const segmented = [
      'sub-01/mri/orig.mgz',
      'sub-01/mri/mask.mgz',
      'sub-01/mri/aparc.DKTatlas+aseg.deep.mgz',
      'sub-01/scripts/deep-seg.log',
    ].map(placed);
    expect(() => batchScans(segmented)).toThrow(
      expect.objectContaining({ code: 'subjectFile', file: 'surf/lh.white' }),
    );
    // Its mri folder chosen alone; a BIDS dataset's T1w files are measured as before.
    expect(() =>
      batchScans(segmented.slice(0, 3).map((file) => placed(file.webkitRelativePath.slice(7)))),
    ).toThrow(expect.objectContaining({ code: 'subjectFile' }));
    // Beside other volumes, its own are left out.
    const study = [placed('study/a.nii.gz'), placed('study/b.nii.gz')];
    const beside = segmented.map((file) => placed(`study/old/${file.webkitRelativePath}`));
    expect(names(batchScans([...study, ...beside]))).toEqual(['a.nii.gz', 'b.nii.gz']);
    const dataset = [
      placed('ds/dataset_description.json'),
      placed('ds/sub-01/anat/sub-01_T1w.nii.gz'),
      ...segmented.map((file) => placed(`ds/derivatives/fastsurfer/${file.webkitRelativePath}`)),
    ];
    expect(names(batchScans(dataset))).toEqual(['sub-01_T1w.nii.gz']);
  });

  it('refuses a BIDS dataset that holds no T1w file', () => {
    const t2 = [placed('ds/dataset_description.json'), placed('ds/sub-01/anat/sub-01_T2w.nii.gz')];
    expect(() => batchScans(t2)).toThrow(expect.objectContaining({ code: 'bids' }));
    expect(() => batchScans(t2)).toThrow(ScanError);
  });
});

const REGIONS = [
  {
    id: 'aseg:left:10',
    label: 'Left Thalamus',
    source_name: 'Left-Thalamus',
    source_label_id: 10,
    hemisphere: 'left',
    kind: 'structure',
    atlas: 'aseg',
    segmentation_volume_mm3: 7_412,
  },
] as Region[];
/** A built scan's files: its manifest and statistics, as the scan worker gives them. */
function built(file: string, cortex: ScanStatistics['cortex'] = 'fitted') {
  const bytes = (value: object) => new TextEncoder().encode(JSON.stringify(value)).buffer;
  // No global volume, curvature or quality measure: no row beside the structure's and the ratio's.
  const statistics = {
    input: { file },
    white_to_cortex: 1.5,
    surfaces: null,
    cortex,
    volumes: {},
    surface_measures: null,
    quality: {
      contrast: { absent: 'meshed' },
      cnr: { absent: 'scan' },
      wm_snr: { absent: 'scan' },
      euler: { absent: 'meshed' },
      defects: { absent: 'meshed' },
    },
  };
  return new Map([
    ['manifest.json', bytes({ regions: REGIONS })],
    [STATISTICS_FILE, bytes(statistics)],
    ['labels.volume', new ArrayBuffer(8)],
  ]);
}

describe('a built scan’s measurements', () => {
  it('are its Statistics sheet as CSV, and how its cortex was made', () => {
    expect(measuredScan(built('a.nii', 'no-webgpu'))).toEqual({
      cortex: 'no-webgpu',
      csv: [
        'scan,measure,atlas,hemisphere,region,source_name,source_code,value,unit',
        'a.nii,volume,aseg,left,Left Thalamus,Left-Thalamus,10,7412,mm3',
        'a.nii,white matter to cortex intensity,,,,,,1.5,ratio',
        '',
      ].join('\n'),
    });
  });
});

describe('a batch run', () => {
  afterEach(() => vi.restoreAllMocks());

  const file = (name: string): BatchScan => ({ name, file: new File([], name) });
  /** A route whose scans each wait to be settled: how many ran at once, and the listener of each. */
  function route() {
    const settle: {
      resolve: (files: Map<string, ArrayBuffer>) => void;
      reject: (e: unknown) => void;
    }[] = [];
    const listeners: ScanListener[] = [];
    let running = 0;
    let most = 0;
    const start = (listener: ScanListener, signal: AbortSignal) => {
      listeners.push(listener);
      most = Math.max(most, ++running);
      return new Promise<Map<string, ArrayBuffer>>((resolve, reject) => {
        settle.push({ resolve, reject });
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      }).finally(() => running--);
    };
    const given: BatchRoute = {
      scan: (_, listener, signal) => start(listener, signal),
      subject: (_, listener, signal) => start(listener, signal),
    };
    return { given, settle, listeners, most: () => most };
  }
  const statuses = (state: BatchState) => state.scans.map(({ status }) => status);

  it('runs one scan at a time, keeps each one’s measurements, and goes on past one that fails', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { given, settle, most } = route();
    const told: BatchState[] = [];
    const ran = runBatch(
      [file('a.nii'), file('b.nii'), file('c.nii')],
      given,
      true,
      (state) => told.push(state),
      new AbortController().signal,
    );
    await vi.waitFor(() => expect(settle).toHaveLength(1));
    expect(statuses(told.at(-1)!)).toEqual(['working', 'waiting', 'waiting']);
    settle[0]!.resolve(built('a.nii'));
    await vi.waitFor(() => expect(settle).toHaveLength(2));
    const refused = new ScanError('input');
    settle[1]!.reject(refused);
    await vi.waitFor(() => expect(settle).toHaveLength(3));
    settle[2]!.resolve(built('c.nii', 'no-licence'));
    await ran;
    expect(most()).toBe(1);
    const last = told.at(-1)!;
    expect(last).toMatchObject({ running: false, share: 1 });
    expect(statuses(last)).toEqual(['measured', 'failed', 'measured']);
    expect(last.scans[1]).toMatchObject({ name: 'b.nii', error: refused });
    expect(logged).toHaveBeenCalledWith(refused);
    expect(last.scans.map((scan) => scan.status === 'measured' && scan.cortex)).toEqual([
      'fitted',
      false,
      'no-licence',
    ]);
    // Its figure never falls.
    const shares = told.map(({ share }) => share);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
  });

  it('follows each scan’s stages: a volume’s by its fit, a subject’s read and built', async () => {
    const { given, settle, listeners } = route();
    const told: BatchState[] = [];
    const subject: Subject = { name: 'bert', files: new Map() };
    const ran = runBatch(
      [file('a.nii'), { name: 'bert', subject }],
      given,
      false,
      (state) => told.push(state),
      new AbortController().signal,
    );
    await vi.waitFor(() => expect(listeners).toHaveLength(1));
    const working = () =>
      told
        .at(-1)!
        .scans.find(
          (scan): scan is Extract<BatchEntry, { status: 'working' }> => scan.status === 'working',
        )!;
    // Without a licence nothing is fitted, wherever WebGPU is; nothing is registered, and no lobules
    // are labelled.
    listeners[0]!.onRead({
      input: { file: 'a.nii', shape: [1, 1, 1], voxel_mm: [1, 1, 1] },
      fits: true,
    });
    expect(working().stages).toEqual(['reading', 'segmenting', 'building']);
    listeners[0]!.onProgress({ stage: 'segmenting', fraction: 0.5 });
    expect(working().progress).toEqual({ stage: 'segmenting', fraction: 0.5 });
    const halfway = told.at(-1)!.share;
    expect(halfway).toBeGreaterThan(0.1);
    expect(halfway).toBeLessThan(0.5);
    settle[0]!.resolve(built('a.nii', 'no-licence'));
    await vi.waitFor(() => expect(listeners).toHaveLength(2));
    expect(working()).toMatchObject({ name: 'bert', stages: ['reading', 'building'] });
    // The first scan is whole, the second's reading counts up with time.
    expect(told.at(-1)!.share).toBeCloseTo(0.5, 3);
    // A report from a scan that has ended changes nothing.
    const before = told.length;
    listeners[0]!.onProgress({ stage: 'building', fraction: null });
    listeners[0]!.onRead({
      input: { file: 'a.nii', shape: [1, 1, 1], voxel_mm: [1, 1, 1] },
      fits: false,
    });
    expect(told).toHaveLength(before);
    settle[1]!.resolve(built('bert', 'subject'));
    await ran;
  });

  it('cancels the scan running and those after it once aborted, and keeps what was measured', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { given, settle } = route();
    const told: BatchState[] = [];
    const stop = new AbortController();
    const ran = runBatch(
      [file('a.nii'), file('b.nii'), file('c.nii')],
      given,
      true,
      (state) => told.push(state),
      stop.signal,
    );
    await vi.waitFor(() => expect(settle).toHaveLength(1));
    settle[0]!.resolve(built('a.nii'));
    await vi.waitFor(() => expect(settle).toHaveLength(2));
    stop.abort();
    await ran;
    expect(settle).toHaveLength(2);
    expect(logged).not.toHaveBeenCalled();
    const last = told.at(-1)!;
    expect(last.running).toBe(false);
    expect(statuses(last)).toEqual(['measured', 'cancelled', 'cancelled']);
    // Its figure stays where the queue stopped.
    expect(last.share).toBeLessThan(1);
    expect(last.share).toBe(Math.max(...told.map(({ share }) => share)));
  });
});

describe('a batch’s table', () => {
  const measured = (name: string, cortex: ScanStatistics['cortex']): BatchEntry => ({
    name,
    file: new File([], name),
    status: 'measured',
    ...measuredScan(built(name, cortex)),
  });
  const failed = (name: string, error: unknown): BatchEntry => ({
    name,
    file: new File([], name),
    status: 'failed',
    error,
  });
  const reason = (error: unknown) =>
    error instanceof ScanError ? `refused, ${error.code}` : 'other';

  it('puts each scan’s sheet under one header, after a row of how its cortex was made, and a row for each scan that failed, their words outside the values', () => {
    const scans = [
      measured('a.nii', 'fitted'),
      failed('b, "copy".nii', new ScanError('input')),
      { name: 'c.nii', file: new File([], 'c.nii'), status: 'cancelled' },
      measured('d.nii', 'fit-failed'),
    ] as BatchEntry[];
    expect(batchCsv(scans, reason)!.split('\n')).toEqual([
      'scan,measure,atlas,hemisphere,region,source_name,source_code,value,unit',
      'a.nii,cortex,,,,fitted,,,',
      'a.nii,volume,aseg,left,Left Thalamus,Left-Thalamus,10,7412,mm3',
      'a.nii,white matter to cortex intensity,,,,,,1.5,ratio',
      '"b, ""copy"".nii",failed,,,,"refused, input",,,',
      'd.nii,cortex,,,,fit-failed,,,',
      'd.nii,volume,aseg,left,Left Thalamus,Left-Thalamus,10,7412,mm3',
      'd.nii,white matter to cortex intensity,,,,,,1.5,ratio',
      '',
    ]);
  });

  it('is none until a scan is measured, and refuses sheets of other columns', () => {
    expect(batchCsv([failed('a.nii', new Error('x'))], reason)).toBeNull();
    const other = { ...measured('b.nii', 'fitted'), csv: 'scan,value\nb.nii,1\n' } as BatchEntry;
    expect(() => batchCsv([measured('a.nii', 'fitted'), other], reason)).toThrow(
      'b.nii’s sheet has another header',
    );
  });
});
