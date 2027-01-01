import { tick } from 'svelte';
import { counterpartOn, partsOn } from '../core/catalog/counterpart.ts';
import { colourShowing, cutAtlasesOf } from '../core/catalog/cut-labels.ts';
import { beneathCortex } from '../core/catalog/labels.ts';
import { visibilityOf } from '../core/catalog/visibility.ts';
import type { HiddenReason } from '../core/catalog/visibility.ts';
import { crosshairThrough } from '../core/coordinates/crosshair.ts';
import { atlasSwitchLabel, t } from '../core/i18n/index.ts';
import { revealNotice, revealSettings } from '../core/panels/clinical.ts';
import {
  captureBeforeInternal,
  insideInternal,
  internalColour,
  leaveInternal,
} from '../core/state/internal-mode.ts';
import type { InternalEntry } from '../core/state/internal-mode.ts';
import type { CortexSurface } from '../core/user-map/display.ts';
import type { ReaderState } from '../core/state/reader-state.ts';
import { publishesSpinalCord, requiredAtlas } from '../core/state/scene-commands.ts';
import type { SceneCommands } from '../core/state/scene-commands.ts';
import type { CameraSnapshot, MoveOptions } from '../engine/api.ts';
import type {
  Explorer,
  Hemisphere,
  Region,
  RegionSight,
  SurfaceColor,
  ViewName,
} from '../types/index.ts';
import { FOCUS_TARGETS, requestFocus, rescueFocus } from '../ui/focus.ts';
import type { AppContext } from './context.ts';
import type { PreparedDisplay } from '../state/display-state.ts';
import type { SceneReader } from './lesson.ts';
import type { UserMapStore } from '../state/user-map.svelte.ts';

/** What choosing a region does to the interface around the stage. */
export interface SelectionInterface {
  /** The workspace shows the region's detail tab. */
  showDetail(): void;
  /** The same, leaving a phone's sheet where it rests: a click on the model names a new region in the grip. */
  showDetailInPlace(): void;
  /** The phone sheet rises to show it. */
  revealOnSelect(): void;
  dismissHelp(): void;
  /** The workspace shows the explorer's list. */
  showList(): void;
  /**
   * Where the reader is in the detail in front, when replacing it would lose something: a section
   * they opened, or the detail scrolled past its headline. Null otherwise.
   */
  readingPlace(): ReadingPlace | null;
  /** The detail in front again, at that place. */
  restoreReadingPlace(place: ReadingPlace): void;
  /** A new selection: what is open and the scroll from here on are the reader's doing in it. */
  markReadingPlace(): void;
}

/** A place in the detail, put back by a stage click's Undo; open sections keep themselves. */
export interface ReadingPlace {
  scrollTop: number;
}

/** The notice for each colouring that could not come back on leaving internal anatomy. */
const COLOUR_LOST: Partial<
  Record<SurfaceColor, 'cabNpAtlasOnly' | 'lobesAtlasOnly' | 'familiesAtlasOnly'>
> = {
  'cab-np': 'cabNpAtlasOnly',
  lobe: 'lobesAtlasOnly',
  'lobe-regions': 'familiesAtlasOnly',
};

type SelectOptions = { frame?: boolean; picked?: boolean; fromQuery?: string };

/**
 * The selection, the dissection and the display commands over the engine and the stores. `commands`
 * is the scene commands, shared with the masthead so one intent token orders them all.
 */
export function createAnatomyCommands(
  { engine, engineState, session, view, catalog }: AppContext,
  {
    commands,
    reader,
    ui,
    chooseExplorer,
    frameLandmark,
    afterReset,
    returnPaint,
    displayBaseline,
    cortexSurface,
  }: {
    commands: SceneCommands;
    /** The whole scene, held before a reveal changes the reader's settings and put back by its notice. */
    reader: SceneReader;
    ui: SelectionInterface;
    chooseExplorer: (explorer: Explorer) => void;
    /** Frame the open lesson's landmark as its lesson authored it; false when none is open or it has no drawn mesh. */
    frameLandmark: (options: MoveOptions) => boolean;
    /** What the open tab keeps of its own display once a reset has given the opening one. */
    afterReset: () => void;
    /** Gives back the colours another atlas lifted (`excursions.returnPaint`). */
    returnPaint: (atlas: string) => void;
    /** The display Reset display returns to (`excursions.displayBaseline`). */
    displayBaseline: () => PreparedDisplay;
    /** The surface the cortex is drawn on, which Overlay also sets; no view prepares any but the pial. */
    cortexSurface: Pick<UserMapStore, 'surface' | 'setSurface'>;
  },
) {
  const { model, sections, camera } = engine;
  const hasSpinalCord = publishesSpinalCord(model.manifest);
  // Taken at each of the two doors into internal anatomy, and spent on the way out.
  let beforeInternal: InternalEntry | null = null;
  // Showing the cortex through Display, a shortcut or a restored scene also ends this visit.
  $effect(() => {
    let wasInside = insideInternal(model.settings);
    return engine.on('change', ({ model: next }) => {
      const inside = insideInternal(next);
      if (wasInside && !inside) beforeInternal = null;
      wasInside = inside;
    });
  });
  // The scene before the last reveal that changed the reader's settings, or the last Reset display
  // or Start over,
  // which its notice's Restore puts back; and the region a reveal opened, for which the location bar
  // offers Restore while it is selected.
  // A reset's surface goes with its scene, which links (and so the scene) do not carry.
  let beforeReveal = $state.raw<{
    scene: ReaderState;
    region: string | null;
    surface?: CortexSurface;
  } | null>(null);

  // The region a stage click replaced while the reader was in its detail, and where they were.
  let replaced = $state.raw<{ region: string; by: string; place: ReadingPlace } | null>(null);

  /** The regions left through links in their definitions, latest last, and how each was seen. */
  interface FollowedLink {
    from: string;
    to: string;
    scene: ReaderState;
    alone: Hemisphere | null;
    place: ReadingPlace | null;
  }
  let followed = $state.raw<readonly FollowedLink[]>([]);
  // The link whose region has not opened yet.
  let following: FollowedLink | null = null;

  /** Open the tree branch that holds a region, so a selection is never out of sight. */
  function revealInTree(id: string) {
    const group = catalog.groups.find((entry) => entry.rows.some((row) => row.region.id === id));
    if (group && !view.current.expanded.has(group.key)) session.toggleGroup(group.key);
  }

  /** The hemisphere shown alone for a region on its medial face, until Focus or another choice ends it. */
  let shownAlone: Hemisphere | null = null;

  /** Bring back the hemisphere a medial region hid, unless the reader has chosen the sides since. */
  function endShownAlone() {
    const alone = shownAlone;
    shownAlone = null;
    if (alone && model.settings.hemisphere === alone) model.setHemisphere('both');
  }

  /** Where the opaque cortex of the whole, uncut brain shows a region; null where it is hidden or not so drawn. */
  function sightOnCortex(id: string): RegionSight | null {
    const { cortexVisible, cortexOpacity, isolatedRegion, exploded, ghostedAround } =
      model.settings;
    const whole = cortexVisible && cortexOpacity >= 1 && !isolatedRegion && !exploded;
    return whole && !ghostedAround && !sections.active ? camera.clearestView(id) : null;
  }

  /**
   * Show a cortical region chosen by name on the whole brain: in its colour, the rest opaque grey, from
   * the present heading where that shows it well, else from the view that shows most of it. A region of
   * the medial face is seen with the other hemisphere hidden. False where no view shows it.
   */
  function showOnBrain(id: string, { immediate }: MoveOptions): boolean {
    endShownAlone();
    const sight = sightOnCortex(id);
    if (!sight) return false;
    if (sight.medial) {
      shownAlone = model.regions.get(id)!.hemisphere as Hemisphere;
      model.setHemisphere(shownAlone);
    }
    model.setFocused(true, { keepsCortex: true });
    if (sight.view && session.setView(sight.view, { keepNotice: true }))
      camera.applyView(sight.view, { immediate });
    else camera.frameWhole();
    return true;
  }

  /**
   * Frame the selected region from where the camera already is. A structure the opaque
   * cortex hides is framed with its surroundings and focused, so it shows in its colour through
   * everything ghosted around it. So is a cortical region chosen by name (`named`) that no view of the
   * brain shows (`showOnBrain`), and a structure chosen by name that its neighbours still cover once
   * framed. An open cut that misses a region chosen by name moves to it; true when it did.
   */
  function focusSelection({
    immediate = false,
    named = false,
  }: MoveOptions & { named?: boolean } = {}): boolean {
    if (frameLandmark({ immediate })) return false;
    const id = engineState.model.selectedRegion?.id;
    if (!id) return false;
    const region = model.regions.get(id)!;
    if (named && region.kind === 'cortex' && showOnBrain(id, { immediate })) return false;
    const cutMoved = named && sections.active && !sections.shows(id) && cutThrough(id);
    const { cortexVisible, cortexOpacity, isolatedRegion } = model.settings;
    const hidden = beneathCortex(region) && cortexVisible && cortexOpacity >= 1;
    const lost = named && region.kind === 'cortex';
    if ((hidden || lost) && !isolatedRegion) model.setFocused(true);
    const coverable = named && region.kind === 'structure' && !hidden && !sections.active;
    // A cerebellar lobule behind the brainstem or the other side is seen from its own.
    const side = region.hemisphere;
    if (coverable && (side === 'left' || side === 'right') && camera.outOfSight([id]).length) {
      session.setView(side, { keepNotice: true });
      camera.applyView(side, { immediate });
    }
    camera.frameRegion(id, { immediate, context: hidden });
    // One inside others, as the pallidum is, is covered from every side.
    if (coverable && camera.outOfSight([id]).length) model.setFocused(true);
    return cutMoved;
  }

  /** Move the open cut to a region's anchor; false when it is there already. */
  function cutThrough(id: string): boolean {
    const anchor = model.anchorOf(id);
    if (!anchor) return false;
    const { offset } = sections;
    sections.setCrosshair(crosshairThrough(anchor, sections.frame.normal, sections.offsetRange));
    return Math.abs(sections.offset - offset) > 1e-6;
  }

  /**
   * Frame the region just chosen by name, and say what showing it changed since `before`, with the way
   * back to `scene`. Its Restore is the location bar's while the region is in front, so the notice does
   * not offer it a second time.
   */
  function showNamed(id: string, scene: ReaderState, before = settingsNow()) {
    const after = settingsNow();
    const cutMoved = focusSelection({ named: true });
    const said = revealNotice(session.state.lang, before, after, { cutMoved });
    if (!said) return;
    beforeReveal = { scene, region: id };
    session.notify({ kind: 'info', text: said, action: null });
  }

  /**
   * The inspector's Focus and the F key: frame the selection drawn alone in its colour, or end that.
   * The cortex turns see-through unless the selection lies on it, in sight from here.
   */
  function toggleFocus({ immediate = false }: MoveOptions = {}) {
    if (model.settings.focused) {
      model.setFocused(false);
      endShownAlone();
      return;
    }
    const sight = sightOnCortex(engineState.model.selectedRegion!.id);
    model.setFocused(true, { keepsCortex: sight !== null && !sight.view });
    focusSelection({ immediate });
  }

  /**
   * Choose a region, or none. Choosing the one already selected is also a request to read it. The
   * camera moves only for a new pick from the navigator (`frame`): a click on the model is already
   * where the reader is looking, and moving the camera would throw away the orbit they just made.
   * A click on the model (`picked`) leaves a phone's sheet at rest unless it picks the selection again.
   */
  function selectRegion(id: string | null, options: SelectOptions = {}) {
    const region = id === null ? null : model.regions.get(id)!;
    if (region?.supplemental && !model.hasLayer(region.atlas!)) {
      void selectDownloaded(id!, options);
      return;
    }
    selectionIntent++;
    selectNow(id, options);
  }

  // An immediate pick can overtake a download without cancelling an unrelated scene command.
  let selectionIntent = 0;
  function beginSelection() {
    const mine = ++selectionIntent;
    const sceneCurrent = commands.begin();
    return () => mine === selectionIntent && sceneCurrent();
  }

  /** A region of a supplemental layer is drawn, and so selected, once its layer has downloaded. */
  async function selectDownloaded(id: string, options: SelectOptions) {
    const current = beginSelection();
    try {
      if ((await commands.loadSupplemental([id], current)) && current()) selectNow(id, options);
    } catch (error) {
      commands.failIfCurrent(current, 'region', error, undefined, () => {
        void selectDownloaded(id, options);
      });
    }
  }

  const choices = new Set<(id: string) => void>();

  function selectNow(
    id: string | null,
    { frame = false, picked = false, fromQuery }: SelectOptions,
  ) {
    const same = id !== null && id === engineState.model.selectedRegion?.id;
    if (!same && session.state.notice?.focusRegion) session.notify(null);
    // Any other choice ends a stage click's offer for good.
    if (replaced && id !== replaced.by) replaced = null;
    if (following?.to === id) followed = [...followed, following];
    else if (!engineState.model.selectedRegion || id !== followed.at(-1)?.to) followed = [];
    following = null;
    const scene = frame && !same ? reader.capture() : null;
    model.select(id);
    // What is open and where the detail stands now are not the reader's doing in the new region.
    if (!same) ui.markReadingPlace();
    if (id === null) {
      endShownAlone();
      return;
    }
    commands.succeeded('region');
    session.leaveTract();
    if (fromQuery && session.state.query === fromQuery) session.setQuery('');
    revealInTree(id);
    if (picked && !same) ui.showDetailInPlace();
    else {
      ui.showDetail();
      ui.revealOnSelect();
    }
    ui.dismissHelp();
    if (scene) showNamed(id, scene);
    // The tree passes an empty query. Wait until a downloaded or revealed region really opens.
    if (picked || fromQuery !== undefined) {
      for (const listener of choices) listener(id);
    }
  }

  /**
   * A click on the model. When it replaces a region the reader had opened a section of, or scrolled
   * into, the notice names that region and offers Undo; a click on a region left at its headline
   * says nothing, since nearly every click replaces a detail. A cut can show a label the current set
   * does not draw: a click there does nothing, as hovering names nothing.
   */
  function pickRegion(id: string) {
    if (!model.canSelect(model.regions.get(id)!)) return;
    const previous = engineState.model.selectedRegion?.id ?? null;
    const reading = previous !== null && previous !== id && !session.state.tractInFront;
    const place = reading ? ui.readingPlace() : null;
    // The last click's offer goes with this action.
    if (replaced) {
      replaced = null;
      session.notify(null);
    }
    selectRegion(id, { picked: true });
    if (!place) return;
    replaced = { region: previous!, by: id, place };
    session.notify({
      kind: 'info',
      text: t(session.state.lang, 'app').pickReplaced(catalog.label(previous!).name),
      action: 'undo-pick',
    });
  }

  /** The notice's Undo: the replaced region back, where it was read, while the click's choice still stands. */
  function undoPick() {
    const undo = replaced;
    replaced = null;
    session.notify(null);
    if (!undo || engineState.model.selectedRegion?.id !== undo.by) return;
    selectRegion(undo.region);
    ui.restoreReadingPlace(undo.place);
  }

  /** Clear the selection; a control that hid itself with it must not leave focus on the page. */
  async function clearSelection(): Promise<boolean> {
    selectRegion(null);
    await tick();
    return rescueFocus(FOCUS_TARGETS.activeTab);
  }

  function notifyClearedSelection(had: Region | null) {
    if (!had || engineState.model.selectedRegion) return;
    const { lang } = session.state;
    const { detail } = model.settings;
    const { name } = catalog.label(had.id);
    const parts = partsOn(had, detail, model.regions);
    const text =
      parts > 1
        ? t(lang, 'app').selectionDivided(name, atlasSwitchLabel(detail, lang), parts)
        : t(lang, 'app').selectionCleared(name);
    session.notify({ kind: 'info', text });
  }

  /** Apply a display change, and say so if it silently dropped the selection. */
  function display(change: () => void) {
    const had = engineState.model.selectedRegion;
    // A display change is the reader's next action, which a standing notice lasts until.
    session.notify(null);
    change();
    notifyClearedSelection(had);
  }

  /**
   * A masthead field's choice of atlas, detail or colour: said when the layer it shows dropped the
   * selection, not when the reader cleared it meanwhile or a later command took over (`choose` false).
   */
  async function chooseLayer(choose: () => Promise<boolean>) {
    const had = engineState.model.selectedRegion;
    const intent = selectionIntent;
    const stop = keepAcrossLevels();
    try {
      if ((await choose()) && intent === selectionIntent) notifyClearedSelection(had);
    } finally {
      stop();
    }
  }

  /**
   * Until stopped, an internal anatomy level that drops the selection and draws the same structure under
   * another id has it selected there, focused as it was. This runs inside the engine's change, before
   * the panels and the announcer could follow a selection that ends.
   */
  function keepAcrossLevels(): () => void {
    let last = model.state;
    return engine.on('change', ({ model: next }) => {
      const { selectedRegion, detail, focused, focusKeepsCortex } = last;
      last = next;
      if (!selectedRegion || next.selectedRegion || next.detail === detail) return;
      const same = counterpartOn(selectedRegion, next.detail, model.regions);
      if (!same || !model.canSelect(same)) return;
      model.select(same.id);
      if (focused) model.setFocused(true, { keepsCortex: focusKeepsCortex });
      revealInTree(same.id);
    });
  }

  let explodeRequest = 0;
  /** The camera exploding turned from to face the front, put back with the brain while it still faces it. */
  let explodedFrom: { view: ViewName; camera: CameraSnapshot } | null = null;
  /**
   * Pull the structures apart, or put them back, framed whole. The hemispheres part along the left–right
   * axis: seen within 45° of it, they would part toward and away from the reader, so exploding turns to
   * the anterior view. A cut shows the anatomy where it lies, so exploding closes it first; a later
   * choice made while it closes wins.
   */
  async function setExploded(value: boolean) {
    const ask = ++explodeRequest;
    if (value && sections.active) await sections.setMode('off');
    if (ask !== explodeRequest) return;
    display(() => {
      model.setExploded(value);
      if (value && Math.abs(camera.view.basis.back[0]) > Math.SQRT1_2) {
        explodedFrom = { view: session.state.view as ViewName, camera: camera.capture() };
        session.setView('anterior');
        camera.applyView('anterior');
      } else if (!value && explodedFrom && camera.viewHeld && session.state.view === 'anterior') {
        session.setView(explodedFrom.view);
        camera.restore(explodedFrom.view, explodedFrom.camera);
        explodedFrom = null;
      } else {
        explodedFrom = null;
        camera.frameWhole();
      }
    });
  }

  const hideRegions = (ids: readonly string[]) => display(() => model.hideRegions(ids));
  const showRegions = (ids: readonly string[]) => display(() => model.showRegions(ids));
  const undoDissection = () => display(() => model.undoDissection());
  const restoreHiddenRegions = () => display(() => model.restoreHiddenRegions());

  const isolateSelection = ({ immediate = false }: MoveOptions = {}) =>
    display(() => {
      if (engineState.model.isolatedRegion) {
        model.clearIsolation();
        camera.frameWhole();
      } else {
        model.isolate();
        focusSelection({ immediate });
      }
    });

  /**
   * The inspector's Hide: hand the selection to the dissection and put focus on its Undo, which the
   * selection's own controls no longer offer. False when focus could not be placed.
   */
  /**
   * The detail's Hide. A part the reader chose to hide, said as the tree's eye says it rather than as
   * a lost selection, and the whole view before it (selection, Focus, camera) held for Restore.
   */
  async function hideSelection(): Promise<boolean> {
    const region = engineState.model.selectedRegion;
    if (!region) return false;
    const scene = reader.capture();
    chooseExplorer('anatomy');
    hideRegions([region.id]);
    const { lang } = session.state;
    beforeReveal = { scene, region: null };
    // In place of the cleared-selection notice the hide raised, which would join this one.
    session.notify(null);
    session.notify({
      kind: 'info',
      text: t(lang, 'dissection').partHidden(
        catalog.label(region.id).name,
        t(lang, 'sides').words[region.hemisphere],
      ),
      action: 'restore',
    });
    ui.showList();
    await tick();
    return requestFocus(FOCUS_TARGETS.dissectionUndo, { fallback: FOCUS_TARGETS.treeStop });
  }

  /** Undo whatever is hiding a region; false once a later command took over. */
  async function reveal(
    reason: HiddenReason,
    id: string,
    current: () => boolean,
  ): Promise<boolean> {
    if (reason === 'removed') model.showRegions([id]);
    if (reason === 'other-atlas') await commands.loadAtlas(model.regions.get(id)!.atlas!, current);
    if (reason === 'no-mri') await commands.applySurfaceColor('tissue', current);
    if (reason === 'cortex-hidden') {
      model.setCortexVisible(true);
      model.setCortexOpacity(1);
    }
    if (reason === 'internal-hidden') model.setInternalVisible(true);
    if (reason === 'spinal-cord-hidden' && !(await commands.showSpinalCord(true, current)))
      return false;
    if (reason === 'hemisphere') model.setHemisphere('both');
    if (reason === 'isolated') model.clearIsolation();
    // A cut-only region is nowhere until a plane exists. Coronal is the
    // conventional default, and the panel moves it from there.
    const openCut = async () => {
      await commands.cut('coronal', current);
      if (current() && sections.active) cutThrough(id);
    };
    if (reason === 'no-cut') await openCut();
    // A cut's labels follow the colouring and the internal anatomy: a region of a colouring's map
    // comes with that colouring, NextBrain's with its level, and gyral white matter, which the
    // surface atlases' cuts share, once neither replaces their labels.
    if (reason === 'other-colour') {
      const region = model.regions.get(id)!;
      await commands.applySurfaceColor(colourShowing(region), current);
      // A map's region is shown through itself even where the surfaces draw the map too: much of it lies
      // out of sight of the surface.
      if (current() && region.kind === 'tissue-region' && !sections.active) await openCut();
    }
    if (reason === 'other-detail') {
      const region = model.regions.get(id)!;
      const own = cutAtlasesOf(region).includes(region.atlas);
      await commands.loadDetail(own ? region.atlas! : model.defaultDetail, current);
    }
    if (reason === 'other-system') model.setInternalSystem(null);
    if (!(await commands.loadSupplemental([id], current))) return false;
    const region = model.regions.get(id)!;
    if (!model.canSelect(region)) {
      const next = visibilityOf(region, model.settings).reason;
      if (next === reason) throw new Error(`Cannot reveal ${id}: ${next}`);
      return reveal(next!, id, current);
    }
    return true;
  }

  const settingsNow = () => revealSettings(model.settings);

  /**
   * The navigator's way to show a region that is not on screen, and frame it once it is. What the
   * reveal changed of the reader's own settings is said, with the way back.
   */
  async function revealRegion(reason: HiddenReason, id: string, fromQuery?: string) {
    // The other hemisphere, hidden for a medial region, is not the reader's own setting to undo.
    if (reason === 'hemisphere' && shownAlone) {
      endShownAlone();
      selectRegion(id, { frame: true, fromQuery });
      return;
    }
    const current = beginSelection();
    const scene = reader.capture();
    const before = settingsNow();
    try {
      if (!(await reveal(reason, id, current)) || !current() || !id) return;
      selectNow(id, { fromQuery });
      showNamed(id, scene, before);
    } catch (error) {
      commands.failIfCurrent(current, 'region', error, undefined, () => {
        void revealRegion(reason, id, fromQuery);
      });
    }
  }

  /**
   * The reveal notice's Restore: the scene from before the reveal, in place of what it said. Held until
   * it lands, so a Restore a later command overtook can be chosen again.
   */
  async function restoreBeforeReveal() {
    if (!beforeReveal) throw new Error('There is no scene from before a reveal to restore.');
    const { scene, surface } = beforeReveal;
    const current = commands.begin();
    const failures = await reader.apply(scene, current);
    if (!current()) return;
    beforeReveal = null;
    shownAlone = null;
    if (surface) cortexSurface.setSurface(surface);
    session.notify(null);
    if (failures.length) {
      commands.fail(
        'restore',
        new AggregateError(
          failures.map(({ error }) => error),
          'The scene from before the reveal was not fully restored.',
        ),
      );
    } else {
      session.notify({ kind: 'info', text: t(session.state.lang, 'clinical').stageRestored });
    }
  }

  /** Select a region another one's sheet names, first undoing whatever hides it. */
  async function showRegion(id: string) {
    const { reason } = visibilityOf(model.regions.get(id)!, model.settings);
    if (reason) await revealRegion(reason, id);
    // On the whole brain the camera stays where it is; a cut may have removed the region.
    else selectRegion(id, { frame: sections.active });
  }

  /** A link in a definition opens its region as a search does, and Back returns to the one it left. */
  async function followLink(id: string) {
    following = {
      from: engineState.model.selectedRegion!.id,
      to: id,
      scene: reader.capture(),
      alone: shownAlone,
      place: ui.readingPlace(),
    };
    const { reason } = visibilityOf(model.regions.get(id)!, model.settings);
    if (reason) await revealRegion(reason, id);
    else selectRegion(id, { frame: true });
  }

  /** Another scene takes the place of the reader's: neither Back nor Restore leads to what it replaced. */
  function forgetFollowed() {
    followed = [];
    following = null;
    beforeReveal = null;
    if (session.state.notice?.action === 'restore') session.notify(null);
  }

  const linkedFrom = () => {
    const last = followed.at(-1);
    return last && last.to === engineState.model.selectedRegion?.id ? last : null;
  };

  /** Back from a followed link: the region it left, seen and read as it was. */
  async function returnFromLink() {
    const link = linkedFrom();
    if (!link) throw new Error('No followed link to return from.');
    const current = commands.begin();
    const failures = await reader.apply(link.scene, current);
    if (!current()) return;
    followed = followed.slice(0, -1);
    beforeReveal = null;
    shownAlone = link.alone;
    session.notify(null);
    if (failures.length) {
      commands.fail(
        'restore',
        new AggregateError(
          failures.map(({ error }) => error),
          'The region the link left was not fully restored.',
        ),
      );
    }
    await tick();
    ui.restoreReadingPlace(link.place ?? { scrollTop: 0 });
  }

  /** A constituent of an overview structure: show it with its own layers, then frame it. */
  async function openConstituent(id: string) {
    // One without a surface is shown on a cut.
    if (model.regions.get(id)!.kind === 'tissue-region') return showRegion(id);
    const current = commands.begin();
    const scene = reader.capture();
    const before = settingsNow();
    try {
      model.setInternalSystem(null);
      if (await commands.openRegion(id, current)) {
        commands.succeeded('region');
        showNamed(id, scene, before);
      }
    } catch (error) {
      commands.failIfCurrent(current, 'region', error, undefined, () => {
        void openConstituent(id);
      });
    }
  }

  async function enterInternal() {
    const current = commands.begin();
    const before = captureBeforeInternal(model.settings, model.defaultDetail);
    session.setQuery('');
    try {
      await sections.setMode('off');
      if (!current()) return;
      await commands.loadDetail(model.defaultDetail, current);
      if (!current()) return;
    } catch (error) {
      commands.failIfCurrent(current, 'internal', error, undefined, () => {
        void enterInternal();
      });
      return;
    }
    model.setInternalSystem(null);
    beforeInternal = before;
    model.setCortexVisible(false);
    model.setSurfaceColor(internalColour(model.settings));
    commands.succeeded('internal');
    camera.frameInternal();
  }

  async function leaveInternalAnatomy() {
    const current = commands.begin();
    const changes = leaveInternal(beforeInternal, model.settings, {
      'cab-np': model.cabNp?.atlas,
      lobe: requiredAtlas(model, 'lobe', model.settings.atlas),
      'lobe-regions': requiredAtlas(model, 'lobe-regions', model.settings.atlas),
    });
    beforeInternal = null;
    session.setQuery('');
    // Both setters release isolation, which would otherwise hold the cortex
    // hidden behind whichever single structure the reader had isolated.
    model.setInternalSystem(changes.internalSystem);
    model.setCortexVisible(changes.cortexVisible);
    try {
      await commands.applySurfaceColor(changes.surfaceColor, current);
      if (current() && changes.detail) await commands.loadDetail(changes.detail, current);
    } catch (error) {
      commands.failIfCurrent(current, 'wholeBrain', error);
    }
    if (!current()) return;
    if (changes.colourLost) {
      const { lang } = session.state;
      session.notify({
        kind: 'info',
        text: t(lang, 'app')[COLOUR_LOST[changes.colourLost]!](
          atlasSwitchLabel(model.settings.atlas, lang),
        ),
      });
    }
    camera.frameWhole();
  }

  const toggleInternalAnatomy = () =>
    insideInternal(model.settings) ? leaveInternalAnatomy() : enterInternal();

  /** Show one internal system (null: all of them), entering internal anatomy by this second door. */
  async function chooseInternalSystem(system: string | null) {
    const current = commands.begin();
    try {
      if (system === 'Spinal cord' && !(await commands.showSpinalCord(true, current))) return;
      // The other door in must clear the cortex's network legend as well.
      if (!insideInternal(model.settings)) {
        beforeInternal = captureBeforeInternal(model.settings, model.settings.detail);
        model.setSurfaceColor(internalColour(model.settings));
        model.setCortexVisible(false);
      }
      model.setInternalSystem(system);
      session.setQuery('');
      const group = catalog.groups.find((entry) => entry.kind === 'structure');
      if (system && group && !view.current.expanded.has(group.key)) session.toggleGroup(group.key);
      commands.succeeded('system');
      camera.frameInternal();
    } catch (error) {
      commands.failIfCurrent(current, 'system', error, undefined, () => {
        void chooseInternalSystem(system);
      });
    }
  }

  /**
   * A grouped unit's parts on their own (`partsSystem`): the level that draws them, on their system
   * alone, by the internal anatomy's door. The unit is not drawn at that level, so the selection ends
   * and the list shows the parts. Leaving internal anatomy gives the reader's level back.
   */
  async function showParts(detail: string, system: string) {
    const current = commands.begin();
    const before = captureBeforeInternal(model.settings, detail);
    try {
      await commands.loadDetail(detail, current);
      if (!current()) return;
      if (!insideInternal(model.settings)) {
        beforeInternal = before;
        model.setSurfaceColor(internalColour(model.settings));
        model.setCortexVisible(false);
      } else if (beforeInternal) {
        beforeInternal = { ...beforeInternal, appliedDetail: detail };
      }
      model.setInternalSystem(system);
      session.setQuery('');
      selectRegion(null);
      const group = catalog.groups.find((entry) => entry.kind === 'structure');
      if (group && !view.current.expanded.has(group.key)) session.toggleGroup(group.key);
      commands.succeeded('system');
      camera.frameInternal();
      await tick();
      rescueFocus(FOCUS_TARGETS.activeTab);
    } catch (error) {
      commands.failIfCurrent(current, 'system', error, undefined, () => {
        void showParts(detail, system);
      });
    }
  }

  async function setSpinalCordVisible(visible: boolean) {
    if (!hasSpinalCord) {
      session.notify({
        kind: 'info',
        text: t(session.state.lang, 'display').spinalCordUnavailable,
      });
      return;
    }
    const current = commands.begin();
    const had = engineState.model.selectedRegion;
    try {
      if (!(await commands.showSpinalCord(visible, current))) return;
      notifyClearedSelection(had);
      camera.frameWhole();
    } catch (error) {
      commands.failIfCurrent(current, 'cord', error, undefined, () => {
        void setSpinalCordVisible(visible);
      });
    }
  }

  /** The gizmo's Reset view: the opening camera, and nothing the reader built. */
  function resetView() {
    camera.recenter();
    if (!session.setView('oblique')) throw new Error('Unknown view: oblique');
    camera.applyView('oblique');
  }

  /**
   * Start over, from the settings menu: the opening picture (the atlas a plain page opens on, display,
   * cut, camera, and the list), with the scene before it held for the notice's Restore. Not wrapped in
   * `display`, which would announce the cleared selection as a mishap. A command still loading would
   * land over it, so it is overtaken. The atlas loads first, so a failed load resets nothing.
   */
  async function startOver() {
    const current = commands.begin();
    const scene = reader.capture();
    const atlas = model.manifest.atlases[0]!.id;
    const label = atlasSwitchLabel(atlas, session.state.lang);
    try {
      await commands.loadAtlas(atlas, current);
    } catch (error) {
      commands.failIfCurrent(current, 'layer', error, label, () => void startOver());
      return;
    }
    if (!current()) return;
    commands.succeeded('layer', label);
    session.setQuery('');
    void sections.setMode('off');
    model.reset();
    returnPaint(atlas);
    const surface = cortexSurface.surface;
    cortexSurface.setSurface('pial');
    afterReset();
    resetView();
    forgetFollowed();
    beforeReveal = { scene, region: null, surface };
    session.notify({
      kind: 'info',
      text: t(session.state.lang, 'display').startedOver,
      action: 'restore',
    });
  }

  /**
   * Display's settings back to the prepared display (a lesson's, else the defaults); the camera, data
   * choices, selection, cut and lesion stay.
   */
  function resetDisplay() {
    commands.begin();
    // Hidden parts, Focus and isolation can be many choices: the notice offers them back.
    const scene = reader.capture();
    const prepared = displayBaseline();
    // No view is prepared exploded; the brain put back together is framed as the toggle frames it.
    const exploded = model.settings.exploded;
    display(() => {
      model.setHemisphere(prepared.hemisphere);
      model.setCortexVisible(prepared.cortexVisible);
      model.setCortexOpacity(prepared.cortexOpacity);
      model.setExploded(false);
      model.setInternalVisible(prepared.internalVisible);
      model.restoreHiddenRegions();
      if (prepared.hiddenRegions.size) model.hideRegions([...prepared.hiddenRegions]);
      model.clearIsolation();
      model.setFocused(prepared.focused && engineState.model.selectedRegion !== null);
    });
    if (exploded) camera.frameWhole();
    const surface = cortexSurface.surface;
    cortexSurface.setSurface('pial');
    afterReset();
    beforeReveal = { scene, region: null, surface };
    session.notify({
      kind: 'info',
      text: t(session.state.lang, 'display').displayReset,
      action: 'restore',
    });
  }

  return {
    selectRegion,
    pickRegion,
    /** Direct choices from the brain, tree or search, excluding scripted selections and Undo. */
    onRegionChoice(listener: (id: string) => void) {
      choices.add(listener);
      return () => choices.delete(listener);
    },
    undoPick,
    /** How many region choices the reader has made, clearing included: a newer count overtakes a download. */
    get selectionIntent(): number {
      return selectionIntent;
    },
    /** Whether the notice's Undo of a stage click still applies: the click's region is still the selection. */
    get pickUndoable(): boolean {
      return replaced !== null && engineState.model.selectedRegion?.id === replaced.by;
    },
    clearSelection,
    toggleFocus,
    isolateSelection,
    hideSelection,
    hideRegions,
    showRegions,
    undoDissection,
    restoreHiddenRegions,
    revealRegion,
    restoreBeforeReveal,
    /** The region a reveal opened while the scene from before it is held, else null. */
    get revealedRegion(): string | null {
      return beforeReveal?.region ?? null;
    },
    openConstituent,
    followLink,
    /** The region whose definition's link opened the one in front, which Back returns to. */
    get linkedFrom(): string | null {
      return linkedFrom()?.from ?? null;
    },
    returnFromLink,
    forgetFollowed,
    showRegion,
    toggleInternalAnatomy,
    chooseInternalSystem,
    rememberInternalColour() {
      if (!insideInternal(model.settings)) return;
      beforeInternal ??= captureBeforeInternal(model.settings, model.settings.detail);
      beforeInternal.surfaceColor = model.settings.surfaceColor;
    },
    showParts,
    chooseLayer,
    setHemisphere: (value: Hemisphere) =>
      display(() => {
        shownAlone = null;
        model.setHemisphere(value);
        camera.frameWhole();
      }),
    setCortexVisible: (value: boolean) => display(() => model.setCortexVisible(value)),
    setCortexOpacity: (value: number) => display(() => model.setCortexOpacity(value)),
    setExploded,
    setCortexSurface: (value: CortexSurface) => display(() => cortexSurface.setSurface(value)),
    setInternalVisible: (value: boolean) => display(() => model.setInternalVisible(value)),
    setSpinalCordVisible,
    resetView,
    startOver,
    resetDisplay,
  };
}

export type AnatomyCommands = ReturnType<typeof createAnatomyCommands>;
