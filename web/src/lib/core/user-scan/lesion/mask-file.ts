// A lesion's outline from the reader's own mask file, and what keeps an outline from being used.
import { GRID } from '../anatomy.ts';
import { resample, type Grid } from '../conform.ts';
import type { Dims } from '../mesh.ts';
import { isMgh, mghToNifti } from '../mgh.ts';
import { readNifti } from '../../user-map/nifti.ts';
import { placedTwice } from '../placed-twice.ts';
import { midPlane } from './fill.ts';
import { closedBrain } from './outline.ts';

/**
 * Why a mask cannot be used: a file that holds no single 3-D volume Planum reads, or whose header
 * places it twice; no voxel above
 * one half, less than half of it in the brain, or so much of the brain that nothing fixes the plane
 * between the hemispheres.
 */
export type MaskProblem = 'unread' | 'empty' | 'off-brain' | 'extent';

/** The most of the labelled brain a lesion may take. */
const MOST_OF_BRAIN = 0.5;

/** What keeps `mask` from being a lesion of the brain `codes` label; null where nothing does. */
export function maskProblem(mask: Uint8Array, codes: Uint16Array): MaskProblem | null {
  const brain = closedBrain(codes);
  let voxels = 0;
  let inside = 0;
  let labelled = 0;
  let taken = 0;
  for (let v = 0; v < mask.length; v++) {
    if (codes[v]) labelled++;
    if (!mask[v]) continue;
    voxels++;
    inside += brain[v]!;
    if (codes[v]) taken++;
  }
  if (!voxels) return 'empty';
  if (2 * inside < voxels) return 'off-brain';
  if (taken > MOST_OF_BRAIN * labelled || !midPlane(codes, mask)) return 'extent';
  return null;
}

/**
 * The reader's mask on the scan's conformed grid, placed by its header as the scan is: every voxel
 * over one half is lesion, before and after the trilinear reading.
 */
export async function readMask(
  buffer: ArrayBuffer,
  name: string,
  { voxelToWorld }: Pick<Grid, 'voxelToWorld'>,
): Promise<Uint8Array<ArrayBuffer> | 'unread'> {
  let image: Awaited<ReturnType<typeof readNifti>>;
  try {
    const file = isMgh(name) ? await mghToNifti(buffer) : buffer;
    image = await readNifti(file, 'millimetres');
    if (await placedTwice(file, image)) return 'unread';
  } catch (error) {
    console.error(error);
    return 'unread';
  }
  if (image.volumes.length !== 1) return 'unread';
  const binary = Uint8Array.from(image.volumes[0]!, (value) => +(value > 0.5));
  return Uint8Array.from(
    resample(
      binary,
      { dims: image.shape as Dims, voxelToWorld: image.voxelToWorld },
      { dims: GRID, voxelToWorld },
    ),
    (value) => +(value > 0.5),
  );
}
