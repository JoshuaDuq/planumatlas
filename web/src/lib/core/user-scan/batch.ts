// Several scans measured into one table: the scans the files a reader gives hold, the queue that runs
// each through the single scan's route without the registration, one at a time, and the table.
import type { Region } from '../../types/index.ts';
import type { ScanListener } from './open.ts';
import { scanShare, scanStages, SUBJECT_STAGES } from './progress.ts';
import type { ScanProgress, ScanStage } from './scan.ts';
import { ScanError } from './scan-error.ts';
import { STATISTICS_FILE, statisticsCsv, type ScanStatistics } from './statistics.ts';
import { pathOf, subjectFolders, type Subject } from './subject.ts';

/** One scan of a batch: the name its rows carry, and the volume or FreeSurfer subject it is read from. */
export type BatchScan = { name: string } & ({ file: File } | { subject: Subject });

// The volumes a batch reads: NIfTI and FreeSurfer's MGH.
const VOLUME = /\.(nii(\.gz)?|mgz|mgh(\.gz)?)$/i;
const DATASET = 'dataset_description.json';
const LABEL = '[0-9a-zA-Z]+';
const INDEX = '[0-9]+';
// BIDS 1.10, anatomy imaging data: a non-parametric structural image's entities, in their order.
const T1W = new RegExp(
  `^sub-(${LABEL})(?:_ses-(${LABEL}))?(?:_task-${LABEL})?(?:_acq-${LABEL})?(?:_ce-${LABEL})?` +
    `(?:_rec-${LABEL})?(?:_run-${INDEX})?(?:_echo-${INDEX})?(?:_part-(?:mag|phase|real|imag))?` +
    `(?:_chunk-${INDEX})?_T1w\\.nii(?:\\.gz)?$`,
);
const ANAT = new RegExp(`^sub-(${LABEL})/(?:ses-(${LABEL})/)?anat/([^/]+)$`);
const SUBJECT_MARK = '/surf/lh.white';
// The conformed volume recon-all and FastSurfer both write first.
const SUBJECT_VOLUME = /(^|\/)mri\/orig\.mgz$/;

/**
 * The T1w files of the BIDS datasets among `files`, each dataset the folder that holds
 * dataset_description.json; a dataset within another, as derivatives are, is not read. Null where
 * no folder is a dataset.
 */
function bidsT1w(files: readonly File[]): File[] | null {
  const paths = files.map(pathOf);
  const roots = paths
    .filter((path) => path === DATASET || path.endsWith(`/${DATASET}`))
    .map((path) => path.slice(0, -DATASET.length));
  const top = roots.filter(
    (root) => !roots.some((other) => other !== root && root.startsWith(other)),
  );
  if (!top.length) return null;
  return files.filter((_, n) =>
    top.some((root) => {
      const path = paths[n]!;
      const anat = path.startsWith(root) ? ANAT.exec(path.slice(root.length)) : null;
      const name = anat && T1W.exec(anat[3]!);
      // A file names the subject and session of its folders.
      return Boolean(name && name[1] === anat[1] && name[2] === anat[2]);
    }),
  );
}

/** The scans, in the order of their paths, each named by its own name or, where another shares it, its path. */
function apart(scans: (BatchScan & { path: string })[]): BatchScan[] {
  const shared = (name: string) => scans.filter((other) => other.name === name).length > 1;
  return scans
    .sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true }))
    .map(({ path, ...scan }) => {
      if (!shared(scan.name)) return scan;
      return 'file' in scan
        ? { name: path, file: new File([scan.file], path, { type: scan.file.type }) }
        : { name: path, subject: { ...scan.subject, name: path } };
    });
}

/** A subject's folder: the path of any of its files, less that file's path in the folder. */
function folderOf({ files }: Subject): string {
  const [inside, file] = files.entries().next().value!;
  return pathOf(file).slice(0, -inside.length - 1);
}

/**
 * The scans among `files`: the FreeSurfer subjects of a SUBJECTS_DIR (subject.ts), else the T1w files
 * of a BIDS dataset, else the volumes where there are several. None where the files hold one volume
 * or none, as DICOM files do. A BIDS dataset without a T1w file is refused (`bids`). The volumes of a
 * subject's folder without surfaces, as FastSurfer's --seg_only writes it, are no scans; files that
 * hold nothing else are refused (`subjectFile`).
 */
export function batchScans(files: readonly File[]): BatchScan[] {
  const subjects = subjectFolders(files);
  if (subjects.length) {
    return apart(
      subjects.map((subject) => ({
        name: subject.name,
        subject,
        path: folderOf(subject),
      })),
    );
  }
  const bids = bidsT1w(files);
  if (bids?.length === 0) throw new ScanError('bids');
  // The folders that hold mri/orig.mgz, each by its path with its slash.
  const segmented = files
    .map(pathOf)
    .filter((path) => SUBJECT_VOLUME.test(path))
    .map((path) => path.slice(0, path.length - 'mri/orig.mgz'.length));
  const volumes =
    bids ??
    files.filter(
      (file) =>
        VOLUME.test(file.name) && !segmented.some((folder) => pathOf(file).startsWith(folder)),
    );
  if (!bids && segmented.length && !volumes.length)
    throw new ScanError('subjectFile', { file: SUBJECT_MARK.slice(1) });
  if (!bids && volumes.length < 2) return [];
  return apart(volumes.map((file) => ({ name: file.name, file, path: pathOf(file) })));
}

/** A scan of the batch as it stands. */
export type BatchEntry = BatchScan &
  (
    | { status: 'waiting' | 'cancelled' }
    | { status: 'working'; progress: ScanProgress; stages: readonly ScanStage[]; share: number }
    | { status: 'measured'; cortex: ScanStatistics['cortex']; csv: string }
    | { status: 'failed'; error: unknown }
  );

export interface BatchState {
  scans: readonly BatchEntry[];
  /** How far the queue has run, 0 to 1; it never falls. */
  share: number;
  /** Seconds since the queue began. */
  elapsed: number;
  /** The queue runs, one scan `working`; once it has ended each scan is measured, failed or cancelled. */
  running: boolean;
}

/** The single scan's route, without the registration (open.ts): a volume, or a subject's folder. */
export interface BatchRoute {
  scan: (
    file: File,
    listener: ScanListener,
    signal: AbortSignal,
  ) => Promise<Map<string, ArrayBuffer> | null>;
  subject: (
    subject: Subject,
    listener: ScanListener,
    signal: AbortSignal,
  ) => Promise<Map<string, ArrayBuffer>>;
}

/** A built scan's measurements: how its cortex was made, and its Statistics sheet as CSV. */
export function measuredScan(files: ReadonlyMap<string, ArrayBuffer>) {
  const json = <T>(name: string): T => {
    const bytes = files.get(name);
    if (!bytes) throw new Error(`The scan has no file ${name}`);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  };
  const statistics = json<ScanStatistics>(STATISTICS_FILE);
  const { regions } = json<{ regions: Region[] }>('manifest.json');
  return { cortex: statistics.cortex, csv: statisticsCsv(regions, statistics) };
}

/**
 * Runs `scans` one at a time through `route`, each fitted where this device and `licensed` allow it,
 * and keeps of each only its measurements, so that its workers and files are released before the
 * next. A scan that fails is kept with its error and the queue goes on. `report` hears each change,
 * and the time every second; once `signal` aborts the scan running and those after it are cancelled.
 */
export async function runBatch(
  scans: readonly BatchScan[],
  route: BatchRoute,
  licensed: boolean,
  report: (state: BatchState) => void,
  signal: AbortSignal,
): Promise<void> {
  const started = performance.now();
  const entries: BatchEntry[] = scans.map((scan) => ({ ...scan, status: 'waiting' }));
  let share = 0;
  let at = 0;
  // When the step now running began: a step that reports nothing until it ends counts up with time.
  let since = started;
  const tell = (running = true) => {
    const entry = entries[at];
    let own = 0;
    if (running && entry?.status === 'working') {
      own = Math.max(
        entry.share,
        scanShare(entry.stages, entry.progress, (performance.now() - since) / 1000),
      );
      entries[at] = { ...entry, share: own };
    }
    share = Math.max(share, (at + own) / entries.length);
    report({
      scans: [...entries],
      share,
      elapsed: (performance.now() - started) / 1000,
      running,
    });
  };
  const ticking = setInterval(tell, 1000);
  try {
    for (; at < entries.length && !signal.aborted; at++) {
      const scan = entries[at]!;
      const index = at;
      // A batch's scan is neither registered nor given its lobules (scan.ts `buildScanFiles`), and
      // a folder is measured as it is built.
      const stages = (fits: boolean) =>
        'file' in scan
          ? scanStages(fits, licensed, false).filter((stage) => stage !== 'lobules')
          : SUBJECT_STAGES.filter((stage) => stage !== 'measuring');
      const change = (next: Partial<Extract<BatchEntry, { status: 'working' }>>) => {
        const entry = entries[index]!;
        // A report that arrives once its scan has ended changes nothing.
        if (entry.status !== 'working') return;
        const { stage, fraction } = next.progress ?? entry.progress;
        if (stage !== entry.progress.stage || fraction !== entry.progress.fraction) {
          since = performance.now();
        }
        entries[index] = { ...entry, ...next };
        tell();
      };
      const listener: ScanListener = {
        onRead: ({ fits }) => change({ stages: stages(fits) }),
        onProgress: (progress) => change({ progress }),
        onView: () => {},
        onFitFailed: () => {},
        // A batch's scan does not open: it is neither registered nor given its lobules.
        onOpen: () => {},
        onLobules: () => {},
        onRegistrationFailed: () => {},
      };
      since = performance.now();
      entries[at] = {
        ...scan,
        status: 'working',
        progress: { stage: 'reading', fraction: null },
        // Until the worker has asked for a WebGPU adapter, the page's own answer stands in.
        stages: stages('gpu' in navigator),
        share: 0,
      };
      tell();
      try {
        const files =
          'file' in scan
            ? await route.scan(scan.file, listener, signal)
            : await route.subject(scan.subject, listener, signal);
        if (!files) throw new Error('A scan of a batch is not registered');
        entries[at] = { ...scan, status: 'measured', ...measuredScan(files) };
      } catch (error) {
        if (signal.aborted) break;
        console.error(error);
        entries[at] = { ...scan, status: 'failed', error };
      }
    }
  } finally {
    clearInterval(ticking);
  }
  for (let n = at; n < entries.length; n++) entries[n] = { ...scans[n]!, status: 'cancelled' };
  tell(false);
}

const field = (value: string) =>
  /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

/**
 * The batch's table: under the header its scans' sheets share, each measured scan's `cortex` row
 * (statistics.ts `cortex`) and its sheet's rows, and a `failed` row for each scan that failed, with
 * the reason `reason` gives. Those words go in `source_name`, so that `value` holds numbers alone.
 * Null until a scan is measured: the header is a sheet's.
 */
export function batchCsv(
  scans: readonly BatchEntry[],
  reason: (error: unknown) => string,
): string | null {
  const measured = scans.flatMap((scan) => (scan.status === 'measured' ? [scan] : []));
  if (!measured.length) return null;
  const header = measured[0]!.csv.slice(0, measured[0]!.csv.indexOf('\n'));
  const columns = header.split(',');
  const row = (scan: string, measure: string, words: string) =>
    columns
      .map((column) =>
        field(
          column === 'scan'
            ? scan
            : column === 'measure'
              ? measure
              : column === 'source_name'
                ? words
                : '',
        ),
      )
      .join(',');
  const lines = [header];
  for (const scan of scans) {
    if (scan.status === 'measured') {
      const [own, ...rows] = scan.csv.trimEnd().split('\n');
      if (own !== header) throw new Error(`${scan.name}’s sheet has another header`);
      lines.push(row(scan.name, 'cortex', scan.cortex), ...rows);
    }
    if (scan.status === 'failed') lines.push(row(scan.name, 'failed', reason(scan.error)));
  }
  return lines.join('\n') + '\n';
}

/** The table's file name: how many scans it was made from. */
export const batchCsvName = (scans: number): string => `planum-statistics-${scans}-scans.csv`;
