<!--
  ENIGMA's case–control differences in a region: every disorder whose difference in this region's
  cortical thickness or volume survives its table's false discovery rate, largest first. A row paints
  its disorder on Desikan-Killiany, an excursion a ruled strip names and Restore ends. Only a region
  the tables report has the section; it stays mounted so its open state survives a new selection.
-->
<script lang="ts">
  import { en, fr } from '../../lib/core/i18n/areas/disordersPanel.ts';
  import type { Language, Manifest, Region } from '../../lib/types/index.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { stillShown } from '../../lib/ui/still-shown.ts';
  import {
    dColor,
    effectsOf,
    reportedRegion,
    type DisorderEffects,
  } from '../../lib/core/catalog/disorder-effects.ts';
  import { labelOf } from '../../lib/core/catalog/labels.ts';
  import { decimal, grouped, percent } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';
  import Swatch from '../../lib/ui/Swatch.svelte';

  let {
    region,
    lang,
    disorders,
    manifest,
    onregion,
    units,
    painted,
    onpaint,
    onrestore,
  }: {
    region: Region | null;
    lang: Language;
    disorders: DisorderEffects | null;
    manifest?: Manifest;
    onregion?: (id: string) => void;
    /** Teaching-set unit to the aseg structure it stands in for (neuropsych-domains.json). */
    units: Readonly<Record<string, string>>;
    /** The disorder the stage paints now, or null. */
    painted: string | null;
    /** Paints a disorder; null where the stage cannot show it (another tab than Anatomy). */
    onpaint: ((id: string) => void) | null;
    onrestore: () => void;
  } = $props();

  let open = $state(false);
  let Explorer = $state<typeof import('./BilateralEffects.svelte').default>();
  let comparing = $state(false);
  let instant = $state(false);

  async function compare(event: MouseEvent) {
    instant = isKeyboardActivation(event);
    const shown = stillShown(event);
    const subject = reported;
    Explorer ??= (await import('./BilateralEffects.svelte')).default;
    // The reader may have gone back, or selected another region, while the dialog downloaded.
    if (shown() && reported === subject) comparing = true;
  }

  const copy = $derived({ en, fr }[lang]);
  const reported = $derived(region ? reportedRegion(disorders, region.id, units) : null);
  const effects = $derived(reported ? effectsOf(disorders!, reported) : []);
  const measure = $derived(reported?.startsWith('aseg:') ? 'volume' : 'thickness');
  // A teaching-set unit, such as either pallidal segment, shows the whole aseg structure's effects.
  const standsFor = $derived.by(() => {
    if (!reported || reported === region?.id || !manifest) return null;
    return labelOf(
      manifest.regions.find((candidate) => candidate.id === reported)!,
      lang,
    )!.name;
  });
  const withheld = $derived(
    disorders?.disorders.flatMap((disorder) => disorder.withheld?.[measure]?.[lang] ?? []) ?? [],
  );
  const shown = $derived(disorders?.disorders.find((disorder) => disorder.id === painted) ?? null);
  const color = (d: number) => `rgb(${dColor(disorders!, d).join(' ')})`;
  function effectSize(d: number) {
    // Keep the third published decimal if rounding would put the value in the darker band.
    const { split } = disorders!.d_scale;
    const crosses = Math.abs(d) < split && Number(Math.abs(d).toFixed(2)) >= split;
    return decimal(d, crosses ? 3 : 2, lang);
  }
</script>

{#if reported}
  <div class="evidence-section">
    <Disclosure variant="section" summary={copy.heading} bind:open>
      <p class="network-map disorder-measure">{copy.measure[measure]}</p>
      {#if manifest && onregion}
        <button
          class="disorder-restore compare"
          type="button"
          aria-haspopup="dialog"
          onclick={compare}
        >
          {copy.compare}
        </button>
      {/if}
      {#if effects.length}
        <ul class="network-list" data-disorder-effects>
          {#each effects as { disorder, d, study, inPaper } (disorder.id)}
            {@const name = disorder.name[lang]}
            {@const meta = [
              copy.direction[measure][d < 0 ? 'smaller' : 'larger'],
              study.population?.[lang],
              study.pooled ? copy.pooled : null,
              inPaper ? null : copy.beyondPaper,
            ].filter(Boolean)}
            <li class="network-row disorder-row">
              <Swatch colour={color(d)} />
              {#if onpaint}
                <button
                  type="button"
                  class="network-row-name disorder-name"
                  aria-pressed={painted === disorder.id}
                  aria-label={copy.paint(name, meta.join(', '))}
                  onclick={() => onpaint(disorder.id)}
                >
                  {name} <span class="disorder-meta">{meta.join(' · ')}</span>
                </button>
              {:else}
                <span class="network-row-name">
                  {name} <span class="disorder-meta">{meta.join(' · ')}</span>
                </span>
              {/if}
              <span class="network-share measure">{effectSize(d)}</span>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="detail-note">{copy.none}</p>
      {/if}
      {#if shown}
        {@const cohort = shown.measures[measure]}
        <div class="disorder-status" role="status">
          <p>
            {copy.shown(shown.name[lang])}
            {#if cohort}
              {#if cohort.patients !== null && cohort.controls !== null}
                {copy.cohort(grouped(cohort.patients), grouped(cohort.controls))}.
              {/if}
              {cohort.note?.[lang]}
              <a
                href="https://pubmed.ncbi.nlm.nih.gov/{cohort.pmid}/"
                target="_blank"
                rel="noopener noreferrer"
              >
                {copy.paper}<span class="visually-hidden">
                  {` ${t(lang, 'link').newTab}`}
                </span>{@render iconGraphic('external-link')}
              </a>
            {/if}
          </p>
          <button type="button" class="disorder-restore" onclick={onrestore}>
            {t(lang, 'clinical').restore}
          </button>
        </div>
      {/if}
      {#each withheld as reason (reason)}
        <p class="detail-note">{reason}</p>
      {/each}
      <p class="detail-note">{copy.note(percent(disorders!.false_discovery_rate, lang))}</p>
      <p class="detail-note">{copy.basis[measure]}</p>
      {#if standsFor}
        <p class="detail-note">{copy.unit(standsFor)}</p>
      {/if}
      <div class="stimulation-sources">
        <a
          href="{disorders!.source.repository}/tree/{disorders!.source.commit}"
          target="_blank"
          rel="noopener noreferrer"
        >
          {copy.toolbox}<span class="visually-hidden">
            {` ${t(lang, 'link').newTab}`}
          </span>{@render iconGraphic('external-link')}
        </a>
      </div>
    </Disclosure>
    {#if Explorer && manifest && disorders && onregion}
      {#key reported}
        <Explorer
          bind:open={comparing}
          bind:instant
          {manifest}
          {lang}
          data={disorders}
          {reported}
          {onregion}
          {onpaint}
          {painted}
        />
      {/key}
    {/if}
  </div>
{/if}

<style>
  @layer features {
    /* A disorder's name is a quiet text command that paints it, as a connectivity partner's selects. */
    .disorder-name {
      all: unset;
      cursor: pointer;
      text-align: left;
      overflow-wrap: anywhere;
    }
    .disorder-name:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    .disorder-name[aria-pressed='true'] {
      color: var(--accent);
      font-weight: 500;
    }
    .disorder-meta {
      display: block;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      font-weight: 400;
      line-height: var(--lh-caption);
    }
    /* The swatch, the name over its direction and population, d at the edge. */
    .disorder-row {
      grid-template-columns: 10px minmax(0, 1fr) 3rem;
    }
    /* Two even lines rather than "(Cohen's d)" alone on the second. */
    .disorder-measure {
      text-wrap: balance;
    }
    /* A ruled strip says what the stage shows, with the way back beside it. */
    .disorder-status {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-1) var(--space-3);
      margin-top: var(--space-3);
      padding: var(--space-2) 0;
      border-block: 1px solid var(--border-subtle);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .disorder-status p {
      margin: 0;
      color: var(--text-secondary);
    }
    .disorder-restore {
      min-height: 32px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--accent);
      font: inherit;
      cursor: pointer;
    }
    .compare {
      font-size: var(--text-ui);
      text-align: left;
    }
    @media (hover: hover) and (pointer: fine) {
      .disorder-name:hover {
        color: var(--accent);
      }
      .disorder-restore:hover {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (pointer: coarse) {
      .disorder-restore {
        min-height: 44px;
      }
    }
  }
</style>
