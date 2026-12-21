<!--
  The Tracts panel (native-ui.js, DOM half): a search that filters the tract list and offers the
  other tabs that find the same words (U1), one key per side or segment, the display settings, the notes on the data and the MRI command. The engine
  half is `engine.tracts` (F2 contract); everything below the search is disabled while the
  reference dataset or a bundle downloads.

  Status and failure are two elements: a polite status that is never rewritten with the same
  words, and an alert that is mounted when a load fails (deviations/t1-status-and-alert.md).
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { SCAN_ANATOMY } from '../../lib/core/assets/local-anatomy.ts';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import { tractCatalog } from '../../lib/core/diffusion/catalogs.ts';
  import { tractEnds } from '../../lib/core/diffusion/ends.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { diffusionErrorCode } from '../../lib/core/diffusion/validation.ts';
  import { createBusyRunner } from '../../lib/core/async/latest.ts';
  import { decimal, grouped, percent, withUnit } from '../../lib/core/format.ts';
  import { diffusionError } from '../../lib/core/i18n/diffusion.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import {
    LENGTHS_CSV_FILENAME,
    LENGTHS_CSV_TYPE,
    MINIMUM_LENGTH,
    buildLengthsCsv,
    foldForSearch,
    settingsReadout,
    tractGroups,
    tractRows,
    tractsMatching,
  } from '../../lib/core/tracts.ts';
  import type { TractRow as TractRowData } from '../../lib/core/tracts.ts';
  import type { Engine, TractBundle as LoadedBundle } from '../../lib/engine/api.ts';
  import { bridgeText, noMatchText, type Elsewhere } from '../../lib/core/elsewhere.ts';
  import type { Explorer, Language, Manifest } from '../../lib/types/index.ts';
  import { ASSET_BASE } from '../../../build/site.ts';
  import AboutData from '../info/AboutData.svelte';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';
  import RangeField from '../../lib/ui/RangeField.svelte';
  import OtherTabs from '../../lib/ui/OtherTabs.svelte';
  import SearchAlternatives from '../../lib/ui/SearchAlternatives.svelte';
  import StatusLine from '../../lib/ui/StatusLine.svelte';
  import { announce, createDebouncedAnnouncer } from '../../lib/ui/announcer.svelte.ts';
  import { downloadText } from '../../lib/ui/download.ts';
  import { listNav } from '../../lib/ui/list-nav.ts';
  import TractMetrics from './TractMetrics.svelte';
  import TractRow from './TractRow.svelte';

  let {
    engine,
    manifest,
    anatomy,
    lang,
    active,
    listVisible = true,
    cortexOpacity,
    onCortexOpacity,
    keep,
    onKeep,
    minimum = $bindable(MINIMUM_LENGTH.min),
    onOpenMri,
    openTract = null,
    onOpenTract,
    elsewhere,
    onElsewhere,
    onTick,
  }: {
    engine: Pick<Engine, 'tracts' | 'on'>;
    manifest?: Manifest;
    /** The anatomy on screen; its own tracts overlay it, any other shows CDMD's as a reference. */
    anatomy: string;
    lang: Language;
    /** The Tracts tab is the one open. The first opening loads the reference dataset. */
    active: boolean;
    /** A region detail can cover the list while Tracts remains the active tab. */
    listVisible?: boolean;
    /** The global cortex opacity, which the opacity slider sets on the tracts' own anatomy. */
    cortexOpacity: number;
    onCortexOpacity: (value: number) => void;
    /** The ticked bundles stay drawn on the other tabs (the tracts' own anatomy only). */
    keep: boolean;
    onKeep: (keep: boolean) => void;
    /** The length filter in millimetres, as last applied. */
    minimum?: number;
    onOpenMri: (event: MouseEvent) => void;
    /** The tract whose profile is open, and its opener; absent for a reference without profiles. */
    openTract?: string | null;
    onOpenTract?: (key: string) => void;
    /** The other tabs that find the same words. */
    elsewhere: (query: string) => Elsewhere[];
    /** Carries the words to another tab. */
    onElsewhere: (mode: Explorer, query: string) => void | Promise<void>;
    /** A key ticked or cleared: the reader's next action, which a standing notice lasts until. */
    onTick: () => void;
  } = $props();

  const tracts = $derived(engine.tracts);
  const catalog = $derived(tractCatalog(anatomy));
  const matching = $derived(anatomy === catalog.anatomy);
  const ends = $derived(matching && onOpenTract && manifest ? tractEnds(catalog) : null);
  let Finder = $state<typeof import('./EndpointFinder.svelte').default>();
  let finderOpen = $state(false);
  let instant = $state(false);
  async function findTracts(event: MouseEvent) {
    instant = isKeyboardActivation(event);
    Finder ??= (await import('./EndpointFinder.svelte')).default;
    if (active && listVisible && !busy) finderOpen = true;
  }

  async function drawResults(ids: string[]) {
    finderOpen = false;
    await tick();
    if (!active || !listVisible || destroyed) return;
    onTick();
    search('');
    await showTracts(ids);
    if (!failure && !destroyed && active && listVisible) {
      listBody.scrollTop = 0;
      announce(text.bundlesDrawn(ids.length, catalog.bundles.length));
    }
  }
  // An averaged atlas on the template: what the tab says of it is the template's own wording.
  const averaged = $derived(matching && catalog.atlas !== undefined);
  const rows = $derived(tractRows(catalog.bundles));
  const groups = $derived(tractGroups(rows));
  const text = $derived(t(lang, 'diffusion'));
  const dataset = $derived(catalog.text[lang]);
  const link = $derived(t(lang, 'link'));

  /** The engine is not reactive: its events, and every call made here, re-read what the panel shows. */
  let ready = $state(false);
  let snapshot = $state.raw<LoadedBundle[]>([]);
  const refresh = () => {
    ready = tracts.ready;
    snapshot = tracts.snapshot();
  };
  const loaded = $derived(new Map(snapshot.map((bundle) => [bundle.catalogId, bundle])));

  let root = $state<HTMLElement>();
  let searchBox: HTMLDivElement;
  let searchInput = $state<HTMLInputElement>();
  let retryButton = $state<HTMLButtonElement>();
  let listBody: HTMLDivElement;
  $effect(() => {
    if (!searchInput || !listBody) return;
    const control = onOpenTract ? '.drill' : '.part:first-child input';
    return listNav(listBody, {
      field: searchInput,
      rows: `.bundle:not([hidden]) ${control}:enabled`,
    }).destroy;
  });
  let revealQuery = false;
  let browseTop = 0;
  let panelTop = 0;
  let query = $state('');
  export const searchQuery = () => query.trim();
  let busy = $state(false);
  let failure = $state<{ error: unknown } | null>(null);
  let failedLoad = $state<(() => Promise<unknown>) | null>(null);
  /** Keys asked for whose bundle is still downloading. */
  const pending = new SvelteSet<string>();
  let outlineOpacity = $state<number | null>(null);
  let minimumDraft = $state<number | null>(null);
  let settingsOpen = $state(false);

  const errorCode = $derived(failure && diffusionErrorCode(failure.error));
  const updated = $derived(errorCode === 'asset-updated');
  const showRetry = $derived((failedLoad !== null || updated) && !busy);
  const statusText = $derived(failure ? '' : busy ? text.loading : ready ? text.ready : '');

  const opacity = $derived(
    matching ? cortexOpacity : (outlineOpacity ?? catalog.brain_outline?.opacity ?? 0),
  );
  const shownMinimum = $derived(minimumDraft ?? minimum);

  const needle = $derived(foldForSearch(query.trim(), lang));
  const kept = $derived(new Set(tractsMatching(rows, query, lang).map((row) => row.key)));
  const others = $derived(elsewhere(query));
  const bundlesKept = (list: readonly TractRowData[]) =>
    list.reduce((count, row) => count + (kept.has(row.key) ? row.members.length : 0), 0);
  const matches = $derived(bundlesKept(rows));
  const noMatch = $derived(noMatchText(lang, 'diffusion', others, query.trim()));
  const noMatchHint = $derived(text.noMatchHint(catalog.bundles.length, catalog.name[lang]));

  const runner = createBusyRunner();
  let running: Promise<boolean> = Promise.resolve(true);
  const results = createDebouncedAnnouncer();

  $effect(() => {
    const offs = [engine.on('tractsReady', refresh), engine.on('tractsVisibility', refresh)];
    refresh();
    return () => offs.forEach((off) => off());
  });
  $effect(() => results.dispose);
  let destroyed = false;
  $effect(() => () => {
    destroyed = true;
  });

  let wasActive = false;
  $effect(() => {
    const next = active;
    untrack(() => {
      if (next === wasActive) return;
      wasActive = next;
      if (next && !tracts.ready && !runner.busy) void load(() => tracts.setActive(true));
      // Every change reaches the engine; during the first load it joins the download in flight.
      else void tracts.setActive(next).catch((error) => console.error(error));
    });
  });

  /** Whether focus could land on `element` now. */
  const takesFocus = (element: HTMLElement | undefined | null): element is HTMLElement =>
    Boolean(
      element &&
      element.isConnected &&
      element.checkVisibility() &&
      !element.matches(':disabled') &&
      !element.closest('[inert]'),
    );

  /**
   * A load disables the controls and may hide the button that was pressed. If focus fell to the page
   * by then, it goes back to what had it, else to Retry (when a failure shows it), else to the search.
   */
  function restoreFocus(previous: HTMLElement | null) {
    if (!previous || !active || !root) return;
    const current = document.activeElement;
    const stranded =
      !current || current === document.body || (current as HTMLElement).matches(':disabled');
    if (!stranded) return;
    const target = [previous, retryButton, searchInput].find(takesFocus);
    target?.focus({ preventScroll: true });
  }

  /** One load at a time; a refused one does nothing. Resolves whether the load succeeded. */
  async function load(
    action: () => Promise<void>,
    repeat?: () => Promise<unknown>,
    returnAfterRetry?: HTMLElement,
  ): Promise<boolean> {
    if (runner.busy) return false;
    const focused =
      root?.contains(document.activeElement) && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const restoreTo = focused === retryButton && returnAfterRetry ? returnAfterRetry : focused;
    running = runner.run(action, {
      onStart() {
        busy = true;
        failure = null;
        failedLoad = null;
      },
      onError(error) {
        failure = { error };
        failedLoad = repeat ?? (() => load(action));
      },
      onSettled() {
        busy = false;
        refresh();
      },
    });
    const ok = await running;
    await tick();
    restoreFocus(restoreTo);
    if (
      ok &&
      returnAfterRetry &&
      restoreTo === returnAfterRetry &&
      document.activeElement === returnAfterRetry
    ) {
      returnAfterRetry.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    return ok;
  }

  /** A synchronous engine setter; a failure is shown, not thrown at the reader. */
  function control(action: () => void) {
    failedLoad = null;
    try {
      action();
      failure = null;
    } catch (error) {
      console.error(error);
      failure = { error };
    }
    refresh();
  }

  function toggle(id: string, wanted: boolean, opener: HTMLInputElement) {
    onTick();
    if (tracts.hasBundle(id)) {
      control(() => tracts.setVisible(id, wanted));
      return;
    }
    // Only a checked key can ask for a bundle that is not loaded yet.
    void loadSide(id, opener);
  }

  let rowRequest = 0;
  $effect(() => {
    if (!active || !listVisible) rowRequest++;
  });

  function exposeRetry(opener: HTMLElement) {
    const focus = document.activeElement;
    if (!retryButton || (focus !== opener && focus !== retryButton && focus !== document.body))
      return;
    retryButton.focus({ preventScroll: true });
    retryButton.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  async function loadSide(id: string, opener: HTMLInputElement) {
    const request = ++rowRequest;
    const ok = await load(
      async () => {
        pending.add(id);
        try {
          await tracts.loadBundle(id);
        } finally {
          pending.delete(id);
        }
      },
      () => loadSide(id, opener),
      opener,
    );
    if (destroyed || !active || !listVisible || request !== rowRequest || !takesFocus(opener))
      return;
    if (ok) {
      const name = catalog.bundles.find((bundle) => bundle.id === id)!.name[lang];
      announce(text.loaded(name));
    } else exposeRetry(opener);
  }

  /** A tract's profile opens with the tract drawn, beside what is already ticked. */
  async function openRow(key: string, opener: HTMLButtonElement) {
    const request = ++rowRequest;
    const subject = anatomy;
    const stillHere = () =>
      !destroyed &&
      active &&
      listVisible &&
      subject === anatomy &&
      request === rowRequest &&
      takesFocus(opener);
    const members = rows.find((row) => row.key === key)!.members.map(({ bundle }) => bundle.id);
    const missing = members.filter((id) => !loaded.get(id)?.visible);
    if (missing.length) {
      const startedFrom = document.activeElement;
      const originalQuery = query;
      const ok = await load(
        async () => {
          for (const id of missing) pending.add(id);
          try {
            for (const id of missing) await tracts.loadBundle(id);
          } finally {
            for (const id of missing) pending.delete(id);
          }
        },
        () => openRow(key, opener),
        opener,
      );
      if (!ok) {
        if (stillHere()) exposeRetry(opener);
        return;
      }
      const focus = document.activeElement;
      if (
        query !== originalQuery ||
        (focus !== startedFrom && focus !== opener && focus !== document.body)
      )
        return;
    }
    if (!stillHere()) return;
    opener.focus({ preventScroll: true });
    onOpenTract?.(key);
  }

  /**
   * Draw exactly these bundles, as a link names them: after any load in flight, the tab's first
   * load and the missing bundles download as one, their keys shown on and busy meanwhile.
   */
  export async function showTracts(ids: readonly string[]) {
    while (runner.busy) await running;
    // Kept bundles are drawn from the other tabs too.
    if ((!active && !(keep && matching)) || destroyed) return;
    const wanted = new Set(ids);
    const missing = ids.filter((id) => !tracts.hasBundle(id));
    for (const id of missing) pending.add(id);
    await load(async () => {
      await tracts.setActive(true);
      for (const id of ids) if (!tracts.hasBundle(id)) await tracts.loadBundle(id);
      for (const bundle of tracts.snapshot()) {
        // Hiding one bundle can let an earlier hidden one go (DIFF-41).
        if (tracts.hasBundle(bundle.id)) tracts.setVisible(bundle.id, wanted.has(bundle.catalogId));
      }
    });
    for (const id of missing) pending.delete(id);
  }

  async function retry() {
    if (updated) await reloadWithoutStoredModels();
    else await failedLoad!();
  }

  /** The count, or what was not found and why; then the other tabs that find the words. */
  function say() {
    const bridges = others.map((other) => `${bridgeText(lang, other, query.trim())}.`);
    const found =
      matches === 0
        ? `${noMatch}. ${noMatchHint}`
        : `${text.matches(matches)}${bridges.length ? '.' : ''}`;
    results.say([found, ...bridges].join(' '));
  }

  function clearSearch() {
    results.reset();
    search('');
    searchInput?.focus();
  }

  function restore() {
    const initial = catalog.bundles.filter((bundle) => bundle.initial).map(({ id }) => id);
    // A default bundle hidden a while ago has been let go (DIFF-41): it downloads again first.
    if (!initial.every((id) => tracts.hasBundle(id))) {
      void showTracts(initial).then(() => {
        if (!failure && !destroyed) announce(text.restored);
      });
      return;
    }
    control(() => {
      for (const bundle of tracts.snapshot()) {
        // Hiding one bundle can let an earlier hidden one go.
        if (tracts.hasBundle(bundle.id)) tracts.setVisible(bundle.id, initial.includes(bundle.id));
      }
    });
    announce(text.restored);
  }

  function exportCsv() {
    downloadText(
      buildLengthsCsv(tracts.snapshot(), minimum),
      LENGTHS_CSV_FILENAME,
      LENGTHS_CSV_TYPE,
    );
    announce(text.exported);
  }

  /** Show the first match, or restore the unfiltered list to the reader's place. */
  function revealResult() {
    if (!revealQuery || !root || !listBody?.checkVisibility()) return;
    revealQuery = false;
    if (!query.trim()) {
      listBody.scrollTop = browseTop;
      root.scrollTop = panelTop;
      return;
    }
    const first = listBody.querySelector(
      '.group:not([hidden]) .bundle:not([hidden]), .empty-title',
    );
    if (!first) return;
    // In a short panel the whole tab scrolls. Leave the pinned input above the result.
    const pinned = getComputedStyle(searchBox).position === 'sticky';
    const scroller = getComputedStyle(root).overflowY === 'auto' ? root : listBody;
    const frame = scroller.getBoundingClientRect();
    const top = frame.top + (pinned ? searchBox.offsetHeight : 0);
    const row = first.getBoundingClientRect();
    if (row.top >= top && row.bottom <= frame.bottom) return;
    const heading = first.closest('.group')?.querySelector('h4')?.getBoundingClientRect();
    const start = heading && row.bottom - heading.top <= frame.bottom - top ? heading.top : row.top;
    scroller.scrollTop += start - top;
  }

  /** Filters by words from this field or another tab. A hidden list reveals the result when it opens. */
  export function search(words: string) {
    if (!query.trim()) {
      browseTop = listBody?.scrollTop ?? 0;
      panelTop = root?.scrollTop ?? 0;
    }
    query = words;
    revealQuery = true;
    say();
    void tick().then(revealResult);
  }

  /** Moves focus to the search field (the global `/` key). */
  export function focusSearch() {
    searchInput?.focus();
    revealResult();
  }

  const fraction = (value: number) => percent(value, lang);
  const millimetres = (value: number) => withUnit(decimal(value, 0, lang), 'mm', lang);
</script>

<div class="tracts" class:filtering={!!needle} bind:this={root} hidden={!active}>
  <div class="head">
    <h2 class="visually-hidden">{t(lang, 'workspace').modes.diffusion}</h2>
    <label class="search-label" for="native-tract-search">{text.search}</label>
    <div class="search-box" bind:this={searchBox}>
      <svg
        class="search-affordance"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
      <input
        id="native-tract-search"
        bind:this={searchInput}
        type="search"
        autocomplete="off"
        spellcheck="false"
        aria-controls="native-tract-bundles"
        value={query}
        oninput={(event) => search(event.currentTarget.value)}
        onkeydown={(event) => {
          if (!event.isComposing && event.key === 'Escape' && query !== '') {
            event.preventDefault();
            clearSearch();
          }
        }}
      />
      {#if query === ''}
        <kbd class="search-shortcut" aria-hidden="true">/</kbd>
      {:else}
        <button
          type="button"
          class="search-clear"
          aria-label={t(lang, 'navigator').clearSearch}
          onclick={clearSearch}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="m6 6 12 12M6 18 18 6" />
          </svg>
        </button>
      {/if}
    </div>
    <OtherTabs {lang} {others} onchoose={(mode) => onElsewhere(mode, query)} />
  </div>

  <div class="body" bind:this={listBody}>
    <h3 class="visually-hidden">{dataset.dataset}</h3>
    <div class="status" class:idle={failure} class:visually-hidden={ready && !busy && !failure}>
      <StatusLine text={statusText} />
    </div>
    {#if failure}
      <div class="recovery">
        {#if errorCode}
          <p class="status alert" role="alert">{diffusionError(lang, errorCode)}</p>
        {/if}
        {#if showRetry}
          <button bind:this={retryButton} type="button" class="retry" onclick={retry}>
            {updated ? t(lang, 'errors').reload : text.tryAgain}
          </button>
        {/if}
      </div>
    {/if}

    <fieldset disabled={busy || !ready}>
      <!-- Search narrows the list; the drawn bundle summary comes back when it is cleared. -->
      <TractMetrics
        rows={groups.flatMap((group) => group.rows)}
        {lang}
        {loaded}
        {text}
        hidden={Boolean(needle)}
      />
      <details class="settings" bind:open={settingsOpen}>
        <summary>
          <span>{text.settings}</span>
          <span class="readout measure">{settingsReadout(opacity, shownMinimum, lang)}</span>
        </summary>
        {#if matching}
          <label class="check">
            <input
              type="checkbox"
              checked={keep}
              onchange={(event) => onKeep(event.currentTarget.checked)}
            />
            <span>{text.keepTracts}</span>
          </label>
        {/if}
        <RangeField
          label={matching ? text.cortexOpacity : text.brainOpacity}
          value={opacity}
          min={0}
          max={1}
          step={0.02}
          format={fraction}
          oninput={(value) =>
            control(() => {
              if (matching) onCortexOpacity(value);
              else {
                tracts.setOutlineOpacity(value);
                outlineOpacity = value;
              }
            })}
        />
        <RangeField
          label={text.minimum}
          value={minimum}
          min={MINIMUM_LENGTH.min}
          max={MINIMUM_LENGTH.max}
          step={MINIMUM_LENGTH.step}
          format={millimetres}
          oninput={(value) => (minimumDraft = value)}
          onchange={(value) => {
            minimumDraft = null;
            control(() => {
              tracts.setMinimum(value);
              minimum = value;
            });
          }}
        />
        <div class="exports">
          <button type="button" class="quiet" onclick={restore}>{text.restore}</button>
          <button type="button" class="quiet" onclick={exportCsv}>{text.exportMetrics}</button>
        </div>
      </details>
      {#if ends}
        <button type="button" class="quiet by-region" aria-haspopup="dialog" onclick={findTracts}>
          {text.findByRegion}
        </button>
      {/if}
      <div id="native-tract-bundles" class="list">
        {#each groups as group (group.fibreClass)}
          {@const count = bundlesKept(group.rows)}
          <div
            class="group"
            role="group"
            aria-labelledby="native-tract-class-{group.fibreClass}"
            hidden={!count}
          >
            <h4 class="list-heading" id="native-tract-class-{group.fibreClass}">
              <span>{text.classes[group.fibreClass]}</span><span class="visually-hidden">
                {', '}
              </span><span class="count">{grouped(count)}</span>
            </h4>
            {#each group.rows as row (row.key)}
              <TractRow
                {row}
                {lang}
                query={query.trim()}
                {loaded}
                {pending}
                sides={t(lang, 'sides')}
                {text}
                hidden={!kept.has(row.key)}
                ontoggle={toggle}
                current={row.key === openTract}
                onopen={onOpenTract && openRow}
              />
            {/each}
          </div>
        {/each}
      </div>
      <SearchAlternatives
        {lang}
        mode="diffusion"
        {query}
        {others}
        noResults={matches === 0 ? noMatchHint : undefined}
      />
      {#if !matching}
        <p class="scope">{dataset.otherAnatomy}</p>
      {/if}
    </fieldset>

    <AboutData
      place="tracts"
      {lang}
      host="list"
      template={averaged}
      scan={matching && anatomy === SCAN_ANATOMY ? 'tracts' : null}
    >
      <p class="note">{dataset.reference}</p>
      {#if !matching}<p class="note">{text.outlineLimit}</p>{/if}
      {#if matching}<p class="note">{text.mriHint}</p>{/if}
      <p class="note">{text.metricsScope}</p>
      <p class="note">{dataset.files}</p>
      {#if catalog.source}
        <a class="source" href={catalog.source} target="_blank" rel="noreferrer">
          {dataset.source}<span class="visually-hidden">
            {` ${link.newTab}`}
          </span>{@render iconGraphic('external-link')}
        </a>
      {/if}
      {#if !matching && catalog.brain_outline}
        <a
          class="source"
          href="{ASSET_BASE}diffusion/{catalog.brain_outline.provenance}"
          target="_blank"
          rel="noreferrer"
        >
          {text.outlineProvenance}<span class="visually-hidden">
            {link.newTab}
          </span>{@render iconGraphic('external-link')}
        </a>
      {/if}
    </AboutData>
  </div>

  {#if Finder && manifest && ends}
    <Finder
      bind:open={finderOpen}
      bind:instant
      {lang}
      {manifest}
      {ends}
      {catalog}
      draw={drawResults}
      {minimum}
    />
  {/if}

  <!-- Another subject's tracts cannot be drawn on this brain's MRI. -->
  {#if matching}
    <div class="dock">
      <button type="button" class="primary" onclick={onOpenMri}>{text.mriOpen}</button>
    </div>
  {/if}
</div>

<style>
  @layer features {
    /* The shared pinned search head, then the list and its two sections scrolling, the MRI command docked at the foot. */
    .tracts {
      display: flex;
      flex-direction: column;
      min-height: 0;
      height: 100%;
      overflow: hidden;
    }
    .head {
      display: flex;
      flex: none;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-3) var(--panel-inset);
      border-bottom: 1px solid var(--border-subtle);
      background: var(--surface-base);
    }
    .search-box {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
    }
    .search-affordance {
      position: absolute;
      left: 10px;
      color: var(--text-tertiary);
      pointer-events: none;
    }
    .search-shortcut {
      position: absolute;
      right: 6px;
      padding: 0 6px;
      pointer-events: none;
    }
    :global(:root[data-single-keys='off']) .search-shortcut {
      display: none;
    }
    .search-clear {
      position: absolute;
      inset-block: 0;
      right: var(--space-1);
      margin-block: auto;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      padding: 0;
      border: 0;
      border-radius: var(--radius-control);
      background: transparent;
      color: var(--text-tertiary);
      cursor: pointer;
    }

    .body {
      /* Keeps the absolutely positioned hidden text inside the scrolling panel. */
      position: relative;
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-gutter: stable;
      /* A focused key scrolls clear of the docked command (WCAG 2.4.11). */
      scroll-padding-block-end: calc(var(--control-height) + var(--space-6));
      padding-bottom: var(--space-6);
    }

    /* In a short panel the search and MRI button leave too little room for a tract row. */
    @container tract-list (max-height: 15rem) {
      .tracts {
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-gutter: stable;
      }
      .body {
        flex: none;
        overflow: visible;
      }
    }
    /* On a phone the line of other tabs can take two rows of 44 px: the head scrolls with the rows. */
    @container tract-list (max-height: 19rem) {
      .tracts:has(:global(.other-tabs)) {
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-gutter: stable;
      }
      .tracts:has(:global(.other-tabs)) .body {
        flex: none;
        overflow: visible;
      }
    }
    /* Pin just the input while filtering, provided there is room below it for a row.
     * The label and display controls can scroll past, just as in Anatomy. */
    @container tract-list (7rem <= height <= 15rem) {
      .tracts.filtering {
        scroll-padding-block-start: calc(var(--control-height) + 2 * var(--space-2));
      }
      .filtering .head {
        display: contents;
      }
      .filtering .search-label {
        margin: var(--space-3) var(--panel-inset) 0;
      }
      .filtering :global(.other-tabs) {
        padding-inline: var(--panel-inset);
      }
      .filtering .search-box {
        position: sticky;
        top: 0;
        z-index: 2;
        flex: none;
        padding: var(--space-2) var(--panel-inset);
        background: var(--surface-base);
        box-shadow: 0 1px 0 var(--border-subtle);
      }
      .filtering .search-affordance {
        left: calc(var(--panel-inset) + 10px);
      }
      .filtering .search-clear {
        right: var(--panel-inset);
        width: 44px;
        height: 44px;
      }
      .filtering input[type='search'] {
        padding-right: 44px;
      }
    }

    .status,
    .scope,
    .note {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
      overflow-wrap: anywhere;
    }
    .status {
      padding: var(--space-3) var(--panel-inset) 0;
    }
    /* The alert has its own line and padding; the empty status above it adds none. */
    .status.idle {
      padding: 0;
    }
    .alert {
      color: var(--danger);
    }
    .retry {
      margin: var(--space-2) var(--panel-inset) 0;
    }
    @media (max-height: 480px) and (orientation: landscape) {
      .recovery {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        padding: var(--space-1) var(--panel-inset);
      }
      .recovery .alert {
        padding: 0;
      }
      .recovery .retry {
        flex: none;
        margin: 0;
      }
    }
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }

    /* The list's caption counts the bundles the search keeps, in the column the keys end on. */
    .list-heading {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-3);
      margin: 0;
      padding: var(--space-3) var(--panel-inset) var(--space-2);
      background: var(--surface-base);
      font-size: var(--text-caption);
      font-weight: 600;
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .list-heading > :first-child {
      min-width: 0;
    }
    .count {
      flex: none;
      font-weight: 400;
      color: var(--text-tertiary);
      font-variant-numeric: tabular-nums;
    }
    /* Fibre classes follow the tree's section rhythm: a rule, then the caption 16px under it. */
    .group:not([hidden]) ~ .group .list-heading {
      margin-top: var(--space-2);
      padding-top: var(--space-4);
      border-top: 1px solid var(--border-subtle);
    }
    /* A caveat on the whole collection is the list's foot line. */
    .scope {
      padding: var(--space-3) var(--panel-inset) 0;
      color: var(--text-tertiary);
    }

    /* Keep display controls after search, ahead of the bundle list. */
    .settings {
      margin-inline: var(--panel-inset);
      padding-block: var(--space-1);
      border-bottom: 1px solid var(--border-subtle);
    }
    .settings > summary {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      column-gap: var(--space-2);
      row-gap: var(--space-1);
      min-height: var(--row-height);
      list-style: none;
      cursor: pointer;
      font-weight: 500;
      color: var(--text-primary);
    }
    .settings > summary::-webkit-details-marker {
      display: none;
    }
    .settings > summary > :first-child {
      flex: 1 1 auto;
      min-width: 0;
    }
    /* The one chevron, at the right end: down closed, up open. */
    .settings > summary::after {
      content: '';
      flex: none;
      width: 6px;
      height: 6px;
      margin: 0 3px;
      color: var(--text-tertiary);
      border-right: 1.5px solid currentColor;
      border-bottom: 1.5px solid currentColor;
      transform: rotate(45deg) translate(-1.6px, -1.6px);
      transition: transform var(--ui-transition) var(--ease-ui);
    }
    .settings[open] > summary::after {
      transform: rotate(-135deg) translate(-1.6px, -1.6px);
    }
    .settings > summary:focus-visible {
      outline-offset: -2px;
    }
    /* Closed, the summary still reads out what it holds; open, the controls say it themselves. */
    .readout {
      margin-left: auto;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-weight: 400;
      color: var(--text-tertiary);
      white-space: nowrap;
    }
    .settings[open] .readout {
      display: none;
    }
    .settings > .check + :global(.control-field) {
      margin-top: var(--space-2);
    }
    .settings > :global(.control-field + .control-field) {
      margin-top: var(--space-4);
    }
    /* A mouse still gets a 24px hit area; touch raises it to 44px. */
    @media (pointer: fine) {
      .settings :global(input[type='range']) {
        height: 24px;
        margin: 2px 0 0;
      }
    }
    .check {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: var(--row-height);
      font-size: var(--text-ui);
      color: var(--text-primary);
      cursor: pointer;
    }
    .check input {
      appearance: none;
      width: 16px;
      height: 16px;
      margin: 0;
      flex: none;
      display: grid;
      place-content: center;
      border: 1px solid var(--border-control);
      border-radius: var(--radius-small);
      background: var(--surface-base);
      cursor: pointer;
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        border-color var(--ui-transition) var(--ease-ui);
    }
    .check input::before {
      content: '';
      width: 8px;
      height: 4px;
      border-left: 1.5px solid transparent;
      border-bottom: 1.5px solid transparent;
      transform: rotate(-45deg) translateY(-1px);
    }
    .check input:checked {
      background: var(--accent);
      border-color: var(--accent);
    }
    .check input:checked::before {
      border-color: var(--surface-base);
    }
    .check input:disabled {
      border-color: var(--border-subtle);
      background: transparent;
      cursor: default;
    }
    /* A checked control that the current view has turned off still has to read as on. */
    .check input:checked:disabled {
      background: var(--text-tertiary);
      border-color: var(--text-tertiary);
    }
    .check:has(input:disabled) {
      color: var(--text-tertiary);
      cursor: default;
    }
    .exports {
      display: flex;
      flex-wrap: wrap;
      gap: 0 var(--space-1);
      margin: var(--space-3) calc(-1 * var(--space-2)) 0;
    }

    button {
      height: var(--control-height);
      padding: 0 var(--space-3);
      border: 1px solid transparent;
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
      cursor: pointer;
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        color var(--ui-transition) var(--ease-ui);
    }
    button:disabled {
      background: var(--surface-sunken);
      color: var(--text-tertiary);
      cursor: default;
    }
    .quiet {
      height: auto;
      min-height: var(--control-height);
      padding: var(--space-1) var(--space-2);
      background: none;
      color: var(--text-secondary);
      white-space: normal;
      text-align: left;
    }
    .quiet:disabled {
      background: none;
    }
    .quiet.by-region {
      margin-inline: var(--panel-inset);
      padding-inline: 0;
      color: var(--accent);
      font-size: var(--text-ui);
    }
    .note {
      margin: var(--space-2) 0 0;
    }
    .source {
      display: block;
      width: fit-content;
      max-width: 100%;
      margin-top: var(--space-2);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      overflow-wrap: anywhere;
    }
    .source :global(.control-icon) {
      margin-left: var(--space-1);
      vertical-align: -1px;
    }

    .dock {
      display: flex;
      flex: none;
      padding: var(--space-3) var(--panel-inset);
      border-top: 1px solid var(--border-subtle);
      background: var(--surface-base);
    }
    .primary {
      flex: 1;
      min-width: 0;
      height: auto;
      min-height: var(--control-height);
      padding-block: var(--space-2);
      background: var(--primary-fill);
      border-color: var(--primary-fill);
      color: var(--primary-ink);
      white-space: normal;
    }
    /* Commands answer a pointer press; a key press does not animate. */
    .primary,
    .retry {
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        color var(--ui-transition) var(--ease-ui),
        transform var(--press-transition) var(--ease-ui);
    }
    :is(.primary, .retry):active:not(:disabled, :focus-visible) {
      transform: scale(var(--press-scale));
    }

    @media (hover: hover) and (pointer: fine) {
      button:hover:not(:disabled) {
        background: var(--surface-tonal-hover);
      }
      .quiet:hover:not(:disabled) {
        background: var(--surface-hover);
        color: var(--text-primary);
      }
      .primary:hover:not(:disabled) {
        background: var(--primary-fill-hover);
        border-color: var(--primary-fill-hover);
      }
      .search-clear:hover:not(:disabled) {
        color: var(--text-primary);
        background: var(--surface-hover);
      }
      .settings > summary:hover {
        color: var(--accent);
      }
    }
    /* The phone layout (PHONE_QUERY; phone.css:26, 46). */
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .search-clear {
        width: 36px;
        height: 36px;
      }
      .search-shortcut {
        display: none;
      }
    }
    /* Native fields stay at 16px so focusing them does not zoom the page on iOS (phone.css:346-347). */
    @media (pointer: coarse), (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      input[type='search'] {
        font-size: var(--text-title);
      }
    }
    @media (pointer: coarse) {
      .check input {
        width: 20px;
        height: 20px;
      }
      .check input::before {
        width: 11px;
        height: 6px;
      }
      .search-clear {
        width: 44px;
        height: 44px;
        right: 0;
      }
      input[type='search'] {
        padding-right: 44px;
      }
      .search-shortcut {
        display: none;
      }
      .quiet,
      .settings > summary {
        min-height: 44px;
      }
    }
  }

  @layer a11y {
    @media (prefers-reduced-motion: reduce) {
      .settings > summary::after {
        transition: none;
      }
      :is(.primary, .retry):active {
        transform: none;
      }
    }
    @media (prefers-contrast: more) {
      button:not(.quiet) {
        border-color: var(--border-control);
      }
    }
    @media (forced-colors: active) {
      button,
      input[type='search'] {
        border-color: CanvasText;
      }
      input[type='search']:focus-visible,
      .check input:focus-visible {
        outline: 2px solid Highlight;
      }
      /* The drawn tick would be forced to ink on every box: the system control draws itself. */
      .check input {
        appearance: auto;
        background: Canvas;
        border-color: CanvasText;
      }
      .check input::before {
        content: none;
      }
    }
  }
</style>
