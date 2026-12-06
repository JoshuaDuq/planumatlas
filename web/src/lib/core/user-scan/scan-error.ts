/**
 * Why the reader's scan could not be segmented: this device, a model that could not be downloaded,
 * the file, a series, a header whose qform and sform place it apart, the model run, or a FreeSurfer
 * volume (mgh.ts) that is not one, is damaged, stores a type the scan is not read from, or states no
 * grid.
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
  | 'mghGrid';

/** A scan that could not be segmented; its code crosses the worker boundary and names the reason. */
export class ScanError extends Error {
  readonly code: ScanFailure;

  constructor(code: ScanFailure, options?: ErrorOptions) {
    super(`The scan could not be segmented (${code})`, options);
    this.name = 'ScanError';
    this.code = code;
  }
}
