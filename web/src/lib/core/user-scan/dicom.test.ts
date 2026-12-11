import { describe, expect, it } from 'vitest';
import { undecodedLine } from './dicom.ts';

describe('undecodedLine', () => {
  // dcm2niix's wordings, as its WebAssembly holds them, filled in.
  const refusals = [
    "Unsupported transfer syntax '1.2.840.10008.1.2.1.99' (inflate files with 'dcmconv +te gz.dcm raw.dcm' or 'gdcmconv -w gz.dcm raw.dcm)'",
    "Unsupported transfer syntax '1.2.840.10008.1.2.4.100' (see www.nitrc.org/plugins/mwiki/index.php/dcm2nii:MainPage)",
    "1 Unable to decompress DICOM transfer syntax '1.2.840.10008.1.2.4.80'",
    'Unable to decode 16-bit images with Transfer Syntax 1.2.840.10008.1.2.4.51, decompress with dcmdjpg or gdcmconv',
  ];

  it('is the line that refuses a transfer syntax, in each of dcm2niix’s wordings', () => {
    for (const line of refusals)
      expect(undecodedLine(['Chris Rorden’s dcm2niiX', line])).toBe(line);
  });

  it('is none where dcm2niix only warns that a file states no transfer syntax', () => {
    expect(
      undecodedLine(['Missing transfer syntax: assuming default (1.2.840.10008.1.2)']),
    ).toBeUndefined();
  });
});
