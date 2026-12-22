import { sha256Hex } from '../assets/asset-cache.ts';
import { GRID, surfaceRas, VOXEL_TO_SURFACE } from './anatomy.ts';

async function gzip(bytes: Uint8Array): Promise<ArrayBuffer> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

/**
 * A volume file and its record, as `volumes.json` and `tissue-labels.json` publish one: a crop of the
 * conformed grid at `corner`, or a volume of its own (`own`) whose voxels keep that grid's axes at
 * another spacing, its first voxel's centre at `corner` in conformed voxels.
 */
export async function volumeFile(
  file: string,
  data: Uint8Array | Uint16Array,
  shape: readonly number[],
  corner: readonly number[],
  own?: { spacing_mm: number },
) {
  const bytes = new Uint8Array(data.buffer as ArrayBuffer, data.byteOffset, data.byteLength);
  const compressed = await gzip(bytes);
  const [x, y, z] = corner as [number, number, number];
  const translation = surfaceRas(x, y, z);
  const spacing = own?.spacing_mm ?? 1;
  return {
    compressed,
    record: {
      file,
      shape,
      dtype: data instanceof Uint8Array ? '|u1' : '<u2',
      order: 'F',
      compression: 'gzip',
      byte_length: bytes.byteLength,
      sha256: await sha256Hex(compressed),
      decoded_sha256: await sha256Hex(bytes),
      voxel_to_surface_ras_mm: VOXEL_TO_SURFACE.map((row, r) =>
        r < 3 ? [row[0] * spacing, row[1] * spacing, row[2] * spacing, translation[r]] : [...row],
      ),
      voxel_spacing_mm: [spacing, spacing, spacing],
      source_shape: own ? shape : GRID,
      crop_corner_voxel: own ? [0, 0, 0] : corner,
    },
  };
}
