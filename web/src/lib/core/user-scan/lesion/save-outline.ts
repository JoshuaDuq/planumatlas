// An outline as a NIfTI file, for the reader's own editor.
import { resample, type Grid } from '../conform.ts';
import { NIFTI_HEADER_BYTES, writeNiftiHeader } from '../mgh.ts';
import { voxelSizes } from '../statistics.ts';
import { VIEW_SIZE } from '../view.ts';
import type { LesionReview } from './review.ts';

/** A volume of bytes on `grid` as an uncompressed NIfTI-1 file. */
export function byteNifti(
  bytes: Uint8Array,
  { dims, voxelToWorld }: Grid,
): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(NIFTI_HEADER_BYTES + bytes.length);
  writeNiftiHeader(out, dims, voxelSizes(voxelToWorld), { nifti: 2, bytes: 1 }, voxelToWorld);
  out.set(bytes, NIFTI_HEADER_BYTES);
  return out;
}

/** An outline as a gzipped mask on the scan's own grid, where an editor opens the two together. */
export async function savedOutline(
  outline: Uint8Array,
  { voxelToWorld, scan }: Pick<LesionReview, 'voxelToWorld' | 'scan'>,
): Promise<Uint8Array> {
  const own = resample(outline, { dims: [VIEW_SIZE, VIEW_SIZE, VIEW_SIZE], voxelToWorld }, scan);
  const file = byteNifti(
    Uint8Array.from(own, (value) => +(value > 0.5)),
    scan,
  );
  // NIFTI_INTENT_LABEL: a mask is not read back as a T1.
  new DataView(file.buffer).setInt16(68, 1002, true);
  const stream = new Blob([file]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
