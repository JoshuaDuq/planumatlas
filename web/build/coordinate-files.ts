import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { constants, gunzipSync, gzipSync } from 'node:zlib';
import { fieldLayout, restoreField } from '../src/lib/core/coordinates/field-layout.ts';
import type { Manifest } from '../src/lib/types/index.ts';

/** The shape of each published coordinate field, by path, which the site serves re-laid (field-layout.ts). */
export function coordinateFields(publicDirectory: string): Map<string, readonly number[]> {
  const read = <T>(path: string) =>
    JSON.parse(readFileSync(resolve(publicDirectory, path), 'utf8')) as T;
  const { anatomies } = read<{ anatomies: { id: string }[] }>('models/anatomies.json');
  return new Map(
    anatomies.flatMap(({ id }) =>
      (read<Manifest>(`models/${id}/manifest.json`).coordinate_spaces?.spaces ?? []).flatMap(
        ({ field }): [string, readonly number[]][] =>
          field ? [[`models/${id}/${field.file}`, field.shape]] : [],
      ),
    ),
  );
}

/**
 * A published coordinate field as the site serves it, about a third of its size; run-length matching
 * fits the byte planes better than gzip's own search. A file that does not give back the published
 * displacements byte for byte stops the build.
 */
export function compressField(published: Uint8Array, shape: readonly number[]): Uint8Array {
  const field = gunzipSync(published);
  const served = gzipSync(fieldLayout(field, shape), { strategy: constants.Z_RLE });
  if (!field.equals(restoreField(gunzipSync(served)))) {
    throw new Error('The served coordinate field does not give back the published one.');
  }
  return served;
}
