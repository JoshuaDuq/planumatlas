import { fetchAsset, sha256Hex } from '../assets/asset-cache.ts';
import { workerLoadFailure } from '../assets/worker-load.ts';
import type { FieldReply } from './field-worker.ts';

/** What a published record says of its gzip-compressed field. */
interface FieldFile {
  file: string;
  compression: string;
  decoded_sha256: string;
}

/**
 * A published field's contents, downloaded, decoded in a worker of its own and checked against the
 * record. The site may serve the file in a layout of its own (field-layout.ts), so what is checked
 * here is the contents; the download is checked against the build's own record (asset-cache.ts).
 */
export async function loadFieldFile(
  record: FieldFile,
  baseUrl: string | URL,
): Promise<ArrayBuffer> {
  if (record.compression !== 'gzip') {
    throw new Error(`Unsupported compression: ${record.compression}`);
  }
  // Started with the download, so that it waits for it and not it for the worker.
  const worker = new Worker(new URL('./field-worker.ts', import.meta.url), { type: 'module' });
  try {
    const decoded = new Promise<ArrayBuffer>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<FieldReply>) =>
        'error' in data ? reject(new Error(data.error)) : resolve(data.field);
      worker.onerror = (event) =>
        reject(
          workerLoadFailure(event, 'field') ??
            new Error(event.message || 'The field worker failed.', { cause: event }),
        );
    });
    // Copied, not transferred: another caller may be waiting for the same download.
    const sent = fetchAsset(new URL(record.file, baseUrl)).then((bytes) =>
      worker.postMessage(bytes),
    );
    const [field] = await Promise.all([decoded, sent]);
    if ((await sha256Hex(field)) !== record.decoded_sha256) {
      throw new Error(`${record.file} failed its integrity check.`);
    }
    return field;
  } finally {
    worker.terminate();
  }
}
