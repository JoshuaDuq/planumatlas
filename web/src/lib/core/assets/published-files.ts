/** One published file: its sha256 and its decoded byte size. */
export interface PublishedRecord {
  sha256: string;
  size: number;
  /** A `.gz` file's contents: a server may send it with `Content-Encoding: gzip`, and the browser then hands those over. */
  gunzipped?: { sha256: string; size: number };
  /** Served as what it adds to its anatomy's surface (`SURFACE_FILE`). */
  onSurface?: true;
  /** Served without the bytes it shares with another detail level (`STRUCTURES_FILE`). */
  onStructures?: true;
  /** Served in a smaller layout, which its loader puts back. */
  laid?: true;
}

export interface WorkerVersions {
  base: string;
  files: Record<string, string>;
  gunzipped: Record<string, string>;
  /** Every file of this build under `assets/`, from the published root. */
  shell: string[];
}

export interface PublishedFiles {
  base: string;
  files: Record<string, PublishedRecord> | null;
}

/**
 * Every published file's version, sha256 and decoded size, keyed by its path
 * from `public/`. The build (build/published-files.ts) replaces this module with
 * the map; without it (Node tests, an embedder's own bundler) `files` stays null
 * and requests go out unversioned and unverified.
 */
const PUBLISHED: PublishedFiles = { base: '/', files: null };

export default PUBLISHED;
