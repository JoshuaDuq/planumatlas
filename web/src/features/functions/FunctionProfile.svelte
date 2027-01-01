<!--
  The profile of one function: its name, the meta line, the kind of evidence, the caveat, then the
  overview, or the areas and lesion checks, the method and the citation. Not a landmark; the heading
  is the focus target when a function opens, and the meta line is the one live text.
  - one meta line stays in the page across profiles, so its text is announced when it changes;
  - an area's name comes from its content and the button stays focusable while a run is in
    flight.
-->
<script lang="ts">
  import { comparedIds } from '../../lib/core/catalog/neuropsych-domains.ts';
  import { networkCss } from '../../lib/core/catalog/networks.ts';
  import { decimal, percent } from '../../lib/core/format.ts';
  import { scaleNumber } from '../../lib/core/user-map/display.ts';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import { codeOf } from '../../lib/core/i18n/errors.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import RangeField from '../../lib/ui/RangeField.svelte';
  import SearchBridge from '../../lib/ui/SearchBridge.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';
  import DeepToggle from '../sections/DeepToggle.svelte';
  import LinkedMriButton from '../sections/LinkedMriButton.svelte';
  import type { FunctionExplorer } from './functions-explorer.svelte.ts';
  import {
    AREAS_SHOWN,
    comparisonProfile,
    functionProfile,
    type AreaRow,
    type NeurosynthLink,
    type SharedAreaRow,
  } from './functions-view.ts';

  let { model }: { model: FunctionExplorer } = $props();

  const id = $derived(model.selected);
  const lang = $derived(model.lang);
  const english = $derived(lang === 'fr' ? 'en' : undefined);
  const copy = $derived(t(lang, 'functions'));
  const comparing = $derived(Boolean(comparedIds(id)));
  const content = $derived(id && !comparing ? functionProfile(model, id, lang) : null);
  // Keep a carried threshold reachable in both directions until the function or atlas changes.
  let range = $state.raw<{ id: string | null; atlas: string; maximum: number }>();
  $effect.pre(() => {
    const atlas = model.atlas;
    const from = model.paintFrom;
    if (!range || range.id !== id || range.atlas !== atlas || from > range.maximum) {
      range = { id, atlas, maximum: from };
    }
  });
  const comparison = $derived(id && comparing ? comparisonProfile(model, id, lang) : null);
  const threshold = $derived(decimal(model.domains.threshold_z, 0, lang));

  let root = $state<HTMLElement | null>(null);
  $effect(() => {
    if (root) return model.attachProfile(root);
  });
</script>

<div class="profile" bind:this={root}>
  {#if comparison}
    <h2 class="profile-name" data-function-title tabindex="-1">
      {#each comparison.functions as entry, index (entry.id)}
        {#if index}{' · '}{/if}<span lang={entry.lang ?? undefined}>{entry.name}</span>
      {/each}
    </h2>
  {/if}
  {#if content && id}
    <h2
      class="profile-name"
      data-function-title
      tabindex="-1"
      lang={content.searched ? 'en' : undefined}
    >
      {content.name}
    </h2>
  {/if}
  <!-- A new language is a new element: text inserted with its element is not announced. -->
  {#key model.lang}
    <p class="meta" role="status" data-error={String(model.failed)}>{model.meta}</p>
  {/key}
  {#if content && !content.all && content.areas.length}
    <!-- What the stage line describes, so directly under it. -->
    <div class="paint-from">
      <RangeField
        label={copy.paintFrom}
        value={model.paintFrom}
        min={model.domains.threshold_z}
        max={Math.max(range?.maximum ?? model.paintFrom, Math.floor(content.top * 2) / 2)}
        step={0.5}
        format={(value) => copy.paintFromValue(decimal(value, 1, lang))}
        oninput={model.setPaintFrom}
      />
      <!-- At the published threshold nothing differs from the lists, so there is nothing to say. -->
      {#if model.paintFrom > model.domains.threshold_z}
        <p class="note paint-from-note">{copy.paintFromNote(threshold)}</p>
      {/if}
    </div>
  {/if}
  {#if model.mapOverlap?.error}
    {@const stale = codeOf(model.mapOverlap.error) === 'asset-updated'}
    {@const retry = model.mapOverlap.retry}
    <p class="note map-overlap" data-map-overlap role="alert">
      {stale ? t(lang, 'errors').updated : copy.mapFailed}
    </p>
    <button type="button" onclick={() => (stale ? reloadWithoutStoredModels() : retry())}>
      {stale ? t(lang, 'errors').reload : t(lang, 'viewport').retry}
    </button>
  {:else if model.mapOverlap}
    {@const { title, areas } = model.mapOverlap}
    {@const above = scaleNumber(model.mapOverlap.threshold, lang)}
    <p class="note map-overlap" data-map-overlap>
      {#if !areas}
        {copy.mapMeasuring}
      {:else if areas.map === 0}
        {copy.mapNowhere(title, above)}
      {:else if areas.function === 0}
        {copy.mapNoCortex}
      {:else}
        {copy.mapOverlap(
          title,
          above,
          percent(areas.both / areas.map, lang),
          percent(areas.both / areas.function, lang),
        )}
      {/if}
    </p>
  {/if}
  {#if id}
    <div class="map-actions">
      <LinkedMriButton {lang} onopen={model.openMri} />
      {#if model.beneath}
        <DeepToggle {lang} beneath={model.beneath} ontoggle={model.showBeneathCortex} />
      {/if}
    </div>
  {/if}
  {#if comparison}
    <div class="content">
      {#if comparison.commonCaveat}
        <p class="note summary">{comparison.commonCaveat} {copy.compareNote}</p>
      {:else}
        <p class="note summary">{copy.compareNote}</p>
        {#each comparison.functions as entry (entry.id)}
          <p class="note caveat">
            <span lang={entry.lang ?? undefined}>{entry.name}.</span>
            {entry.caveat}
          </p>
        {/each}
      {/if}
      <div class="section">
        <h3 class="section-heading">{copy.overviewHeading}</h3>
        <ul class="links">
          {#each comparison.functions as entry (entry.id)}
            <li>
              <button
                type="button"
                class="link function-link"
                data-function={entry.id}
                onclick={() => model.openFunction(entry.id)}
              >
                <span
                  class="function-swatch"
                  aria-hidden="true"
                  style:background={networkCss(entry.colour)}
                ></span>
                <span class="link-text">
                  <span class="link-name" lang={entry.lang ?? undefined}>{entry.name}</span>
                  <span class="visually-hidden">, </span>
                  <span class="link-detail">{entry.detail}</span>
                </span>
                <span class="chevron" aria-hidden="true"></span>
              </button>
            </li>
          {/each}
        </ul>
      </div>

      <div class="section" data-compare-section="shared">
        <h3 class="section-heading areas-heading">
          <span class="swatched">
            <span
              class="function-swatch"
              aria-hidden="true"
              style:background={networkCss(comparison.shared.colour)}
            ></span>
            {copy.bothHeading}
          </span>
          {#if comparison.shared.areas.length}
            <span class="column-head z-pair" aria-hidden="true">
              {#each comparison.functions as entry (entry.id)}
                <span class="z-head">
                  <span class="z-mark" style:background={networkCss(entry.colour)}></span>z
                </span>
              {/each}
            </span>
          {/if}
        </h3>
        {#if !comparison.shared.areas.length}
          <p class="note">{copy.noneShared(threshold)}</p>
        {:else}
          {@render areaList(comparison.shared.areas)}
        {/if}
      </div>

      {#each comparison.only as entry (entry.id)}
        <div class="section" data-compare-section={entry.id}>
          <h3 class="section-heading areas-heading">
            <span class="swatched">
              <span
                class="function-swatch"
                aria-hidden="true"
                style:background={networkCss(entry.colour)}
              ></span>
              <span lang={entry.lang ?? undefined}>{entry.name}</span>
            </span>
            {#if entry.areas.length}<span class="column-head" aria-hidden="true">z</span>{/if}
          </h3>
          <p class="note only-note">{copy.onlyNote}</p>
          {#if !entry.areas.length}
            <p class="note">{copy.noneOnly}</p>
          {:else}
            {@render areaList(entry.areas)}
          {/if}
        </div>
      {/each}

      {@render about(
        [copy.consistencyNote, comparison.method],
        comparison.citation,
        comparison.functions.flatMap((entry) => entry.neurosynth ?? []),
      )}
    </div>
  {/if}
  {#if content && id}
    <div class="content">
      <p class="note summary">
        {#if content.term}
          {content.term.before}<span lang="en">{content.term.term}</span>{content.term.after}
          {content.studiesNote}
        {:else}
          {t(lang, 'domains').keyAll(model.ground)}
        {/if}
        {content.caveat}
      </p>

      {#if content.all}
        <div class="section">
          <h3 class="section-heading">{copy.overviewHeading}</h3>
          <ul class="links">
            {#each content.overview as link (link.id)}
              <li>
                <button
                  type="button"
                  class="link function-link"
                  data-function={link.id}
                  onclick={() => model.openFunction(link.id)}
                >
                  <span
                    class="function-swatch"
                    aria-hidden="true"
                    style:background={networkCss(link.colour)}
                  ></span>
                  <span class="link-text">
                    <span class="link-name">{link.name}</span>
                    <span class="visually-hidden">, </span>
                    <span class="link-detail">{link.detail}</span>
                  </span>
                  <span class="chevron" aria-hidden="true"></span>
                </button>
              </li>
            {/each}
          </ul>
          {#if content.unmapped}<p class="note unmapped">{content.unmapped}</p>{/if}
        </div>
      {:else}
        {#if content.lesionBridge && !content.lesions}
          <div class="section bridge">
            <h3 class="section-heading">{copy.lesionBridgeHeading}</h3>
            {@render deficitBridge(content.lesionBridge)}
          </div>
        {/if}
        <div class="section">
          <h3 class="section-heading areas-heading">
            <span>{copy.areasHeading}</span>
            {#if content.areas.length}<span class="column-head" aria-hidden="true">z</span>{/if}
          </h3>
          {#if !content.areas.length}
            <p class="note">{content.noAreas}</p>
          {:else}
            {@render areaList(content.areas)}
          {/if}
          {#if content.unmapped}<p class="note unmapped">{content.unmapped}</p>{/if}
        </div>
        {#if content.lesions}
          <div class="section bridge">
            <h3 class="section-heading">{copy.lesionHeading}</h3>
            {#if content.lesions.length}
              <p class="note lesion-share">
                {copy.lesionShare(threshold)}
                {content.lesionBaseline}
              </p>
              <ul class="links">
                {#each content.lesions as check (check.association)}
                  <li>
                    <button
                      type="button"
                      class="link"
                      data-finding={check.association}
                      onclick={() => model.openFinding(check.deficit, check.association)}
                    >
                      <span class="link-text">
                        <span class="link-name">{check.name}</span>
                        <span class="visually-hidden">, </span>
                        <span class="link-detail">{check.detail}</span>
                      </span>
                      <span class="chevron" aria-hidden="true"></span>
                    </button>
                  </li>
                {/each}
              </ul>
            {:else if !content.lesionsElsewhere}
              <p class="note">{t(lang, 'domains').noLesionCheck}</p>
              {#if content.lesionBridge}{@render deficitBridge(content.lesionBridge)}{/if}
            {/if}
            {#if content.lesionsElsewhere}<p class="note">{content.lesionsElsewhere}</p>{/if}
          </div>
        {/if}
      {/if}

      {@render about(
        [
          content.all ? `${copy.consistencyNote} ${copy.overviewNote}` : copy.consistencyNote,
          content.method,
          content.lesions?.length && copy.lesionNote(threshold),
          content.lesionsOn,
        ],
        content.citation,
        content.neurosynth ? [content.neurosynth] : [],
      )}
    </div>
  {/if}
</div>

<!-- How the map was made and may be read, closed under the lists as a tab's About this data is. -->
{#snippet about(
  notes: (string | 0 | null | undefined)[],
  citation: string,
  links: NeurosynthLink[],
)}
  <div class="about">
    {#key id}
      <Disclosure variant="section" summary={t(lang, 'link').aboutData}>
        {#each notes.filter(Boolean) as note (note)}
          <p class="note">{note}</p>
        {/each}
        <p class="note sources" lang={english}>{citation}</p>
        {@render neurosynthLinks(links)}
        <p class="note methods"><MethodsLink page="functions" {lang} /></p>
      </Disclosure>
    {/key}
  </div>
{/snippet}

<!-- What differs on the site, then each function's page there; nothing for a term it has no page for. -->
{#snippet neurosynthLinks(links: NeurosynthLink[])}
  {#if links.length}
    {@const [before, after] = copy.neurosynthOpen('\u0000').split('\u0000')}
    <p class="note neurosynth-note">{copy.neurosynthNote}</p>
    {#each links as link (link.href)}
      <p class="note neurosynth">
        <ExternalLink href={link.href} {lang} hreflang="en">
          {before}<span lang={lang === 'en' ? undefined : 'en'}>{link.term}</span>{after}
        </ExternalLink>
      </p>
    {/each}
  {/if}
{/snippet}

{#snippet deficitBridge({ text, query }: { text: string; query: string })}
  <SearchBridge {text} onclick={() => model.searchDeficits(query)} />
{/snippet}

<!-- Twelve rows, the rest under a disclosure that closes on another profile. -->
{#snippet areaList(areas: (AreaRow | SharedAreaRow)[])}
  <ul class="areas">
    {#each areas.slice(0, AREAS_SHOWN) as area (area.region)}
      <li>{@render anyArea(area)}</li>
    {/each}
  </ul>
  {#if areas.length > AREAS_SHOWN}
    {#key id}
      <div class="more">
        <Disclosure summary={copy.more(areas.length - AREAS_SHOWN)}>
          <ul class="areas">
            {#each areas.slice(AREAS_SHOWN) as area (area.region)}
              <li>{@render anyArea(area)}</li>
            {/each}
          </ul>
        </Disclosure>
      </div>
    {/key}
  {/if}
{/snippet}

{#snippet anyArea(area: AreaRow | SharedAreaRow)}
  {#if Array.isArray(area.z)}
    {@render sharedButton(area as SharedAreaRow)}
  {:else}
    {@render areaButton(area as AreaRow)}
  {/if}
{/snippet}

<!-- A shared area's z for each function in turn, each named for a screen reader. -->
{#snippet sharedButton(area: SharedAreaRow)}
  <button
    type="button"
    class="function-area"
    data-function-region={area.region}
    aria-disabled={model.opening ? 'true' : undefined}
    onclick={() => model.openArea(area.region)}
  >
    <span class="area-name">
      <span>{area.name}</span>
      {#if area.division}
        <span class="visually-hidden">, </span>
        <span class="area-division">{area.division}</span>
      {/if}
    </span>
    {#each area.z as z, index (index)}
      <span class="visually-hidden">, {comparison!.functions[index]!.name} z </span>
      <span class="area-z">{z}</span>
    {/each}
  </button>
{/snippet}

{#snippet areaButton(area: AreaRow)}
  <button
    type="button"
    class="function-area"
    data-function-region={area.region}
    aria-disabled={model.opening ? 'true' : undefined}
    onclick={() => model.openArea(area.region)}
  >
    <span class="area-name">
      <span>{area.name}</span>
      {#if area.division}
        <span class="visually-hidden">, </span>
        <span class="area-division">{area.division}</span>
      {/if}
    </span>
    <span class="visually-hidden">, z </span>
    <span class="area-z">{area.z}</span>
  </button>
{/snippet}

<style>
  @layer features {
    .profile {
      padding-inline: var(--panel-inset);
      font-size: var(--text-ui);
      line-height: var(--lh-prose);
    }
    .content,
    .profile-name {
      overflow-wrap: normal;
    }
    .profile-name {
      margin-top: var(--panel-inset);
      font-size: var(--text-headline);
      font-weight: 600;
      letter-spacing: -0.02em;
      line-height: var(--lh-title);
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }
    .meta {
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
    }
    .meta:not(:empty) {
      margin-top: var(--space-2);
    }
    .meta[data-error='true'] {
      color: var(--danger);
    }
    .map-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: var(--space-2);
      margin-top: var(--space-3);
    }
    .map-actions > :global(button) {
      margin: 0;
    }
    .paint-from {
      margin-top: var(--space-3);
    }
    .paint-from-note {
      margin-top: var(--space-1);
    }
    .map-overlap {
      margin-top: var(--space-3);
    }
    .content {
      padding-bottom: var(--panel-inset);
    }
    /* What the map rests on and what it does not say, above the lists it qualifies. */
    .summary {
      margin-top: var(--space-3);
      text-wrap: pretty;
    }
    .summary + .note,
    .note + .note {
      margin-top: var(--space-2);
    }
    .note {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .about {
      margin-top: var(--space-6);
      padding-block: var(--space-1);
      border-block: 1px solid var(--border-subtle);
    }
    .about :global(details) {
      margin-top: 0;
    }
    .about :global(details[open]) {
      padding-bottom: var(--space-3);
    }
    .about :global(summary) {
      min-height: var(--row-height);
      font-weight: 500;
    }
    .sources {
      color: var(--text-tertiary);
    }
    /* The site's page sits with the sentence that says how its map differs. */
    .note + .neurosynth {
      margin-top: var(--space-1);
    }

    .section {
      margin-top: var(--space-5);
    }
    .section-heading {
      margin-bottom: var(--space-2);
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 600;
      line-height: var(--lh-ui);
    }
    .areas-heading {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-3);
    }
    .column-head {
      flex: none;
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      font-weight: 400;
      line-height: var(--lh-caption);
      white-space: nowrap;
    }
    .unmapped {
      margin-top: var(--space-2);
    }
    .swatched {
      display: flex;
      align-items: baseline;
      gap: var(--space-2);
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .swatched > .function-swatch {
      align-self: center;
      margin: 0 1px;
    }
    .lesion-share,
    .only-note {
      margin: calc(-1 * var(--space-1)) 0 var(--space-2);
    }
    /* Two z columns, each headed by its function's colour, as wide as the figures under them. */
    .z-pair {
      display: flex;
      gap: var(--space-3);
    }
    .z-head {
      display: inline-flex;
      align-items: center;
      justify-content: flex-end;
      gap: 3px;
      min-width: 4.5ch;
    }
    .z-mark {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }
    [data-compare-section='shared'] .area-z {
      min-width: 4.5ch;
      text-align: right;
    }

    /* Areas, strongest first: a primary-ink row whose name underlines on hover; z in the column its heading heads. */
    .areas,
    .links {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .areas {
      border-top: 1px solid var(--border-subtle);
    }
    .areas > li {
      border-bottom: 1px solid var(--border-subtle);
    }
    .more {
      margin-top: var(--space-2);
    }
    .more :global(.areas) {
      margin-top: var(--space-2);
    }
    .function-area,
    .link {
      display: flex;
      width: 100%;
      min-height: var(--row-height);
      height: auto;
      margin: 0;
      padding: var(--space-1) 0;
      border: 0;
      border-radius: 0;
      background: none;
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 400;
      line-height: var(--lh-ui);
      text-align: left;
    }
    .function-area {
      align-items: baseline;
      gap: var(--space-3);
    }
    .link {
      align-items: center;
      gap: var(--space-2);
    }
    .function-area:focus-visible,
    .link:focus-visible {
      outline-offset: 0;
    }
    .area-name {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    /* The functional division an HCP-MMP code belongs to, so the code is not the only name a reader gets. */
    .area-division {
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .area-z {
      flex: none;
      font-size: var(--text-caption);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }
    .function-area[aria-disabled='true'] {
      color: var(--text-tertiary);
      cursor: default;
    }
    .link-text {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-width: 0;
    }
    .link-name {
      font-weight: 500;
      line-height: var(--lh-ui);
      overflow-wrap: anywhere;
    }
    .link-detail {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    /* A colour on the brain sits in a 12px slot, centred on the first line. */
    .function-swatch {
      flex: none;
      align-self: flex-start;
      width: 10px;
      height: 10px;
      margin: calc((var(--lh-ui) - 10px) / 2) 1px 0;
      border-radius: var(--radius-mark);
    }
    .bridge :global(.search-bridge) {
      padding-inline: 0;
    }
    .bridge > .note + :global(.search-bridge) {
      margin-top: var(--space-2);
    }
    @media (hover: hover) and (pointer: fine) {
      .chevron {
        opacity: 0;
      }
      .link:hover .chevron {
        opacity: 1;
        transition: opacity var(--ui-transition) var(--ease-ui);
      }
      .link:focus-visible .chevron {
        opacity: 1;
      }
      .link:hover .link-name,
      .function-area:not([aria-disabled='true']):hover .area-name > span:first-child {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .profile-name {
        margin-top: var(--space-3);
      }
      .meta:not(:empty) {
        margin-top: var(--space-1);
      }
      .map-actions,
      .content > .section:first-child {
        margin-top: var(--space-2);
      }
      /* The heading names the figures' column, so it stays over a list longer than the sheet. */
      .areas-heading {
        position: sticky;
        z-index: 1;
        top: 0;
        margin-bottom: 0;
        padding-block: var(--space-1);
        background: var(--surface-base);
      }
    }
    @media (pointer: coarse) {
      .function-area,
      .link {
        min-height: 44px;
      }
    }
  }
  @layer a11y {
    @media (forced-colors: active) {
      .profile-name:focus-visible {
        outline: 2px solid Highlight;
      }
      .function-swatch,
      .z-mark {
        forced-color-adjust: none;
      }
    }
  }
</style>
