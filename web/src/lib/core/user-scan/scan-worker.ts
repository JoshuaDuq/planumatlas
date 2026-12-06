import { MapFileError } from '../user-map/map-file-error.ts';
import type { NiftiImage } from '../user-map/nifti.ts';
import { buildScanFiles, readScan, type ScanCompanions, type ScanProgress } from './scan.ts';
import { ScanError, type ScanFailure } from './scan-error.ts';

/** Read the reader's scan and keep it; sent first, so a file that cannot be read fails before segmenting. */
export interface ReadJob {
  kind: 'read';
  scan: ArrayBuffer;
}

/** Build the anatomy from mindsnap's labels and the scan kept. */
export interface BuildJob extends ScanCompanions {
  kind: 'build';
  labels: ArrayBuffer;
}

export type ScanJob = ReadJob | BuildJob;

export type ScanReply =
  | { kind: 'read' }
  | { kind: 'progress'; progress: ScanProgress }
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
let scan: NiftiImage | null = null;

scope.onmessage = async ({ data: job }) => {
  try {
    if (job.kind === 'read') {
      scan = await readScan(job.scan);
      scope.postMessage({ kind: 'read' }, []);
      return;
    }
    if (!scan) throw new Error('No scan has been read.');
    const { appearance, domains, disorders, segmentation, atlasRecords, segmentationSeconds } = job;
    const files = await buildScanFiles(
      scan,
      job.labels,
      { appearance, domains, disorders, segmentation, atlasRecords, segmentationSeconds },
      (progress) => scope.postMessage({ kind: 'progress', progress }, []),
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
