<!--
  The datasheet: the metric by region kind, the centroid
  and the source label. A description list, not a table: it has one dimension. It is one closed row,
  "Measurements", whose summary gives the metric (2026-11-20 review: a reader new to the
  region reads what it is first); the row stays mounted from one region to the next, open or closed.
-->
<script lang="ts">
  import type { Language, Manifest, Region } from '../../lib/types/index.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { stillShown } from '../../lib/ui/still-shown.ts';
  import { sets } from './morphometry-atlases.ts';
  import { HIPPOCAMPAL_PROJECTIONS } from '../../lib/core/catalog/hippocampal-projection.ts';
  import { isLesion } from '../../lib/core/catalog/structure-groups.ts';
  import { partlyDrawnVolume, regionVolume } from '../../lib/core/catalog/region-volume.ts';
  import { decimal, formatRas, quantity, withUnit } from '../../lib/core/format.ts';
  import type { RegionThicknessStore } from '../../lib/state/cortical-thickness.svelte.ts';
  import { readoutOf } from '../../lib/core/coordinates/readout.ts';
  import { framed, t, templateCopy } from '../../lib/core/i18n/index.ts';
  import { codeOf } from '../../lib/core/i18n/errors.ts';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import CopyValue from '../../lib/ui/CopyValue.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import SourceLabel from './SourceLabel.svelte';

  let {
    region,
    lang,
    centroid,
    thickness: store = null,
    manifest,
    onregion,
  }: {
    region: Region & { atlas: string };
    lang: Language;
    /** RAS millimetres, or null where the model has no centroid. */
    centroid: readonly number[] | null;
    /** A cortical region's thickness, downloaded when the measurements first open; null for none. */
    thickness?: RegionThicknessStore | null;
    manifest?: Manifest;
    onregion?: (id: string) => void;
  } = $props();

  const thickness = $derived(region.kind === 'cortex' ? store : null);
  let Morphometry = $state<typeof import('./Morphometry.svelte').default>();
  let comparing = $state(false);
  let instant = $state(false);
  async function compare(event: MouseEvent) {
    instant = isKeyboardActivation(event);
    const shown = stillShown(event);
    const id = region.id;
    Morphometry ??= (await import('./Morphometry.svelte')).default;
    // The reader may have gone back, or selected another region, while the dialog downloaded.
    if (shown() && region.id === id) comparing = true;
  }
  const copy = $derived(t(lang, 'inspector'));
  const ABSENT = '—';
  // A structure or a cut region is measured by its volume; a cortical area by its surface.
  const byVolume = $derived(region.kind === 'structure' || region.kind === 'tissue-region');
  // A NextBrain region of the reader's scan states no volume (user-scan/nextbrain/build.ts).
  const unmeasured = $derived(byVolume && regionVolume(region) === undefined);
  const metric = $derived(
    byVolume
      ? quantity(regionVolume(region), 'mm³', lang)
      : HIPPOCAMPAL_PROJECTIONS.has(region.id)
        ? ABSENT
        : quantity(region.surface_area_mm2, 'mm²', lang),
  );
  const drawn = $derived(byVolume ? partlyDrawnVolume(region) : null);
  // The template is drawn scaled and shifted: its positions are given in its own millimetres.
  const readout = $derived(readoutOf(manifest?.coordinate_spaces));
  const place = $derived(centroid && readout.point([centroid[0]!, centroid[1]!, centroid[2]!]));
  let open = $state(false);
  let thicknessCell = $state<HTMLElement>();
  const download = $derived(thickness?.state);
  const errorCode = $derived(download?.status === 'error' ? codeOf(download.error) : null);
  $effect(() => {
    if (open) thickness?.load();
  });
  const thicknessText = $derived.by(() => {
    if (download?.status !== 'ready') return ABSENT;
    const measured = download.data.get(region.id);
    return measured
      ? `${decimal(measured.mean, 3, lang)} ± ${withUnit(decimal(measured.sd, 3, lang), 'mm', lang)}`
      : ABSENT;
  });
  function recover() {
    if (errorCode === 'asset-updated') return reloadWithoutStoredModels();
    thicknessCell?.focus({ preventScroll: true });
    thickness?.load({ retry: true });
  }
</script>

{#snippet value(text: string)}
  {#if text === ABSENT}{text}{:else}<CopyValue value={text} words={copy.copyValue} />{/if}
{/snippet}

<div class="evidence-section measurements">
  <Disclosure
    variant="section"
    summary={copy.measurements}
    value={metric === ABSENT ? null : metric}
    bind:open
  >
    <dl class="facts">
      {#if region.mostly_csf}
        <dt>{copy.volume}</dt>
        <dd class="fact-metric"><div class="fact-drawn">{copy.mostlyCsf}</div></dd>
      {:else if !unmeasured}
        <dt>{byVolume ? copy.volume : copy.surfaceArea}</dt>
        <dd class="fact-metric measure">
          {@render value(metric)}
          {#if drawn !== null}
            <div class="fact-drawn">{copy.drawnVolume(quantity(drawn, 'mm³', lang))}</div>
          {/if}
          {#if readout.mni && metric !== ABSENT}
            <div class="fact-drawn">{templateCopy(lang)[byVolume ? 'volume' : 'area']}</div>
          {/if}
          {#if manifest?.anatomy.id === 'cdmd' && metric !== ABSENT}
            <div class="fact-drawn">{copy.smallBrain}</div>
          {/if}
          {#if region.lesion === 'touches' && metric !== ABSENT}
            <div class="fact-drawn">{copy.touchesLesion}</div>
          {/if}
        </dd>
      {/if}
      {#if thickness}
        <dt>{copy.meanThickness}</dt>
        <dd class="measure" tabindex="-1" bind:this={thicknessCell}>
          <span role="status">
            {#if download?.status === 'ready'}{@render value(thicknessText)}
            {:else if download?.status === 'error'}{errorCode === 'asset-updated'
                ? t(lang, 'errors').updated
                : copy.thicknessFailed}
            {:else}{copy.thicknessLoading}{/if}
          </span>
          {#if thicknessText !== ABSENT}
            <div class="fact-drawn">
              {t(lang, 'display')[
                manifest?.scan_statistics?.cortex === 'fitted'
                  ? 'thicknessFittedNote'
                  : 'thicknessNote'
              ]}
            </div>
          {/if}
          {#if region.lesion && download?.status === 'ready'}
            <div class="fact-drawn">{t(lang, 'display').thicknessNearLesion}</div>
          {/if}
          {#if errorCode === 'asset-fetch' || errorCode === 'asset-updated'}
            <div class="actions">
              <button type="button" onclick={recover}>
                {errorCode === 'asset-updated'
                  ? t(lang, 'errors').reload
                  : t(lang, 'viewport').retry}
              </button>
            </div>
          {/if}
        </dd>
      {/if}
      <dt>{readout.mni ? templateCopy(lang).centroid : copy.centroid}</dt>
      <dd class="measure">
        {@render value(place ? framed(formatRas(place, lang), lang, readout.mni) : ABSENT)}
      </dd>
      <!-- A lesion outlined on the scan is no atlas's label. -->
      {#if !isLesion(region)}
        {#key `${region.id}:${lang}`}
          <SourceLabel {region} {lang} />
        {/key}
      {/if}
    </dl>
    {#if manifest && onregion && (manifest.anatomy.id === 'cdmd' || manifest.anatomy.id === 'mni152') && sets.includes(region.atlas) && (region.kind === 'cortex' || region.kind === 'structure')}
      <div class="actions">
        <button type="button" aria-haspopup="dialog" onclick={compare}>
          {copy.compareSides}
        </button>
      </div>
      {#if Morphometry}
        {#key region.id}
          <Morphometry
            {manifest}
            {onregion}
            {region}
            {lang}
            thickness={store}
            bind:open={comparing}
            bind:instant
          />
        {/key}
      {/if}
    {/if}
  </Disclosure>
</div>
