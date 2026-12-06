import { MapFileError } from '../user-map/map-file-error.ts';
import type { NiftiImage } from '../user-map/nifti.ts';
import {
  buildScanFiles,
  hasWebGpu,
  readScan,
  scanInput,
  type ScanCompanions,
  type ScanInput,
  type ScanProgress,
} from './scan.ts';
import { ScanError, type ScanFailure } from './scan-error.ts';
import { scanPlanes, viewBuffers, type ScanViewUpdate } from './view.ts';

/** Read the reader's scan and keep it; sent first, so a file that cannot be read fails before segmenting. */
export interface ReadJob {
  kind: 'read';
  /** The file's name, which the scan's statistics and their CSV carry. */
  file: string;
  scan: ArrayBuffer;
}

/** Build the anatomy from mindsnap's labels and the scan kept. */
export interface BuildJob extends ScanCompanions {
  kind: 'build';
  labels: ArrayBuffer;
}

export type ScanJob = ReadJob | BuildJob;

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
  | { kind: 'build'; files: [string, ArrayBuffer][] }
  | {
      kind: 'error';
      error: string;
      file?: Pick<MapFileError, 'code' | 'params'>;
      scan?: ScanFailure;
    };

interface WorkerScope {
  onmessage: ((event: MessageEvent<ScanJob>) => void) | null;
  postMessage(message: ScanReply, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;
let read: { file: string; scan: NiftiImage; fits: boolean } | null = null;

const showView = (view: ScanViewUpdate) =>
  scope.postMessage({ kind: 'view', view }, viewBuffers(view));

scope.onmessage = async ({ data: job }) => {
  try {
    if (job.kind === 'read') {
      const scan = await readScan(job.scan);
      const fits = await hasWebGpu();
      read = { file: job.file, scan, fits };
      scope.postMessage({ kind: 'read', input: scanInput(job.file, scan), fits }, []);
      showView({ kind: 'scan', t1: scanPlanes(scan) });
      // The fit's runtime and weights come down while the scan is segmented, on its own worker.
      if (fits) {
        void import('./topofit/surfaces.ts')
          .then(({ loadTopoFit }) => loadTopoFit())
          .catch(() => {});
      }
      return;
    }
    if (!read) throw new Error('No scan has been read.');
    const { appearance, domains, disorders, segmentation, atlasRecords, segmentationSeconds } = job;
    const files = await buildScanFiles(
      read.file,
      read.scan,
      job.labels,
      { appearance, domains, disorders, segmentation, atlasRecords, segmentationSeconds },
      {
        onProgress: (progress) => scope.postMessage({ kind: 'progress', progress }, []),
        onView: showView,
        onFitFailed: () => scope.postMessage({ kind: 'fit-failed' }, []),
      },
      read.fits,
    );
    scope.postMessage({ kind: 'build', files: [...files] }, [...files.values()]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const file =
      error instanceof MapFileError ? { code: error.code, params: error.params } : undefined;
    const scan = error instanceof ScanError ? error.code : undefined;
    scope.postMessage({ kind: 'error', error: message, file, scan }, []);
  }
};
