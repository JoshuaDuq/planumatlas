<!--
  The Circuits tab's list (viewer/ui/panels/circuits.js:150-165, 328-335, index.html:309-312): the
  search, maps and guided circuits, and the list's scope. Each row is a Tab stop, and the arrow keys
  move between the field and the rows.
  - the open circuit is `aria-current="true"`: a row opens a lesson, it does not toggle
    (deviations/x3-current-circuit.md);
  - the labelled list is a real group of `ul` (deviations/x3-list-structure.md);
  - while a run is in flight a row stays focusable and refuses (deviations/x3-busy-keeps-focus.md).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { bridgeText, circuitsMatching, type Elsewhere } from '../../lib/core/elsewhere.ts';
  import { t, templateCopy } from '../../lib/core/i18n/index.ts';
  import { registerCurrentItem } from '../../lib/core/workspace.ts';
  import type { Explorer } from '../../lib/types/index.ts';
  import { createDebouncedAnnouncer } from '../../lib/ui/announcer.svelte.ts';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import { listNav } from '../../lib/ui/list-nav.ts';
  import QueryMatch from '../../lib/ui/QueryMatch.svelte';
  import { maintainSearchScroll } from '../../lib/ui/search-scroll.svelte.ts';
  import SearchBridge from '../../lib/ui/SearchBridge.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import type { CircuitExplorer } from './circuits-explorer.svelte.ts';
  import { landmarkTotal } from './circuits-view.ts';
  import AboutData from '../info/AboutData.svelte';

  let {
    model,
    showShortcut,
    elsewhere,
    onElsewhere,
  }: {
    model: CircuitExplorer;
    showShortcut: boolean;
    elsewhere: (query: string) => Elsewhere[];
    onElsewhere: (mode: Explorer, query: string) => void | Promise<void>;
  } = $props();
  const map = $derived(model.map);
  const bodyMap = $derived(model.bodyMap);
  const languageNetwork = $derived(model.languageNetwork);
  const mapsOffered = $derived(
    Number(map.available) + Number(bodyMap.available) + Number(languageNetwork.available),
  );

  const uid = $props.id();
  const lang = $derived(model.lang);
  const copy = $derived(t(lang, 'circuits'));
  const navigator = $derived(t(lang, 'navigator'));
  const maps = $derived(t(lang, 'visualField'));
  const body = $derived(t(lang, 'bodyMap'));
  const language = $derived(t(lang, 'languageNetwork'));
  let query = $state('');
  const words = $derived(query.trim());
  export const searchQuery = () => words;
  const circuits = $derived(
    words
      ? circuitsMatching(model.circuits, words, lang)
      : model.circuits.map((circuit) => ({ circuit, match: null })),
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
      rows: '.circuit-choice, .search-bridge',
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
    announcer.say(
      untrack(() =>
        [copy.searchCount(shown), ...others.map((other) => bridgeText(lang, other, words))].join(
          '. ',
        ),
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
    clearLabel={navigator.clearSearch}
    {showShortcut}
    controls="{uid}-list"
    onquery={search}
  />
</div>

<div class="browser scroll-fade" hidden={!model.exploring} bind:this={scroller}>
  <div id="{uid}-list" role="group" aria-label={copy.heading} bind:this={listElement}>
    <!-- The maps come first: below 45 circuits a reader would not find them. -->
    {#if !words && mapsOffered}
      <div class="group" role="group" aria-labelledby="{uid}-maps">
        <h3 id="{uid}-maps" class="group-heading">{maps.maps}</h3>
        <ul class="rows" role="list">
          {#if map.available}
            <li>
              <button
                type="button"
                class="circuit-choice"
                data-map="visual-field"
                aria-current={map.open ? 'true' : undefined}
                aria-disabled={model.busy ? 'true' : undefined}
                data-selected={String(map.open)}
                onclick={() => void model.openMap()}
              >
                <span class="text">
                  <span class="row-name">{maps.name}</span>
                  <span class="route">{maps.summary}</span>
                </span>
                <span class="chevron" aria-hidden="true"></span>
              </button>
            </li>
          {/if}
          {#if bodyMap.available}
            <li>
              <button
                type="button"
                class="circuit-choice"
                data-map="body-map"
                aria-current={bodyMap.open ? 'true' : undefined}
                aria-disabled={model.busy ? 'true' : undefined}
                data-selected={String(bodyMap.open)}
                onclick={() => void model.openBodyMap()}
              >
                <span class="text">
                  <span class="row-name">{body.name}</span>
                  <span class="route">{body.summary}</span>
                </span>
                <span class="chevron" aria-hidden="true"></span>
              </button>
            </li>
          {/if}
          {#if languageNetwork.available}
            <li>
              <button
                type="button"
                class="circuit-choice"
                data-map="language-network"
                aria-current={languageNetwork.open ? 'true' : undefined}
                aria-disabled={model.busy ? 'true' : undefined}
                data-selected={String(languageNetwork.open)}
                onclick={() => void model.openLanguageNetwork()}
              >
                <span class="text">
                  <span class="row-name">{language.name}</span>
                  <span class="route">{language.summary}</span>
                </span>
                <span class="chevron" aria-hidden="true"></span>
              </button>
            </li>
          {/if}
        </ul>
      </div>
    {/if}
    {#if circuits.length}
      <div class="group" role="group" aria-labelledby="{uid}-guided">
        <h3 id="{uid}-guided" class="group-heading group-heading-counts">
          <span>{maps.guided}</span>
          <span class="column-head" aria-hidden="true">{copy.landmarks}</span>
        </h3>
        <ul class="rows" role="list">
          {#each circuits as { circuit, match } (circuit.id)}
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
                <span class="text guided-text">
                  <span class="row-name">
                    {#if match === 'name'}
                      <QueryMatch text={circuit.name[lang]} query={words} />
                    {:else}
                      {circuit.name[lang]}
                    {/if}
                  </span>
                  {#if typeof match === 'number'}
                    <span class="landmark-match">
                      {copy.landmark}
                      {match + 1} · <QueryMatch
                        text={circuit.steps[match]!.name[lang]}
                        query={words}
                      />
                    </span>
                  {/if}
                  <span class="route" class:matched={match === 'route'}>
                    {#if match === 'route'}
                      <QueryMatch text={circuit.route[lang]} query={words} />
                    {:else}
                      {circuit.route[lang]}
                    {/if}
                  </span>
                </span>
                <span class="group-count" aria-hidden="true">{circuit.steps.length}</span>
                <span class="visually-hidden">, {copy.landmarkCount(circuit.steps.length)}</span>
                <span class="chevron" aria-hidden="true"></span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {:else if words}
      <EmptyState title={navigator.noMatch(words)} message={copy.noResults} />
    {/if}
    {#each others as other (other.mode)}
      <SearchBridge
        text={bridgeText(lang, other, words)}
        onclick={() => onElsewhere(other.mode, words)}
      />
    {/each}
  </div>
  {#if !words}
    <p class="scope-note">
      {copy.coverage(model.circuits.length, landmarkTotal(model.circuits))}{mapsOffered
        ? `, ${maps.mapCount(mapsOffered)}`
        : ''}{model.unavailable
        ? `. ${templateCopy(lang).circuitsElsewhere(model.unavailable)}`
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
    .group-heading {
      margin: 0;
      padding: var(--space-4) var(--panel-inset) var(--space-1);
      border-top: 1px solid var(--border-subtle);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      font-weight: 600;
      line-height: var(--lh-caption);
    }
    .group-heading-counts {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-3);
      padding-inline-end: calc(var(--panel-inset) + var(--space-5));
    }
    .column-head {
      flex: none;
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
      padding: var(--space-2) var(--panel-inset);
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 400;
      line-height: var(--lh-ui);
      text-align: left;
      transition: background-color var(--ui-transition) var(--ease-ui);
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
    /* The route under the name says what the lesson walks through before it is opened. */
    .text {
      display: grid;
      flex: 1;
      min-width: 0;
    }
    .row-name {
      overflow-wrap: anywhere;
      text-wrap: pretty;
      font-weight: 500;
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
    /* Never truncate the words that made a route a search result. */
    .guided-text .route:not(.matched) {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      text-wrap: wrap;
    }
    .circuit-choice[data-selected='true'] .row-name {
      font-weight: 600;
    }
    .circuit-choice[data-selected='true'] .route {
      color: inherit;
    }
    /* Counts stay on the same edge as their column heading, including on hover and focus. */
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
    /* Keep the chevron's gutter even when it is quiet, so it never takes the count's place. */
    @media (hover: hover) and (pointer: fine) {
      .chevron {
        opacity: 0;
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
