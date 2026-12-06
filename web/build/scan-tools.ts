import { createReadStream, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { ASSET_BASE } from './site.ts';

/** Where the dev server serves FreeSurfer's sphere-registration tools ("Your scan" registers with them). */
export const SCAN_TOOLS_PATH = `${ASSET_BASE}scan-tools/`;

const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.wasm': 'application/wasm',
  '.tif': 'application/octet-stream',
};

/**
 * Serves a local folder's tools (`<tool>.js` and `<tool>.wasm`) and folding atlases (`?h.*.tif`) at
 * SCAN_TOOLS_PATH, in development only: builds publish neither.
 */
export function scanTools(folder: string): Plugin {
  if (!statSync(folder).isDirectory()) throw new Error(`${folder} is not a folder`);
  return {
    name: 'scan-tools',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(SCAN_TOOLS_PATH, (request, response, next) => {
        const name = decodeURIComponent((request.url ?? '').split('?')[0]!.slice(1));
        const type = TYPES[name.slice(name.lastIndexOf('.'))];
        const file = resolve(folder, name);
        if (!/^[\w.-]+$/.test(name) || !type || !existsSync(file)) return next();
        response.setHeader('Content-Type', type);
        createReadStream(file).pipe(response);
      });
    },
  };
}
