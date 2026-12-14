import { gzipSync } from 'node:zlib';
import { BOX } from './mni.ts';

const SHAPE = [193, 229, 193] as const;
const ORIGIN_MM = [-96, -132, -78] as const;
const OFFSET = 352;

/** A NIfTI-1 header as FreeSurfer 8.2 writes the warp's, with no extension. */
export function warpHeader(): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(OFFSET);
  const view = new DataView(bytes.buffer);
  view.setInt32(0, 348, true);
  [5, ...SHAPE, 1, 3, 1, 1].forEach((value, n) => view.setInt16(40 + 2 * n, value, true));
  view.setInt16(68, 1006, true);
  view.setInt16(70, 16, true);
  view.setInt16(72, 32, true);
  for (let n = 0; n < 8; n++) view.setFloat32(76 + 4 * n, 1, true);
  view.setFloat32(108, OFFSET, true);
  view.setFloat32(112, Number.NaN, true);
  view.setInt16(252, 1, true);
  view.setInt16(254, 1, true);
  [0, 1, 2].forEach((row) =>
    [0, 1, 2, 3].forEach((column) =>
      view.setFloat32(
        280 + 16 * row + 4 * column,
        column === 3 ? ORIGIN_MM[row]! : row === column ? 1 : 0,
        true,
      ),
    ),
  );
  bytes.set([0x6e, 0x2b, 0x31, 0], 344);
  return bytes;
}

/**
 * The warp of a folder whose voxel (0, 0, 0) lies at `first` (scanner mm): inside FreeSurfer's crop
 * box each MNI point m holds `scanner(m)` − m, outside it the filler `first` − m.
 */
export function warpBytes(
  scanner: (m: readonly number[], out: number[]) => void,
  first: readonly number[],
): Uint8Array<ArrayBuffer> {
  const [sx, sy, sz] = SHAPE;
  const voxels = sx * sy * sz;
  const bytes = new Uint8Array(OFFSET + voxels * 3 * 4);
  bytes.set(warpHeader());
  const values = new Float32Array(bytes.buffer, OFFSET);
  const m = [0, 0, 0];
  const out = [0, 0, 0];
  for (let z = 0; z < sz; z++) {
    for (let y = 0; y < sy; y++) {
      for (let x = 0; x < sx; x++) {
        const inside = [x, y, z].every(
          (index, axis) => index >= BOX.low[axis]! && index <= BOX.high[axis]!,
        );
        [m[0], m[1], m[2]] = [ORIGIN_MM[0] + x, ORIGIN_MM[1] + y, ORIGIN_MM[2] + z];
        if (inside) scanner(m, out);
        else [out[0], out[1], out[2]] = first;
        const voxel = x + sx * (y + sy * z);
        for (let c = 0; c < 3; c++) values[voxel + voxels * c] = out[c]! - m[c]!;
      }
    }
  }
  return bytes;
}

/** As a .nii.gz, stored without compression so a test spends no time deflating. */
export function gzipped(bytes: Uint8Array): ArrayBuffer {
  const out = gzipSync(bytes, { level: 0 });
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}
