// The Circuits tab's state and commands (viewer/ui/panels/circuits.js:137-148, 259-302, 343-345): the
// refuse-while-busy run, the busy and failure state of the status line, the focus hand-off after a
// landmark opens, the lesson's Linked MRI entry. `CircuitList`, `CircuitStepper`, `CircuitProfile`,
// `CircuitNotes`, `CircuitStatus` and `RelatedCircuits` draw it.
import { tick } from 'svelte';
import { atlasEstimate } from '../../lib/core/assets/local-anatomy.ts';
import { createLatestRunner } from '../../lib/core/async/latest.ts';
import type { RegionLabel } from '../../lib/core/catalog/labels.ts';
import type { RegionOverlaps } from '../../lib/core/catalog/region-overlaps.ts';
import { TRACT_CATALOGS, tractCatalog } from '../../lib/core/diffusion/catalogs.ts';
import type { TractCatalog } from '../../lib/core/diffusion/catalogs.ts';
import { elsewhereCopy, t } from '../../lib/core/i18n/index.ts';
import { failureNotice } from '../../lib/core/i18n/errors.ts';
import type { CircuitCatalog } from '../../lib/core/learning/catalog.ts';
import type { Excursions } from '../../lib/controller/excursion.svelte.ts';
import type { ViewStore } from '../../lib/state/view.svelte.ts';
import { announce } from '../../lib/ui/announcer.svelte.ts';
import { scrollToTop } from '../../lib/ui/scroll.ts';
import { overlappedLandmarks, relatedLandmarks } from './circuits-view.ts';
import type { OverlappedLandmark } from './circuits-view.ts';
import type { VisualFieldExplorer } from './visual-field-explorer.svelte.ts';
import type { BodyMapExplorer } from './body-map-explorer.svelte.ts';
import type { LanguageNetworkExplorer } from './language-network-explorer.svelte.ts';

export interface CircuitExplorerDeps {
  view: Pick<ViewStore, 'current'>;
  circuits: Pick<CircuitCatalog, 'all' | 'unavailable' | 'get' | 'reference' | 'revised'>;
  /** The S3 controller's members the tab calls (`createExcursions`). */
  excursions: Pick<
    Excursions,
    | 'openCircuit'
    | 'openLessonLandmark'
    | 'openLessonStep'
    | 'cancelLessonStep'
    | 'openLessonRoute'
    | 'openLessonMri'
    | 'offerReload'
    | 'involved'
  >;
  /** A region's label under the display settings in force (its group is named under the landmark). */
  labelOf: (regionId: string) => RegionLabel;
  /** X2's entry point, which opens a deficit under its own runner. */
  openDeficit: (id: string) => unknown;
  /** The visual-field map the tab offers beside its lessons. */
  map: VisualFieldExplorer;
  /** The body map, the tab's second map. */
  bodyMap: BodyMapExplorer;
  /** The language network, its third. */
  languageNetwork: LanguageNetworkExplorer;
}

/** What the reader is told could not be done: `failureNotice`'s operation. */
type Operation = 'landmark' | 'route' | 'mri' | 'map' | 'bodyMap' | 'languageNetwork';
export type Direction = 'previous' | 'next';

/** The first of `catalogs` that publishes bundle `id`, and the bundle. */
function bundleIn(id: string, catalogs: readonly TractCatalog[]) {
  for (const catalog of catalogs) {
    const bundle = catalog.bundles.find((candidate) => candidate.id === id);
    if (bundle) return { catalog, bundle };
  }
  throw new Error(`Unknown tract bundle: ${id}`);
}

export function createCircuitExplorer(deps: CircuitExplorerDeps) {
  const { view, circuits, excursions } = deps;
  const runner = createLatestRunner();
  let stepping = false;
  let openingFromList: { selection: string | null } | null = null;

  let opening = $state<Operation | null>(null);
  let failure = $state.raw<{ error: unknown; operation: Operation } | null>(null);

  let profile: HTMLElement | null = null;
  let stepper: HTMLElement | null = null;
  let status: HTMLElement | null = null;

  const lesson = $derived(view.current.lesson);
  const circuit = $derived(lesson.circuit ? circuits.get(lesson.circuit) : null);
  // On the whole route no one landmark is open.
  const step = $derived(circuit && !lesson.route ? circuit.steps[lesson.step]! : null);
  // The notes the reader has opened: kept from landmark to landmark, closed again with the next lesson.
  const notes = $derived.by(() => {
    void circuit;
    const open = $state({ connections: false, mapping: false, clinical: false, sources: false });
    return open;
  });
  const exploring = $derived(view.current.explorer === 'circuits');
  const related = $derived.by(() => {
    const id = view.current.selectedRegion?.id;
    if (!id || exploring) return [];
    return relatedLandmarks(circuits.all, excursions.involved(id));
  });

  /**
   * A new landmark starts at the top. The stepper keeps focus so it can be pressed again, on the
   * whole route as Start route; without it the title takes focus (circuits.js:281-289).
   */
  async function settle(direction: Direction | undefined) {
    // The controller has drawn the lesson.
    await tick();
    // A newer scene command overtook the opening: no lesson was started, so there is nothing to focus.
    if (!exploring || !lesson.circuit) return;
    if (!profile) throw new Error('The lesson profile is not mounted.');
    scrollToTop(profile);
    const control =
      direction &&
      (stepper?.querySelector<HTMLElement>(`[data-step-direction="${direction}"]`) ??
        stepper?.querySelector<HTMLElement>('[data-step-direction]'));
    const target = control || profile.querySelector<HTMLElement>('[data-circuit-title]');
    if (!target) throw new Error('The lesson profile has no title to focus.');
    target.focus();
  }

  /**
   * The landmark is said unless focus on its title says it. The control that opened it may have kept
   * focus, and the selection's own sentence names the atlas's region and is soon replaced by what the
   * landmark set on the stage (deviations/x3-step-announcement.md).
   */
  function announceStep(regionBefore: string | undefined, keptFocus: boolean) {
    const { selectedRegion, lang, lesson: shown } = view.current;
    if ((keptFocus || selectedRegion?.id === regionBefore) && shown.circuit && !shown.route) {
      const { steps } = circuits.get(shown.circuit);
      announce(
        `${t(lang, 'circuits').step(shown.step, steps.length)}: ${steps[shown.step]!.name[lang]}`,
      );
    }
  }

  /** Runs `action` unless another run is in flight; false when it was refused or failed. */
  async function run(
    action: () => unknown,
    operation: Operation,
    landmark?: { direction?: Direction; stay?: boolean },
  ): Promise<boolean> {
    if (opening !== null) return false;
    const regionBefore = view.current.selectedRegion?.id;
    opening = operation;
    failure = null;
    let done = false;
    await runner.run(action, {
      onResult: () => {
        done = true;
      },
      onError: (error) => {
        failure = { error, operation };
        excursions.offerReload(error);
        // The failure is said where the reader is looking (circuits.js:299).
        if (exploring) void tick().then(() => status?.scrollIntoView({ block: 'nearest' }));
      },
      onSettled: () => {
        stepping = false;
        openingFromList = null;
        opening = null;
      },
    });
    if (done && landmark) {
      if (!landmark.stay) await settle(landmark.direction);
      announceStep(regionBefore, Boolean(landmark.direction || landmark.stay));
    }
    return done;
  }

  return {
    map: deps.map,
    bodyMap: deps.bodyMap,
    languageNetwork: deps.languageNetwork,
    get lang() {
      return view.current.lang;
    },
    /** The Circuits tab is in front. */
    get exploring() {
      return exploring;
    },
    get circuits() {
      return circuits.all;
    },
    /** How many tours this brain cannot show. */
    get unavailable() {
      return circuits.unavailable.length;
    },
    get revised() {
      return circuits.revised;
    },
    reference: circuits.reference,
    /** The open lesson: the circuit, the landmark shown and the ones seen. */
    get lesson() {
      return lesson;
    },
    get circuit() {
      return circuit;
    },
    get step() {
      return step;
    },
    /** The open lesson shows its whole route, every landmark at once. */
    get route() {
      return exploring && circuit !== null && lesson.route;
    },
    get exploded() {
      return view.current.exploded;
    },
    /**
     * Whether the selected region is the lesson's landmark (true), or the reader is exploring another
     * one (false); undefined without a lesson. A landmark on its way counts as selected, so the lesson
     * keeps its place while its region changes. I1 hands it to `RegionDetail`.
     */
    get landmarkSelected(): boolean | undefined {
      return step
        ? opening === 'landmark' || view.current.selectedRegion?.id === step.region
        : undefined;
    },
    get notes() {
      return notes;
    },
    get selectedRegion() {
      return view.current.selectedRegion;
    },
    /** The selected region's notes, unless its sheet says them above the lesson's. */
    get landmarkNotes() {
      const { anatomy, selectedRegion } = view.current;
      return selectedRegion && !atlasEstimate(anatomy, selectedRegion)
        ? selectedRegion.notes
        : undefined;
    },
    /** The landmark's group, named under its title. */
    get group() {
      return step ? deps.labelOf(step.region).group : '';
    },
    /**
     * The landmark's streamlines and their dataset, named as the Tracts tab names them; on a brain
     * without them, or whose bundle misses the landmarks, the dataset that draws them; or the bundle
     * that misses the landmarks on every brain.
     */
    get streamlines(): string | null {
      const { lang, anatomy } = view.current;
      if (step?.tract) {
        const { catalog, bundle } = bundleIn(step.tract, [tractCatalog(anatomy)]);
        return t(lang, 'circuits').streamlines(bundle.name[lang], catalog.text[lang].dataset);
      }
      if (step?.tract_misses) {
        const { bundle } = bundleIn(step.tract_misses, TRACT_CATALOGS);
        return t(lang, 'circuits').tractMisses(bundle.name[lang]);
      }
      if (!step?.tractElsewhere) return null;
      const { catalog, bundle } = bundleIn(step.tractElsewhere, TRACT_CATALOGS);
      const copy = elsewhereCopy(lang);
      const line = step.tract_default_only ? copy.tractMissesLandmarks : copy.tractElsewhere;
      return line(bundle.name[lang], catalog.text[lang].dataset);
    },
    /** The lessons through the selected region, outside the Circuits tab. */
    get related() {
      return related;
    },
    /** The lessons whose landmark is of another atlas and overlaps the selected region, outside the Circuits tab. */
    relatedByOverlap(overlaps: RegionOverlaps | null): OverlappedLandmark[] {
      const id = view.current.selectedRegion?.id;
      if (!id || exploring || !overlaps) return [];
      return overlappedLandmarks(circuits.all, overlaps, id, excursions.involved(id));
    },
    /** A landmark's region as its atlas names it. */
    regionLabel: deps.labelOf,
    /** A run is in flight: every control refuses. */
    get busy() {
      return opening !== null;
    },
    get failed() {
      return failure !== null;
    },
    /** What the status line says: work in progress, or the failure of the last run. */
    get status(): string {
      if (!exploring) return '';
      const { lang } = view.current;
      if (opening) {
        const copy = t(lang, 'circuits');
        return opening === 'landmark' ? copy.loading : copy.opening[opening];
      }
      return failure ? failureNotice(failure.error, lang, failure.operation).text : '';
    },

    attachProfile(root: HTMLElement) {
      profile = root;
      return () => {
        if (profile === root) profile = null;
      };
    },
    attachStepper(root: HTMLElement) {
      stepper = root;
      return () => {
        if (stepper === root) stepper = null;
      };
    },
    attachStatus(root: HTMLElement) {
      status = root;
      return () => {
        if (status === root) status = null;
      };
    },

    /** A circuit opens on its whole route. */
    openCircuit: (id: string) =>
      run(
        () => {
          openingFromList = { selection: view.current.selectedRegion?.id ?? null };
          return excursions.openCircuit(id);
        },
        'route',
        {},
      ),
    /** The visual-field map opens in place of a lesson, under the same refuse-while-busy run. */
    openMap: () => run(() => deps.map.openMap(), 'map'),
    /** The body map opens in place of a lesson, under the same runner. */
    openBodyMap: () => run(() => deps.bodyMap.openMap(), 'bodyMap'),
    /** The language network opens in place of a lesson, under the same runner. */
    openLanguageNetwork: () => run(() => deps.languageNetwork.openMap(), 'languageNetwork'),
    /** The open lesson goes back to its whole route, from its first landmark's Previous. */
    openRoute: () => run(() => excursions.openLessonRoute(), 'route', { direction: 'previous' }),
    /** A lesson opens on one of its landmarks, from the lessons a region takes part in. */
    openLandmark: (id: string, index: number) =>
      run(() => excursions.openLessonLandmark(id, index), 'landmark', {}),
    /**
     * The open lesson moves to another landmark; a stepper control passes its direction. A control
     * that keeps its own place and focus (a box of the diagram) asks to `stay`.
     */
    openStep: (index: number, direction?: Direction, stay?: boolean) =>
      run(
        () => {
          stepping = true;
          return excursions.openLessonStep(index);
        },
        'landmark',
        { direction, stay },
      ),
    cancelPendingStep() {
      if (!stepping) return;
      runner.cancel();
      stepping = false;
      opening = null;
      return excursions.cancelLessonStep();
    },
    cancelCatalogueRoute() {
      if (!openingFromList) return;
      const { selection } = openingFromList;
      openingFromList = null;
      runner.cancel();
      opening = null;
      const restore = excursions.cancelLessonStep();
      if (restore) return { restore, selection };
    },
    /**
     * The entry point S3 takes as `panels.openMri`: the lesson's Linked MRI under
     * this tab's busy run, with its progress and its failure text.
     */
    openMri: (signal?: AbortSignal) =>
      run(async () => {
        try {
          await excursions.openLessonMri(signal);
        } catch (error) {
          if (!signal?.aborted) throw error;
        }
      }, 'mri'),
    /** The clinical context's way into the deficit this circuit tests. */
    openDeficit(id: string) {
      if (opening) return;
      deps.openDeficit(id);
    },
  };
}

export type CircuitExplorer = ReturnType<typeof createCircuitExplorer>;
