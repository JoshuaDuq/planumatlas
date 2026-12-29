<script lang="ts">
  import { getAbortSignal, hasContext, untrack } from 'svelte';
  import { ASSET_BASE } from '../../../build/site.ts';
  import type { Snippet } from 'svelte';
  import { nativeSpace } from '../../lib/core/coordinates/spaces.ts';
  import { tractCatalog } from '../../lib/core/diffusion/catalogs.ts';
  import { isIndependentTractReference } from '../../lib/core/diffusion/presentation.ts';
  import { sulcExtent } from '../../lib/core/catalog/sulcal-depth.ts';
  import { visibilityOf } from '../../lib/core/catalog/visibility.ts';
  import { scanCopy, t } from '../../lib/core/i18n/index.ts';
  import { SCAN_ANATOMY } from '../../lib/core/assets/local-anatomy.ts';
  import { codeOf, failureNotice, TractViewerLoadError } from '../../lib/core/i18n/errors.ts';
  import { mapFileReason } from '../../lib/core/user-map/map-file-error.ts';
  import { comparesMap, legendFor, paintFor, paintKind } from '../../lib/core/state/paint.ts';
  import { publishesSpinalCord } from '../../lib/core/state/scene-commands.ts';
  import { modelUsable } from '../../lib/core/state/session.ts';
  import type { CutMode, Explorer, Rgb, ViewName } from '../../lib/types/index.ts';
  import { OWN_KEYS_ATTRIBUTE } from '../../lib/core/keyboard.ts';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { createMprDialog } from '../../features/sections/mpr-dialog.svelte.ts';
  import type MprDialog from '../../features/sections/MprDialog.svelte';
  import { createSectionControls } from '../../features/sections/section-controls.svelte.ts';
  import SectionBar from '../../features/sections/SectionBar.svelte';
  import type { SnapshotStage, SnapshotSubject } from '../../features/snapshot/snapshot.ts';
  import SectionPopover from '../../features/sections/SectionPopover.svelte';
  import CoordinatePopover from '../../features/lesion/CoordinatePopover.svelte';
  import { announce } from '../../lib/ui/announcer.svelte.ts';
  import { mapCaptions, mapKey, mapKeys, mapSaid } from '../../features/user-map/key.ts';
  import LesionPopover from '../../features/lesion/LesionPopover.svelte';
  import Dock from '../../features/stage/Dock.svelte';
  import type { DockCommands } from '../../features/stage/dock-commands.ts';
  import { createFullscreen } from '../../features/stage/fullscreen.ts';
  import type { Fullscreen } from '../../features/stage/fullscreen.ts';
  import type { HoverSources } from '../../features/stage/hover-text.ts';
  import OrientationGizmo from '../../features/stage/OrientationGizmo.svelte';
  import RouteMarks from '../../features/stage/RouteMarks.svelte';
  import RegionNames from '../../features/stage/RegionNames.svelte';
  import { namesDrawn } from '../../features/stage/region-names.ts';
  import VisualAreaNames from '../../features/stage/VisualAreaNames.svelte';
  import { visualFieldMapOpen } from '../../lib/state/visual-field-map.svelte.ts';
  import { bodyMapOpen } from '../../lib/state/body-map.svelte.ts';
  import { languageNetworkOpen } from '../../lib/state/language-network.svelte.ts';
  import { keyedSurface } from '../../features/stage/stage-keys.ts';
  import type { ColoredNetworks } from '../../features/stage/stage-keys.ts';
  import StageKeys from '../../features/stage/StageKeys.svelte';
  import StageOverlay from '../../features/stage/StageOverlay.svelte';
  import { APP, getApp } from '../application.svelte.ts';
  import type { World } from '../application.svelte.ts';
  import { casesKey } from '../../lib/core/panels/stroke-cases.ts';
  import { lobeRows } from '../../lib/core/catalog/lobes.ts';
  import { lobeKeyRows } from '../../lib/core/panels/navigator.ts';
  import type { View } from '../../lib/state/view.svelte.ts';
  import { stageFacts } from '../stage-facts.ts';

  /** `children` is the stage status, drawn before and after the engine. */
  let { children }: { children?: Snippet } = $props();

  /** A Circuits map is open in front: it draws its own colours over tissue. */
  const circuitMapOpen = (view: Pick<View, 'explorer' | 'lesson'>) =>
    visualFieldMapOpen(view) || bodyMapOpen(view) || languageNetworkOpen(view);

  // main.ts always mounts the shell with the app; the shell's own tests mount it bare.
  const app = hasContext(APP) ? getApp() : null;
  const world = $derived(app?.world ?? null);

  // Once NextBrain is shown, from the tip or the masthead's list, the tip has done its work for good.
  $effect(() => {
    if (app?.detailTipOffered && world?.view.current.detail === 'nextbrain') {
      untrack(() => app.dismissDetailTip());
    }
  });

  // The list and each tract profile can ask for a scan. Leaving its panel retires that request.
  const tractPanel = $derived(
    world?.view.current.explorer === 'diffusion'
      ? app!.ports.detailShown()
        ? (world.view.current.selectedTract ?? 'detail')
        : 'list'
      : null,
  );
  let tractPanelSignal: AbortSignal | undefined;

  let host = $state<HTMLElement>();
  let keys = $state<StageKeys>();
  let linkedMri = $state<MprDialog>();
  let dock = $state<Dock>();
  /** The coordinate typed in the Anatomy search, which the Coordinate popover opens with once. */
  let typedCoordinate = $state.raw<{ text: string } | null>(null);
  // The Linked MRI's code is a chunk of its own, fetched the first time the dialog opens.
  let LinkedMri = $state<typeof MprDialog>();
  let fetchingLinkedMri = false;
  // The network matrix and its wording are a chunk of their own, fetched when first asked for.
  let NetworkMatrix =
    $state<typeof import('../../features/connectivity/NetworkMatrixDialog.svelte').default>();
  let matrixOpen = $state(false);
  let HighlightSets =
    $state<typeof import('../../features/highlights/HighlightSets.svelte').default>();
  let setsOpen = $state(false);
  let setsInstant = $state(false);
  let TerritoryBrowser =
    $state<typeof import('../../features/stage/TerritoryBrowser.svelte').default>();
  let territoriesOpen = $state(false);
  let territoriesInstant = $state(false);
  let Crosswalk =
    $state<typeof import('../../features/inspector/NetworkCrosswalk.svelte').default>();
  let crosswalkOpen = $state(false);
  let crosswalkInstant = $state(false);
  let Lobules = $state<typeof import('../../features/stage/CerebellarLobules.svelte').default>();
  let lobulesOpen = $state(false);
  let lobulesInstant = $state(false);
  let PeakTable = $state<typeof import('../../features/lesion/PeakTable.svelte').default>();
  let peaksOpen = $state(false);
  let peaksInstant = $state(false);

  async function openPeaks(event: MouseEvent, close: () => void) {
    peaksInstant = isKeyboardActivation(event);
    close();
    // The popover's command disappears. Give the dialog a stable invoker on the dock.
    document
      .querySelector<HTMLElement>('#viewport .stage-tool[data-tool="place"]')
      ?.focus({ preventScroll: true });
    const explorer = world?.view.current.explorer;
    PeakTable ??= (await import('../../features/lesion/PeakTable.svelte')).default;
    // Each opener checks its command is still offered: the reader may have moved on meanwhile.
    if (world?.view.current.explorer === explorer) peaksOpen = true;
  }

  async function openHighlightSets(event: MouseEvent) {
    setsInstant = isKeyboardActivation(event);
    HighlightSets ??= (await import('../../features/highlights/HighlightSets.svelte')).default;
    if (world?.view.current.explorer === 'anatomy' && !world.userMap.drawnMaps.length) {
      setsOpen = true;
    }
  }

  async function openTerritories(event: MouseEvent) {
    territoriesInstant = isKeyboardActivation(event);
    const explorer = world?.view.current.explorer;
    TerritoryBrowser ??= (await import('../../features/stage/TerritoryBrowser.svelte')).default;
    const view = world?.view.current;
    if (view?.explorer === explorer && view?.surfaceColor === 'territory') territoriesOpen = true;
  }
  /** The network keys offer Compare network maps on the Anatomy tab, under a network colour. */
  const networkMapsOffered = () => {
    const view = world?.view.current;
    return (
      view?.explorer === 'anatomy' &&
      ['network', 'network-17', 'cab-np'].includes(view.surfaceColor)
    );
  };
  /**
   * The network keys' command: the dialog opens once the Yeo 17 shares it reads have arrived, while
   * the command is still offered (the effect below ends a request).
   */
  async function openNetworkMaps(instant: boolean) {
    crosswalkInstant = instant;
    world?.regionNetworks17.load({ retry: true });
    Crosswalk ??= (await import('../../features/inspector/NetworkCrosswalk.svelte')).default;
    if (networkMapsOffered()) crosswalkOpen = true;
  }
  // A request ends when its download fails (with a notice) or its command goes while it downloads,
  // so a later download by another route opens nothing.
  $effect(() => {
    const shares = world?.regionNetworks17.state;
    if (shares?.status === 'ready') untrack(() => world!.commands.succeeded('networkMaps'));
    if (!crosswalkOpen || !shares || shares.status === 'ready') return;
    if (shares.status !== 'error') {
      if (!networkMapsOffered()) crosswalkOpen = false;
      return;
    }
    crosswalkOpen = false;
    untrack(() =>
      app!.session.notify(
        failureNotice(shares.error, world!.view.current.lang, 'networkMaps', undefined, () =>
          openNetworkMaps(true),
        ),
      ),
    );
  });

  async function openLobules(event: MouseEvent) {
    lobulesInstant = isKeyboardActivation(event);
    const explorer = world?.view.current.explorer;
    Lobules ??= (await import('../../features/stage/CerebellarLobules.svelte')).default;
    const view = world?.view.current;
    if (view?.explorer === explorer && view?.surfaceColor === 'cerebellar') lobulesOpen = true;
  }
  let matrixInstant = $state(false);

  /** What the stage's controls reach, built once for the world they run in. */
  function controllers({ engine, engineState, session, commands, anatomy, excursions }: World) {
    let sheetMriError: boolean | AbortSignal = false;
    let previousViewerError: Error | undefined;
    function clearSheetMriError() {
      if (!sheetMriError) return;
      sheetMriError = false;
      session.resolveNotice('mri');
    }
    const sections = createSectionControls({
      engine,
      engineState,
      commands,
      session,
      openLinkedMri: async (options) => {
        const opener = document.activeElement;
        try {
          // The panel can close during either download. Open the viewer only after both are ready.
          if (options.signal && !LinkedMri) {
            await loadLinkedMri(commands).catch((error: unknown) => {
              if (
                !options.signal?.aborted &&
                !engine.model.disposed &&
                error instanceof Error &&
                codeOf(error) === undefined
              ) {
                // A module that failed during evaluation rejects later imports with the same error.
                const repeated = error === previousViewerError;
                previousViewerError = error;
                throw new TractViewerLoadError(error, repeated);
              }
              throw error;
            });
            previousViewerError = undefined;
            if (options.signal.aborted || engine.model.disposed) return;
          }
          await excursions.openLinkedMri(options);
        } catch (error) {
          if (engine.model.disposed || options.signal?.aborted) return;
          // The sheet hides stage status. A reload also needs the panel's actionable notice.
          if (!app?.stage.sheetFull && !(error instanceof TractViewerLoadError && error.reload)) {
            clearSheetMriError();
            throw error;
          }
          sheetMriError = options.signal ?? true;
          commands.fail('mri', error, undefined, () => {
            if (options.signal?.aborted) return;
            if (
              opener instanceof HTMLElement &&
              opener.isConnected &&
              opener.checkVisibility({ visibilityProperty: true })
            )
              opener.focus();
            app?.ports.openLinkedMri(options);
          });
          return;
        }
        if (!engine.model.disposed && !options.signal?.aborted) clearSheetMriError();
      },
    });
    const mpr = createMprDialog({
      engine,
      select: anatomy.selectRegion,
      // Following a tract through its slices keeps the tract list in front.
      selectsOnMove: () => world?.view.current.explorer !== 'diffusion',
      showPlane: sections.showMriPlane,
    });
    function toggleMri(options: { instant: boolean }) {
      if (sections.opening) return;
      if (mpr.isOpen()) mpr.close(options);
      else void sections.openLinkedMri(options);
    }
    function leaveTractPanel(signal: AbortSignal) {
      previousViewerError = undefined;
      if (sheetMriError === signal) clearSheetMriError();
      sections.forgetMriFailure(signal);
    }
    return { sections, mpr, toggleMri, leaveTractPanel };
  }
  const stage = $derived(world && untrack(() => controllers(world)));
  $effect.pre(() => {
    const owner = stage;
    if (!owner || tractPanel === null) {
      tractPanelSignal = undefined;
      return;
    }
    const signal = getAbortSignal();
    tractPanelSignal = signal;
    return () => owner.leaveTractPanel(signal);
  });

  // Only the stage goes full screen; the masthead's button and the exit control share this one.
  const fullscreen = $derived<Fullscreen | null>(
    host && app
      ? untrack(() =>
          createFullscreen({
            host: host!,
            lang: () => app.language.current,
            notify: app.session.notify,
          }),
        )
      : null,
  );

  /** The masthead's Full screen. */
  export function toggleFullscreen() {
    fullscreen!.toggle();
  }
  /** Something is full screen (follows `fullscreenchange`). */
  export function isFullscreen() {
    return fullscreen?.active ?? false;
  }

  /** Image pixels per CSS pixel of a save that names no size, and of Copy image. */
  const DEFAULT_SCALE = 2;

  // The drawing code is fetched with the first save or copy.
  const snapshotCode = () => import('../../features/snapshot/snapshot.ts');
  // Downloaded the first time the Overlay tool opens, off the first visit's entry.
  const overlayPopoverCode = () =>
    import('../../features/user-map/OverlayPopover.svelte').catch((error: unknown) => {
      console.error(error);
      throw error;
    });

  /** The masthead's Save image: the visible stage as a captioned PNG, `scale` image pixels per CSS pixel. */
  export async function saveImage(scale = DEFAULT_SCALE) {
    const { commands } = world!;
    // A failed fetch of the drawing code is the save's failure.
    let snapshot: Awaited<ReturnType<typeof snapshotCode>>;
    try {
      snapshot = await snapshotCode();
    } catch (error) {
      commands.fail('snapshot', error);
      return;
    }
    // Read once the code is in, so the caption names the frame the save captures.
    return snapshot.saveSnapshot(
      ...snapshotScene(),
      {
        fail: commands.fail,
        notify(notice) {
          if (notice?.kind === 'info') {
            commands.succeeded('snapshot');
            commands.succeeded('snapshotSize');
          }
          app!.session.notify(notice);
        },
      },
      { scale },
    );
  }

  /** The masthead's Copy image: the same PNG at the default size. A failure is the clipboard's to say. */
  export async function imagePng(): Promise<Blob> {
    const snapshot = await snapshotCode();
    return snapshot.snapshotPng(...snapshotScene(), { scale: DEFAULT_SCALE });
  }

  /** The stage a snapshot is taken of, and what its caption says, as they stand now. */
  function snapshotScene(): [SnapshotStage, SnapshotSubject] {
    const { engine, view: store } = world!;
    const view = store.current;
    const { manifest } = engine.model;
    const reference = isIndependentTractReference(view);
    const cut = stage!.sections.current;
    const region = reference ? null : view.selectedRegion;
    const circuitMap = circuitMapOpen(view) ? view.lesson.map : undefined;
    return [
      { host: host!, stage: app!.stage, keys: keys!, engine },
      {
        lang: view.lang,
        anatomy: manifest.anatomy,
        drawnScale: nativeSpace(manifest.coordinate_spaces)?.scale,
        atlas: view.atlas,
        // The tract reference and the circuit maps draw their own colours, not the masthead's.
        surfaceColor: reference || circuitMap ? 'tissue' : keyedSurface(view),
        circuitMap,
        detail: view.detail,
        offersDetail: manifest.detail_levels.length > 1,
        view: view.view as ViewName,
        reference: reference ? tractCatalog(view.referenceAnatomy).name[view.lang] : null,
        // `current` is null while the cut is off, so its plane is a cut plane.
        section: cut && { ...cut, plane: cut.plane as Exclude<CutMode, 'off'> },
        selection:
          region &&
          `${world!.catalog.label(region.id).name}, ${t(view.lang, 'sides').words[region.hemisphere]}`,
        shown: stageFacts(world!),
        overlays: manifest.coordinate_spaces
          ? mapCaptions(world!.userMap, manifest.coordinate_spaces, view.lang)
          : [],
      },
    ];
  }

  // The hover chip names a region's one network of the 17: their shares come with their colouring.
  $effect(() => {
    if (world?.view.current.surfaceColor === 'network-17') world.regionNetworks17.load();
  });

  // The tracts' streamline direction is an engine getter: it is read again when the tracts say it changed.
  let tractsEpoch = $state(0);
  $effect(() => {
    if (!world) return;
    const { engine } = world;
    const bump = () => tractsEpoch++;
    const offs = [
      engine.on('tractsReady', bump),
      engine.on('tractsVisibility', bump),
      engine.on('tractsActive', bump),
    ];
    return () => offs.forEach((off) => off());
  });

  const directionShown = $derived.by(() => {
    void tractsEpoch;
    return world?.engine.tracts.streamlinesVisible ?? false;
  });

  /** The hover chip names a region as the catalog and the model's published partitions do. */
  const sources = $derived.by((): HoverSources | null => {
    if (!world) return null;
    const { model } = world.engine;
    return {
      regions: model.regions,
      cabNp: model.cabNp,
      networks17: world.regionNetworks17.shares,
      domains: model.domains,
      catalogName: (id) => world.catalog.label(id).name,
      canSelect: model.canSelect,
    };
  });

  // The lobe key walks every region twice, for its lobes and for the names the tree shares, and a
  // camera preset, a selection or a moved cut makes a new view. So it reads the catalog's language
  // and the settings that decide what is on screen, which hold through those.
  const lobes = $derived.by(() => {
    if (!world) return null;
    const { settings, lang } = world.catalog;
    if (settings.surfaceColor !== 'lobe') return null;
    return lobeKeyRows(
      lobeRows(world.engine.model.regions.values(), settings.atlas, lang),
      settings.atlas,
      world.catalog.everySystem,
      lang,
    );
  });

  /** The structure whose agreement the linked MRI shows, by its union's name and side. */
  function agreementName({ engine, engineState, catalog, view }: World): string | null {
    const code = engineState.sections.agreement;
    if (code === null) return null;
    const structure = engine.model.segmentationAgreement!.structures.find((s) => s.code === code)!;
    const side = t(view.current.lang, 'sides').capitalized[structure.hemisphere];
    return `${catalog.label(structure.regions.learning).name} · ${side}`;
  }

  /** Takes focus when a dialog's opener is gone: the Section tool, else the model. */
  /**
   * The tab whose detail reads a placed sphere's report: Deficits keeps a lesion simulated there while
   * no deficit is open (2026-11-20 review); a coordinate's, and any other, is Anatomy's.
   */
  function reportTab(): Explorer {
    const { explorer, selectedDeficit } = world!.view.current;
    const keeps = explorer === 'deficits' && !selectedDeficit && !world!.lesion.coordinate;
    return keeps ? 'deficits' : 'anatomy';
  }

  function sectionToolOrCanvas(canvas: HTMLElement): HTMLElement {
    const tool = [...document.querySelectorAll<HTMLElement>('#viewport .stage-tool')].find(
      (candidate) => candidate.querySelector('[id^="section-tool-"]'),
    );
    return tool?.checkVisibility() ? tool : canvas;
  }

  /** Yeo's networks' key's command. */
  function openNetworkMatrix(event: MouseEvent) {
    matrixInstant = isKeyboardActivation(event);
    matrixOpen = true;
    if (NetworkMatrix) return;
    import('../../features/connectivity/NetworkMatrixDialog.svelte').then(
      (module) => (NetworkMatrix = module.default),
      (error: unknown) => {
        // Closed again, so another press asks again; the failure itself surfaces.
        matrixOpen = false;
        throw error;
      },
    );
  }

  async function loadLinkedMri(commands: World['commands']) {
    LinkedMri = (await import('../../features/sections/MprDialog.svelte')).default;
    commands.succeeded('mri', 'viewer');
  }

  async function fetchLinkedMri({ mpr }: NonNullable<typeof stage>, { commands }: World) {
    fetchingLinkedMri = true;
    try {
      await loadLinkedMri(commands);
    } catch (error) {
      fetchingLinkedMri = false;
      mpr.close({ instant: true });
      commands.fail('mri', error, 'viewer');
    }
  }
  $effect(() => {
    if (world && stage?.mpr.open && !LinkedMri && !fetchingLinkedMri)
      void fetchLinkedMri(stage, world);
  });

  // The stage's part of the interface the controllers and the keymap reach (ports.ts).
  $effect(() => {
    if (!app || !world || !stage) return;
    const { sections, mpr, toggleMri } = stage;
    const withdraw = app.registerPorts({
      // Where one plane fits, it opens on the plane the stage is cut along.
      showMri: (options) => {
        const cut = sections.plane;
        if (!mpr.isOpen() && cut !== 'off' && cut !== 'oblique') mpr.plane = cut;
        mpr.show(options);
      },
      openPreparedPlane: (plane, canOpen) => mpr.openPreparedPlane(plane, canOpen),
      // `M` shares the opener's busy guard; beside the stage the
      // MRI is docked, so the page's keys reach `M` while it is open, and it closes it.
      openMpr: () => toggleMri({ instant: true }),
      closeMpr: () => mpr.close({ instant: true }),
      openLinkedMri: (options) =>
        void sections.openLinkedMri(
          tractPanelSignal ? { ...options, signal: tractPanelSignal } : options,
        ),
      mprOpen: () => linkedMri?.holdsKeys() ?? false,
      mriOpen: () => mpr.isOpen(),
      openStageTool: (tool, entry) => {
        if (tool === 'coordinate') typedCoordinate = { text: entry! };
        void dock!.openFromPanel(tool);
      },
      sayMap: async (map) => {
        await world.mapReach.settled(map.slot);
        if (map.drawn) {
          announce(mapSaid(map, world.view.current.lang, world.mapReach.of(map.slot)));
        }
      },
    });
    const offPick = world.engine.on('pick', ({ point }) => {
      if (point) mpr.follow(point);
    });
    return () => {
      withdraw();
      offPick();
      // A slider frame still queued would run after the dialog is gone.
      mpr.dispose();
    };
  });
</script>

<!-- The main landmark, and the target of the masthead's skip link: tabindex -1 lets it take focus when no canvas can. -->
<main id="viewport" tabindex="-1" bind:this={host} data-sheet-full={app?.stage.sheetFull}>
  {#if app && world && stage && sources}
    {@const current = world.view.current}
    {@const tractReference = isIndependentTractReference(current)}
    {@const { model } = world.engine}
    {@const commands = {
      resetView: world.anatomy.resetView,
      setHemisphere: world.anatomy.setHemisphere,
      setCortexVisible: world.anatomy.setCortexVisible,
      setCortexOpacity: world.anatomy.setCortexOpacity,
      setExploded: world.anatomy.setExploded,
      setCortexSurface: world.anatomy.setCortexSurface,
      setInternalVisible: world.anatomy.setInternalVisible,
      setSpinalCordVisible: world.anatomy.setSpinalCordVisible,
      chooseView(name) {
        if (!app.session.setView(name)) throw new Error(`Unknown view: ${name}`);
        world.engine.camera.applyView(name);
      },
      resetDisplay: world.anatomy.resetDisplay,
      setNamesShown: app.session.setNamesShown,
    } satisfies DockCommands}
    {@const showReport = (close: () => void) => {
      world.excursions.chooseExplorer(reportTab());
      world.anatomy.selectRegion(null);
      app.ports.showDetail();
      // The raised sheet leaves a phone's popover no stage to sit on.
      if (app.media.phone) close();
    }}
    <!-- The report is in the panel beside the stage: its Remove serves, and showing it again would do nothing.
         A phone's sheet may cover it, so a phone keeps the popover's own. -->
    {@const reportShown = () =>
      !app.media.phone &&
      (current.explorer === 'anatomy' || reportTab() === 'deficits') &&
      current.selectedRegion === null &&
      app.ports.detailShown()}
    <StageOverlay
      engine={world.engine}
      stage={app.stage}
      media={app.media}
      lang={current.lang}
      status={current.status}
      {tractReference}
      selectedId={current.selectedRegion?.id ?? null}
      view={current}
      {sources}
      onGuide={current.status === 'ready' && app.guideOffered && !tractReference
        ? () => app.ports.startGuide(true)
        : undefined}
      onDeclineGuide={() => app.dismissGuideOffer()}
      onDetailTip={current.status === 'ready' &&
      app.detailTipOffered &&
      // One prompt at a time: the tip waits for the drag hint to retire and the invitation to go.
      app.stage.hintRetired &&
      !app.guideOffered &&
      !app.touring &&
      !tractReference &&
      // A scan has the level only because its reader added it.
      model.manifest.anatomy.id !== SCAN_ANATOMY &&
      current.detail !== 'nextbrain' &&
      model.manifest.detail_levels.some(({ id }) => id === 'nextbrain')
        ? () => {
            // A failed download keeps its own notice and Retry; the tip is not offered again.
            app.dismissDetailTip();
            void world.anatomy.chooseLayer(() => world.commands.chooseDetail('nextbrain'));
          }
        : undefined}
      onDeclineDetailTip={() => app.dismissDetailTip()}
    />
    <!-- A folder's coordinate spaces are whole once it is measured (world.ts `measured`). -->
    {@const measuring = world.userScan.measuring && model.manifest.anatomy.id === SCAN_ANATOMY}
    {#snippet spacesFollow()}
      <p class="spaces-follow" role="status">{scanCopy(current.lang).spacesFollow}</p>
    {/snippet}
    {#snippet overlayPopover({ close }: { close: () => void })}
      {#if measuring}
        {@render spacesFollow()}
      {:else}
        {#await overlayPopoverCode() then { default: OverlayPopover }}
          <OverlayPopover
            map={world.userMap}
            spaces={model.manifest.coordinate_spaces!}
            lang={current.lang}
            onPlace={async (mm, space, title) => {
              if (await world.coordinates!.place(mm, space, title)) showReport(close);
            }}
          />
        {:catch error}
          <p class="overlay-failed" role="alert">
            {mapFileReason(t(current.lang, 'overlay'), t(current.lang, 'errors'), error)}
          </p>
        {/await}
      {/if}
    {/snippet}
    {#snippet coordinatePopover({ close }: { close: () => void })}
      {#if measuring}
        {@render spacesFollow()}
      {:else}
        {#key typedCoordinate}
          <CoordinatePopover
            lesion={world.lesion}
            placement={world.coordinates!}
            typed={typedCoordinate?.text}
            lang={current.lang}
            {reportShown}
            onReport={() => showReport(close)}
            onPeaks={model.manifest.julich_probabilities
              ? (event) => openPeaks(event, close)
              : undefined}
          />
        {/key}
      {/if}
    {/snippet}
    {#if app.embed}
      <!-- A frame has no tools: the row of a section its link opened, on the dock's plate and in its place.
           `stage` gives it the overlay palette (stage-vars.css). -->
      <div
        class="embed-dock stage"
        {...{ [OWN_KEYS_ATTRIBUTE]: '' }}
        {@attach (node) => app.stage.observeDock(node)}
      >
        <SectionBar
          controls={stage.sections}
          stage={app.stage}
          lang={current.lang}
          view={current}
          {tractReference}
          mriOpen={stage.mpr.open}
          onToggleMri={stage.toggleMri}
        />
      </div>
    {:else}
      <Dock
        bind:this={dock}
        stage={app.stage}
        media={app.media}
        lang={current.lang}
        status={current.status}
        {tractReference}
        view={current}
        cortexSurface={world.userMap.surface}
        prepared={world.excursions.displayBaseline}
        hasSpinalCord={publishesSpinalCord(model.manifest)}
        explodable={!visualFieldMapOpen(current)}
        onLesionPlacing={world.lesion.setPlacing}
        onPlate={world.engine.camera.clearPlate}
        onHighlightSets={current.explorer === 'anatomy' &&
        !world.userMap.drawnMaps.length &&
        ['cdmd', 'mni152'].includes(model.manifest.anatomy.id)
          ? openHighlightSets
          : undefined}
        onRoom={() => {
          // A sheet at the side takes none of the stage's height.
          if (!app.media.sideways) app.ports.lowerSheet();
        }}
        {commands}
        coordinatePopover={world.coordinates ? coordinatePopover : undefined}
        overlayPopover={world.userMap.available && model.manifest.coordinate_spaces
          ? overlayPopover
          : undefined}
      >
        {#snippet sectionPopover({ close })}
          <SectionPopover
            controls={stage.sections}
            lang={current.lang}
            phone={app.media.phone}
            {close}
          />
        {/snippet}
        {#snippet sectionBar()}
          <SectionBar
            controls={stage.sections}
            stage={app.stage}
            lang={current.lang}
            view={current}
            {tractReference}
            mriOpen={stage.mpr.open}
            onToggleMri={stage.toggleMri}
          />
        {/snippet}
        {#snippet lesionPopover({ close, placing, setPlacing })}
          <LesionPopover
            lesion={world.lesion}
            spaces={model.manifest.coordinate_spaces}
            lang={current.lang}
            {placing}
            onPlacing={setPlacing}
            {reportShown}
            onReport={() => showReport(close)}
          />
        {/snippet}
      </Dock>
    {/if}
    <RegionNames
      engine={world.engine}
      shown={namesDrawn({
        namesShown: current.namesShown,
        exploded: current.exploded,
        tractReference,
        lessonOpen: current.explorer === 'circuits' && Boolean(current.lesson.circuit),
        mapOpen: circuitMapOpen(current),
        focused: current.focused,
        painted:
          current.explorer === 'functions' ||
          current.explorer === 'deficits' ||
          (Boolean(current.paint) && paintKind(current.paint) !== 'highlight'),
        tracts: current.explorer === 'diffusion',
      })}
      selected={current.selectedRegion?.id ?? null}
      lobes={keyedSurface(current) === 'lobe' && !current.paint ? lobes : null}
      nameOf={(id) => {
        const name = world.catalog.label(id).name;
        const side = t(current.lang, 'sides').words[world.regions.get(id)!.region.hemisphere];
        return { name, label: `${name}, ${side}` };
      }}
      label={t(current.lang, 'display').names}
      onSelect={world.anatomy.pickRegion}
    />
    {@const lessonCopy = t(current.lang, 'circuits')}
    <RouteMarks
      engine={world.engine}
      marks={current.explorer === 'circuits' &&
      current.lesson.circuit &&
      current.lesson.route &&
      !current.exploded
        ? world.circuits.get(current.lesson.circuit).steps.map((step, index) => ({
            region: step.region,
            label: lessonCopy.routeMark(index, step.name[current.lang]),
          }))
        : []}
      label={lessonCopy.wholeRoute}
      onOpen={(index) => app.ports.openLessonStep(index)}
    />
    {#if world.engine.model.manifest.retinotopy}
      <VisualAreaNames
        engine={world.engine}
        shown={world.visualFieldMap.areasShown && visualFieldMapOpen(current)}
        names={world.engine.model.manifest.retinotopy.visual_areas.areas.map(({ name }) => name)}
      />
    {/if}
    <OrientationGizmo
      engine={world.engine}
      stage={app.stage}
      onTurn={app.session.cameraMoved}
      lang={current.lang}
      ready={modelUsable(current.status)}
      viewName={current.view}
      {commands}
    />
    {@const mapsDrawn = world.userMap.drawnMaps}
    {@const againstMap = comparesMap(current, mapsDrawn.length === 1, model.domains!)}
    <StageKeys
      bind:this={keys}
      stage={app.stage}
      media={app.media}
      touring={app.touring}
      lang={current.lang}
      status={current.status}
      surfaceColor={tractReference || circuitMapOpen(current)
        ? 'tissue'
        : (keyedSurface(current) ?? 'tissue')}
      atlas={current.atlas}
      networks={(model.manifest.networks as ColoredNetworks | undefined) ?? null}
      networks17={model.manifest.networks_17 ?? null}
      cabNp={model.cabNp}
      territories={model.manifest.arterial_territories?.territories ?? null}
      cerebellar={model.manifest.cerebellar_functions?.regions ?? null}
      thickness={model.manifest.cortical_thickness?.display_range_mm ?? null}
      thicknessFitted={model.manifest.scan_statistics?.cortex === 'fitted'}
      sulc={sulcExtent(model.manifest.appearance.field_ranges)}
      {lobes}
      legend={tractReference || (mapsDrawn.length && !againstMap)
        ? null
        : legendFor(
            // The paint the session asks for, which the model may not show yet (syncPaint runs in
            // the world's own effect root).
            {
              ...current,
              paint: paintFor(current, {
                domains: model.domains!,
                clinical: world.clinical,
                lesion: world.lesion.paint,
                connectivity: model.connectivity,
                disorders: model.disorders,
                mapsDrawn: mapsDrawn.length,
                caseDrawn: world.strokeCases.chosen.length > 0,
                highlights: world.highlights.list,
              }),
            },
            {
              domains: model.domains!,
              clinical: world.clinical,
              drawn: (id) => visibilityOf(world.regions.get(id)!.region, current).visible,
              lesion: world.lesion.paint,
              connectivity: model.connectivity,
              disorders: model.disorders,
              label: (id) =>
                `${world.catalog.label(id).name} · ${t(current.lang, 'sides').words[world.regions.get(id)!.region.hemisphere]}`,
              named: (id) =>
                `${world.catalog.label(id).name}, ${t(current.lang, 'sides').words[world.regions.get(id)!.region.hemisphere]}`,
              map: againstMap
                ? {
                    title: mapKey(mapsDrawn[0]!, current.lang)!.title,
                    threshold: mapsDrawn[0]!.settings.threshold,
                  }
                : null,
            },
          )}
      borders={tractReference ? null : current.atlasBorders}
      cases={!tractReference && world.strokeCases.cohort.status === 'ready'
        ? casesKey(world.strokeCases.cohort.data, world.strokeCases.chosen, current.lang)
        : null}
      maps={tractReference || againstMap
        ? []
        : mapKeys(world.userMap, current.lang, world.mapReach)}
      {directionShown}
      onReveal={(event) => app.ports.lowerSheet({ instant: isKeyboardActivation(event) })}
      onPaintPick={world.excursions.pickPaint}
      networkMatrix={Boolean(model.manifest.network_matrix)}
      networkMaps={Boolean(
        current.explorer === 'anatomy' &&
        model.manifest.networks_17 &&
        model.cabNp &&
        model.manifest.atlas_comparisons?.some(
          (pair) => pair.atlases.join(',') === 'hcp-mmp,schaefer',
        ),
      )}
      onPlateAction={(action, event) => {
        if (action === 'remove-borders') void world.commands.chooseAtlasBorders(null);
        else if (action === 'territory-browser') void openTerritories(event);
        else if (action === 'lobules') void openLobules(event);
        else if (action === 'network-maps') void openNetworkMaps(isKeyboardActivation(event));
        else openNetworkMatrix(event);
      }}
    />
  {/if}
  {#if fullscreen}
    <!-- Kept mounted: the attachment shows it in full screen and hands focus over. -->
    <button
      type="button"
      class="exit-fullscreen"
      {@attach fullscreen.exitControl}
      onclick={() => fullscreen.toggle()}
    >
      {@render iconGraphic('fullscreen')}
      {t(world?.view.current.lang ?? app!.language.current, 'viewport').exitFullscreen}
    </button>
  {/if}
  {@render children?.()}
</main>

{#if app && world && stage}
  {@const current = world.view.current}
  {@const engine = world.engine}
  {#if LinkedMri}
    <LinkedMri
      bind:this={linkedMri}
      mpr={stage.mpr}
      exactPlane={stage.sections.exactPlane}
      engine={world.engine}
      engineState={world.engineState}
      lang={current.lang}
      anatomy={world.engine.model.manifest.anatomy}
      agreementName={agreementName(world)}
      regionName={(id) => world.catalog.label(id).name}
      fallbackFocus={() => sectionToolOrCanvas(engine.canvas)}
      maps={world.userMap.drawn
        ? {
            key: JSON.stringify(
              world.userMap.drawnMaps.map((map) => [map.slot, map.space, map.settings, map.placed]),
            ),
            drawn: world.userMap.drawnMaps,
          }
        : null}
      tracts={current.anatomy === engine.tracts.anatomy
        ? { key: `${tractsEpoch}|${app.tractsMinimum}` }
        : null}
    />
  {/if}
  {@const manifest = world.engine.model.manifest}
  {#if Crosswalk && world.engine.model.cabNp && manifest.networks && world.regionNetworks17.state.status === 'ready'}
    {@const painted = current.surfaceColor}
    {#key manifest.anatomy.id + painted}
      <Crosswalk
        bind:open={crosswalkOpen}
        bind:instant={crosswalkInstant}
        lang={current.lang}
        {manifest}
        painted={painted === 'cab-np' ? 'cab' : painted === 'network-17' ? 'yeo17' : 'yeo7'}
        cab={world.engine.model.cabNp}
        shares={world.regionNetworks17.state.data}
        colors={manifest.networks.colors as Readonly<Record<string, Rgb>>}
        onregion={(id) => {
          world.excursions.chooseExplorer('anatomy');
          void world.anatomy.openConstituent(id);
        }}
      />
    {/key}
  {/if}
  {#if Lobules && manifest.cerebellar_functions}
    {#key manifest.anatomy.id}
      <Lobules
        bind:open={lobulesOpen}
        bind:instant={lobulesInstant}
        lang={current.lang}
        {manifest}
        onregion={(id) => {
          world.excursions.chooseExplorer('anatomy');
          void world.anatomy.openConstituent(id);
        }}
      />
    {/key}
  {/if}
  {#if TerritoryBrowser && manifest.arterial_territories}
    {#key manifest.anatomy.id}
      <TerritoryBrowser
        bind:open={territoriesOpen}
        bind:instant={territoriesInstant}
        lang={current.lang}
        {manifest}
        atlas={current.atlas}
        detail={current.detail}
        inspect={(region) => {
          world.excursions.chooseExplorer('anatomy');
          const reason = visibilityOf(region, world.view.current).reason;
          if (reason) void world.anatomy.revealRegion(reason, region.id);
          else world.anatomy.selectRegion(region.id, { frame: true });
        }}
      />
    {/key}
  {/if}
  {#if PeakTable && manifest.julich_probabilities && world.coordinates}
    <PeakTable
      bind:open={peaksOpen}
      bind:instant={peaksInstant}
      lang={current.lang}
      record={manifest.julich_probabilities}
      manifestUrl="{ASSET_BASE}models/{manifest.anatomy.id}/manifest.json"
      place={world.coordinates.place}
    />
  {/if}
  {#if HighlightSets}
    {#key manifest.anatomy.id}
      <HighlightSets
        bind:open={setsOpen}
        bind:instant={setsInstant}
        {manifest}
        settings={current}
        search={(query) => world.catalog.search(query, Infinity)}
        lang={current.lang}
        selected={current.selectedRegion?.id}
        highlights={world.highlights}
      />
    {/key}
  {/if}
  {@const networks = manifest.networks as ColoredNetworks | undefined}
  {#if NetworkMatrix && manifest.network_matrix && networks}
    <NetworkMatrix
      bind:open={matrixOpen}
      bind:instant={matrixInstant}
      lang={current.lang}
      url={new URL(
        manifest.network_matrix.file,
        new URL(`${ASSET_BASE}models/${manifest.anatomy.id}/`, globalThis.location.href),
      )}
      {networks}
      fallbackFocus={() => engine.canvas}
    />
  {/if}
{/if}

<style>
  @layer features {
    /* Where the exit control starts: under the top letter's line. Phones set that letter a line under the scale bar (Orientation.svelte). */
    :global(#viewport) {
      --exit-top: calc(var(--stage-gutter) + var(--lh-caption) + var(--space-2));
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      :global(#viewport) {
        --exit-top: calc(
          var(--stage-gutter) + 2 * var(--lh-caption) + var(--space-1) + var(--space-2)
        );
      }
    }
    /* In the Coordinate and Overlay tools' place while a folder is measured. */
    .spaces-follow {
      margin: 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--overlay-ink-muted);
    }
    /* As the Overlay words a file it cannot read. */
    .overlay-failed {
      margin: 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--danger);
    }
    /* A frame's section row stands where the dock would, on its plate, drawn only while a plane is cut. */
    .embed-dock {
      position: absolute;
      z-index: 3;
      left: calc(var(--vis-left) + var(--stage-gutter));
      bottom: calc(var(--vis-bottom) + var(--stage-gutter));
      width: max-content;
      max-width: calc(100% - var(--vis-left) - var(--vis-right) - 2 * var(--stage-gutter));
      border: 1px solid transparent;
      border-radius: var(--radius-control);
    }
    .embed-dock:has(> :global(.section-bar:is([data-shown], [data-failed]))) {
      border-color: var(--stage-edge);
      background: var(--overlay-plate);
    }
    /* No tools under it to be ruled off from. */
    .embed-dock > :global(.section-bar) {
      border-bottom: 0;
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .embed-dock:has(> :global(.section-bar[data-shown])) {
        width: calc(100% - var(--vis-left) - var(--vis-right) - 2 * var(--stage-gutter));
      }
    }
    /* The exit control: top end of the stage, on an opaque plate, clear of the keys (pushed below it), the letters and the dock (WCAG 2.4.11). */
    .exit-fullscreen {
      position: absolute;
      z-index: 4;
      /* Below the top letter's line, which a wide plate would cover on a phone. */
      top: calc(var(--vis-top) + var(--exit-top));
      right: calc(var(--vis-right) + var(--stage-gutter));
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 24px;
      min-height: var(--control-height);
      padding: 0 var(--space-3);
      border: 1px solid var(--stage-edge);
      border-radius: var(--radius-control);
      background: var(--overlay-plate);
      color: var(--overlay-ink);
      font-size: var(--text-stage);
      cursor: pointer;
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        transform var(--press-transition) var(--ease-ui);
    }
    .exit-fullscreen:active:not(:focus-visible) {
      transform: scale(var(--press-scale));
    }
    @media (hover: hover) and (pointer: fine) {
      .exit-fullscreen:hover {
        background: var(--overlay-plate-hover);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .exit-fullscreen {
        transition-property: background-color;
      }
      .exit-fullscreen:active:not(:focus-visible) {
        transform: none;
      }
    }
    :global(.exit-fullscreen[hidden]) {
      display: none;
    }
    @media (pointer: coarse) {
      .exit-fullscreen {
        min-height: 44px;
        min-width: 44px;
      }
    }
    :global(#viewport:fullscreen .orientation-gizmo) {
      top: calc(
        var(--vis-top) + var(--key-top) + var(--exit-top) + var(--control-height) + var(--space-2)
      );
    }
    :global(#viewport:fullscreen .stage-keys) {
      top: calc(var(--vis-top) + var(--exit-top) + var(--control-height) + var(--space-2));
      max-height: calc(
        100% - var(--vis-top) - var(--vis-bottom) - 2 * var(--stage-gutter) - var(--dock-height) -
          var(--exit-top) - var(--control-height) - var(--space-2) - var(--key-scale-room, 0px)
      );
    }
    /* A raised phone sheet leaves the picture a strip: the tools and markings would collide in it. */
    :global(
      #viewport[data-sheet-full='true']
        :is(.stage-dock, .scale-bar, .orientation, .orientation-gizmo, .route-marks)
    ) {
      visibility: hidden;
    }
    /* The keys stay over that strip; with the dock hidden, they keep the room it took, so a title is never cut. */
    :global(#viewport[data-sheet-full='true'] .stage-keys) {
      max-height: calc(100% - var(--vis-top) - var(--vis-bottom) - 2 * var(--stage-gutter));
    }
    /* An open popover covers most of the picture; markings left at its edges would label nothing. */
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      :global(#viewport:has(.stage-popover:not([hidden])) :is(.scale-bar, .orientation)) {
        visibility: hidden;
      }
    }
  }
</style>
