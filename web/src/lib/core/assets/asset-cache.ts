import { localFile, measuredLocalFile } from './local-anatomy.ts';
import {
  AssetError,
  fetchPublished,
  forgetStored,
  publishedRecord,
  versionOf,
} from './published-assets.ts';

/**
 * One in-flight request per URL.
 *
 * The head script starts the anatomy downloads before this module graph has
 * even parsed. Those Response promises live on `globalThis.__planumAssets`
 * and are consumed here so a second fetch of the same 25 MB file never opens.
 */
declare global {
  var __planumAssets: Record<string, Promise<Response>> | undefined;
}

export interface AssetProgress {
  loaded: number;
  total: number;
}

type ProgressListener = (event: AssetProgress) => void;

interface Transfer {
  key: string;
  promise: Promise<ArrayBuffer>;
  listeners: ProgressListener[];
  /** Fetched ahead of need: it gives way while a file the reader waits for is downloading. */
  ahead: boolean;
  /** Its body has been left unread, which a server may answer by closing it. */
  paused: boolean;
  /** Ends the request under way, which is then sent again in its turn (`giveWay`). */
  request: AbortController;
}

const inflight = new Map<string, Transfer>();

/** Downloads the reader waits for, and the ones fetched ahead that wait on them. */
const awaited = new Set<Transfer>();
/** Loads the reader waits for that may share, stage by stage, what a prefetch asks for. */
let sharing = 0;
let held: (() => void)[] = [];

function release() {
  const resumed = held;
  held = [];
  for (const resume of resumed) resume();
}

/** Resolves once a file fetched ahead may take the line. Unread, its stream stops the server. */
async function turn(transfer: Transfer): Promise<void> {
  while (transfer.ahead && awaited.size && !sharing) {
    transfer.paused = true;
    await new Promise<void>((resolve) => held.push(resolve));
  }
}

/** Counts a transfer among those the reader waits for until it ends. */
function awaitTransfer(transfer: Transfer): void {
  transfer.ahead = false;
  awaited.add(transfer);
  release();
  const settled = () => stopAwaiting(transfer);
  transfer.promise.then(settled, settled);
}

function stopAwaiting(transfer: Transfer): void {
  if (awaited.delete(transfer) && !awaited.size) release();
}

/**
 * The reader now waits for `files`, by the end of their paths, if they are being fetched ahead. For a
 * loader that shares its own request, so the reader's never reaches `fetchAsset`.
 */
export function hasten(...files: string[]): void {
  for (const [key, transfer] of inflight) {
    if (transfer.ahead && files.some((file) => key.endsWith(`/${file}`))) awaitTransfer(transfer);
  }
}

/**
 * The reader no longer waits for `files`, by the end of their paths: each becomes a file fetched ahead.
 * Its request is closed, since the browser can go on receiving a body left unread, and is sent again
 * once nothing the reader waits for is downloading, so whoever still holds the promise gets the file.
 */
export function giveWay(...files: string[]): void {
  for (const transfer of awaited) {
    if (!files.some((file) => transfer.key.endsWith(`/${file}`))) continue;
    transfer.ahead = true;
    stopAwaiting(transfer);
    if (awaited.size) transfer.request.abort();
  }
}

/** Runs a load the reader waits for: until it ends, nothing fetched ahead gives way. */
export async function withoutGivingWay<T>(run: () => Promise<T>): Promise<T> {
  sharing += 1;
  release();
  try {
    return await run();
  } finally {
    sharing -= 1;
  }
}

/** A verified download the service worker never saw, as the page received it. */
export interface UnseenFile {
  /** The versioned URL it was requested at, the worker's storage key. */
  url: string;
  headers: [string, string][];
  body: Blob;
}

const unseen: UnseenFile[] = [];
let handOver: ((file: UnseenFile) => void) | null = null;
let released = false;

/**
 * The built site registers a service worker only after it has started (keep-cached.ts), so the
 * first visit's downloads pass it by. Those are kept until `store` takes them, then handed over as
 * they finish; the worker stores each only if its bytes hash to its own published record.
 */
export function handOverUnseen(store: (file: UnseenFile) => void): void {
  handOver = store;
  for (const file of unseen.splice(0)) store(file);
}

/**
 * No worker will take them, because registration failed or the app did not start: drop the copies
 * and keep no more.
 */
export function releaseUnseen(): void {
  released = true;
  unseen.length = 0;
}

export async function sha256Hex(buffer: BufferSource): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * `size` is the decoded byte count the build recorded. Content-Length is only
 * a fallback, and never under Content-Encoding: it then counts the gzip
 * bytes while the stream yields decoded ones, and the bar passes 100%.
 */
async function readWithProgress(
  response: Response,
  onChunk: ProgressListener,
  size: number | undefined,
  transfer: Transfer,
): Promise<ArrayBuffer> {
  const length = response.headers.get('Content-Encoding')
    ? 0
    : Number(response.headers.get('Content-Length'));
  const total = size ?? (length || 0);
  if (!response.body) {
    const buffer = await response.arrayBuffer();
    onChunk({ loaded: buffer.byteLength, total: total || buffer.byteLength });
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    await turn(transfer);
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    if (total) onChunk({ loaded, total });
  }
  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  onChunk({ loaded, total: total || loaded });
  return bytes.buffer;
}

async function download(
  key: string,
  early: Promise<Response> | undefined,
  notify: ProgressListener,
  priority: RequestPriority | undefined,
  transfer: Transfer,
): Promise<ArrayBuffer> {
  const record = publishedRecord(key);
  const passesWorker =
    import.meta.env.PROD && 'serviceWorker' in navigator && !navigator.serviceWorker.controller;
  let expected: { sha256: string; size: number } | undefined = record ?? undefined;
  const receive = async (early?: Promise<Response>) => {
    const { signal } = (transfer.request = new AbortController());
    await turn(transfer);
    transfer.paused = false;
    const response = early
      ? await early
      : await fetchPublished(key, { signal, ...(priority && { priority }) });
    if (!response.ok) {
      throw new AssetError(
        'asset-fetch',
        `Asset request failed: HTTP ${response.status} (${key})`,
        {
          status: response.status,
        },
      );
    }
    // A `.gz` file sent with Content-Encoding arrives as its contents.
    if (record?.gunzipped && response.headers.get('Content-Encoding')) expected = record.gunzipped;
    return { response, buffer: await readWithProgress(response, notify, expected?.size, transfer) };
  };
  // fetch and a dropped body stream both reject with a TypeError.
  const failed = (error: unknown): never => {
    if (!(error instanceof TypeError)) throw error;
    throw new AssetError('asset-fetch', `Asset download failed: ${key}`, { cause: error });
  };
  const receiveInTurn = async (early?: Promise<Response>): ReturnType<typeof receive> => {
    try {
      return await receive(early);
    } catch (error) {
      if (!transfer.request.signal.aborted) throw error;
      return receiveInTurn();
    }
  };
  const { response, buffer } = await receiveInTurn(early)
    // Closed while it waited its turn: asked for once more.
    .catch((error: unknown) =>
      transfer.paused && error instanceof TypeError ? receiveInTurn() : failed(error),
    )
    .catch(failed);
  if (expected && (await sha256Hex(buffer)) !== expected.sha256) {
    await forgetStored(key);
    throw new AssetError('asset-updated', `Published file changed since this page loaded: ${key}`);
  }
  // Released while this one downloaded: nothing will take it.
  if (record && passesWorker && !released) {
    const url = new URL(key);
    url.searchParams.set('v', versionOf(record));
    // A copy, so the worker gets the bytes as verified whatever callers do with the buffer.
    const file = { url: url.href, headers: [...response.headers], body: new Blob([buffer]) };
    if (!handOver) unseen.push(file);
    else {
      // Storing for the next visit must not fail this one's verified load.
      try {
        handOver(file);
      } catch (error) {
        console.warn('Service worker hand-over failed:', error);
      }
    }
  }
  return buffer;
}

/**
 * The verified bytes of one published file, as an ArrayBuffer shared by concurrent callers. A
 * prefetch asks for `low` priority and pauses while any other file is downloading; a caller that
 * joins it waits on that same request, which then pauses for nothing.
 */
export function fetchAsset(
  url: string | URL,
  {
    onProgress,
    priority,
  }: { onProgress?: ProgressListener | undefined; priority?: RequestPriority | undefined } = {},
): Promise<ArrayBuffer> {
  const key = new URL(url, globalThis.location?.href).href;
  // The reader's own anatomy is in memory; each caller gets a copy it may transfer. A file its
  // measures give is waited for.
  const local = localFile(key);
  if (local) {
    onProgress?.({ loaded: local.byteLength, total: local.byteLength });
    return Promise.resolve(local.slice(0));
  }
  const measured = measuredLocalFile(key);
  if (measured) {
    return measured.then((bytes) => {
      onProgress?.({ loaded: bytes.byteLength, total: bytes.byteLength });
      return bytes.slice(0);
    });
  }
  const existing = inflight.get(key);
  if (existing) {
    if (onProgress) existing.listeners.push(onProgress);
    if (existing.ahead && priority !== 'low') awaitTransfer(existing);
    return existing.promise;
  }
  const listeners = onProgress ? [onProgress] : [];
  const notify: ProgressListener = (event) => {
    for (const listener of listeners) listener(event);
  };
  const early = globalThis.__planumAssets?.[key];
  if (early) delete globalThis.__planumAssets![key];
  const transfer = { key, listeners, ahead: priority === 'low', paused: false } as Transfer;
  transfer.promise = download(key, early, notify, priority, transfer).finally(() =>
    inflight.delete(key),
  );
  inflight.set(key, transfer);
  if (!transfer.ahead) awaitTransfer(transfer);
  return transfer.promise;
}
