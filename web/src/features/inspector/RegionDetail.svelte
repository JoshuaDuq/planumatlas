<!--
  The selected region: its name and where it sits,
  its definition with its sources, the commands that act on it, then closed sections, most useful
  first, each summary carrying its answer: About this region (functions, linked deficits, network,
  guided circuits, constituents, functional division, cerebellar functions, arterial supply, layers,
  segmentation limits), the measurements, and the research data. The deficits and circuits are slots
  of their own.
  Without a selection it is one hint line.
  - the name is the `region-title` focus target; the commands that hide the selection with it
    (Clear ×, Hide) hand focus on through the anatomy commands, not here;
  - Focus and Linked MRI stand in the row; Isolate, Hide and Highlight (a toggle) wait behind More, on a line of their own
    (2026-11-11), and the research data's sections inside one closed row;
  - Isolate has no `aria-pressed`: its label says Isolate or Restore (APG toggle button); Linked MRI is
    pressed while the MRI is open beside the stage, and a press closes it, as `M` does;
  - Focus, Isolate and Hide carry a one-line tooltip, also their description;
  - the actions are not rendered without a region, instead of hidden and disabled;
    summaries are plain text.
  It is mounted inside the panel landmark, which carries `data-own-keys`.
-->
<script lang="ts">
  import { atlasEstimate } from '../../lib/core/assets/local-anatomy.ts';
  import { HIPPOCAMPAL_PROJECTIONS } from '../../lib/core/catalog/hippocampal-projection.ts';
  import { tick, type Snippet } from 'svelte';
  import type {
    ArterialTerritories,
    CerebellarFunctions,
    Explorer,
    StriatalNetworks,
    Networks17,
    Language,
    Manifest,
    Region,
    Rgb,
  } from '../../lib/types/index.ts';
  import type { RegionLabel } from '../../lib/core/catalog/labels.ts';
  import type { CabNpPartition } from '../../lib/core/catalog/networks.ts';
  import {
    functionalName,
    functionalRegionOf,
    type FunctionalRegions,
  } from '../../lib/core/catalog/functional-regions.ts';
  import {
    functionsAt,
    type NeuropsychDomains,
  } from '../../lib/core/catalog/neuropsych-domains.ts';
  import type { BoundaryCertainty } from '../../lib/core/catalog/boundary-certainty.ts';
  import type { SegmentationAgreement } from '../../lib/core/catalog/segmentation-agreement.ts';
  import type { ReceptorFingerprints } from '../../lib/core/catalog/receptor-fingerprints.ts';
  import type { StimulationResponses } from '../../lib/core/catalog/stimulation-responses.ts';
  import { ARIA_KEYSHORTCUTS } from '../../lib/controller/keymap.ts';
  import { singleKeyShortcut } from '../../lib/ui/single-key-shortcut.ts';
  import { atlasSwitchLabel, t } from '../../lib/core/i18n/index.ts';
  import { MAX_HIGHLIGHTS } from '../../lib/types/constants.ts';
  import { vocabularyOf } from '../../lib/core/panels/navigator.ts';
  import { FOCUS_TARGETS, registerFocusTarget, requestFocus } from '../../lib/ui/focus.ts';
  import { sectionRequest } from '../../lib/state/section-request.svelte.ts';
  import { mayHaveDonorTissue } from '../../lib/core/catalog/donor-region.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import IconButton from '../../lib/ui/IconButton.svelte';
  import Swatch from '../../lib/ui/Swatch.svelte';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { agreementSection, loadAgreementSection } from './agreement-section.svelte.ts';
  import { boundarySection, loadBoundarySection } from './boundary-section.svelte.ts';
  import Constituents from './Constituents.svelte';
  import SourceLinks from './SourceLinks.svelte';
  import { loadRegionDefinitions, regionDefinitions } from './region-definitions.svelte.ts';
  import DomainSection from './DomainSection.svelte';
  import FunctionalSection from './FunctionalSection.svelte';
  import { loadNetworkSection, networkSection } from './network-section.svelte.ts';
  import { loadReceptorSection, receptorSection } from './receptor-section.svelte.ts';
  import { loadStimulationSection, stimulationSection } from './stimulation-section.svelte.ts';
  import { ftractSection, loadFtractSection } from './ftract-section.svelte.ts';
  import { connectivitySection, loadConnectivitySection } from './connectivity-section.svelte.ts';
  import { disorderSection, loadDisorderSection } from './disorder-section.svelte.ts';
  import type { DisorderEffects } from '../../lib/core/catalog/disorder-effects.ts';
  import type { FunctionalConnectivity } from '../../lib/core/catalog/functional-connectivity.ts';
  import { loadStrokeCasesSection, strokeCasesSection } from './stroke-cases-section.svelte.ts';
  import type { StrokeCasesStore } from '../../lib/state/stroke-cases.svelte.ts';
  import type { UserMapStore } from '../../lib/state/user-map.svelte.ts';
  import SupplySection from './SupplySection.svelte';
  import { cerebellarSection, loadCerebellarSection } from './cerebellar-section.svelte.ts';
  import { layersSection, loadLayersSection } from './layers-section.svelte.ts';
  import type { FtractStore } from '../../lib/state/ftract.svelte.ts';
  import type { CorticalLayersStore } from '../../lib/state/cortical-layers.svelte.ts';
  import type { RegionThicknessStore } from '../../lib/state/cortical-thickness.svelte.ts';
  import type { Networks17Store } from '../../lib/state/networks-17.svelte.ts';
  import { loadMapCourseSection, mapCourseSection } from './map-course-section.svelte.ts';
  import RegionFacts from './RegionFacts.svelte';
  import './inspector.css';

  interface Props {
    lang: Language;
    /** The selected region, or null for the empty hint. */
    region: Region | null;
    donorRegions?: readonly Region[];
    swatch?: string | null;
    explorer: Explorer;
    cortexVisible: boolean;
    /** The selection is drawn alone in its colour, everything else ghosted. */
    focused: boolean;
    isolated: boolean;
    /** A lesson is open: true when the selection is its landmark (the headline above names it), false for any other region. */
    landmarkSelected?: boolean;
    /** A function or deficit profile sits above: the region is a smaller second subject. */
    underProfile?: boolean;
    catalog: {
      get: (id: string) => { region: Region; label: RegionLabel } | null;
      label: (id: string) => RegionLabel;
    };
    centroidOf: (id: string) => readonly number[] | null;
    /** The manifest's Yeo network colours. */
    networkColors?: Readonly<Record<string, Rgb>>;
    cabNp: CabNpPartition | null;
    functionalRegions: FunctionalRegions | null;
    domains: NeuropsychDomains | null;
    boundaryCertainty: BoundaryCertainty | null;
    segmentationAgreement: SegmentationAgreement | null;
    receptors: ReceptorFingerprints | null;
    /** Lyu et al.'s stimulation responses, by the authors' label a region takes. */
    stimulation: StimulationResponses | null;
    /** F-TRACT's stimulation responses, by the Julich-Brain area a region is. */
    ftract: FtractStore;
    /** Resting functional connectivity, by the Julich-Brain area a region is. */
    connectivity?: FunctionalConnectivity | null;
    /** The area whose connectivity the stage paints now, or null. */
    connectivityPainted?: string | null;
    /** Paints an area's connectivity; null where the stage cannot show it. */
    paintConnectivity?: ((id: string) => void) | null;
    restoreConnectivity?: () => void;
    /** ENIGMA's case–control differences, by the Desikan-Killiany region or aseg structure a region is. */
    disorders?: DisorderEffects | null;
    /** The disorder the stage paints now, or null. */
    disorderPainted?: string | null;
    /** Paints a disorder; null where the stage cannot show it. */
    paintDisorder?: ((id: string) => void) | null;
    restoreDisorder?: () => void;
    /** The stroke cases on the stage and their cohort; none on an anatomy that publishes no cases. */
    strokeCases?: StrokeCasesStore | null;
    /** The reader's own map, whose series has a course in the region. */
    userMap?: UserMapStore | null;
    /** The manifest's arterial territories, for each region's typical supply. */
    territories?: ArterialTerritories | null;
    /** The manifest's functional cerebellar atlas, for each lobule's shares. */
    cerebellarFunctions?: CerebellarFunctions | null;
    /** The manifest's striatal network atlas, for its confidence threshold. */
    striatalNetworks?: StriatalNetworks | null;
    /** BigBrain's layer cell densities; none on an anatomy that publishes none. */
    corticalLayers?: CorticalLayersStore | null;
    manifest?: Manifest;
    /** Each cortical region's mean thickness; none on an anatomy that publishes none. */
    regionThickness?: RegionThicknessStore | null;
    /** The manifest's Yeo 17 networks, for their colours; none on an anatomy that publishes none. */
    networks17?: Networks17 | null;
    /** Each region's shares of those networks, downloaded when a region's networks first open. */
    regionNetworks17?: Networks17Store | null;
    /** Keyboard activation frames immediately, as the F shortcut does. */
    onfocus: (options: { immediate: boolean }) => void;
    /** Keyboard isolation frames the selected region immediately. */
    onisolate: (options: { immediate: boolean }) => void;
    /** The controller's `hideSelection`: it hands focus on. */
    onhide: () => void;
    /** The reader's highlight of the region and whether the set is full; none where it cannot be highlighted. */
    highlight?: { pressed: boolean; full: boolean } | null;
    /** Highlights the region, or takes its highlight away. */
    onhighlight?: () => void;
    /** The controller's `clearSelection`, or null when the location bar leads back to the parent profile. */
    onclear: (() => void) | null;
    /** A constituent structure: opens it, as the controller's `openConstituent`. */
    onregion: (id: string) => void;
    /** A region the definition links to: the controller's `followLink`. */
    onpartner: (id: string) => void;
    /** Where the region's parts can be shown on their own (`partsSystem`); none where they cannot. */
    parts?: { detail: string; system: string } | null;
    /** Shows those parts: the controller's `showParts`, which ends the selection and hands focus on. */
    onparts?: (parts: { detail: string; system: string }) => void;
    /** A boundary's neighbour: selects it without moving the view. */
    onselect: (id: string) => void;
    /** A listed function or term: opens its map. */
    onfunction: (id: string, restoreRow: () => Promise<boolean>) => void;
    /** Opens the Linked MRI at the region; `instant` is true for a keyboard activation. */
    openLinkedMri: (options: { atRegion: true; instant: boolean }) => unknown;
    /** The Linked MRI is open beside the stage: its button is latched, and a press closes it, as `M` does. */
    mriOpen: boolean;
    closeLinkedMri: () => void;
    /** Shows a compared structure's agreement in the linked MRI, opened at the region. */
    showAgreement: (code: number, options: { instant: boolean }) => unknown;
    comparison?: Snippet;
    relatedDeficits?: Snippet;
    relatedCircuits?: Snippet;
  }

  let {
    lang,
    region,
    donorRegions,
    swatch = null,
    explorer,
    cortexVisible,
    focused,
    isolated,
    landmarkSelected,
    underProfile = false,
    catalog,
    centroidOf,
    networkColors,
    cabNp,
    functionalRegions,
    domains,
    boundaryCertainty,
    segmentationAgreement,
    receptors,
    stimulation,
    ftract,
    connectivity = null,
    connectivityPainted = null,
    paintConnectivity = null,
    restoreConnectivity = () => {},
    disorders = null,
    disorderPainted = null,
    paintDisorder = null,
    restoreDisorder = () => {},
    strokeCases = null,
    userMap = null,
    territories = null,
    cerebellarFunctions = null,
    striatalNetworks = null,
    corticalLayers = null,
    manifest,
    regionThickness = null,
    networks17 = null,
    regionNetworks17 = null,
    onfocus,
    onisolate,
    onhide,
    highlight = null,
    onhighlight = () => {},
    onclear,
    onregion,
    onpartner,
    parts = null,
    onparts,
    onselect,
    onfunction,
    openLinkedMri,
    mriOpen,
    closeLinkedMri,
    showAgreement,
    comparison,
    relatedDeficits,
    relatedCircuits,
  }: Props = $props();

  $effect(() => {
    if (region) void loadRegionDefinitions();
  });
  // A lesson describes its landmark itself.
  const definition = $derived(
    region && !landmarkSelected ? (regionDefinitions.of?.(region.id) ?? null) : null,
  );
  // A reader's own scan has no teaching structures to open.
  const partner = $derived.by(() => {
    const id = definition && region ? regionDefinitions.partnerOf?.(definition, region) : null;
    return id && catalog.get(id) ? id : null;
  });
  const definitionText = $derived.by(() => {
    if (!definition || !region) return [];
    const reached = new Set(domains ? functionsAt(domains, region.id).map(({ id }) => id) : []);
    return regionDefinitions.linkedText!(definition, lang, reached);
  });
  const noteInParts = $derived(definition !== null && !definition.keepNote);
  // A lesson says it in its own notes, but not that a position is estimated.
  const limits = $derived.by(() => {
    if (!region) return null;
    const placement = landmarkSelected
      ? null
      : regionDefinitions.noteOf?.(region.id, manifest?.anatomy.id);
    const own = !landmarkSelected || atlasEstimate(manifest?.anatomy.id, region);
    const notes = [placement?.[lang], !noteInParts && own && region.notes?.[lang]];
    return notes.filter(Boolean).join(' ') || null;
  });
  // Nothing measured on the medial wall describes an area that lies in the hippocampus beneath it.
  const measured = $derived(region && HIPPOCAMPAL_PROJECTIONS.has(region.id) ? null : region);

  // Donor tissue is a chunk of its own, fetched with the first region that may have some.
  let DonorSection = $state<typeof import('./DonorSection.svelte').default>();
  $effect(() => {
    if (mayHaveDonorTissue(region))
      void import('./DonorSection.svelte').then((module) => (DonorSection = module.default));
  });

  const NetworkSection = $derived(networkSection.component);
  $effect(() => {
    if (region) void loadNetworkSection();
  });

  const FtractSection = $derived(ftractSection.component);
  $effect(() => {
    if (ftract.available && region?.atlas === 'julich') void loadFtractSection();
  });

  const ReceptorSection = $derived(receptorSection.component);
  $effect(() => {
    if (receptors && region) void loadReceptorSection();
  });

  const BoundarySection = $derived(boundarySection.component);
  $effect(() => {
    if (boundaryCertainty && region) void loadBoundarySection();
  });

  const AgreementSection = $derived(agreementSection.component);
  $effect(() => {
    if (segmentationAgreement && region) void loadAgreementSection();
  });

  const StimulationSection = $derived(stimulationSection.component);
  $effect(() => {
    if (stimulation && region) void loadStimulationSection();
  });

  const ConnectivitySection = $derived(connectivitySection.component);
  $effect(() => {
    if (connectivity && region) void loadConnectivitySection();
  });

  const DisorderSection = $derived(disorderSection.component);
  $effect(() => {
    if (disorders && region) void loadDisorderSection();
  });

  const CerebellarSection = $derived(cerebellarSection.component);
  $effect(() => {
    if (cerebellarFunctions && region) void loadCerebellarSection();
  });

  const LayersSection = $derived(layersSection.component);
  $effect(() => {
    if (corticalLayers && region) void loadLayersSection();
  });

  const StrokeCasesSection = $derived(strokeCasesSection.component);
  $effect(() => {
    if (strokeCases?.available) void loadStrokeCasesSection();
  });

  const MapCourseSection = $derived(mapCourseSection.component);
  $effect(() => {
    const series = userMap?.maps.some(
      ({ state }) => state.status === 'ready' && state.summary.volumes > 1,
    );
    if (series) void loadMapCourseSection();
  });

  let title = $state<HTMLElement>();
  $effect(() => registerFocusTarget(FOCUS_TARGETS.regionTitle, () => title ?? null));

  // A partner's sheet opens at its name, not where its link was pressed.
  let opening: string | null = null;
  function openPartner(id: string) {
    opening = id;
    onpartner(id);
  }
  $effect(() => {
    if (region?.id !== opening) return;
    opening = null;
    requestFocus(FOCUS_TARGETS.regionTitle, { focusVisible: false });
  });

  let definitionBody = $state<HTMLElement>();
  function openFunction(id: string) {
    const regionId = region!.id;
    onfunction(id, async () => {
      await tick();
      if (region?.id !== regionId) return false;
      const link = definitionBody?.querySelector<HTMLElement>(`[data-function="${id}"]`);
      link?.focus();
      return link !== undefined && link === document.activeElement;
    });
  }

  const uid = $props.id();
  const copy = $derived(t(lang, 'inspector'));
  // Isolate and Hide wait behind More; once shown they stay for the next regions, and Restore always shows.
  let moreOpen = $state(false);
  let moreRow = $state<HTMLDivElement>();
  async function toggleMore() {
    moreOpen = !moreOpen;
    if (!moreOpen) return;
    await tick();
    moreRow?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  // The research data is one closed row; a section inside that opens itself (a linked stroke case, the
  // reader's map) opens it.
  let researchOpen = $state(false);
  $effect(() => {
    if (sectionRequest.for(region?.id)) researchOpen = true;
  });
  let limitsOpen = $state(false);
  function onResearchToggle(event: Event) {
    const details = event.target as HTMLDetailsElement;
    if (details.open && details.parentElement?.closest('details')) researchOpen = true;
  }
  // No more than the most a set holds: the toggle stays in reach, says why, and adds nothing.
  const highlightBlocked = $derived(Boolean(highlight?.full && !highlight.pressed));
  const hints = $derived({
    focus: copy.focusHint,
    isolate: isolated ? copy.restoreHint : copy.isolateHint,
    hide: copy.hideHint,
    ...(parts && { parts: copy.showPartsHint(atlasSwitchLabel(parts.detail, lang)) }),
    ...(highlight && {
      highlight: highlightBlocked ? copy.highlightFull(MAX_HIGHLIGHTS) : copy.highlightHint,
    }),
  });
  const label = $derived(region ? catalog.label(region.id) : null);
  // An HCP-MMP code says nothing to a newcomer, so its line names the division the area belongs to, as
  // the function profile's rows do. Its network has a row of its own.
  const namedRegion = $derived(
    region ? functionalRegionOf(functionalRegions, 'named', region.id) : null,
  );
  const division = $derived(
    namedRegion ?? (region ? functionalRegionOf(functionalRegions, 'sections', region.id) : null),
  );

  // A selected region always names its atlas; the facts and the source label read it.
  const atlasRegion = $derived.by(() => {
    if (region && !region.atlas) throw new Error(`Selected region has no atlas: ${region.id}`);
    return region as (Region & { atlas: string }) | null;
  });
</script>

<!-- Not a button: the browser keeps those in one block, and a long name has to wrap with its sentence. -->
{#snippet textLink(name: string, open: () => void, functionId?: string)}<span
    class="region-partner"
    role="button"
    tabindex="0"
    data-function={functionId}
    onclick={open}
    onkeydown={(event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      open();
    }}
  >
    {name}
  </span>{/snippet}

<div
  class="region-detail"
  data-landmark-selected={landmarkSelected}
  data-under-profile={underProfile ? '' : undefined}
>
  {#if region && label && atlasRegion}
    <div class="selection-head">
      <h2 class="region-name" tabindex="-1" bind:this={title}>
        <span class="region-title-text">
          {label.code ? copy.areaTitle(label.code) : label.name}{#if swatch}&nbsp;<Swatch
              colour={swatch}
            />{/if}
        </span>
      </h2>
      {#if onclear}
        <IconButton
          class="selection-clear"
          icon="close"
          label={copy.clearSelection}
          data-tooltip={copy.clearSelection}
          onclick={onclear}
        />
      {/if}
    </div>
    <dl class="selection-context">
      <dt class="visually-hidden">{copy.hemisphere}</dt>
      <dd>{t(lang, 'sides').capitalized[region.hemisphere] ?? region.hemisphere}</dd>
      <dt class="visually-hidden">
        {division
          ? t(lang, 'functional')[namedRegion ? 'named' : 'heading']
          : vocabularyOf(region) === 'network'
            ? copy.lead.network
            : copy.group}
      </dt>
      <dd class="context-group">
        {division ? functionalName(division, lang) : (label.group ?? '—')}
      </dd>
    </dl>
    {#if definition}
      <p class="region-definition" bind:this={definitionBody}>
        {#each definitionText as { text, functionId }, index (index)}{#if functionId}{@render textLink(
              text,
              () => openFunction(functionId),
              functionId,
            )}{:else}{text}{/if}{/each}
        {#if definition.connection}
          {@const { before, name, after } = definition.connection.text[lang]}
          {before}{#if partner}{@render textLink(name, () =>
              openPartner(partner),
            )}{:else}{name}{/if}{after}
        {/if}
      </p>
      <SourceLinks {lang} sources={definition.sources} />
    {/if}
    <div class="actions">
      <button
        type="button"
        data-active={focused}
        aria-pressed={focused}
        aria-keyshortcuts={singleKeyShortcut(ARIA_KEYSHORTCUTS.focusSelection)}
        aria-describedby="{uid}-focus"
        data-tooltip={hints.focus}
        onclick={(event) => onfocus({ immediate: isKeyboardActivation(event) })}
      >
        {copy.focus}
      </button>
      <button
        type="button"
        class="linked-mri"
        data-active={mriOpen}
        aria-pressed={mriOpen}
        data-tooltip={t(lang, 'cuts').openMprTitle}
        onclick={(event) =>
          mriOpen
            ? closeLinkedMri()
            : openLinkedMri({ atRegion: true, instant: isKeyboardActivation(event) })}
      >
        {copy.linkedMri}
      </button>
      {#if parts && onparts}
        <button
          type="button"
          class="show-parts"
          aria-describedby="{uid}-parts"
          data-tooltip={hints.parts}
          onclick={() => onparts(parts)}
        >
          {copy.showParts}
        </button>
      {/if}
      <button
        type="button"
        class="more-actions"
        aria-expanded={moreOpen}
        aria-controls={isolated
          ? `${uid}-hide-command${highlight ? ` ${uid}-highlight-command` : ''}`
          : `${uid}-more`}
        onclick={toggleMore}
      >
        {copy.moreActions}<span class="more-chevron" aria-hidden="true"></span>
      </button>
      <div bind:this={moreRow} id="{uid}-more" class="more-row" hidden={!moreOpen && !isolated}>
        <button
          type="button"
          data-active={isolated}
          aria-keyshortcuts={singleKeyShortcut(ARIA_KEYSHORTCUTS.isolate)}
          aria-describedby="{uid}-isolate"
          data-tooltip={hints.isolate}
          onclick={(event) => {
            // Pressed here, the row stays once the isolation ends.
            moreOpen = true;
            onisolate({ immediate: isKeyboardActivation(event) });
          }}
        >
          {isolated ? copy.restore : copy.isolate}
        </button>
        <button
          type="button"
          aria-describedby="{uid}-hide"
          id="{uid}-hide-command"
          hidden={!moreOpen}
          data-tooltip={hints.hide}
          onclick={onhide}
        >
          {t(lang, 'dissection').hideSelected}
        </button>
        {#if highlight}
          <button
            type="button"
            data-active={highlight.pressed}
            aria-pressed={highlight.pressed}
            aria-disabled={highlightBlocked ? 'true' : undefined}
            aria-describedby="{uid}-highlight"
            id="{uid}-highlight-command"
            hidden={!moreOpen}
            data-tooltip={hints.highlight}
            onclick={() => {
              if (!highlightBlocked) onhighlight();
            }}
          >
            {copy.highlight}
          </button>
        {/if}
      </div>
      <!-- The tooltips' text as descriptions, there without a hover or before the tooltip shows. -->
      {#each Object.entries(hints) as [command, hint] (command)}
        <span id="{uid}-{command}" hidden>{hint}</span>
      {/each}
    </div>
  {:else}
    {#if explorer === 'anatomy'}
      <h2 class="selection-empty">{copy.noRegionSelected}</h2>
      <p class="selected-hint">{cortexVisible ? copy.hintCortex : copy.hintStructures}</p>
    {/if}
  {/if}
  <!-- A lesson's own sequence and notes come before the data sheet of its landmark. -->
  {#if landmarkSelected}{@render relatedCircuits?.()}{/if}
  <!-- What is known about the region, then what was measured on it. -->
  <div class="region-index" data-index="about">
    <h3 class="index-caption">{copy.aboutIndex}</h3>
    <DomainSection region={measured} {lang} {domains} {onfunction} />
    {@render relatedDeficits?.()}
    {#if NetworkSection}
      <NetworkSection
        region={measured}
        {lang}
        colors={networkColors}
        {cabNp}
        striatal={striatalNetworks}
        yeo17={networks17}
        shares17={regionNetworks17}
        citations={{
          yeo: manifest?.networks?.citation as string | undefined,
          cabNp: manifest?.cab_np?.citation as string | undefined,
        }}
      />
    {/if}
    {#if landmarkSelected === undefined}{@render relatedCircuits?.()}{/if}
    <Constituents
      {region}
      {lang}
      get={catalog.get}
      label={catalog.label}
      note={noteInParts ? region?.notes?.[lang] : undefined}
      {onregion}
    />
    <FunctionalSection {region} {lang} {functionalRegions} />
    {#if CerebellarSection}
      <CerebellarSection {region} {lang} functions={cerebellarFunctions} />
    {/if}
    <SupplySection
      region={measured}
      {lang}
      {territories}
      studies={measured && (regionDefinitions.supplyOf?.(measured) ?? null)}
    />
    {#if limits}
      <div class="evidence-section">
        <Disclosure variant="section" summary={copy.segmentationLimits} bind:open={limitsOpen}>
          <p class="detail-note">{limits}</p>
        </Disclosure>
      </div>
    {/if}
  </div>
  {#if region && atlasRegion}
    <RegionFacts
      region={atlasRegion}
      {lang}
      centroid={centroidOf(region.id)}
      thickness={regionThickness}
      {manifest}
      {onregion}
    />
  {/if}
</div>
<div class="region-detail region-research">
  <!-- `toggle` does not bubble, so a section opening inside is heard on the way down. -->
  <div
    class="region-index evidence-section"
    data-index="research"
    ontogglecapture={onResearchToggle}
  >
    <Disclosure variant="section" summary={copy.researchIndex} bind:open={researchOpen}>
      {#if BoundarySection}
        <BoundarySection
          {region}
          {lang}
          certainty={boundaryCertainty}
          label={catalog.label}
          {onselect}
        />
      {/if}
      {#if AgreementSection}
        <AgreementSection
          {region}
          {lang}
          agreement={segmentationAgreement}
          label={catalog.label}
          onshow={showAgreement}
        />
      {/if}
      {#if DonorSection}
        <DonorSection {region} {lang} regions={donorRegions} visible={researchOpen} />
      {/if}
      {@render comparison?.()}
      {#if LayersSection}
        <LayersSection {region} {lang} layers={corticalLayers} />
      {/if}
      {#if ReceptorSection}
        <ReceptorSection {region} {lang} {receptors} />
      {/if}
      {#if StimulationSection}
        <StimulationSection {region} {lang} {stimulation} />
      {/if}
      {#if FtractSection}
        <FtractSection {region} {lang} {ftract} />
      {/if}
      {#if ConnectivitySection}
        <ConnectivitySection
          {region}
          {lang}
          {connectivity}
          {catalog}
          painted={connectivityPainted}
          {onselect}
          onpaint={paintConnectivity}
          onrestore={restoreConnectivity}
        />
      {/if}
      {#if DisorderSection}
        <DisorderSection
          {region}
          {lang}
          {disorders}
          {manifest}
          {onregion}
          units={domains?.units ?? {}}
          painted={disorderPainted}
          onpaint={paintDisorder}
          onrestore={restoreDisorder}
        />
      {/if}
      {#if strokeCases?.available && StrokeCasesSection}
        <StrokeCasesSection {region} {lang} store={strokeCases} label={catalog.label} />
      {/if}
      {#if userMap && MapCourseSection}
        <MapCourseSection
          {region}
          {lang}
          maps={userMap}
          spaces={manifest!.coordinate_spaces!}
          label={catalog.label}
        />
      {/if}
    </Disclosure>
  </div>
</div>
<!-- Any other region the reader opened is read whole before the lesson goes on. -->
{#if landmarkSelected === false}{@render relatedCircuits?.()}{/if}
