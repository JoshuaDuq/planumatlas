/**
 * Why the reader's scan could not be segmented: this device, a model that could not be downloaded,
 * the file, a series, a header whose qform and sform place it apart, the model run, or a FreeSurfer
 * volume (mgh.ts) that is not one, is damaged, stores a type the scan is not read from, or states no
 * grid, or DICOM files (dicom.ts) that hold no image, do not convert, or convert to several volumes,
 * or a FreeSurfer subject folder (subject.ts) that holds several subjects, lacks a file, is not on
 * the conformed grid, or whose files do not describe one subject, or a CerebNet file (subregions.ts)
 * that is not a volume, lies off the subject's grid or holds a label CerebNet does not write, or a ZIP
 * archive (zip.ts) that cannot be read, or an archive Planum saved (export.ts) that cannot be opened
 * again: written before it held what reopening needs, without fitted surfaces, or lacking a file.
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
  | 'subjects'
  | 'subjectFile'
  | 'subjectGrid'
  | 'subject'
  | 'subregionFile'
  | 'subregionGrid'
  | 'subregionLabels'
  | 'zip'
  | 'archiveOld'
  | 'archiveLabels'
  | 'archiveFile';

/** A scan that could not be segmented; its code crosses the worker boundary and names the reason. */
export class ScanError extends Error {
  readonly code: ScanFailure;
  /** The file a `subjectFile`, `archiveFile` or CerebNet failure names, by its path in the folder. */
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
