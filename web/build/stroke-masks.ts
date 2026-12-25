import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { restoreRuns } from '../src/lib/core/assets/runs-layout.ts';

/** The stroke-case masks each published anatomy's manifest names, which the site serves re-laid. */
export function maskFiles(publicDirectory: string): string[] {
  const read = <T>(path: string) =>
    JSON.parse(readFileSync(resolve(publicDirectory, path), 'utf8')) as T;
  return read<{ anatomies: { id: string }[] }>('models/anatomies.json').anatomies.flatMap(
    ({ id }) => {
      const { stroke_cases } = read<{ stroke_cases?: { masks: { file: string } } }>(
        `models/${id}/manifest.json`,
      );
      return stroke_cases ? [`models/${id}/${stroke_cases.masks.file}`] : [];
    },
  );
}

/** Published runs as the site serves them. Ones that do not come back byte for byte stop the build. */
export function layRuns(published: Uint8Array): Uint8Array<ArrayBuffer> {
  const runs = new Uint32Array(new Uint8Array(published).buffer);
  const layout = new Uint8Array(4 * runs.length);
  let end = 0;
  runs.forEach((value, at) => {
    const stored = at % 2 ? value : value - end;
    if (at % 2) end = runs[at - 1]! + value;
    for (let byte = 0; byte < 4; byte++) layout[at + byte * runs.length] = stored >>> (8 * byte);
  });
  if (!Buffer.from(restoreRuns(layout.buffer)).equals(published)) {
    throw new Error('The served masks do not give back the published runs.');
  }
  return layout;
}
