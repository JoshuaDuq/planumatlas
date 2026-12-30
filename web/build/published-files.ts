import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePath, transformWithOxc, type Plugin, type ResolvedConfig } from 'vite';
import {
  PUBLISHED_TREES,
  publishedFiles,
  publishedRecord,
  recordOf,
} from '../../scripts/published-version.mjs';
import type { WorkerVersions } from '../src/lib/core/assets/published-files.ts';
import { servedTract } from '../src/lib/core/assets/served-tract.ts';
import { compressField, coordinateFields } from './coordinate-files.ts';
import { compressGlb, modelLayers } from './meshopt-glb.ts';
import { sharingLevels, splitLevels } from './shared-structures.ts';
import { shareSurface, sharingLayers } from './shared-surface-glb.ts';
import { ASSET_BASE } from './site.ts';
import { layRuns, maskFiles } from './stroke-masks.ts';
import { compressTract, tractFiles, tractVertices } from './tract-files.ts';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
const publicDirectory = resolve(webRoot, '../public');
// As Vite writes module ids: with forward slashes, on Windows too.
const publishedModule = normalizePath(resolve(webRoot, 'src/lib/core/assets/published-files.ts'));
const elsewhereModule = normalizePath(
  resolve(webRoot, 'src/lib/core/assets/published-elsewhere.ts'),
);
const serviceWorkerSource = resolve(webRoot, 'src/service-worker.ts');
const prefetchSource = resolve(webRoot, 'src/boot/prefetch.js');

/** The build's record: the app's, with the version the head script and the service worker are given. */
type Published = ReturnType<typeof publishedFiles>;

export type { WorkerVersions };

/**
 * The map the service worker is built with: every file's version, the contents' version of each
 * `.gz`, and the build's own files (`shell`), which it stores at install.
 */
export function workerVersions(published: Published, shell: string[]): WorkerVersions {
  return {
    base: ASSET_BASE,
    files: Object.fromEntries(
      Object.entries(published).map(([path, { version }]) => [path, version]),
    ),
    gunzipped: Object.fromEntries(
      Object.entries(published).flatMap(([path, { gunzipped }]) =>
        gunzipped ? [[path, gunzipped.sha256.slice(0, 16)]] : [],
      ),
    ),
    shell,
  };
}

/** The head script starts anatomy downloads only, so it needs no diffusion versions. */
export function headVersions(published: Published): Record<string, string> {
  return Object.fromEntries(
    Object.entries(published)
      .filter(([path]) => path.startsWith('models/'))
      .map(([path, { version }]) => [path, version]),
  );
}

/** JSON text without the whitespace between its tokens, each kept as written: a number is never rewritten. */
export const compactJson = (text: string): string =>
  text.replace(/"(?:[^"\\]|\\.)*"|[ \t\r\n]+/g, (token) => (token.startsWith('"') ? token : ''));

/**
 * What the site serves in place of each JSON file among `paths`: the same text without indentation.
 * A file whose SHA-256 a published file states is left out, because the viewer checks its bytes.
 */
export function compactPublished(directory: string, paths: string[]): Map<string, Uint8Array> {
  const texts = new Map(
    paths
      .filter((path) => path.endsWith('.json'))
      // One character per byte: only ASCII is told apart or removed.
      .map((path) => [path, readFileSync(resolve(directory, path), 'latin1')]),
  );
  const stated = new Set(
    [...texts.values()].flatMap((text) => text.match(/\b[0-9a-f]{64}\b/g) ?? []),
  );
  return new Map(
    [...texts]
      .filter(([path, text]) => !stated.has(recordOf(Buffer.from(text, 'latin1'), path).sha256))
      .map(([path, text]) => [path, Buffer.from(compactJson(text), 'latin1')]),
  );
}

/** The head prefetch script with the published root and the anatomy versions written in. */
export function prefetchScript(versions: Record<string, string>): string {
  return readFileSync(prefetchSource, 'utf8')
    .replace('__ASSET_BASE__', () => JSON.stringify(ASSET_BASE))
    .replace('__PUBLISHED_VERSIONS__', () => JSON.stringify(versions));
}

/** The service worker type-stripped to plain JavaScript, with the version map written in. */
export async function serviceWorkerCode(versions: WorkerVersions): Promise<string> {
  const { code } = await transformWithOxc(
    readFileSync(serviceWorkerSource, 'utf8'),
    serviceWorkerSource,
    { lang: 'ts' },
  );
  return code.replace('__PUBLISHED_VERSIONS__', () => JSON.stringify(versions));
}

/**
 * Every published file's version, sha256 and decoded size. The app imports
 * the map in place of `published-files.ts`; the head script and the service
 * worker get the versions alone.
 */
export function publishedAssets(): Plugin {
  // Hashing `public/` takes seconds, and loading the config alone does not need it.
  let records: Published | undefined;
  const published = () => (records ??= publishedFiles(publicDirectory));
  /**
   * What the site serves in place of each model layer (meshopt-glb.ts), stroke-case mask file
   * (stroke-masks.ts), coordinate field (coordinate-files.ts) and JSON file `public/` holds, with the
   * surface each anatomy's cortical layers and overlaps share (shared-surface-glb.ts).
   */
  const compressed = new Map<string, Uint8Array>();
  /** What it serves in place of each published tract file, by the published path. */
  const tracts = new Map<string, Uint8Array>();
  let outDir: string;
  let building = false;

  return {
    name: 'published-files',
    enforce: 'pre',
    load(id) {
      const file = id.split('?')[0];
      if (file !== publishedModule && file !== elsewhereModule) return null;
      // The anatomies other than the default go to their own chunk, off the first visit's entry.
      const index = JSON.parse(
        readFileSync(resolve(publicDirectory, 'models/anatomies.json'), 'utf8'),
      ) as { default: string; anatomies?: { id: string }[] };
      const others = (index.anatomies ?? [])
        .map(({ id }) => `models/${id}/`)
        .filter((prefix) => prefix !== `models/${index.default}/`);
      // No first visit draws tracts, the default anatomy's included, another atlas's borders or its
      // overlaps with the shown one, a donor section or the language network on the linked MRI, or
      // reads a coordinate's Julich-Brain probabilities, so those files stay off the entry too.
      const elsewhere = (path: string) =>
        others.some((prefix) => path.startsWith(prefix)) ||
        path.startsWith('diffusion/') ||
        path.startsWith('histology/') ||
        path.startsWith('models/mni152nlin2009casym/') ||
        /\/borders-[^/]+\.field$/.test(path) ||
        /\/atlas-overlaps[^/]*\.glb$/.test(path) ||
        path.endsWith('/language-network.volume');
      // The app derives each version from the sha256 (`versionOf`), so neither map carries it.
      const files = Object.fromEntries(
        Object.entries(published())
          .filter(([path]) => elsewhere(path) === (file === elsewhereModule))
          .map(([path, { version: _version, ...record }]) => [path, record]),
      );
      return file === publishedModule
        ? `export default ${JSON.stringify({ base: ASSET_BASE, files })};`
        : `export default ${JSON.stringify(files)};`;
    },
    // Appended to <head> before Vite adds the stylesheet link, so the script still starts
    // ahead of the CSS while <meta charset> stays within the first 1024 bytes (HTML Standard 4.2.5.4).
    transformIndexHtml: {
      order: 'pre',
      handler: () => [
        {
          tag: 'script',
          children: prefetchScript(headVersions(published())),
          injectTo: 'head',
        },
      ],
    },
    // In development a rebuilt asset gets its new version on the next reload.
    configureServer(server) {
      server.watcher.add(PUBLISHED_TREES.map((tree) => resolve(publicDirectory, tree)));
      server.watcher.on('all', (event, file) => {
        const path = relative(publicDirectory, file).split(sep).join('/');
        if (!PUBLISHED_TREES.some((tree) => path.startsWith(`${tree}/`))) return;
        if (!['add', 'change', 'unlink'].includes(event)) return;
        // Files not hashed yet are read as they are on first use.
        if (records && event === 'unlink') delete records[path];
        else if (records) records[path] = publishedRecord(publicDirectory, path);
        for (const id of [publishedModule, elsewhereModule]) {
          const module = server.moduleGraph.getModuleById(id);
          if (module) server.moduleGraph.invalidateModule(module);
        }
        server.ws.send({ type: 'full-reload' });
      });
    },
    // Wherever this build writes, including an `--outDir` given on the command line.
    configResolved(config: ResolvedConfig) {
      outDir = resolve(config.root, config.build.outDir);
      building = config.command === 'build';
    },
    // The site serves the model layers meshopt-compressed, the JSON without indentation, the stroke-case
    // masks and the coordinate fields in smaller layouts, and the tract files in one under a name of its
    // own, and versions them by what it serves; `public/` keeps the files the pipeline wrote and its
    // validators read.
    async buildStart() {
      if (!building) return;
      const files = published();
      const read = (path: string) => readFileSync(resolve(publicDirectory, path));
      for (const layers of sharingLayers(publicDirectory)) {
        for (const [path, bytes] of await shareSurface(layers, read)) {
          compressed.set(path, bytes);
          files[path] = {
            ...recordOf(bytes, path),
            ...(path !== layers.surface && { onSurface: true }),
          };
        }
      }
      for (const path of modelLayers(publicDirectory)) {
        if (compressed.has(path)) continue;
        const bytes = await compressGlb(read(path));
        compressed.set(path, bytes);
        files[path] = recordOf(bytes, path);
      }
      for (const { shared, levels } of sharingLevels(publicDirectory)) {
        const split = splitLevels(levels.map((path) => compressed.get(path)!));
        compressed.set(shared, split.shared);
        files[shared] = recordOf(split.shared, shared);
        levels.forEach((path, index) => {
          compressed.set(path, split.parts[index]!);
          files[path] = { ...recordOf(split.parts[index]!, path), onStructures: true };
        });
      }
      for (const path of maskFiles(publicDirectory)) {
        const bytes = layRuns(read(path));
        compressed.set(path, bytes);
        files[path] = { ...recordOf(bytes, path), laid: true };
      }
      for (const [path, shape] of coordinateFields(publicDirectory)) {
        const bytes = compressField(read(path), shape);
        compressed.set(path, bytes);
        files[path] = recordOf(bytes, path);
      }
      for (const path of tractFiles(Object.keys(files))) {
        const bytes = compressTract(
          readFileSync(resolve(publicDirectory, path)),
          tractVertices(path),
        );
        tracts.set(path, bytes);
        delete files[path];
        files[servedTract(path)] = recordOf(bytes, servedTract(path));
      }
      for (const [path, bytes] of compactPublished(publicDirectory, Object.keys(files))) {
        compressed.set(path, bytes);
        files[path] = recordOf(bytes, path);
      }
    },
    async closeBundle() {
      // A development server calls this on close, and has no build to write into.
      if (!building) return;
      for (const [path, bytes] of compressed) {
        const target = resolve(outDir, path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, bytes);
      }
      for (const [path, bytes] of tracts) {
        writeFileSync(resolve(outDir, servedTract(path)), bytes);
        rmSync(resolve(outDir, path));
      }
      const shell = readdirSync(resolve(outDir, 'assets'))
        .map((name) => `assets/${name}`)
        .sort();
      writeFileSync(
        resolve(outDir, 'sw.js'),
        await serviceWorkerCode(workerVersions(published(), shell)),
      );
    },
  };
}
