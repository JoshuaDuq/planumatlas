// The start, over the fake engine: boot order, the link, the keymap and the engine's events as the
// composition root wires them, and the failures it shows.
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import manifestFile from '../../test/fixtures/cdmd-manifest.json' with { type: 'json' };
import domainsFile from '../../../public/models/cdmd/neuropsych-domains.json' with { type: 'json' };
import { keepAnatomyCached } from '../boot/keep-cached.ts';
import { releaseUnseen } from '../lib/core/assets/asset-cache.ts';
import { validateNeuropsychDomains } from '../lib/core/catalog/neuropsych-domains.ts';
import type { NeuropsychDomains } from '../lib/core/catalog/neuropsych-domains.ts';
import { loadClinicalCatalog } from '../lib/core/clinical/load.ts';
import { t } from '../lib/core/i18n/index.ts';
import { en as scanCopy } from '../lib/core/i18n/areas/scan.ts';
import { loadCircuitCatalog } from '../lib/core/learning/load.ts';
import { decodeState } from '../lib/core/state/url-state.ts';
import { ASSET_BASE } from '../../build/site.ts';
import type { CreateEngine, EngineOptions } from '../lib/engine/api.ts';
import { createFakeEngine } from '../lib/engine/fake.ts';
import type { FakeEngine } from '../lib/engine/fake.ts';
import type { Manifest } from '../lib/types/index.ts';
import { SCAN_FORMAT } from '../lib/state/kept-files.ts';
import { PREF_KEYS } from '../lib/state/prefs.ts';
import { attachAnnouncer } from '../lib/ui/announcer.svelte.ts';
import { createApp } from './application.svelte.ts';
import type { App } from './application.svelte.ts';
import AppShell from './App.svelte';
import { prefetchFunctionAtlas, prefetchOtherAtlas, shellOptions, startApp } from './boot.ts';
import type { UiPorts } from './ports.ts';

// The index of published brains is a file of the site, which the test page does not serve.
vi.mock('../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => ({ default: 'cdmd', anatomies: [{ id: 'cdmd' }] }),
}));

const quality = vi.hoisted(() => ({ reads: 0 }));
// The prefetch only runs on a device the quality profile allows; this one decides it.
vi.mock('../lib/core/assets/asset-cache.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/core/assets/asset-cache.ts')>()),
  releaseUnseen: vi.fn(),
}));
vi.mock('../boot/keep-cached.ts', () => ({ keepAnatomyCached: vi.fn() }));
vi.mock('../lib/engine/render/quality.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/engine/render/quality.ts')>()),
  qualityProfile: () => {
    quality.reads += 1;
    return { prefetchLayers: true, prefetchCut: true };
  },
}));

const manifest = manifestFile as unknown as Manifest;
const domains = validateNeuropsychDomains(
  domainsFile as unknown as NeuropsychDomains,
  new Map(manifest.regions.map((region) => [region.id, region])),
);
const hiddenRegion = manifest.regions.find((region) => region.kind !== 'non-region')!.id;
const PICKED = 'destrieux:left:30';
const assetError = Object.assign(new Error('offline'), { code: 'asset-fetch' });
const YOUR_SCAN = {
  id: 'your-scan',
  display_name: 'Your scan',
  label: 'Your scan',
  individual: true,
};

/**
 * A scan kept as kept-files.ts keeps one: its files in IndexedDB, its note in local storage. The
 * page's one scan store outlives each app, and reads the note again as another tab's keeping tells it.
 */
async function keepFiles(sizes: Record<string, number>) {
  const opening = indexedDB.open('planum-kept-scan', 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore('files');
  const database = await new Promise<IDBDatabase>((resolve) => {
    opening.onsuccess = () => resolve(opening.result);
  });
  const transaction = database.transaction('files', 'readwrite');
  transaction.objectStore('files').put('kept', 0);
  for (const [name, size] of Object.entries(sizes)) {
    transaction.objectStore('files').put(new ArrayBuffer(size), name);
  }
  await new Promise((resolve) => (transaction.oncomplete = resolve));
  database.close();
  const note = {
    anatomy: YOUR_SCAN,
    name: 'kept.mgz',
    bytes: 6,
    format: SCAN_FORMAT,
    files: sizes,
  };
  localStorage.setItem(PREF_KEYS.keptScan, JSON.stringify({ ...note, id: 'kept' }));
  globalThis.dispatchEvent(new StorageEvent('storage', { key: PREF_KEYS.keptScan }));
}

let apps: App[];
let engine: FakeEngine;
let region: HTMLElement;
let detach: () => void;
let stops: (() => void)[];

const createEngine = vi.fn<CreateEngine>(async () => engine);

/** What the regions provide once they mount: each command a recorder, each question no. */
function portStubs() {
  return {
    showDetail: vi.fn(),
    showDetailInPlace: vi.fn(),
    showList: vi.fn(),
    showMri: vi.fn(),
    openPreparedPlane: vi.fn(async () => {}),
    revealOnSelect: vi.fn(),
    readingPlace: vi.fn(() => null),
    restoreReadingPlace: vi.fn(),
    markReadingPlace: vi.fn(),
    openStageTool: vi.fn(),
    back: vi.fn(),
    focusSearch: vi.fn(),
    walkTree: vi.fn(),
    openLinkedMri: vi.fn(),
    openMpr: vi.fn(),
    closeMpr: vi.fn(),
    toggleShortcuts: vi.fn(),
    openFunction: vi.fn(),
    openDeficit: vi.fn(),
    openLessonMri: vi.fn(),
    openLessonStep: vi.fn(),
    showTracts: vi.fn(async () => {}),
    sayMap: vi.fn(),
    startGuide: vi.fn(),
    lowerSheet: vi.fn(),
    focusInDetail: () => false,
    detailShown: () => false,
    mriOpen: () => false,
    mprOpen: () => false,
    shortcutsOpen: () => false,
  } satisfies UiPorts;
}

/** Starts the app on a link, with regions that mount as soon as the world exists, as they will. */
async function boot(hash = '', create: CreateEngine = createEngine, ports = portStubs()) {
  history.replaceState(null, '', `${location.pathname}${hash}`);
  const app = createApp();
  apps.push(app);
  let framedBeforeMount = -1;
  stops.push(
    $effect.root(() => {
      $effect(() => {
        if (!app.world) return;
        framedBeforeMount = cameraCalls().length;
        return app.registerPorts(ports);
      });
    }),
  );
  await startApp(app, create);
  return { app, ports, framedBeforeMount };
}

const press = (key: string, target: EventTarget = document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

/** Sentences of one task are read together, and each action of the reader's is a task of its own. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve));

const cameraCalls = () =>
  engine.calls
    .filter((call) => call.domain === 'camera')
    .map((call) => [call.method, ...call.args]);

beforeEach(() => {
  apps = [];
  stops = [];
  engine = createFakeEngine({ manifest, domains: domains as never });
  createEngine.mockClear();
  createEngine.mockImplementation(async () => engine);
  document.body.append(Object.assign(document.createElement('main'), { id: 'viewport' }));
  region = document.body.appendChild(document.createElement('p'));
  detach = attachAnnouncer(region);
  localStorage.clear();
});
afterEach(() => {
  for (const app of apps) app.dispose();
  for (const stop of stops) stop();
  detach();
  region.remove();
  document.getElementById('viewport')?.remove();
  document.documentElement.lang = 'en';
  history.replaceState(null, '', location.pathname);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the start', () => {
  test('offers the guided tour on a plain first visit and opens the model directly', async () => {
    const first = await boot('#anatomy=cdmd&lang=en');
    expect(first.ports.startGuide).not.toHaveBeenCalled();
    expect(first.app.guideOffered).toBe(true);
    expect(first.app.session.state.status).toBe('ready');

    const shared = await boot('#region=destrieux:left:29');
    expect(shared.app.guideOffered).toBe(false);

    localStorage.setItem('planum.guide', 'seen');
    const later = await boot('');
    expect(later.app.guideOffered).toBe(false);
  });

  test('offers the NextBrain tip to returning readers until they dismiss it, and never in a frame (STAGE-91)', async () => {
    localStorage.setItem('planum.guide', 'seen');
    const shared = await boot('#region=destrieux:left:29');
    expect(shared.app.guideOffered).toBe(false);
    expect(shared.app.detailTipOffered).toBe(true);

    history.replaceState(null, '', `${location.pathname}#embed=1`);
    const framed = createApp();
    apps.push(framed);
    expect(framed.detailTipOffered).toBe(false);

    shared.app.dismissDetailTip();
    expect(localStorage.getItem('planum.detail-tip')).toBe('dismissed');
    expect((await boot('')).app.detailTipOffered).toBe(false);
  });

  test("opens a plain page on Destrieux's regions, and keeps the colour of any link (CAT-03a)", async () => {
    localStorage.setItem('planum.guide', 'seen');
    await boot('');
    expect(engine.model.settings).toMatchObject({ atlas: 'destrieux', surfaceColor: 'atlas' });

    engine = createFakeEngine({ manifest, domains: domains as never });
    await boot('#colors=lobe');
    expect(engine.model.settings.surfaceColor).toBe('lobe');
  });

  test('leaves region names off on a plain page, and turns them on only when a link asks for them (STAGE-85)', async () => {
    localStorage.setItem('planum.guide', 'seen');
    await page.viewport(1280, 800);
    const plain = await boot('');
    expect(plain.app.session.state.namesShown).toBe(false);
    // A link requesting names turns them on.
    const named = await boot('#names=1');
    expect(named.app.session.state.namesShown).toBe(true);
    // A link without `names` leaves them off.
    const linked = await boot('#view=left');
    expect(linked.app.session.state.namesShown).toBe(false);
    await page.viewport(414, 896);
    const phone = await boot('');
    expect(phone.app.session.state.namesShown).toBe(false);
  });

  test('frames the opening view with the stage’s own framing, then applies the link, then is ready', async () => {
    // The status each view is framed under: the link's own is applied while loading.
    const statuses: string[] = [];
    const applyView = engine.camera.applyView;
    vi.spyOn(engine.camera, 'applyView').mockImplementation((name, options) => {
      statuses.push(`${name}:${apps[0]!.session.state.status}`);
      return applyView(name, options);
    });
    const { app } = await boot('#view=left');
    expect(statuses).toEqual(['oblique:loading', 'left:loading']);
    expect(app.session.state.status).toBe('ready');
    expect(cameraCalls()[0]).toEqual(['setFramingSource', app.stage.framing]);
    expect(app.session.state.view).toBe('left');
  });

  test('mounts the regions before it frames the camera, so the dock is there to clear', async () => {
    const { framedBeforeMount } = await boot();
    expect(framedBeforeMount).toBe(0);
  });

  test('mounts the regions before it applies the link, so the controllers find their ports', async () => {
    // A link that opens a function reaches the workspace and the panel's entry point.
    const { ports } = await boot(`#tab=functions&function=${domains.domains[0]!.id}`);
    expect(ports.showDetailInPlace).toHaveBeenCalled();
    expect(ports.showDetail).not.toHaveBeenCalled();
    expect(ports.openFunction).toHaveBeenCalledWith(domains.domains[0]!.id);
  });

  test('hands a Tracts link’s bundles to the Tracts panel, and keeps them in the address bar', async () => {
    const { ports } = await boot('#tab=diffusion&tracts=slf-left');
    expect(ports.showTracts).toHaveBeenCalledWith(['slf-left']);
    expect(location.hash).toContain('tracts=slf-left');
  });

  describe('BOOT-36 focus on the stage while it loads', () => {
    /** The stage as the page and the renderer leave it: focusable, its canvas on it. */
    function stage() {
      const host = document.getElementById('viewport')!;
      host.tabIndex = -1;
      engine.canvas.tabIndex = 0;
      host.append(engine.canvas);
      return host;
    }

    test('passes to the canvas once the model is ready', async () => {
      stage().focus();
      await boot();
      expect(document.activeElement).toBe(engine.canvas);
    });

    test('stays where the reader moved it', async () => {
      stage();
      const elsewhere = document.body.appendChild(document.createElement('button'));
      elsewhere.focus();
      await boot();
      expect(document.activeElement).toBe(elsewhere);
      elsewhere.remove();
    });
  });

  test('says what a link restored, because the announcer exists before the restore', async () => {
    await boot(`#hidden=${hiddenRegion}`);
    await vi.waitFor(() => expect(region.textContent).toBe('1 part hidden'));
  });

  test('hands the page the announcer’s part sentence, said with the count the next change makes', async () => {
    const { app } = await boot();
    app.world!.speech.part('Hidden: X, left.');
    app.world!.anatomy.hideRegions([hiddenRegion]);
    flushSync();
    expect(region.textContent).toBe('Hidden: X, left. 1 part hidden');
  });

  test('names an unpublished anatomy and opens the published one', async () => {
    const { app } = await boot('#anatomy=nobody');
    expect(createEngine.mock.calls[0]![0].manifestUrl).toMatch(/\/models\/cdmd\/manifest\.json$/);
    expect(app.session.state.notice!.text).toBe(
      t('en', 'link').notApplied(t('en', 'link').fields.anatomy),
    );
  });

  test('a kept scan that cannot be opened is said, removed and not listed; the published brain opens', async () => {
    const note = { anatomy: YOUR_SCAN, name: 'old.mgz', bytes: 6, id: 'old' };
    localStorage.setItem(PREF_KEYS.keptScan, JSON.stringify(note));
    const { app } = await boot('#anatomy=your-scan');
    expect(createEngine.mock.calls[0]![0].manifestUrl).toMatch(/\/models\/cdmd\/manifest\.json$/);
    expect(app.session.state.notice!.text).toBe(scanCopy.reasons.keptOld('old.mgz'));
    expect(localStorage.getItem(PREF_KEYS.keptScan)).toBeNull();
    expect(app.world!.anatomies.map(({ id }) => id)).toEqual(['cdmd']);
  });

  test('a kept scan removed, here or in another tab, leaves the Subject list at once', async () => {
    await keepFiles({ 'manifest.json': 6 });
    const { app } = await boot();
    expect(app.world!.anatomies.map(({ id }) => id)).toEqual(['cdmd', 'your-scan']);
    await app.world!.userScan.forget();
    expect(app.world!.anatomies.map(({ id }) => id)).toEqual(['cdmd']);

    await keepFiles({ 'manifest.json': 6 });
    const listed = await boot();
    expect(listed.app.world!.anatomies.map(({ id }) => id)).toEqual(['cdmd', 'your-scan']);
    localStorage.removeItem(PREF_KEYS.keptScan);
    globalThis.dispatchEvent(new StorageEvent('storage', { key: PREF_KEYS.keptScan }));
    expect(listed.app.world!.anatomies.map(({ id }) => id)).toEqual(['cdmd']);
  });

  test('opens the defaults when the link names a layer the anatomy does not publish', async () => {
    createEngine.mockImplementation(async ({ atlas }: EngineOptions) => {
      if (atlas)
        throw Object.assign(new Error(`Unknown atlas: ${atlas}`), { code: 'unknown-layer' });
      return engine;
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app } = await boot('#atlas=nonexistent&detail=learning');
    expect(createEngine.mock.calls.map(([options]) => [options.atlas, options.detail])).toEqual([
      ['nonexistent', 'learning'],
      [undefined, undefined],
    ]);
    expect(app.session.state.status).toBe('ready');
    expect(app.session.state.notice!.text).toBe(
      t('en', 'link').notApplied(t('en', 'link').fields.atlas),
    );
  });

  test('reports the download’s progress while it runs, and not after it failed', async () => {
    let fail: (error: Error) => void;
    let report: EngineOptions['onProgress'];
    const start = boot('', (options) => {
      report = options.onProgress;
      return new Promise((_resolve, reject) => (fail = reject));
    });
    await vi.waitFor(() => expect(report).toBeDefined());
    const [app] = apps;
    report!({ loaded: 1, total: 4 });
    expect(app!.session.state).toMatchObject({
      status: 'loading',
      progress: { loaded: 1, total: 4 },
    });
    // Once the cortex is drawn, the progress is the internal anatomy's, and says so.
    report!({ loaded: 2, total: 4, internal: true });
    expect(app!.session.state.progress).toEqual({ loaded: 2, total: 4, internal: true });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fail!(assetError);
    await start;
    report!({ loaded: 2, total: 4 });
    expect(app!.session.state.status).toBe('error');
  });

  test.each(['', '#embed=1'])(
    'compiles programs ahead only once the start is over and drawn (%s)',
    async (hash) => {
      vi.stubGlobal('requestIdleCallback', (run: () => void) => run());
      const compiling = () => engine.calls.filter((call) => call.method === 'compilePrograms');
      const started = boot(hash);
      apps.at(-1)!.embed?.invite();
      await started;
      expect(compiling()).toHaveLength(0);
      await expect.poll(() => compiling().length).toBe(1);
      vi.unstubAllGlobals();
    },
  );

  test('SW-01 keeps the anatomy for offline from a page of its own, and installs nothing from a frame', async () => {
    vi.mocked(keepAnatomyCached).mockClear();
    vi.mocked(releaseUnseen).mockClear();
    const framed = boot('#embed=1');
    apps.at(-1)!.embed!.invite();
    await framed;
    expect(keepAnatomyCached).not.toHaveBeenCalled();
    // The copies held for the worker are let go.
    expect(releaseUnseen).toHaveBeenCalledOnce();
    await boot('');
    expect(keepAnatomyCached).toHaveBeenCalledOnce();
    expect(releaseUnseen).toHaveBeenCalledOnce();
  });

  test('prepares the first cut ahead, once the first atlas is shown and drawn', async () => {
    vi.stubGlobal('requestIdleCallback', (run: () => void) => run());
    const { app } = await boot();
    const prefetches = () => engine.calls.filter((call) => call.method === 'prefetch');
    // Not in the frame the ready stage is drawn in.
    expect(prefetches()).toHaveLength(0);
    await expect.poll(() => app.clinicalProse.state.status).not.toBe('idle');
    await app.clinicalProse.load();
    await expect.poll(() => prefetches().length).toBe(1);
    vi.unstubAllGlobals();
  });

  test('asks for the findings’ text once idle, and at once for a link that opens on a deficit', async () => {
    const idle: (() => void)[] = [];
    vi.stubGlobal('requestIdleCallback', (run: () => void) => idle.push(run));
    const plain = (await boot('#anatomy=cdmd')).app;
    await expect.poll(() => idle.length).toBeGreaterThan(0);
    expect(plain.clinicalProse.state.status).toBe('idle');
    idle.shift()!();
    expect(plain.clinicalProse.state.status).toBe('loading');
    // F-TRACT and the first cut would slow it down, so they wait for it.
    expect(idle).toHaveLength(0);
    expect(plain.world!.ftract.state.status).toBe('idle');
    await plain.clinicalProse.load();
    expect(plain.clinicalProse.state.status).toBe('ready');
    await expect.poll(() => idle.length).toBe(1);
    expect(plain.world!.ftract.state.status).not.toBe('idle');
    vi.unstubAllGlobals();

    let asked: string | undefined;
    const app = createApp();
    apps.push(app);
    history.replaceState(null, '', `${location.pathname}#anatomy=cdmd&deficit=aphasia`);
    await startApp(app, async (options) => {
      asked = app.clinicalProse.state.status;
      return createEngine(options);
    });
    expect(asked).toBe('loading');
  });

  test('fetches the other atlas on the first intent only, never at the start', async () => {
    vi.stubGlobal('requestIdleCallback', (run: () => void) => run());
    const { app } = await boot();
    const layers = () =>
      engine.calls.filter((call) => call.method === 'prefetchLayer').map((c) => c.args);
    // The start's deferred work has run once the cut prefetch has.
    await expect.poll(() => app.clinicalProse.state.status).not.toBe('idle');
    await app.clinicalProse.load();
    await expect.poll(() => engine.calls.some((call) => call.method === 'prefetch')).toBe(true);
    vi.unstubAllGlobals();
    expect(layers()).toEqual([]);
    prefetchOtherAtlas(app.world!.engine.model);
    prefetchOtherAtlas(app.world!.engine.model);
    expect(layers()).toEqual([['hcp-mmp']]);
  });

  test('fetches ahead the atlas a function is drawn on, unless it is shown', async () => {
    const { app } = await boot();
    const { model } = app.world!.engine;
    const layers = () =>
      engine.calls.filter((call) => call.method === 'prefetchLayer').map((c) => c.args);
    prefetchFunctionAtlas(model);
    expect(layers()).toEqual([['hcp-mmp']]);
    await model.setAtlas('hcp-mmp');
    // Reading the GPU's name opens a WebGL context.
    const { reads } = quality;
    prefetchFunctionAtlas(model);
    expect(layers()).toHaveLength(1);
    expect(quality.reads).toBe(reads);
  });

  test('stays on the link’s address bar until a settled camera writes the scene', async () => {
    vi.useFakeTimers();
    const { app } = await boot();
    app.world!.anatomy.setHemisphere('left');
    flushSync();
    expect(location.hash).toBe('');
    await vi.advanceTimersByTimeAsync(250);
    expect(location.hash).toContain('hemi=left');
  });

  test('takes a link edited in place as scene commands, in the link’s language, and does not save it', async () => {
    await boot();
    history.replaceState(null, '', '#lang=fr&view=left');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await vi.waitFor(() => expect(apps[0]!.session.state.view).toBe('left'));
    expect(document.documentElement.lang).toBe('fr');
    expect(localStorage.getItem('planum-lang')).toBeNull();
  });

  test('a link followed while the app starts is applied once it has opened', async () => {
    await boot('#view=left', async () => {
      const newURL = new URL('#view=superior', location.href).href;
      // The event is a task of its own: the app may have written its address by then.
      history.replaceState(null, '', '#view=left');
      window.dispatchEvent(new HashChangeEvent('hashchange', { newURL }));
      return engine;
    });
    await expect.poll(() => apps[0]!.session.state.view).toBe('superior');
  });

  test('disposes the engine when the page is finally left, and not when it is kept for Back', async () => {
    await boot();
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    expect(engine.model.disposed).toBe(false);
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
    expect(engine.model.disposed).toBe(true);
  });
});

describe('the controllers', () => {
  test('share one scene-command counter: a command overtakes a link restore', async () => {
    const { app } = await boot();
    const world = app.world!;
    const restoring = world.links.restore({ state: { view: 'right' }, rejected: [] }, {});
    world.commands.begin();
    expect(await restoring).toBeNull();
  });

  test('read the session through the adapter, so a failure is worded in the reader’s language', async () => {
    const { app } = await boot();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    app.chooseLanguage('fr');
    app.world!.commands.fail('landmark', new Error('no mesh'));
    expect(app.session.state.notice!.text).toBe(t('fr', 'errors').operations.landmark);
  });

  test('select the region a click on the model picked, and show its detail without raising the sheet', async () => {
    const { ports } = await boot();
    engine.emit('pick', { id: PICKED, point: null });
    expect(engine.model.state.selectedRegion?.id).toBe(PICKED);
    expect(ports.showDetailInPlace).toHaveBeenCalled();
    expect(ports.revealOnSelect).not.toHaveBeenCalled();
  });

  test('place a lesion where the model was pressed, its report shown without raising the sheet', async () => {
    const { app, ports } = await boot();
    engine.emit('lesionPoint', { point: [10, 20, 30] });
    expect(app.world!.lesion.sphere?.centre).toEqual([10, 20, 30]);
    expect(ports.showDetailInPlace).toHaveBeenCalled();
    expect(ports.showDetail).not.toHaveBeenCalled();
  });

  test('place a lesion during a lesson without leaving it: its tab, landmark and panel stay', async () => {
    const { app, ports } = await boot('#tab=circuits&circuit=vision&step=3');
    const world = app.world!;
    await vi.waitFor(() => expect(world.view.current.lesson.circuit).toBe('vision'));
    const landmark = world.view.current.selectedRegion?.id;
    expect(landmark).toBe('nextbrain:left:484');
    ports.showDetailInPlace.mockClear();
    engine.emit('lesionPoint', { point: [10, 20, 30] });
    expect(world.lesion.sphere?.centre).toEqual([10, 20, 30]);
    expect(world.view.current.explorer).toBe('circuits');
    expect(world.view.current.lesson.circuit).toBe('vision');
    expect(world.view.current.selectedRegion?.id).toBe(landmark);
    expect(ports.showDetailInPlace).not.toHaveBeenCalled();
  });

  test('say a lost graphics context and its return', async () => {
    const { app } = await boot();
    engine.emit('contextLost', undefined);
    expect(app.session.state.status).toBe('context-lost');
    engine.emit('contextRestored', undefined);
    expect(app.session.state.status).toBe('ready');
  });

  test('tell the reader of a download the model started by itself that failed', async () => {
    const { app } = await boot();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    engine.emit('loadError', assetError);
    expect(app.session.state.notice!.text).toContain(t('en', 'errors').operations.whiteMatter);
  });

  test('paint the model from the open function', async () => {
    const id = domains.domains[0]!.id;
    await boot(`#tab=functions&function=${id}&atlas=${domains.atlas}`);
    await vi.waitFor(() => expect(engine.model.settings.paint).not.toBeNull());
  });
});

describe('the keymap', () => {
  test('display keys say the resulting setting, including changes that finish later', async () => {
    await boot('#lang=en');
    for (const [key, said] of [
      ['h', 'Left hemisphere'],
      ['h', 'Right hemisphere'],
      ['h', 'Both hemispheres'],
      ['c', 'Cortex hidden'],
      ['c', 'Cortex shown'],
      ['u', 'Internal anatomy hidden'],
      ['u', 'Internal anatomy shown'],
      ['e', 'Exploded view on'],
      ['e', 'Exploded view off'],
      ['n', 'Region names shown'],
      ['n', 'Region names hidden'],
      ['s', 'Spinal cord shown'],
      ['s', 'Spinal cord hidden'],
    ] as const) {
      await nextTask();
      press(key);
      await expect.poll(() => region.textContent, { message: key }).toBe(said);
    }
  });

  test('the shortcut speaks in French and the same display change from a control stays quiet', async () => {
    const { app } = await boot('#lang=fr');
    press('h');
    await expect.poll(() => region.textContent).toBe('Hémisphère gauche');
    app.world!.anatomy.setHemisphere('both');
    flushSync();
    expect(region.textContent).toBe('Hémisphère gauche');
    app.keyPreference.set(false);
    press('n');
    flushSync();
    expect(region.textContent).toBe('Hémisphère gauche');
  });

  test('a focus or isolation key reports the new state and preserves a lost-selection notice', async () => {
    const { app } = await boot('#lang=en');
    app.world!.anatomy.selectRegion(PICKED);
    flushSync();
    for (const [key, said] of [
      ['f', 'Region focused'],
      ['f', 'Focus off'],
      ['i', 'Region isolated'],
      ['i', 'Isolation off'],
    ] as const) {
      await nextTask();
      press(key);
      flushSync();
      expect(region.textContent).toBe(said);
    }
    press('c');
    await expect.poll(() => region.textContent).toMatch(/selection cleared/i);
  });

  test('acts once the model has loaded: C hides the cortex, a view key frames its view', async () => {
    await boot();
    press('c');
    expect(engine.model.state.cortexVisible).toBe(false);
    press('1');
    expect(cameraCalls().at(-1)).toEqual(['applyView', 'left', { immediate: true }]);
  });

  test('follows the reader’s single-key preference', async () => {
    const { app } = await boot();
    app.keyPreference.set(false);
    press('c');
    expect(engine.model.state.cortexVisible).toBe(true);
    app.keyPreference.set(true);
    press('c');
    expect(engine.model.state.cortexVisible).toBe(false);
  });

  test('turns, pans and zooms the model from the canvas, whose own keys the engine remembers', async () => {
    await boot();
    document.body.append(engine.canvas);
    press('ArrowLeft', engine.canvas);
    engine.canvas.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowLeft',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    press('=', engine.canvas);
    expect(
      cameraCalls()
        .slice(-3)
        .map(([method]) => method),
    ).toEqual(['orbitBy', 'panBy', 'dolly']);
  });

  test('is gone with the app', async () => {
    const { app } = await boot();
    app.dispose();
    press('c');
    expect(engine.model.state.cortexVisible).toBe(true);
  });
});

describe('a failed start', () => {
  test('without WebGL 2 says what is needed, offers no retry and never opens the engine', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const { app } = await boot();
    expect(app.session.state.status).toBe('error');
    expect(app.failure).toEqual({ text: t('en', 'errors').webgl2 });
    expect(createEngine).not.toHaveBeenCalled();
  });

  test('a failed download says so with Retry, and leaves nothing running', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(releaseUnseen).mockClear();
    const failing = vi.fn<CreateEngine>(async () => {
      throw assetError;
    });
    const { app } = await boot('', failing);
    // Only an unknown layer is retried with the defaults; any other error fails the start.
    expect(failing).toHaveBeenCalledOnce();
    expect(app.session.state).toMatchObject({ status: 'error', error: assetError });
    // The page's kept downloads are dropped: no worker will be handed them.
    expect(releaseUnseen).toHaveBeenCalledOnce();
    expect(app.failure).toEqual({
      text: `${t('en', 'errors').operations.start} ${t('en', 'errors').download}`,
      button: t('en', 'viewport').retry,
      dropLink: false,
    });
    expect(app.world).toBeNull();
  });

  test('from a link says the link failed, and Retry opens Planum without it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app } = await boot('#view=left', async () => {
      throw new Error('renderer');
    });
    expect(app.failure).toMatchObject({ dropLink: true });
    expect(app.failure!.text).toContain(t('en', 'errors').linkRetry);
  });

  test('after the engine opened releases it, with the page in the language it was in', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // A build that publishes no neuropsychological domains cannot compose the Functions tab.
    engine = createFakeEngine({ manifest });
    const { app } = await boot('#lang=fr');
    expect(engine.model.disposed).toBe(true);
    expect(app.world).toBeNull();
    expect(app.session.state.status).toBe('error');
    expect(app.failure!.button).toBe(t('fr', 'viewport').retry);
  });
});

describe('the start, the published files and the teardown', () => {
  test('reads the published files from the site root, wherever the page is served', async () => {
    await boot();
    expect(createEngine.mock.calls[0]![0].manifestUrl).toBe(
      `${ASSET_BASE}models/cdmd/manifest.json`,
    );
  });

  test('unmounts the regions before it disposes the engine', async () => {
    const app = createApp();
    apps.push(app);
    let disposedAtTeardown: boolean | undefined;
    stops.push(
      $effect.root(() => {
        $effect(() => {
          if (!app.world) return;
          const withdraw = app.registerPorts(portStubs());
          return () => {
            disposedAtTeardown = engine.model.disposed;
            withdraw();
          };
        });
      }),
    );
    await startApp(app, createEngine);
    app.dispose();
    expect(disposedAtTeardown).toBe(false);
    expect(engine.model.disposed).toBe(true);
  });

  test('unbinds the hashchange and pagehide listeners it bound', async () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const { app } = await boot();
    const bound = (name: string) => add.mock.calls.findLast(([type]) => type === name)![1];
    const [hashchange, pagehide] = [bound('hashchange'), bound('pagehide')];
    app.dispose();
    expect(remove).toHaveBeenCalledWith('hashchange', hashchange);
    expect(remove).toHaveBeenCalledWith('pagehide', pagehide);
  });

  test('ends a start its app was disposed during: the engine released, nothing bound, said or released', async () => {
    vi.mocked(releaseUnseen).mockClear();
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const opening = createApp();
    apps.push(opening);
    await startApp(opening, async () => {
      opening.dispose();
      return engine;
    });
    expect(engine.model.disposed).toBe(true);

    // Disposed once its world has begun, while the world's catalogs load.
    engine = createFakeEngine({ manifest, domains: domains as never });
    const composing = createApp();
    apps.push(composing);
    Object.defineProperty(engine.model, 'domains', {
      get: () => (composing.dispose(), domains),
    });
    await startApp(composing, createEngine);
    expect(engine.model.disposed).toBe(true);

    for (const app of [opening, composing]) {
      expect(app.world).toBeNull();
      expect(app.failure).toBeUndefined();
    }
    const listeners = ({ mock }: typeof add | typeof remove) =>
      mock.calls.filter(([type]) => type === 'hashchange').map(([, listener]) => listener);
    expect(listeners(remove)).toEqual(expect.arrayContaining(listeners(add)));
    expect(releaseUnseen).not.toHaveBeenCalled();
  });

  test('gives the engine the theme the reader chooses', async () => {
    const { app } = await boot();
    app.theme.choose('dark');
    await expect
      .poll(() =>
        engine.calls.filter((call) => call.method === 'applyTheme').map((call) => call.args),
      )
      .toContainEqual(['dark']);
  });
});

describe('every controller shares the one scene-command counter', () => {
  const restoring = (world: NonNullable<App['world']>) =>
    world.links.restore({ state: { view: 'right' }, rejected: [] }, {});

  test('an excursion command overtakes a link restore', async () => {
    const { app } = await boot();
    const world = app.world!;
    const restore = restoring(world);
    void world.excursions.openCircuit(world.circuits.all[0]!.id);
    expect(await restore).toBeNull();
  });

  test('an anatomy command overtakes a link restore', async () => {
    const { app } = await boot();
    const restore = restoring(app.world!);
    void app.world!.anatomy.setSpinalCordVisible(false);
    expect(await restore).toBeNull();
  });
});

describe('the link hooks', () => {
  test('a view key retires the stage hint', async () => {
    const { app } = await boot();
    expect(app.stage.hintRetired).toBe(false);
    press('1');
    expect(app.stage.hintRetired).toBe(true);
  });

  test('a linked region opens the tree group that holds it', async () => {
    const { app } = await boot(`#region=${PICKED}`);
    const group = app.world!.catalog.groups.find((entry) =>
      entry.rows.some((row) => row.region.id === PICKED),
    )!;
    expect(app.session.state.expanded.has(group.key)).toBe(true);
  });

  test('leaving a lesson a link opened returns to the scene the link found', async () => {
    const circuit = (
      await loadCircuitCatalog(manifest, await loadClinicalCatalog(manifest, domains.units))
    ).all[0]!.id;
    const { app } = await boot(`#tab=circuits&circuit=${circuit}`);
    expect(engine.model.state.selectedRegion).not.toBeNull();
    await app.world!.excursions.leaveLesson();
    expect(engine.model.state.selectedRegion).toBeNull();
  });

  test('a link forgets the scene an excursion would restore', async () => {
    const { app } = await boot();
    const world = app.world!;
    await world.excursions.openDeficit(world.clinical.search('', 'en')[0]!.id);
    expect(world.excursions.restorable).toBe(true);
    await world.links.restore({ state: {}, rejected: [] }, {});
    expect(world.excursions.restorable).toBe(false);
  });

  test('Restore after Reset display leaves the internal anatomy a deficit hid for the next atlas to bring back', async () => {
    const { app } = await boot();
    const { anatomy, excursions } = app.world!;
    const { model, camera } = engine;
    vi.spyOn(camera, 'frameRegions').mockImplementation((ids) =>
      model.settings.internalVisible ? { unseen: ids, least: 0 } : { unseen: [], least: 1 },
    );
    await excursions.openDeficit('alexia');
    expect(model.settings.internalVisible).toBe(false);
    anatomy.resetDisplay();
    expect(model.settings.internalVisible).toBe(true);
    await anatomy.restoreBeforeReveal();
    expect(model.settings.internalVisible).toBe(false);
    await excursions.chooseAtlas('hcp-mmp');
    expect(model.settings.internalVisible).toBe(true);
  });

  test('a link ends the Tracts excursion before it applies its own display', async () => {
    const { app } = await boot();
    const world = app.world!;
    world.excursions.chooseExplorer('diffusion');
    expect(world.excursions.tractsHeld).toBe(true);
    await world.links.restore(decodeState('opacity=0.5'), {});
    expect(engine.model.settings.cortexOpacity).toBe(0.5);
  });
});

describe('the mounted shell', () => {
  test('follows the session’s status and the reader’s language', () => {
    history.replaceState(null, '', location.pathname);
    const target = document.body.appendChild(document.createElement('div'));
    target.id = 'app';
    const app = createApp();
    apps.push(app);
    const shell = mount(AppShell, { target, ...shellOptions(app) });
    flushSync();
    expect(target.dataset.status).toBe('loading');
    app.session.setLoaded();
    app.chooseLanguage('fr');
    flushSync();
    expect(target.dataset.status).toBe('ready');
    expect(target.querySelector('aside')!.getAttribute('aria-label')).toBe(
      t('fr', 'workspace').panelAria,
    );
    unmount(shell);
    target.remove();
  });
});
