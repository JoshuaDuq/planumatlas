<!--
  One finding: one ruled row that names it, where it is and what it rests on, beside the colour its
  regions take on the brain. Opening it shows it alone on the brain (ProfileBody) and gives its
  regions as links, then its evidence (APG Disclosure on the native <details>).
  `sideOnRow` is false when the profile states the one side all its findings share.
-->
<script lang="ts">
  import type { createCatalog } from '../../lib/core/catalog/catalog.ts';
  import { networkCss } from '../../lib/core/catalog/networks.ts';
  import type { ClinicalCatalog } from '../../lib/core/clinical/catalog.ts';
  import type { ClinicalAssociation } from '../../lib/core/clinical/types.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import { findingSide, sideStated } from '../../lib/core/panels/clinical.ts';
  import type { ClinicalProseStore } from '../../lib/state/clinical-prose.svelte.ts';
  import type { Language, Rgb } from '../../lib/types/index.ts';
  import Swatch from '../../lib/ui/Swatch.svelte';
  import { evidenceBasis } from './evidence-basis.ts';
  import FindingEvidence from './FindingEvidence.svelte';

  let {
    association,
    lang,
    color,
    absent,
    sideOnRow,
    open = $bindable(false),
    opening,
    clinical,
    prose,
    anatomy,
    onregion,
  }: {
    association: ClinicalAssociation;
    lang: Language;
    /** Null while the deficit's colours are not on the brain. */
    color: Rgb | null;
    /** None of its regions is drawn in this view. */
    absent: boolean;
    sideOnRow: boolean;
    open?: boolean;
    /** A deficit is opening: region buttons stay focusable, say they are unavailable and do nothing. */
    opening: boolean;
    clinical: ClinicalCatalog;
    prose: ClinicalProseStore;
    anatomy: Pick<ReturnType<typeof createCatalog>, 'get'>;
    onregion: (id: string, trigger: HTMLButtonElement) => void;
  } = $props();

  const text = $derived(t(lang, 'clinical'));
  const sides = $derived(t(lang, 'sides'));
  const entries = $derived.by(() => {
    // The catalog rebuilds its labels when the language changes, so entries read earlier are stale.
    void lang;
    return association.mappings.map(({ region }) => {
      const entry = anatomy.get(region);
      if (!entry) throw new Error(`Unknown region: ${region}`);
      return { id: region, entry };
    });
  });
  const stated = $derived(
    sideStated(
      association.laterality,
      entries.map(({ entry }) => entry.region.hemisphere),
    ),
  );
  /** Each region once. A finding on neither side alone gives the side of a region it maps on one side only. */
  const places = $derived.by(() => {
    const names = new Map<string, string[]>();
    for (const { entry } of entries) {
      const { name } = entry.label;
      names.set(name, [...(names.get(name) ?? []), sides.glyphs[entry.region.hemisphere]]);
    }
    return [...names]
      .map(([name, on]) =>
        (association.laterality === 'bilateral' || association.laterality === 'either') &&
        on.length === 1
          ? `${name} (${on[0]})`
          : name,
      )
      .join(', ');
  });
</script>

<article class="association" data-association={association.id}>
  <details bind:open>
    <!-- Opened by its state, so the finding open before it closes in the same frame. -->
    <summary
      onclick={(event) => {
        event.preventDefault();
        open = !open;
      }}
    >
      <span class="mark" class:absent class:unpainted={!color}>
        <Swatch colour={color ? networkCss(color) : 'none'} />
      </span>
      <h4>{association.title[lang]}</h4>
      <!-- Once open, the regions follow as links; the finding's side and undrawn site stay. -->
      {#if !open || sideOnRow || association.undrawn}
        <span class="line" data-places>
          <span class="visually-hidden">, </span>
          {[
            sideOnRow && text.lateralityShort[findingSide(association)],
            !open && (places || text.mappingEmpty),
            association.undrawn && text.undrawn(association.undrawn[lang]),
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      {/if}
      <span class="line" data-basis>
        <span class="visually-hidden">, </span>
        {evidenceBasis(association, clinical.reference, lang)}
      </span>
    </summary>
    <div class="body">
      <div class="regions">
        {#each entries as { id, entry } (id)}
          {@const full = `${entry.label.name} · ${sides.capitalized[entry.region.hemisphere]}`}
          <button
            type="button"
            class="region"
            data-clinical-region={id}
            aria-label="{text.openRegion}: {full}"
            aria-disabled={opening ? 'true' : undefined}
            onclick={(event) => onregion(id, event.currentTarget)}
          >
            {stated ? entry.label.name : full}
          </button>
        {:else}
          <p class="note">{text.mappingEmpty}</p>
        {/each}
      </div>
      <FindingEvidence {association} {clinical} {prose} {lang} />
    </div>
  </details>
</article>

<style>
  @layer features {
    .association {
      border-bottom: 1px solid var(--border-subtle);
    }
    summary {
      display: grid;
      grid-template-columns: 12px minmax(0, 1fr) 12px;
      align-items: center;
      column-gap: var(--space-2);
      padding-block: var(--space-2);
      list-style: none;
      cursor: pointer;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    /* The one chevron, at the row's end as on a region's sections: down closed, up open. */
    summary::after {
      content: '';
      grid-area: 1 / 3 / span 3;
      width: 6px;
      height: 6px;
      margin: 0 3px;
      color: var(--text-tertiary);
      border-right: 1.5px solid currentColor;
      border-bottom: 1.5px solid currentColor;
      transform: rotate(var(--chevron-turn, 90deg)) translateX(-1.6px) rotate(-45deg);
      transition: transform var(--ui-transition) var(--ease-ui);
    }
    details[open] > summary {
      --chevron-turn: -90deg;
    }
    summary:focus-visible {
      outline-offset: -2px;
    }
    .mark {
      grid-area: 1 / 1;
      align-self: start;
      margin: calc((var(--lh-ui) - 10px) / 2) 1px 0;
    }
    .mark :global(.network-swatch) {
      margin-top: 0;
    }
    .unpainted :global(.network-swatch) {
      box-shadow: inset 0 0 0 1px var(--text-tertiary);
    }
    /* No region takes this colour: hatched, as in the stage key. */
    .absent :global(.network-swatch) {
      background: repeating-linear-gradient(
        -45deg,
        transparent 0 2px,
        color-mix(in srgb, var(--text-secondary) 60%, transparent) 2px 3px
      );
      box-shadow: inset 0 0 0 1px var(--text-secondary);
    }
    h4 {
      margin: 0;
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }
    .line {
      grid-column: 2;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      overflow-wrap: anywhere;
    }
    .line[data-basis] {
      color: var(--text-tertiary);
    }
    .body {
      padding: 0 0 var(--space-4) calc(var(--indent) - var(--panel-inset));
    }
    .regions {
      display: flex;
      flex-wrap: wrap;
      column-gap: var(--space-4);
    }
    .region {
      max-width: 100%;
      height: auto;
      min-height: 24px;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: none;
      color: var(--accent);
      text-align: left;
      white-space: normal;
      overflow-wrap: anywhere;
      font-weight: 400;
      line-height: var(--lh-ui);
      cursor: pointer;
    }
    .region[aria-disabled='true'] {
      color: var(--text-tertiary);
      cursor: default;
    }
    .region:focus-visible {
      outline-offset: 0;
    }
    .note {
      margin: 0;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    @media (hover: hover) and (pointer: fine) {
      .region:hover:not([aria-disabled='true']) {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
      summary:hover h4 {
        color: var(--accent);
      }
    }
    /* WCAG 2.5.8: touch gets 44px targets. */
    @media (pointer: coarse) {
      .region {
        min-height: 44px;
      }
    }
  }
  @layer a11y {
    @media (prefers-reduced-motion: reduce) {
      summary::after {
        transition: none;
      }
    }
  }
</style>
