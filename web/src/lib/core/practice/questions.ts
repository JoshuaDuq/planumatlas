import type { Region } from '../../types/index.ts';

export type PracticeSet = 'deep' | 'cortex' | 'highlights';

/** One structure to learn: its region on each side, under one name. */
export type PracticeItem = readonly Region[];

export interface PracticeQuestion {
  /** Click the named structure, or name the coloured one. */
  kind: 'find' | 'name';
  item: PracticeItem;
  /** The side the stage is set for. */
  region: Region;
  /** Asked on a section through the structure rather than in 3D. */
  section: boolean;
  /** The names offered, the answer's among them. */
  choices: readonly PracticeItem[];
}

export const ROUND_LENGTH = 12;
export const CHOICES = 4;

/**
 * The teaching set without its thinnest structures, which a click cannot settle, and its territories
 * and callosal segments, which have no edge to see.
 */
const DEEP = new Set([
  'caudate',
  'putamen',
  'pallidum-external',
  'pallidum-internal',
  'accumbens',
  'subthalamic',
  'substantia-nigra',
  'claustrum',
  'thalamus',
  'hypothalamus',
  'hippocampus',
  'amygdala',
  'fornix',
  'anterior-commissure',
  'optic-tract',
  'superior-cerebellar-peduncle',
  'red-nucleus',
  'dentate',
  'ventricles',
  'third-ventricle',
  'fourth-ventricle',
]);

/** Large structures in plain sight once the cortex is off. */
const LARGE = ['caudate', 'putamen', 'thalamus', 'hippocampus', 'ventricles'];
/** What a round opens on; the gyri are the precentral, postcentral, superior frontal and superior temporal. */
const FIRST = new Set([...LARGE, 'desikan:24', 'desikan:22', 'desikan:28', 'desikan:30']);
/** In sight in 3D once the cortex is off. The rest are found on a section. */
const EXPOSED = new Set([...LARGE, 'amygdala', 'claustrum']);
/** Told apart by their neighbours, not by their shape: named on a section too. */
const NAMED_ON_SECTION = new Set([
  'pallidum-external',
  'pallidum-internal',
  'subthalamic',
  'substantia-nigra',
]);
/** A smaller structure is a sliver on a section: not among the first questions. */
const SMALL_MM3 = 300;

/**
 * Desikan-Killiany labels left out: the pericalcarine cortex, the banks of the superior temporal sulcus
 * and the transverse temporal gyrus lie inside a sulcus, the insula under the opercula, and the poles
 * are cut by convention.
 */
const NOT_ON_A_GYRUS = new Set(['1', '21', '32', '33', '34', '35']);

/**
 * Pairs a textbook can give one name to, by the definitions the region sheets carry: neither is offered
 * as a wrong name for the other, nor counted as a wrong click.
 */
const SHARED_NAMES = [
  ['desikan:10', 'desikan:23'], // isthmus and posterior cingulate
  ['desikan:6', 'desikan:16'], // entorhinal and parahippocampal
  ['desikan:31', 'desikan:8'], // supramarginal and inferior parietal
  ['thalamus', 'lateral-geniculate'],
  ['thalamus', 'medial-geniculate'],
  ['fornix', 'fimbria'],
] as const;

/** A teaching unit without its side, as `caudate`; a gyrus as `desikan:10`. */
export const unitOf = (id: string) =>
  id
    .replace(/^learning:/, '')
    .replace(/(^|:)(?:left|right|midline):/, '$1')
    .replace(/-(?:left|right)$/, '');

export const shareName = (a: Region, b: Region) => {
  const [one, other] = [unitOf(a.id), unitOf(b.id)];
  return SHARED_NAMES.some((pair) => pair.includes(one as never) && pair.includes(other as never));
};

const ASKED: Record<Exclude<PracticeSet, 'highlights'>, (region: Region) => boolean> = {
  deep: ({ atlas, id }) => atlas === 'learning' && DEEP.has(unitOf(id)),
  cortex: ({ atlas, kind, id }) =>
    atlas === 'desikan' && kind === 'cortex' && !NOT_ON_A_GYRUS.has(id.split(':')[2]!),
};

/** A set's structures, both sides of one name together. */
export function practiceItems(
  set: PracticeSet,
  {
    regions,
    shown,
    highlights,
    nameOf,
  }: {
    regions: ReadonlyMap<string, Region>;
    /** The atlas and the internal level on the stage: one name for each place. */
    shown: { atlas: string; detail: string };
    highlights: readonly string[];
    nameOf: (id: string) => string;
  },
): PracticeItem[] {
  const asked =
    set === 'highlights'
      ? highlights
          .map((id) => regions.get(id)!)
          .filter(
            ({ kind, atlas }) =>
              (kind === 'cortex' && atlas === shown.atlas) ||
              (kind === 'structure' && atlas === shown.detail),
          )
      : [...regions.values()].filter(ASKED[set]);
  const named = new Map<string, Region[]>();
  for (const region of asked) {
    const name = nameOf(region.id);
    named.set(name, [...(named.get(name) ?? []), region]);
  }
  return [...named.values()];
}

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const next = [...list];
  for (let last = next.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [next[last], next[other]] = [next[other]!, next[last]!];
  }
  return next;
}

const apart = (a: PracticeItem, b: PracticeItem) =>
  Math.min(
    ...a.flatMap(({ centroid_ras_mm: from }) =>
      b.map(({ centroid_ras_mm: to }) =>
        Math.hypot(from![0] - to![0], from![1] - to![1], from![2] - to![2]),
      ),
    ),
  );

/** The answer and the structures nearest to it, in no order. */
export function choicesFor(
  item: PracticeItem,
  pool: readonly PracticeItem[],
  random: () => number,
): PracticeItem[] {
  const nearest = pool
    .filter((other) => other !== item && !shareName(other[0]!, item[0]!))
    .sort((a, b) => apart(item, a) - apart(item, b))
    .slice(0, CHOICES - 1);
  return shuffled([item, ...nearest], random);
}

/** Large or familiar structures first, small ones not before the fifth question, the rest in no order. */
function eased(asked: readonly PracticeItem[], random: () => number): PracticeItem[] {
  const order = shuffled(asked, random);
  const opening = order.filter(([side]) => FIRST.has(unitOf(side!.id))).slice(0, 2);
  const early = order
    .filter((item) => !opening.includes(item) && !(item[0]!.segmentation_volume_mm3! < SMALL_MM3))
    .slice(0, 4 - opening.length);
  const start = [...opening, ...early];
  return [...start, ...order.filter((item) => !start.includes(item))];
}

const inSection = (kind: PracticeQuestion['kind'], { id, kind: tissue }: Region, turn: boolean) =>
  tissue !== 'cortex' &&
  (turn || (kind === 'find' ? !EXPOSED.has(unitOf(id)) : NAMED_ON_SECTION.has(unitOf(id))));

/**
 * A round over `asked`: finding and naming in turn, and for structures the 3D view and a section in turn.
 * A short list comes round a second time, each structure asked the other way. Structures in `before`,
 * asked in earlier rounds, come last.
 */
export function buildRound(
  asked: readonly PracticeItem[],
  pool: readonly PracticeItem[],
  random: () => number,
  before: ReadonlySet<Region> = new Set(),
): PracticeQuestion[] {
  const repeated = (item: PracticeItem) => item.some((side) => before.has(side));
  const order = [
    ...eased(
      asked.filter((item) => !repeated(item)),
      random,
    ),
    ...eased(asked.filter(repeated), random),
  ];
  return [...order, ...order].slice(0, ROUND_LENGTH).map((item, index) => {
    const turn = index >= order.length ? index - order.length + 1 : index;
    const kind = turn % 2 ? 'name' : 'find';
    const region = item[Math.floor(random() * item.length)]!;
    return {
      kind,
      item,
      region,
      section: inSection(kind, region, Math.floor(index / 2) % 2 === 1),
      choices: choicesFor(item, pool, random),
    };
  });
}

/** A missed question asked the other way. */
export function turned(
  { kind, item, region, section }: PracticeQuestion,
  pool: readonly PracticeItem[],
  random: () => number,
): PracticeQuestion {
  const next = kind === 'find' ? 'name' : 'find';
  return {
    kind: next,
    item,
    region,
    section: inSection(next, region, section),
    choices: choicesFor(item, pool, random),
  };
}
