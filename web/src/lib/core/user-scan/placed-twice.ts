import { qformOverSform, type NiftiImage } from '../user-map/nifti.ts';

/** How far apart the two placements may put a corner of the volume, mm. */
const APART_MM = 0.1;

/**
 * Whether the header of `buffer`, read as `image` by its sform, holds a qform coded above it that puts
 * a corner of the volume elsewhere: programs then differ on where the volume lies.
 */
export async function placedTwice(
  buffer: ArrayBuffer,
  { shape, voxelToWorld }: Pick<NiftiImage, 'shape' | 'voxelToWorld'>,
): Promise<boolean> {
  const qform = await qformOverSform(buffer);
  if (!qform) return false;
  const at = (affine: number[][], voxel: number[]) =>
    [0, 1, 2].map(
      (r) =>
        affine[r]![0]! * voxel[0]! +
        affine[r]![1]! * voxel[1]! +
        affine[r]![2]! * voxel[2]! +
        affine[r]![3]!,
    );
  return ![0, 1, 2, 3, 4, 5, 6, 7].every((n) => {
    const voxel = shape.map((size, axis) => ((n >> axis) & 1) * (size - 1));
    const [a, b] = [at(voxelToWorld, voxel), at(qform, voxel)];
    return Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!) <= APART_MM;
  });
}
