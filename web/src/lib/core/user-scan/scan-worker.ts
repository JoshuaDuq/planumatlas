import { MapFileError } from '../user-map/map-file-error.ts';
import type { LobuleRefusal } from './cerebnet/lobules.ts';
import type { NiftiImage } from '../user-map/nifti.ts';
import {
  buildScanFiles,
  hasWebGpu,
  lobuleWorker,
  readScan,
  scanInput,
  type LobuleWorker,
  type ScanCompanions,
  type ScanInput,
  type ScanProgress,
} from './scan.ts';
import {
  RegistrationError,
  ScanError,
  scanChunk,
  type RegistrationFailure,
  type ScanFailure,
} from './scan-error.ts';
import type { SubjectBuffers } from './subject.ts';
import { scanPlanes, viewBuffers, type ScanViewUpdate } from './view.ts';

/** Read the reader's scan and keep it; sent first, so a file that cannot be read fails before segmenting. */
export interface ReadJob {
  kind: 'read';
  /** The file's name, which the scan's statistics and their CSV carry. */
  file: string;
  scan: ArrayBuffer;
  /** The reader's FreeSurfer licence, which TopoFit and the registration run under; null without one. */
  licence: string | null;
  /** The Web Lock the worker holds while it lives (open.ts `scanWorker`). */
  lock: string;
  /**
   * The scan opens: it is registered to fsaverage where the tools are served, then its cerebellar
   * lobules are labelled. A batch (batch.ts) only measures it.
   */
  opens: boolean;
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
  /** The folder opens on its first files, then is measured (subject.ts); a batch's is built whole. */
  opens: boolean;
}

export type ScanJob = ReadJob | BuildJob | SubjectJob;

/** What the worker knows once it has read the scan: the file, and whether this device fits surfaces. */
export interface ScanRead {
  input: ScanInput;
  /** WebGPU has an adapter here, so TopoFit fits the cortex; without one it is meshed from the labels. */
  fits: boolean;
}

export type ScanReply =
  | ({ kind: 'read' } & ScanRead)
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
    })
  | null = null;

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
    if (job.kind !== 'build') await live(job.lock);
    if (job.kind === 'read') {
      const scan = await readScan(job.scan);
      const fits = await hasWebGpu();
      // CerebNet's runtime and models come down on its own worker, which needs no licence, for a
      // scan that opens.
      read = { ...job, scan, fits, cerebnet: fits && job.opens ? lobuleWorker() : null };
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
      const { files, measure } = await buildSubjectFiles(name, buffers, companions, fsaverage, {
        onProgress,
        onView: showView,
      });
      if (opens) {
        scope.postMessage({ kind: 'open', files: [...files] }, [...files.values()]);
        onProgress({ stage: 'measuring', fraction: null });
      }
      const given = opens ? await measure() : new Map([...files, ...(await measure())]);
      scope.postMessage({ kind: 'build', files: [...given] }, [...given.values()]);
      return;
    }
    if (!read) throw new Error('No scan has been read.');
    const {
      appearance,
      domains,
      disorders,
      tables,
      segmentation,
      atlasRecords,
      segmentationSeconds,
    } = job;
    const files = await buildScanFiles(
      read.file,
      read.scan,
      job.labels,
      { appearance, domains, disorders, tables, segmentation, atlasRecords, segmentationSeconds },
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
