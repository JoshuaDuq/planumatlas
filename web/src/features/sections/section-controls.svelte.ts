/**
 * What the Section popover and the section bar share: the plane
 * the reader chose while its anatomy is prepared, the plane choice itself, the slider's one cut build at a
 * time, the Linked MRI opener and the failure the bar reports. The two components are separate snippets of
 * the dock, so they read one instance, built once beside the dock.
 */
import { crosshairThrough } from '../../lib/core/coordinates/crosshair.ts';
import { readoutOf } from '../../lib/core/coordinates/readout.ts';
import type { SceneCommands } from '../../lib/core/state/scene-commands.ts';
import type {
  EngineCamera,
  EngineModel,
  EngineSections,
  MprPlane,
  SectionsState,
} from '../../lib/engine/api.ts';
import type { SessionStore } from '../../lib/state/session.svelte.ts';
import type { CutMode } from '../../lib/types/index.ts';
import type { SectionFailureOperation, SentenceInput } from './section-text.ts';

/** Projecting an oblique crosshair back onto its normal can introduce floating-point roundoff. */
export function enteredOffset(applied: number, entered: number | null): number | null {
  if (entered === null) return null;
  const tolerance = 8 * Number.EPSILON * Math.max(1, Math.abs(applied), Math.abs(entered));
  return Math.abs(applied - entered) <= tolerance ? entered : null;
}

const sliderTravel = ([low, high]: readonly [number, number], offset: number) =>
  [Math.min(low, offset), Math.max(high, offset)] as const;

export interface SectionControlsDeps {
  engine: {
    sections: Pick<
      EngineSections,
      | 'state'
      | 'active'
      | 'frame'
      | 'offsetRange'
      | 'anatomyRange'
      | 'offset'
      | 'setMode'
      | 'setCrosshair'
      | 'setOffset'
      | 'setOffsetReady'
      | 'setAnglesReady'
      | 'setDisplay'
      | 'cutSpacingMm'
    >;
    model: Pick<EngineModel, 'state' | 'anchorOf' | 'manifest' | 'cabNp'>;
    camera: Pick<EngineCamera, 'faceCut'>;
  };
  /** The sections' display snapshot, replaced on every engine `change` (engine-sync). */
  engineState: { readonly sections: SectionsState };
  commands: Pick<SceneCommands, 'begin' | 'cut'>;
  session: Pick<SessionStore, 'setView'>;
  /** The reader closed the cut and nothing replaced it. */
  onClosed: () => Promise<void>;
  /** Loads the scan, then opens the Linked MRI dialog. */
  openLinkedMri: (options: { instant: boolean; signal?: AbortSignal }) => Promise<unknown>;
}

export function createSectionControls({
  engine,
  engineState,
  commands,
  session,
  onClosed,
  openLinkedMri,
}: SectionControlsDeps) {
  const { sections, model, camera } = engine;
  // Every position here is in the reader's millimetres; the engine's are surface RAS.
  const readout = readoutOf(model.manifest.coordinate_spaces);
  const shownOffset = () => readout.offset(sections.offset, sections.frame.normal);
  const toRas = (offset: number) => readout.toRas(offset, sections.frame.normal);
  // The plane the reader chose while its anatomy is still being prepared.
  let pendingPlane = $state<CutMode | null>(null);
  // Counts the plane choices: only the latest one settling ends the pending plane.
  let choices = 0;
  // A failure is said and shown until the reader acts on the section again, or another command
  // changes the plane.
  let failure = $state.raw<{
    error: unknown;
    mode: CutMode;
    operation: SectionFailureOperation;
    signal?: AbortSignal;
  } | null>(null);
  let opening = $state.raw<{ instant: boolean; signal?: AbortSignal } | null>(null);
  let appliedEntry = $state.raw<{
    plane: CutMode;
    tilt: number;
    azimuth: number;
    value: number;
  } | null>(null);
  let exactFieldRevision = 0;

  function rememberPosition(value: number, exact: boolean) {
    const { mode: plane, tilt, azimuth } = sections.state;
    appliedEntry =
      exact && enteredOffset(shownOffset(), value) !== null
        ? { plane, tilt, azimuth, value }
        : null;
  }

  const state = $derived(engineState.sections);
  // The engine's getters are not reactive: each is read again with every new snapshot.
  const measures = $derived.by(() => {
    void state;
    return {
      active: sections.active,
      offset: shownOffset(),
      offsetRange: readout.range(sections.offsetRange, sections.frame.normal),
      travel: sliderTravel(
        readout.range(sections.anatomyRange, sections.frame.normal),
        shownOffset(),
      ),
      spacing: sections.cutSpacingMm(state.cutAtlas),
    };
  });

  function report(
    error: unknown,
    operation: SectionFailureOperation = 'section',
    signal?: AbortSignal,
  ) {
    console.error(error);
    failure = { error, mode: sections.state.mode, operation, signal };
  }

  /** The reader acts on the section again: an earlier failure is no longer the news. */
  function act() {
    failure = null;
  }

  /** Cuts on a plane, through the selected region or, when not, through the crosshair as it is. */
  async function cutOn(plane: CutMode, throughSelection: boolean) {
    act();
    if (plane === (pendingPlane ?? sections.state.mode)) return;
    const choice = ++choices;
    pendingPlane = plane === 'off' ? null : plane;
    try {
      if (!(await commands.cut(plane, commands.begin()))) return;
      if (plane === 'off') {
        if (choice === choices) await onClosed();
        return;
      }
      // A plane chosen while this one was prepared replaced it; that choice frames its own cut.
      if (!sections.active || sections.state.mode !== plane) return;
      // The new plane meets the region already chosen, not the midline the slider was left on.
      const region = throughSelection && model.state.selectedRegion;
      const anchor = region && model.anchorOf(region.id);
      if (anchor) {
        sections.setCrosshair(
          crosshairThrough(anchor, sections.frame.normal, sections.offsetRange),
        );
      }
      face();
    } catch (error) {
      // The reader closed this cut or chose another plane: its failure is not theirs to read.
      if (choice === choices) report(error);
      else console.error(error);
    } finally {
      // Also after a failure, so the bar says why instead of preparing for ever; and only for the latest
      // choice, so an overtaken one cannot end a newer plane's preparation.
      if (choice === choices) pendingPlane = null;
    }
  }

  /** The cut faces the reader, from the side it keeps. */
  function face() {
    const faced = camera.faceCut();
    if (faced) session.setView(faced);
  }

  // One cut build at a time. A newer value replaces the one waiting, so the pointer never queues a stack of
  // planes and the page never builds inside the input event.
  let queued: (() => Promise<void>) | null = null;
  let sliding = $state<'position' | 'angles' | null>(null);
  function slide(kind: 'position' | 'angles', run: () => Promise<void>) {
    queued = run;
    const building = sliding !== null;
    sliding = kind;
    if (building) return;
    const step = () => {
      const next = queued;
      queued = null;
      if (!next) {
        sliding = null;
        return;
      }
      next().then(step, (error: unknown) => {
        report(error);
        step();
      });
    };
    step();
  }

  const cutAtlases = model.manifest.cut_atlases ?? [];

  return {
    get state() {
      return state;
    },
    /** The plane on screen, or the one being prepared. */
    get plane(): CutMode {
      return pendingPlane ?? state.mode;
    },
    /** The chosen plane's anatomy is still being prepared: the bar names it and has nothing to move yet. */
    get pending() {
      return (pendingPlane ?? state.mode) !== state.mode;
    },
    get active() {
      return measures.active;
    },
    /** The positions are the MNI template's millimetres rather than surface RAS. */
    mni: readout.mni,
    get offset() {
      return measures.offset;
    },
    get offsetRange() {
      return measures.offsetRange;
    },
    /** The slider's ends: the anatomy's, or the cut's own position where a link set it beyond. */
    get travel() {
      return measures.travel;
    },
    get spacing() {
      return measures.spacing;
    },
    /** The sliders whose cut is queued or building: the cut lags them until it lands. */
    get sliding() {
      return sliding;
    },
    /** The cut's mode changed under the failure: it is no longer the news (SectionBar drops it). */
    forgetFailure: act,
    forgetMriFailure(signal: AbortSignal) {
      if (failure?.signal === signal) act();
    },
    get failure(): unknown {
      return failure !== null && failure.mode === state.mode ? failure.error : null;
    },
    get failureOperation() {
      return failure?.operation ?? 'section';
    },
    /** The Linked MRI is loading: a second press waits for it. */
    get opening() {
      return opening !== null;
    },
    nextbrain: ({
      'subject-segmentation': 'nextbrainSegmented',
      'atlas-estimate': 'nextbrainEstimated',
    }[cutAtlases.find((atlas) => atlas.id === 'nextbrain')?.procedure ?? ''] ??
      'nextbrainWarped') as SentenceInput['nextbrain'],
    colourAtlases: {
      cabNp: model.cabNp?.atlas,
      striatal: model.manifest.striatal_networks?.id,
    },

    /**
     * A plane chosen in the popover is a scene command: its first cut downloads, and a later command
     * overtakes it. The bar names the plane at once. A plane already chosen does nothing.
     */
    choose: (plane: CutMode) => cutOn(plane, true),

    /**
     * A click on a Linked MRI plane: the stage cuts on the same plane through the point clicked, so the
     * region it selects shows on the cut face.
     */
    showMriPlane: (plane: MprPlane) => cutOn(plane, false),

    /** The bar's Close: the whole brain again. The caller has already moved focus to the Section tool. */
    async close() {
      act();
      const choice = ++choices;
      pendingPlane = null;
      try {
        await sections.setMode('off');
        if (choice === choices) await onClosed();
      } catch (error) {
        report(error);
      }
    },

    /** The position slider: the picture keeps the last complete cut until the next is ready. */
    slideOffset(offset: number, exact = false) {
      act();
      const revision = exactFieldRevision;
      slide('position', async () => {
        if (revision !== exactFieldRevision) return;
        await sections.setOffsetReady(toRas(offset));
        if (revision === exactFieldRevision) rememberPosition(offset, exact);
      });
    },

    /** The exact field, already checked against the range. */
    setOffset(offset: number) {
      act();
      exactFieldRevision++;
      try {
        sections.setOffset(toRas(offset));
        rememberPosition(offset, true);
      } catch (error) {
        report(error);
      }
    },

    slideAngles(tilt: number, azimuth: number) {
      act();
      slide('angles', () => sections.setAnglesReady(tilt, azimuth));
    },

    setReverse(reverse: boolean) {
      act();
      try {
        sections.setDisplay({ reverse });
        face();
      } catch (error) {
        report(error);
      }
    },

    /** The bar's Linked MRI, and the `M` key (the keymap's `openMpr` port). */
    async openLinkedMri(options: { instant: boolean; signal?: AbortSignal }) {
      const { signal } = options;
      if (opening || signal?.aborted) return;
      act();
      opening = options;
      const release = () => {
        if (opening === options) opening = null;
      };
      signal?.addEventListener('abort', release, { once: true });
      try {
        await openLinkedMri(options);
      } catch (error) {
        if (!signal?.aborted) report(error, 'mri', signal);
      } finally {
        signal?.removeEventListener('abort', release);
        release();
      }
    },

    /** Only an orthogonal entry is also a coordinate of the linked MRI crosshair. */
    get exactPlane(): MprPlane | null {
      void state;
      const cut = this.current;
      return cut?.exactOffset !== undefined && cut.plane !== 'oblique' && cut.plane !== 'off'
        ? cut.plane
        : null;
    },

    /** The cut on screen, for the exported image's caption; null while none is, or while it is prepared. */
    get current() {
      if (!sections.active || pendingPlane) return null;
      const { mode, tilt, azimuth } = sections.state;
      const offset = shownOffset();
      const exactOffset =
        appliedEntry?.plane === mode &&
        appliedEntry.tilt === tilt &&
        appliedEntry.azimuth === azimuth
          ? enteredOffset(offset, appliedEntry.value)
          : null;
      return {
        plane: mode,
        offset,
        tilt,
        azimuth,
        ...(readout.mni && { mni: true }),
        ...(exactOffset !== null && { exactOffset }),
      };
    },
  };
}

export type SectionControls = ReturnType<typeof createSectionControls>;
