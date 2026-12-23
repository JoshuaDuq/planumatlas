import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { parse } from 'yaml';
import { splitClinicalData, validateClinicalProse } from '../src/lib/core/clinical/prose.ts';
import type { AuthoredClinicalData } from '../src/lib/core/clinical/types.ts';
import { ASSET_BASE } from './site.ts';

const clinicalFile = fileURLToPath(new URL('../../data/neuropsychology.yaml', import.meta.url));
const PROSE_FILE = 'neuropsychology-prose.json';

const readClinical = (file: string) =>
  splitClinicalData(parse(readFileSync(file, 'utf8')) as AuthoredClinicalData);

/** The prose as the site serves it. A record without its text fails the build. */
function proseText(file: string): string {
  const { index, prose } = readClinical(file);
  validateClinicalProse(prose, index);
  return JSON.stringify(prose);
}

/**
 * The clinical data is authored as YAML and parsed here, so the bundle carries the records rather
 * than a YAML parser and its source text. The clinical records come in two parts: `?index` is what the
 * start reads, and `?prose` the address of the rest, a file of the build named by its content's hash.
 */
export function yamlRecords(): Plugin {
  let building = false;
  return {
    name: 'yaml-records',
    enforce: 'pre',
    configResolved(config) {
      building = config.command === 'build';
    },
    configureServer(server) {
      // Parsing takes about 0.3 s and holds up every other request, so only a change repeats it.
      let served: { changed: number; text: string } | undefined;
      server.middlewares.use(`${ASSET_BASE}${PROSE_FILE}`, (_request, response) => {
        const changed = statSync(clinicalFile).mtimeMs;
        if (served?.changed !== changed) served = { changed, text: proseText(clinicalFile) };
        response.setHeader('Content-Type', 'application/json');
        response.end(served.text);
      });
    },
    load(id) {
      const [file, part] = id.split('?') as [string, string?];
      if (!file.endsWith('.yaml')) return null;
      if (part === 'index') return `export default ${JSON.stringify(readClinical(file).index)};`;
      if (part === 'prose') {
        if (!building) return `export default ${JSON.stringify(ASSET_BASE + PROSE_FILE)};`;
        const asset = this.emitFile({ type: 'asset', name: PROSE_FILE, source: proseText(file) });
        return `export default import.meta.ROLLUP_FILE_URL_${asset};`;
      }
      return `export default ${JSON.stringify(parse(readFileSync(file, 'utf8')))};`;
    },
  };
}
