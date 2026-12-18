import { localFiles, stagedFiles, stageLocalFiles } from '../../assets/local-anatomy.ts';
import { SCAN_TRACT_FILES } from '../../diffusion/scan-catalog.ts';
import { pathOf } from '../path-of.ts';
import { ScanError, workerUnloaded } from '../scan-error.ts';
import { TRACTSEG_BUNDLES } from './bundles.ts';
import type { TractInput } from './build.ts';
import type { TractFolder } from './folder.ts';
import type { TractReply } from './worker.ts';

/** Two files of a scan hold the same bytes. */
function sameBytes(a: ArrayBuffer | undefined, b: ArrayBuffer): boolean {
  if (!a || a.byteLength !== b.byteLength) return false;
  if (a === b) return true;
  const [x, y] = [new Uint8Array(a), new Uint8Array(b)];
  return x.every((byte, index) => byte === y[index]);
}

/**
 * Where the scan's grid lies on the scanner, which the tracts are placed in. With its T1 it names
 * the scan: a later build crops the labels again to hold its lobules (files.ts), so the labels'
 * file and their record change while the scan does not.
 */
const placement = (volumes: ArrayBuffer | undefined) =>
  volumes &&
  JSON.stringify(
    (JSON.parse(new TextDecoder().decode(volumes)) as { grid_to_scanner_ras_mm: unknown })
      .grid_to_scanner_ras_mm,
  );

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
  const scan = stagedFiles() ?? localFiles();
  const volumes = scan?.get('volumes.json');
  const labels = scan?.get('aseg.volume');
  const t1 = scan?.get('mri.volume');
  if (!scan || !volumes || !labels || !t1) throw new ScanError('tractScan');
  const placed = placement(volumes);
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
    volumes: volumes.slice(0),
    labels: labels.slice(0),
  };
  if (signal.aborted) return false;
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  try {
    const built = await new Promise<[string, ArrayBuffer][] | null>((resolve, reject) => {
      signal.addEventListener('abort', () => resolve(null), { once: true });
      worker.onerror = (event) =>
        reject(
          new ScanError(workerUnloaded(event) ? 'chunk' : 'worker', {
            cause: event.error ?? event.message,
          }),
        );
      worker.onmessageerror = () => reject(new ScanError('worker'));
      worker.onmessage = ({ data }: MessageEvent<TractReply>) => {
        if (data.kind === 'progress') return onProgress(data.share);
        if (data.kind === 'built') return resolve(data.files);
        reject(data.scan ? new ScanError(data.scan, { file: data.file }) : new Error(data.error));
      };
      worker.postMessage(input, [
        input.volumes,
        input.labels,
        ...input.masks.map(({ buffer }) => buffer),
        ...input.tracks.map(({ buffer }) => buffer),
      ]);
    });
    const now = stagedFiles() ?? localFiles();
    if (
      !built ||
      !now ||
      !sameBytes(now.get('mri.volume'), t1) ||
      placement(now.get('volumes.json')) !== placed
    )
      return false;
    stageLocalFiles(
      new Map([...[...now].filter(([file]) => !file.startsWith(SCAN_TRACT_FILES)), ...built]),
    );
    return true;
  } finally {
    worker.terminate();
  }
}
