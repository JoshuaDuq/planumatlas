import { constants, gunzipSync, gzipSync } from 'node:zlib';
import { restoreTrk, tractLayout } from '../src/lib/core/assets/tract-layout.ts';

/** The published tract files among these paths, which the site serves re-laid (tract-layout.ts). */
export const tractFiles = (paths: string[]): string[] =>
  paths.filter((path) => path.startsWith('diffusion/') && path.endsWith('.trk.gz'));

/**
 * A published `.trk.gz` as the site serves it, about half its size. Run-length matching fits the byte
 * planes better than gzip's own search and takes a twentieth of the time. A file that does not give
 * back the published TRK byte for byte stops the build.
 */
export function compressTract(published: Uint8Array): Uint8Array {
  const trk = gunzipSync(published);
  const served = gzipSync(tractLayout(bufferOf(trk)), { strategy: constants.Z_RLE });
  if (!Buffer.from(restoreTrk(bufferOf(gunzipSync(served)))).equals(trk)) {
    throw new Error('The served tract file does not give back the published TRK.');
  }
  return served;
}

const bufferOf = (bytes: Uint8Array) => new Uint8Array(bytes).buffer;
