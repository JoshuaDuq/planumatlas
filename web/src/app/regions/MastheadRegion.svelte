<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { ASSET_BASE } from '../../../build/site.ts';
  import { fetchAsset } from '../../lib/core/assets/asset-cache.ts';
  import { DISORDER_ATLAS } from '../../lib/core/catalog/disorder-effects.ts';
  import type { Departure } from '../../lib/controller/links.ts';
  import { labelOf } from '../../lib/core/catalog/labels.ts';
  import { domainName, functionsAt } from '../../lib/core/catalog/neuropsych-domains.ts';
  import { tractCatalog, type TractCatalog } from '../../lib/core/diffusion/catalogs.ts';
  import { isIndependentTractReference } from '../../lib/core/diffusion/presentation.ts';
  import { embedCode, embedTitle } from '../../lib/core/embed.ts';
  import { failureNotice } from '../../lib/core/i18n/errors.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { OnScreen } from '../../lib/core/panels/citations.ts';
  import { subjectName } from '../../lib/core/panels/header.ts';
  import type { PaletteSources } from '../../lib/core/panels/palettes.ts';
  import type { ProvenanceLink } from '../../lib/core/panels/provenance.ts';
  import type { ScanStatistics } from '../../lib/core/user-scan/statistics.ts';
  import type { View } from '../../lib/state/view.svelte.ts';
  import { visualFieldMapOpen } from '../../lib/state/visual-field-map.svelte.ts';
  import { bodyMapOpen } from '../../lib/state/body-map.svelte.ts';
  import { languageNetworkOpen } from '../../lib/state/language-network.svelte.ts';
  import { modelUsable } from '../../lib/core/state/session.ts';
  import type { Explorer, Language, ViewName } from '../../lib/types/index.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import DataBar from '../../features/masthead/DataBar.svelte';
  import Masthead from '../../features/masthead/Masthead.svelte';
  import FeedbackDialog from '../../features/colophon/FeedbackDialog.svelte';
  import { ROOM_BESIDE_PLATE_PX } from '../../lib/state/stage-layout.svelte.ts';
  import { getApp } from '../application.svelte.ts';
  import { prefetchOtherAtlas } from '../boot.ts';

  let {
    lang,
    choosing = $bindable(false),
    isFullscreen,
    onFullscreen,
    onSnapshot,
    onCopyImage,
  }: {
    lang: Language;
    /** A data bar field holds a choice still downloading, so the status bar leaves the download to it. */
    choosing?: boolean;
    /** The stage region's, which owns the full-screen state. */
    isFullscreen: () => boolean;
    onFullscreen: () => void;
    /** Save image at `scale` image pixels per CSS pixel of the stage. */
    onSnapshot: (scale: number) => Promise<void>;
    /** The stage as a captioned PNG, for Copy image; without it Copy image is not offered. */
    onCopyImage?: () => Promise<Blob>;
  } = $props();

  const app = getApp();
  const world = $derived(app.world);
  /** The atlases whose borders each atlas's cortex can draw (`manifest.atlas_borders`). */
  const bordersOver = $derived(
    new Map(
      Object.entries(world?.engine.model.manifest.atlas_borders?.files ?? {}).map(
        ([shown, overlays]) => [shown, new Set(Object.keys(overlays))],
      ),
    ),
  );

  /** The view it restores is the reader's own, so a practice round gives that back first. */
  async function startOver() {
    if (status === 'error') {
      // A subject that is not stored cannot open offline; the default one can.
      history.replaceState(null, '', location.pathname + location.search);
      app.reopen();
      return;
    }
    if (world?.practice.open) await world.practice.leave();
    await world?.anatomy.startOver();
  }

  /** The address of the view on screen, written now rather than after the link writer's delay. */
  function currentLink() {
    if (world && !world.link.held) world.links.write();
    return location.href;
  }

  /** The frame a course page pastes for the view on screen, titled with what it shows. */
  function currentEmbedCode() {
    const href = currentLink();
    if (!world) return embedCode(href, 'Planum');
    const current = world.view.current;
    const { mode } = world.engine.sections.state;
    const title = embedTitle(current.lang, {
      subject: subjectName(world.engine.model.manifest.anatomy, current.lang),
      atlas: current.atlas,
      view: world.engine.camera.viewHeld ? (current.view as ViewName) : null,
      section: mode === 'off' ? null : mode,
    });
    return embedCode(href, title);
  }
  const status = $derived(app.session.state.status);
  let savingImage = $state(false);
  async function saveImage(scale: number) {
    savingImage = true;
    try {
      await onSnapshot(scale);
    } finally {
      savingImage = false;
    }
  }
  const snapshotReady = $derived.by(() => {
    const { visibleRect, hostSize } = app.stage;
    if (!visibleRect || !hostSize) return false;
    if (!app.media.phone) return true;
    // The first host measurement can precede the inset from the phone's sheet.
    return app.media.sideways
      ? visibleRect.x > 0
      : visibleRect.y + visibleRect.height < hostSize.height;
  });

  // The open data popover takes a band off the stage's left, as a stage popover does, so the camera
  // frames the anatomy beside it; not on a phone, nor where that would leave the anatomy too little room.
  let dataPanel = $state<{ right: number | null; immediate: boolean }>({
    right: null,
    immediate: false,
  });
  $effect(() => {
    const { right, immediate } = dataPanel;
    const { stage, media } = app;
    const visible = stage.visibleRect;
    const host = document.getElementById('viewport');
    let band = 0;
    if (right !== null && !media.phone && visible && host) {
      const wanted = right - host.getBoundingClientRect().left + stage.gutter - visible.x;
      if (visible.width - wanted >= ROOM_BESIDE_PLATE_PX) band = wanted;
    }
    untrack(() => stage.setDataBand(band, { immediate }));
  });

  // The preference is a plain store: the shortcuts dialog's switch follows this copy of it.
  let singleKeys = $state(app.keyPreference.enabled);
  let settingsOpen = $state(false);

  let shortcutsOpen = $state(false);
  let shortcutsInstant = $state(false);
  // A chunk of its own, fetched when it is first opened.
  let ShortcutsDialog =
    $state<typeof import('../../features/shortcuts/ShortcutsDialog.svelte').default>();

  async function showShortcuts(instant: boolean) {
    // A missing deployment chunk already offers Reload through the page's preload-error notice.
    ShortcutsDialog ??= (await import('../../features/shortcuts/ShortcutsDialog.svelte')).default;
    shortcutsInstant = instant;
    shortcutsOpen = true;
  }
  let provenanceOpen = $state(false);
  let provenanceInstant = $state(false);
  let feedbackOpen = $state(false);
  let feedbackInstant = $state(false);

  // The dialog and the sources it lists are a chunk of their own, fetched when first asked for.
  let Provenance =
    $state<typeof import('../../features/provenance/ProvenanceDialog.svelte').default>();
  let citing = $state<typeof import('../../lib/core/panels/citations.ts')>();

  /** The colophon's Provenance button, and the phone menu's item. */
  export function openProvenance(event: MouseEvent) {
    requestProvenance(isKeyboardActivation(event));
  }

  function requestProvenance(instant: boolean, retrying = false) {
    if (provenanceOpen) return;
    provenanceInstant = instant;
    provenanceOpen = true;
    if (Provenance) return;
    Promise.all([
      import('../../features/provenance/ProvenanceDialog.svelte'),
      import('../../lib/core/panels/citations.ts'),
    ]).then(
      ([module, citations]) => {
        citing = citations;
        Provenance = module.default;
        app.session.resolveNotice('provenance');
      },
      (error: unknown) => {
        provenanceOpen = false;
        console.error(error);
        const failure = failureNotice(error, lang, 'provenance');
        app.session.notify(
          retrying || failure.action === 'reload'
            ? { ...failure, action: 'reload' }
            : { ...failure, action: 'retry', retry: () => requestProvenance(true, true) },
        );
      },
    );
  }

  let statisticsOpen = $state(false);
  let statisticsInstant = $state(false);
  // The sheet is a chunk of its own; the record is read again each time, a new scan bringing its own.
  let Statistics =
    $state<typeof import('../../features/statistics/StatisticsDialog.svelte').default>();
  let statistics = $state.raw<ScanStatistics | null>(null);

  /**
   * The Subject list's Statistics button, while the reader's scan is the subject. Rejects with why
   * the sheet could not open: a folder's failed measures among the reasons, which the list says.
   */
  function openStatistics(event: MouseEvent) {
    const { anatomy, scan_statistics } = world!.engine.model.manifest;
    statisticsInstant = isKeyboardActivation(event);
    return Promise.all([
      Statistics ??
        import('../../features/statistics/StatisticsDialog.svelte').then((m) => m.default),
      fetchAsset(`${ASSET_BASE}models/${anatomy.id}/${scan_statistics!.file}`),
    ]).then(([dialog, bytes]) => {
      Statistics = dialog;
      statistics = JSON.parse(new TextDecoder().decode(bytes)) as ScanStatistics;
      // The lists close as focus leaves them; a browser that does not focus a clicked button never says so.
      dataBar?.close();
      statisticsOpen = true;
    });
  }

  let scanOpen = $state(false);
  let scanInstant = $state(false);
  // The dialog that takes the reader's scan is a chunk of its own, fetched when it is first opened.
  let ScanDialog = $state<typeof import('../../features/scan/ScanDialog.svelte').default>();

  /** The Subject list's opener: the dialog that takes a scan and shows it being processed. */
  function openScan(event: MouseEvent) {
    scanInstant = isKeyboardActivation(event);
    // A missing deployment chunk already offers Reload through the page's preload-error notice.
    void Promise.resolve(
      ScanDialog ?? import('../../features/scan/ScanDialog.svelte').then((m) => m.default),
    ).then((dialog) => {
      ScanDialog = dialog;
      dataBar?.close();
      scanOpen = true;
    });
  }

  /**
   * The reader's own atlas while an open function or deficit shows its regions on another: the
   * item open in the tab in front set it, else the one still open in the other evidence tab.
   */
  function borrowedAtlas(current: {
    atlas: string;
    explorer: Explorer;
    selectedFunction: string | null;
    selectedDeficit: string | null;
  }) {
    const own = world?.excursions.heldAtlas;
    if (!own || own === current.atlas) return null;
    if (current.explorer !== 'functions' && current.explorer !== 'deficits') return null;
    const front =
      current.explorer === 'functions' ? current.selectedFunction : current.selectedDeficit;
    const other = current.explorer === 'functions' ? 'deficits' : 'functions';
    return { own, by: front ? current.explorer : other };
  }

  // The skip link: the model's canvas, else the stage, which takes focus when no canvas can.
  function skipToModel() {
    if (world && app.media.phone) app.ports.lowerSheet({ instant: true });
    const canvas = world?.engine.canvas;
    canvas?.focus({ focusVisible: true });
    if (canvas && document.activeElement === canvas) return;
    document.getElementById('viewport')!.focus();
  }

  let masthead = $state<Masthead>();
  // The ⋯ button takes focus back when the menu item that opened a dialog is gone. A dialog closed
  // as the page unmounts finds the masthead already gone, and with it any button to focus.
  const settingsButton = () => masthead?.settingsButton() ?? null;
  let dataBar = $state<DataBar>();

  // A subject chosen from the keyboard opened this page: focus goes back to the lists it was chosen in,
  // unless the reader has moved on.
  let returning = (history.state as Departure | null)?.keyboard ?? false;
  $effect(() => {
    if (!returning || !modelUsable(status)) return;
    returning = false;
    // The bar shows once the page has the new status (App.svelte).
    void tick().then(() => {
      if (document.activeElement === document.body) dataBar?.summaryButton()?.focus();
    });
  });

  async function guide(short = false) {
    // The tour and driver.js are a chunk of their own, fetched the first time the tour starts.
    let tour: typeof import('../../features/guide/tour.ts');
    try {
      tour = await import('../../features/guide/tour.ts');
    } catch (error) {
      console.error(error);
      app.session.notify(failureNotice(error, lang, 'guide'));
      return;
    }
    if (!world || app.touring) return;
    // Save the live picture and tree before the tour starts changing either of them.
    currentLink();
    const expanded = new Set(app.session.state.expanded);
    tour.startGuide(lang, {
      short,
      animate: !app.media.reducedMotion,
      onClose: ({ pointer, kept }) => {
        app.touring = false;
        if (!kept) app.session.setExpanded(expanded);
        // A tap or click that ended the tour leaves no ring, and so no tooltip, over the stage.
        settingsButton()?.focus({ focusVisible: !pointer });
      },
      onLanguage: app.chooseLanguage,
      reserve: (band) => app.stage.setGuideInset(band),
      fit: () => world!.engine.camera.fittedDistance(),
      mri: {
        open(region, signal) {
          world!.anatomy.selectRegion(region);
          return world!.excursions.openLinkedMri({ atRegion: true, instant: true, signal });
        },
        openDeficit: (deficit, signal) =>
          world!.excursions.openDeficitMri(deficit, null, { instant: true, signal }),
        close: () => app.ports.closeMpr(),
      },
      link: () => new URL(currentLink()).hash,
      describe(id, language) {
        const { model } = world!.engine;
        const region = model.regions.get(id);
        if (!region) return null;
        const [first] = model.domains ? functionsAt(model.domains, id) : [];
        return {
          name: labelOf(region, language)?.name ?? region.label,
          cortical: region.kind === 'cortex',
          leading: first ? { id: first.id, name: domainName(first, language) } : null,
        };
      },
      onPick: world.anatomy.onRegionChoice,
      async focusExercise(target) {
        if (target === 'brain') return skipToModel();
        if (world?.view.current.explorer !== 'anatomy')
          await world?.excursions.chooseMode('anatomy');
        if (app.touring && world?.view.current.explorer === 'anatomy')
          app.ports.focusSearch('anatomy');
      },
      anchorOf: (region) => world!.engine.model.anchorOf(region),
      sheet: { raise: () => app.ports.revealOnSelect(), lower: () => app.ports.lowerSheet() },
    });
    app.touring = true;
    app.dismissGuideOffer();
  }

  // The shortcuts key and the stage's tour invitation (ports.ts).
  $effect(() =>
    app.registerPorts({
      startGuide: guide,
      toggleShortcuts({ instant }) {
        if (shortcutsOpen) {
          shortcutsInstant = instant;
          shortcutsOpen = false;
        } else void showShortcuts(instant);
      },
      shortcutsOpen: () => shortcutsOpen,
    }),
  );

  /** The drawn tracts' catalog, and the bundles the Tracts tab shows. */
  let drawnTracts = $state.raw<{ catalog: TractCatalog; shown: string[] } | null>(null);
  let arousalNuclei = $state(false);
  $effect(() => {
    if (!provenanceOpen || !world) return;
    const { engine } = world;
    arousalNuclei = engine.model.hasLayer('aan');
    const read = () => {
      const { tracts } = engine;
      const shown = tracts.snapshot().filter(({ visible }) => visible);
      const drawn =
        tracts.streamlinesVisible || (app.ports.mriOpen() && tracts.streamlinesOnPlanes);
      drawnTracts = drawn
        ? { catalog: tractCatalog(tracts.anatomy), shown: shown.map(({ id }) => id) }
        : null;
    };
    read();
    const off = [
      engine.on('tractsReady', read),
      engine.on('tractsActive', read),
      engine.on('tractsVisibility', read),
    ];
    return () => off.forEach((stop) => stop());
  });

  /** What on screen the provenance sheet's reference list cites. */
  function onScreen(current: View): OnScreen {
    const { circuits, clinical, engine, engineState, lesion, strokeCases, userMap } = world!;
    const deficit =
      current.explorer === 'deficits' && current.selectedDeficit
        ? clinical
            .forDeficit(current.selectedDeficit)
            .flatMap((finding) => finding.evidence)
            .map(({ reference: id }) => `https://doi.org/${clinical.reference(id).doi}`)
        : null;
    const { circuit, step, route } = current.lesson;
    const tour = current.explorer === 'circuits' && circuit ? circuits.get(circuit) : null;
    // A tour landmark's bundle, or a lesion's, is drawn alone.
    const alone =
      (tour && !route && tour.steps[step]!.tract) ||
      (lesion.tractView.status === 'ready' && lesion.selectedTract);
    // Each paint is cited only while drawn: not while a masthead choice lifts it, a disorder only
    // on its atlas.
    const disorder =
      !current.paintLifted && current.atlas === DISORDER_ATLAS
        ? engine.model.disorders?.disorders.find(({ id }) => id === current.disorderShown)
        : null;
    return {
      ...current,
      atlasBorders: isIndependentTractReference(current) ? null : current.atlasBorders,
      arousalNuclei,
      deficit,
      tour: tour ? tour.references.map(circuits.reference) : null,
      cut: engineState.sections.mode,
      connectivitySeed: current.paintLifted ? null : current.connectivitySeed,
      disorder: disorder ?? null,
      tracts: drawnTracts && {
        id: drawnTracts.catalog.id,
        source: drawnTracts.catalog.source,
        bundles: alone ? [alone] : drawnTracts.shown,
      },
      strokeCases: strokeCases.chosen.length > 0,
      visualFieldMap: visualFieldMapOpen(current),
      bodyMap: bodyMapOpen(current),
      languageNetwork: languageNetworkOpen(current),
      coordinate: lesion.coordinate && {
        space: lesion.coordinate.space,
        // DetailView gives a selected region the report's place.
        reported: current.explorer === 'anatomy' && !current.selectedRegion,
      },
      overlays: userMap.drawnMaps.map(({ space }) => space),
    };
  }

  /** The tract reference alone: another subject, named by the catalog, with the tracts panel's own links. */
  function reference(referenceAnatomy: string) {
    const catalog = tractCatalog(referenceAnatomy);
    const text = t(lang, 'diffusion');
    const outline = catalog.brain_outline;
    if (!outline) throw new Error(`The tract reference ${catalog.id} has no brain outline.`);
    const links: ProvenanceLink[] = [
      { href: new URL(catalog.source, location.href).href, text: catalog.text[lang].source },
      {
        href: new URL(`${ASSET_BASE}diffusion/${outline.provenance}`, location.href).href,
        text: text.outlineProvenance,
      },
    ];
    return { label: catalog.name[lang], description: text.outlineLimit, links };
  }
</script>

<Masthead
  bind:this={masthead}
  {lang}
  themeChoice={app.theme.choice}
  {singleKeys}
  ready={modelUsable(status)}
  failed={status === 'error'}
  {snapshotReady}
  {savingImage}
  fullscreen={isFullscreen()}
  provenanceReady={world !== null}
  settingsDisabled={app.failure !== undefined}
  bind:settingsOpen
  onSkipToModel={skipToModel}
  onLanguage={app.chooseLanguage}
  onTheme={app.theme.choose}
  {onFullscreen}
  onSnapshot={saveImage}
  {onCopyImage}
  {currentLink}
  {currentEmbedCode}
  onProvenance={openProvenance}
  onFeedback={(event) => {
    feedbackInstant = isKeyboardActivation(event);
    feedbackOpen = true;
  }}
  onGuide={() => guide()}
  onShortcuts={(event) => void showShortcuts(isKeyboardActivation(event))}
  onStartOver={() => void startOver()}
>
  {#snippet data()}
    <!-- A question's scene is not the reader's to change. -->
    {#if world && !world.practice.round}
      {@const current = world.view.current}
      {@const { model } = world.engine}
      {@const { anatomy, excursions, commands } = world}
      {@const tractReference = isIndependentTractReference(current)}
      <DataBar
        bind:this={dataBar}
        lang={current.lang}
        status={current.status}
        progress={current.progress}
        atlas={current.atlas}
        surfaceColor={tractReference ? 'tissue' : current.surfaceColor}
        detail={current.detail}
        paint={current.paint}
        atlases={model.manifest.atlases.map(({ id }) => id)}
        detailLevels={model.manifest.detail_levels.map(({ id }) => id)}
        colourings={{
          // The stage key reads it so too (StageRegion.svelte).
          networks: model.manifest.networks as PaletteSources['networks'],
          networks17: model.manifest.networks_17,
          cabNp: model.cabNp,
          territories: model.manifest.arterial_territories,
          striatal: model.manifest.striatal_networks,
          cerebellar: model.manifest.cerebellar_functions,
          thickness: model.manifest.cortical_thickness,
          sulc: model.manifest.appearance.field_ranges?.['_SULC'],
        }}
        anatomy={model.manifest.anatomy}
        anatomies={world.anatomies}
        reference={tractReference ? reference(current.referenceAnatomy) : null}
        borrowed={borrowedAtlas(current)}
        atlasBorders={current.atlasBorders}
        {bordersOver}
        onBorders={commands.chooseAtlasBorders}
        bind:settingsOpen
        bind:choosing
        onAtlas={(id) => anatomy.chooseLayer(() => excursions.chooseAtlas(id))}
        onAtlasIntent={() => prefetchOtherAtlas(model)}
        onSurfaceColor={(colour) =>
          anatomy.chooseLayer(() =>
            excursions.chooseSurfaceColor(colour, anatomy.rememberInternalColour),
          )}
        onDetail={(id) => anatomy.chooseLayer(() => commands.chooseDetail(id))}
        onAnatomy={(id) =>
          world!.links.switchAnatomy(id, document.activeElement?.matches(':focus-visible'))}
        scan={world.userScan}
        onScan={openScan}
        onStatistics={openStatistics}
        scanOutsideTested={model.manifest.scan_statistics?.outside_tested ?? false}
        scanNeedsReview={model.manifest.scan_statistics?.review ?? false}
        scanCortex={model.manifest.scan_statistics?.archive
          ? 'archive'
          : (model.manifest.scan_statistics?.cortex ?? null)}
        scanFile={model.manifest.scan_statistics?.input_file ?? null}
        touring={app.touring}
        onPanel={(right, immediate) => (dataPanel = { right, immediate })}
      />
    {/if}
  {/snippet}
</Masthead>

{#if ShortcutsDialog}
  <ShortcutsDialog
    bind:open={shortcutsOpen}
    bind:instant={shortcutsInstant}
    {lang}
    {singleKeys}
    onSingleKeys={(on) => {
      app.keyPreference.set(on);
      singleKeys = on;
    }}
    fallbackFocus={settingsButton}
  />
{/if}
<FeedbackDialog
  bind:open={feedbackOpen}
  bind:instant={feedbackInstant}
  {lang}
  fallbackFocus={settingsButton}
/>
{#if world && ScanDialog}
  <ScanDialog
    bind:open={scanOpen}
    bind:instant={scanInstant}
    lang={world.view.current.lang}
    scan={world.userScan}
    fallbackFocus={() => dataBar?.summaryButton() ?? null}
  />
{/if}
{#if world && Statistics && statistics}
  {@const { model } = world.engine}
  <Statistics
    bind:open={statisticsOpen}
    bind:instant={statisticsInstant}
    lang={world.view.current.lang}
    regions={model.manifest.regions}
    {statistics}
    archive={model.manifest.scan_statistics?.archive ?? null}
    atlas={world.view.current.atlas}
    fallbackFocus={() => dataBar?.summaryButton() ?? null}
  />
{/if}
{#if world && Provenance && citing}
  {@const { model } = world.engine}
  {@const current = world.view.current}
  {@const tractReference = isIndependentTractReference(current)}
  {@const { fetchReferenceLibrary, viewCitations } = citing}
  <Provenance
    bind:open={provenanceOpen}
    bind:instant={provenanceInstant}
    lang={current.lang}
    manifest={model.manifest}
    manifestUrl="{ASSET_BASE}models/{model.manifest.anatomy.id}/manifest.json"
    indexUrl="{ASSET_BASE}models/anatomies.json"
    domains={model.domains}
    reference={tractReference ? reference(current.referenceAnatomy) : null}
    fallbackFocus={settingsButton}
    citations={viewCitations(model.manifest, onScreen(current))}
    loadReferences={() => fetchReferenceLibrary(ASSET_BASE)}
  />
{/if}
