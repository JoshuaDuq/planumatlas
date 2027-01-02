import {
  buildRound,
  CHOICES,
  practiceItems,
  type PracticeItem,
  type PracticeQuestion,
  type PracticeSet,
  shareName,
  turned,
} from '../core/practice/questions.ts';
import { HIGHLIGHT_RGB } from '../core/state/paint.ts';
import { readerState, type ReaderState } from '../core/state/reader-state.ts';
import type { SceneCommands } from '../core/state/scene-commands.ts';
import type { HighlightsStore } from '../state/highlights.svelte.ts';
import type { PracticeRound, PracticeStore } from '../state/practice.svelte.ts';
import type { Paint, Region, Rgb, Vec3, ViewName } from '../types/index.ts';
import type { AppContext } from './context.ts';
import type { Excursions } from './excursion.svelte.ts';
import type { Links } from './links.ts';

/** The asked structure, and a wrong answer: two colours that stay apart under colour-vision deficiency. */
export const TARGET = HIGHLIGHT_RGB.blue;
export const MISTAKEN = HIGHLIGHT_RGB.raspberry;

/** A click this near the asked structure is on its border, not a wrong answer. */
const NEAR_MM = 3;
/** On a touch screen, half the width of a fingertip. */
const FINGERTIP_PX = 16;
/** Points tried round a click, close enough together to meet the claustrum, about 8 px wide on a phone. */
const RING = [0.25, 0.5, 0.75, 1].flatMap((share) =>
  Array.from({ length: 16 }, (_, index) => ({ angle: (index * Math.PI) / 8, share })),
);
/** Kept around a section's structures, so none lies on the stage's edge. */
const SECTION_MARGIN_MM = 8;

export interface PracticeAnswer {
  /** The region answered in the asked one's place. */
  mistaken: Region | null;
  /** The question's section misses the mistaken region, or grazes it (`EngineSections.shows`). */
  outside: boolean;
  /** `near`: shown after two clicks beside it. `shown`: the reader asked for it. */
  verdict: 'right' | 'wrong' | 'near' | 'shown';
}

export interface PracticeDeps extends Pick<AppContext, 'engine' | 'session' | 'catalog' | 'link'> {
  commands: Pick<SceneCommands, 'begin' | 'fail' | 'succeeded'>;
  links: Pick<Links, 'captureReaderState' | 'applyReaderState'>;
  highlights: Pick<HighlightsStore, 'list'>;
  practice: Pick<PracticeStore, 'begin'>;
  excursions: Pick<Excursions, 'keepTracts'>;
}

/**
 * Rounds of questions about where structures lie. A round takes the stage: it sets a scene for each
 * question and keeps the page's link on the reader's own view, which `end` gives back.
 */
export function createPractice(
  {
    engine,
    session,
    catalog,
    link,
    commands,
    links,
    highlights,
    practice,
    excursions,
  }: PracticeDeps,
  { touch = false, random = Math.random }: { touch?: boolean; random?: () => number } = {},
) {
  const { model, camera } = engine;
  const nameOf = (id: string) => catalog.label(id).name;
  // Read before a round changes them.
  const { atlas: ownAtlas, detail: ownDetail } = model.settings;

  const items = (set: PracticeSet) =>
    practiceItems(set, {
      regions: model.regions,
      shown: { atlas: ownAtlas, detail: ownDetail },
      highlights: highlights.list.map(({ region }) => region),
      nameOf,
    });

  let pool: readonly PracticeItem[] = [];
  let questions = $state.raw<readonly PracticeQuestion[]>([]);
  let index = $state(0);
  let answer = $state.raw<PracticeAnswer | null>(null);
  let near = $state.raw<{ met: Region | null } | null>(null);
  let missed = $state.raw<readonly PracticeQuestion[]>([]);
  /** The missed questions, asked until each is answered. */
  let reviewing = $state(false);
  /** The question's scene is on the stage: a click before that is on the last one's. */
  let ready = $state(false);
  const question = $derived(questions[index] ?? null);
  const finished = $derived(questions.length > 0 && !question);
  const known = $derived(
    [...new Set(questions.map(({ item }) => item))].filter(
      (item) => !missed.some((entry) => entry.item === item),
    ),
  );

  const colours = (groups: readonly (readonly [Region | null | undefined, Rgb])[]): Paint => {
    const listed = groups.filter((entry): entry is [Region, Rgb] => Boolean(entry[0]));
    return {
      id: `practice:${listed.map(([{ id }, [red]]) => `${id}=${red}`).join()}`,
      colors: new Map(listed.map(([{ id }, colour]) => [id, colour])),
    };
  };
  const paint = $derived.by(() => {
    if (finished)
      return colours([
        ...known.flat().map((region) => [region, TARGET] as const),
        ...missed.flatMap(({ item }) => item).map((region) => [region, MISTAKEN] as const),
      ]);
    if (!question || (question.kind === 'find' && !answer)) return null;
    // Both sides once answered; while it is asked, the one the stage is set for.
    const asked = answer ? question.item : [question.region];
    return colours([
      [answer?.mistaken, MISTAKEN],
      ...asked.map((region) => [region, TARGET] as const),
    ]);
  });

  /** The reader's scene before the first question. */
  let before: ReaderState | null = null;
  /** The reader keeps the tracts drawn on this tab, where they would cover the structures asked. */
  let tractsKept = false;
  const held = () => before !== null;
  /** Asked while the panel has been open. */
  const askedBefore = new Set<Region>();
  let offWhiteMatter = () => {};

  const round: PracticeRound = {
    get paint() {
      return paint;
    },
    get asking() {
      return question !== null && !answer;
    },
    pick(id, point) {
      const region = model.regions.get(id)!;
      met(region.kind === 'cortex' || region.kind === 'structure' ? region : null, point);
    },
    async end() {
      const scene = before!;
      release();
      const current = commands.begin();
      const failures = await links.applyReaderState(scene, current);
      if (failures.length && current()) commands.fail('restore', failures[0]!.error);
      // After the scene, whose cortex opacity they hold.
      if (tractsKept && current()) excursions.keepTracts(true);
      link.schedule();
    },
    drop: release,
  };

  /** A click on `region`, or on white matter, which is no structure's answer: only a near miss counts. */
  function met(region: Region | null, point: Vec3 | null) {
    if (question?.kind !== 'find' || answer || !ready) return;
    const { item } = question;
    if (region && item.some((side) => nameOf(side.id) === nameOf(region.id))) {
      settle('right');
    } else if ((region && shareName(region, item[0]!)) || (point && besideTarget(point))) {
      if (near) settle('near');
      else near = { met: region };
    } else if (region) settle('wrong', region);
  }

  function release() {
    before = null;
    offWhiteMatter();
    link.release(held);
    model.ghostAround(null);
    commands.succeeded('practice');
  }

  /** Whether the asked structure is in sight within a few millimetres, or a fingertip, of a click. */
  function besideTarget(point: Vec3): boolean {
    const { millimetres, pixels } = camera.view.scale!;
    const [clicked] = camera.project([point]);
    if (!clicked) return false;
    const reach = Math.max((NEAR_MM * pixels) / millimetres, touch ? FINGERTIP_PX : 0);
    const around = RING.map(({ angle, share }) => ({
      x: clicked.x + reach * share * Math.cos(angle),
      y: clicked.y + reach * share * Math.sin(angle),
    }));
    const names = question!.item.map(({ id }) => nameOf(id));
    return model.seenAt(around).some((seen) => seen !== null && names.includes(nameOf(seen.id)));
  }

  function settle(verdict: PracticeAnswer['verdict'], mistaken: Region | null = null) {
    near = null;
    const { item, region, section } = question!;
    const outside = section && mistaken !== null && !engine.sections.shows(mistaken.id);
    answer = { mistaken, outside, verdict };
    if (verdict === 'wrong' || verdict === 'shown') {
      if (reviewing) questions = [...questions, turned(question!, pool, random)];
      else if (!missed.some((entry) => entry.item === item)) missed = [...missed, question!];
    }
    if (section) return;
    const drawn = item.map(({ id }) => id);
    if (region.kind !== 'cortex') {
      model.ghostAround([...drawn, ...(mistaken ? [mistaken.id] : [])]);
    } else if (camera.outOfSight(drawn).length === drawn.length) void stage();
  }

  const turnTo = (view: ViewName) => {
    session.setView(view);
    camera.applyView(view);
  };

  /** Turns the whole brain to a region; false where no view shows it. */
  function showCortex({ id, hemisphere }: Region): boolean {
    const sight = camera.clearestView(id);
    if (!sight) return false;
    if (sight.medial) model.setHemisphere(hemisphere as 'left' | 'right');
    if (sight.view) turnTo(sight.view);
    else camera.frameWhole();
    return true;
  }

  /** Turns the uncovered structures until the asked one is in sight; false where its neighbours hide it. */
  function showStructure({ id, hemisphere }: Region): boolean {
    const views: ViewName[] = [
      hemisphere === 'right' ? 'right' : 'left',
      'oblique',
      'anterior',
      'inferior',
      'superior',
      'posterior',
    ];
    return views.some((view) => {
      turnTo(view);
      return !camera.outOfSight([id]).length;
    });
  }

  /** The structures of the set, which every section is framed on, so the frame does not tell the answer. */
  const framed = () =>
    pool
      .flat()
      .filter(({ kind }) => kind !== 'cortex')
      .map(({ id }) => id);

  /** Sets the stage for the question in front, or for the end of the round. */
  async function stage(): Promise<void> {
    ready = false;
    const current = commands.begin();
    const { atlas, detail } = model.settings;
    const drawn = question ? [question.region] : questions.map((entry) => entry.region);
    const region = drawn[0]!;
    const cortex = drawn.find(({ kind }) => kind === 'cortex');
    const deep = drawn.find(({ kind }) => kind !== 'cortex');
    const section = question?.section ?? false;
    const through = deep !== undefined && !section && question?.kind !== 'find';
    const plane = region.hemisphere === 'midline' ? 'sagittal' : 'coronal';
    model.ghostAround(null);
    const failures = await links.applyReaderState(
      readerState(
        {
          atlas: cortex?.atlas ?? atlas,
          detail: deep?.atlas ?? detail,
          cortexVisible: cortex !== undefined || section || through,
          ...(through && { cortexOpacity: model.manifest.appearance.see_through_opacity! }),
          ...(section && {
            cut: plane,
            cutOffset: model.anchorOf(region.id)![plane === 'sagittal' ? 0 : 1],
          }),
          view: session.state.view,
          camera: section ? 'cut' : camera.capture(),
        },
        { atlas, detail },
      ),
      current,
    );
    if (!current()) return;
    if (failures.length) {
      commands.fail('practice', failures[0]!.error, undefined, () => void stage());
      return;
    }
    commands.succeeded('practice');
    if (!question) {
      turnTo('oblique');
      if (through)
        model.ghostAround(
          [...known.flat(), ...missed.flatMap(({ item }) => item)].map(({ id }) => id),
        );
    } else if (section) {
      camera.frameLandmark(framed(), session.state.view as ViewName, SECTION_MARGIN_MM);
    } else if (through) {
      turnTo('oblique');
      model.ghostAround([region.id]);
      camera.frameRegion(region.id, { context: true });
    } else if (!(cortex ? showCortex(region) : showStructure(region))) {
      questions = questions.with(index, { ...question, section: true });
      return stage();
    }
    ready = true;
  }

  function start(asked: readonly PracticeQuestion[], review: boolean) {
    if (!before) {
      // Before the scene is read, so it has the cortex opacity they give back.
      tractsKept = session.state.keepTracts;
      if (tractsKept) excursions.keepTracts(false);
      before = links.captureReaderState();
      link.hold(held);
      offWhiteMatter = engine.on('whiteMatterPoint', ({ point }) => met(null, point));
      practice.begin(round);
    }
    questions = asked;
    reviewing = review;
    index = 0;
    missed = [];
    return open();
  }

  function open() {
    answer = null;
    near = null;
    return stage();
  }

  function begin() {
    const next = buildRound(pool, pool, random, askedBefore);
    for (const { item } of next) for (const side of item) askedBefore.add(side);
    return start(next, false);
  }

  return {
    /** The sets with enough structures to choose between. */
    sets: (['deep', 'cortex', 'highlights'] as const).filter((set) => items(set).length >= CHOICES),
    get question() {
      return question;
    },
    get position() {
      return { number: index + 1, of: questions.length };
    },
    get reviewing() {
      return reviewing;
    },
    get ready() {
      return ready;
    },
    get answer() {
      return answer;
    },
    /** The last click landed just outside the asked structure, on the region it `met` or on white matter. */
    get near() {
      return near;
    },
    get known() {
      return known;
    },
    get missed() {
      return missed.map(({ item }) => item);
    },
    /** Every question has been answered. */
    get finished() {
      return finished;
    },
    nameOf,
    choose(set: PracticeSet) {
      pool = items(set);
      return begin();
    },
    /** Back to the choice of set. */
    another() {
      questions = [];
      model.ghostAround(null);
      commands.succeeded('practice');
    },
    /** Another round over the same set. */
    repeat: begin,
    /** The missed structures alone, each asked the other way. */
    review: () =>
      start(
        missed.map((entry) => turned(entry, pool, random)),
        true,
      ),
    /** Answers a naming question. */
    name(item: PracticeItem) {
      const { item: asked, region } = question!;
      const right = item === asked;
      const side = item.find(({ hemisphere }) => hemisphere === region.hemisphere) ?? item[0]!;
      if (right) settle('right');
      else settle('wrong', side);
    },
    /** Gives the answer without one from the reader. */
    reveal: () => settle('shown'),
    next() {
      index += 1;
      return open();
    },
  };
}

export type Practice = ReturnType<typeof createPractice>;
