import { flushSync } from 'svelte';
import { ASSET_BASE } from '../../build/site.ts';
import { keepAnatomyCached } from '../boot/keep-cached.ts';
import { releaseUnseen } from '../lib/core/assets/asset-cache.ts';
import { adoptStagedFiles, localAnatomy, SCAN_ANATOMY } from '../lib/core/assets/local-anatomy.ts';
import { loadAnatomies, resolveAnatomy } from '../lib/core/assets/published-anatomy.ts';
import { loadOtherAnatomyFiles } from '../lib/core/assets/published-assets.ts';
import { ALL_DOMAINS, paintAtlas } from '../lib/core/catalog/neuropsych-domains.ts';
import { loadTractCatalog } from '../lib/core/diffusion/catalogs.ts';
import { scanCopy, t } from '../lib/core/i18n/index.ts';
import { startFailure } from '../lib/core/i18n/errors.ts';
import { prefetchAtlas } from '../lib/core/state/boot.ts';
import type { ConnectionHints } from '../lib/core/state/boot.ts';
import { decodeState } from '../lib/core/state/url-state.ts';
import type {
  CreateEngine,
  Engine,
  EngineError,
  EngineModel,
  EngineSections,
} from '../lib/engine/api.ts';
import { createEngine as createRealEngine } from '../lib/engine/index.ts';
import { qualityProfile } from '../lib/engine/render/quality.ts';
import { keptFiles, keptScan } from '../lib/state/kept-scan.ts';
import { APP } from './application.svelte.ts';
import type { App } from './application.svelte.ts';
import { bindAppLifecycle } from './lifecycle.ts';
import { missingWebgl } from './webgl-check.ts';
import type { MissingWebgl } from './webgl-check.ts';
import { composeWorld } from './world.ts';

/** What `mount` is given for `App.svelte`: its status and language follow the app, and every region can read the app from the context. */
export function shellOptions(app: App) {
  return {
    props: {
      get status() {
        return app.session.state.status;
      },
      get lang() {
        return app.language.current;
      },
    },
    context: new Map([[APP, app]]),
  };
}

/** How long the idle callback may wait before the first cut is prepared anyway. */
const PREFETCH_FALLBACK_MS = 1500;

const atlasPrefetched = new WeakSet<EngineModel>();

/**
 * The first time the reader points at or focuses the Atlas control, fetch the other cortical atlas
 * ahead of a switch, where the GPU and connection allow it.
 */
export function prefetchOtherAtlas(model: EngineModel): void {
  if (atlasPrefetched.has(model)) return;
  atlasPrefetched.add(model);
  prefetchFrom(model, model.manifest.atlases);
}

/** As the Functions tab opens, fetch the atlas its maps are drawn on, where it is not the one shown. */
export function prefetchFunctionAtlas(model: EngineModel): void {
  const id = paintAtlas(model.domains!, ALL_DOMAINS, model.settings.atlas);
  prefetchFrom(model, [{ id }]);
}

/** Fetches the first of `atlases` that is not shown, where the GPU and connection allow it. */
function prefetchFrom(model: EngineModel, atlases: readonly { id: string }[]): void {
  // Reading the GPU's name opens a WebGL context, so not when there is nothing to fetch.
  if (atlases.every(({ id }) => id === model.settings.atlas)) return;
  const atlas = prefetchAtlas(atlases, model.settings.atlas, {
    prefetchLayers: qualityProfile().prefetchLayers,
    connection: (globalThis.navigator as { connection?: ConnectionHints } | undefined)?.connection,
  });
  if (!atlas) return;
  model.prefetchLayer(atlas.id).catch((error) => console.warn('Prefetch failed:', error));
}

/**
 * Once the first atlas is on screen, download, build and compile the first cut, which otherwise
 * waits for all three after the click. The gate reads memory and the connection, not the GPU.
 */
function prefetchFirstCut(sections: EngineSections): void {
  if (!qualityProfile({ integrated: false }).prefetchCut) return;
  whenIdle(() => {
    sections.prefetch().catch((error) => console.warn('Cut prefetch failed:', error));
  });
}

/** Runs once the first brain has been drawn and the page is idle. */
function whenIdle(run: () => void): void {
  const idle =
    globalThis.requestIdleCallback ?? ((run: () => void) => setTimeout(run, PREFETCH_FALLBACK_MS));
  requestAnimationFrame(() => requestAnimationFrame(() => idle(run)));
}

/**
 * Opens the engine on the stage, for the atlas and detail level a link names. A layer this anatomy
 * does not publish opens the defaults instead: the link's check then names it.
 */
async function openEngine(
  app: App,
  createEngine: CreateEngine,
  manifestUrl: string,
  wanted: { atlas?: string | undefined; detail?: string | undefined },
): Promise<Engine> {
  const host = document.getElementById('viewport');
  if (!host) throw new Error('The stage element #viewport is not on the page.');
  const open = (atlas?: string, detail?: string) =>
    createEngine({
      host,
      manifestUrl,
      ...(atlas !== undefined && { atlas }),
      ...(detail !== undefined && { detail }),
      theme: app.theme.current,
      // The layers download in parallel: once the start has failed, the session drops the other's progress.
      onProgress: (progress) => app.session.setProgress(progress),
    });
  try {
    return await open(wanted.atlas, wanted.detail);
  } catch (error) {
    if ((error as EngineError).code !== 'unknown-layer') throw error;
    console.error(error);
    return await open();
  }
}

/**
 * Loads the anatomy and opens the app on it. The page is mounted already, so its stage says the
 * load's progress and a failure; the reader is told of those by the stage itself, not here.
 * Resolves once the start is over, on a failure screen or a ready stage.
 *
 * An app disposed meanwhile, by a reopen, ends its start at the next step: the app that replaced
 * it follows the scan, and is told what the scan staged meanwhile.
 *
 * `createEngine` is a parameter so the whole start can be exercised without a GPU. `missing` is what
 * main.ts found, so the check opens one WebGL context a page.
 */
export async function startApp(
  app: App,
  createEngine: CreateEngine = createRealEngine,
  missing: MissingWebgl | null = missingWebgl(),
): Promise<void> {
  if (missing) {
    app.fail(new Error(missing), { text: t(app.language.current, 'errors')[missing] });
    return;
  }
  try {
    const arrived = location.hash;
    // A link followed while the app starts is kept here, since the opening writes its own to the address.
    let followed: string | null = null;
    const onEarlyLink = (event: HashChangeEvent) => (followed = new URL(event.newURL).hash);
    globalThis.addEventListener('hashchange', onEarlyLink);
    app.defer(() => globalThis.removeEventListener('hashchange', onEarlyLink));
    // A link is applied field by field: what this anatomy cannot apply is named, not fatal.
    const link = decodeState(arrived);
    const wanted = link.state;
    const modelsUrl = `${ASSET_BASE}models`;
    const index = await loadAnatomies(`${modelsUrl}/anatomies.json`);
    if (app.disposed) return;
    // The reader's scan, once built in this page, is listed with the published anatomies. One kept
    // in this browser is listed too, and read back when it is the subject asked for.
    adoptStagedFiles();
    const requested = wanted.anatomy ?? undefined;
    const opened = localAnatomy();
    // Only a note that a scan was kept loads the checks of its files.
    const kept =
      opened || !keptScan()
        ? null
        : await (await keptFiles()).openKeptScan(requested === SCAN_ANATOMY);
    if (app.disposed) return;
    const refused = kept instanceof Error ? kept : null;
    const local = opened ?? (kept instanceof Error ? null : kept);
    const published = local ? { ...index, anatomies: [...index.anatomies, local] } : index;
    const unpublished =
      requested !== undefined && !published.anatomies.some(({ id }) => id === requested);
    // A kept scan refused is said by its own notice, not as a subject the link could not apply.
    if (unpublished && !refused) link.rejected.push('anatomy');
    // Resolve the requested subject before constructing a scene for it.
    const anatomy = resolveAnatomy(published, unpublished ? undefined : requested);
    if (anatomy !== published.default) {
      await loadOtherAnatomyFiles();
      await loadTractCatalog(anatomy);
      if (app.disposed) return;
    }
    if (app.embed) {
      // A frame in a course page names its subject from the index, then downloads nothing until asked.
      app.embed.subject = published.anatomies.find(({ id }) => id === anatomy)!;
      await app.embed.invitation;
      if (app.disposed) return;
    } else if (wanted.selectedDeficit) {
      // The profile the link opens reads it, so it downloads beside the anatomy.
      app.clinicalProse.load();
    }
    const engine = await openEngine(
      app,
      createEngine,
      `${modelsUrl}/${anatomy}/manifest.json`,
      wanted,
    );

    const world = await composeWorld(app, engine, published);
    // The regions that draw from the engine mount here, and hand over the ports the controllers reach.
    app.attach(world);
    flushSync();
    // The camera opened inside the brain with no dock to clear: frame it with the dock in place.
    engine.camera.setFramingSource(app.stage.framing);
    engine.camera.applyView('oblique', { immediate: true });
    const notApplied = await world.links.restore(link, { immediate: true });
    if (app.disposed) return;
    app.session.setLoaded();
    world.links.report(notApplied);
    // Said once the opening's own actions are done: any of them retires standing information.
    const adopted = world.userScan.takeAdopted();
    if (adopted && world.view.current.anatomy === SCAN_ANATOMY) {
      const copy = scanCopy(app.language.current);
      app.session.notify({
        kind: 'info',
        text: adopted === 'atlases' ? copy.atlasesReady : copy.lobulesReady,
      });
    }
    // What a folder added while another subject showed is said once the scan opens.
    const placed = world.view.current.anatomy === SCAN_ANATOMY && world.userScan.takePlaced();
    if (placed) {
      const copy = scanCopy(app.language.current);
      app.session.notify(
        placed === 'tracts'
          ? { kind: 'info', text: copy.tractsReady, action: 'show-tracts' }
          : { kind: 'info', text: copy.nextbrainReady },
      );
    }
    // Followed once open, the scan's later builds are drawn on the link's scene, not the default.
    world.followScan();
    // A build staged as it opened may have opened the app again already.
    if (app.disposed) return;
    if (refused) {
      const [{ en, fr }, { scanReason }] = await Promise.all([
        import('../lib/core/i18n/areas/scan.ts'),
        import('../lib/core/user-scan/scan-error.ts'),
      ]);
      if (app.disposed) return;
      const reasons = app.language.current === 'fr' ? fr.reasons : en.reasons;
      app.session.notify({ kind: 'error', text: scanReason(reasons, refused) });
    }
    // The stage took focus while it had no canvas (the skip link, a frame's Load): the keys are the canvas's.
    if (document.activeElement === document.getElementById('viewport')) engine.canvas.focus();
    whenIdle(async () => {
      engine.compilePrograms().catch((error) => console.warn('Compiling ahead failed:', error));
      // A frame was asked for the brain alone: a cut it did not open is not fetched ahead.
      if (app.embed) return;
      // Ahead of the first finding and Julich-Brain area opened, and kept for a visit offline.
      // The findings' text comes first: beside the other two it would take several times as long.
      await app.clinicalProse.load();
      if (app.disposed) return;
      world.ftract.load();
      prefetchFirstCut(engine.sections);
    });
    globalThis.removeEventListener('hashchange', onEarlyLink);
    globalThis.addEventListener('hashchange', world.links.onHashChange);
    app.defer(() => globalThis.removeEventListener('hashchange', world.links.onHashChange));
    app.defer(bindAppLifecycle(app));
    // The worker's install downloads the whole app, which a course page's visitor did not ask for.
    if (app.embed) releaseUnseen();
    else keepAnatomyCached();
    if (followed !== null) {
      history.replaceState(history.state, '', followed || location.pathname + location.search);
      void world.links.onHashChange();
    }
  } catch (error) {
    // A start its app's disposal ended is not this page's failure, and its downloads are the next app's.
    if (app.disposed) return;
    console.error(error);
    // No worker will take this page's downloads now.
    releaseUnseen();
    app.dispose();
    const failure = startFailure(
      error,
      app.language.current,
      location.hash.replace(/^#/, '') !== '',
    );
    app.fail(error instanceof Error ? error : new Error(String(error), { cause: error }), failure);
  }
}
