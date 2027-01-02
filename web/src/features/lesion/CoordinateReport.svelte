<!--
  A published coordinate's report, Anatomy's detail while its sphere is placed and no region is
  selected. It says what was entered and where registration carried it on this brain, then each atlas's
  largest region within the sphere beside the share no region covers, never one parcel as the
  coordinate's label, Julich-Brain's probabilities at the coordinate itself, and what else lies near. A coordinate is usually an activation peak,
  so no function, deficit or finding is attached to it.
-->
<script lang="ts">
  import '../inspector/inspector.css';
  import './report.css';
  import { networkName } from '../../lib/core/catalog/networks.ts';
  import {
    coordinateCsv,
    flattened,
    networkShares,
    sphereShares,
  } from '../../lib/core/coordinates/report.ts';
  import type { ShareRow, SphereShares } from '../../lib/core/coordinates/report.ts';
  import { readoutOf } from '../../lib/core/coordinates/readout.ts';
  import { loadJulichField } from '../../lib/core/coordinates/julich-probabilities.ts';
  import {
    UNSTATED,
    inScannerSpace,
    nativeSpace,
    readIn,
    scannerSpace,
  } from '../../lib/core/coordinates/spaces.ts';
  import { decimal, formatRas, grouped, withUnit } from '../../lib/core/format.ts';
  import * as words from '../../lib/core/i18n/areas/lesion.ts';
  import * as networkWords from '../../lib/core/i18n/areas/networks.ts';
  import { framed, t, templateCopy } from '../../lib/core/i18n/index.ts';
  import { regionWithSide, sharePercent } from '../../lib/core/lesion/report.ts';
  import type { LesionStore } from '../../lib/state/lesion.svelte.ts';
  import type { CoordinateSpaces, JulichProbabilities, Language } from '../../lib/types/index.ts';
  import { aroundValue } from '../../lib/ui/clipboard.svelte.ts';
  import CopyValue from '../../lib/ui/CopyValue.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import Swatch from '../../lib/ui/Swatch.svelte';
  import { downloadText } from '../../lib/ui/download.ts';
  import SphereTracts from './SphereTracts.svelte';
  import {
    coordinateWording,
    enteredPoint,
    enteredSpace,
  } from '../../lib/core/coordinates/space-wording.ts';
  import ReportFailure from './ReportFailure.svelte';
  import JulichSection, { type JulichReading } from './JulichProbabilities.svelte';

  let {
    lesion,
    lang,
    spaces,
    anatomy,
    atlases,
    networks,
    territories,
    julich,
    label,
    bundleName,
    networksOf,
  }: {
    lesion: LesionStore;
    lang: Language;
    spaces: CoordinateSpaces;
    anatomy: string;
    /** The cortical atlases measured, the one on screen first. */
    atlases: readonly { id: string; name: string }[];
    /** The network layer and the atlas whose parcels it assigns, or null when none is published. */
    networks: { id: string; atlas: string } | null;
    /** The arterial territory atlas, or null when none is published. */
    territories: string | null;
    /** Julich-Brain's probabilities and the manifest their table is beside, or null when none are published. */
    julich: { record: JulichProbabilities; manifestUrl: string } | null;
    /** A region's name as the panel words it. */
    label: (id: string) => string;
    bundleName: (id: string) => string;
    networksOf: (id: string) => readonly { network: string; fraction: number }[] | undefined;
  } = $props();

  const lesionCopy = $derived(lang === 'fr' ? words.fr : words.en);
  const tool = $derived(t(lang, 'lesionTool'));
  const sphere = $derived(lesion.sphere!);
  const coordinate = $derived(lesion.coordinate!);
  const copy = $derived(coordinateWording(lang, spaces, coordinate.space));
  // On the reader's scan an unstated coordinate is in the scan's own space.
  const own = $derived(inScannerSpace(spaces, coordinate.space));
  const unstated = $derived(coordinate.space === UNSTATED && !scannerSpace(spaces));
  const space = $derived(readIn(spaces, coordinate.space));
  const spaceLabel = $derived(enteredSpace(spaces, coordinate.space, lang));
  const radius = $derived(withUnit(grouped(sphere.radius), 'mm', lang));
  const measured = $derived(lesion.measured);
  const measurement = $derived(measured?.status === 'ready' ? measured.measurement : null);
  const tractCopy = $derived({
    ...lesionCopy,
    ...copy.tracts,
    tractsNote: copy.tracts.tractsNote(radius),
  });

  let atlasesOpen = $state.raw<ReadonlySet<string>>(new Set());
  let networksOpen = $state(false);
  let deepOpen = $state(false);
  let territoriesOpen = $state(false);
  let tractsOpen = $state(false);

  const sidedLabel = (id: string) => regionWithSide(id, label(id), lang);
  const selectedStructure = (tissue?: string) =>
    tissue === 'deep' || tissue === 'brainstem' || tissue === 'cerebellar';
  const shares = $derived.by(() => {
    if (!measurement) return null;
    const { regions, volume, tissueOf } = measurement;
    return {
      cortex: new Map(atlases.map(({ id }) => [id, sphereShares(regions, id, volume)])),
      networks: networks && networkShares(regions, networks.atlas, volume, networksOf),
      deep: sphereShares(regions, 'aseg', volume, (id) => selectedStructure(tissueOf.get(id))),
      territories: territories && sphereShares(regions, territories, volume),
    };
  });
  // A single cortical parcel is never the coordinate's label.
  const landing = $derived(
    measurement && {
      tissue: lesionCopy.tissue[measurement.centre.tissue],
      structure:
        selectedStructure(measurement.centre.tissue) &&
        measurement.centre.region?.startsWith('aseg:')
          ? sidedLabel(measurement.centre.region)
          : null,
    },
  );

  // Read in the template the maps are in, so not for a coordinate given in another.
  let julichAttempt = $state(0);
  let julichReading = $state<JulichReading | null>(null);
  $effect(() => {
    if (!julich) return;
    if (space.id !== julich.record.space) {
      julichReading = { status: 'other-space', space: space.label };
      return;
    }
    void julichAttempt;
    const point = coordinate.entered;
    let current = true;
    julichReading = { status: 'loading' };
    loadJulichField(julich.record, julich.manifestUrl).then(
      (field) => {
        if (current) julichReading = { status: 'ready', table: field.table, rows: field.at(point) };
      },
      (error: unknown) => {
        if (current) julichReading = { status: 'error', error };
      },
    );
    return () => {
      current = false;
    };
  });

  const share = (fraction: number) => sharePercent(fraction, lang);
  const mm3 = (value: number) => withUnit(grouped(Math.round(value)), 'mm³', lang);
  // An offset on the template is in its own millimetres, unlike the sphere's radius.
  const millimetres = (value: number) =>
    withUnit(decimal(value, 1, lang), readout.mni ? templateCopy(lang).cuts.unit : 'mm', lang);
  const entered = $derived(enteredPoint(coordinate.entered, lang));
  const readout = $derived(readoutOf(spaces));
  const landed = $derived(aroundValue((readout.mni ? templateCopy(lang) : copy).landed));
  const reached = (spread: SphereShares) => spread.shown.length + spread.slight.length > 0;
  // What no row covers, kept while it is a whole mm³ of the sphere.
  const rest = (spread: SphereShares) =>
    measurement && Math.round(spread.rest * measurement.volume) > 0 ? spread.rest : null;

  /** A closed row's answer: the largest region with its share. */
  function leading(spread: SphereShares, name: (id: string) => string) {
    const first = spread.shown[0];
    // Its side and share stay together on a line.
    return first
      ? `${name(first.id).replace(' · ', '\u00a0· ')}\u00a0${share(first.share)}`
      : copy.rest;
  }
  // Said once over the atlases' rows, so a largest region is read as the share it is.
  const corticalAtlases = $derived(
    atlases.some(({ id }) => shares && reached(shares.cortex.get(id)!)) ? atlases : [],
  );
  const uncovered = $derived.by(() => {
    const parts = atlases.map(({ id }) => shares?.cortex.get(id)!.rest ?? 0);
    const [least, most] = [share(Math.min(...parts)), share(Math.max(...parts))];
    return copy.uncovered(least === most ? most : copy.range(least, most));
  });
  const tenths = (point: readonly number[]) =>
    point.map((value) => Number(value.toFixed(1))).join(', ');

  function download() {
    const { volume, centre } = measurement!;
    const rows = (atlasId: string, spread: SphereShares, name: (id: string) => string) => [
      ...[...spread.shown, ...spread.slight].map((row) => ({
        atlas: atlasId,
        id: row.id,
        name: name(row.id),
        share: row.share,
      })),
      { atlas: atlasId, id: '', name: copy.restCsv, share: spread.rest },
    ];
    const { cortex, networks: byNetwork, deep, territories: byTerritory } = shares!;
    const probabilities = julichReading?.status === 'ready' ? julichReading : null;
    const csv = coordinateCsv(
      [
        [own ? 'entered_scanner_mm' : 'entered_mni_mm', coordinate.entered.join(', ')],
        ['space', own ? space.id : coordinate.space],
        ['space_label', spaceLabel],
        ...(unstated ? [['read_as', space.id] as const] : []),
        ...(readout.mni
          ? [['landing_mni152nlin2009casym_mm', tenths(readout.point([...sphere.centre]))] as const]
          : []),
        ['landing_surface_ras_mm', tenths(sphere.centre)],
        ['landing_tissue', centre.tissue],
        ['landing_structure', landing!.structure ?? ''],
        ['radius_mm', sphere.radius],
        ['sphere_volume_mm3', volume],
        ...(readout.mni
          ? [
              [
                'size_note',
                `Radius and volume at the drawn size: ${readout.scale.toFixed(2)} and ${(readout.scale ** 3).toFixed(2)} of the template's own`,
              ] as const,
            ]
          : []),
        ['template_citation', space.citation],
        ['template_doi', space.doi],
        ['template_license', space.license],
        ['template_copyright', space.copyright],
        ...(space.native
          ? flattened('native', space.native)
          : flattened('registration', space.registration)),
        ...(unstated
          ? spaces.unstated.alternatives.flatMap((alternative) =>
              flattened(`unstated.${alternative.id}`, alternative.against[space.id]),
            )
          : []),
        ['method', spaces.method],
        ['anatomy', anatomy],
        ...(probabilities
          ? ([
              ['julich_version', probabilities.table.version],
              ['julich_dataset', probabilities.table.dataset],
              ['julich_license', probabilities.table.license],
              ['julich_display_floor', probabilities.table.display_floor],
              ['julich_method', probabilities.table.method],
            ] as const)
          : julichReading?.status === 'other-space'
            ? [['julich_probabilities', `not published for ${space.id}`] as const]
            : julichReading
              ? [['julich_probabilities', 'could not be read'] as const]
              : []),
      ],
      [
        ...atlases.flatMap(({ id }) => rows(id, cortex.get(id)!, label)),
        ...(byNetwork ? rows(networks!.id, byNetwork, (id) => networkName(id, lang)) : []),
        ...rows('aseg', deep, label),
        ...(byTerritory ? rows(territories!, byTerritory, label) : []),
      ],
      probabilities?.rows ?? [],
    );
    downloadText(
      csv,
      `planum-coordinate-${anatomy}-${own ? space.id : coordinate.space}-${coordinate.entered.join('_')}.csv`,
      'text/csv;charset=utf-8',
    );
  }
</script>

{#snippet list(spread: SphereShares, name: (id: string) => string)}
  {@const remainder = rest(spread)}
  <ul class="network-list">
    {#each spread.shown as row (row.id)}
      {@render shareRow(row, name(row.id))}
    {/each}
    {#if remainder !== null}
      <li class="network-row lesion-row coordinate-rest">
        <span class="network-row-name">{copy.rest}</span>
        <Swatch kind="bar" share={remainder} />
        <span class="network-share measure">{share(remainder)}</span>
      </li>
    {/if}
  </ul>
  {#if spread.slight.length}
    <Disclosure summary={lesionCopy.slightRegions(grouped(spread.slight.length))}>
      <ul class="network-list">
        {#each spread.slight as row (row.id)}
          {@render shareRow(row, name(row.id))}
        {/each}
      </ul>
    </Disclosure>
  {/if}
{/snippet}

{#snippet shareRow(row: ShareRow, name: string)}
  <li class="network-row lesion-row">
    <span class="network-row-name">
      {name}
      <span class="lesion-row-volume">{mm3(row.inside)}</span>
    </span>
    <Swatch kind="bar" share={row.share} />
    <span class="network-share measure">{share(row.share)}</span>
  </li>
{/snippet}

<div class="region-detail lesion-report coordinate-report">
  <div class="selection-head">
    <h2 class="region-name" tabindex="-1">
      {coordinate.map === undefined ? copy.reportTitle : copy.peakTitle(coordinate.map)}
    </h2>
  </div>
  <p class="selection-context">{copy.entered(entered, spaceLabel)}</p>
  <p class="coordinate-fact">
    {landed[0]}<CopyValue
      value={framed(formatRas(readout.point([...sphere.centre]), lang), lang, readout.mni)}
      words={t(lang, 'inspector').copyValue}
    />{landed[1]}
  </p>
  {#if landing}
    <p class="coordinate-fact">
      {copy.at(
        landing.structure && measurement?.centre.tissue === 'deep'
          ? `${landing.tissue} · ${landing.structure}`
          : (landing.structure ?? landing.tissue),
      )}
    </p>
  {/if}
  {#if unstated}
    <p class="detail-note">{copy.readsAs(space.label)}</p>
  {/if}
  {#if unstated && spaces.unstated.alternatives.length}
    {@const farthest = Math.max(
      ...spaces.unstated.alternatives.map(
        (alternative) => alternative.against[space.id]!.cortex_offset_mm.median,
      ),
    )}
    <Disclosure summary={copy.alternatives(millimetres(farthest))}>
      <p class="detail-note">{copy.alternativesNote}</p>
      <ul class="coordinate-alternatives">
        {#each spaces.unstated.alternatives as alternative (alternative.id)}
          {@const offset = alternative.against[space.id]!.cortex_offset_mm}
          <li>
            {copy.alternative(
              alternative.label,
              millimetres(offset.median),
              millimetres(offset.p95),
            )}
            <!-- The published description is English. -->
            <span class="alternative-description" lang={lang === 'en' ? undefined : 'en'}>
              {alternative.description}
            </span>
          </li>
        {/each}
      </ul>
    </Disclosure>
  {/if}
  <!-- Before any share: what follows is a template location on this brain, not this brain's function. -->
  <p class="detail-note">
    {nativeSpace(spaces) ? templateCopy(lang).coordinateCaveat : copy.caveat}
    {copy.labelNote}
  </p>
  <div class="actions">
    <button type="button" onclick={lesion.remove}>{tool.remove}</button>
    <button
      type="button"
      disabled={!shares || julichReading?.status === 'loading'}
      onclick={download}
    >
      {copy.download}
    </button>
  </div>

  {#if measured?.status === 'measuring'}
    <p class="detail-note" role="status">{lesionCopy.measuring}</p>
  {:else if measured?.status === 'error'}
    <ReportFailure
      error={measured.error}
      message={copy.failedMeasure}
      {lang}
      retry={lesion.retryMeasurement}
    />
  {/if}

  {#if shares}
    <h3 class="lesion-heading">{copy.within(radius)}</h3>
    <p class="detail-note">
      {uncovered}
      {#if corticalAtlases.length}{copy.largest}{/if}
    </p>

    <div class="lesion-first-section">
      {#each corticalAtlases as atlas (atlas.id)}
        {@const spread = shares.cortex.get(atlas.id)!}
        <div class="evidence-section">
          <Disclosure
            variant="section"
            summary={atlas.name}
            value={leading(spread, sidedLabel)}
            bind:open={
              () => atlasesOpen.has(atlas.id),
              (open) => {
                const next = new Set(atlasesOpen);
                if (open) next.add(atlas.id);
                else next.delete(atlas.id);
                atlasesOpen = next;
              }
            }
          >
            {@render list(spread, sidedLabel)}
          </Disclosure>
        </div>
      {/each}

      <!-- A section the sphere reaches no region of is left out; the CSV still gives its whole share. -->
      {#if reached(shares.deep)}
        <div class="evidence-section">
          <Disclosure
            variant="section"
            summary={copy.deep}
            value={leading(shares.deep, sidedLabel)}
            bind:open={deepOpen}
          >
            <p class="detail-note">{copy.deepFrom}</p>
            {@render list(shares.deep, sidedLabel)}
          </Disclosure>
        </div>
      {/if}
    </div>
  {/if}

  {#if julichReading}
    <JulichSection reading={julichReading} {lang} retry={() => julichAttempt++} />
  {/if}

  {#if shares}
    <h3 class="lesion-heading">{copy.also(radius)}</h3>
    <div class="lesion-first-section">
      {#if shares.networks}
        <div class="evidence-section">
          <Disclosure
            variant="section"
            summary={copy.networks}
            value={leading(shares.networks, (id) => networkName(id, lang))}
            bind:open={networksOpen}
          >
            <p class="detail-note">{copy.networksFrom}</p>
            {@render list(shares.networks, (id) => networkName(id, lang))}
            <p class="detail-note">{(lang === 'fr' ? networkWords.fr : networkWords.en).caveat}</p>
          </Disclosure>
        </div>
      {/if}

      {#if shares.territories && reached(shares.territories)}
        <div class="evidence-section">
          <Disclosure
            variant="section"
            summary={lesionCopy.territories}
            value={leading(shares.territories, sidedLabel)}
            bind:open={territoriesOpen}
          >
            <p class="detail-note">{copy.territoryNote}</p>
            {@render list(shares.territories, sidedLabel)}
          </Disclosure>
        </div>
      {/if}

      <div class="evidence-section">
        <Disclosure variant="section" summary={copy.tracts.tracts(radius)} bind:open={tractsOpen}>
          <SphereTracts {lesion} {lang} {anatomy} {bundleName} copy={tractCopy} />
        </Disclosure>
      </div>
    </div>
  {/if}
</div>

<style>
  @layer features {
    .coordinate-alternatives {
      margin: var(--space-1) 0 0;
      padding-left: var(--space-4);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
      font-variant-numeric: tabular-nums;
    }
    .alternative-description {
      display: block;
      color: var(--text-tertiary);
    }
    /* What no region covers reads apart from the regions. */
    .coordinate-rest .network-row-name {
      color: var(--text-secondary);
    }
  }
</style>
