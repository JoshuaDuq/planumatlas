/**
 * Why the reader's scan could not be segmented: this device, a model that could not be downloaded,
 * the file, a series, a header whose qform and sform place it apart, the model run, or a FreeSurfer
 * volume (mgh.ts) that is not one, is damaged, stores a type the scan is not read from, or states no
 * grid, or DICOM files (dicom.ts) that hold no image, do not convert, or convert to several volumes,
 * or a FreeSurfer subject folder (subject.ts) that lacks a file, is not on the conformed grid, or
 * whose files do not describe one subject, or a CerebNet file (subregions.ts) that is not a volume,
 * lies off the subject's grid or holds a label CerebNet does not write, or a ZIP archive (zip.ts)
 * that cannot be read, or an archive Planum saved (export.ts) that cannot be opened again: written
 * before it held what reopening needs, without fitted surfaces, or lacking a file. Or the worker
 * processing the scan stopped, or a scan kept in this browser (state/kept-scan.ts) cannot be opened,
 * kept under an earlier format or with files the browser has lost, or the browser refused to keep
 * one: its storage for the site full, or another refusal. Or a BIDS dataset (batch.ts) without a
 * T1-weighted scan, or an archive given beside other files or subjects: it is opened alone.
 */
export type ScanFailure =
  | 'device'
  | 'download'
  | 'input'
  | 'series'
  | 'placement'
  | 'segmentation'
  | 'mgh'
  | 'mghGzip'
  | 'mghType'
  | 'mghGrid'
  | 'dicomNone'
  | 'dicom'
  | 'dicomVolumes'
  | 'subjectFile'
  | 'subjectGrid'
  | 'subject'
  | 'subregionFile'
  | 'subregionGrid'
  | 'subregionLabels'
  | 'zip'
  | 'archiveOld'
  | 'archiveLabels'
  | 'archiveFile'
  | 'worker'
  | 'keptOld'
  | 'keptFiles'
  | 'keepFull'
  | 'keepFailed'
  | 'bids'
  | 'archiveAlone';

/** A scan that could not be segmented; its code crosses the worker boundary and names the reason. */
export class ScanError extends Error {
  readonly code: ScanFailure;
  /**
   * The file a `subjectFile`, `archiveFile` or CerebNet failure names, by its path in the folder; the
   * scan's file a kept scan's failure names.
   */
  readonly file?: string;

  constructor(code: ScanFailure, options?: ErrorOptions & { file?: string }) {
    super(`The scan could not be segmented (${code})`, options);
    this.name = 'ScanError';
    this.code = code;
    this.file = options?.file;
  }
}

/** A failure's reason in the reader's language; one that names a file takes it. */
export const scanReason = (
  reasons: Record<ScanFailure, string | ((file: string) => string)>,
  error: ScanError,
): string => {
  const reason = reasons[error.code];
  return typeof reason === 'string' ? reason : reason(error.file ?? '');
};

type Side = 'left' | 'right';

/**
 * Why the open scan's cortex was not registered: a FreeSurfer tool's exit or its want of memory on
 * a hemisphere, a file of the tools that could not be downloaded, the licence FreeSurfer refused, a
 * worker the browser stopped (a hemisphere's, or the scan's own without `side`), a fit that did not
 * run when the registration ran again, the reader's cancel, or an error of Planum's own.
 */
export type RegistrationFailure =
  | { cause: 'exit'; tool: string; status: number; side: Side }
  | { cause: 'memory'; tool: string; side: Side }
  | { cause: 'download'; file: string }
  | { cause: 'licence' }
  | { cause: 'worker'; side?: Side }
  | { cause: 'fit' }
  | { cause: 'cancelled' }
  | { cause: 'unexpected' };

/** A registration that failed for a cause the reader is told; it crosses the workers as its failure. */
export class RegistrationError extends Error {
  readonly failure: RegistrationFailure;

  constructor(failure: RegistrationFailure, options?: ErrorOptions) {
    super(`The cortex was not registered (${JSON.stringify(failure)})`, options);
    this.name = 'RegistrationError';
    this.failure = failure;
  }
}

/** The words a failed registration is said in (i18n/areas/scan.ts). */
interface RegistrationCopy {
  registrationFailed: (cause: string) => string;
  registrationCancelled: string;
  registration: {
    exit: (tool: string, status: number, side: string) => string;
    memory: (tool: string, side: string) => string;
    download: (file: string) => string;
    licence: string;
    worker: (side: string) => string;
    scanWorker: string;
    fit: string;
    unexpected: string;
  };
  dialog: { side: Record<Side, string> };
}

/** A failed registration's reason in the reader's language. */
export function registrationReason(copy: RegistrationCopy, failure: RegistrationFailure): string {
  const { registration: said, dialog } = copy;
  switch (failure.cause) {
    case 'cancelled':
      return copy.registrationCancelled;
    case 'exit':
      return copy.registrationFailed(
        said.exit(failure.tool, failure.status, dialog.side[failure.side]),
      );
    case 'memory':
      return copy.registrationFailed(said.memory(failure.tool, dialog.side[failure.side]));
    case 'download':
      return copy.registrationFailed(said.download(failure.file));
    case 'worker':
      return copy.registrationFailed(
        failure.side ? said.worker(dialog.side[failure.side]) : said.scanWorker,
      );
    default:
      return copy.registrationFailed(said[failure.cause]);
  }
}
