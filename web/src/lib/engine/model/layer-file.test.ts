import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, test, vi } from 'vitest';
import { shareSurface } from '../../../../build/shared-surface-glb.ts';
import { splitLevels } from '../../../../build/shared-structures.ts';
import { compressGlb } from '../../../../build/meshopt-glb.ts';
import { fetchAsset } from '../../core/assets/asset-cache.ts';
import { publish, recordOf } from '../../core/assets/published-test-support.ts';
import { readOverlaps } from '../comparison/geometry.ts';
import { fetchLayer } from './layer-file.ts';
import type { SurfaceJob, SurfaceReply } from './surface-worker.ts';

const publicDirectory = fileURLToPath(new URL('../../../../../public/', import.meta.url));
const read = (path: string) => new Uint8Array(readFileSync(resolve(publicDirectory, path)));

const SURFACE = 'models/cdmd/cortex-surface.glb';
const CORTEX = 'models/cdmd/cortex-desikan.glb';
const ENVELOPES = 'models/cdmd/tissue-envelopes.glb';
const OVERLAPS = 'models/cdmd/atlas-overlaps.glb';
const PLAIN = 'models/cdmd/structures.glb';
const served = await shareSurface(
  { surface: SURFACE, envelopes: ENVELOPES, atlases: [CORTEX], overlaps: [OVERLAPS] },
  read,
);
served.set(PLAIN, read(PLAIN));

const STRUCTURES = 'models/cdmd/shared-structures.bin';
const LEARNING = 'models/cdmd/learning.glb';
const NEXTBRAIN = 'models/cdmd/nextbrain.glb';
const levels = await Promise.all([LEARNING, NEXTBRAIN].map((path) => compressGlb(read(path))));
const split = splitLevels(levels);
served.set(STRUCTURES, split.shared);
served.set(LEARNING, split.parts[0]!);
served.set(NEXTBRAIN, split.parts[1]!);

const urlOf = (path: string) => new URL(`https://planum.test/neuroatlas/${path}`);
const pathOf = (url: unknown) => new URL(String(url)).pathname.slice('/neuroatlas/'.length);
const same = (buffer: ArrayBuffer, path: string) =>
  assert.ok(Buffer.from(buffer).equals(read(path)), `${path} as published`);

/** What the server answers for a path instead of its file, until it is deleted. */
let answers: Map<string, () => Response>;
let asked: { path: string; priority: unknown }[];

beforeEach(() => {
  vi.stubGlobal('location', { href: 'https://planum.test/neuroatlas/' });
  answers = new Map();
  asked = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const path = pathOf(url);
    asked.push({ path, priority: init?.priority });
    return answers.get(path)?.() ?? new Response(served.get(path)!.slice());
  });
  publish(
    Object.fromEntries(
      [...served].map(([path, bytes]) => [
        path,
        {
          ...recordOf(bytes),
          ...([CORTEX, ENVELOPES, OVERLAPS].includes(path) && { onSurface: true as const }),
          ...([LEARNING, NEXTBRAIN].includes(path) && { onStructures: true as const }),
        },
      ]),
    ),
  );
});

/** Every `Worker` runs `surface-worker.ts`'s own `onmessage` in this thread, one job after another. */
async function installWorkerShim() {
  const scope = globalThis as unknown as { onmessage: (event: { data: SurfaceJob }) => void };
  vi.resetModules();
  await import('./surface-worker.ts');
  const handler = scope.onmessage;
  const workers = { started: 0, stopped: 0 };
  let reply!: (data: SurfaceReply) => void;
  let idle: Promise<void> = Promise.resolve();
  vi.stubGlobal(
    'Worker',
    class {
      onmessage: ((event: { data: SurfaceReply }) => void) | null = null;
      onerror = null;
      constructor() {
        workers.started += 1;
      }
      postMessage(job: SurfaceJob, transfer: Transferable[] = []) {
        const data = structuredClone(job, { transfer });
        idle = idle.then(
          () =>
            new Promise((done) => {
              reply = (answer) => {
                this.onmessage!({ data: answer });
                done();
              };
              handler({ data });
            }),
        );
      }
      terminate() {
        workers.stopped += 1;
      }
    },
  );
  vi.stubGlobal('postMessage', (message: SurfaceReply, transfer: Transferable[]) =>
    reply(structuredClone(message, { transfer })),
  );
  return workers;
}

test('BUILD-14 a cortex and the envelopes come back as published, from the surface and what they add', async () => {
  const workers = await installWorkerShim();
  for (const path of [CORTEX, ENVELOPES]) {
    asked = [];
    same(await fetchLayer(urlOf(path), { priority: 'low' }), path);
    assert.deepEqual(asked, [
      { path: SURFACE, priority: 'low' },
      { path, priority: 'low' },
    ]);
  }
  assert.deepEqual(workers, { started: 2, stopped: 2 });
});

// What the comparison's JSON states of its geometry: the published file's own checksum.
const { geometry: STATED } = JSON.parse(
  Buffer.from(read('models/cdmd/atlas-comparison.json')).toString('utf8'),
) as { geometry: { file: string; sha256: string } };

test('BUILD-14 an atlas overlap comes back as published, checked against the comparison’s own checksum', async () => {
  const workers = await installWorkerShim();
  same(await readOverlaps(urlOf(OVERLAPS), STATED.sha256), OVERLAPS);
  assert.deepEqual(asked, [
    { path: SURFACE, priority: 'high' },
    { path: OVERLAPS, priority: 'high' },
  ]);
  assert.deepEqual(workers, { started: 1, stopped: 1 });
  // The served file is the one this build lists, but not the one another comparison states.
  await assert.rejects(readOverlaps(urlOf(OVERLAPS), '0'.repeat(64)), { code: 'asset-updated' });
});

test.each([OVERLAPS, SURFACE])(
  'ASSET-06 an overlap whose %s fails is refused, and the next try succeeds',
  async (missing) => {
    await installWorkerShim();
    answers.set(missing, () => new Response(null, { status: 503 }));
    await assert.rejects(readOverlaps(urlOf(OVERLAPS), STATED.sha256), {
      code: 'asset-fetch',
      status: 503,
    });
    answers.clear();
    same(await readOverlaps(urlOf(OVERLAPS), STATED.sha256), OVERLAPS);
  },
);

test('BUILD-14 the teaching set and NextBrain come back whole, each from its own file and the one they share', async () => {
  const workers = await installWorkerShim();
  for (const [index, path] of [LEARNING, NEXTBRAIN].entries()) {
    asked = [];
    const heard: { loaded: number; total: number }[] = [];
    const layer = await fetchLayer(urlOf(path), { onProgress: (event) => heard.push(event) });
    assert.ok(Buffer.from(layer).equals(levels[index]!), path);
    assert.deepEqual(asked, [
      { path: STRUCTURES, priority: 'high' },
      { path, priority: 'high' },
    ]);
    const total = served.get(path)!.length + split.shared.length;
    assert.deepEqual(heard.at(-1), { loaded: total, total });
  }
  assert.deepEqual(workers, { started: 2, stopped: 2 });
});

test.each([NEXTBRAIN, STRUCTURES])(
  'ASSET-06 NextBrain without %s fails, and the next try succeeds',
  async (missing) => {
    await installWorkerShim();
    answers.set(missing, () => new Response(null, { status: 503 }));
    await assert.rejects(fetchLayer(urlOf(NEXTBRAIN)), { code: 'asset-fetch', status: 503 });
    answers.clear();
    assert.ok(Buffer.from(await fetchLayer(urlOf(NEXTBRAIN))).equals(levels[1]!));
  },
);

test('BUILD-14 a layer of its own is what the server sends, without a worker', async () => {
  const workers = await installWorkerShim();
  same(await fetchLayer(urlOf(PLAIN)), PLAIN);
  assert.deepEqual(asked, [{ path: PLAIN, priority: 'high' }]);
  assert.equal(workers.started, 0);
});

test('ASSET-08 the progress of a shared layer counts both files, against both from the start', async () => {
  await installWorkerShim();
  const heard: { loaded: number; total: number }[] = [];
  await fetchLayer(urlOf(CORTEX), { onProgress: (event) => heard.push(event) });
  const total = served.get(CORTEX)!.length + served.get(SURFACE)!.length;
  assert.ok(heard.length > 1);
  assert.ok(
    heard.every(
      (event, at) => event.total === total && event.loaded >= (heard[at - 1]?.loaded ?? 0),
    ),
  );
  assert.equal(heard.at(-1)!.loaded, total);
});

test.each([
  {
    missing: CORTEX,
    why: 'fails',
    answer: () => new Response(null, { status: 503 }),
    code: 'asset-fetch',
  },
  {
    missing: SURFACE,
    why: 'fails',
    answer: () => new Response(null, { status: 503 }),
    code: 'asset-fetch',
  },
  {
    missing: CORTEX,
    why: 'is of another deploy',
    answer: () => new Response('newer'),
    code: 'asset-updated',
  },
  {
    missing: SURFACE,
    why: 'is of another deploy',
    answer: () => new Response('newer'),
    code: 'asset-updated',
  },
])(
  'ASSET-06 $missing $why: the layer fails with $code, and the next try succeeds',
  async ({ missing, answer, code }) => {
    const workers = await installWorkerShim();
    answers.set(missing, answer);
    await assert.rejects(fetchLayer(urlOf(CORTEX)), { code });
    assert.deepEqual(workers, { started: 1, stopped: 1 });
    answers.clear();
    // The other file of the failed try may still be arriving, which the next one joins.
    same(await fetchLayer(urlOf(CORTEX)), CORTEX);
  },
);

test('ASSET-08 a layer that failed says nothing more of the file still downloading', async () => {
  await installWorkerShim();
  let arrive!: () => void;
  const arrival = new Promise<void>((resolve) => (arrive = resolve));
  const surface = served.get(SURFACE)!;
  answers.set(
    SURFACE,
    () =>
      new Response(
        new ReadableStream({
          async start(controller) {
            await arrival;
            controller.enqueue(new Uint8Array(surface));
            controller.close();
          },
        }),
      ),
  );
  answers.set(CORTEX, () => new Response(null, { status: 503 }));
  const heard: unknown[] = [];
  await assert.rejects(fetchLayer(urlOf(CORTEX), { onProgress: (event) => heard.push(event) }), {
    code: 'asset-fetch',
  });
  const before = heard.length;
  arrive();
  assert.equal((await fetchAsset(urlOf(SURFACE))).byteLength, surface.length);
  assert.equal(heard.length, before);
});

test('two layers asked for at once share one download of the surface', async () => {
  await installWorkerShim();
  const [cortex, envelopes] = await Promise.all([
    fetchLayer(urlOf(CORTEX)),
    fetchLayer(urlOf(ENVELOPES)),
  ]);
  same(cortex, CORTEX);
  same(envelopes, ENVELOPES);
  assert.equal(asked.filter(({ path }) => path === SURFACE).length, 1);
  // The shared download's buffer is whole for a later caller of the same promise.
  assert.equal((await fetchAsset(urlOf(SURFACE))).byteLength, served.get(SURFACE)!.length);
});

test.each([
  { event: () => new Event('error'), expected: { code: 'asset-fetch' } },
  {
    event: () => Object.assign(new Event('error'), { message: 'boom' }),
    expected: { message: 'boom' },
  },
])(
  'a worker that fails fails the layer with $expected, and the next try starts another',
  async ({ event, expected }) => {
    vi.stubGlobal('dispatchEvent', () => true);
    vi.stubGlobal(
      'Worker',
      class {
        onerror: ((event: Event) => void) | null = null;
        constructor() {
          queueMicrotask(() => this.onerror!(event()));
        }
        postMessage() {}
        terminate() {}
      },
    );
    await assert.rejects(fetchLayer(urlOf(CORTEX)), expected);
    await installWorkerShim();
    same(await fetchLayer(urlOf(CORTEX)), CORTEX);
  },
);

test('bytes that do not decode fail the layer with the reason', async () => {
  await installWorkerShim();
  const broken = served.get(CORTEX)!.slice(0, 2000);
  served.set('models/cdmd/broken.glb', broken);
  publish({
    [SURFACE]: recordOf(served.get(SURFACE)!),
    'models/cdmd/broken.glb': { ...recordOf(broken), onSurface: true },
  });
  await assert.rejects(fetchLayer(urlOf('models/cdmd/broken.glb')), Error);
});
