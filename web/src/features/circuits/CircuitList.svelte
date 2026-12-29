<!--
  The Circuits tab's list: the
  search, maps, guided circuits by group, and the list's scope. Each row is a Tab stop, and the arrow keys
  move between the field and the rows.
  - the open circuit is `aria-current="true"`: a row opens a lesson, it does not toggle;
  - the labelled list is a real group of `ul`;
  - while a run is in flight a row stays focusable and refuses.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { bridgeText, circuitsMatching, type Elsewhere } from '../../lib/core/elsewhere.ts';
  import { elsewhereCopy, t } from '../../lib/core/i18n/index.ts';
  import { registerCurrentItem } from '../../lib/core/workspace.ts';
  import type { Explorer } from '../../lib/types/index.ts';
  import { createDebouncedAnnouncer } from '../../lib/ui/announcer.svelte.ts';
  import { listNav } from '../../lib/ui/list-nav.ts';
  import QueryMatch from '../../lib/ui/QueryMatch.svelte';
  import { maintainSearchScroll } from '../../lib/ui/search-scroll.svelte.ts';
  import OtherTabs from '../../lib/ui/OtherTabs.svelte';
  import SearchAlternatives from '../../lib/ui/SearchAlternatives.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import type { CircuitExplorer } from './circuits-explorer.svelte.ts';
  import { circuitMaps } from './circuit-maps.ts';
  import { landmarkTotal } from './circuits-view.ts';
  import AboutData from '../info/AboutData.svelte';

  let {
    model,
    elsewhere,
    onElsewhere,
  }: {
    model: CircuitExplorer;
    elsewhere: (query: string) => Elsewhere[];
    onElsewhere: (mode: Explorer, query: string) => void | Promise<void>;
  } = $props();
  const uid = $props.id();
  const lang = $derived(model.lang);
  const copy = $derived(t(lang, 'circuits'));
  const navigator = $derived(t(lang, 'navigator'));
  const maps = $derived(t(lang, 'visualField'));
  let query = $state('');
  const words = $derived(query.trim());
  export const searchQuery = () => words;
  const mapRows = $derived(circuitMaps(model, words));
  const mapsOffered = $derived(mapRows.length);
  const circuits = $derived(
    words
      ? circuitsMatching(model.circuits, model.groups, words, lang)
      : model.circuits.map((circuit) => ({ circuit, match: null })),
  );
  const groups = $derived(
    model.groups
      .map((group) => ({
        group,
        rows: circuits.filter(({ circuit }) => circuit.group === group.id),
      }))
      .filter(({ rows }) => rows.length),
  );
  const count = $derived(circuits.length);
  const others = $derived(elsewhere(words));
  let input = $state<HTMLInputElement | null>(null);
  let listElement = $state<HTMLElement | null>(null);
  let scroller = $state<HTMLElement | null>(null);
  maintainSearchScroll(
    () => words,
    () => scroller,
  );

  $effect(() => {
    if (!input || !listElement) return;
    const navigation = listNav(listElement, {
      field: input,
      rows: '.circuit-choice',
    });
    return () => navigation.destroy();
  });
  $effect(() =>
    registerCurrentItem(
      () => listElement?.querySelector<HTMLElement>('[aria-current="true"]') ?? null,
    ),
  );

  const announcer = createDebouncedAnnouncer();
  $effect(() => () => announcer.dispose());
  $effect(() => {
    if (!model.exploring || !words) {
      announcer.reset();
      return;
    }
    const shown = count;
    const shownMaps = mapsOffered;
    announcer.say(
      untrack(() =>
        [
          copy.searchCount(shown, shownMaps),
          ...others.map((other) => bridgeText(lang, other, words)),
        ].join('. '),
      ),
    );
  });

  /** A repeated search from another tab also returns to the first match. */
  export function search(value: string) {
    if (scroller && query === value) scroller.scrollTop = 0;
    query = value;
    // In short panels the surrounding mode scrolls the search and results together.
    scroller?.parentElement?.scrollTo({ top: 0 });
  }

  /** The location bar's search and the `/` key both put the field in focus. */
  export function focusSearch() {
    input?.focus();
    input?.select();
  }
</script>

<div class="head" hidden={!model.exploring}>
  <h2 class="visually-hidden">{t(lang, 'workspace').modes.circuits}</h2>
  <SearchField
    bind:input
    {query}
    label={copy.search}
    inside
    clearLabel={navigator.clearSearch}
    showShortcut
    controls="{uid}-list"
    onquery={search}
  />
  <OtherTabs {lang} {others} onchoose={(mode) => onElsewhere(mode, words)} />
</div>

<div class="browser scroll-fade" hidden={!model.exploring} bind:this={scroller}>
  <div id="{uid}-list" role="group" aria-label={copy.heading} bind:this={listElement}>
    <!-- Keep maps above the guided routes, including during search. -->
    {#if mapsOffered}
      <div class="group" role="group" aria-labelledby="{uid}-maps">
        <h3 id="{uid}-maps" class="group-heading">{maps.maps}</h3>
        <ul class="rows" role="list">
          {#each mapRows as { id, control, open, label, match } (id)}
            <li>
              <button
                type="button"
                class="circuit-choice"
                data-map={id}
                aria-current={control.open ? 'true' : undefined}
                aria-disabled={model.busy ? 'true' : undefined}
                data-selected={String(control.open)}
                onclick={() => void open()}
              >
                <span class="text">
                  <span class="row-name"><QueryMatch text={label.name} query={words} /></span>
                  {#if match}
                    <span class="landmark-match"><QueryMatch text={match} query={words} /></span>
                  {/if}
                  <span class="route"><QueryMatch text={label.summary} query={words} /></span>
                </span>
                <span class="chevron" aria-hidden="true"></span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    {#each groups as { group, rows }, index (group.id)}
      <div class="group" role="group" aria-labelledby="{uid}-{group.id}">
        <h3 id="{uid}-{group.id}" class="group-heading group-heading-counts">
          <span><QueryMatch text={group.name[lang]} query={words} /></span>
          {#if index === 0}
            <span class="column-head" aria-hidden="true">{copy.landmarks}</span>
          {/if}
        </h3>
        <ul class="rows" role="list">
          {#each rows as { circuit, match } (circuit.id)}
            {@const current = circuit.id === model.lesson.circuit}
            <li>
              <button
                type="button"
                class="circuit-choice"
                data-circuit={circuit.id}
                aria-current={current ? 'true' : undefined}
                aria-disabled={model.busy ? 'true' : undefined}
                data-selected={String(current)}
                onclick={() => model.openCircuit(circuit.id)}
              >
                <span class="text">
                  <span class="row-name">
                    {#if match === 'name'}
                      <QueryMatch text={circuit.name[lang]} query={words} />
                    {:else}
                      {circuit.name[lang]}
                    {/if}
                  </span>
                  {#if typeof match === 'number'}
                    <span class="landmark-match">
                      {`${copy.landmark} ${match + 1} · `}<QueryMatch
                        text={circuit.steps[match]!.name[lang]}
                        query={words}
                      />
                    </span>
                  {/if}
                  {#if match && typeof match === 'object'}
                    <span class="landmark-match">
                      {`${t(lang, 'clinical').searchSource.keyword} · `}<QueryMatch
                        text={match.alias}
                        query={words}
                      />
                    </span>
                  {/if}
                  <!-- The lesson opens on its route: a row carries it only as the reason it matched. -->
                  {#if match === 'route'}
                    <span class="route">
                      <QueryMatch text={circuit.route[lang]} query={words} />
                    </span>
                  {/if}
                </span>
                <span class="group-count" aria-hidden="true">{circuit.steps.length}</span>
                <span class="visually-hidden">, {copy.landmarkCount(circuit.steps.length)}</span>
                <span class="chevron" aria-hidden="true"></span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {/each}
    <SearchAlternatives
      {lang}
      mode="circuits"
      query={words}
      {others}
      noResults={words && !circuits.length && !mapsOffered ? copy.noResults : undefined}
    />
  </div>
  {#if !words}
    <p class="scope-note">
      {copy.coverage(model.circuits.length, landmarkTotal(model.circuits))}{mapsOffered
        ? `, ${maps.mapCount(mapsOffered)}`
        : ''}{model.unavailable
        ? `. ${elsewhereCopy(lang).circuitsElsewhere(model.unavailable)}`
        : ''}
    </p>
    <AboutData place="circuits" {lang} host="list" />
  {/if}
</div>

<style>
  @layer features {
    .head {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-3) var(--panel-inset);
      border-bottom: 1px solid var(--border-subtle);
      background: var(--surface-base);
    }
    .rows {
      margin: 0;
      padding: 0 0 var(--space-2);
      list-style: none;
    }
    /* Stays in view while its rows scroll under it, as the other lists' headings. */
    .group-heading {
      position: sticky;
      top: -1px;
      z-index: 1;
      margin: 0;
      padding: var(--space-4) var(--panel-inset) var(--space-1);
      border-top: 1px solid var(--border-subtle);
      background: var(--surface-base);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      font-weight: 600;
      line-height: var(--lh-caption);
    }
    .group-heading-counts {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      column-gap: var(--space-3);
    }
    .column-head {
      flex: none;
      /* Where touch keeps the chevron in the row, the head ends before its slot and gap. */
      margin-right: var(--space-5);
      color: var(--text-tertiary);
      font-weight: 400;
      white-space: nowrap;
    }
    .group:first-child > .group-heading {
      padding-top: var(--space-3);
      border-top: 0;
    }
    .circuit-choice {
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
    .circuit-choice:has(.route, .landmark-match) {
      padding-block: var(--space-2);
    }
    .circuit-choice:focus-visible {
      outline-offset: -2px;
    }
    .circuit-choice[data-selected='true'] {
      background: var(--accent-wash);
      color: var(--accent);
      font-weight: 600;
    }
    .circuit-choice[aria-disabled='true'] {
      color: var(--text-tertiary);
      cursor: default;
    }
    .text {
      display: grid;
      flex: 1;
      min-width: 0;
    }
    .row-name {
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }
    .landmark-match,
    .route {
      color: var(--text-secondary);
      overflow-wrap: anywhere;
      font-size: var(--text-caption);
      font-weight: 400;
      line-height: var(--lh-caption);
      text-wrap: pretty;
    }
    .circuit-choice[data-selected='true'] .row-name {
      font-weight: 600;
    }
    .circuit-choice[data-selected='true'] .route {
      color: inherit;
    }
    .group-count {
      flex: none;
      align-self: flex-start;
      min-width: 2ch;
      margin-top: calc((var(--lh-ui) - var(--lh-caption)) / 2);
      margin-left: auto;
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      font-weight: 400;
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      text-align: right;
      white-space: nowrap;
    }
    .circuit-choice[data-selected='true'] .group-count {
      color: inherit;
    }
    .circuit-choice[aria-current='true'] .chevron {
      color: inherit;
    }
    /* As the Functions rows: a count keeps the data edge and gives its place to the chevron. */
    @media (hover: hover) and (pointer: fine) {
      .chevron {
        opacity: 0;
      }
      .column-head {
        margin-right: 0;
      }
      .group-count ~ .chevron {
        position: absolute;
        top: 50%;
        right: var(--panel-inset);
        margin-top: -3px;
      }
      .circuit-choice:is(:hover, :focus-visible, [aria-current='true']) .group-count {
        visibility: hidden;
      }
      .circuit-choice:hover:not([data-selected='true'], [aria-disabled='true']) {
        background: var(--surface-hover);
      }
      .circuit-choice:hover .chevron {
        opacity: 1;
        transition: opacity var(--ui-transition) var(--ease-ui);
      }
      .circuit-choice:focus-visible .chevron,
      .circuit-choice[aria-current='true'] .chevron {
        opacity: 1;
      }
    }
    /* After the hover rule, which shares its weight: a pointer press tints the row at once. */
    .circuit-choice:active:not([data-selected='true'], [aria-disabled='true'], :focus-visible) {
      background: var(--surface-pressed);
      transition-duration: 0s;
    }
    @media (pointer: coarse) {
      .circuit-choice {
        min-height: 44px;
      }
    }
    /* A short panel scrolls its field and headings away with the rows. */
    @container explorer-list (max-height: 12rem) {
      .group-heading {
        position: static;
      }
      .circuit-choice {
        scroll-margin-block-start: 0;
      }
    }
    /* A list's scope: one tertiary line at its foot. */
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
      .circuit-choice[data-selected='true'] {
        outline: 2px solid Highlight;
        outline-offset: -2px;
      }
    }
  }
</style>
