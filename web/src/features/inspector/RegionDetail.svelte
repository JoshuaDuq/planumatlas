<!--
  The selected region (ui/panels/inspector.js, index.html:340-414): its name and where it sits,
  what it is in one plain line (its network, strongest functions and deficits, read from the sections
  below), the commands that act on it, its measurements folded into one row, then the collapsed
  sections that qualify it.
  Without a selection it is one hint line. The sections keep legacy's order:
  the comparison slot (R2), constituents, functional division, domains, networks, with NextBrain's
  boundary certainty and segmentation agreement after the comparison, all being about the labels'
  source, then the receptor
  densities measured in the area the region is named after and the stimulation responses of the
  label it takes (Lyu et al.) or of the Julich-Brain area it is (F-TRACT); the deficits
  and circuits the region takes part in (X2, X3) follow as slots of their own.
  - the name is the `region-title` focus target; the commands that hide the selection with it
    (Clear ×, Hide) hand focus on through S2's commands, not here;
  - Focus and Linked MRI stand in the row; Isolate, Hide and Highlight (a toggle) wait behind More, on a line of their own
    (2026-11-11), and the research data's sections inside one closed row;
  - Isolate has no `aria-pressed`: its label says Isolate or Restore (APG toggle button); Linked MRI is
    pressed while the MRI is open beside the stage, and a press closes it, as `M` does;
  - Focus, Isolate and Hide carry a one-line tooltip, also their description (U6);
  - the actions are not rendered without a region, instead of hidden and disabled
    (deviations/r1-hidden-actions.md); summaries are plain text (deviations/r1-summary-headings.md).
  I1 mounts it inside the panel landmark, which carries `data-own-keys` (decision 7).
-->
<script lang="ts">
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
  import type { FunctionalRegions } from '../../lib/core/catalog/functional-regions.ts';
  import type { NeuropsychDomains } from '../../lib/core/catalog/neuropsych-domains.ts';
  import type { BoundaryCertainty } from '../../lib/core/catalog/boundary-certainty.ts';
  import type { SegmentationAgreement } from '../../lib/core/catalog/segmentation-agreement.ts';
  import type { ReceptorFingerprints } from '../../lib/core/catalog/receptor-fingerprints.ts';
  import type { StimulationResponses } from '../../lib/core/catalog/stimulation-responses.ts';
  import type { StimulationFtract } from '../../lib/core/catalog/stimulation-ftract.ts';
  import { ARIA_KEYSHORTCUTS } from '../../lib/controller/keymap.ts';
  import { singleKeyShortcut } from '../../lib/ui/single-key-shortcut.ts';
  import { atlasSwitchLabel, t } from '../../lib/core/i18n/index.ts';
  import { MAX_HIGHLIGHTS } from '../../lib/types/constants.ts';
  import { inspectorEmptyChrome, regionLead } from '../../lib/core/panels/inspector.ts';
  import { networkHeadline } from '../../lib/core/catalog/networks.ts';
  import { vocabularyOf } from '../../lib/core/panels/navigator.ts';
  import {
    domainName,
    functionsAt,
    scoredRegion,
  } from '../../lib/core/catalog/neuropsych-domains.ts';
  import { FOCUS_TARGETS, registerFocusTarget } from '../../lib/ui/focus.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import IconButton from '../../lib/ui/IconButton.svelte';
  import Swatch from '../../lib/ui/Swatch.svelte';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import AgreementSection from './AgreementSection.svelte';
  import BoundarySection from './BoundarySection.svelte';
  import Constituents from './Constituents.svelte';
  import DomainSection from './DomainSection.svelte';
  import FunctionalSection from './FunctionalSection.svelte';
  import NetworkSection from './NetworkSection.svelte';
  import { loadReceptorSection, receptorSection } from './receptor-section.svelte.ts';
  import StimulationSection from './StimulationSection.svelte';
  import { ftractSection, loadFtractSection } from './ftract-section.svelte.ts';
  import ConnectivitySection from './ConnectivitySection.svelte';
  import { disorderSection, loadDisorderSection } from './disorder-section.svelte.ts';
  import type { DisorderEffects } from '../../lib/core/catalog/disorder-effects.ts';
  import type { FunctionalConnectivity } from '../../lib/core/catalog/functional-connectivity.ts';
  import { loadStrokeCasesSection, strokeCasesSection } from './stroke-cases-section.svelte.ts';
  import type { StrokeCasesStore } from '../../lib/state/stroke-cases.svelte.ts';
  import type { UserMapStore } from '../../lib/state/user-map.svelte.ts';
  import SupplySection from './SupplySection.svelte';
  import CerebellarFunctionsSection from './CerebellarFunctionsSection.svelte';
  import { layersSection, loadLayersSection } from './layers-section.svelte.ts';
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
    ftract: StimulationFtract | null;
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
    /** BigBrain's cortical layers; none on an anatomy that publishes none. */
    corticalLayers?: CorticalLayersStore | null;
    manifest?: Manifest;
    /** Each cortical region's mean thickness; none on an anatomy that publishes none. */
    regionThickness?: RegionThicknessStore | null;
    /** The manifest's Yeo 17 networks, for their colours; none on an anatomy that publishes none. */
    networks17?: Networks17 | null;
    /** Each region's shares of those networks, downloaded when a region's networks first open. */
    regionNetworks17?: Networks17Store | null;
    /** The stage paints layer IV's share now. */
    layersPainted?: boolean;
    /** Paints layer IV's share; null where the stage cannot show it. */
    paintLayers?: (() => void) | null;
    restoreLayers?: () => void;
    /** Keyboard activation frames immediately, as the F shortcut does. */
    onfocus: (options: { immediate: boolean }) => void;
    /** Keyboard isolation frames the selected region immediately. */
    onisolate: (options: { immediate: boolean }) => void;
    /** S2's `hideSelection`: it hands focus on. */
    onhide: () => void;
    /** The reader's highlight of the region and whether the set is full; none where it cannot be highlighted. */
    highlight?: { pressed: boolean; full: boolean } | null;
    /** Highlights the region, or takes its highlight away. */
    onhighlight?: () => void;
    /** S2's `clearSelection`, or null when the location bar leads back to the parent profile. */
    onclear: (() => void) | null;
    /** A constituent structure: opens it, as S2's `openConstituent`. */
    onregion: (id: string) => void;
    /** Where the region's parts can be shown on their own (`partsSystem`); none where they cannot. */
    parts?: { detail: string; system: string } | null;
    /** Shows those parts: S2's `showParts`, which ends the selection and hands focus on. */
    onparts?: (parts: { detail: string; system: string }) => void;
    /** A boundary's neighbour: selects it without moving the view. */
    onselect: (id: string) => void;
    /** A listed function or term: opens its map. */
    onfunction: (id: string, restoreRow: () => Promise<boolean>) => void;
    /** S3's `openLinkedMri`; `instant` is true for a keyboard activation. */
    openLinkedMri: (options: { atRegion: true; instant: boolean }) => unknown;
    /** The Linked MRI is open beside the stage: its button is latched, and a press closes it, as `M` does. */
    mriOpen: boolean;
    closeLinkedMri: () => void;
    /** Shows a compared structure's agreement in the linked MRI, opened at the region. */
    showAgreement: (code: number, options: { instant: boolean }) => unknown;
    /** The names of the deficits mapped on the region, as its Neuropsychology section lists them. */
    deficits?: readonly string[];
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
    layersPainted = false,
    paintLayers = null,
    restoreLayers = () => {},
    onfocus,
    onisolate,
    onhide,
    highlight = null,
    onhighlight = () => {},
    onclear,
    onregion,
    parts = null,
    onparts,
    onselect,
    onfunction,
    openLinkedMri,
    mriOpen,
    closeLinkedMri,
    showAgreement,
    deficits = [],
    comparison,
    relatedDeficits,
    relatedCircuits,
  }: Props = $props();

  // Donor tissue is a chunk of its own (BUILD-15), fetched with the first NextBrain region.
  let DonorSection = $state<typeof import('./DonorSection.svelte').default>();
  $effect(() => {
    if (region?.atlas === 'nextbrain')
      void import('./DonorSection.svelte').then((module) => (DonorSection = module.default));
  });

  const FtractSection = $derived(ftractSection.component);
  $effect(() => {
    if (ftract && region?.atlas === 'julich') void loadFtractSection();
  });

  const ReceptorSection = $derived(receptorSection.component);
  $effect(() => {
    if (receptors && region) void loadReceptorSection();
  });

  const DisorderSection = $derived(disorderSection.component);
  $effect(() => {
    if (disorders && region) void loadDisorderSection();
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
  const chrome = $derived(inspectorEmptyChrome({ selectedRegion: region, explorer }));
  const label = $derived(region ? catalog.label(region.id) : null);
  // What the region is, at a glance, before the commands and the measurements.
  const lead = $derived(
    region &&
      regionLead(
        {
          network: networkHeadline(region, cabNp, lang),
          functions:
            domains && scoredRegion(domains, region)
              ? functionsAt(domains, region.id).map((record) => domainName(record, lang))
              : [],
          deficits,
        },
        lang,
      ),
  );
  let about: HTMLDivElement;
  // A preview always takes the reader to its section, even when it is already open.
  function showSection(key: string) {
    const section = about.querySelector<HTMLDetailsElement>(`[data-lead="${key}"] > details`);
    const summary = section?.querySelector('summary');
    if (!section || !summary) throw new Error(`Missing region section for ${key}.`);
    section.open = true;
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'start', inline: 'nearest' });
  }

  // A selected region always names its atlas; the facts and the source label read it.
  const atlasRegion = $derived.by(() => {
    if (region && !region.atlas) throw new Error(`Selected region has no atlas: ${region.id}`);
    return region as (Region & { atlas: string }) | null;
  });
</script>

<div
  class="region-detail"
  data-landmark-selected={landmarkSelected}
  data-under-profile={underProfile ? '' : undefined}
>
  {#if region && label && atlasRegion}
    <div class="selection-head">
      <h2 class="region-name" tabindex="-1" bind:this={title}>
        <span class="region-title-text">{label.name}</span>
        {#if swatch}<Swatch colour={swatch} />{/if}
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
        {vocabularyOf(region) === 'network' ? copy.lead.network : copy.group}
      </dt>
      <dd class="context-group">{label.group ?? '—'}</dd>
    </dl>
    {#if lead?.length}
      <dl class="region-lead">
        {#each lead as { section, label: caption, value } (section)}
          <div>
            <dt id="{uid}-{section}-label">{caption}</dt>
            <dd>
              <button
                type="button"
                id="{uid}-{section}-preview"
                aria-labelledby="{uid}-{section}-label {uid}-{section}-preview"
                aria-describedby="{uid}-lead-hint"
                data-tooltip={copy.leadHint}
                onclick={() => showSection(section)}
              >
                <span>{value}</span>
                <span class="chevron" aria-hidden="true"></span>
              </button>
            </dd>
          </div>
        {/each}
      </dl>
      <span id="{uid}-lead-hint" hidden>{copy.leadHint}</span>
    {/if}
    {#if region.notes}<p class="selected-hint">{region.notes[lang]}</p>{/if}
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
    <RegionFacts
      region={atlasRegion}
      {lang}
      centroid={centroidOf(region.id)}
      thickness={regionThickness}
      {manifest}
      {onregion}
    />
  {:else}
    {#if !chrome.hideHint}
      <h2 class="selection-empty">{copy.noRegionSelected}</h2>
      <p class="selected-hint">{cortexVisible ? copy.hintCortex : copy.hintStructures}</p>
    {/if}
  {/if}
  <!-- Two indexes: what is known about the region, then the research data on it. -->
  <div class="region-index" data-index="about" bind:this={about}>
    <h3 class="index-caption">{copy.aboutIndex}</h3>
    <DomainSection {region} {lang} {domains} {onfunction} />
    <NetworkSection
      {region}
      {lang}
      colors={networkColors}
      {cabNp}
      striatal={striatalNetworks}
      yeo17={networks17}
      shares17={regionNetworks17}
    />
    <SupplySection {region} {lang} {territories} />
    <Constituents {region} {lang} get={catalog.get} label={catalog.label} {onregion} />
    <FunctionalSection {region} {lang} {functionalRegions} />
    <CerebellarFunctionsSection {region} {lang} functions={cerebellarFunctions} />
    {#if LayersSection}
      <LayersSection
        {region}
        {lang}
        layers={corticalLayers}
        {manifest}
        {onregion}
        painted={layersPainted}
        onpaint={paintLayers}
        onrestore={restoreLayers}
      />
    {/if}
    {@render relatedDeficits?.()}
    {@render relatedCircuits?.()}
  </div>
</div>
<div class="region-detail region-research">
  <!-- `toggle` does not bubble, so a section opening inside is heard on the way down. -->
  <div class="region-index" data-index="research" ontogglecapture={onResearchToggle}>
    <Disclosure variant="section" summary={copy.researchIndex} bind:open={researchOpen}>
      <BoundarySection
        {region}
        {lang}
        certainty={boundaryCertainty}
        label={catalog.label}
        {onselect}
      />
      <AgreementSection
        {region}
        {lang}
        agreement={segmentationAgreement}
        label={catalog.label}
        onshow={showAgreement}
      />
      {#if DonorSection}
        <DonorSection {region} {lang} regions={donorRegions} />
      {/if}
      {@render comparison?.()}
      {#if ReceptorSection}
        <ReceptorSection {region} {lang} {receptors} />
      {/if}
      <StimulationSection {region} {lang} {stimulation} />
      {#if FtractSection}
        <FtractSection {region} {lang} {ftract} />
      {/if}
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
        <MapCourseSection {region} {lang} maps={userMap} label={catalog.label} />
      {/if}
    </Disclosure>
  </div>
</div>
