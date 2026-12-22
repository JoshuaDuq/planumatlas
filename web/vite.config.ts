import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { brainchopGlue } from './build/brainchop-glue.ts';
import { contentSecurityPolicy } from './build/content-security-policy.ts';
import { publishedAssets } from './build/published-files.ts';
import { referenceLibrary } from './build/references.ts';
import { regionOverlaps } from './build/region-overlaps.ts';
import { ASSET_BASE } from './build/site.ts';
import { yamlRecords } from './build/yaml-records.ts';

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));

/** The commit checked out; a tree without git, as a source archive unpacks, names its version. */
function commit(): string {
  try {
    return execFileSync('git', ['describe', '--always', '--dirty', '--abbrev=40', '--exclude=*'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    const { version } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));
    return `no-git-${version}`;
  }
}

// The scan's runtimes and weights (brainchop, onnxruntime, TopoFit) load only when a reader opens a
// scan, so they stay out of assets/, which the service worker stores at install.
const assetFileNames = ({ names }: { names: string[] }) =>
  /\.(wasm|onnx|bin)$/.test(names[0] ?? '')
    ? 'scan/[name]-[hash][extname]'
    : 'assets/[name]-[hash][extname]';
// TopoFit's code and onnxruntime's bundle, chunks of the scan worker's own.
const workerChunkFileNames = ({ moduleIds }: { moduleIds: string[] }) =>
  moduleIds.some((id) => /onnxruntime-web|user-scan[\\/]topofit/.test(id))
    ? 'scan/[name]-[hash].js'
    : 'assets/[name]-[hash].js';

export default defineConfig({
  base: ASSET_BASE,
  define: {
    // FreeSurfer's sphere-registration tools in WebAssembly and their folding atlases
    // (public/scan-tools/), which "Your scan" registers each cortex with.
    'import.meta.env.SCAN_TOOLS': JSON.stringify(`${ASSET_BASE}scan-tools/`),
    // The commit the site is built from, which a scan's provenance.json names.
    'import.meta.env.PLANUM_COMMIT': JSON.stringify(commit()),
  },
  // The published models and diffusion data live in the repository's public/, beside the live viewer.
  publicDir: resolve(repositoryRoot, 'public'),
  server: { fs: { allow: [repositoryRoot] } },
  // brainchop, onnxruntime and dcm2niix resolve their workers, weights and WebAssembly beside their
  // own modules, which pre-bundling would move.
  optimizeDeps: { exclude: ['@brainchop/core', 'onnxruntime-web', '@niivue/dcm2niix'] },
  worker: {
    // Workers take no plugin from `plugins`.
    plugins: () => [yamlRecords()],
    format: 'es',
    rolldownOptions: { output: { assetFileNames, chunkFileNames: workerChunkFileNames } },
  },
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        assetFileNames,
        // Three.js and the BVH index change far less often than the viewer.
        // Splitting them keeps a chrome-only deploy from re-downloading 1 MB.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            { name: 'bvh', test: /node_modules[\\/]three-mesh-bvh[\\/]/ },
          ],
        },
      },
    },
  },
  plugins: [
    svelte(),
    yamlRecords(),
    publishedAssets(),
    referenceLibrary(commit()),
    regionOverlaps(),
    contentSecurityPolicy(),
    brainchopGlue(),
  ],
});
