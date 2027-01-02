import {
  createVisualFieldMapStore,
  syncVisualFieldMap,
  visualFieldMapOpen,
} from '../lib/state/visual-field-map.svelte.ts';
import { createBodyMapStore, syncBodyMap } from '../lib/state/body-map.svelte.ts';
import { syncLanguageNetwork } from '../lib/state/language-network.svelte.ts';
import { flushSync } from 'svelte';
import { ASSET_BASE } from '../../build/site.ts';
import { createCoordinatePlacement } from '../lib/controller/coordinates.ts';
import { createAnatomyCommands } from '../lib/controller/anatomy.svelte.ts';
import type { AppContext } from '../lib/controller/context.ts';
import { createExcursions, syncRouteGhost } from '../lib/controller/excursion.svelte.ts';
import type { SceneReader } from '../lib/controller/excursion.svelte.ts';
import { installKeymap } from '../lib/controller/keymap.ts';
import { createLinks } from '../lib/controller/links.ts';
import type { Links } from '../lib/controller/links.ts';
import type { PublishedAnatomies } from '../lib/core/assets/published-anatomy.ts';
import { createCatalog } from '../lib/core/catalog/catalog.ts';
import { regionOverlapsFile } from '../lib/core/catalog/region-overlaps.ts';
import { loadClinicalCatalog } from '../lib/core/clinical/load.ts';
import { createCoordinateSpaces } from '../lib/core/coordinates/spaces.ts';
import { isIndependentTractReference } from '../lib/core/diffusion/presentation.ts';
import { failureNotice } from '../lib/core/i18n/errors.ts';
import { loadTemplateCopy, scanCopy, t } from '../lib/core/i18n/index.ts';
import { loadCircuitCatalog } from '../lib/core/learning/load.ts';
import { structureLabels } from '../lib/core/lesion/findings.ts';
import type { ReaderState } from '../lib/core/state/reader-state.ts';
import { createSceneCommands } from '../lib/core/state/scene-commands.ts';
import type { Engine } from '../lib/engine/api.ts';
import { createCatalogStore } from '../lib/state/catalog.svelte.ts';
import {
  createEngineSync,
  syncLessonTract,
  syncPaint,
  syncStrokeCases,
  syncPresentation,
} from '../lib/state/engine-sync.svelte.ts';
import { createCortexHold } from '../lib/state/cortex-hold.svelte.ts';
import { createMapOverlap } from '../lib/state/map-overlap.svelte.ts';
import { createMapReach } from '../lib/state/map-reach.svelte.ts';
import { createLesionStore } from '../lib/state/lesion.svelte.ts';
import { sectionRequest } from '../lib/state/section-request.svelte.ts';
import { createStrokeCasesStore } from '../lib/state/stroke-cases.svelte.ts';
import { createFtractStore } from '../lib/state/ftract.svelte.ts';
import { createCorticalLayersStore } from '../lib/state/cortical-layers.svelte.ts';
import { createRegionThicknessStore } from '../lib/state/cortical-thickness.svelte.ts';
import { createNetworks17Store } from '../lib/state/networks-17.svelte.ts';
import {
  createRegionOverlapsStore,
  syncRegionOverlaps,
} from '../lib/state/region-overlaps.svelte.ts';
import { createUserMapStore } from '../lib/state/user-map.svelte.ts';
import { pageUserScan } from '../lib/state/user-scan.svelte.ts';
import type { ScanFollower } from '../lib/state/user-scan.svelte.ts';
import { whenFree } from '../lib/ui/when-free.ts';
import {
  localAnatomy,
  localFiles,
  measuringLocalFiles,
  SCAN_ANATOMY,
} from '../lib/core/assets/local-anatomy.ts';
import { createHighlights, showOverLift } from '../lib/state/highlights.svelte.ts';
import { highlightStatus } from '../lib/core/state/paint.ts';
import { createLink } from '../lib/state/link.svelte.ts';
import { createPracticeStore } from '../lib/state/practice.svelte.ts';
import { createLessonStore } from '../lib/state/session.svelte.ts';
import { displayShortcutStatus, type DisplayShortcut } from '../lib/state/display-state.ts';
import { announceView, createView } from '../lib/state/view.svelte.ts';
import { announce } from '../lib/ui/announcer.svelte.ts';
import { FOCUS_TARGETS, rescueFocus } from '../lib/ui/focus.ts';
import { effectRoot } from './application.svelte.ts';
import type { App, World } from './application.svelte.ts';

/** Reader gestures on the 3D canvas can supersede the camera held for a scene return. */
function trackCameraGestures(engine: Engine, moved: () => void) {
  const { canvas, model } = engine;
  const events = new AbortController();
  const { signal } = events;
  const pressed = new Map<number, { x: number; y: number }>();
  canvas.addEventListener(
    'wheel',
    (event) => {
      if (event.deltaY) moved();
    },
    { passive: true, signal },
  );
  canvas.addEventListener(
    'pointerdown',
    (event) => {
      pressed.set(event.pointerId, { x: event.clientX, y: event.clientY });
    },
    { signal },
  );
  canvas.addEventListener(
    'pointermove',
    (event) => {
      const start = pressed.get(event.pointerId);
      if (!start || !event.buttons) return;
      // Match the 3D picker's movement threshold for a mouse or a rolling fingertip.
      const tapDistance = event.pointerType === 'touch' ? 12 : 5;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < tapDistance) return;
      start.x = event.clientX;
      start.y = event.clientY;
      moved();
    },
    { signal },
  );
  const release = (event: PointerEvent) => pressed.delete(event.pointerId);
  canvas.addEventListener('pointerup', release, { signal });
  canvas.addEventListener('pointercancel', release, { signal });
  canvas.addEventListener('lostpointercapture', release, { signal });
  canvas.addEventListener(
    'dblclick',
    (event) => {
      const box = canvas.getBoundingClientRect();
      if (model.seenAt([{ x: event.clientX - box.left, y: event.clientY - box.top }])[0]) moved();
    },
    { signal },
  );
  return () => events.abort();
}

/**
 * The stores over the engine and every controller, built once and shared: the scene commands'
 * intent counter, the excursions' remembered scenes and the link writer are each state that two
 * instances would split. What lives in the regions is reached through `app.ports`. The engine is
 * the world's from here on: disposing the app disposes it, even if this rejects.
 */
export async function composeWorld(
  app: App,
  engine: Engine,
  published: PublishedAnatomies,
): Promise<World> {
  app.defer(() => engine.dispose());
  const { session, language, keyPreference, stage, ports } = app;
  const { model, sections, camera } = engine;
  const { domains } = model;
  if (!domains) {
    throw new Error('This build publishes no neuropsychological domains for the Functions tab.');
  }
  const regions = createCatalog(model.manifest, session.state.lang, model.cabNp, domains.units);
  // The default brain must hold everything the catalogs name; another may lack some of it.
  const complete = model.manifest.anatomy.id === published.default;
  if (!complete) await loadTemplateCopy(model.manifest.anatomy.id);
  const clinical = await loadClinicalCatalog(model.manifest, domains.units, complete);
  const circuits = await loadCircuitCatalog(model.manifest, clinical, complete);
  // Disposed by a reopen meanwhile: nothing is built for an app that will not open.
  if (app.disposed) throw new Error('The app was disposed while its world was composed.');
  // A folder opens before it is measured: the MNI152 space, or why its warp was refused, completes
  // the coordinate spaces in place, which the Coordinate and Overlay tools read as they open.
  const measured = () => {
    if (model.manifest.anatomy.id !== SCAN_ANATOMY || measuringLocalFiles()) return;
    const { coordinate_spaces: whole } = JSON.parse(
      new TextDecoder().decode(localFiles()!.get('manifest.json')),
    ) as Pick<typeof model.manifest, 'coordinate_spaces'>;
    if (whole) Object.assign(model.manifest.coordinate_spaces!, whole);
  };
  measured();
  // Each space's field is published beside the manifest the engine opened (boot.ts).
  const spaces = model.manifest.coordinate_spaces;
  const coordinates = spaces
    ? createCoordinateSpaces(
        spaces,
        new URL(`${ASSET_BASE}models/${model.manifest.anatomy.id}/`, globalThis.location.href),
      )
    : null;

  // The scene commands read the session through `assemble`, which the store replaces with `state`.
  const commands = createSceneCommands({
    model,
    sections,
    session: {
      notify: session.notify,
      resolveNotice: session.resolveNotice,
      setSwitching: session.setSwitching,
      endSwitching: session.endSwitching,
      assemble: (modelState) => ({ ...modelState, ...session.state }),
    },
    // The stores are already current when a command returns.
    render() {},
  });

  let links: Links;
  // The scene a link's lesson found, handed to `holdBeforeLesson`, which captures through the reader.
  let handedScene: ReaderState | null = null;

  const { value: world, stop } = effectRoot(() => {
    const engineState = createEngineSync(engine);
    const lesson = createLessonStore(circuits);
    const view = createView({
      engine: engineState,
      session,
      lesson,
      anatomy: model.manifest.anatomy.id,
      referenceAnatomy: engine.tracts.anatomy,
    });
    // One see-through hold for everything drawn inside the cortex: a lesion's tract, stroke cases.
    const cortexHold = createCortexHold({
      get opacity() {
        return engine.model.settings.cortexOpacity;
      },
      setOpacity: (opacity) => engine.model.setCortexOpacity(opacity),
    });
    const lesion = createLesionStore({
      lesion: engine.lesion,
      onPlacementChange() {
        commands.cancelPlacementCut();
        session.resolveNotice('restore-lesion');
      },
      cortex: { hold: cortexHold, seeThrough: engine.tracts.defaultOpacity },
      associations: clinical.associations,
      structures: structureLabels(model.regions.values()),
      domains,
      deficitGroup: (id) => clinical.get(id).group,
    });
    const seeThrough = model.manifest.appearance.see_through_opacity;
    if (seeThrough === undefined) throw new Error('This build publishes no see-through opacity.');
    const strokeCases = createStrokeCasesStore({
      engine: engine.strokeCases,
      display: {
        hold: cortexHold,
        seeThrough,
        get color() {
          return engine.model.settings.surfaceColor;
        },
        setColor: (color) =>
          void engine.sections
            .setSurfaceColor(color)
            .catch((error: unknown) => console.error(error)),
      },
    });
    const userMap = createUserMapStore({
      engine: engine.userMap,
      display: {
        get color() {
          return engine.model.settings.surfaceColor;
        },
        setColor: (color) =>
          void engine.sections
            .setSurfaceColor(color)
            .catch((error: unknown) => console.error(error)),
      },
    });
    const modelDirectory = new URL(
      `${ASSET_BASE}models/${model.manifest.anatomy.id}/`,
      globalThis.location.href,
    );
    // Published beside the manifest; downloaded when a cortical region's measurements first open.
    const thicknessFile = model.manifest.cortical_thickness?.file;
    const regionThickness = createRegionThicknessStore({
      url: thicknessFile ? new URL(thicknessFile, modelDirectory) : null,
      regions: model.regions,
    });
    // Published beside the manifest; downloaded when a region's networks first open, or when the
    // cortex is first coloured by them.
    const networks17 = model.manifest.networks_17 ?? null;
    const regionNetworks17 = createNetworks17Store({
      url: networks17 ? new URL(networks17.file, modelDirectory) : null,
      regions: model.regions,
      record: networks17,
    });
    // Derived by the build from the comparisons the manifest declares; a reader's own scan has none.
    const regionOverlaps = createRegionOverlapsStore({
      url: model.manifest.atlas_comparisons?.length
        ? new URL(
            `${ASSET_BASE}${regionOverlapsFile(model.manifest.anatomy.id)}`,
            globalThis.location.href,
          )
        : null,
    });
    syncRegionOverlaps(view, regionOverlaps);
    // Published beside the manifest; downloaded when a Julich-Brain area's sheet first asks.
    const beside = (file: string | undefined) =>
      file
        ? new URL(
            file,
            new URL(`${ASSET_BASE}models/${model.manifest.anatomy.id}/`, globalThis.location.href),
          )
        : null;
    const corticalLayers = createCorticalLayersStore({
      url: beside(model.manifest.cortical_layers?.file),
      regions: model.regions,
    });
    const ftract = createFtractStore({
      url: beside(model.manifest.stimulation_ftract?.file),
      regions: model.regions,
    });
    // Drawn by the same sources as the paint, so they are set aside exactly when evidence is shown.
    const highlights = createHighlights({
      status: () =>
        highlightStatus(view.current, {
          domains,
          clinical,
          lesion: lesion.paint,
          connectivity: model.connectivity,
          disorders: model.disorders,
          mapsDrawn: userMap.drawnMaps.length,
        }),
      showPaint: () => showOverLift(session, lesion),
    });
    const practice = createPracticeStore();
    syncPaint(model, view, {
      domains,
      clinical,
      lesion,
      connectivity: model.connectivity,
      disorders: model.disorders,
      userMap,
      strokeCases,
      highlights,
      practice,
    });
    const mapOverlap = createMapOverlap({ engine: engine.userMap, view, userMap, domains });
    const mapReach = createMapReach({
      engine: engine.userMap,
      view,
      userMap,
      regions: model.regions,
    });
    syncStrokeCases(view, strokeCases);
    syncPresentation(engine, view, engineState);
    syncLessonTract(engine.tracts, view, circuits, (error) => commands.fail('streamlines', error));
    syncRouteGhost(model, view, circuits);
    const visualFieldMap = createVisualFieldMapStore(lesson);
    syncVisualFieldMap(engine.visualField, view, visualFieldMap);
    const bodyMap = createBodyMapStore();
    syncBodyMap(engine.bodyMap, view, bodyMap, (error) => commands.fail('bodyMap', error));
    syncLanguageNetwork(engine.languageNetwork, view, (error) =>
      commands.fail('languageNetwork', error),
    );
    const catalog = createCatalogStore(regions, view);
    // Before the first restore: a link that loads hidden regions then says their count once.
    const speech = announceView(view, (region, current) => regions.label(region.id, current).name);
    const link = createLink({
      engine,
      view,
      lesion,
      strokeCases,
      donorSections: sectionRequest,
      highlights,
      userMap,
      // Work that ends after the app is disposed still asks for a write: the address is the next app's.
      write: () => {
        if (!app.disposed) links.write();
      },
    });
    const context: AppContext = { engine, engineState, session, lesson, view, catalog, link };

    const reader: SceneReader = {
      capture: () => handedScene ?? links.captureReaderState(),
      apply: (target, current) => links.applyReaderState(target, current),
    };
    const excursions = createExcursions(context, {
      anatomy: regions,
      domains,
      clinical,
      circuits,
      commands,
      reader,
      shell: ports,
      mri: { show: ports.showMri, openPreparedPlane: ports.openPreparedPlane },
      panels: {
        openFunction: ports.openFunction,
        openDeficit: ports.openDeficit,
        openMri: ports.openLessonMri,
      },
      render: flushSync,
      lesion,
      strokeCases,
      userMap,
      // Read once both exist: the anatomy commands take the excursions' entry points.
      selectionIntent: () => anatomy.selectionIntent,
    });
    const anatomy = createAnatomyCommands(context, {
      commands,
      reader: excursions.inPlace,
      ui: {
        showDetail: ports.showDetail,
        showDetailInPlace: ports.showDetailInPlace,
        showList: ports.showList,
        revealOnSelect: ports.revealOnSelect,
        readingPlace: ports.readingPlace,
        restoreReadingPlace: ports.restoreReadingPlace,
        markReadingPlace: ports.markReadingPlace,
        dismissHelp: stage.retireHint,
      },
      chooseExplorer: excursions.chooseExplorer,
      frameLandmark: excursions.focusLandmark,
      afterReset: excursions.afterReset,
      returnPaint: excursions.returnPaint,
      displayBaseline: () => excursions.displayBaseline,
      cortexSurface: userMap,
    });
    links = createLinks({
      engine,
      session,
      lesson,
      view,
      lesion,
      strokeCases,
      donorSections: sectionRequest,
      highlights,
      userMap,
      coordinates,
      link,
      commands,
      clinical,
      circuits,
      hooks: {
        chooseExplorer: excursions.chooseExplorer,
        tractsExcursionOpen: () => excursions.tractsHeld,
        keepTracts: excursions.keepTracts,
        forgetScenes() {
          excursions.forget();
          anatomy.forgetFollowed();
          practice.drop();
        },
        hidInternal: () => excursions.hidInternal,
        keepInternalHidden: excursions.keepInternalHidden,
        frameDeficit: excursions.frameDeficit,
        rememberLessonScene(scene) {
          handedScene = scene;
          try {
            excursions.holdBeforeLesson();
          } finally {
            handedScene = null;
          }
        },
        openLandmark: excursions.openLandmark,
        holdRoute: excursions.holdRoute,
        routeOpacity: () => excursions.routeOpacity,
        readerOpacity: excursions.readerOpacity,
        revealInTree(id) {
          const group = catalog.groups.find((entry) =>
            entry.rows.some((row) => row.region.id === id),
          );
          if (group && !view.current.expanded.has(group.key)) session.toggleGroup(group.key);
        },
        showDetail: ports.showDetailInPlace,
        openFunction: ports.openFunction,
        openDeficit: ports.openDeficit,
        showTracts: ports.showTracts,
        sayMap: ports.sayMap,
      },
      followLanguage: language.follow,
      defaultAnatomy: published.default,
      page: globalThis,
      reopen: app.reopen,
      embedded: app.embed !== null,
    });
    // A later build of the open scan is drawn once the reader is out of any dialog and field.
    let showing: { staged: 'atlases' | 'lobules'; stop: () => void } | null = null;
    app.defer(() => showing?.stop());
    // The app opens again on the scan as its registration begins, so the page's one store is followed.
    // A disposed app does nothing: the app that next follows decides from its own view (`follow`).
    const follower: ScanFollower = {
      open() {
        if (app.disposed) return;
        // The scan takes the reader's view, not a question's.
        if (practice.round) void practice.leave().then(links.openScan);
        else links.openScan();
      },
      // An app that shows another subject gives way to the scan only when the reader opens it.
      showPlaced(placed) {
        if (app.disposed || view.current.anatomy !== SCAN_ANATOMY) return;
        if (placed === 'nextbrain') links.showStaged(placed);
        else app.reopen();
      },
      registered(staged) {
        if (app.disposed || view.current.anatomy !== SCAN_ANATOMY) return;
        showing?.stop();
        // The registration's build holds the lobules too: lobules still waiting are shown with it.
        const shown = showing?.staged === 'lobules' ? 'lobules' : staged;
        showing = { staged: shown, stop: whenFree(() => links.showStaged(shown)) };
      },
      // An app that shows another subject holds no wording for a scan, and is about to give way.
      registrationFailed(failure) {
        if (app.disposed || view.current.anatomy !== SCAN_ANATOMY) return false;
        const copy = scanCopy(view.current.lang);
        void import('../lib/core/user-scan/scan-error.ts').then(({ registrationReason }) =>
          session.notify({ kind: 'error', text: registrationReason(copy, failure) }),
        );
        return true;
      },
      measured,
    };
    const userScan = pageUserScan(follower);
    return {
      ...context,
      followScan: () => userScan.follow(follower),
      // A kept scan removed, in this page or another tab, leaves the list; a scan open here stays.
      get anatomies() {
        return localAnatomy() || userScan.kept
          ? published.anatomies
          : published.anatomies.filter(({ id }) => id !== SCAN_ANATOMY);
      },
      regions,
      clinical,
      circuits,
      commands,
      anatomy,
      excursions,
      links,
      speech,
      lesion,
      strokeCases,
      userMap,
      userScan,
      highlights,
      practice,
      corticalLayers,
      ftract,
      regionThickness,
      regionNetworks17,
      regionOverlaps,
      mapOverlap,
      mapReach,
      visualFieldMap,
      bodyMap,
      coordinates:
        coordinates &&
        createCoordinatePlacement({
          coordinates,
          lesion,
          engine,
          commands,
          ui: {
            showAnatomy() {
              excursions.chooseExplorer('anatomy');
              anatomy.selectRegion(null);
            },
            showDetail() {
              flushSync();
              ports.showDetailInPlace();
            },
            showView(name) {
              if (!session.setView(name, { keepNotice: true }))
                throw new Error(`Unknown view: ${name}`);
            },
            sayLesionReplaced() {
              session.notify({
                kind: 'info',
                text: t(session.state.lang, 'coordinate').replacedLesion,
                key: 'restore-lesion',
                action: 'restore-lesion',
              });
            },
            sayLesionRestored() {
              session.notify(null);
              session.notify({
                kind: 'info',
                text: t(session.state.lang, 'coordinate').lesionRestored,
              });
            },
          },
        }),
    };
  });
  app.defer(stop);

  const { view } = world;

  // Only keyboard commands need this feedback. The Display controls report their own
  // pressed state. Check what actually changed, including after a cord download or cut.
  function displayKey<T>(setting: DisplayShortcut, apply: (value: T) => unknown) {
    let latest = 0;
    return (value: T) => {
      const request = ++latest;
      const before = view.current;
      const report = () => {
        if (app.world !== world || request !== latest) return;
        const current = view.current;
        if (before[setting] === current[setting]) return;
        // Keep the notice that names a selection the change cleared.
        if (before.selectedRegion && !current.selectedRegion) return;
        announce(displayShortcutStatus(current, setting));
      };
      const pending = apply(value);
      if (pending instanceof Promise) void pending.then(report);
      else report();
    };
  }

  app.defer(
    trackCameraGestures(engine, session.cameraMoved),
    engine.on('contextLost', () => session.setContextLost()),
    engine.on('contextRestored', () => session.setContextRestored()),
    // A download the model started by itself failed: the white-matter envelopes.
    engine.on('loadError', (error) =>
      session.notify(failureNotice(error, session.state.lang, 'whiteMatter')),
    ),
    engine.on('pick', ({ id, point }) => {
      const { round } = world.practice;
      if (round) round.pick(id, point);
      else world.anatomy.pickRegion(id);
    }),
    engine.on('cameraSettled', () => world.excursions.cameraRested()),
    engine.on('visualFieldPoint', ({ reading, visualArea }) =>
      world.visualFieldMap.read(reading, visualArea),
    ),
    // Deficits' index opens its own report. Elsewhere the report is Anatomy's detail. An open lesson
    // stays in front, and a phone's sheet stays down. Show the report reaches it from either place.
    engine.on('lesionPoint', ({ point }) => {
      const { explorer, lesson, selectedDeficit } = view.current;
      if (explorer === 'circuits' && lesson.circuit) {
        world.lesion.place(point);
        return;
      }
      if (explorer !== 'deficits' || selectedDeficit) world.excursions.chooseExplorer('anatomy');
      world.anatomy.selectRegion(null);
      world.lesion.place(point);
      flushSync();
      ports.showDetailInPlace();
    }),
    // The keys act once the model has loaded, never during a failed start.
    installKeymap({
      canvas: engine.canvas,
      state() {
        const {
          explorer,
          selectedRegion,
          selectedFunction,
          selectedDeficit,
          cortexVisible,
          internalVisible,
          spinalCordVisible,
          hemisphere,
          exploded,
          namesShown,
          dissectionCanUndo,
        } = view.current;
        return {
          explorer,
          selectedRegion,
          selectedFunction,
          selectedDeficit,
          cortexVisible,
          internalVisible,
          spinalCordVisible,
          hemisphere,
          exploded,
          namesShown,
          explodable: !visualFieldMapOpen(view.current),
          singleKeys: keyPreference.enabled,
          mprOpen: ports.mprOpen(),
          shortcutsOpen: ports.shortcutsOpen(),
          focusInDetail: ports.focusInDetail(),
          // A practice question's scene, like the tract reference, takes the camera's keys alone.
          tractReferenceActive:
            isIndependentTractReference(view.current) || world.practice.round !== null,
          dissectionCanUndo,
        };
      },
      commands: {
        back: ports.back,
        clearSelection: () => void world.anatomy.clearSelection(),
        closeFunction: world.excursions.closeFunction,
        closeDeficit: world.excursions.closeDeficit,
        rescueFocus: () => void rescueFocus(FOCUS_TARGETS.activeTab),
        toggleShortcuts: ports.toggleShortcuts,
        focusSearch: ports.focusSearch,
        walkTree: ports.walkTree,
        chooseView(name, options) {
          stage.retireHint();
          if (!session.setView(name)) throw new Error(`Unknown view: ${name}`);
          camera.applyView(name, options);
        },
        openMpr: ports.openMpr,
        closeMpr: ports.closeMpr,
        toggleFocus: displayKey('focused', world.anatomy.toggleFocus),
        isolateSelection: displayKey('isolatedRegion', world.anatomy.isolateSelection),
        setCortexVisible: displayKey('cortexVisible', world.anatomy.setCortexVisible),
        setInternalVisible: displayKey('internalVisible', world.anatomy.setInternalVisible),
        setSpinalCordVisible: displayKey('spinalCordVisible', world.anatomy.setSpinalCordVisible),
        setHemisphere: displayKey('hemisphere', world.anatomy.setHemisphere),
        setExploded: displayKey('exploded', world.anatomy.setExploded),
        setNamesShown: displayKey('namesShown', session.setNamesShown),
        // The engine remembers the zoom after each.
        orbitBy(turn) {
          session.cameraMoved();
          camera.orbitBy(turn);
        },
        panBy(pan) {
          session.cameraMoved();
          camera.panBy(pan);
        },
        dolly(factor) {
          session.cameraMoved();
          camera.dolly(factor);
        },
        undoDissection: world.anatomy.undoDissection,
      },
    }),
  );
  return world;
}
