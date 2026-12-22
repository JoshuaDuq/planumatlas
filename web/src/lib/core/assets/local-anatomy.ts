import type { ManifestAnatomy, Region } from '../../types/index.ts';

/** As `PublishedAnatomy`, without importing the loader: the i18n and build scripts import this module. */
type PublishedAnatomy = Pick<ManifestAnatomy, 'id' | 'display_name' | 'label' | 'individual'>;

/** The id the reader's scan is opened under; no published anatomy takes it. */
export const SCAN_ANATOMY = 'your-scan';

/** The detail level, cut atlas and region atlas a scan's cerebellar lobules are drawn as. */
export const SUBREGION_LEVEL = 'subregions';
/** The detail level and cut atlas of a NextBrain folder on the scan, under the published level's id. */
export const NEXTBRAIN_LEVEL = 'nextbrain';
/** A NextBrain region of the scan: placed by fitting the atlas, with no volume stated. */
export const atlasEstimate = (anatomy: string | undefined, region: Pick<Region, 'atlas'>) =>
  anatomy === SCAN_ANATOMY && region.atlas === NEXTBRAIN_LEVEL;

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

/** While the open anatomy's measures are made: settled once their files are served too. */
let measuring: {
  done: Promise<ReadonlyMap<string, ArrayBuffer>>;
  resolve: (files: ReadonlyMap<string, ArrayBuffer>) => void;
  reject: (error: unknown) => void;
} | null = null;
/** Why the open anatomy's measures failed: a file they were to give is refused with it. */
let unmeasured: { error: unknown } | null = null;

/**
 * Serve `files` by name under `base` (a directory URL), as the anatomy `anatomy`. Files still to be
 * `measured` follow (`completeLocalFiles`), and a fetch of one waits for them (`measuredLocalFile`).
 */
export function serveLocalAnatomy(
  anatomy: PublishedAnatomy,
  base: URL,
  files: ReadonlyMap<string, ArrayBuffer>,
  measured = true,
): void {
  if (measuring) throw new Error('The open local anatomy is still being measured.');
  opened = { anatomy, base: base.href, files };
  staged = null;
  unmeasured = null;
  if (measured) return;
  let resolve!: (files: ReadonlyMap<string, ArrayBuffer>) => void;
  let reject!: (error: unknown) => void;
  const done = new Promise<ReadonlyMap<string, ArrayBuffer>>(
    (yes, no) => ((resolve = yes), (reject = no)),
  );
  // A failure reaches each file waited for (`measuredLocalFile`); the store reports it.
  done.catch(() => {});
  measuring = { done, resolve, reject };
}

const parsedManifest = (bytes: ArrayBuffer | undefined) => {
  if (!bytes) throw new Error('The local anatomy has no manifest.');
  const { coordinate_spaces: _spaces, ...rest } = JSON.parse(new TextDecoder().decode(bytes)) as {
    coordinate_spaces?: unknown;
  };
  return JSON.stringify(rest);
};

/**
 * The open anatomy's measures are made: `given` joins its files. Those it opened on stay as they
 * were, but for the manifest, which a template's space adds to (user-scan/files.ts `ScanBuild`).
 */
export function completeLocalFiles(given: ReadonlyMap<string, ArrayBuffer>): void {
  if (!opened || !measuring) throw new Error('No local anatomy is being measured.');
  for (const name of given.keys()) {
    if (name !== 'manifest.json' && opened.files.has(name))
      throw new Error(`The measures give ${name} again`);
  }
  if (
    given.has('manifest.json') &&
    parsedManifest(given.get('manifest.json')) !== parsedManifest(opened.files.get('manifest.json'))
  ) {
    throw new Error('The measures change the manifest beyond its coordinate spaces');
  }
  opened = { ...opened, files: new Map([...opened.files, ...given]) };
  measuring.resolve(opened.files);
  measuring = null;
}

/** The open anatomy's measures failed: what waits on them, or asks for them later, gets `error`. */
export function failLocalFiles(error: unknown): void {
  if (!measuring) throw new Error('No local anatomy is being measured.');
  measuring.reject(error);
  measuring = null;
  unmeasured = { error };
}

/** The open local anatomy is still being measured. */
export const measuringLocalFiles = (): boolean => measuring !== null;

/** The open anatomy's files once its measures are among them. */
export async function measuredLocalFiles(): Promise<ReadonlyMap<string, ArrayBuffer>> {
  // Capture the files immediately when complete. Another scan may open before the caller resumes.
  if (measuring) return measuring.done;
  if (unmeasured) throw unmeasured.error;
  if (!opened) throw new Error('No local anatomy is open.');
  return opened.files;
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

/** A local file's name, or undefined for any other URL. */
function localName(url: string | URL): string | undefined {
  if (!opened) return undefined;
  const href = new URL(url, globalThis.location?.href).href;
  return href.startsWith(opened.base) ? href.slice(opened.base.length) : undefined;
}

/** A local file's bytes, or undefined for any other URL. */
export function localFile(url: string | URL): ArrayBuffer | undefined {
  const name = localName(url);
  return name === undefined ? undefined : opened!.files.get(name);
}

/** The URL names a file of the open anatomy that its measures are still to give. */
export function awaitsMeasures(url: string | URL): boolean {
  const name = localName(url);
  return measuring !== null && name !== undefined && !opened!.files.has(name);
}

/**
 * A file the open anatomy's measures give, once they have, or their failure where they failed;
 * undefined for any other URL, or where no measures are being made.
 */
export function measuredLocalFile(url: string | URL): Promise<ArrayBuffer> | undefined {
  const name = localName(url);
  if (unmeasured && name !== undefined && !opened!.files.has(name)) {
    return Promise.reject(unmeasured.error);
  }
  if (!awaitsMeasures(url)) return undefined;
  return measuring!.done.then((files) => {
    const bytes = files.get(name!);
    if (!bytes) throw new Error(`${name} is not a file of the local anatomy`);
    return bytes;
  });
}
