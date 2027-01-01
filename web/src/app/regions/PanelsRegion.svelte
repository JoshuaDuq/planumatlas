<script lang="ts">
  import { flushSync, hasContext, untrack } from 'svelte';
  import { ALL_DOMAINS, functionName } from '../../lib/core/catalog/neuropsych-domains.ts';
  import { isIndependentTractReference } from '../../lib/core/diffusion/presentation.ts';
  import { circuitMapName, t } from '../../lib/core/i18n/index.ts';
  import { keyGround } from '../../lib/core/state/paint.ts';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import { documentTitle, offeredNotice, searchLabel } from '../../lib/core/workspace.ts';
  import type { ContextSelection, WorkspaceView } from '../../lib/core/workspace.ts';
  import type { ChromeInsets, ChromeMotion } from '../../lib/engine/api.ts';
  import type { Language, Notice, ViewName } from '../../lib/types/index.ts';
  import { OWN_KEYS_ATTRIBUTE } from '../../lib/core/keyboard.ts';
  import { createCircuitExplorer } from '../../features/circuits/circuits-explorer.svelte.ts';
  import { createVisualFieldExplorer } from '../../features/circuits/visual-field-explorer.svelte.ts';
  import { createBodyMapExplorer } from '../../features/circuits/body-map-explorer.svelte.ts';
  import { createLanguageNetworkExplorer } from '../../features/circuits/language-network-explorer.svelte.ts';
  import CircuitStepper from '../../features/circuits/CircuitStepper.svelte';
  import DeficitRestore from '../../features/deficits/DeficitRestore.svelte';
  import { createDeficitsExplorer } from '../../features/deficits/explorer.svelte.ts';
  import FunctionRestore from '../../features/functions/FunctionRestore.svelte';
  import { createFunctionExplorer } from '../../features/functions/functions-explorer.svelte.ts';
  import Sheet from '../../features/sheet/Sheet.svelte';
  import DetailView from '../../features/workspace/DetailView.svelte';
  import ListView from '../../features/workspace/ListView.svelte';
  import Workspace from '../../features/workspace/Workspace.svelte';
  import { APP, getApp } from '../application.svelte.ts';
  import type { World } from '../application.svelte.ts';
  import { prefetchFunctionAtlas } from '../boot.ts';

  let { lang }: { lang: Language } = $props();

  // main.ts always mounts the shell with the app; the shell's own tests mount it bare (H1a).
  const app = hasContext(APP) ? getApp() : null;
  const world = $derived(app?.world ?? null);

  /** The explorers whose state the list and the detail share, built once for the world they run in. */
  function explorers({
    engine,
    session,
    view,
    catalog,
    regions,
    clinical,
    circuits,
    excursions,
    lesson,
    visualFieldMap,
    bodyMap,
    mapOverlap,
    strokeCases,
  }: World) {
    const { domains, functionalRegions } = engine.model;
    if (!domains)
      throw new Error('The Functions tab needs the published neuropsychological domains.');
    // Each opens the others' items through their own runners (S3's `panels`).
    const functions = createFunctionExplorer({
      session,
      excursions,
      domains,
      anatomy: regions,
      functionalRegions,
      clinical,
      openFinding: (deficit, finding) => deficits.openFinding(deficit, finding),
      atlas: () => view.current.atlas,
      ground: () => keyGround(view.current),
      mapOverlap: () => mapOverlap.current,
    });
    const deficits = createDeficitsExplorer({
      clinical,
      prose: app!.clinicalProse,
      anatomy: regions,
      session,
      view,
      excursions,
      openFunction: (id) => functions.openFunction(id),
      strokeCases,
      clinicalLinks: {
        async simulateLesion() {
          // Back may have brought the list forward while a deficit's profile was still selected.
          if (view.current.selectedDeficit) await excursions.closeDeficit();
          if (view.current.explorer !== 'deficits' || view.current.selectedDeficit) return;
          sheet?.uncover();
          flushSync();
          app!.ports.openStageTool('lesion');
        },
      },
    });
    const lessons = createCircuitExplorer({
      view,
      circuits,
      excursions,
      labelOf: (id) => catalog.label(id),
      openDeficit: (id) => deficits.openDeficit(id),
      map: createVisualFieldExplorer({
        view,
        excursions,
        lesson,
        store: visualFieldMap,
        visualField: engine.visualField,
        retinotopy: engine.model.manifest.retinotopy ?? null,
        anatomy: engine.model.manifest.anatomy,
        tours: circuits.all.filter((circuit) =>
          circuit.steps.some((step) => step.map === 'visual-field'),
        ),
        openTour: (id) => lessons.openCircuit(id),
      }),
      bodyMap: createBodyMapExplorer({
        view,
        excursions,
        store: bodyMap,
        record: engine.model.manifest.body_map ?? null,
      }),
      languageNetwork: createLanguageNetworkExplorer({
        view,
        excursions,
        record: engine.model.manifest.language_network ?? null,
      }),
    });
    return { functions, deficits, circuits: lessons };
  }
  // The world is set once the engine has loaded and dropped once when the app goes.
  const panels = $derived(world && untrack(() => explorers(world)));

  let workspace = $state<Workspace>();
  let sheet = $state<Sheet>();
  let lists = $state<ListView>();
  let shown = $state<WorkspaceView>('list');

  /** What the selection strip names: the region, else the function, deficit or lesson in front. */
  const selection = $derived.by((): ContextSelection => {
    if (!world) return {};
    const current = world.view.current;
    const region = isIndependentTractReference(current) ? null : current.selectedRegion;
    if (region) {
      const { circuit, step } = current.lesson;
      const landmark =
        current.explorer === 'circuits' &&
        circuit !== null &&
        world.circuits.get(circuit).steps[step]!.region === region.id;
      const sides = t(current.lang, 'sides');
      return {
        kind: landmark ? 'landmark' : 'region',
        label: world.catalog.label(region.id).name,
        side: sides.glyphs[region.hemisphere] ?? '',
        sideWord: sides.words[region.hemisphere],
        clearable: true,
      };
    }
    if (current.explorer === 'functions' && current.selectedFunction) {
      const id = current.selectedFunction;
      const label =
        id === ALL_DOMAINS
          ? t(current.lang, 'functions').all
          : functionName(world.engine.model.domains!, id, current.lang);
      return { kind: 'function', label, clearable: true };
    }
    if (current.explorer === 'deficits' && current.selectedDeficit) {
      const label = world.clinical.get(current.selectedDeficit).name[current.lang];
      return { kind: 'deficit', label, clearable: true };
    }
    if (current.explorer === 'circuits' && current.lesson.circuit) {
      const label = world.circuits.get(current.lesson.circuit).name[current.lang];
      return { kind: 'lesson', label, clearable: false };
    }
    if (current.explorer === 'circuits' && current.lesson.map) {
      return {
        kind: 'lesson',
        label: circuitMapName(current.lesson.map, current.lang),
        clearable: false,
      };
    }
    return {};
  });

  $effect(() => {
    document.title = documentTitle(selection, lang);
  });

  // The view is a new object on every selection; only the tab and the atlas matter here.
  const functionsAtlas = $derived.by(() => {
    if (!world) return null;
    const { explorer, atlas } = world.view.current;
    return explorer === 'functions' ? atlas : null;
  });
  $effect(() => {
    if (!world || !functionsAtlas) return;
    const { model } = world.engine;
    untrack(() => prefetchFunctionAtlas(model));
  });

  /** The location bar's place within a mode: a lesson's circuit. */
  const place = $derived.by(() => {
    if (!world) return null;
    const { explorer, lesson, lang: language } = world.view.current;
    if (explorer !== 'circuits') return null;
    if (lesson.map) return circuitMapName(lesson.map, language);
    return lesson.circuit ? world.circuits.get(lesson.circuit).name[language] : null;
  });

  /** The strip's clear takes the region first, then the function or deficit it sits under. */
  function clearContext() {
    const { anatomy, excursions, view } = world!;
    const current = view.current;
    if (current.selectedRegion) return anatomy.selectRegion(null);
    if (current.explorer === 'functions' && current.selectedFunction) excursions.closeFunction();
    if (current.explorer === 'deficits' && current.selectedDeficit) excursions.closeDeficit();
  }

  /** Back leads to the selected row, so its group opens. A search in front keeps its results. */
  function locate() {
    const { catalog, session, view } = world!;
    if (view.current.query.trim()) return false;
    const id = view.current.selectedRegion?.id;
    const group = catalog.groups.find((entry) => entry.rows.some((row) => row.region.id === id));
    if (group && !view.current.expanded.has(group.key)) session.toggleGroup(group.key);
    return true;
  }

  /** The region a definition's link left, on the tab that offers the way back to it. */
  const linkedFrom = $derived(
    world?.view.current.explorer === 'anatomy' ? world.anatomy.linkedFrom : null,
  );

  /** A reveal from the tree changed the reader's settings, and the region it opened is still in front. */
  function anatomyRestorable(current: { explorer: string; selectedRegion: { id: string } | null }) {
    // Back returns to the same scene.
    if (linkedFrom) return false;
    return (
      current.explorer === 'anatomy' &&
      current.selectedRegion !== null &&
      world!.anatomy.revealedRegion === current.selectedRegion.id
    );
  }

  function noticeAction(action: NonNullable<Notice['action']>) {
    if (action === 'reload') void reloadWithoutStoredModels();
    else if (action === 'reload-page') window.location.reload();
    else if (action === 'retry') world!.session.retryNotice();
    else if (action === 'restore') return world!.anatomy.restoreBeforeReveal();
    else if (action === 'undo-pick') world!.anatomy.undoPick();
    else if (action === 'focus-region') world!.excursions.focusListedRegion();
    else if (action === 'show-tracts') void world!.excursions.chooseMode('diffusion');
    else world!.coordinates!.undoReplacement();
  }

  /*
   * The sheet covers part of the stage. A reader's own framing (an orbit, Focus, a
   * landmark) keeps its heading and its size in the room: its fit is read before the sheet first moves,
   * and again where the sheet settles. Before the start has framed the camera there is none to keep.
   */
  let fitBefore: number | null = null;
  function onInsets(insets: ChromeInsets, motion: ChromeMotion & { settle: boolean }) {
    const { camera } = world!.engine;
    const own = app!.session.state.status !== 'loading' && !camera.viewHeld;
    if (own && fitBefore === null) fitBefore = camera.fittedDistance();
    camera.setChromeInsets(insets, motion);
    app!.stage.setViewport(camera.visibleRect, camera.hostSize);
    if (!motion.settle) return;
    if (app!.media.phone) app!.stage.recordSheetRoom();
    if (own) camera.keepFraming(fitBefore!);
    fitBefore = null;
  }

  // Reframing during a drag would fight the finger; on arrival a held view eases to the new room.
  function onDetent() {
    const { engine, view } = world!;
    if (engine.camera.viewHeld) engine.camera.frameCurrent(view.current.view as ViewName);
  }

  // A practice question needs the brain and the panel together.
  $effect(() => {
    const round = world?.practice.round;
    if (!round) return;
    const { asking } = round;
    untrack(() => {
      if (asking) sheet?.uncover();
      sheet?.raise();
    });
  });

  // The panels' part of the interface the controllers and the keymap reach (ports.ts).
  $effect(() => {
    if (!app || !world || !panels || !workspace || !sheet || !lists) return;
    const [shell, raised, explorer] = [workspace, sheet, lists];
    return app.registerPorts({
      showDetail() {
        shell.showDetail();
        raised.showDetail();
      },
      showDetailInPlace: () => shell.showDetail(),
      showList() {
        shell.showList();
        raised.raise();
      },
      revealOnSelect: () => raised.raise(),
      lowerSheet: (options) => raised.lower(options),
      readingPlace: () => shell.readingPlace(),
      // After the new region's sections are drawn, so one coming back open is not the reader's doing.
      markReadingPlace() {
        flushSync();
        shell.markReadingPlace();
      },
      restoreReadingPlace(place) {
        shell.showDetail();
        flushSync();
        shell.restoreReadingPlace(place);
      },
      back: () => shell.back(),
      focusInDetail: () => shell.focusInDetail(),
      detailShown: () => shell.detailShown(),
      focusSearch(mode) {
        cancelCatalogueRoute();
        shell.showList();
        raised.expandForSearch();
        // The list was hidden a moment ago: its field is focusable once the page shows it.
        flushSync();
        explorer.focusSearch(mode);
      },
      walkTree: (step) => explorer.walkTree(step),
      showTracts: (ids) => explorer.showTracts(ids),
      openFunction: (id) => panels.functions.openFunction(id),
      openDeficit: (id) => panels.deficits.openDeficit(id),
      openLessonMri: () => panels.circuits.openMri(),
      openLessonStep: (index) => panels.circuits.openStep(index),
    });
  });

  // A selection cleared by the loading atlas can also show the list. Only a reader's exit cancels it.
  function cancelCatalogueRoute() {
    const pending = panels?.circuits.cancelCatalogueRoute();
    if (pending) void workspace?.keepListDuringRestore(pending.restore, pending.selection);
  }

  const viewport = () => {
    const host = document.getElementById('viewport');
    if (!host) throw new Error('The stage element #viewport is not on the page.');
    return host;
  };
</script>

<!--
  The one complementary landmark: the panels inside it are sections or tabpanels, never nested
  asides. One instance in both shells (decision 0007): the sheet only decides how
  much of it is on screen.
-->
{#if app && world && panels}
  {@const current = world.view.current}
  {@const query = lists?.searchQuery(current.explorer)}
  {@const label =
    current.explorer === 'diffusion' && query
      ? t(lang, 'diffusion').search
      : searchLabel(current.explorer, lang)}
  <Sheet
    bind:this={sheet}
    {lang}
    media={app.media}
    stage={app.stage}
    view={shown}
    {selection}
    {viewport}
    {onInsets}
    {onDetent}
    onSelection={() => {
      world!.session.leaveTract();
      workspace!.showDetail();
    }}
    onClear={clearContext}
    search={label && !world.practice.open
      ? {
          label,
          query,
          onopen: () => app.ports.focusSearch(current.explorer),
        }
      : null}
  >
    <aside
      id="workspace-panel"
      {...{ [OWN_KEYS_ATTRIBUTE]: '' }}
      aria-label={t(lang, 'workspace').panelAria}
      onfocusin={(event) => {
        if (event.target instanceof HTMLInputElement && event.target.type === 'search')
          cancelCatalogueRoute();
      }}
    >
      <Workspace
        bind:this={workspace}
        {lang}
        snapshot={{
          ...current,
          lesion: world.lesion.sphere !== null,
          coordinate: world.lesion.coordinate !== null,
        }}
        {selection}
        {place}
        notice={offeredNotice(current.notice, {
          lesionReplaced: world.lesion.replaced !== null,
          pickUndoable: world.anatomy.pickUndoable,
          selectedRegion: current.selectedRegion?.id ?? null,
        })}
        shell={app.media.phone ? 'sheet' : 'rails'}
        stepper={panels.circuits.exploring && panels.circuits.circuit ? stepper : undefined}
        detailBack={panels.deficits.canReturnToFinding
          ? {
              label: t(lang, 'clinical').backToFinding,
              busy: panels.deficits.opening,
              onclick: panels.deficits.returnToFinding,
            }
          : linkedFrom
            ? {
                place: world.catalog.label(linkedFrom).name,
                onclick: () => void world.anatomy.returnFromLink(),
              }
            : undefined}
        trailing={(world.excursions.restorable &&
          ((current.explorer === 'functions' && current.selectedFunction) ||
            (current.explorer === 'deficits' && current.selectedDeficit))) ||
        anatomyRestorable(current)
          ? trailing
          : undefined}
        onSearch={() => app.ports.focusSearch(current.explorer)}
        onMode={(mode) => {
          cancelCatalogueRoute();
          if (world.practice.open) {
            void world.practice.leave().then(() => world.excursions.chooseMode(mode));
          } else void world.excursions.chooseMode(mode);
        }}
        onClear={clearContext}
        onReturn={() => {
          cancelCatalogueRoute();
          void world.excursions.leaveLesson();
        }}
        onLocate={locate}
        onViewChange={(next) => {
          shown = next;
          if (next === 'list') {
            world.session.leaveTract();
            const restoring = panels.circuits.cancelPendingStep();
            if (restoring) void workspace?.keepListDuringRestore(restoring);
          }
          world.engine.invalidate();
        }}
        onNoticeAction={noticeAction}
        onDismiss={() => world.session.dismissNotice()}
      >
        {#snippet list()}
          <ListView
            bind:this={lists}
            listVisible={shown === 'list'}
            {app}
            {world}
            functions={panels.functions}
            deficits={panels.deficits}
            circuits={panels.circuits}
            onCoordinate={(entry) => {
              sheet?.uncover();
              flushSync();
              app!.ports.openStageTool('coordinate', entry);
            }}
          />
        {/snippet}
        {#snippet detail()}
          <DetailView
            {world}
            functions={panels.functions}
            deficits={panels.deficits}
            circuits={panels.circuits}
          />
        {/snippet}
      </Workspace>
    </aside>
  </Sheet>

  {#snippet stepper()}
    <CircuitStepper model={panels.circuits} />
  {/snippet}
  {#snippet trailing()}
    <FunctionRestore model={panels.functions} />
    <DeficitRestore explorer={panels.deficits} view={world.view.current} />
    {#if anatomyRestorable(world.view.current)}
      <button
        type="button"
        class="clinical-restore"
        onclick={() => void world.anatomy.restoreBeforeReveal()}
      >
        {t(lang, 'clinical').restore}
      </button>
    {/if}
  {/snippet}
{:else}
  <aside
    id="workspace-panel"
    {...{ [OWN_KEYS_ATTRIBUTE]: '' }}
    aria-label={t(lang, 'workspace').panelAria}
  >
    <!-- The list's skeleton while the anatomy loads (layout.css); nothing in it is content. -->
    <div id="tree" aria-hidden="true"></div>
  </aside>
{/if}
