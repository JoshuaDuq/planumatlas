import { awaitsMeasures, localFile } from './local-anatomy.ts';
import PUBLISHED, { type PublishedRecord } from './published-files.ts';

export type AssetErrorCode = 'asset-fetch' | 'asset-updated';

/** Thrown for any published download: `asset-fetch` (network or HTTP) or `asset-updated` (bytes from another deploy). */
export class AssetError extends Error {
  code: AssetErrorCode;
  status?: number;

  constructor(
    code: AssetErrorCode,
    message: string,
    { status, cause }: { status?: number; cause?: unknown } = {},
  ) {
    super(message, { cause });
    this.name = 'AssetError';
    this.code = code;
    if (status !== undefined) this.status = status;
  }
}

/**
 * Revalidate even versioned URLs: the HTTP cache may hold bytes stored under
 * this URL before a deploy finished propagating, and the checksum would then
 * fail the page for a file the server already has right.
 */
const REVALIDATE = { cache: 'no-cache', priority: 'high' } as const;

/** The surface an anatomy's cortical layers share on the built site, beside them (shared-surface.ts). */
export const SURFACE_FILE = 'cortex-surface.glb';

/** What an anatomy's teaching set and NextBrain level both hold on the built site, beside them (spliced.ts). */
export const STRUCTURES_FILE = 'shared-structures.bin';

/**
 * The build's record of a published file, or null when there is no published
 * map or the file is the reader's own, measured or not (`local-anatomy.ts`). A file the map does
 * not list is an error: the viewer only asks for what the manifests name, and
 * those are in the map.
 */
export function publishedRecord(url: string | URL): PublishedRecord | null {
  if (!PUBLISHED.files || localFile(url) || awaitsMeasures(url)) return null;
  const address = new URL(url, globalThis.location?.href);
  const path = address.pathname.startsWith(PUBLISHED.base)
    ? decodeURIComponent(address.pathname.slice(PUBLISHED.base.length))
    : null;
  const record = path === null ? undefined : PUBLISHED.files[path];
  if (!record) throw new AssetError('asset-fetch', `Not a published file: ${address.pathname}`);
  return record;
}

/**
 * The 16-hex-digit version a published file's URL carries: its sha256's first digits
 * (scripts/published-version.mjs), so the map the app loads does not carry it twice.
 */
export const versionOf = (record: PublishedRecord): string => record.sha256.slice(0, 16);

/**
 * Adds the published files kept off the first visit's map: the anatomies other than the default,
 * before one of them is opened, every tract dataset, before its files are read, every anatomy's
 * atlas borders and overlaps, before one is drawn, and the Julich-Brain probabilities, before one is read.
 */
export async function loadOtherAnatomyFiles(): Promise<void> {
  if (!PUBLISHED.files) return;
  Object.assign(PUBLISHED.files, (await import('./published-elsewhere.ts')).default);
}

/** Each file carries its own content version, so a deploy re-downloads only what changed. */
function versioned(url: string | URL): string {
  const record = publishedRecord(url);
  if (!record) return String(url);
  const pinned = new URL(url, globalThis.location?.href);
  pinned.searchParams.set('v', versionOf(record));
  return pinned.href;
}

export const fetchPublished = (url: string | URL, options?: RequestInit): Promise<Response> =>
  fetch(versioned(url), { ...REVALIDATE, ...options });

/** How long the server has to answer before the connection counts as lost. */
const ANSWER_MS = 8000;

/** Whether the server that sent this page answers now. */
export async function serverAnswers(): Promise<boolean> {
  if (navigator.onLine === false) return false;
  return fetch(location.pathname, {
    method: 'HEAD',
    cache: 'no-store',
    signal: AbortSignal.timeout(ANSWER_MS),
  }).then(
    ({ ok }) => ok,
    () => false,
  );
}

let sayUnreachable = () => {};
/** What tells the reader that a reload was not made, because the server did not answer. */
export function onUnreachable(say: () => void): void {
  sayUnreachable = say;
}

/**
 * Reload without the stored anatomy. A retry follows a failure the reader
 * cannot diagnose, and a bad stored copy would otherwise fail the same way.
 */
export async function reloadWithoutStoredModels(): Promise<void> {
  // Offline, a reload would replace the working page with the browser's own error.
  if (!(await serverAnswers())) return sayUnreachable();
  if ('caches' in globalThis) {
    try {
      for (const name of await caches.keys()) {
        if (name.startsWith('planum-models')) await caches.delete(name);
      }
    } catch (error) {
      // Cache Storage blocked by the browser's storage settings: a plain reload is all there is.
      if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error;
    }
  }
  globalThis.location.reload();
}
