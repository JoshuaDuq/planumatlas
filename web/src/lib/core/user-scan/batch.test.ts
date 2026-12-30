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
import type { LesionReview } from './lesion/review.ts';
import type { ScanListener } from './open.ts';
import { ScanError } from './scan-error.ts';
import { STATISTICS_FILE, type ScanStatistics } from './statistics.ts';
import { readSubjectFiles, type Subject } from './subject.ts';
import type { Region } from '../../types/index.ts';

/** A file as a chosen folder gives it: its path from the folder's parent. */
function placed(path: string): File {
  const file = new File([path], path.slice(path.lastIndexOf('/') + 1));
  Object.defineProperty(file, 'webkitRelativePath', { value: path });
  return file;
}
const names = (scans: readonly BatchScan[]) => scans.map(({ name }) => name);

describe('the scans among the files given', () => {
  it('are the subjects of a SUBJECTS_DIR, fsaverage left out, in the order of their paths', () => {
    const scans = batchScans([
      placed('subjects/fsaverage/surf/lh.white'),
      placed('subjects/ernie/surf/lh.white'),
      placed('subjects/ernie/mri/orig.mgz'),
      placed('subjects/bert/mri/orig.mgz'),
      placed('subjects/bert/surf/lh.white'),
    ]);
    expect(names(scans)).toEqual(['bert', 'ernie']);
    expect(scans.map((scan) => [...scan.subject.files.keys()].sort())).toEqual([
      ['mri/orig.mgz', 'surf/lh.white'],
      ['mri/orig.mgz', 'surf/lh.white'],
    ]);
    // Two sites' subjects of the same name are told apart by their path.
    const sites = batchScans([
      placed('data/site2/bert/surf/lh.white'),
      placed('data/site1/bert/surf/lh.white'),
    ]);
    expect(names(sites)).toEqual(['data/site1/bert', 'data/site2/bert']);
    expect(sites.map((scan) => scan.subject.name)).toEqual(names(sites));
  });

  it('refuses overlapping paths before files from two subjects can be combined', () => {
    const white = 'bert/surf/lh.white';
    const volume = 'bert/mri/orig.mgz';
    for (const path of [white, volume]) {
      expect(() => batchScans([placed(white), placed(volume), placed(path)])).toThrow(
        expect.objectContaining({ code: 'subjectDuplicate', file: path }),
      );
    }
  });

  it('are the archive Planum saved, alone, whether or not it holds surfaces', () => {
    const meshed = ['README.txt', 'provenance.json', 'mri/orig.mgz', 'stats/planum-statistics.csv'];
    const scans = batchScans(meshed.map((path) => placed(`t1-planum.zip/t1-planum/${path}`)));
    expect(names(scans)).toEqual(['t1-planum']);
    expect(scans.map((scan) => scan.subject.archive)).toEqual([true]);
  });

  it('refuses several T1s, or a T1 beside even one subject', () => {
    const refused = expect.objectContaining({ code: 'batchVolumes' });
    expect(() => batchScans([placed('study/a.nii.gz'), placed('study/b.mgz')])).toThrow(refused);
    // A BIDS dataset's T1w files.
    const dataset = [
      'ds/dataset_description.json',
      'ds/sub-01/anat/sub-01_T1w.nii.gz',
      'ds/sub-02/anat/sub-02_T1w.nii.gz',
    ].map(placed);
    expect(() => batchScans(dataset)).toThrow(refused);
    const subjects = [
      placed('subjects/bert/surf/lh.white'),
      placed('subjects/ernie/surf/lh.white'),
    ];
    expect(() => batchScans([...subjects, placed('subjects/sub-01_T1w.nii.gz')])).toThrow(refused);
    expect(() => batchScans([subjects[0]!, placed('subjects/t1.nii.gz')])).toThrow(refused);
    expect(batchScans([placed('s/t1.nii.gz'), placed('s/IM0001')])).toEqual([]);
    expect(batchScans([placed('s/IM0001'), placed('s/IM0002')])).toEqual([]);
  });

  it('keeps incomplete subjects in the cohort and names the missing surface', async () => {
    const own = [
      'subjects/bert/surf/lh.white',
      'subjects/bert/mri/orig.mgz',
      'subjects/bert/mri/T1.mgz',
      'subjects/fsaverage/surf/lh.white',
      'subjects/fsaverage/mri/brain.mgz',
      'subjects/seg/mri/orig.mgz',
      'subjects/seg/mri/aseg.mgz',
    ].map(placed);
    const scans = batchScans(own);
    expect(names(scans)).toEqual(['bert', 'seg']);
    await expect(readSubjectFiles(scans[1]!.subject)).rejects.toMatchObject({
      code: 'subjectFile',
      file: 'surf/lh.white',
    });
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
    // Its mri folder chosen alone.
    expect(() =>
      batchScans(segmented.slice(0, 3).map((file) => placed(file.webkitRelativePath.slice(7)))),
    ).toThrow(expect.objectContaining({ code: 'subjectFile' }));
    // A separate raw volume cannot be mixed into this selection either.
    const beside = segmented.map((file) => placed(`study/old/${file.webkitRelativePath}`));
    expect(() => batchScans([placed('study/a.nii.gz'), ...beside])).toThrow(
      expect.objectContaining({ code: 'batchVolumes' }),
    );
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
function built(file: string, cortex: ScanStatistics['cortex'] = 'subject') {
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
      software: null,
      review: false,
      csv: [
        'scan,measure,atlas,hemisphere,region,source_name,source_code,value,unit',
        'a.nii,volume,aseg,left,Left Thalamus,Left-Thalamus,10,7412,mm3',
        'a.nii,white matter to cortex intensity,,,,,,1.5,ratio',
        '',
      ].join('\n'),
    });
  });

  it('identifies FastSurfer even when the folder also has a FreeSurfer stamp', () => {
    const files = built('bert');
    const json = (value: object) => new TextEncoder().encode(JSON.stringify(value)).buffer;
    const statistics = JSON.parse(new TextDecoder().decode(files.get(STATISTICS_FILE)));
    statistics.input = { file: 'bert', freesurfer: '7.4.1', fastsurfer: true };
    files.set(STATISTICS_FILE, json(statistics));
    files.set('manifest.json', json({ regions: REGIONS, scan_statistics: { review: true } }));
    expect(measuredScan(files)).toMatchObject({ software: 'FastSurfer', review: true });
    delete statistics.input.fastsurfer;
    files.set(STATISTICS_FILE, json(statistics));
    expect(measuredScan(files).software).toBe('FreeSurfer 7.4.1');
  });
});

describe('a batch run', () => {
  afterEach(() => vi.restoreAllMocks());

  const folder = (name: string): BatchScan => ({ name, subject: { name, files: new Map() } });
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
    const given: BatchRoute = (_, listener, signal) => start(listener, signal);
    return { given, settle, listeners, most: () => most };
  }
  const statuses = (state: BatchState) => state.scans.map(({ status }) => status);

  it('runs one subject at a time, keeps each one’s measurements, and goes on past one that fails', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { given, settle, most } = route();
    const told: BatchState[] = [];
    const ran = runBatch(
      [folder('a'), folder('b'), folder('c')],
      given,
      (state) => told.push(state),
      new AbortController().signal,
    );
    await vi.waitFor(() => expect(settle).toHaveLength(1));
    expect(statuses(told.at(-1)!)).toEqual(['working', 'waiting', 'waiting']);
    settle[0]!.resolve(built('a'));
    await vi.waitFor(() => expect(settle).toHaveLength(2));
    const refused = new ScanError('subjectGrid');
    settle[1]!.reject(refused);
    await vi.waitFor(() => expect(settle).toHaveLength(3));
    settle[2]!.resolve(built('c'));
    await ran;
    expect(most()).toBe(1);
    const last = told.at(-1)!;
    expect(last).toMatchObject({ running: false, share: 1 });
    expect(statuses(last)).toEqual(['measured', 'failed', 'measured']);
    expect(last.scans[1]).toMatchObject({ name: 'b', error: refused });
    expect(logged).toHaveBeenCalledWith(refused);
    expect(last.scans.map((scan) => scan.status === 'measured' && scan.cortex)).toEqual([
      'subject',
      false,
      'subject',
    ]);
    // Its figure never falls.
    const shares = told.map(({ share }) => share);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
  });

  it('follows each subject’s stages, read and built', async () => {
    const { given, settle, listeners } = route();
    const told: BatchState[] = [];
    const ran = runBatch(
      [folder('bert'), folder('ernie')],
      given,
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
    // A folder is measured as it is built.
    expect(working()).toMatchObject({ name: 'bert', stages: ['reading', 'building'] });
    listeners[0]!.onProgress({ stage: 'building', fraction: 0.5 });
    expect(working().progress).toEqual({ stage: 'building', fraction: 0.5 });
    const halfway = told.at(-1)!.share;
    expect(halfway).toBeGreaterThan(0.1);
    expect(halfway).toBeLessThan(0.5);
    settle[0]!.resolve(built('bert'));
    await vi.waitFor(() => expect(listeners).toHaveLength(2));
    expect(working()).toMatchObject({ name: 'ernie', stages: ['reading', 'building'] });
    // The first subject is whole, the second's reading counts up with time.
    expect(told.at(-1)!.share).toBeCloseTo(0.5, 3);
    // A report from a subject that has ended changes nothing.
    const before = told.length;
    listeners[0]!.onProgress({ stage: 'building', fraction: null });
    expect(told).toHaveLength(before);
    settle[1]!.resolve(built('ernie'));
    await ran;
  });

  it('answers a lesion’s review by itself, and goes on without one', async () => {
    const { given, settle, listeners } = route();
    const ran = runBatch([folder('a')], given, () => {}, new AbortController().signal);
    await vi.waitFor(() => expect(listeners).toHaveLength(1));
    const outline = new Uint8Array(1);
    const answer = await listeners[0]!.onReview({
      search: 'found',
      lesion: { from: 'suggestion', outline },
    } as LesionReview);
    expect(answer).toBe('ignore');
    settle[0]!.resolve(built('a'));
    await ran;
  });

  it('cancels the subject running and those after it once aborted, and keeps what was measured', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { given, settle } = route();
    const told: BatchState[] = [];
    const stop = new AbortController();
    const ran = runBatch(
      [folder('a'), folder('b'), folder('c')],
      given,
      (state) => told.push(state),
      stop.signal,
    );
    await vi.waitFor(() => expect(settle).toHaveLength(1));
    settle[0]!.resolve(built('a'));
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
  const subject = (name: string): Subject => ({ name, files: new Map() });
  const measured = (name: string): BatchEntry => ({
    name,
    subject: subject(name),
    status: 'measured',
    ...measuredScan(built(name)),
  });
  const failed = (name: string, error: unknown): BatchEntry => ({
    name,
    subject: subject(name),
    status: 'failed',
    error,
  });
  const reason = (error: unknown) =>
    error instanceof ScanError ? `refused, ${error.code}` : 'other';

  it('puts each subject’s sheet under one header, after a row of how its cortex was made, and a row for each subject that failed, their words outside the values', () => {
    const scans = [
      { ...measured('bert'), software: 'FreeSurfer 7.4.1', review: true },
      failed('b, "copy"', new ScanError('subjectGrid')),
      { name: 'c\rcopy', subject: subject('c\rcopy'), status: 'cancelled' },
      measured('ernie'),
    ] as BatchEntry[];
    expect(batchCsv(scans, reason)!.split('\n')).toEqual([
      'scan,measure,atlas,hemisphere,region,source_name,source_code,value,unit',
      'bert,cortex,,,,subject,,,',
      'bert,software,,,,FreeSurfer 7.4.1,,,',
      'bert,review,,,,see Statistics,,,',
      'bert,volume,aseg,left,Left Thalamus,Left-Thalamus,10,7412,mm3',
      'bert,white matter to cortex intensity,,,,,,1.5,ratio',
      '"b, ""copy""",failed,,,,"refused, subjectGrid",,,',
      '"c\rcopy",cancelled,,,,,,,',
      'ernie,cortex,,,,subject,,,',
      'ernie,volume,aseg,left,Left Thalamus,Left-Thalamus,10,7412,mm3',
      'ernie,white matter to cortex intensity,,,,,,1.5,ratio',
      '',
    ]);
  });

  it('is none until a subject is measured, and refuses sheets of other columns', () => {
    expect(batchCsv([failed('a', new Error('x'))], reason)).toBeNull();
    const other = { ...measured('b'), csv: 'scan,value\nb,1\n' } as BatchEntry;
    expect(() => batchCsv([measured('a'), other], reason)).toThrow('b’s sheet has another header');
  });
});
