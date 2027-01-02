<!--
  The workspace's list view: each mode's list, one always-mounted instance each,
  the one not in front hidden (decision 0007). Anatomy is the tree with the system picker and the
  dissection bar at its foot; the other lists scroll under their own search. Each search also offers,
  under its field, the other tabs that find the same words, and carries them to the one chosen.
-->
<script lang="ts">
  import { flushSync, untrack } from 'svelte';
  import type { App, World } from '../../app/application.svelte.ts';
  import { NEXTBRAIN_LEVEL } from '../../lib/core/assets/local-anatomy.ts';
  import { nativeSpace } from '../../lib/core/coordinates/spaces.ts';
  import { tractCatalog } from '../../lib/core/diffusion/catalogs.ts';
  import { tractEnds } from '../../lib/core/diffusion/ends.ts';
  import { isIndependentTractReference } from '../../lib/core/diffusion/presentation.ts';
  import { circuitsMatching, elsewhere } from '../../lib/core/elsewhere.ts';
  import { tractRows, tractsMatching } from '../../lib/core/tracts.ts';
  import { groupsMatching, sharedGroupNames } from '../../lib/core/panels/navigator.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { announce } from '../../lib/ui/announcer.svelte.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import { focusHeading } from '../../lib/ui/focus.ts';
  import { scrollToTop } from '../../lib/ui/scroll.ts';
  import { insideInternal } from '../../lib/core/state/internal-mode.ts';
  import type { Explorer } from '../../lib/types/index.ts';
  import AnatomyExplorer from '../anatomy/AnatomyExplorer.svelte';
  import DissectionBar from '../anatomy/DissectionBar.svelte';
  import SystemPicker from '../anatomy/SystemPicker.svelte';
  import CircuitList from '../circuits/CircuitList.svelte';
  import { circuitMaps } from '../circuits/circuit-maps.ts';
  import type { CircuitExplorer } from '../circuits/circuits-explorer.svelte.ts';
  import DeficitList from '../deficits/DeficitList.svelte';
  import type { DeficitsExplorer } from '../deficits/explorer.svelte.ts';
  import FunctionList from '../functions/FunctionList.svelte';
  import type { FunctionExplorer } from '../functions/functions-explorer.svelte.ts';
  import TractsExplorer from '../tracts/TractsExplorer.svelte';
  import { loadPracticePanel, practicePanel } from '../practice/practice-panel.svelte.ts';
  import LocationBar from './LocationBar.svelte';
  import HighlightStrip from '../highlights/HighlightStrip.svelte';

  let {
    app,
    world,
    functions,
    deficits,
    circuits,
    listVisible,
    onCoordinate,
  }: {
    app: App;
    world: World;
    functions: FunctionExplorer;
    deficits: DeficitsExplorer;
    circuits: CircuitExplorer;
    listVisible: boolean;
    /** Open Add › Coordinate with the numbers typed in the Anatomy search. */
    onCoordinate: (entry: string) => void;
  } = $props();

  const { engine, session, view, catalog, anatomy, excursions, speech } = $derived(world);
  const current = $derived(view.current);
  const manifest = $derived(engine.model.manifest);
  // A T1's region areas and volumes are estimates: a subject folder's and a published brain's are tabled.
  const tabled = $derived((manifest.scan_statistics?.cortex ?? 'subject') === 'subject');
  // The reader's brain, a T1 or a subject folder, says how it was made in About this data.
  const scan = $derived(
    manifest.scan_statistics
      ? manifest.scan_statistics.cortex === 'subject'
        ? 'subject'
        : 'scan'
      : null,
  );
  // A camera preset, a selection or a moved cut makes a new view. What the searches and the system
  // picker read is the catalog's (its language, settings and search) or read alone, as the brain on
  // screen is here, so none of them walks the regions or builds its rows again.
  const brain = $derived(current.anatomy);
  const bundles = $derived(tractRows(tractCatalog(brain).bundles));

  /** The region table of the atlas and level shown when it is asked for. */
  async function downloadTable() {
    const scope = { manifest, atlas: current.atlas, detail: current.detail };
    try {
      const { saveRegionTable } = await import('../anatomy/save-region-table.ts');
      await saveRegionTable(scope);
    } catch (error) {
      world.commands.fail('regionTable', error, undefined, () => void downloadTable());
      return;
    }
    world.commands.succeeded('regionTable');
    announce(t(current.lang, 'navigator').tableDownloaded);
  }

  /** A tract's profile in the detail, under "‹ Tracts"; the selected region stays on the stage. */
  function openTract(key: string) {
    session.setTract(key);
    app.ports.showDetail();
    flushSync();
    const heading = document.querySelector<HTMLElement>('.tract-profile .tract-name');
    if (heading) {
      scrollToTop(heading);
      focusHeading(heading);
    }
  }
  // The tree takes a set of its own: the session's is read-only.
  const expanded = $derived(new Set(session.state.expanded));

  const { practice } = $derived(world);
  const PracticePanel = $derived(practice.open ? practicePanel.component : null);
  // A map, lesion or case drawn over the brain would hide what a question colours.
  const practicable = $derived(
    !scan &&
      !world.userMap.drawnMaps.length &&
      !world.lesion.sphere &&
      !world.strokeCases.chosen.length,
  );
  async function openPractice() {
    try {
      await loadPracticePanel();
    } catch (error) {
      world.commands.fail('practicePanel', error);
      return;
    }
    world.commands.succeeded('practicePanel');
    practice.show();
  }
  async function leavePractice() {
    await practice.leave();
    flushSync();
    document.querySelector<HTMLElement>('.tree-header .practice')?.focus();
  }

  let tree = $state<AnatomyExplorer>();
  let tracts = $state<TractsExplorer>();
  let circuitList = $state<CircuitList>();

  /** An eye press: the part it hid or showed is said with the count it changes. */
  function eye(change: (ids: readonly string[]) => void) {
    return (ids: readonly string[], said?: string) => {
      if (said === undefined) throw new Error('An eye press says which part it changed.');
      change(ids);
      speech.part(said);
    };
  }

  /** What the other tabs find for the words searched in `from`, counted as each would list them. */
  function othersOf(from: Explorer) {
    return (query: string) => {
      const words = query.trim();
      if (!words) return [];
      const { lang } = catalog;
      return elsewhere(from, {
        // The regions named, not the on-screen regions a hidden match is drawn within, and the groups.
        anatomy: () => {
          const found = catalog.search(words, Infinity);
          const regions = found.guess ? 0 : found.rows.filter((row) => !row.via).length;
          const groups = groupsMatching(catalog.groups, words, lang, regions > 0).length;
          return { count: groups + regions, groups };
        },
        functions: () => excursions.functionsMatching(words, lang),
        deficits: () => excursions.deficitsMatching(words, lang),
        circuits: () => {
          // The map controls change with the view; a count must not run every search again.
          const maps = untrack(() => circuitMaps(circuits, words).length);
          const { all, groups } = world.circuits;
          return { count: circuitsMatching(all, groups, words, lang).length + maps, maps };
        },
        diffusion: () =>
          tractsMatching(bundles, words, lang).reduce((sum, row) => sum + row.members.length, 0),
      });
    };
  }

  /** Carries the words to another tab and puts focus in its search. */
  async function carry(mode: Explorer, query: string) {
    const words = query.trim();
    if (mode === 'functions' || mode === 'deficits') {
      await excursions.searchIn(mode, words);
    } else {
      if (mode === 'anatomy') session.setQuery(words);
      if (mode === 'diffusion') tracts!.search(words);
      if (mode === 'circuits') circuitList!.search(words);
      await excursions.chooseMode(mode);
    }
    // A later tab choice overtook this one.
    if (view.current.explorer !== mode) return;
    // The list was hidden a moment ago: its field is focusable once the page shows it.
    flushSync();
    focusSearch(mode);
  }

  /** The query shown in the collapsed sheet's search button. */
  export function searchQuery(mode: Explorer): string {
    if (mode === 'anatomy') return current.query.trim();
    if (mode === 'functions') return current.functionQuery.trim();
    if (mode === 'deficits') return current.clinicalQuery.trim();
    if (mode === 'circuits') return circuitList?.searchQuery() ?? '';
    return tracts?.searchQuery() ?? '';
  }

  /** The `/` key: the search of the list in front. */
  export function focusSearch(mode: Explorer) {
    if (mode === 'functions') functions.focusSearch();
    else if (mode === 'deficits') deficits.focusSearch();
    else if (mode === 'circuits') circuitList!.focusSearch();
    else if (mode === 'diffusion') tracts!.focusSearch();
    else tree!.focusSearch();
  }

  /** Draw a link's tract bundles on the Tracts tab. */
  export function showTracts(ids: readonly string[]) {
    return tracts!.showTracts(ids);
  }

  /** Up and Down from outside the tree walk its rows. */
  export function walkTree(step: 1 | -1) {
    tree!.moveFocus(step);
  }
</script>

{#if PracticePanel}
  <PracticePanel
    deps={world}
    lang={current.lang}
    touch={app.media.coarsePointer}
    available={practicable}
  >
    {#snippet bar(leave, position)}
      <LocationBar
        lang={current.lang}
        crumbs={[{ kind: 'list', label: leave }]}
        backLabel={leave}
        onBack={leavePractice}
        onGroup={() => {}}
      >
        {#snippet stepper()}<span class="practice-place">{position}</span>{/snippet}
      </LocationBar>
    {/snippet}
  </PracticePanel>
{:else}
  <HighlightStrip
    lang={current.lang}
    highlights={world.highlights}
    regions={world.regions}
    name={(id) => catalog.label(id).name}
    settings={current}
  />
{/if}

<div class="mode anatomy" hidden={current.explorer !== 'anatomy' || PracticePanel !== null}>
  <AnatomyExplorer
    bind:this={tree}
    lang={current.lang}
    phone={app.media.phone}
    template={nativeSpace(manifest.coordinate_spaces) !== null}
    {scan}
    nextbrain={scan !== null && manifest.detail_levels.some(({ id }) => id === NEXTBRAIN_LEVEL)}
    bind:query={() => current.query, (query) => session.setQuery(query)}
    search={catalog.search}
    groups={catalog.groups}
    hiddenRegions={current.hiddenRegions}
    {expanded}
    onExpandedChange={(expanded) => session.setExpanded(expanded)}
    selectedId={current.selectedRegion?.id ?? null}
    atlases={manifest.atlases}
    atlas={current.atlas}
    inside={insideInternal(current)}
    switching={current.status === 'switching'}
    onScope={() => void anatomy.toggleInternalAnatomy()}
    onSelect={(id) => anatomy.selectRegion(id, { frame: true, fromQuery: current.query })}
    onReveal={(reason, id) => void anatomy.revealRegion(reason, id, current.query)}
    onHide={eye(anatomy.hideRegions)}
    onShow={eye(anatomy.showRegions)}
    onAtlas={async (id) => {
      await excursions.chooseAtlas(id);
    }}
    elsewhere={othersOf('anatomy')}
    onElsewhere={(mode) => carry(mode, current.query)}
    onCoordinate={world.coordinates ? onCoordinate : undefined}
    onPractice={practicable ? openPractice : undefined}
    onTable={tabled ? () => void downloadTable() : null}
  >
    {#snippet systemPicker()}
      <!-- Its options walk every region: they read the catalog's language and settings. -->
      <SystemPicker
        lang={catalog.lang}
        detail={catalog.settings.detail}
        regions={manifest.regions}
        shared={sharedGroupNames(catalog.everySystem)}
        value={current.internalSystem}
        switching={current.status === 'switching'}
        onChoose={anatomy.chooseInternalSystem}
      />
    {/snippet}
  </AnatomyExplorer>
  <DissectionBar
    lang={current.lang}
    hiddenCount={current.hiddenRegions.size}
    canUndo={current.dissectionCanUndo}
    onUndo={anatomy.undoDissection}
    onRestore={anatomy.restoreHiddenRegions}
  />
</div>

<div class="mode functions" hidden={current.explorer !== 'functions'}>
  <FunctionList
    model={functions}
    region={world.view.current.selectedRegion}
    elsewhere={othersOf('functions')}
    onElsewhere={(mode, query) => carry(mode, query)}
  />
</div>

<div class="mode deficits" hidden={current.explorer !== 'deficits'}>
  <DeficitList
    explorer={deficits}
    view={current}
    elsewhere={othersOf('deficits')}
    onElsewhere={(mode, query) => carry(mode, query)}
  />
</div>

<div class="mode circuits" hidden={current.explorer !== 'circuits'}>
  <CircuitList
    bind:this={circuitList}
    model={circuits}
    elsewhere={othersOf('circuits')}
    onElsewhere={(mode, query) => carry(mode, query)}
  />
</div>

<div class="mode diffusion" hidden={current.explorer !== 'diffusion'}>
  <TractsExplorer
    bind:this={tracts}
    {engine}
    {manifest}
    anatomy={current.anatomy}
    lang={current.lang}
    active={current.explorer === 'diffusion'}
    {listVisible}
    cortexOpacity={current.cortexOpacity}
    onCortexOpacity={anatomy.setCortexOpacity}
    keep={current.keepTracts}
    onKeep={excursions.keepTracts}
    bind:minimum={app.tractsMinimum}
    onOpenMri={(event) => app.ports.openLinkedMri({ instant: isKeyboardActivation(event) })}
    openTract={current.selectedTract}
    onOpenTract={tractEnds(tractCatalog(current.anatomy)) && !isIndependentTractReference(current)
      ? openTract
      : undefined}
    elsewhere={othersOf('diffusion')}
    onElsewhere={(mode, query) => carry(mode, query)}
    onTick={() => session.notify(null)}
  />
</div>

<style>
  @layer features {
    .practice-place {
      flex: none;
      padding-inline: var(--space-3) var(--panel-inset);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      font-variant-numeric: tabular-nums;
    }
    /* Each list fills the panel under the tabs; its head stays put and its body scrolls. */
    .mode {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
    }
    /* The scrolling bodies of the lists that have no scroller of their own. */
    .functions :global(.browser),
    .deficits :global(.deficit-body),
    .circuits > :global(.browser) {
      /* Keep absolutely positioned accessibility text inside its scrolling panel. */
      position: relative;
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      /* A classic scrollbar arriving with a little overflow would narrow every row; the gutter is held instead. */
      scrollbar-gutter: stable;
    }
    .deficits > :global(.deficit-head) {
      flex: none;
    }
    .functions :global(.head),
    .circuits > :global(.head) {
      flex: none;
    }
    /* A head draws the rule under its search once its list has scrolled 8px (elements.css). */
    @supports (animation-timeline: scroll()) {
      .functions,
      .deficits,
      .circuits,
      .diffusion {
        timeline-scope: --list-scroll;
      }
      .functions :global(.browser),
      .deficits :global(.deficit-body),
      .circuits > :global(.browser),
      .diffusion :global(.tracts > .body) {
        scroll-timeline: --list-scroll block;
      }
      .functions :global(.head),
      .deficits > :global(.deficit-head),
      .circuits > :global(.head),
      .diffusion :global(.tracts > .head) {
        border-bottom-color: transparent;
        animation: scroll-rule linear both;
        animation-timeline: --list-scroll;
        animation-range: 0 8px;
      }
    }

    :global(#navigator):has(> :is(.functions, .circuits, .deficits):not([hidden])) {
      container: explorer-list / size;
    }
    .diffusion {
      container: tract-list / size;
    }
    .anatomy {
      container: anatomy-list / size;
    }
    /* A classic scrollbar lies over the inset, not beside it: rows, counts and captions keep the
       field's right edge, and typing never narrows the field. */
    .functions :global(.browser),
    .deficits :global(.deficit-body),
    .circuits > :global(.browser),
    .anatomy :global(.tree-pane),
    .diffusion :global(.tracts > .body) {
      display: grid;
      grid-template-columns: 100cqi;
      align-content: start;
      overflow-x: clip;
    }
    /* The same where a short panel scrolls the head too. */
    .anatomy :global(.explorer .search),
    .anatomy :global(.explorer > .browse),
    .functions :global(.head),
    .deficits > :global(.deficit-head),
    .circuits > :global(.head),
    .diffusion :global(.tracts > .head) {
      width: 100cqi;
    }
    .anatomy :global(.explorer .search) {
      display: block;
      flex: none;
    }
    .mode,
    .functions :global(.function-picker) {
      overflow-x: clip;
    }
    /* Share the panel with search when pinning the field would leave barely one result line. */
    @container explorer-list (max-height: 12rem) {
      .circuits,
      .deficits {
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-gutter: stable;
        scroll-timeline: --list-scroll block;
      }
      .circuits > :global(.browser),
      .deficits :global(.deficit-body) {
        flex: none;
        overflow: visible;
        scroll-timeline: none;
      }
    }

    /* On a phone the line of other tabs can take two rows of 44 px, so the head scrolls sooner. */
    @container explorer-list (max-height: 18rem) {
      .circuits:has(:global(.other-tabs)),
      .deficits:has(:global(.other-tabs)) {
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-gutter: stable;
        scroll-timeline: --list-scroll block;
      }
      .circuits:has(:global(.other-tabs)) > :global(.browser),
      .deficits:has(:global(.other-tabs)) :global(.deficit-body) {
        flex: none;
        overflow: visible;
        scroll-timeline: none;
      }
    }

    /* The phone sheet: Sheet's #navigator rule carries the home-indicator padding, so there is one rule. */
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .functions :global(.browser),
      .deficits :global(.deficit-body),
      .circuits > :global(.browser) {
        -webkit-overflow-scrolling: touch;
      }
    }
  }
</style>
