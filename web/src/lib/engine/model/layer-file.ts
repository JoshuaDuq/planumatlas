import { fetchAsset } from '../../core/assets/asset-cache.ts';
import {
  publishedRecord,
  STRUCTURES_FILE,
  SURFACE_FILE,
} from '../../core/assets/published-assets.ts';
import type { LoadProgress } from '../../types/index.ts';
import { workerLoadFailure } from '../../core/assets/worker-load.ts';
import type { ProgressCallback } from './progress.ts';
import type { SurfaceJob, SurfaceReply } from './surface-worker.ts';

/**
 * A model layer's GLB. One the site serves as what it adds to its anatomy's surface, or without the
 * structures another level holds too, is put back together in a worker of its own, which leaves with
 * the surface it decoded.
 */
export async function fetchLayer(
  url: URL,
  {
    onProgress,
    priority,
  }: { onProgress?: ProgressCallback | undefined; priority?: RequestPriority | undefined } = {},
): Promise<ArrayBuffer> {
  const record = publishedRecord(url);
  if (!record?.onSurface && !record?.onStructures) return fetchAsset(url, { onProgress, priority });
  const shares = record.onSurface ? 'surface' : 'structures';
  const sharedUrl = new URL(record.onSurface ? SURFACE_FILE : STRUCTURES_FILE, url);
  const total = record.size + publishedRecord(sharedUrl)!.size;
  const loaded = { shared: 0, part: 0 };
  let settled = false;
  const download = (file: URL, name: keyof typeof loaded) =>
    fetchAsset(file, {
      priority,
      onProgress: (event: LoadProgress) => {
        loaded[name] = event.loaded;
        // One file may go on arriving after the other has failed the layer.
        if (!settled) onProgress?.({ loaded: loaded.shared + loaded.part, total });
      },
    });
  // Started with the downloads, so that it waits for them and not they for it.
  const worker = new Worker(new URL('./surface-worker.ts', import.meta.url), { type: 'module' });
  try {
    const restored = new Promise<ArrayBuffer>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<SurfaceReply>) =>
        'error' in data ? reject(new Error(data.error)) : resolve(data.glb);
      worker.onerror = (event) =>
        reject(
          workerLoadFailure(event, 'surface') ??
            new Error(event.message || 'The surface worker failed.', { cause: event }),
        );
    });
    const sent = Promise.all([download(sharedUrl, 'shared'), download(url, 'part')]).then(
      // Copied, not transferred: another layer may be waiting for the same shared file.
      ([shared, part]) => worker.postMessage({ shares, shared, part } satisfies SurfaceJob),
    );
    return (await Promise.all([restored, sent]))[0];
  } finally {
    settled = true;
    worker.terminate();
  }
}
