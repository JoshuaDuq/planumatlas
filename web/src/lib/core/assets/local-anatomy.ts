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

/** Files that replace the anatomy's when the app next opens: a scene never reads two builds. */
let staged: ReadonlyMap<string, ArrayBuffer> | null = null;

/** Serve `files` by name under `base` (a directory URL), as the anatomy `anatomy`. */
export function serveLocalAnatomy(
  anatomy: PublishedAnatomy,
  base: URL,
  files: ReadonlyMap<string, ArrayBuffer>,
): void {
  opened = { anatomy, base: base.href, files };
  staged = null;
}

/** Keep the anatomy's later build, with its registered atlases, for `adoptStagedFiles`. */
export function stageLocalFiles(files: ReadonlyMap<string, ArrayBuffer>): void {
  if (!opened) throw new Error('No local anatomy is open.');
  staged = files;
}

/** The later build waiting for the app's next opening, or null. */
export const stagedFiles = (): ReadonlyMap<string, ArrayBuffer> | null => staged;

/** As the app opens: the staged build, if any, becomes the anatomy's files. */
export function adoptStagedFiles(): void {
  if (!opened || !staged) return;
  opened = { ...opened, files: staged };
  staged = null;
}

/** The anatomy built from the reader's scan, or null before one is. */
export const localAnatomy = (): PublishedAnatomy | null => opened?.anatomy ?? null;

/** The open local anatomy's files by name, or null without one. */
export const localFiles = (): ReadonlyMap<string, ArrayBuffer> | null => opened?.files ?? null;

/** A local file's bytes, or undefined for any other URL. */
export function localFile(url: string | URL): ArrayBuffer | undefined {
  if (!opened) return undefined;
  const href = new URL(url, globalThis.location?.href).href;
  return href.startsWith(opened.base)
    ? opened.files.get(href.slice(opened.base.length))
    : undefined;
}
