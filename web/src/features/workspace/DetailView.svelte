<!--
  The workspace's detail view (index.html:339-424): one reading surface, in legacy's order: the lesson's
  profile and its action status, the function and deficit profiles, the region, the deficits related to
  it, the lesson's notes and the lessons through it. Each part draws itself only where it applies. The
  legacy sibling rules on the region are its `landmarkSelected` and `underProfile` props.

  The search of the tab in front is an icon in the location bar above it (`LocationBar`), so the
  subject's title comes right after the navigation (2026-11-20 review).
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { getApp, type World } from '../../app/application.svelte.ts';
  import { ASSET_BASE } from '../../../build/site.ts';
  import { partsSystem } from '../../lib/core/catalog/parts.ts';
  import { isIndependentTractReference } from '../../lib/core/diffusion/presentation.ts';
  import type { Region, Rgb } from '../../lib/types/index.ts';
  import CircuitNotes from '../circuits/CircuitNotes.svelte';
  import CircuitProfile from '../circuits/CircuitProfile.svelte';
  import CircuitStatus from '../circuits/CircuitStatus.svelte';
  import type { CircuitExplorer } from '../circuits/circuits-explorer.svelte.ts';
  import RelatedCircuits from '../circuits/RelatedCircuits.svelte';
  import { bodyMapPanel, loadBodyMapPanel } from '../circuits/body-map-panel.svelte.ts';
  import { loadVisualFieldPanel, visualFieldPanel } from '../circuits/visual-field-panel.svelte.ts';
  import {
    languageNetworkPanel,
    loadLanguageNetworkPanel,
  } from '../circuits/language-network-panel.svelte.ts';
  import DeficitProfile from '../deficits/DeficitProfile.svelte';
  import type { DeficitsExplorer } from '../deficits/explorer.svelte.ts';
  import RelatedDeficits from '../deficits/RelatedDeficits.svelte';
  import { t } from '../../lib/core/i18n/index.ts';
  import { codeOf } from '../../lib/core/i18n/errors.ts';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import { tractCatalog } from '../../lib/core/diffusion/catalogs.ts';
  import { clinicalLayers } from '../../lib/core/state/clinical-navigation.ts';
  import { stageMessage } from '../../lib/core/panels/clinical.ts';
  import type { FunctionExplorer } from '../functions/functions-explorer.svelte.ts';
  import { atlasComparison, loadAtlasComparison } from '../inspector/atlas-comparison.svelte.ts';
  import {
    functionProfilePanel,
    loadFunctionProfile,
  } from '../functions/function-profile.svelte.ts';
  import TractProfile from '../tracts/TractProfile.svelte';
  import { tractEnds } from '../../lib/core/diffusion/ends.ts';
  import { tractRows } from '../../lib/core/tracts.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { captureInvoker } from '../../lib/ui/focus.ts';
  import StatusLine from '../../lib/ui/StatusLine.svelte';
  import RegionDetail from '../inspector/RegionDetail.svelte';
  import HighlightStrip from '../highlights/HighlightStrip.svelte';
  import { announce } from '../../lib/ui/announcer.svelte.ts';
  import { DISORDER_ATLAS } from '../../lib/core/catalog/disorder-effects.ts';
  import { layersPainted } from '../../lib/core/catalog/cortical-layers.ts';

  let {
    world,
    functions,
    deficits,
    circuits,
  }: {
    world: World;
    functions: FunctionExplorer;
    deficits: DeficitsExplorer;
    circuits: CircuitExplorer;
  } = $props();

  const {
    engine,
    view,
    regions,
    catalog,
    anatomy,
    excursions,
    lesion,
    clinical,
    session,
    commands,
  } = $derived(world);
  const current = $derived(view.current);
  $effect(() => deficits.discardOldRegion());
  const inspectingFinding = $derived(deficits.canReturnToFinding);
  const regionSwatch = $derived(
    current.selectedRegion && !world.userMap.drawn
      ? engine.model.surfaceSwatch(current.selectedRegion.id)
      : null,
  );
  // A link can open a map with no press of its row: its panel's code then loads here.
  const VisualFieldMap = $derived(visualFieldPanel.component);
  $effect(() => {
    if (circuits.map.open) void loadVisualFieldPanel();
  });
  const BodyMap = $derived(bodyMapPanel.component);
  $effect(() => {
    if (circuits.bodyMap.open) void loadBodyMapPanel();
  });
  const LanguageNetwork = $derived(languageNetworkPanel.component);
  $effect(() => {
    if (circuits.languageNetwork.open) void loadLanguageNetworkPanel();
  });

  const app = getApp();
  const agreementRegion = $derived(current.selectedRegion?.id);
  const agreementMode = $derived(current.explorer);
  let retireAgreement: (() => void) | undefined;

  // The inspector stays mounted behind the list. Leaving a detail also retires its Retry action.
  $effect.pre(() => {
    void world;
    void agreementRegion;
    void agreementMode;
    app.ports.detailShown();
    return () => retireAgreement?.();
  });

  async function showAgreement(code: number, options: { instant: boolean }) {
    const regionId = agreementRegion;
    if (!regionId || !app.ports.detailShown()) return;
    retireAgreement?.();
    const owner = world;
    const sections = owner.engine.sections;
    const request = new AbortController();
    const opener = document.activeElement;
    const focusOpener = captureInvoker();
    let loading = true;
    let reported = false;
    const retire = () => {
      request.abort();
      if (loading && !owner.engine.model.disposed) void sections.setAgreement(null);
      if (reported) owner.commands.succeeded('agreement', regionId);
      retireAgreement = undefined;
    };
    retireAgreement = retire;
    try {
      await sections.setAgreement(code);
      if (request.signal.aborted || sections.state.agreement !== code) return;
      if (agreementMode === 'circuits' && circuits.landmarkSelected) {
        const opened = await circuits.openMri(request.signal);
        if (!opened && !request.signal.aborted) void sections.setAgreement(null);
      } else {
        await owner.excursions.openLinkedMri({
          atRegion: true,
          ...options,
          signal: request.signal,
        });
      }
    } catch (error) {
      if (request.signal.aborted || owner.engine.model.disposed) return;
      if (sections.state.agreement === code) void sections.setAgreement(null);
      reported = true;
      owner.commands.fail('agreement', error, regionId, () => {
        if (request.signal.aborted) return;
        focusOpener();
        void showAgreement(code, options);
      });
      await tick();
      if (
        !request.signal.aborted &&
        opener instanceof HTMLElement &&
        document.activeElement === opener
      )
        opener.scrollIntoView({ block: 'nearest' });
    } finally {
      loading = false;
      if (!reported && retireAgreement === retire) retireAgreement = undefined;
    }
  }

  const {
    manifest,
    cabNp,
    functionalRegions,
    domains,
    boundaryCertainty,
    segmentationAgreement,
    receptors,
    stimulation,
    ftract,
    connectivity,
    disorders,
  } = $derived(engine.model);
  // The area whose resting connectivity Anatomy paints, as paintFor paints it.
  const connectivityPainted = $derived(
    current.explorer === 'anatomy' &&
      !current.paintLifted &&
      current.connectivitySeed &&
      connectivity?.atlases[current.atlas]
      ? current.connectivitySeed
      : null,
  );
  // The disorder Anatomy paints, as paintFor paints it: on Desikan-Killiany only.
  const disorderPainted = $derived(
    current.explorer === 'anatomy' &&
      !current.paintLifted &&
      current.disorderShown &&
      disorders &&
      current.atlas === DISORDER_ATLAS
      ? current.disorderShown
      : null,
  );
  // Layer IV's share, as paintFor paints it: on any cortical atlas.
  const layersShownNow = $derived(layersPainted(current, world.corticalLayers.data));
  // The comparison file is published beside the manifest the engine opened (boot.ts).
  const manifestUrl = $derived(`${ASSET_BASE}models/${manifest.anatomy.id}/manifest.json`);
  const AtlasComparison = $derived(atlasComparison.component);
  $effect(() => {
    if (manifest.atlas_comparisons?.length && current.selectedRegion?.kind === 'cortex')
      void loadAtlasComparison();
  });
  const FunctionProfile = $derived(functionProfilePanel.component);
  // A link with an atlas selects its function without opening it (links.ts).
  $effect(() => {
    if (current.explorer === 'functions' && current.selectedFunction !== null)
      void loadFunctionProfile();
  });
  // A function's or deficit's profile above makes the region a smaller second subject (clinical.css:172-173, 299-300).
  const underProfile = $derived(
    (current.explorer === 'functions' && current.selectedFunction !== null) ||
      (current.explorer === 'deficits' && current.selectedDeficit !== null && !inspectingFinding),
  );
  /** The deficit a circuit's clinical note opens, named on its closed row. */
  const deficitName = (id: string) => clinical.get(id).name[current.lang];
  // A placed lesion is Anatomy's detail once no region is selected, and Deficits' while no deficit is
  // open, so one simulated from there stays there (2026-11-20 review); a coordinate's is Anatomy's.
  const lesionShown = $derived(
    !current.selectedRegion &&
      lesion.sphere !== null &&
      (current.explorer === 'anatomy' ||
        (current.explorer === 'deficits' && !current.selectedDeficit && !lesion.coordinate)),
  );
  // A failed import stays failed for the page's life, so its recovery is a reload.
  let reports: Promise<typeof import('../lesion/reports.ts')> | null = null;
  const reportCode = () =>
    (reports ??= import('../lesion/reports.ts').catch((error: unknown) => {
      console.error(error);
      throw error;
    }));
  // The cortex is listed on the atlas on screen first, then the other.
  const lesionAtlases = $derived.by(() => {
    const short = t(current.lang, 'header').atlasShort as Record<string, string>;
    return [...manifest.atlases]
      .sort((a, b) => Number(b.id === current.atlas) - Number(a.id === current.atlas))
      .map(({ id }) => ({ id, name: short[id] ?? id }));
  });
  const bundles = $derived(tractCatalog(manifest.anatomy.id).bundles);
  // The Tracts tab's open tract; a region selected since takes the detail.
  const tract = $derived.by(() => {
    if (current.explorer !== 'diffusion' || !current.selectedTract || current.selectedRegion) {
      return null;
    }
    const catalog = tractCatalog(manifest.anatomy.id);
    const ends = tractEnds(catalog);
    const row = tractRows(catalog.bundles).find((entry) => entry.key === current.selectedTract);
    if (!ends || !row) throw new Error(`No profile for tract ${current.selectedTract}.`);
    return { row, ends };
  });
  let tractProfile = $state<TractProfile>();
  $effect(() => engine.on('tractsVisibility', () => tractProfile?.refresh()));
  // A coordinate's networks gather the parcels of the atlas the network layer assigns.
  const coordinateNetworks = $derived.by(() => {
    const layer = manifest.networks as
      { id: string; parcellation: { annotation: string } } | undefined;
    const atlas =
      layer && manifest.atlases.find((entry) => entry.annotation === layer.parcellation.annotation);
    return layer && atlas ? { id: layer.id, atlas: atlas.id } : null;
  });

  // The lesion's functions are named and grouped as the Functions tab names them.
  const domainNames = $derived(new Map(domains!.domains.map((row) => [row.id, row])));
  const groupNames = $derived(new Map(domains!.groups.map((group) => [group.id, group])));
  const named = (record: { name: string; name_fr: string } | undefined, id: string) => {
    if (!record) throw new Error(`No published name for ${id}.`);
    return current.lang === 'fr' ? record.name_fr : record.name;
  };
  // Under a masthead colour the brain shows the lesion alone, whatever was asked.
  const lesionMode = $derived(current.paintLifted ? 'lesion' : lesion.mode);

  /** Colour the brain by the lesion's functions or findings, on the atlas their regions are drawn on. */
  function chooseLesionMode(next: typeof lesion.mode) {
    lesion.setMode(next);
    if (next === 'lesion') return;
    session.showPaint();
    const cited = (lesion.findings?.shown ?? []).flatMap(({ association }) =>
      association.mappings.map(({ region }) => region),
    );
    const target =
      next === 'functions' ? domains!.atlas : clinicalLayers(engine.model, cited).atlas;
    if (target && target !== current.atlas) void commands.chooseAtlas(target);
  }

  async function openFinding(deficit: string, finding: string) {
    const opened = await deficits.openDeficit(deficit);
    if (
      opened &&
      session.state.explorer === 'deficits' &&
      session.state.selectedDeficit === deficit
    )
      session.setFinding(finding);
  }

  /** More's Highlight: the region joins the reader's highlights in the next colour, or leaves them. */
  function toggleHighlight(region: Region) {
    const { highlights } = world;
    const copy = t(current.lang, 'inspector');
    const label = `${catalog.label(region.id).name}, ${t(current.lang, 'sides').words[region.hemisphere]}`;
    if (!highlights.toggle(region.id)) {
      announce(copy.unhighlighted(label));
      return;
    }
    const { color } = highlights.list.find((entry) => entry.region === region.id)!;
    announce(copy.highlighted(label, copy.highlightColors[color]));
  }

  // Native summaries receive a click from a key or a press. Restoring open sections
  // on a new selection should leave the reader's scroll position alone.
  function revealSection(event: MouseEvent & { currentTarget: HTMLDivElement }) {
    const summary = event.target instanceof Element && event.target.closest('summary');
    const section = summary && summary.parentElement;
    if (!summary || !(section instanceof HTMLDetailsElement) || section.open) return;
    const panel = event.currentTarget;
    const start = panel.scrollTop;
    // The browser toggles the section after the click. Show up to half a panel of
    // content below the heading, clear of the 12px scroll fade, without moving focus.
    requestAnimationFrame(() => {
      if (!section.open || !panel.contains(section) || panel.scrollTop !== start) return;
      const frame = panel.getBoundingClientRect();
      const title = summary.getBoundingClientRect();
      if (title.top < frame.top || title.top >= frame.bottom) return;
      const bottom = Math.min(
        section.getBoundingClientRect().bottom,
        title.bottom + frame.height / 2,
      );
      // Whole pixels only: a fraction left over would nudge the panel on every reopening.
      const distance = Math.floor(Math.min(title.top - frame.top, bottom + 12 - frame.bottom));
      if (distance > 0) panel.scrollTop += distance;
    });
  }
</script>

<HighlightStrip
  lang={current.lang}
  highlights={world.highlights}
  regions={world.regions}
  name={(id) => catalog.label(id).name}
  settings={current}
/>

<div
  class="detail-body scroll-fade"
  bind:this={deficits.refs.scroller}
  onclickcapture={revealSection}
>
  <div class="tab-group">
    <CircuitProfile
      model={circuits}
      study={circuits.route &&
      !world.userMap.drawn &&
      (manifest.anatomy.id === 'cdmd' || manifest.anatomy.id === 'mni152') &&
      manifest.volumes
        ? { manifest, sections: engine.sections }
        : undefined}
    />
    {#if VisualFieldMap && circuits.map.available}
      <VisualFieldMap model={circuits.map} />
    {/if}
    {#if BodyMap}
      <BodyMap model={circuits.bodyMap} />
    {/if}
    {#if LanguageNetwork}
      <LanguageNetwork
        model={circuits.languageNetwork}
        tools={!world.userMap.drawn &&
        (manifest.anatomy.id === 'cdmd' || manifest.anatomy.id === 'mni152')
          ? {
              manifest,
              initial: current.atlas,
              read: engine.sections.languageGrids,
              prepare: engine.sections.load,
              open: (point, instant) => {
                engine.sections.setCrosshair(point);
                return excursions.openLinkedMri({ instant });
              },
            }
          : undefined}
      />
    {/if}
    <CircuitStatus model={circuits} />
    {#if FunctionProfile}
      <FunctionProfile model={functions} />
    {/if}
    <DeficitProfile explorer={deficits} {circuits} view={current} hidden={inspectingFinding} />
    {#if inspectingFinding}
      <StatusLine
        class={deficits.actionError ? 'finding-return-status error' : 'finding-return-status'}
        text={stageMessage(t(current.lang, 'clinical'), {
          opening: deficits.opening,
          busy: deficits.busy,
          error: deficits.actionError,
          failure: deficits.failure,
          operation: deficits.operation,
          lang: current.lang,
          status: '',
        })}
      />
    {/if}
    {#if tract}
      <TractProfile
        bind:this={tractProfile}
        row={tract.row}
        ends={tract.ends}
        lang={current.lang}
        tracts={engine.tracts}
        label={(id) => catalog.label(id)}
        onOpenMri={(event) => app.ports.openLinkedMri({ instant: isKeyboardActivation(event) })}
      />
    {:else if circuits.route}
      <!-- The whole route selects nothing: its landmarks and the lesson's notes follow it. -->
      <CircuitNotes model={circuits} {deficitName} />
    {:else if lesionShown}
      {#await reportCode() then { CoordinateReport, LesionReport }}
        {#if lesion.coordinate}
          <CoordinateReport
            {lesion}
            lang={current.lang}
            spaces={manifest.coordinate_spaces!}
            anatomy={manifest.anatomy.id}
            atlases={lesionAtlases}
            networks={coordinateNetworks}
            territories={manifest.arterial_territories?.id ?? null}
            julich={manifest.julich_probabilities
              ? { record: manifest.julich_probabilities, manifestUrl }
              : null}
            label={(id) => catalog.label(id).name}
            bundleName={(id) => bundles.find((bundle) => bundle.id === id)!.name[current.lang]}
            networksOf={(id) => engine.model.regions.get(id)?.networks}
          />
        {:else}
          <LesionReport
            {lesion}
            anatomy={manifest.anatomy.id}
            lang={current.lang}
            deficitsFirst={current.explorer === 'deficits'}
            atlases={lesionAtlases}
            label={(id) => catalog.label(id).name}
            bundleName={(id) => bundles.find((bundle) => bundle.id === id)!.name[current.lang]}
            deficitName={(id) => clinical.get(id).name[current.lang]}
            functionName={(id) => named(domainNames.get(id), id)}
            groupName={(id) => named(groupNames.get(id), id)}
            mode={lesionMode}
            onMode={chooseLesionMode}
            onFunction={(id) => void functions.openFunction(id)}
            onDeficit={(id) => void deficits.openDeficit(id)}
            onFinding={(deficit, finding) => void openFinding(deficit, finding)}
          />
        {/if}
      {:catch error}
        <div class="region-detail">
          <p class="detail-note report-failed" role="alert">
            {codeOf(error) === 'asset-updated'
              ? t(current.lang, 'errors').updated
              : t(current.lang, 'errors').download}
          </p>
          <div class="actions">
            <button type="button" onclick={() => void reloadWithoutStoredModels()}>
              {t(current.lang, 'errors').reload}
            </button>
          </div>
        </div>
      {/await}
    {:else}
      <RegionDetail
        lang={current.lang}
        region={current.selectedRegion}
        donorRegions={manifest.regions}
        swatch={regionSwatch}
        explorer={current.explorer}
        cortexVisible={current.cortexVisible}
        focused={current.focused}
        isolated={current.isolatedRegion !== null}
        landmarkSelected={circuits.landmarkSelected}
        {underProfile}
        catalog={{ get: regions.get, label: catalog.label }}
        centroidOf={(id) => engine.model.centroidOf(id)}
        networkColors={manifest.networks?.colors as Readonly<Record<string, Rgb>> | undefined}
        {cabNp}
        {functionalRegions}
        {domains}
        {boundaryCertainty}
        {segmentationAgreement}
        {receptors}
        {stimulation}
        {ftract}
        {connectivity}
        {connectivityPainted}
        paintConnectivity={current.explorer === 'anatomy' ? session.setConnectivitySeed : null}
        restoreConnectivity={() => session.setConnectivitySeed(null)}
        {disorders}
        {disorderPainted}
        paintDisorder={current.explorer === 'anatomy' ? excursions.showDisorder : null}
        restoreDisorder={() => session.setDisorderShown(null)}
        corticalLayers={world.corticalLayers.available ? world.corticalLayers : null}
        {manifest}
        regionThickness={manifest.cortical_thickness ? world.regionThickness : null}
        networks17={manifest.networks_17 ?? null}
        regionNetworks17={manifest.networks_17 ? world.regionNetworks17 : null}
        layersPainted={layersShownNow}
        paintLayers={current.explorer === 'anatomy' ? () => session.setLayersShown(true) : null}
        restoreLayers={() => session.setLayersShown(false)}
        strokeCases={world.strokeCases}
        userMap={world.userMap}
        territories={manifest.arterial_territories ?? null}
        cerebellarFunctions={manifest.cerebellar_functions ?? null}
        striatalNetworks={manifest.striatal_networks ?? null}
        onfocus={anatomy.toggleFocus}
        onisolate={anatomy.isolateSelection}
        onhide={() => void anatomy.hideSelection()}
        highlight={current.selectedRegion && {
          pressed: world.highlights.has(current.selectedRegion.id),
          full: world.highlights.full,
        }}
        onhighlight={() => toggleHighlight(current.selectedRegion!)}
        onclear={inspectingFinding ? null : () => void anatomy.clearSelection()}
        onregion={(id) => void anatomy.openConstituent(id)}
        parts={current.explorer === 'anatomy' && current.selectedRegion
          ? partsSystem(current.selectedRegion, engine.model.regions)
          : null}
        onparts={({ detail, system }) => void anatomy.showParts(detail, system)}
        onselect={(id) => anatomy.selectRegion(id)}
        onfunction={(id, restoreRow) => void functions.openFunction(id, restoreRow)}
        openLinkedMri={excursions.openLinkedMri}
        mriOpen={app.ports.mriOpen()}
        closeLinkedMri={app.ports.closeMpr}
        {showAgreement}
      >
        {#snippet comparison()}
          {#if AtlasComparison}
            <AtlasComparison
              {engine}
              {manifest}
              {manifestUrl}
              region={current.selectedRegion}
              lang={current.lang}
              outlineAvailable={!current.cutActive && !isIndependentTractReference(current)}
              {functionalRegions}
            />
          {/if}
        {/snippet}
        {#snippet relatedDeficits()}
          <RelatedDeficits
            explorer={deficits}
            view={current}
            overlaps={world.regionOverlaps.data}
            label={(id) => catalog.label(id).name}
            onregion={anatomy.openConstituent}
          />
        {/snippet}
        {#snippet relatedCircuits()}
          <!-- The lesson's notes come before the lessons through the region, as in legacy; never both at once. -->
          <CircuitNotes model={circuits} {deficitName} />
          <RelatedCircuits model={circuits} overlaps={world.regionOverlaps.data} />
        {/snippet}
      </RegionDetail>
    {/if}
  </div>
</div>

<style>
  @layer features {
    /* One reading surface from its record through its supporting evidence (layout.css:140-154). */
    .detail-body {
      /* Keep absolutely positioned accessibility text inside its scrolling panel. */
      position: relative;
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      /* A classic scrollbar arriving with a little overflow would narrow every row; the gutter is held instead. */
      scrollbar-gutter: stable;
      background: var(--surface-base);
    }
    .tab-group {
      padding-bottom: var(--space-4);
      background: var(--surface-base);
    }
    .tab-group :global(.finding-return-status:not(:empty)) {
      margin: var(--space-3) var(--panel-inset) 0;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .tab-group :global(.finding-return-status.error) {
      color: var(--danger);
    }
    .report-failed {
      color: var(--danger);
    }
    /* The phone sheet: H6's #inspector carries the home-indicator padding, so there is one rule (phone.css:226-231). */
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .detail-body {
        -webkit-overflow-scrolling: touch;
      }
    }
  }
</style>
