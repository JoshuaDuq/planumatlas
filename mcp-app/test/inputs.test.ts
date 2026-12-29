/** The path filters of the connector's workflow, held to what the Worker and its checks read. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { matchesGlob, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../../', import.meta.url));
const { parse } = createRequire(new URL('../../web/package.json', import.meta.url))('yaml');

const { jobs } = parse(readFileSync(`${root}.github/workflows/connector.yml`, 'utf8'));
const { filters } = jobs.changes.steps.find(({ id }: { id?: string }) => id === 'filter').with;
/** Those of these files that a change to would not set off the filter. */
const missedBy = (filter: 'deployed' | 'checked', files: string[]) => {
  const globs: string[] = parse(filters)[filter].flat();
  return files.filter((file) => !globs.some((glob) => matchesGlob(file, glob)));
};

test('a change to any file the Worker is built from asks for a redeploy', async () => {
  const { metafile } = await build({
    absWorkingDir: root,
    entryPoints: ['build/scene.ts', 'build/view.ts', 'src/view.ts', 'src/worker.ts'].map(
      (file) => `mcp-app/${file}`,
    ),
    bundle: true,
    write: false,
    metafile: true,
    outdir: 'none',
    format: 'esm',
    packages: 'external',
    loader: { '.gz': 'empty', '.yaml': 'empty' },
  });
  const outside = Object.keys(metafile.inputs).filter((file) => !file.startsWith('mcp-app/'));
  assert.ok(outside.includes('data/region-definitions.yaml'));
  assert.deepEqual(missedBy('deployed', outside), []);
});

test('a change to any file the type check compiles is checked', () => {
  const tsc = fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url));
  const compiled = execFileSync(process.execPath, [tsc, '-p', 'mcp-app', '--listFilesOnly'], {
    cwd: root,
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .map((file) => relative(root, file))
    .filter((file) => !/node_modules|^mcp-app\/dist/.test(file));
  assert.ok(compiled.includes('web/src/lib/types/index.ts'));
  assert.deepEqual(missedBy('checked', compiled), []);
});
