<!--
  The Functions tab's list (viewer/ui/panels/functions.js:384-390, 405-456, index.html:258-277,301-304):
  the search field with the other tabs that find the same words (U1), the functions under their
  groups, the Neurosynth terms a search finds and the list's scope. A list of buttons, not a listbox:
  each row opens a profile, and every available row is a Tab stop. In compare mode each row is a
  checkbox instead, and a bar under the list opens the comparison of the two picked. The field's
  Down and Enter and the rows' Up and Down are `listNav`, which leaves every other key alone.
  - the field has a visible label (WCAG 3.3.2, deviations/x1-search-label.md);
  - the result count is said 500 ms after typing pauses, not again on a language switch
    (deviations/x1-result-announcement.md);
  - groups are lists (deviations/x1-list-semantics.md).
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { COMPARE_MAX, functionName } from '../../lib/core/catalog/neuropsych-domains.ts';
  import { bridgeText, type Elsewhere } from '../../lib/core/elsewhere.ts';
  import { decimal, grouped, percent } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import { registerCurrentItem } from '../../lib/core/workspace.ts';
  import type { Explorer } from '../../lib/types/index.ts';
  import { createDebouncedAnnouncer } from '../../lib/ui/announcer.svelte.ts';
  import { listNav } from '../../lib/ui/list-nav.ts';
  import QueryMatch from '../../lib/ui/QueryMatch.svelte';
  import { maintainSearchScroll } from '../../lib/ui/search-scroll.svelte.ts';
  import OtherTabs from '../../lib/ui/OtherTabs.svelte';
  import SearchAlternatives from '../../lib/ui/SearchAlternatives.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import AboutData from '../info/AboutData.svelte';
  import ComparePicks from './ComparePicks.svelte';
  import type { FunctionExplorer } from './functions-explorer.svelte.ts';
  import { functionList, resultsSentence, type FunctionRow } from './functions-view.ts';
  import { REGION_ROWS_SHOWN } from '../../lib/types/constants.ts';
  import ShowAll from '../../lib/ui/ShowAll.svelte';
  import type { Region } from '../../lib/types/index.ts';

  let {
    model,
    region = null,
    elsewhere,
    onElsewhere,
  }: {
    model: FunctionExplorer;
    /** The selected region, whose functions lead the list. */
    region?: Region | null;
    /** The other tabs that find the same words. */
    elsewhere: (query: string) => Elsewhere[];
    /** Carries the words to another tab. */
    onElsewhere: (mode: Explorer, query: string) => void | Promise<void>;
  } = $props();

  const uid = $props.id();
  const lang = $derived(model.lang);
  const copy = $derived(t(lang, 'functions'));
  const query = $derived(model.query.trim());
  const content = $derived(
    functionList(
      model.domains,
      query,
      lang,
      region,
      model.comparing ? model.domains.atlas : model.atlas,
    ),
  );
  // A region's group starts with its first rows; "Show all N" shows the rest until another region.
  let unfolded = $state(false);
  $effect.pre(() => {
    void region?.id;
    unfolded = false;
  });
  const hereRows = $derived(
    content.atRegion && !unfolded
      ? content.atRegion.rows.slice(0, REGION_ROWS_SHOWN)
      : (content.atRegion?.rows ?? []),
  );
  let hereList = $state<HTMLElement | null>(null);
  async function showAllHere() {
    unfolded = true;
    await tick();
    hereList?.querySelectorAll<HTMLElement>('.function-row')[REGION_ROWS_SHOWN]?.focus();
  }
  // The group coming or going keeps a scrolled list where the reader left it: the first of the
  // curated groups stays put. A list at its top shows the group.
  let scroller = $state<HTMLElement | null>(null);
  let picker = $state<HTMLElement | null>(null);
  const scrolledList = () => (picker?.scrollTop ? picker : scroller);
  let anchor: number | null = null;
  const firstGroup = () => scroller?.querySelector<HTMLElement>('[data-global-group]') ?? null;
  const hereKey = $derived(content.atRegion ? (region?.id ?? null) : null);
  $effect.pre(() => {
    void hereKey;
    anchor = scrolledList()?.scrollTop ? (firstGroup()?.offsetTop ?? null) : null;
  });
  $effect(() => {
    void hereKey;
    const group = firstGroup();
    const list = scrolledList();
    if (anchor !== null && list && group) list.scrollTop += group.offsetTop - anchor;
    anchor = null;
  });
  maintainSearchScroll(
    () => query,
    () => scroller,
  );
  $effect(() => {
    void query;
    if (picker) picker.scrollTop = 0;
  });
  const others = $derived(elsewhere(query));
  const empty = $derived(
    query !== '' && content.matches.functions === 0 && content.matches.terms === 0,
  );

  const full = $derived(model.picked.length === COMPARE_MAX);
  const picks = $derived(
    model.picked.map((id) => ({ id, name: functionName(model.domains, id, lang) })),
  );

  let input = $state<HTMLInputElement | null>(null);
  let listElement = $state<HTMLElement | null>(null);

  $effect(() => {
    if (input && picker?.parentElement) return model.attachSearch(input, picker.parentElement);
  });
  $effect(() => {
    if (input && listElement) {
      const navigation = listNav(listElement, {
        field: input,
        rows: '.function-row, .search-bridge, .show-all',
      });
      return () => navigation.destroy();
    }
  });
  $effect(() =>
    registerCurrentItem(() => picker?.querySelector<HTMLElement>('[aria-current="true"]') ?? null),
  );

  // The count of results is said once typing pauses, from the query and the counts only: a
  // language switch changes neither, so it says nothing (the sentence is read untracked). The
  // other tabs that match follow it.
  const announcer = createDebouncedAnnouncer();
  $effect(() => () => announcer.dispose());
  const functionCount = $derived(content.matches.functions);
  const termCount = $derived(content.matches.terms);
  $effect(() => {
    if (query === '') {
      announcer.reset();
      return;
    }
    void functionCount;
    void termCount;
    announcer.say(
      untrack(() =>
        [
          resultsSentence(content.matches, lang),
          ...others.map((other) => bridgeText(lang, other, query)),
        ].join('. '),
      ),
    );
  });

  function suggest(name: string) {
    model.setQuery(name);
    input?.focus();
  }
</script>

<div class="function-picker" bind:this={picker}>
  <div class="head" hidden={!model.exploring}>
    <h2 class="visually-hidden">{t(lang, 'workspace').modes.functions}</h2>
    <SearchField
      bind:input
      query={model.query}
      label={copy.search}
      inside
      clearLabel={t(lang, 'navigator').clearSearch}
      showShortcut
      controls="{uid}-list"
      onquery={model.setQuery}
    />
    <!-- One line of commands, as the Anatomy tab's scope and Expand all. -->
    <div class="commands">
      {#if content.overview && !model.comparing}
        {@render row(content.overview, true)}
      {/if}
      <OtherTabs {lang} {others} onchoose={(mode) => onElsewhere(mode, query)} />
      <button
        type="button"
        class="compare-toggle"
        aria-pressed={model.comparing}
        onclick={() => model.toggleComparing()}
      >
        {model.comparing ? copy.compareCancel : copy.compare}
      </button>
    </div>
  </div>

  <div class="browser scroll-fade" hidden={!model.exploring} bind:this={scroller}>
    <div id="{uid}-list" role="group" aria-label={copy.list} bind:this={listElement}>
      {#if content.atRegion}
        {@const here = content.atRegion}
        <div role="group" aria-labelledby="{uid}-here" class="group" data-region-functions>
          <h3 id="{uid}-here" class="group-heading">
            <span>{copy.reportedHere}</span>
            {#if here.rows.length}<span class="column-head" aria-hidden="true">
                {here.share ? copy.shareColumn : 'z'}
              </span>{/if}
          </h3>
          {#if here.rows.length}
            <ul class="rows" role="list" bind:this={hereList}>
              {#each hereRows as item (item.id)}
                <li>{@render row(item, false, false)}</li>
              {/each}
            </ul>
            {#if hereRows.length < here.rows.length}
              <ShowAll
                label={t(lang, 'navigator').showAll(here.rows.length)}
                onclick={showAllHere}
              />
            {/if}
            <p class="note here-note">
              {copy.reportedNote}{#if here.unit}{' '}{t(lang, 'domains')
                  .noteUnit}{/if}{#if here.share}{' '}{copy.shareNote}{/if}
            </p>
          {:else}
            <p class="note here-note">
              {here.share
                ? t(lang, 'domains').noneShare(percent(model.domains.share_floor, lang))
                : copy.noneHere(decimal(model.domains.threshold_z, 0, lang))}
            </p>
          {/if}
        </div>
      {/if}
      {#each [...content.groups, ...content.termGroups] as group, index (group.id)}
        <div
          role="group"
          aria-labelledby="{uid}-{group.id}"
          class="group"
          data-global-group={index === 0 ? '' : undefined}
        >
          <h3 id="{uid}-{group.id}" class="group-heading">
            <span>{group.name}</span>
            <span class="column-head" aria-hidden="true">{copy.studiesColumn}</span>
          </h3>
          <ul class="rows" role="list">
            {#each group.rows as item (item.id)}
              <li>{@render row(item)}</li>
            {/each}
          </ul>
        </div>
      {/each}
      {#if content.termsMore}
        <p class="note">{copy.termsMore(content.termsMore)}</p>
      {/if}
      <SearchAlternatives
        {lang}
        mode="functions"
        {query}
        {others}
        noResults={empty ? copy.noResults : undefined}
        suggestion={content.suggestion}
        onsuggest={suggest}
      />
    </div>
    <!-- The list's scope stands under the whole list; a search says its count instead. -->
    <p class="scope-note" hidden={query !== ''}>
      {copy.coverage(model.domains.domains.length, model.domains.search?.terms.size ?? 0)}
    </p>
    {#if !query}<AboutData place="functions" {lang} host="list" />{/if}
  </div>
</div>
{#if model.exploring && model.comparing}
  <div class="compare-bar">
    <p class="compare-picked">
      <ComparePicks {model} {picks} />
      <span class:visually-hidden={full} aria-live="polite" aria-atomic="true">
        {#if picks.length}
          <span class="visually-hidden">{picks.map((pick) => pick.name).join(' · ')}. </span>
        {/if}
        <span class:compare-hint={picks.length > 0}>
          {full ? copy.compareFull : copy.comparePrompt(picks.length)}
        </span>
      </span>
    </p>
    <button
      type="button"
      class="compare-open"
      data-compare-open
      aria-disabled={full ? undefined : 'true'}
      onclick={() => full && model.compare()}
    >
      {copy.compareOpen}
    </button>
  </div>
{/if}

<!-- The overview is the whole list, not a coloured function: it starts on the inset, like the captions. -->
{#snippet row(item: FunctionRow, overview = false, own = true)}
  <!-- A function listed twice (under the region and in its group) is current only in its group. -->
  {@const current = own && !model.comparing && item.id === model.selected}
  {@const checked = model.comparing && model.picked.includes(item.id)}
  {@const unavailable = model.comparing && full && !checked}
  <button
    type="button"
    class="function-row"
    class:counted={item.studies !== null || item.figure !== undefined}
    data-function={item.id}
    role={model.comparing ? 'checkbox' : undefined}
    aria-checked={model.comparing ? checked : undefined}
    aria-disabled={unavailable ? 'true' : undefined}
    tabindex={unavailable ? -1 : undefined}
    aria-current={current ? 'true' : undefined}
    data-selected={String(current)}
    onclick={() => (model.comparing ? model.togglePick(item.id) : model.openFunction(item.id))}
  >
    {#if model.comparing}
      <span class="pick" aria-hidden="true"></span>
    {/if}
    <span class="row-name" lang={item.lang ?? undefined}>
      {#if item.match}
        {item.name}
        <span class="match-caption" lang={item.match.lang}>
          {item.match.term ? 'Neurosynth · ' : ''}<QueryMatch text={item.match.text} {query} />
        </span>
      {:else if query}
        <QueryMatch text={item.name} {query} />
      {:else}
        {item.name}
      {/if}
    </span>
    {#if item.figure !== undefined}
      <span class="group-count" aria-hidden="true">{item.figure}</span>
    {:else if item.studies !== null}
      <span class="group-count" aria-hidden="true">{grouped(item.studies)}</span>
    {/if}
    <span class="visually-hidden">, {item.detail}</span>
    {#if !model.comparing}
      <span class="chevron" aria-hidden="true"></span>
    {/if}
  </button>
{/snippet}

<style>
  @layer features {
    .function-picker {
      display: contents;
    }
    .head {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-3) var(--panel-inset);
      border-bottom: 1px solid var(--border-subtle);
      background: var(--surface-base);
    }
    /* The overview and Compare, or a search's other tabs and Compare: text on the rows' two edges. */
    .commands {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: var(--control-height);
    }
    .commands > :global(.other-tabs) {
      flex: 1;
      min-width: 0;
    }
    .commands > button {
      flex: none;
      width: auto;
      min-height: var(--control-height);
      height: auto;
      margin-inline: calc(-1 * var(--space-2));
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-control);
      background: none;
      color: var(--accent);
      font-size: var(--text-caption);
      font-weight: 400;
      line-height: var(--lh-caption);
    }
    .commands > .function-row > .chevron {
      display: none;
    }
    .commands > .compare-toggle {
      margin-inline-start: auto;
    }
    @media (pointer: coarse), (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .commands > button {
        min-width: 44px;
        min-height: 44px;
      }
    }
    .group {
      isolation: isolate;
    }
    .rows {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    /* Groups follow the tree's section rhythm: ruled captions after the first, each staying in view while its rows scroll under it. */
    .group + .group {
      margin-top: var(--space-2);
    }
    .group-heading {
      position: sticky;
      top: -1px;
      z-index: 1;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-3);
      padding: var(--space-4) var(--panel-inset) var(--space-1);
      border-top: 1px solid var(--border-subtle);
      background: var(--surface-base);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      font-weight: 600;
      line-height: var(--lh-caption);
      overflow-wrap: anywhere;
    }
    .group:first-child > .group-heading {
      padding-top: var(--space-3);
      border-top: 0;
    }
    /* A column head ends where the rows' figures end. */
    .column-head {
      flex: none;
      color: var(--text-tertiary);
      font-weight: 400;
      white-space: nowrap;
      /* Where touch keeps the chevron in the row, the head ends before its slot and gap. */
      margin-right: calc(var(--indent) - var(--panel-inset));
    }

    .function-row {
      position: relative;
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      min-height: var(--row-height);
      height: auto;
      margin: 0;
      padding: max(0px, (var(--row-height) - var(--lh-ui)) / 2) var(--panel-inset);
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 400;
      line-height: var(--lh-ui);
      text-align: left;
      /* Arrow navigation keeps the focused row below its sticky group heading. */
      scroll-margin-block-start: calc(var(--lh-caption) + var(--space-6));
      transition: background-color var(--ui-transition) var(--ease-ui);
    }
    .function-row:focus-visible {
      outline-offset: -2px;
    }
    .function-row[data-selected='true'] {
      background: var(--accent-wash);
      color: var(--accent);
      font-weight: 600;
    }
    .row-name {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }
    .match-caption {
      display: block;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      font-weight: 400;
      line-height: var(--lh-caption);
    }
    /* A compare pick: a checkbox in a 12px slot, centred on the first line. */
    .pick {
      flex: none;
      position: relative;
      align-self: flex-start;
      width: 12px;
      height: 12px;
      margin-top: calc((var(--lh-ui) - 12px) / 2);
      border-radius: var(--radius-mark);
      box-shadow: inset 0 0 0 1px var(--border-control);
    }
    .function-row[aria-checked='true'] .pick {
      background: var(--accent);
      box-shadow: none;
    }
    .function-row[aria-checked='true'] .pick::after {
      content: '';
      position: absolute;
      left: 4px;
      top: 1.5px;
      width: 3px;
      height: 6.5px;
      border-right: 1.5px solid var(--surface-base);
      border-bottom: 1.5px solid var(--surface-base);
      transform: rotate(45deg);
    }
    .function-row[aria-disabled='true'] {
      color: var(--text-tertiary);
      cursor: default;
    }
    .function-row[aria-disabled='true'] .pick {
      opacity: 0.5;
    }
    .group-count {
      flex: none;
      min-width: 2ch;
      margin-left: auto;
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      font-weight: 400;
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      text-align: right;
      white-space: nowrap;
    }
    .function-row[data-selected='true'] .group-count {
      color: inherit;
    }
    .function-row[aria-current='true'] .chevron {
      color: inherit;
    }
    /* A mouse sees the chevron on hover, focus or selection; touch always. */
    @media (hover: hover) and (pointer: fine) {
      .compare-open:hover:not([aria-disabled='true']) {
        background: var(--primary-fill-hover);
        border-color: var(--primary-fill-hover);
      }
      .commands > button:hover {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
      .chevron {
        opacity: 0;
      }
      .rows .function-row:hover:not([data-selected='true']) {
        background: var(--surface-hover);
      }
      .function-row:hover .chevron {
        opacity: 1;
        transition: opacity var(--ui-transition) var(--ease-ui);
      }
      .function-row:focus-visible .chevron,
      .function-row[aria-current='true']:not(.counted) .chevron {
        opacity: 1;
      }
      /* A figure keeps the data edge at rest and gives its place to the chevron on hover or focus; a selected row keeps its figure. */
      .counted .chevron {
        position: absolute;
        top: 50%;
        right: var(--panel-inset);
        margin-top: -3px;
      }
      .column-head {
        margin-right: 0;
      }
      /* A comparison's checkbox rows draw no chevron, so their figure stays. */
      .function-row:not([role='checkbox']):is(:hover, :focus-visible) .group-count {
        visibility: hidden;
      }
    }
    /* After the hover rule, which shares its weight: a pointer press tints the row at once. */
    .function-row:active:not([data-selected='true'], :focus-visible) {
      background: var(--surface-pressed);
      transition-duration: 0s;
    }
    @media (pointer: coarse) {
      .function-row {
        min-height: 44px;
      }
      .compare-open {
        min-height: 44px;
      }
    }
    /* The picks and the Compare button stay in view under the list while it scrolls. */
    .compare-bar {
      flex: none;
      display: flex;
      align-items: safe center;
      gap: var(--space-3);
      padding: var(--space-2) var(--panel-inset);
      border-top: 1px solid var(--border-subtle);
      background: var(--surface-base);
    }
    .compare-picked {
      position: relative;
      flex: 1;
      min-width: 0;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }
    .compare-hint {
      display: block;
      color: var(--text-tertiary);
    }
    /* A primary button at the panel's control height, its edge drawn even while it waits for a pick. */
    .compare-open {
      flex: none;
      min-height: var(--control-height);
      padding: 0 var(--space-3);
      border: 1px solid;
      border-radius: var(--radius-control);
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
      cursor: pointer;
      background: var(--primary-fill);
      border-color: var(--primary-fill);
      color: var(--primary-ink);
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        transform var(--press-transition) var(--ease-ui);
    }
    .compare-open:active:not([aria-disabled='true'], :focus-visible) {
      transform: scale(var(--press-scale));
    }
    .compare-open[aria-disabled='true'] {
      background: transparent;
      border-color: var(--border-control);
      color: var(--text-tertiary);
      cursor: default;
    }
    .note {
      padding: var(--space-3) var(--panel-inset);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    /*
     * The region's group coming or going keeps a scrolled list in place by script (above), the same in
     * every browser; the browser's own scroll anchoring, where it has one, would move it twice.
     */
    .browser {
      overflow-anchor: none;
    }
    /* At high zoom the pinned field alone would leave less than one result visible. */
    @container explorer-list (max-height: 12rem) {
      .function-picker {
        display: block;
        --panel-inset: var(--space-2);
        --indent: calc(var(--panel-inset) + var(--space-5));
      }
      .function-picker > .browser {
        overflow: visible;
        scroll-timeline: none;
      }
      .head {
        padding-block-end: 0;
        border-bottom: 0;
      }
      .head :global(input) {
        scroll-margin-block-start: var(--control-height);
      }
      .group:first-child > .group-heading {
        padding-block: var(--space-1) 0;
        gap: var(--space-1);
      }
      .group-heading {
        position: static;
      }
      .function-row {
        scroll-margin-block-start: 0;
        padding-block: var(--space-1);
      }
    }
    /* In a shallow comparison panel the search scrolls with the picks, leaving the action in view. */
    @container explorer-list (max-height: 19rem) {
      .compare-bar {
        max-height: 55%;
        overflow-y: auto;
        overscroll-behavior: contain;
      }
      .function-picker:has(+ .compare-bar) {
        display: block;
      }
      /* These apply only when the picker has a box of its own. */
      .function-picker {
        position: relative;
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overflow-anchor: none;
        overscroll-behavior: contain;
        scrollbar-gutter: stable;
        scroll-timeline: --list-scroll block;
      }
      .function-picker:has(+ .compare-bar) > .browser {
        overflow: visible;
        scroll-timeline: none;
      }
      .function-picker:has(+ .compare-bar) .group-heading {
        position: static;
      }
      .function-picker:has(+ .compare-bar) .function-row {
        scroll-margin-block-start: 0;
      }
    }
    /* On a phone the line of other tabs can take two rows of 44 px: the head scrolls with the rows. */
    @container explorer-list (max-height: 18rem) {
      .function-picker:has(:global(.other-tabs)) {
        display: block;
      }
      .function-picker:has(:global(.other-tabs)) > .browser {
        overflow: visible;
        scroll-timeline: none;
      }
      .function-picker:has(:global(.other-tabs)) .group-heading {
        position: static;
      }
      .function-picker:has(:global(.other-tabs)) .function-row {
        scroll-margin-block-start: 0;
      }
    }
    /* In the shortest panels put the actions to the right of the selections.
     * Reserve one result row and let long choices scroll independently. */
    @container explorer-list (max-height: 17.5rem) {
      .compare-bar:has(> .compare-open) {
        --choices-height: max(
          var(--control-height),
          calc(100cqh - var(--row-height) - 2 * var(--space-1) - 1px)
        );
        display: grid;
        grid-template-columns: minmax(0, 1fr) fit-content(6rem);
        gap: var(--space-1) var(--space-2);
        padding: var(--space-1) var(--space-2);
        max-height: calc(var(--choices-height) + 2 * var(--space-1) + 1px);
      }
      .compare-bar:has(> .compare-open) .compare-picked {
        grid-area: 1 / 1 / span 2 / 2;
        max-height: var(--choices-height);
        overflow-y: auto;
        overscroll-behavior: contain;
      }
      .compare-open:only-of-type {
        grid-area: 1 / 2 / span 2 / 3;
      }
      .compare-open {
        padding-inline: var(--space-2);
      }
    }
    /* The region's note follows its rows, not before: data first, then what it does not mean. */
    .here-note {
      padding-top: var(--space-2);
    }
    /* A list's scope: one tertiary line at its foot, a count or a caveat. */
    .scope-note {
      padding: var(--space-3) var(--panel-inset) var(--space-4);
      border-top: 1px solid var(--border-subtle);
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      text-wrap: pretty;
    }
  }
  @layer a11y {
    @media (forced-colors: active) {
      .function-row[aria-checked='true'] .pick {
        background: Highlight;
      }
      .function-row[aria-checked='true'] .pick::after {
        border-color: HighlightText;
      }
      .function-row[data-selected='true'] {
        outline: 2px solid Highlight;
        outline-offset: -2px;
      }
    }
  }
</style>
