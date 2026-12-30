import { MapFileError } from '../user-map/map-file-error.ts';
import type { LobuleRefusal } from './cerebnet/lobules.ts';
import type { NiftiImage } from '../user-map/nifti.ts';
import { GRID } from './anatomy.ts';
import type { Grid } from './conform.ts';
import { maskProblem, readMask, type MaskProblem } from './lesion/mask-file.ts';
import type { SearchEnd } from './lesion/review.ts';
import { byteNifti } from './lesion/save-outline.ts';
import { outlinedLesion, searchWorker, suggestLesion, type SearchWorker } from './lesion/search.ts';
import {
  buildScanFiles,
  conformScan,
  lobuleWorker,
  readScan,
  scanInput,
  type ConformedScan,
  type LobuleWorker,
  type OutlinedLesion,
  type ScanCompanions,
  type ScanInput,
  type ScanProgress,
} from './scan.ts';
import type { Dims } from './mesh.ts';
import {
  RegistrationError,
  ScanError,
  scanChunk,
  type RegistrationFailure,
  type ScanFailure,
} from './scan-error.ts';
import type { SubjectBuffers } from './subject.ts';
import { brainCentre, labelPlanes, scanPlanes, viewBuffers, type ScanViewUpdate } from './view.ts';
import { hardwareAdapter } from './webgpu.ts';

/** Read the reader's scan and keep it; sent first, so a file that cannot be read fails before segmenting. */
export interface ReadJob {
  kind: 'read';
  /** The file's name, which the scan's statistics and their CSV carry. */
  file: string;
  scan: ArrayBuffer;
  /** The reader's FreeSurfer licence, which TopoFit and the registration run under; null without one. */
  licence: string | null;
  /** The scan is to be searched for a lesion, so SynthStroke comes down while it is segmented. */
  searches: boolean;
  /** The Web Lock the worker holds while it lives (open.ts `scanWorker`). */
  lock: string;
}

/** Read mindsnap's labels, and where the scan `searches`, look for a lesion; `again` after a search that failed. */
export interface OutlineJob {
  kind: 'outline';
  labels: ArrayBuffer;
  again: boolean;
}

/** Read the reader's mask file on the scan outlined. */
export interface MaskJob {
  kind: 'mask';
  file: string;
  mask: ArrayBuffer;
}

/** Fill the accepted lesion; the build that follows is made around it. */
export interface FillJob {
  kind: 'fill';
  outline: Uint8Array;
}

/** Build the anatomy from mindsnap's labels and the scan kept. */
export interface BuildJob extends ScanCompanions {
  kind: 'build';
  labels: ArrayBuffer;
}

/** Build the anatomy from a FreeSurfer subject's own files (subject.ts). */
export interface SubjectJob extends Omit<ScanCompanions, 'segmentation' | 'segmentationSeconds'> {
  kind: 'subject';
  /** The folder's name, which the statistics and their CSV carry. */
  name: string;
  buffers: SubjectBuffers;
  lock: string;
  /** The folder opens on its first files, then is measured (subject.ts); a batch's is measured alone. */
  opens: boolean;
}

export type ScanJob = ReadJob | OutlineJob | MaskJob | FillJob | BuildJob | SubjectJob;

/** What the worker knows once it has read the scan: the file, and whether this device fits surfaces. */
export interface ScanRead {
  input: ScanInput;
  /** A hardware WebGPU adapter (webgpu.ts), so TopoFit fits the cortex; without one it is meshed from the labels. */
  fits: boolean;
}

export type ScanReply =
  | ({ kind: 'read' } & ScanRead)
  | {
      kind: 'outline';
      t1: Uint8Array;
      voxelToWorld: number[][];
      /** The file's own grid, and the middle of the labelled brain on the conformed one. */
      scan: Grid;
      centre: Dims;
      search: SearchEnd | null;
      outline: Uint8Array<ArrayBuffer> | null;
    }
  | { kind: 'mask'; mask: Uint8Array<ArrayBuffer> | MaskProblem }
  /** The scan with the lesion filled, to be labelled again; null where it is built as it was labelled. */
  | { kind: 'fill'; scan: ArrayBuffer | null }
  | { kind: 'progress'; progress: ScanProgress }
  | { kind: 'view'; view: ScanViewUpdate }
  | { kind: 'fit-failed' }
  | { kind: 'registration-failed'; failure: RegistrationFailure }
  /** The files the scan opens on while it is registered, or a folder's while it is measured. */
  | { kind: 'open'; files: [string, ArrayBuffer][] }
  /** The open scan's files with its cerebellar lobules, or why it has none. */
  | { kind: 'lobules'; lobules: [string, ArrayBuffer][] | LobuleRefusal }
  /**
   * Every file of the anatomy; null where the opened files stand: the registration failed, or the
   * lobules ended the scan. Of a folder that opened, those its measures give.
   */
  | { kind: 'build'; files: [string, ArrayBuffer][] | null }
  | {
      kind: 'error';
      error: string;
      file?: Pick<MapFileError, 'code' | 'params'>;
      scan?: ScanFailure;
      /** The file a `subjectFile` failure names. */
      scanFile?: string;
    };

interface WorkerScope {
  onmessage: ((event: MessageEvent<ScanJob>) => void) | null;
  postMessage(message: ScanReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;
let read:
  | (Omit<ReadJob, 'kind' | 'scan'> & {
      scan: NiftiImage;
      fits: boolean;
      cerebnet: LobuleWorker | null;
      search: SearchWorker | null;
    })
  | null = null;
let conformed: ConformedScan | null = null;
let outlined: OutlinedLesion | null = null;

let living: Promise<void> | null = null;
/** Holds `lock` until the worker ends, however it ends, so the page waiting on it learns of the end. */
const live = (lock: string) =>
  (living ??= new Promise((held) => {
    void navigator.locks.request(lock, () => {
      held();
      return new Promise<never>(() => {});
    });
  }));

const showView = (view: ScanViewUpdate) =>
  scope.postMessage({ kind: 'view', view }, viewBuffers(view));

scope.onmessage = async ({ data: job }) => {
  try {
    if ('lock' in job) await live(job.lock);
    if (job.kind === 'read') {
      const scan = await readScan(job.scan);
      const fits = (await hardwareAdapter()) !== null;
      // CerebNet's runtime and models come down on its own worker, which needs no licence.
      read = {
        ...job,
        scan,
        fits,
        cerebnet: fits ? lobuleWorker() : null,
        search: fits && job.searches ? searchWorker() : null,
      };
      scope.postMessage({ kind: 'read', input: scanInput(job.file, scan), fits }, []);
      showView({ kind: 'scan', t1: scanPlanes(scan) });
      // The fit's runtime and weights come down while the scan is segmented, on its own worker.
      if (fits && job.licence !== null) {
        void import('./topofit/surfaces.ts')
          .then(({ loadTopoFit }) => loadTopoFit())
          .catch(() => {});
      }
      return;
    }
    const onProgress = (progress: ScanProgress) =>
      scope.postMessage({ kind: 'progress', progress }, []);
    if (job.kind === 'subject') {
      const { kind: _, name, buffers, opens, ...companions } = job;
      const [{ buildSubjectFiles }, { loadFsaverage }] = await Promise.all([
        scanChunk(import('./subject.ts')),
        scanChunk(import('./register/register.ts')),
      ]);
      // fsaverage's files carry the atlases a folder lacks: one not downloaded stops it.
      const fsaverage = await loadFsaverage().catch((cause: unknown) => {
        throw cause instanceof RegistrationError ? new ScanError('download', { cause }) : cause;
      });
      const { files, measure } = await buildSubjectFiles(
        name,
        buffers,
        companions,
        fsaverage,
        { onProgress, onView: showView },
        opens,
      );
      if (opens) {
        scope.postMessage({ kind: 'open', files: [...files] }, [...files.values()]);
        onProgress({ stage: 'measuring', fraction: null });
      }
      const given = opens ? await measure() : new Map([...files, ...(await measure())]);
      scope.postMessage({ kind: 'build', files: [...given] }, [...given.values()]);
      return;
    }
    if (!read) throw new Error('No scan has been read.');
    if (job.kind === 'outline') {
      conformed = await conformScan(read.scan, job.labels);
      const { t1, codes, voxelToWorld } = conformed;
      const centre = brainCentre(codes);
      showView(labelPlanes(t1, codes, centre));
      // A search's worker ends with its run, so another needs a new one.
      if (job.again && read.search) read.search = searchWorker();
      const found = read.searches ? await suggestLesion(conformed, read.search) : null;
      const outline = typeof found === 'string' ? null : found;
      // A copy: the scan is built from these bytes.
      const shown = t1.slice();
      scope.postMessage(
        {
          kind: 'outline',
          t1: shown,
          voxelToWorld,
          scan: { dims: read.scan.shape, voxelToWorld: read.scan.voxelToWorld },
          centre,
          search: typeof found === 'string' ? found : found && 'found',
          outline,
        },
        outline ? [shown.buffer, outline.buffer] : [shown.buffer],
      );
      return;
    }
    if (job.kind === 'mask' || job.kind === 'fill') {
      if (!conformed) throw new Error('The scan has not been labelled.');
      if (job.kind === 'mask') {
        const mask = await readMask(job.mask, job.file, conformed);
        const problem = mask === 'unread' ? mask : maskProblem(mask, conformed.codes);
        const given = problem ?? (mask as Uint8Array<ArrayBuffer>);
        scope.postMessage(
          { kind: 'mask', mask: given },
          typeof given === 'string' ? [] : [given.buffer],
        );
        return;
      }
      outlined = outlinedLesion(conformed, job.outline);
      const { filled } = outlined;
      const scan =
        filled && byteNifti(filled, { dims: GRID, voxelToWorld: conformed.voxelToWorld }).buffer;
      scope.postMessage({ kind: 'fill', scan }, scan ? [scan] : []);
      return;
    }
    const {
      appearance,
      domains,
      disorders,
      tables,
      segmentation,
      atlasRecords,
      segmentationSeconds,
      lesion,
    } = job;
    const files = await buildScanFiles(
      read.file,
      read.scan,
      job.labels,
      {
        appearance,
        domains,
        disorders,
        tables,
        segmentation,
        atlasRecords,
        segmentationSeconds,
        lesion,
      },
      {
        onProgress,
        onView: showView,
        onFitFailed: () => scope.postMessage({ kind: 'fit-failed' }, []),
        onRegistrationFailed: (failure) =>
          scope.postMessage({ kind: 'registration-failed', failure }, []),
        onOpen: (opened) =>
          scope.postMessage({ kind: 'open', files: [...opened] }, [...opened.values()]),
        onLobules: (lobules) =>
          typeof lobules === 'string'
            ? scope.postMessage({ kind: 'lobules', lobules }, [])
            : scope.postMessage({ kind: 'lobules', lobules: [...lobules] }, [...lobules.values()]),
      },
      read.fits,
      read.licence,
      read.cerebnet,
      outlined,
    );
    scope.postMessage(
      { kind: 'build', files: files && [...files] },
      files ? [...files.values()] : [],
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const file =
      error instanceof MapFileError ? { code: error.code, params: error.params } : undefined;
    const scan = error instanceof ScanError ? error.code : undefined;
    const scanFile = error instanceof ScanError ? error.file : undefined;
    scope.postMessage({ kind: 'error', error: message, file, scan, scanFile }, []);
  }
};
