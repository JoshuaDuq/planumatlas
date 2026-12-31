<!--
  The Anatomy explorer: the search field above, and
  below it either the search's results or the tree with its scope. A search replaces the tree (and
  its header) in place and a chosen result brings it back; the tree stays mounted while hidden, so
  its open groups and its place survive. A group found by name opens there and takes focus. The
  system picker comes in as a snippet: features do not mount each other, the app composes them.
-->
<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import type { CatalogGroup, CatalogRow } from '../../lib/core/catalog/catalog.ts';
  import {
    regionTableCsv,
    regionTableFilename,
    type RegionTableScope,
  } from '../../lib/core/catalog/region-table.ts';
  import type { HiddenReason } from '../../lib/core/catalog/visibility.ts';
  import type { Elsewhere } from '../../lib/core/elsewhere.ts';
  import { scanCopy, t } from '../../lib/core/i18n/index.ts';
  import type { Explorer, Language } from '../../lib/types/index.ts';
  import { announce } from '../../lib/ui/announcer.svelte.ts';
  import ChoiceGroup from '../../lib/ui/ChoiceGroup.svelte';
  import { downloadText } from '../../lib/ui/download.ts';
  import AnatomySearch from './AnatomySearch.svelte';
  import AnatomyTree from './AnatomyTree.svelte';
  import TreeHeader from './TreeHeader.svelte';
  import AboutData from '../info/AboutData.svelte';

  interface Props {
    lang: Language;
    phone?: boolean;
    /** The brain is the MNI template, an average rather than a person. */
    template: boolean;
    /** The brain is the reader's T1 or FreeSurfer subject folder; null for a published one. */
    scan: 'scan' | 'subject' | null;
    /** The scan has the level of its reader's NextBrain folder. */
    nextbrain?: boolean;
    /** The field's text; it is the session's and is not in the link. */
    query: string;
    search: (
      query: string,
      limit?: number,
    ) => { rows: CatalogRow[]; total: number; guess: boolean };
    /** The catalog's groups for the current display (`catalog.groups`). */
    groups: readonly CatalogGroup[];
    hiddenRegions: ReadonlySet<string>;
    expanded: Set<string>;
    onExpandedChange: (expanded: Set<string>) => void;
    selectedId: string | null;
    atlases: readonly { id: string; label: string }[];
    atlas: string;
    /** Inside the anatomy: the cortex is hidden and the list is of one internal system. */
    inside: boolean;
    /** An atlas or detail level is loading: the scope cannot change meanwhile. */
    switching: boolean;
    /** The other scope was chosen. */
    onScope: () => void;
    onSelect: (id: string) => void;
    onReveal: (reason: HiddenReason, id: string) => void;
    onHide: (ids: readonly string[]) => void;
    onShow: (ids: readonly string[]) => void;
    /** A rejection is the caller's to report: it is not caught here. */
    onAtlas: (id: string) => void | Promise<void>;
    /** The other tabs that find the same words, and the carrying of the query to one. */
    elsewhere: (query: string) => Elsewhere[];
    onElsewhere: (mode: Explorer) => void | Promise<void>;
    /** Three numbers were typed: open Add › Coordinate with them. Absent where none can be placed. */
    onCoordinate?: ((entry: string) => void) | undefined;
    onPractice?: (() => void) | undefined;
    /** The picker of one internal system, shown while inside the anatomy. */
    systemPicker?: Snippet;
    /** The shown atlas and level, for the region table in About this data; none of a T1's estimates. */
    table: (() => RegionTableScope) | null;
  }

  let {
    lang,
    phone = false,
    template,
    scan,
    nextbrain = false,
    query = $bindable(),
    search,
    groups,
    hiddenRegions,
    expanded,
    onExpandedChange,
    selectedId,
    atlases,
    atlas,
    inside,
    switching,
    onScope,
    onSelect,
    onReveal,
    onHide,
    onShow,
    onAtlas,
    elsewhere,
    onElsewhere,
    onCoordinate,
    onPractice,
    systemPicker,
    table,
  }: Props = $props();

  const copy = $derived(t(lang, 'navigator'));
  const searching = $derived(query.trim().length > 0);
  const scope = $derived(inside ? 'system' : 'whole');

  let explorer: HTMLElement;
  // In a short rail the tree reuses the results' scroller. When clearing the
  // field unpins it, keep the focused input in view for the next query.
  $effect(() => {
    if (!searching && explorer.querySelector('.search-box:focus-within')) explorer.scrollTop = 0;
  });

  // The pinned field, its ground and the line of other tabs cover the top of the scroller: what
  // scrolls into view (the armed result) must stop below them, at any text size.
  function measurePinned() {
    const height = (part: string) => explorer.querySelector<HTMLElement>(part)!.offsetHeight;
    explorer.style.setProperty('--field-height', `${height('.search-box')}px`);
    explorer.style.setProperty('--tabs-height', `${height('.search-under')}px`);
  }
  $effect(() => {
    const observer = new ResizeObserver(measurePinned);
    for (const part of explorer.querySelectorAll('.search-box, .search-under')) {
      observer.observe(part);
    }
    return () => observer.disconnect();
  });
  // The line comes and goes with the words, and the first result is scrolled to in the same turn.
  $effect(() => {
    void query;
    measurePinned();
  });

  function downloadTable(scope: RegionTableScope) {
    downloadText(regionTableCsv(scope), regionTableFilename(scope), 'text/csv;charset=utf-8');
    announce(copy.tableDownloaded);
  }

  let finder: ReturnType<typeof AnatomySearch>;
  let tree: ReturnType<typeof AnatomyTree>;

  /** Focuses the field and selects its text (the `/` key). */
  export const focusSearch = () => finder.focusSearch();

  /** A group chosen from the results: the tree comes back with it open. */
  async function openGroup(key: string) {
    query = '';
    if (!expanded.has(key)) onExpandedChange(new Set([...expanded, key]));
    // The tree and the group's regions are on the page once this is drawn.
    await tick();
    tree.focusGroup(key);
  }

  /**
   * Up and Down from outside the list: the next row of the tree, or while searching the field, where
   * the armed result is announced.
   */
  export function moveFocus(step: 1 | -1) {
    if (searching) finder.focusSearch({ select: false });
    else tree.moveFocus(step);
  }
</script>

<div class="explorer scroll-fade" bind:this={explorer} data-searching={searching || undefined}>
  <h2 class="visually-hidden">{copy.title}</h2>
  <AnatomySearch
    bind:this={finder}
    bind:query
    {lang}
    {search}
    {groups}
    {selectedId}
    {atlases}
    {atlas}
    {onSelect}
    {onReveal}
    onGroup={openGroup}
    {onAtlas}
    {elsewhere}
    {onElsewhere}
    {onCoordinate}
  />
  <div class="browse" hidden={searching}>
    <div class="tree-head">
      <TreeHeader {lang} {groups} {expanded} {onExpandedChange} {onPractice}>
        <ChoiceGroup
          class="tree-scope"
          label={copy.scope}
          options={[
            { value: 'whole', label: copy.scopeWhole },
            { value: 'system', label: copy.scopeSystem },
          ]}
          ariaDisabled={switching}
          bind:value={() => scope, () => onScope()}
        />
      </TreeHeader>
      {#if inside}{@render systemPicker?.()}{/if}
      <p class="scope-note" class:visually-hidden={!inside || !phone} role="status">
        {inside ? t(lang, 'display').cortexHidden : ''}
      </p>
    </div>
    <div class="tree-pane scroll-fade">
      <AnatomyTree
        bind:this={tree}
        {lang}
        {groups}
        {hiddenRegions}
        {expanded}
        {onExpandedChange}
        {selectedId}
        {onSelect}
        {onReveal}
        {onHide}
        {onShow}
      />
      <AboutData place="anatomy" {lang} host="list" {template} {scan}>
        {#if nextbrain}<p class="note">{scanCopy(lang).about.nextbrain}</p>{/if}
        {#if table}
          {@const read = table}
          <button type="button" class="table-download" onclick={() => downloadTable(read())}>
            {copy.downloadTable}
          </button>
        {/if}
      </AboutData>
    </div>
  </div>
</div>

<style>
  @layer features {
    /*
     * The panel gives this its height. Browsing: the field and scope stay put and the tree scrolls.
     * It is its own containing block, or the results' hidden text would lengthen the page.
     */
    .explorer {
      position: relative;
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      overflow: hidden;
    }
    /* Searching: results and notes scroll under the pinned field. */
    .explorer[data-searching] {
      display: block;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-gutter: stable;
      --field-gap: var(--space-3);
      --pinned-height: calc(var(--field-height, 0px) + 2 * var(--field-gap));
      scroll-padding-block-start: calc(var(--pinned-height) + var(--tabs-height, 0px));
    }
    /*
     * The field is the head of the panel: on the inset, with a ground behind it
     * that runs edge to edge so results scroll under it, not through it.
     */
    .explorer :global(.search-box) {
      position: sticky;
      top: var(--space-3);
      z-index: 2;
      flex: none;
      margin: var(--space-3) var(--panel-inset) var(--space-2);
      width: auto;
    }
    /* It stops at the field while browsing, clear of the focus rings on the scope's row below. */
    .explorer :global(.search-box)::before {
      content: '';
      position: absolute;
      z-index: -1;
      inset: calc(-1 * var(--space-3)) calc(-1 * var(--panel-inset)) 0;
      background: var(--surface-base);
    }
    /* Results start below the ground, which reaches this far under the field. */
    .explorer[data-searching] :global(.search-box) {
      top: var(--field-gap);
      margin-block: var(--field-gap);
    }
    .explorer[data-searching] :global(.search-box)::before {
      inset-block: calc(-1 * var(--field-gap));
      border-bottom: 1px solid var(--border-subtle);
    }
    /* The other tabs' line stays under the field, on the same ground, and takes over its rule. */
    .explorer[data-searching] :global(.search-under) {
      position: sticky;
      top: var(--pinned-height);
      z-index: 2;
      background: var(--surface-base);
    }
    .explorer[data-searching] :global(.search-under:has(.other-tabs, .none-here)) {
      padding: 0 var(--panel-inset) var(--space-2);
      border-bottom: 1px solid var(--border-subtle);
    }
    .explorer[data-searching]
      :global(.search-box:has(+ .search-under > :is(.other-tabs, .none-here)))::before {
      border-bottom-width: 0;
    }
    .explorer :global(.search-shortcut) {
      right: 6px;
      padding: 0 6px;
    }
    /* A result is a row like the tree's: edge to edge, names on the inset. */
    .explorer :global(.search-option) {
      min-height: var(--row-height);
      padding: var(--space-2) var(--panel-inset);
      font-size: var(--text-ui);
      color: var(--text-primary);
      cursor: pointer;
    }
    /* Another structure set's matches: a caption ruled off from those above, as the tree's sections. */
    .explorer :global(.search-group-heading) {
      margin-top: var(--space-2);
      padding: var(--space-4) var(--panel-inset) var(--space-1);
      border-top: 1px solid var(--border-subtle);
      overflow-wrap: anywhere;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
      font-weight: 600;
    }
    .explorer :global(.search-list > [role='group']:first-child .search-group-heading) {
      margin-top: 0;
      padding-top: 0;
      border-top: 0;
    }
    .explorer :global(.search-option:has(.result[data-selected])) {
      background: var(--accent-wash);
      color: var(--accent);
    }
    .explorer :global(.search-option[aria-disabled='true']) {
      cursor: default;
    }
    @media (hover: hover) and (pointer: fine) {
      .explorer
        :global(.search-option:hover:not([aria-disabled='true'], :has(.result[data-selected]))) {
        background: var(--surface-hover);
      }
    }
    /* A pointer press tints a result at once, as the tree's rows. */
    .explorer :global(.search-option) {
      transition: background-color var(--ui-transition) var(--ease-ui);
    }
    .explorer
      :global(
        .search-option:active:not(
            [aria-disabled='true'],
            :focus-visible,
            :has(.result[data-selected])
          )
      ) {
      background: var(--surface-pressed);
      transition-duration: 0s;
    }
    .browse {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
    }
    .browse[hidden] {
      display: none;
    }
    /* The scope and the one command over the tree, ruled off from it. */
    .tree-head {
      display: flex;
      flex: none;
      flex-direction: column;
      gap: var(--space-2);
      padding: 0 var(--panel-inset) var(--space-3);
      border-bottom: 1px solid var(--border-subtle);
      background: var(--surface-base);
    }
    .scope-note {
      margin: 0;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .tree-pane {
      position: relative;
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-gutter: stable;
      padding-bottom: var(--space-3);
    }
    /* A text link, as the methods link under it. */
    .note {
      margin: var(--space-2) 0 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .table-download {
      display: block;
      height: auto;
      min-height: 24px;
      margin-top: var(--space-2);
      padding: 0;
      border: 0;
      background: none;
      color: var(--accent);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      text-align: left;
    }
    @media (hover: hover) and (pointer: fine) {
      .table-download:hover {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (pointer: coarse) {
      .table-download {
        min-height: 44px;
      }
    }
    /* On a phone the line can take two rows of 44 px: a short panel lets it scroll with the results. */
    @container anatomy-list (max-height: 18rem) {
      .explorer[data-searching] {
        scroll-padding-block-start: var(--pinned-height);
      }
      .explorer[data-searching] :global(.search-under) {
        position: static;
      }
      .explorer[data-searching] :global(.search-under:has(.other-tabs, .none-here)) {
        border-bottom: 0;
      }
      .explorer[data-searching]
        :global(.search-box:has(+ .search-under > :is(.other-tabs, .none-here)))::before {
        border-bottom-width: 1px;
      }
    }
    /* A short panel cannot pin the field and scope and still show a tree row. */
    @container anatomy-list (max-height: 12rem) {
      /* Keep the focus outline clear while making room for a wrapped result. */
      .explorer[data-searching] {
        --field-gap: 6px;
      }
      .explorer:not([data-searching]) {
        display: block;
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-gutter: stable;
      }
      .explorer:not([data-searching]) :global(.search-box) {
        position: relative;
        top: auto;
      }
      .tree-pane {
        overflow: visible;
      }
      .tree-pane :global(.row[aria-expanded='true']) {
        position: relative;
        top: auto;
      }
    }
    /* Browse scope: 13px at its words' widths so Expand all fits beside it. */
    .tree-head :global(.tree-scope) {
      flex: none;
      max-width: 100%;
    }
    .tree-head :global(.tree-scope [role='radio']) {
      height: auto;
      min-height: calc(var(--control-height) - 4px);
      padding-inline: var(--space-2);
      font-size: var(--text-caption);
      white-space: normal;
      overflow-wrap: anywhere;
    }
    @media (pointer: coarse) {
      .tree-head :global(.tree-scope [role='radio']) {
        min-height: 44px;
      }
    }
    /* The rule under the head, and under the field while searching, appears once the list has scrolled 8px (elements.css). */
    @supports (animation-timeline: scroll()) {
      .browse {
        timeline-scope: --tree-scroll;
      }
      .tree-pane {
        scroll-timeline: --tree-scroll block;
      }
      .tree-head,
      .explorer[data-searching] :global(.search-under:has(.other-tabs, .none-here)),
      .explorer[data-searching] :global(.search-box)::before {
        border-bottom-color: transparent;
        animation: scroll-rule linear both;
        animation-range: 0 8px;
      }
      .tree-head {
        animation-timeline: --tree-scroll;
      }
      .explorer[data-searching] :global(.search-under:has(.other-tabs, .none-here)),
      .explorer[data-searching] :global(.search-box)::before {
        animation-timeline: scroll(nearest block);
      }
    }
  }
</style>
