import type { CircuitMap } from '../core/learning/session.ts';
import { START_DOT } from '../state/visual-field-map.svelte.ts';
import { ALL_DOMAINS, validComparison } from '../core/catalog/neuropsych-domains.ts';
import type { ClinicalCatalog } from '../core/clinical/catalog.ts';
import { UNSTATED } from '../core/coordinates/spaces.ts';
import { NEXTBRAIN_LEVEL, SCAN_ANATOMY, SUBREGION_LEVEL } from '../core/assets/local-anatomy.ts';
import { tractCatalog } from '../core/diffusion/catalogs.ts';
import type { Coordinates } from '../core/coordinates/spaces.ts';
import { codeOf, linkNotice } from '../core/i18n/errors.ts';
import { t } from '../core/i18n/index.ts';
import type { Circuit, CircuitCatalog, Landmark } from '../core/learning/catalog.ts';
import { checkLink } from '../core/state/link-check.ts';
import type { KnownLinkIds } from '../core/state/link-check.ts';
import { sameSubject } from '../core/state/link-writer.ts';
import { applyReaderState as applyScene, readerState } from '../core/state/reader-state.ts';
import type { ReaderState } from '../core/state/reader-state.ts';
import { publishesSpinalCord } from '../core/state/scene-commands.ts';
import type { SceneCommands } from '../core/state/scene-commands.ts';
import { PARAMS, decodeState, encodeState } from '../core/state/url-state.ts';
import { mapFileReason } from '../core/user-map/map-file-error.ts';
import type { Engine, MoveOptions } from '../engine/api.ts';
import { VIEW_DIRECTIONS, viewForRestoredCut } from '../engine/render/camera-views.ts';
import { gatherersAt } from '../engine/tissues/palette.ts';
import type { HighlightsStore } from '../state/highlights.svelte.ts';
import type { LesionStore } from '../state/lesion.svelte.ts';
import type { StrokeCasesStore } from '../state/stroke-cases.svelte.ts';
import type { LinkStore } from '../state/link.svelte.ts';
import type { LessonStore, SessionStore } from '../state/session.svelte.ts';
import type { MapLayer, UserMapStore } from '../state/user-map.svelte.ts';
import type { ViewStore } from '../state/view.svelte.ts';
import { MODES } from '../types/constants.ts';
import type {
  Explorer,
  Language,
  LinkInput,
  LinkState,
  LinkedMap,
  ViewName,
} from '../types/index.ts';

/** Failures of a linked image that asking NeuroVault again can cure. */
const RETRIED: ReadonlySet<unknown> = new Set(['asset-fetch', 'noImage']);

const CUT_LINKS: ReadonlySet<string> = new Set(['sagittal', 'coronal', 'axial', 'oblique']);

/**
 * What restoring a link asks of the other controllers: the explorer, lesson and excursion
 * state they own. Each is the legacy call made at that point in `restoreLink` (app.js:2013-2077).
 */
export interface LinkHooks {
  /** Switch the workspace to an explorer, ending or beginning the Tracts excursion (app.js:1047). */
  chooseExplorer(explorer: Explorer): void;
  /** The tracts are drawn, on Tracts or kept on another tab: the cortex was made translucent for them (app.js:2021). */
  tractsExcursionOpen(): boolean;
  /** Keep the tracts drawn on the other tabs, or let them go. */
  keepTracts(keep: boolean): void;
  /** Forget the scenes kept to return to after an excursion and after a lesson (app.js:2043-2044). */
  forgetScenes(): void;
  /** Keep the scene as it now stands (`captureReaderState()`), to return to when the lesson a link opened is left (app.js:2061). */
  rememberLessonScene(scene: ReaderState): void;
  /** Draw, select and frame a lesson's landmark; false once a later command took over (app.js:1311). */
  openLandmark(step: Landmark, current: () => boolean): Promise<boolean>;
  /** Hold a lesson's whole route over the link's own scene, camera and selection: the cortex seen through. */
  holdRoute(circuit: Circuit): void;
  /** The reader's own cortex opacity, while the whole route on screen sees through it. */
  routeOpacity(): number | null;
  /** Open the tree branch that holds a region (app.js:527). */
  revealInTree(id: string): void;
  /** Show the workspace's detail, without raising a phone's sheet over the camera (app.js:2072). */
  showDetail(): void;
  openFunction(id: string): void;
  openDeficit(id: string): void;
  /** Draw exactly these bundles on the Tracts tab, under its own busy and failure handling. */
  showTracts(ids: readonly string[]): Promise<void>;
}

export interface LinksOptions {
  engine: Engine;
  session: SessionStore;
  lesson: LessonStore;
  view: ViewStore;
  lesion: Pick<
    LesionStore,
    | 'sphere'
    | 'mode'
    | 'selectedTract'
    | 'heldOpacity'
    | 'restore'
    | 'remove'
    | 'coordinate'
    | 'placeCoordinate'
  >;
  /** The stroke cases on the stage, which the link carries beside the lesion. */
  strokeCases: Pick<
    StrokeCasesStore,
    'available' | 'chosen' | 'show' | 'clear' | 'known' | 'heldOpacity' | 'heldColor'
  >;
  /** The reader's highlights, which the link carries and a link replaces. */
  highlights: Pick<HighlightsStore, 'list' | 'status' | 'replace'>;
  /** The overlays, of which the link carries the NeuroVault images. */
  userMap: Pick<UserMapStore, 'available' | 'linked' | 'heldColor' | 'place' | 'removeLinked'>;
  /** The anatomy's published coordinate spaces, or null when it publishes none. */
  coordinates: Pick<Coordinates, 'metadata' | 'map'> | null;
  /** The writer from `createLink`: hold, release, schedule and cancel. */
  link: Pick<LinkStore, 'hold' | 'release' | 'schedule' | 'cancel'>;
  commands: Pick<
    SceneCommands,
    | 'begin'
    | 'loadAtlas'
    | 'loadDetail'
    | 'showSpinalCord'
    | 'loadSupplemental'
    | 'applySurfaceColor'
    | 'showAtlasBorders'
    | 'cut'
  >;
  clinical: Pick<ClinicalCatalog, 'search'>;
  circuits: Pick<CircuitCatalog, 'all' | 'get'>;
  hooks: LinkHooks;
  /**
   * Make the page's language the link's, without saving it as the reader's choice (`<html lang>`,
   * WCAG 3.1.1); a saved choice wins over it. Returns the language in effect.
   */
  followLanguage(lang: Language): Language;
  /** The anatomy a link without one opens (the published default). */
  defaultAnatomy: string;
  /** The page whose address bar carries the link. */
  page: Pick<Window, 'history' | 'location'>;
  /** Opens the anatomy the address now names: another page, or this one started again (`App.reopen`). */
  reopen: () => void;
  /** The page is a frame in a course page: its link keeps `embed=1`, so a reload stays one. */
  embedded?: boolean;
}

/**
 * Link restore and writing: the scene as a link carries it, and a decoded link applied to the
 * scene field by field. The camera's own parts (`restoreCamera`, `placeOrbit`, `orbitLink`) are the
 * engine's.
 *
 * Create `announceView` before the first `restore`. Its speech starts with no hidden count, so
 * the first view it sees only records one; a link that loads hidden regions then changes it and
 * the count is said once. Created after the link is applied, the restored count is never said.
 */
export function createLinks({
  engine,
  session,
  lesson,
  view,
  lesion,
  strokeCases,
  highlights,
  userMap,
  coordinates,
  link,
  commands,
  clinical,
  circuits,
  hooks,
  followLanguage,
  defaultAnatomy,
  page,
  reopen,
  embedded = false,
}: LinksOptions) {
  const { model, sections, camera } = engine;
  const { domains } = model;
  if (!domains) {
    throw new Error('This build publishes no neuropsychological domains for the Functions tab.');
  }

  const tractBundles = tractCatalog(engine.tracts.anatomy).bundles;
  const initialTracts = tractBundles.filter((bundle) => bundle.initial).map(({ id }) => id);
  /** The bundles a restore is still drawing, which the link keeps meanwhile. */
  let restoringTracts: { ids: readonly string[] } | null = null;

  const functions = new Set([
    ALL_DOMAINS,
    ...domains.domains.map((domain) => domain.id),
    ...(domains.search?.terms.keys() ?? []),
  ]);
  const known: KnownLinkIds = {
    atlases: new Set(model.manifest.atlases.map((entry) => entry.id)),
    details: new Set(model.manifest.detail_levels.map((entry) => entry.id)),
    views: new Set(Object.keys(VIEW_DIRECTIONS)),
    explorers: new Set(MODES),
    surfaceColors: new Set([
      'tissue',
      'mri',
      'lobe',
      'atlas',
      'lobe-regions',
      ...(model.manifest.networks ? ['network'] : []),
      ...(model.manifest.networks_17 ? ['network-17'] : []),
      ...(model.cabNp ? ['cab-np'] : []),
      ...(model.manifest.arterial_territories ? ['territory'] : []),
      ...(model.manifest.striatal_networks ? ['striatal'] : []),
      ...(model.manifest.cerebellar_functions ? ['cerebellar'] : []),
      ...(model.manifest.cortical_thickness ? ['thickness'] : []),
      ...(model.manifest.appearance.field_ranges?.['_SULC'] ? ['sulc'] : []),
    ]),
    borders: new Map(
      Object.entries(model.manifest.atlas_borders?.files ?? {}).map(([shown, overlays]) => [
        shown,
        new Set(Object.keys(overlays)),
      ]),
    ),
    functions: {
      has: (id: string) => functions.has(id) || validComparison(domains, id),
    },
    regions: model.regions,
    gatherers: gatherersAt(model.regions, 'nextbrain'),
    deficits: new Set(clinical.search('', 'en').map((deficit) => deficit.id)),
    circuits: new Map(circuits.all.map((circuit) => [circuit.id, circuit.steps.length])),
    maps: new Set([
      ...(model.manifest.retinotopy ? ['visual-field'] : []),
      ...(model.manifest.body_map ? ['body-map'] : []),
      ...(model.manifest.language_network ? ['language-network'] : []),
    ]),
    spinalCord: publishesSpinalCord(model.manifest),
    // Read as a link is checked: a folder's measures add its MNI152 space after it opens.
    coordinateSpaces: {
      has: (id: string) =>
        coordinates !== null &&
        (id === UNSTATED || coordinates.metadata.spaces.some((space) => space.id === id)),
    },
    neurovault:
      userMap.available && coordinates !== null && model.manifest.anatomy.id !== SCAN_ANATOMY,
    tracts: new Set(tractBundles.map(({ id }) => id)),
    lesionBundles: (sphere) => engine.lesion.tractBundles(sphere),
  };

  /** The ticked bundles in catalog order; null while they are the initial ones, which a tab not yet loaded draws. */
  function tractsState(): string[] | null {
    let ids: readonly string[] = initialTracts;
    if (restoringTracts) ids = restoringTracts.ids;
    else if (engine.tracts.ready) {
      const visible = new Set(
        engine.tracts
          .snapshot()
          .filter((bundle) => bundle.visible)
          .map((bundle) => bundle.catalogId),
      );
      ids = tractBundles.filter(({ id }) => visible.has(id)).map(({ id }) => id);
    }
    const initial =
      ids.length === initialTracts.length && ids.every((id) => initialTracts.includes(id));
    return initial ? null : [...ids];
  }

  /** The Tracts tab draws the link's bundles in the background; the link keeps them until it has. */
  function restoreTracts(ids: readonly string[]) {
    const restoring = { ids };
    restoringTracts = restoring;
    void hooks.showTracts(ids).finally(() => {
      if (restoringTracts === restoring) restoringTracts = null;
      link.schedule();
    });
  }

  /** Opens a link's image in the background, and says when it failed or still needs a threshold. */
  async function openMap(map: MapLayer, image: LinkedMap) {
    await map.open(image);
    const { state } = map;
    // Removed or replaced while it was read: there is nothing to say of it.
    if (map.image !== image.image || state.status === 'loading' || state.status === 'empty') return;
    const { lang } = session.state;
    const copy = t(lang, 'overlay');
    if (state.status === 'error') {
      session.notify({
        kind: 'error',
        text: `${copy.failed(state.name)} ${mapFileReason(copy, t(lang, 'errors'), state.error)}`,
        ...(RETRIED.has(codeOf(state.error)) && {
          action: 'retry',
          retry: () => void openMap(map, image),
        }),
      });
    } else if (!map.drawn) session.notify({ kind: 'info', text: copy.waiting(state.name) });
  }

  /** The plane is not session state. It still belongs in the link (app.js:1754). */
  function cutState(): Partial<LinkInput> {
    const cut = sections.state;
    if (!CUT_LINKS.has(cut.mode)) return {};
    const [x, y, z] = cut.crosshair;
    const normal = sections.frame.normal;
    return {
      cut: cut.mode,
      cutOffset: x * normal[0] + y * normal[1] + z * normal[2],
      cutReverse: cut.reverse,
      cutTilt: cut.tilt,
      cutAzimuth: cut.azimuth,
    };
  }

  /**
   * Everything the link carries. The brain is fixed for the life of the page, so it is not
   * session state, but region ids are shared between brains and a link without it reopens
   * someone else's anatomy (app.js:1768).
   */
  function linkState(): Partial<LinkInput> {
    const current = view.current;
    const neurovault = userMap.linked;
    const { explorer } = current;
    // The session keeps a tab's open item for the reader's return; the link names it only from its tab.
    const circuit = explorer === 'circuits' ? current.lesson.circuit : null;
    const map = explorer === 'circuits' ? (current.lesson.map ?? null) : null;
    return {
      ...current,
      selectedFunction: explorer === 'functions' ? current.selectedFunction : null,
      paintFrom: explorer === 'functions' && current.selectedFunction ? current.paintFrom : null,
      selectedDeficit: explorer === 'deficits' ? current.selectedDeficit : null,
      ...cutState(),
      circuit,
      circuitStep: circuit ? current.lesson.step : 0,
      circuitRoute: circuit ? current.lesson.route : false,
      circuitMap: map,
      mapDot: map ? current.lesson.dot! : null,
      orbit: camera.orbitLink(),
      mriWindow: sections.mriWindowLink(),
      // The see-through cortex the drawn streamlines, stroke cases or route asked for comes back with them.
      cortexOpacity:
        lesion.heldOpacity ??
        strokeCases.heldOpacity ??
        (circuit && current.lesson.route ? hooks.routeOpacity() : null) ??
        current.cortexOpacity,
      surfaceColor:
        strokeCases.heldColor ??
        (neurovault.length ? userMap.heldColor : null) ??
        current.surfaceColor,
      // A coordinate's sphere travels as the coordinate; its landing is the field's to find again.
      lesion:
        lesion.sphere && !lesion.coordinate
          ? { centre: [...lesion.sphere.centre], radius: lesion.sphere.radius }
          : null,
      lesionMode: lesion.mode,
      lesionTract: lesion.coordinate ? null : lesion.selectedTract,
      coordinate: lesion.coordinate && [...lesion.coordinate.entered],
      coordinateSpace: lesion.coordinate?.space ?? null,
      // Cases are a region's; a link without the region would not show them.
      strokeCases:
        strokeCases.chosen.length && current.selectedRegion ? [...strokeCases.chosen] : null,
      // Lifted under a masthead colour they are not on the stage, so the link opens on that colour.
      highlights:
        highlights.list.length && highlights.status !== 'lifted' ? [...highlights.list] : null,
      tracts: explorer === 'diffusion' || hooks.tractsExcursionOpen() ? tractsState() : null,
      neurovault: neurovault.length ? neurovault : null,
      embed: embedded,
    };
  }

  /** replaceState, not push: the back button is not a camera undo stack (app.js:243). */
  function write() {
    const hash = encodeState(linkState());
    page.history.replaceState(
      null,
      '',
      hash ? `#${hash}` : page.location.pathname + page.location.search,
    );
  }

  /**
   * Another brain is another set of assets, so this re-enters through the URL rather than
   * mutating the model in place. The reader keeps their atlas, cut, view, panel and language;
   * selection, dissection, the exact camera and the MRI window belong to the current subject's
   * parcels and intensities (app.js:636).
   */
  function switchAnatomy(id: string) {
    if (id === view.current.anatomy) return;
    openAnatomy(id);
  }

  /** Opens the scan the reader's file was just built into: another brain, also over an earlier scan. */
  const openScan = () => openAnatomy(SCAN_ANATOMY);

  /**
   * Opens the scan again on its staged build, with the view as it is now: on the CerebNet lobules'
   * or NextBrain's level where the build adds it. NextBrain's draws the lobules too, so they leave it
   * shown.
   */
  function showStaged(staged: 'atlases' | 'lobules' | 'nextbrain') {
    link.cancel();
    const state = linkState();
    const detail =
      staged === 'nextbrain'
        ? NEXTBRAIN_LEVEL
        : staged === 'lobules' && state.detail !== NEXTBRAIN_LEVEL
          ? SUBREGION_LEVEL
          : state.detail;
    page.history.replaceState(null, '', `#${encodeState({ ...state, detail })}`);
    reopen();
  }

  function openAnatomy(id: string) {
    link.cancel();
    const hash = encodeState({
      ...linkState(),
      anatomy: id,
      selectedRegion: null,
      focused: false,
      focusKeepsCortex: false,
      strokeCases: null,
      isolatedRegion: null,
      hiddenRegions: new Set(),
      orbit: null,
      mriWindow: null,
      // The reader's scan publishes one atlas and one level of its own: it opens on them.
      ...(id === SCAN_ANATOMY && {
        atlas: undefined,
        detail: undefined,
        internalSystem: undefined,
        neurovault: null,
      }),
    });
    // Replaced, not pushed: Back must not return to a link for the brain just left.
    page.history.replaceState(null, '', `#${hash}`);
    reopen();
  }

  function applyView(name: ViewName, movement: MoveOptions) {
    if (!session.setView(name)) throw new Error(`Unknown view: ${name}`);
    camera.applyView(name, movement);
  }

  /** The layers on screen, which a scene without its own keeps (app.js:749). */
  const loadedLayers = () => ({
    atlas: model.settings.atlas,
    detail: model.settings.detail,
  });

  /** The scene as its link carries it, plus the exact camera a link leaves out (app.js:754). */
  function captureReaderState(): ReaderState {
    return readerState(
      {
        ...view.current,
        ...cutState(),
        mriWindow: sections.mriWindowLink(),
        camera: camera.capture(),
      },
      loadedLayers(),
    );
  }

  /** Apply a whole scene under `current`; returns the steps that failed, each with its link fields (app.js:770). */
  function applyReaderState(
    target: ReaderState,
    current: () => boolean,
    movement: MoveOptions = {},
  ) {
    const initialView = session.cameraRevision;
    let keepCamera = false;
    return applyScene(target, {
      model,
      sections,
      commands,
      current,
      revealInTree: hooks.revealInTree,
      applyCamera: () => {
        // A saved scene can take another download. A view chosen in the meantime stays in front.
        keepCamera ||= typeof target.camera === 'object' && session.cameraRevision !== initialView;
        if (keepCamera) return;
        if (target.camera === 'cut' && sections.active) {
          const faced = camera.faceCut(movement);
          if (faced) session.setView(faced);
        } else if (target.camera === 'cut' || target.camera === 'view') {
          applyView(target.view as ViewName, movement);
        } else {
          session.setView(target.view);
          camera.restore(target.view as ViewName, target.camera, movement);
        }
      },
      applyOrbit: (orbit) => {
        if (!keepCamera) camera.placeOrbit(orbit, movement);
      },
    });
  }

  /**
   * Apply a decoded link to the anatomy on screen, field by field. Returns the link parameters
   * that were not applied, or null when a later command took over. The address bar keeps the
   * link until it has settled; the caller ends the notice hold with `report`.
   */
  async function restore(
    { state: linked, rejected }: { state: Partial<LinkState>; rejected: string[] },
    movement: MoveOptions,
  ): Promise<string[] | null> {
    const current = commands.begin();
    link.hold(current);
    // Released by the caller once the scene has settled, with the link's own notice.
    session.holdNotices();
    try {
      const { state: valid, rejected: unknown } = checkLink(linked, known);
      // End the Tracts excursion before the link applies its own display settings.
      if (hooks.tractsExcursionOpen() && valid.explorer !== 'diffusion') {
        hooks.keepTracts(false);
        hooks.chooseExplorer(valid.explorer ?? 'anatomy');
      }
      const notApplied = [...rejected, ...unknown];
      const atlas = valid.atlas ?? model.manifest.atlases[0]!.id;
      const target = readerState(
        {
          ...valid,
          // Without a view of its own, the link faces its cut, as choosing the cut does.
          camera: viewForRestoredCut({
            cut: valid.cut,
            reverse: valid.cutReverse,
            view: valid.view as ViewName | undefined,
          })
            ? 'cut'
            : 'view',
        },
        { atlas, detail: model.defaultDetail },
      );
      // Cases and images shown now give the display back first, so the link's own display is what lands.
      if (strokeCases.chosen.length) strokeCases.clear();
      userMap.removeLinked();
      const failures = await applyReaderState(target, current, movement);
      if (!current()) return null;
      const present = new Set(Object.keys(linked).map((key) => PARAMS[key]));
      for (const { fields, error } of failures) {
        console.error(error);
        const named = fields.filter((field) => present.has(field));
        notApplied.push(...(named.length ? named : fields.slice(0, 1)));
      }
      hooks.forgetScenes();
      // Kept first, so the tab the link opens holds them over the link's own display.
      hooks.keepTracts(valid.keepTracts ?? false);
      // A link is a whole scene: one without names takes them off.
      session.setNamesShown(valid.namesShown ?? false);
      hooks.chooseExplorer(valid.explorer ?? 'anatomy');
      session.setFunction(valid.selectedFunction ?? null);
      session.setPaintFrom(valid.selectedFunction ? (valid.paintFrom ?? null) : null);
      session.setDeficit(valid.selectedDeficit ?? null);
      if (valid.circuit) {
        lesson.start(valid.circuit);
        lesson.go(valid.circuitStep ?? 0);
      } else if (valid.circuitMap) {
        // The link carries the map's own scene; the map comes back over it, on its dot.
        if (valid.circuitMap === 'visual-field') {
          lesson.openMap('visual-field', valid.mapDot ?? START_DOT);
        } else lesson.openMap(valid.circuitMap as CircuitMap);
      } else {
        lesson.close();
      }
      const { explorer, selectedFunction, selectedDeficit } = session.state;
      if (explorer === 'diffusion' || hooks.tractsExcursionOpen()) {
        restoreTracts(valid.tracts ?? initialTracts);
      }
      // The drawn streamlines belong to the lesion's report, on Anatomy.
      const tract = explorer === 'anatomy' ? (valid.lesionTract ?? null) : null;
      if (valid.lesionTract && !tract) notApplied.push(PARAMS.lesionTract!);
      if (valid.lesion) lesion.restore(valid.lesion, valid.lesionMode ?? 'lesion', tract);
      else if (valid.coordinate) {
        const placed = { entered: valid.coordinate, space: valid.coordinateSpace! };
        let landing: Awaited<ReturnType<Coordinates['map']>> = null;
        try {
          landing = await coordinates!.map(placed.entered, placed.space);
        } catch (error) {
          console.error(error);
        }
        if (!current()) return null;
        if (landing) lesion.placeCoordinate(placed, landing, coordinates!.metadata.radius_mm);
        else {
          notApplied.push(PARAMS.coordinate!, PARAMS.coordinateSpace!);
          if (lesion.sphere) lesion.remove();
        }
      } else if (lesion.sphere) lesion.remove();
      if (valid.strokeCases) {
        let known = false;
        if (strokeCases.available) {
          try {
            known = await strokeCases.known(valid.strokeCases);
          } catch (error) {
            console.error(error);
          }
          if (!current()) return null;
        }
        if (known) strokeCases.show(valid.strokeCases);
        else notApplied.push(PARAMS.strokeCases!);
      }
      // A link is a whole scene: one without highlights clears the reader's.
      highlights.replace(valid.highlights ?? []);
      if (valid.neurovault) {
        const placed = userMap.place(valid.neurovault);
        if (placed) for (const [map, image] of placed) void openMap(map, image);
        else notApplied.push(PARAMS.neurovault!);
      }
      // A lesson linked without its landmark opens on it, as choosing that step does; one linked on
      // its whole route holds it over the link's own scene. Leaving either returns to the link.
      if (
        explorer === 'circuits' &&
        valid.circuit &&
        (valid.circuitRoute || !valid.selectedRegion)
      ) {
        const { circuit, step } = lesson.state;
        hooks.rememberLessonScene(captureReaderState());
        try {
          if (valid.circuitRoute) {
            hooks.holdRoute(circuits.get(circuit!));
            lesson.showRoute();
          } else if (!(await hooks.openLandmark(circuits.get(circuit!).steps[step]!, current))) {
            return null;
          }
        } catch (error) {
          console.error(error);
          notApplied.push(valid.circuitRoute ? PARAMS.circuitRoute! : 'step');
        }
      }
      // The panel opens on what the link names, without raising a phone's sheet over its camera.
      if (
        (explorer === 'functions' && selectedFunction) ||
        (explorer === 'deficits' && selectedDeficit) ||
        (explorer === 'circuits' && (valid.circuit || valid.circuitMap)) ||
        // The lesion's report is Anatomy's detail while no region is selected, and Deficits' while no
        // deficit is open either.
        (explorer === 'anatomy' && (valid.lesion || lesion.coordinate) && !valid.selectedRegion) ||
        (explorer === 'deficits' && valid.lesion && !lesion.coordinate && !valid.selectedRegion)
      ) {
        hooks.showDetail();
      }
      // A link naming a function or deficit but no atlas was not written from a view of it, so the
      // item is opened as choosing it opens it: its regions drawn, painted and framed.
      if (!valid.atlas && explorer === 'functions' && selectedFunction) {
        hooks.openFunction(selectedFunction);
      }
      if (!valid.atlas && explorer === 'deficits' && selectedDeficit) {
        hooks.openDeficit(selectedDeficit);
      }
      return notApplied;
    } finally {
      link.release(current);
      link.schedule();
    }
  }

  /** End the notice hold `restore` began, with the link's own notice for what it could not apply. */
  function report(notApplied: readonly string[] | null) {
    session.releaseNotices(notApplied?.length ? linkNotice(notApplied, session.state.lang) : null);
  }

  /** A link edited in place: the same brain takes it as scene commands; another brain is another page. */
  async function onHashChange() {
    const decoded = decodeState(page.location.hash);
    if (!sameSubject(decoded.state, view.current.anatomy, defaultAnatomy)) {
      reopen();
      return;
    }
    if (decoded.state.lang) session.setLang(followLanguage(decoded.state.lang));
    // A restore that throws still ends its hold, or every later notice would wait unseen.
    let notApplied: string[] | null = null;
    try {
      notApplied = await restore(decoded, {});
    } finally {
      report(notApplied);
    }
  }

  return {
    linkState,
    write,
    switchAnatomy,
    openScan,
    showStaged,
    captureReaderState,
    applyReaderState,
    restore,
    report,
    onHashChange,
  };
}

export type Links = ReturnType<typeof createLinks>;
