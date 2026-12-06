/**
 * Why the reader's scan could not be segmented: this device, a model that could not be downloaded,
 * the file, a series, a header whose qform and sform place it apart, or the model run.
 */
export type ScanFailure = 'device' | 'download' | 'input' | 'series' | 'placement' | 'segmentation';

/** A scan that could not be segmented; its code crosses the worker boundary and names the reason. */
export class ScanError extends Error {
  readonly code: ScanFailure;

  constructor(code: ScanFailure, options?: ErrorOptions) {
    super(`The scan could not be segmented (${code})`, options);
    this.name = 'ScanError';
    this.code = code;
  }
}
