import type { StrokeCasesStore } from '../lib/state/stroke-cases.svelte.ts';
import type { UserMapStore } from '../lib/state/user-map.svelte.ts';
import type { UserScanStore } from '../lib/state/user-scan.svelte.ts';
import type { HighlightsStore } from '../lib/state/highlights.svelte.ts';
import type { PracticeStore } from '../lib/state/practice.svelte.ts';
import type { FtractStore } from '../lib/state/ftract.svelte.ts';
import type { CorticalLayersStore } from '../lib/state/cortical-layers.svelte.ts';
import type { RegionThicknessStore } from '../lib/state/cortical-thickness.svelte.ts';
import type { Networks17Store } from '../lib/state/networks-17.svelte.ts';
import type { RegionOverlapsStore } from '../lib/state/region-overlaps.svelte.ts';
import type { MapOverlap } from '../lib/state/map-overlap.svelte.ts';
import type { MapReach } from '../lib/state/map-reach.svelte.ts';
import type { VisualFieldMapStore } from '../lib/state/visual-field-map.svelte.ts';
import type { BodyMapStore } from '../lib/state/body-map.svelte.ts';
import { flushSync, getContext } from 'svelte';
import type { AnatomyCommands } from '../lib/controller/anatomy.svelte.ts';
import type { AppContext } from '../lib/controller/context.ts';
import type { CoordinatePlacement } from '../lib/controller/coordinates.ts';
import type { Excursions } from '../lib/controller/excursion.svelte.ts';
import type { Links } from '../lib/controller/links.ts';
import type { PublishedAnatomy } from '../lib/core/assets/published-anatomy.ts';
import type { createCatalog } from '../lib/core/catalog/catalog.ts';
import type { ClinicalCatalog } from '../lib/core/clinical/catalog.ts';
import type { CircuitCatalog } from '../lib/core/learning/catalog.ts';
import type { SceneCommands } from '../lib/core/state/scene-commands.ts';
import type { LesionStore } from '../lib/state/lesion.svelte.ts';
import { MINIMUM_LENGTH } from '../lib/core/tracts.ts';
import { decodeState } from '../lib/core/state/url-state.ts';
import { VIEW_DIRECTIONS } from '../lib/engine/render/camera-views.ts';
import { createClinicalProseStore } from '../lib/state/clinical-prose.svelte.ts';
import { createLanguage } from '../lib/state/language.svelte.ts';
import { createMedia } from '../lib/state/media.svelte.ts';
import { createEmbed } from '../lib/state/embed.svelte.ts';
import { PREF_KEYS, createKeyPreference, readPref, writePref } from '../lib/state/prefs.ts';
import { createSessionStore } from '../lib/state/session.svelte.ts';
import { createStageLayout } from '../lib/state/stage-layout.svelte.ts';
import { SEEN, firstLaunch } from '../features/guide/first-launch.ts';
import { createTheme } from '../lib/state/theme.svelte.ts';
import type { Language } from '../lib/types/index.ts';
import type { announceView } from '../lib/state/view.svelte.ts';
import { createPorts } from './ports.ts';

const DISMISSED = 'dismissed';

/** What the page is told when the start fails: `startFailure`'s text, or a capability error's alone. */
export interface StartFailure {
  text: string;
  button?: string;
  dropLink?: boolean;
}

/**
 * Everything that exists once the engine does: the stores over it, and the controllers, each built
 * once and shared by every region. `AppContext` is what a controller is given.
 */
export interface World extends AppContext {
  /** Every published anatomy, as the index lists them: another is another page (`links.switchAnatomy`). */
  anatomies: readonly PublishedAnatomy[];
  /** The anatomy catalog, as the language and settings it shows. */
  regions: ReturnType<typeof createCatalog>;
  clinical: ClinicalCatalog;
  circuits: CircuitCatalog;
  /** The one scene-command instance: its intent counter orders every command that waits on a download. */
  commands: SceneCommands;
  anatomy: AnatomyCommands;
  excursions: Excursions;
  links: Links;
  /** The live announcer: an eye press hands it the part sentence after its command. */
  speech: ReturnType<typeof announceView>;
  /** The placed lesion, its measurement and the findings near it. */
  lesion: LesionStore;
  /** Placing a published coordinate, or null on an anatomy that publishes no coordinate spaces. */
  coordinates: CoordinatePlacement | null;
  /** The visual-field map's dot and the cortex last read. */
  visualFieldMap: VisualFieldMapStore;
  /** The body map's part the reader picked. */
  bodyMap: BodyMapStore;
  /** The stroke cases on the stage, and the cohort they come from. */
  strokeCases: StrokeCasesStore;
  /** The reader's own map, read from a file on their machine. */
  userMap: UserMapStore;
  /** The reader's own scan, segmented in this browser and opened as an anatomy of the page. */
  userScan: UserScanStore;
  /** Follows the page's scan from here, once the app has opened: told what it missed meanwhile. */
  followScan: () => void;
  /** The regions the reader highlighted, in their own colours. */
  highlights: HighlightsStore;
  /** Practice, and the round it has on the stage. */
  practice: PracticeStore;
  /** BigBrain's layer cell densities, downloaded when a Julich-Brain area's sheet first asks. */
  corticalLayers: CorticalLayersStore;
  ftract: FtractStore;
  /** Each cortical region's mean thickness, downloaded when its measurements first open. */
  regionThickness: RegionThicknessStore;
  /** Each region's shares of Yeo's 17 networks, downloaded when first opened or first drawn. */
  regionNetworks17: Networks17Store;
  /** What a cortical region reaches through another atlas, downloaded at the first cortical selection. */
  regionOverlaps: RegionOverlapsStore;
  /** That map drawn against the open function, and the cortex both cover. */
  mapOverlap: MapOverlap;
  /** What each of the reader's maps has on the cortex on screen. */
  mapReach: MapReach;
}

/** Runs `build` where `$effect`s may be created and settles them, as a component's setup would. */
export function effectRoot<T>(build: () => T): { value: T; stop: () => void } {
  let value!: T;
  const stop = $effect.root(() => {
    value = build();
  });
  flushSync();
  return { value, stop };
}

/**
 * The page's state that exists before the engine does (the language, the theme, the session with
 * the download's progress and a failed start) and, once the engine has loaded, the `world`. Regions
 * read it from the context `mount` is given, and render what needs the engine under `world`.
 */
export function createApp(reopen: () => void = () => location.reload()) {
  const arrived = decodeState(location.hash).state;
  const language = createLanguage(arrived.lang);
  const session = createSessionStore({
    views: Object.keys(VIEW_DIRECTIONS),
    lang: language.current,
  });
  let world = $state.raw<World | null>(null);
  let guideOffered = $state(!arrived.embed && firstLaunch(location.hash));
  // Every reader, returning or blocking site data, sees the tip until they dismiss it.
  let detailTipOffered = $state(!arrived.embed && readPref(PREF_KEYS.detailTip) !== DISMISSED);
  let touring = $state(false);
  let failure = $state.raw<StartFailure | undefined>();
  // The Tracts panel's length filter, which the Linked MRI redraws its tracts by.
  let tractsMinimum = $state<number>(MINIMUM_LENGTH.min);
  const cleanups: (() => unknown)[] = [];
  let disposed = false;

  const theme = createTheme((current) => {
    session.setTheme(current);
    world?.engine.applyTheme(current);
  });
  const media = createMedia();
  const { ports, register } = createPorts();
  const stage = createStageLayout({
    media,
    onDock: (options) => world?.engine.camera.refitDock(options),
  });
  cleanups.push(theme.dispose);

  return {
    language,
    theme,
    keyPreference: createKeyPreference(),
    /** Here rather than in the world, so a link that names a deficit asks for it before the engine opens. */
    clinicalProse: createClinicalProseStore(),
    /** Set for the life of the page when its link says it is embedded (`embed=1`). */
    embed: arrived.embed ? createEmbed() : null,
    session,
    media,
    stage,
    ports,
    registerPorts: register,
    /** Opens the anatomy the address names (`links.switchAnatomy`). */
    reopen,

    get guideOffered() {
      return guideOffered;
    },
    /** Started or declined: either way a later visit does not offer it again. */
    dismissGuideOffer() {
      writePref(PREF_KEYS.guide, SEEN);
      guideOffered = false;
    },
    /** While the guided tour runs, from the invitation or the settings menu. */
    get touring() {
      return touring;
    },
    set touring(next: boolean) {
      touring = next;
    },

    /** The stage's tip pointing to NextBrain's internal anatomy, until dismissed or NextBrain is shown. */
    get detailTipOffered() {
      return detailTipOffered;
    },
    dismissDetailTip() {
      writePref(PREF_KEYS.detailTip, DISMISSED);
      detailTipOffered = false;
    },

    /** The settings menu's choice: shown, announced and remembered. */
    chooseLanguage(next: Language) {
      language.set(next);
      session.setLang(next);
    },

    get tractsMinimum() {
      return tractsMinimum;
    },
    set tractsMinimum(minimum: number) {
      tractsMinimum = minimum;
    },

    get world() {
      return world;
    },
    /** Set once the engine has loaded; the regions that need it render from here. */
    attach(next: World) {
      world = next;
      // Before the engine goes, so the regions that draw from it unmount first.
      cleanups.push(() => {
        world = null;
        flushSync();
      });
    },

    get failure() {
      return failure;
    },
    /** The stage says why the start failed, in the reader's language. */
    fail(error: Error, shown: StartFailure) {
      session.setError(error);
      failure = shown;
    },

    /** Disposed, by a reopen or the page leaving: a start still running stops at its next step. */
    get disposed() {
      return disposed;
    },
    /** Runs when the app is disposed, most recent first; at once on an app already disposed. */
    defer(...later: (() => unknown)[]) {
      if (disposed) for (const cleanup of later.reverse()) cleanup();
      else cleanups.push(...later);
    },
    dispose() {
      disposed = true;
      for (const cleanup of cleanups.splice(0).reverse()) cleanup();
    },
  };
}

export type App = ReturnType<typeof createApp>;

/** The context key the app is mounted under. */
export const APP = Symbol('planum.app');

/** The app, from inside a mounted component. */
export const getApp = (): App => getContext<App>(APP);
