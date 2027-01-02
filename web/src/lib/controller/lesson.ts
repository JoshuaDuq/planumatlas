import { beneathCortex } from '../core/catalog/labels.ts';
import type { Circuit, CircuitCatalog, Landmark } from '../core/learning/catalog.ts';
import type { CircuitMap } from '../core/learning/session.ts';
import type { RevealSettings } from '../core/panels/clinical.ts';
import type { ReaderFailure, ReaderState } from '../core/state/reader-state.ts';
import type { SceneCommands } from '../core/state/scene-commands.ts';
import type { Engine, MoveOptions, MprPlane, VisualFieldDot } from '../engine/api.ts';
import type { LesionStore } from '../state/lesion.svelte.ts';
import type { LessonStore, SessionStore } from '../state/session.svelte.ts';
import type { Explorer, Vec3, ViewName } from '../types/index.ts';
import { preparedOf } from '../state/display-state.ts';
import type { PreparedDisplay } from '../state/display-state.ts';
import { prepareCircuitMri, showCircuitLandmark } from './navigation/learning.ts';

/** Captures and puts back a whole scene, which the link restore owns. */
export interface SceneReader {
  capture(): HeldScene;
  apply(target: HeldScene, current: () => boolean): Promise<ReaderFailure[]>;
}

/** A scene with the reader's own cortex opacity and colour, and what was drawn over them. */
export type HeldScene = ReaderState & {
  /** The stroke cases drawn, and the opacity and colour that they, a lesion's tract or a map had set. */
  held?: Pick<ReaderState, 'cortexOpacity' | 'surfaceColor'> & { cases: readonly string[] };
};

/** What the workspace and the phone sheet do when the controller opens a profile or a list. */
export interface Shell {
  /** The detail in front, and a phone's sheet raised over the stage. */
  showDetail(): void;
  /** The list in front, the sheet left where it is (workspace.showList). */
  showList(): void;
}

/** The linked MRI dialog. */
export interface MriDialog {
  show(options: { instant: boolean }): void;
  /** Open the dialog on one plane, once the scan is loaded and `canOpen` still holds. */
  openPreparedPlane(plane: MprPlane, canOpen: () => boolean): Promise<void>;
}

/** How much cortex around V1 the visual-field map frames, in millimetres. */
const MAP_CONTEXT_MM = 30;
/** The view each circuit map opens on. */
export const MAP_VIEWS = {
  // Seen from the subject's right, the medial pair shows both medial walls.
  'visual-field': 'right',
  // From above, both central strips run from the midline down to the Sylvian fissure.
  'body-map': 'superior',
  // Its frontal and temporal parts show on the hemisphere that holds most of it.
  'language-network': 'left',
} as const satisfies Record<CircuitMap, ViewName>;
type CortexMap = Exclude<CircuitMap, 'visual-field'>;

/**
 * Guided lessons: a lesson opens over the scene it found, draws and frames its
 * landmarks, and puts the scene back when the reader leaves it. Under a lesson, a landmark's Linked
 * MRI opens the lesson's prepared plane ahead of the plain one.
 */
export function createLessons({
  engine,
  session,
  lesson,
  circuits,
  commands,
  reader,
  clearCases,
  shell,
  mri,
  chooseExplorer,
  openMriPanel,
  render,
  prepare,
  stage,
  lesion,
}: {
  engine: Pick<Engine, 'model' | 'sections' | 'camera' | 'visualField' | 'tracts'>;
  session: Pick<SessionStore, 'state' | 'setView'>;
  lesion: Pick<LesionStore, 'sphere'>;
  lesson: LessonStore;
  circuits: Pick<CircuitCatalog, 'get' | 'contextMarginMm'>;
  commands: Pick<
    SceneCommands,
    'begin' | 'download' | 'openRegion' | 'revealRegions' | 'prepareCut' | 'fail' | 'showSpinalCord'
  >;
  reader: SceneReader;
  /** Takes the stroke cases off the stage, which a lesson's scene is not drawn under. */
  clearCases: () => void;
  shell: Shell;
  mri: MriDialog;
  chooseExplorer: (value: Explorer) => void;
  /** The Circuits panel's entry to the lesson's MRI: its busy runner, which calls `openMri`. */
  openMriPanel: () => unknown;
  render: () => void;
  /** The display a step or the route set on the stage; null once the lesson is left. */
  prepare: (display: PreparedDisplay | null) => void;
  /** What a step does to the reader's own settings, said in the notice as a deficit's reveal says it. */
  stage: {
    settings: () => RevealSettings;
    /** Says what changed since `before`; false when nothing did. */
    sayChanged: (before: RevealSettings) => boolean;
    sayRestored: () => void;
  };
}) {
  const { model, sections, camera, visualField, tracts } = engine;
  // Where the Linked MRI last put the crosshair, or where it started: while it is still there the reader
  // has not moved it, and the next opening follows what is in front.
  let crosshairLeftAt = sections.opening;
  // The scene before the open lesson, put back when the reader leaves it. Null for a lesson a link
  // opened on its landmark: that scene is the link's own.
  let beforeLesson: HeldScene | null = null;
  // A shared link can be the lesson's own scene. While a new landmark loads, Back can still
  // restore the one the reader actually saw, including the atlas under its selection.
  let pendingStep: {
    before: HeldScene;
    routeOpacity: number | null;
    current: () => boolean;
    catalogue?: { held: HeldScene | null; changed: boolean };
  } | null = null;
  // A step of the open lesson said what it changed, so leaving it says the scene came back.
  let changesSaid = false;
  // The cortex opacity the whole route found, given back when the reader steps on to a landmark.
  let beforeRoute: number | null = null;

  /** The lesson step whose landmark is the selection, while that lesson is the open circuit. */
  function lessonLandmark(): Landmark | null {
    const { circuit, step, route } = lesson.state;
    if (!circuit || route || session.state.explorer !== 'circuits') return null;
    const landmark = circuits.get(circuit).steps[step]!;
    return landmark.region === model.state.selectedRegion?.id ? landmark : null;
  }

  /** A landmark is framed as its lesson authored it: that view, with anatomical context around it. */
  function frameLandmark(step: Landmark, options: MoveOptions = {}): boolean {
    if (!camera.frameLandmark(step.region, step.view, circuits.contextMarginMm, options)) {
      return false;
    }
    session.setView(step.view);
    return true;
  }

  /**
   * Draw, select and frame a lesson's landmark; false once a later command took over. A cortical one
   * opens focused on the opaque cortex, as a region chosen by name does. A deep one, or one other
   * anatomy covers from its view, such as the parietal operculum, is seen through what surrounds it.
   */
  async function openLandmark(step: Landmark, current: () => boolean): Promise<boolean> {
    if (!(await commands.openRegion(step.region, current))) return false;
    // The route's marks stand at each landmark's anchor, where the anatomy lies.
    model.setExploded(false);
    showCircuitLandmark(model, step);
    const region = model.regions.get(step.region)!;
    const cortical = region.kind === 'cortex';
    model.setFocused(cortical || beneathCortex(region), { keepsCortex: cortical });
    if (!frameLandmark(step)) throw new Error(`Landmark geometry unavailable: ${step.region}`);
    if (camera.outOfSight([step.region]).length) model.setFocused(true);
    prepare(preparedOf(model.settings));
    return true;
  }

  /** A lesson's landmark opened as a step the reader took, saying what it changed on the stage. */
  async function stepTo(step: Landmark, current: () => boolean): Promise<boolean> {
    if (beforeRoute !== null) {
      model.setCortexOpacity(beforeRoute);
      beforeRoute = null;
    }
    const before = stage.settings();
    if (!(await openLandmark(step, current))) return false;
    if (stage.sayChanged(before)) changesSaid = true;
    return true;
  }

  /**
   * The whole route at once: nothing selected, no cut, both hemispheres, and the cortex seen through, so
   * the stage's numbered marks at each landmark's anchor in this brain show where it lies. The landmarks'
   * own meshes are not all drawn: their layers (a teaching set, NextBrain, the cord) need not coexist.
   */
  async function showRoute(circuit: Circuit, current: () => boolean): Promise<boolean> {
    const before = stage.settings();
    checkAnchors(circuit);
    await sections.setMode('off');
    if (!current()) return false;
    // The atlas and internal anatomy that draw most of its landmarks, so they show in colour.
    const landmarks = circuit.steps.map((step) => step.region);
    if (!(await commands.revealRegions(landmarks, current))) return false;
    const cord = circuit.steps.some((step) => model.regions.get(step.region)?.atlas === 'pam50');
    if (cord && !(await commands.showSpinalCord(true, current))) return false;
    // Keep the visual-field dot on screen until the whole route is ready to be framed.
    endMapStage();
    model.select(null);
    model.clearIsolation();
    model.setHemisphere('both');
    model.setExploded(false);
    model.showRegions(circuit.steps.flatMap((step) => step.covering_regions ?? []));
    model.setCortexVisible(true);
    seeThroughRoute();
    model.setInternalVisible(true);
    session.setView('oblique');
    camera.applyView('oblique');
    prepare(preparedOf(model.settings));
    if (stage.sayChanged(before)) changesSaid = true;
    return true;
  }

  function checkAnchors(circuit: Circuit) {
    for (const step of circuit.steps) {
      if (!model.anchorOf(step.region)) throw new Error(`Missing landmark anchor: ${step.region}`);
    }
  }

  /** The route's see-through cortex, holding the opacity it found to give back. */
  function seeThroughRoute() {
    beforeRoute ??= model.settings.cortexOpacity;
    model.setCortexOpacity(seeThroughOpacity());
  }

  /**
   * The visual-field map's scene: both hemispheres as the map's medial pair, seen from the subject's
   * right so both medial walls face the reader, uncut, opaque and with nothing selected, so the map the
   * cortex carries is what shows.
   */
  async function showMapScene(dot: VisualFieldDot, current: () => boolean) {
    await sections.setMode('off');
    if (!current()) return false;
    model.select(null);
    model.clearIsolation();
    model.setHemisphere('both');
    model.setCortexVisible(true);
    model.setCortexOpacity(1);
    model.setInternalVisible(false);
    // The stage syncs the map from the lesson; it is drawn here first so the pair stands where it is framed.
    visualField.show({ dot });
    session.setView(MAP_VIEWS['visual-field']);
    // Both V1s and the V2 and V3 around them, with the occipital lobes for context.
    const central = (['left', 'right'] as const).map((side) => visualField.centralRegion(side));
    if (!camera.frameLandmark(central, MAP_VIEWS['visual-field'], MAP_CONTEXT_MM)) {
      throw new Error(`The map's central regions are not drawn: ${central.join(', ')}`);
    }
    prepare(preparedOf(model.settings));
    return true;
  }

  /**
   * The scene of a map painted on the cortex: both hemispheres whole, uncut, opaque and with nothing
   * selected, from the map's view. The colour is tissue, so a cut opened over the map shows no other
   * colouring. The stage draws the map itself from the lesson (`syncBodyMap`, `syncLanguageNetwork`).
   */
  async function showCortexMapScene(map: CortexMap, current: () => boolean) {
    await sections.setMode('off');
    if (!current()) return false;
    model.setSurfaceColor('tissue');
    model.select(null);
    model.clearIsolation();
    model.setHemisphere('both');
    model.setExploded(false);
    model.setCortexVisible(true);
    model.setCortexOpacity(1);
    model.setInternalVisible(false);
    session.setView(MAP_VIEWS[map]);
    camera.applyView(MAP_VIEWS[map]);
    prepare(preparedOf(model.settings));
    return true;
  }

  /**
   * The map's medial pair and orbit limit end before another scene is framed or put back: the stage's
   * sync would end them only once the lesson state had changed, after the camera had moved.
   */
  function endMapStage() {
    if (lesson.state.map === 'visual-field') visualField.show(null);
  }

  function seeThroughOpacity() {
    const opacity = model.manifest.appearance.see_through_opacity;
    if (opacity === undefined) throw new Error('This build publishes no see-through opacity.');
    return opacity;
  }

  /** The scene a lesson opens over, unless one is already open and holds it. Focus ends with it. */
  function rememberBeforeLesson(scene?: HeldScene) {
    if (!lesson.state.circuit && !lesson.state.map) {
      beforeLesson = scene ?? reader.capture();
      changesSaid = false;
      // Not left to the selection's clearing, which comes after the lesson has read the cortex's opacity.
      clearCases();
    }
    if (model.settings.focused) model.setFocused(false);
  }

  /** Keep changes the reader made on stage while the next landmark's layers were loading. */
  function interruptedScene() {
    if (!pendingStep?.current()) return null;
    const { before, routeOpacity, catalogue } = pendingStep;
    const visible = { ...reader.capture() };
    // A partially applied layer switch can already have cleared its old selection.
    if (
      !visible.selectedRegion &&
      (visible.atlas !== before.atlas || visible.detail !== before.detail)
    ) {
      Object.assign(visible, {
        atlas: before.atlas,
        detail: before.detail,
        selectedRegion: before.selectedRegion,
        isolatedRegion: before.isolatedRegion,
        surfaceColor: before.surfaceColor,
        atlasBorders: before.atlasBorders,
      });
    }
    if (routeOpacity !== null && visible.cortexOpacity === routeOpacity)
      visible.cortexOpacity = before.cortexOpacity;
    // Opening the whole route releases Focus and turns the cut off before it loads either layer.
    if (catalogue && visible.cut === 'off' && before.cut !== 'off') {
      visible.cut = before.cut;
      visible.cutOffset = before.cutOffset;
      visible.cutReverse = before.cutReverse;
      visible.cutTilt = before.cutTilt;
      visible.cutAzimuth = before.cutAzimuth;
    }
    if (catalogue && visible.selectedRegion === before.selectedRegion && !visible.focused)
      visible.focused = before.focused;
    // So are the stroke cases, which the circuit took off as it opened.
    if (catalogue && before.held) visible.held = before.held;
    return visible;
  }

  /**
   * Leaving a lesson, back to the list or to another tab, ends it and puts back the scene from before
   * it, as a deficit's Restore does. The list stays in front: a restored selection is not a new choice.
   */
  async function leave() {
    const open = lesson.state.circuit || lesson.state.map;
    if (!open || session.state.explorer !== 'circuits') return;
    const before = beforeLesson ?? interruptedScene();
    if (before && !beforeLesson) before.focused = false;
    pendingStep = null;
    const said = changesSaid;
    beforeLesson = null;
    changesSaid = false;
    beforeRoute = null;
    prepare(null);
    endMapStage();
    lesson.close();
    // A deep landmark's Focus is the lesson's; the scene put back has its own.
    if (model.settings.focused) model.setFocused(false);
    render();
    if (!before) return;
    const current = commands.begin();
    const failures = await reader.apply(before, current);
    if (!current()) return;
    shell.showList();
    if (failures.length) {
      commands.fail(
        'restore',
        new AggregateError(
          failures.map(({ error }) => error),
          'The scene from before the lesson was not fully restored.',
        ),
      );
    } else if (said) {
      stage.sayRestored();
    }
    render();
  }

  /** The prepared plane of the lesson's open landmark, centred on this individual's own landmark. */
  async function openLessonMri(signal?: AbortSignal) {
    const { circuit, step: index, route } = lesson.state;
    if (route) throw new Error('The whole route has no one landmark to open in the MRI.');
    const current = commands.begin();
    const step = circuits.get(circuit!).steps[index]!;
    const canOpen = () => {
      const shown = lesson.state;
      return (
        current() &&
        !signal?.aborted &&
        session.state.explorer === 'circuits' &&
        shown.circuit === circuit &&
        shown.step === index
      );
    };
    await openLandmark(step, canOpen);
    if (!canOpen()) return;
    await commands.prepareCut(canOpen);
    if (!canOpen()) return;
    await prepareCircuitMri(model, sections, step);
    if (!canOpen()) return;
    const faced = camera.faceCut();
    if (faced) {
      session.setView(faced);
      render();
    }
    await mri.openPreparedPlane(step.plane, canOpen);
    render();
  }

  /**
   * What the Linked MRI opens on: the selected region unless a tract's profile is in front, in Tracts
   * the tract drawn, or the placed sphere.
   */
  function mriSubject(): Vec3 | null {
    const region = model.state.selectedRegion;
    // The anchor, not the centroid: a curved region's centroid can lie in its neighbour.
    if (region && !session.state.tractInFront) return model.anchorOf(region.id) ?? null;
    if (session.state.explorer === 'diffusion') return tracts.centre(session.state.selectedTract);
    return lesion.sphere?.centre ?? null;
  }

  return {
    lessonLandmark,
    openLandmark,
    leave,
    openMri: openLessonMri,

    /**
     * Focus the selection as the open lesson authored it: its view, with anatomical
     * context. False when no lesson landmark is selected or it has no drawn mesh, so the caller frames
     * the region as it would any other.
     */
    focusLandmark(options: MoveOptions = {}): boolean {
      const step = lessonLandmark();
      if (!step || !frameLandmark(step, options)) return false;
      render();
      return true;
    },

    /** The scene a lesson holds for its landmark, taken: an excursion that ends the lesson keeps it. */
    takeBeforeLesson(): HeldScene | null {
      const before = beforeLesson;
      beforeLesson = null;
      changesSaid = false;
      beforeRoute = null;
      prepare(null);
      return before;
    },

    /** A link that opens a lesson on its landmark holds the scene it found, to return to on leaving. */
    holdBeforeLesson() {
      beforeLesson = reader.capture();
    },

    /** The link's scene is the new baseline: nothing from before is held. */
    forgetBeforeLesson() {
      beforeLesson = null;
      beforeRoute = null;
      prepare(null);
    },

    /**
     * A link's whole route: the link's scene stands, its camera and selection included, and only the
     * cortex is seen through, holding the link's own opacity to give back.
     */
    holdRoute(circuit: Circuit) {
      checkAnchors(circuit);
      seeThroughRoute();
      prepare(preparedOf(model.settings));
    },

    /** The reader's own cortex opacity, while the whole route on screen sees through it. */
    get routeOpacity() {
      return lesson.state.route ? beforeRoute : null;
    },

    /** A circuit opens on its whole route, ahead of its first landmark. */
    async openCircuit(id: string) {
      const current = commands.begin();
      const circuit = circuits.get(id);
      const transfer = {
        before: reader.capture(),
        routeOpacity: beforeRoute,
        current,
        catalogue: { held: beforeLesson, changed: changesSaid },
      };
      pendingStep = transfer;
      try {
        rememberBeforeLesson(transfer.before);
        shell.showDetail();
        if (!(await showRoute(circuit, current))) return;
        lesson.start(id);
        lesson.showRoute();
        render();
        // Clearing an old selection can return the panel to the list while the route loads.
        shell.showDetail();
      } finally {
        if (pendingStep === transfer) pendingStep = null;
      }
    },

    /** The visual-field map opens over the scene it found, on the hemisphere that represents the dot. */
    async openMap(dot: VisualFieldDot) {
      const current = commands.begin();
      rememberBeforeLesson();
      shell.showDetail();
      if (!(await showMapScene(dot, current))) return;
      lesson.openMap('visual-field', dot);
      render();
      shell.showDetail();
    },

    /** The body map or the language network opens over the scene it found. */
    async openCortexMap(map: CortexMap) {
      const current = commands.begin();
      endMapStage();
      rememberBeforeLesson();
      shell.showDetail();
      if (!(await showCortexMapScene(map, current))) return;
      lesson.openMap(map);
      render();
      shell.showDetail();
    },

    /** The open map's scene, put back after the reader left it. */
    async showMapScene() {
      if (lesson.state.map !== 'visual-field') throw new Error('No visual-field map is open.');
      const current = commands.begin();
      if (!(await showMapScene(lesson.state.dot!, current))) return;
      render();
    },

    /** The open lesson goes back to its whole route. */
    async openRoute() {
      const current = commands.begin();
      if (!(await showRoute(circuits.get(lesson.state.circuit!), current))) return;
      lesson.showRoute();
      render();
    },

    /** A lesson opens on one of its landmarks, from another panel's list of related lessons. */
    async openLandmarkOf(id: string, index: number) {
      const current = commands.begin();
      endMapStage();
      rememberBeforeLesson();
      chooseExplorer('circuits');
      shell.showDetail();
      if (!(await stepTo(circuits.get(id).steps[index]!, current))) return;
      lesson.start(id);
      lesson.go(index);
      render();
    },

    /** The open lesson moves to another landmark. */
    async openStep(index: number) {
      const current = commands.begin();
      const { circuit } = lesson.state;
      const step = circuits.get(circuit!).steps[index];
      if (!step) throw new RangeError(`Invalid landmark index: ${index}`);
      const transfer = { before: reader.capture(), routeOpacity: beforeRoute, current };
      pendingStep = transfer;
      try {
        if (!(await stepTo(step, current)) || !current() || lesson.state.circuit !== circuit)
          return;
        lesson.go(index);
        render();
        if (session.state.explorer === 'circuits') shell.showDetail();
      } catch (error) {
        if (current()) throw error;
      } finally {
        if (pendingStep === transfer) pendingStep = null;
      }
    },

    cancelStep() {
      const before = interruptedScene();
      if (!before || !pendingStep) return;
      const { routeOpacity, catalogue } = pendingStep;
      pendingStep = null;
      beforeRoute = routeOpacity;
      if (catalogue) {
        beforeLesson = catalogue.held;
        changesSaid = catalogue.changed;
      }
      const current = commands.begin();
      return reader.apply(before, current).then((failures) => {
        if (current() && failures.length)
          commands.fail('restore', new AggregateError(failures.map(({ error }) => error)));
      });
    },

    /**
     * The Linked MRI. A region's own button (`atRegion`) centres it on that region; under a lesson,
     * on the lesson's landmark, in the plane the lesson authored.
     */
    async openLinkedMri({
      atRegion = false,
      instant = false,
      signal,
    }: {
      atRegion?: boolean;
      instant?: boolean;
      signal?: AbortSignal;
    } = {}) {
      if (atRegion && lessonLandmark()) {
        openMriPanel();
        return;
      }
      const subject = mriSubject();
      const { crosshair } = sections.state;
      const unmoved = crosshair.every((value, axis) => value === crosshairLeftAt[axis]);
      if (subject && (atRegion || unmoved)) {
        sections.setCrosshair(subject);
        crosshairLeftAt = subject;
      }
      if (sections.volumesLoaded) await sections.load();
      else await commands.download(() => sections.load());
      if (!signal?.aborted) mri.show({ instant });
    },
  };
}
