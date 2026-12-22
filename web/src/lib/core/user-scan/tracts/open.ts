import { stageLocalFiles } from '../../assets/local-anatomy.ts';
import { SCAN_TRACT_FILES } from '../../diffusion/scan-catalog.ts';
import { pathOf } from '../path-of.ts';
import { builtBy, openScan } from '../add-folder.ts';
import { ScanError } from '../scan-error.ts';
import { TRACTSEG_BUNDLES } from './bundles.ts';
import type { TractInput } from './build.ts';
import type { TractFolder } from './folder.ts';

/**
 * Places a TractSeg folder's tracts on the open scan (build.ts, in a worker) and stages the scan's
 * files with them for the app's next opening, in place of any tracts placed before. A build of the
 * same scan staged meanwhile (its lobules, its registered atlases) takes them too. False where
 * nothing was staged: `signal` aborted, or another scan took the open one's place meanwhile.
 */
export async function placeTracts(
  folder: TractFolder,
  name: string,
  onProgress: (share: number) => void,
  signal: AbortSignal,
): Promise<boolean> {
  const scan = openScan('tractScan');
  const drawn = [...folder.tracks].filter(([bundle]) => TRACTSEG_BUNDLES.has(bundle));
  if (!drawn.length || !folder.masks.length) throw new ScanError('tractFolder');
  const input: TractInput = {
    folder: name,
    masks: await Promise.all(
      folder.masks.map(async (file) => ({ name: pathOf(file), buffer: await file.arrayBuffer() })),
    ),
    tracks: await Promise.all(
      drawn.map(async ([bundle, file]) => ({
        bundle,
        name: pathOf(file),
        buffer: await file.arrayBuffer(),
      })),
    ),
    others: [...folder.tracks.keys()].filter((bundle) => !TRACTSEG_BUNDLES.has(bundle)),
    // The worker gets copies: the scan's own files stay served.
    volumes: scan.volumes.slice(0),
    labels: scan.labels.slice(0),
  };
  if (signal.aborted) return false;
  const built = await builtBy<{ files: [string, ArrayBuffer][] }>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    input,
    [
      input.volumes,
      input.labels,
      ...input.masks.map(({ buffer }) => buffer),
      ...input.tracks.map(({ buffer }) => buffer),
    ],
    onProgress,
    signal,
  );
  const now = built && scan.now();
  if (!now) return false;
  stageLocalFiles(
    new Map([...[...now].filter(([file]) => !file.startsWith(SCAN_TRACT_FILES)), ...built.files]),
  );
  return true;
}
