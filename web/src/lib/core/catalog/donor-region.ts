import type { Region } from '../../types/index.ts';

/** Whether a region may have a Donor tissue section, which then reads the published indexes to know. */
export const mayHaveDonorTissue = (region: Region | null): boolean =>
  region?.atlas === 'nextbrain' ||
  /^(aseg:midline:16|learning:.*(midbrain|pons|medulla))$/.test(region?.id ?? '');
