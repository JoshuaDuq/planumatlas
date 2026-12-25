import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, onTestFinished, test, vi } from 'vitest';
import { layRuns } from '../../../build/stroke-masks.ts';
import { repoRoot } from '../../../test/repo.ts';
import PUBLISHED from '../core/assets/published-files.ts';
import { recordOf } from '../core/assets/published-test-support.ts';
import { defineEngineContract } from './fake/contract-suite.ts';
import { bootHeadless, stubHeadlessGlobals, stubPublishedFetch } from './headless-test-support.ts';
import type { HeadlessProbe } from './headless-renderer-test-support.ts';

// The unit files share one module cache (isolate: false): import this file's modules afresh under its
// mocks, and leave none built on them to the next file.
vi.hoisted(() => vi.resetModules());
afterAll(() => {
  vi.resetModules();
});

const probe = vi.hoisted((): HeadlessProbe => ({
  attributes: new Map(),
  rendererDisposed: 0,
  loop: null,
}));
vi.mock('three', async (importOriginal) =>
  (await import('./headless-renderer-test-support.ts')).withHeadlessRenderer(
    await importOriginal<typeof import('three')>(),
    probe,
  ),
);
vi.mock('./render/lighting.ts', () => ({
  prepareEnvironment: () => undefined,
  disposeEnvironment: () => {},
  createAnatomicalLighting: () => ({ texture: null, dispose() {} }),
}));

// Compiling the outline programs is a draw.
vi.mock('./render/scene.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('./render/scene.ts')>();
  return {
    ...original,
    createScene: (...args: Parameters<typeof original.createScene>) => {
      const scene = original.createScene(...args);
      scene.warmOutlines = async () => {};
      return scene;
    },
  };
});

// A worker decodes a template's field, and Node has none.
vi.mock('../core/coordinates/field.ts', () => ({ loadFieldData: async () => new Int16Array(3) }));

// Booting parses 35 MB of GLB, and a shared machine is slow.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const stubHeadless = () => {
  stubHeadlessGlobals();
  stubPublishedFetch();
};
// A group's engine boots in its beforeAll; unstubGlobals and restoreMocks then undo the stubs before
// each case, so each case puts them back.
beforeAll(stubHeadless);
beforeEach(stubHeadless);
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

defineEngineContract('real engine, headless', bootHeadless, {
  drawFrame: () => probe.loop?.(performance.now() + 1000),
  comparison: {
    id: 'overlap:left:-1:0',
    geometry: {
      file: 'atlas-overlaps.glb',
      sha256: '169fadf83680c282fd64fd778e462d9dc38be8dcb5e6f95dc55f5a5dabda7801',
    },
  },
});

test('BUILD-14 a stroke case is drawn from masks in the layout the site serves, after a download that failed', async () => {
  const engine = await bootHeadless();
  onTestFinished(() => engine.dispose());
  const { file, masks } = engine.model.manifest.stroke_cases!;
  const path = `models/cdmd/${masks.file}`;
  const read = (name: string) => readFileSync(resolve(repoRoot, 'public/models/cdmd', name));
  const served = layRuns(read(masks.file));
  Object.assign(PUBLISHED, {
    files: {
      [`models/cdmd/${file}`]: recordOf(read(file)),
      [path]: { ...recordOf(served), laid: true },
    },
  });
  onTestFinished(() => {
    PUBLISHED.files = null;
  });
  const fromDisk = globalThis.fetch;
  let answer = () => new Response(null, { status: 503 });
  vi.stubGlobal('fetch', (input: string) =>
    new URL(input).pathname === `/${path}` ? Promise.resolve(answer()) : fromDisk(input),
  );
  const [first] = (await engine.strokeCases.cases()).cases;
  engine.model.setExploded(true);
  await assert.rejects(engine.strokeCases.show([first!.id]), { code: 'asset-fetch' });
  assert.equal(engine.model.settings.exploded, true, 'nothing is drawn');
  answer = () => new Response(served);
  await engine.strokeCases.show([first!.id]);
  assert.equal(engine.model.settings.exploded, false, 'a drawn lesion assembles the brain');
});
