/**
 * Why the reader's scan could not be segmented: this device, a model that could not be downloaded,
 * the file, a series, a statistical or label map, conflicting qform and sform, the model run, or a FreeSurfer
 * volume (mgh.ts) that is not one, is damaged, stores a type the scan is not read from, or states no
 * grid, or DICOM files (dicom.ts) that hold no image, do not convert, or convert to several volumes,
 * or a FreeSurfer subject folder (subject.ts) with missing or duplicate files, an unexpected grid,
 * or inconsistent surfaces, or a CerebNet file (subregions.ts) that is not a volume,
 * lies off the subject's grid or holds a label CerebNet does not write, or a ZIP archive (zip.ts)
 * that cannot be read, or an archive Planum saved (export.ts) that cannot be opened again: written
 * before it held what reopening needs, or lacking a file. Or the worker
 * processing the scan stopped, or the page could not fetch the code that runs a scan
 * (state/scan-run.ts), or a scan kept in this browser (state/kept-scan.ts) cannot be opened, kept
 * under an earlier format or with files the browser has lost, or the browser refused to keep one:
 * its storage for the site full, or another refusal. Or volumes given as a batch (batch.ts), which
 * measures subject folders alone, or an archive given beside other files or subjects: it is opened
 * alone. Or a TractSeg folder (tracts/folder.ts) given without an open scan, holding none of the
 * bundles drawn, or holding a tract or mask file that cannot be read. Or a NextBrain folder
 * (nextbrain/folder.ts) given without an open scan, among others, lacking a file, holding one that
 * cannot be read or a label its colour table lacks, or segmented from another scan.
 */
export type ScanFailure =
  | 'device'
  | 'download'
  | 'input'
  | 'series'
  | 'mapIntent'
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
  | 'subjectDuplicate'
  | 'subjectData'
  | 'subjectAnnotations'
  | 'subjectGrid'
  | 'subject'
  | 'subregionFile'
  | 'subregionGrid'
  | 'subregionLabels'
  | 'zip'
  | 'archiveOld'
  | 'archiveFile'
  | 'archiveChanged'
  | 'worker'
  | 'chunk'
  | 'keptOld'
  | 'keptFiles'
  | 'keepFull'
  | 'keepFailed'
  | 'removeFailed'
  | 'batchVolumes'
  | 'archiveAlone'
  | 'tractScan'
  | 'tractOnly'
  | 'tractAmbiguous'
  | 'tractFolder'
  | 'tractFile'
  | 'tractFit'
  | 'nextbrainScan'
  | 'nextbrainAmbiguous'
  | 'nextbrainFile'
  | 'nextbrainRead'
  | 'nextbrainLabels'
  | 'nextbrainMatch';

/**
 * A scan that could not be segmented; its code crosses the worker boundary and names the reason. It
 * loads with the page, apart from the rest of scan-error.ts, for the scan's store (BUILD-15).
 */
export class ScanError extends Error {
  readonly code: ScanFailure;
  /**
   * The file a `subjectFile`, `archiveFile`, `tractFile`, NextBrain or CerebNet failure names, by its
   * path in the folder; the scan's file a kept scan's failure names.
   */
  readonly file?: string;

  constructor(code: ScanFailure, options?: ErrorOptions & { file?: string }) {
    super(`The scan could not be segmented (${code})`, options);
    this.name = 'ScanError';
    this.code = code;
    this.file = options?.file;
  }
}

/** A chunk of the scan's code as it loads; one the browser could not fetch is a `chunk` failure. */
export const scanChunk = <T>(loading: Promise<T>): Promise<T> =>
  loading.catch((cause: unknown) => {
    throw new ScanError('chunk', { cause });
  });
