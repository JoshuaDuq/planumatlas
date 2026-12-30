/**
 * What the Linked MRI dialog does beside drawing:
 * whether it is open, which plane a compact view shows, and the moves of the shared crosshair: a slider, a
 * click, the wheel. StageRegion builds one, registers `show`, `openPreparedPlane`, `close` and `isOpen` as the
 * `showMri`, `openPreparedPlane`, `closeMpr` and `mprOpen` ports, and mounts `MprDialog` with it.
 */
import { readoutOf } from '../../lib/core/coordinates/readout.ts';
import type { EngineModel, EngineSections, MprPlane, Vec3 } from '../../lib/engine/api.ts';
import type { Region } from '../../lib/types/index.ts';
import { SETTLE_MS } from '../../lib/engine/render/quality.ts';
import { AXES, COORDINATE_LIMIT, PLANES } from './mpr-geometry.ts';

export interface MprDialogDeps {
  engine: {
    model: Pick<EngineModel, 'manifest' | 'settings'>;
    sections: Pick<
      EngineSections,
      | 'load'
      | 'state'
      | 'display'
      | 'publishedWindow'
      | 'setCrosshair'
      | 'setWindow'
      | 'setDisplay'
      | 'setAgreement'
      | 'regionAt'
    >;
  };
  /** The region the 3D brain draws under the crosshair becomes the selection. */
  select: (regionId: string) => void;
  /** Whether a slider or wheel move selects too; a click on a picture always does. */
  selectsOnMove?: () => boolean;
  /** The stage cuts on the plane a picture was clicked in, through the crosshair. */
  showPlane: (plane: MprPlane) => unknown;
}

export type Overlay = 'none' | 'segmentation' | 'colours';

const clamp = (value: number) => Math.max(-COORDINATE_LIMIT, Math.min(COORDINATE_LIMIT, value));

/**
 * The coordinate after one wheel notch, or null when the wheel cannot move it (a horizontal wheel,
 * or the end of the range), so the page keeps the event.
 * Scrolling down moves toward the negative end, one of the reader's millimetres (`step`) a notch
 * whatever the delta.
 */
export function wheelCoordinate(coordinate: number, deltaY: number, step = 1): number | null {
  const next = clamp(coordinate - step * Math.sign(deltaY));
  return deltaY === 0 || next === coordinate ? null : next;
}

export function createMprDialog({
  engine,
  select,
  selectsOnMove = () => true,
  showPlane,
}: MprDialogDeps) {
  const { sections } = engine;
  const { scale } = readoutOf(engine.model.manifest.coordinate_spaces);
  let open = $state(false);
  let instant = $state(false);
  // The plane a compact view shows; the crosshair stays linked across all three.
  let plane = $state<MprPlane>('axial');
  // The plane drawn at half resolution: its slider is held and moved within SETTLE_MS.
  let previewPlane = $state<MprPlane | null>(null);
  // The plane whose slider is held, paused or not.
  let dragging: MprPlane | null = null;
  let settle: ReturnType<typeof setTimeout> | undefined;
  // The dock's width the reader dragged it to, in CSS pixels; null keeps the layout's own.
  let width = $state<number | null>(null);
  // Three planes through the crosshair, or serial sections of `plane`.
  let layout = $state<'planes' | 'series'>('planes');
  // Whether the pictures mark the crosshair; it moves and reads out all the same.
  let crosshairShown = $state(true);

  // One frame of work per kind, the latest value only: a drag is not a queue of resamples.
  const waiting = new Map<string, () => void>();
  let frame: number | null = null;
  let windowChange: { center?: number; width?: number } | null = null;
  function schedule(kind: string, run: () => void) {
    waiting.set(kind, run);
    frame ??= requestAnimationFrame(() => {
      frame = null;
      const runs = [...waiting.values()];
      waiting.clear();
      for (const next of runs) next();
    });
  }

  // Only the latest point selects: an earlier answer can land after it while the ribbon downloads.
  let request = 0;
  let failedPoint = $state.raw<Vec3 | null>(null);
  const samePoint = (a: Vec3, b: Vec3) => a.every((value, axis) => value === b[axis]);
  // The last lookup asked for, and the last one answered. What the brain draws at a point changes with `display`.
  type Lookup = { point: Vec3; display: string };
  let asked: Lookup | null = null;
  let answered = $state.raw<(Lookup & { region: Region | null }) | null>(null);
  const isAt = (lookup: Lookup | null, point: Vec3) =>
    lookup !== null && samePoint(lookup.point, point) && lookup.display === displayed();
  function displayed(): string {
    const { atlas, detail, hemisphere, cortexVisible, internalVisible, isolatedRegion } =
      engine.model.settings;
    const hidden = [...engine.model.settings.hiddenRegions].sort();
    return JSON.stringify([
      [atlas, detail, hemisphere, cortexVisible, internalVisible, isolatedRegion],
      hidden,
    ]);
  }
  function dropLookup() {
    request++;
    asked = null;
  }
  function invalidateLookup() {
    dropLookup();
    clearTimeout(settle);
    failedPoint = null;
    previewPlane = dragging = null;
    for (const plane of PLANES) waiting.delete(`position-${plane}`);
  }

  function close() {
    invalidateLookup();
    open = false;
  }

  /** Find the region the 3D brain draws at the crosshair, for the readout and, if `selects`, the selection. */
  function lookUp({ selects }: { selects: boolean }) {
    failedPoint = null;
    const applied: Vec3 = [...sections.state.crosshair];
    const lookup: Lookup = { point: applied, display: displayed() };
    asked = lookup;
    const mine = ++request;
    // A stage control can move this crosshair while the MRI stays docked.
    const current = () => mine === request && samePoint(applied, sections.state.crosshair);
    void sections.regionAt(applied).then(
      (region) => {
        if (!current()) return;
        answered = { ...lookup, region };
        if (region && selects) select(region.id);
      },
      (error: unknown) => {
        console.error(error);
        if (current()) failedPoint = applied;
      },
    );
  }
  function selectPoint(point: Vec3) {
    invalidateLookup();
    sections.setCrosshair(point);
    lookUp({ selects: true });
  }

  const along = (name: MprPlane, coordinate: number): Vec3 => {
    const point: [number, number, number] = [...sections.state.crosshair];
    point[AXES[name]] = coordinate;
    return point;
  };

  /** Move the shared crosshair during a drag. Only the committed position selects a 3D solid. */
  function moveTo(name: MprPlane, coordinate: number, preview = false) {
    dropLookup();
    failedPoint = null;
    schedule(`position-${name}`, () => {
      clearTimeout(settle);
      previewPlane = dragging = preview ? name : null;
      if (preview) settle = setTimeout(() => (previewPlane = null), SETTLE_MS);
      const point = along(name, coordinate);
      if (sections.state.crosshair[AXES[name]] !== coordinate)
        sections.setCrosshair(point, preview);
      if (!preview) lookUp({ selects: selectsOnMove() });
    });
  }

  function show(options: { instant: boolean }) {
    instant = options.instant;
    open = true;
  }

  return {
    get open() {
      return open;
    },
    set open(value: boolean) {
      if (value) open = true;
      else close();
    },
    lookupFailedAt(point: Vec3) {
      return failedPoint !== null && samePoint(failedPoint, point);
    },
    /** The region the 3D brain draws at a point, once found; null before that and where it draws none. */
    drawnAt(point: Vec3): Region | null {
      return isAt(answered, point) ? answered!.region : null;
    },
    /** Finds that region for a crosshair or a display changed elsewhere, without selecting it. */
    identify() {
      const { crosshair } = sections.state;
      if (open && !isAt(asked, crosshair) && !isAt(answered, crosshair)) {
        lookUp({ selects: false });
      }
    },
    get instant() {
      return instant;
    },
    set instant(value: boolean) {
      instant = value;
    },
    get plane() {
      return plane;
    },
    get previewPlane() {
      return previewPlane;
    },
    get width() {
      return width;
    },
    set width(value: number | null) {
      width = value;
    },
    set plane(value: MprPlane) {
      plane = value;
    },
    get layout() {
      return layout;
    },
    get crosshairShown() {
      return crosshairShown;
    },
    set crosshairShown(value: boolean) {
      crosshairShown = value;
    },
    set layout(value: 'planes' | 'series') {
      layout = value;
    },
    /** The `mprOpen` question. */
    isOpen: () => open,
    /** The `showMri` port, called once the scan is loaded. */
    show,
    /** The lesson's prepared plane: loads, and shows only if the step has not moved on. */
    async openPreparedPlane(name: MprPlane, canOpen: () => boolean) {
      if (!PLANES.includes(name)) throw new Error(`Unknown MRI plane: ${name}`);
      await sections.load();
      if (!canOpen()) return;
      plane = name;
      layout = 'planes';
      show({ instant: false });
    },
    /** The `closeMpr` port: `M` is a keyboard close. */
    close(options: { instant: boolean }) {
      instant = options.instant;
      close();
    },

    /**
     * A click on the 3D brain: the crosshair goes to where the ray met the region's surface, and the
     * click has already chosen the region, so the crosshair does not choose again. It also outranks
     * an MRI click whose region is still being found.
     */
    follow(point: Vec3) {
      if (!open) return;
      invalidateLookup();
      sections.setCrosshair(point);
    },
    moveTo,
    /** Native range inputs can end at their starting value without firing change. */
    finishDrag(name: MprPlane, coordinate: number) {
      if (dragging === name || waiting.has(`position-${name}`)) moveTo(name, coordinate);
    },
    /** A click on a picture, at the point under it; the stage cuts on `name`. */
    pick(name: MprPlane, point: Vec3) {
      selectPoint(point);
      void showPlane(name);
    },
    /** The wheel over a panel; false when the page should keep it. */
    wheel(name: MprPlane, deltaY: number): boolean {
      const next = wheelCoordinate(sections.state.crosshair[AXES[name]], deltaY, scale);
      if (next === null) return false;
      selectPoint(along(name, next));
      return true;
    },
    /** Window and level, each from its own slider, coalesced to one call a frame. */
    setWindow(change: { center?: number; width?: number }) {
      windowChange = { ...windowChange, ...change };
      schedule('window', () => {
        const display = sections.display!;
        const { center = display.windowCenter, width = display.windowWidth } = windowChange!;
        windowChange = null;
        sections.setWindow(center, width);
      });
    },
    /** What is mixed into the scan: nothing, the segmentation's colours or the 3D view's. */
    setOverlay(choice: Overlay) {
      sections.setDisplay({ overlay: choice === 'segmentation', colours: choice === 'colours' });
    },
    /**
     * The scan in its own window with no overlay and the crosshair shown, at once: a move still waiting
     * for its frame is dropped.
     */
    resetDisplay() {
      crosshairShown = true;
      const { center, width } = sections.publishedWindow!;
      waiting.delete('window');
      windowChange = null;
      sections.setWindow(center, width);
      sections.setDisplay({ overlay: false, colours: false });
    },
    /** Hiding never downloads, so it cannot fail. */
    hideAgreement() {
      void sections.setAgreement(null);
    },
    dispose() {
      invalidateLookup();
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      waiting.clear();
    },
  };
}

export type MprDialogController = ReturnType<typeof createMprDialog>;
