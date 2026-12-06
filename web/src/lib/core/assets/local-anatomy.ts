import type { ManifestAnatomy } from '../../types/index.ts';

/** As `PublishedAnatomy`, without importing the loader: the i18n and build scripts import this module. */
type PublishedAnatomy = Pick<ManifestAnatomy, 'id' | 'display_name' | 'label' | 'individual'>;

/** The id the reader's scan is opened under; no published anatomy takes it. */
export const SCAN_ANATOMY = 'your-scan';

/**
 * An anatomy built in this page from the reader's own scan: its files are served from memory, under
 * a directory beside the published anatomies, for the page's life. Nothing is uploaded or stored.
 */
let opened: {
  anatomy: PublishedAnatomy;
  base: string;
  files: ReadonlyMap<string, ArrayBuffer>;
} | null = null;

/** Serve `files` by name under `base` (a directory URL), as the anatomy `anatomy`. */
export function serveLocalAnatomy(
  anatomy: PublishedAnatomy,
  base: URL,
  files: ReadonlyMap<string, ArrayBuffer>,
): void {
  opened = { anatomy, base: base.href, files };
}

/** The anatomy built from the reader's scan, or null before one is. */
export const localAnatomy = (): PublishedAnatomy | null => opened?.anatomy ?? null;

/** A local file's bytes, or undefined for any other URL. */
export function localFile(url: string | URL): ArrayBuffer | undefined {
  if (!opened) return undefined;
  const href = new URL(url, globalThis.location?.href).href;
  return href.startsWith(opened.base)
    ? opened.files.get(href.slice(opened.base.length))
    : undefined;
}
