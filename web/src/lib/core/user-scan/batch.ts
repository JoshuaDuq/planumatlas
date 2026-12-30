// Several FreeSurfer subjects measured into one table: the subjects the files a reader gives hold, the
// queue that measures each as the subject folder's route does, one at a time, and the table.
import type { Manifest } from '../../types/index.ts';
import { csvCell } from '../csv.ts';
import type { ScanListener } from './open.ts';
import { scanShare, SUBJECT_STAGES } from './progress.ts';
import type { ScanProgress, ScanStage } from './scan.ts';
import { ScanError } from './scan-error.ts';
import {
  reconstructionSoftware,
  STATISTICS_FILE,
  statisticsCsv,
  type ScanStatistics,
} from './statistics.ts';
import { pathOf } from './path-of.ts';
import { subjectFolders, subjectRoot, type Subject } from './subject.ts';

/** One subject of a batch: the name its rows carry, and its folder. */
export interface BatchScan {
  name: string;
  subject: Subject;
}

// The volumes files hold: NIfTI and FreeSurfer's MGH.
const VOLUME = /\.(nii(\.gz)?|mgz|mgh(\.gz)?)$/i;

/** The subjects, in the order of their folders' paths, each named by its own name or, where another shares it, its path. */
function apart(subjects: readonly Subject[]): BatchScan[] {
  const shared = (name: string) => subjects.filter((other) => other.name === name).length > 1;
  return subjects
    .map((subject) => ({ subject, path: folderOf(subject) }))
    .sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true }))
    .map(({ subject, path }) =>
      shared(subject.name)
        ? { name: path, subject: { ...subject, name: path } }
        : { name: subject.name, subject },
    );
}

/** A subject's folder: the path of any of its files, less that file's path in the folder. */
function folderOf({ files }: Subject): string {
  const [inside, file] = files.entries().next().value!;
  return pathOf(file).slice(0, -inside.length - 1);
}

/**
 * The scans among `files`: the FreeSurfer subjects of a SUBJECTS_DIR (subject.ts), or the one subject;
 * none where the files hold no subject, as DICOM files or one volume do. A T1's figures are estimates,
 * and are measured into no table. Refuse volumes mixed with subjects, or two or more volumes.
 * A subject without surfaces is reported as failed alongside the others, or refused on its own.
 */
export function batchScans(files: readonly File[]): BatchScan[] {
  const subjects = subjectFolders(files);
  const paths = files.map(pathOf);
  // The folders of FreeSurfer and FastSurfer, each by its path with its slash.
  const folders = paths.map(subjectRoot).filter((root) => root !== null);
  const volumes = paths.filter(
    (path) => VOLUME.test(path) && !folders.some((folder) => path.startsWith(folder)),
  );
  if (volumes.length > (subjects.length ? 0 : 1)) throw new ScanError('batchVolumes');
  if (subjects.length === 1 && !subjects[0]!.archive && !subjects[0]!.files.has('surf/lh.white'))
    throw new ScanError('subjectFile', { file: 'surf/lh.white' });
  return apart(subjects);
}

/** The one volume among `files`, whatever else they hold, as a BIDS dataset of one T1; or null. */
export function loneVolume(files: readonly File[]): File | null {
  const volumes = files.filter(({ name }) => VOLUME.test(name));
  return volumes.length === 1 ? volumes[0]! : null;
}

/** A subject of the batch as it stands. */
export type BatchEntry = BatchScan &
  (
    | { status: 'waiting' | 'cancelled' }
    | { status: 'working'; progress: ScanProgress; stages: readonly ScanStage[]; share: number }
    | ({ status: 'measured' } & ReturnType<typeof measuredScan>)
    | { status: 'failed'; error: unknown }
  );

export interface BatchState {
  scans: readonly BatchEntry[];
  /** How far the queue has run, 0 to 1; it never falls. */
  share: number;
  /** Seconds since the queue began. */
  elapsed: number;
  /** The queue runs, one subject `working`; once it has ended each is measured, failed or cancelled. */
  running: boolean;
}

/** The subject folder's route (open.ts), which measures the folder as it builds it. */
export type BatchRoute = (
  subject: Subject,
  listener: ScanListener,
  signal: AbortSignal,
) => Promise<Map<string, ArrayBuffer>>;

/** A built scan's measurements: how its cortex was made, and its Statistics sheet as CSV. */
export function measuredScan(files: ReadonlyMap<string, ArrayBuffer>) {
  const json = <T>(name: string): T => {
    const bytes = files.get(name);
    if (!bytes) throw new Error(`The scan has no file ${name}`);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  };
  const statistics = json<ScanStatistics>(STATISTICS_FILE);
  const { regions, scan_statistics } = json<Manifest>('manifest.json');
  return {
    cortex: statistics.cortex,
    software: reconstructionSoftware(statistics.input),
    review: scan_statistics?.review ?? false,
    csv: statisticsCsv(regions, statistics),
  };
}

/**
 * Runs `scans` one at a time through `route`, and keeps of each only its measurements, so that its
 * workers and files are released before the next. A subject that fails is kept with its error and
 * the queue goes on. `report` hears each change, and the time every second; once `signal` aborts the
 * subject running and those after it are cancelled.
 */
export async function runBatch(
  scans: readonly BatchScan[],
  route: BatchRoute,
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
  // A folder is measured as it is built.
  const stages = SUBJECT_STAGES.filter((stage) => stage !== 'measuring');
  try {
    for (; at < entries.length && !signal.aborted; at++) {
      const scan = entries[at]!;
      const index = at;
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
        onRead: () => {},
        onProgress: (progress) => change({ progress }),
        onView: () => {},
        onFitFailed: () => {},
        // A batch's subject does not open.
        onOpen: () => {},
        onLobules: () => {},
        onRegistrationFailed: () => {},
        // A folder is searched for no lesion.
        onReview: () => Promise.resolve('ignore'),
      };
      since = performance.now();
      entries[at] = {
        ...scan,
        status: 'working',
        progress: { stage: 'reading', fraction: null },
        stages,
        share: 0,
      };
      tell();
      try {
        const files = await route(scan.subject, listener, signal);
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

/**
 * The batch's table: under the header its scans' sheets share, each measured scan's `cortex` row
 * (statistics.ts `cortex`), a `software` row where its folder names the software, a `review` row
 * where Statistics warns about the scan, and its sheet's rows, and a `failed` row for each scan that
 * failed, with the reason `reason` gives, or a `cancelled` row for a subject stopped or never reached.
 * Those words go in `source_name`, so that `value` holds numbers alone.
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
        csvCell(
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
      lines.push(row(scan.name, 'cortex', scan.cortex));
      if (scan.software) lines.push(row(scan.name, 'software', scan.software));
      if (scan.review) lines.push(row(scan.name, 'review', 'see Statistics'));
      lines.push(...rows);
    }
    if (scan.status === 'failed') lines.push(row(scan.name, 'failed', reason(scan.error)));
    if (scan.status === 'cancelled') lines.push(row(scan.name, 'cancelled', ''));
  }
  return lines.join('\n') + '\n';
}

/** The table's file name: how many subjects it was made from. */
export const batchCsvName = (scans: number): string => `planum-statistics-${scans}-scans.csv`;
