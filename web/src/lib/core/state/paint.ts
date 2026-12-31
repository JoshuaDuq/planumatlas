import { HIGHLIGHT_COLORS } from '../../types/constants.ts';
import type {
  HighlightColor,
  HighlightedRegion,
  KeyGround,
  Language,
  ModelState,
  Paint,
  Rgb,
  SessionState,
} from '../../types/index.ts';
import type { Translated } from '../clinical/types.ts';
import { FINDING_COLORS } from '../clinical/catalog.ts';
import type { CircuitSessionState } from '../learning/session.ts';
import {
  ALL_DOMAINS,
  COMPARE_COLORS,
  comparedIds,
  domainName,
  domainPaint,
  paintAtlas,
  domainRecord,
  functionName,
  isTermId,
  overviewDomains,
  SHARED_COLOR,
} from '../catalog/neuropsych-domains.ts';
import type { NeuropsychDomains } from '../catalog/neuropsych-domains.ts';
import type { ClinicalCatalog } from '../clinical/catalog.ts';
import { connectivityPaint } from '../catalog/functional-connectivity.ts';
import { DISORDER_ATLAS, disorderPaint } from '../catalog/disorder-effects.ts';
import type { DisorderEffects } from '../catalog/disorder-effects.ts';
import type { FunctionalConnectivity } from '../catalog/functional-connectivity.ts';
import { decimal, percent } from '../format.ts';
import { t } from '../i18n/index.ts';
import { scaleNumber } from '../user-map/display.ts';
import type { MapOverlap } from '../user-map/display.ts';

/** The state the paint and its key are derived from: the model's with the session's over it. */
export type PaintState = Pick<ModelState, 'atlas'> &
  Pick<
    SessionState,
    | 'explorer'
    | 'selectedFunction'
    | 'selectedDeficit'
    | 'selectedFinding'
    | 'paintLifted'
    | 'lang'
    | 'paintFrom'
    | 'connectivitySeed'
    | 'disorderShown'
  > & { paint?: Paint | null };

/** The findings near a placed lesion on the brain: its paint and the coloured findings, in rank order. */
export interface LesionPaint {
  /** The territories of the functions it reaches, or the regions its nearby findings cite. */
  kind: 'functions' | 'deficits';
  paint: Paint;
  rows: readonly { id: string; color: Rgb; title: Translated }[];
}

/** What `paintFor` reads beyond the paint state: the lesson open in Circuits sets highlights aside. */
export type HighlightState = PaintState & { lesson: Pick<CircuitSessionState, 'circuit' | 'map'> };

/** What a paint is drawn from besides the state. */
export interface PaintSources {
  domains: NeuropsychDomains;
  clinical: ClinicalCatalog;
  lesion?: LesionPaint | null;
  connectivity?: FunctionalConnectivity | null;
  disorders?: DisorderEffects | null;
  /** How many of the reader's maps are drawn: a function is compared with one alone. */
  mapsDrawn?: number;
  /** A stroke case is on the stage, which a deficit's opaque colours would partly cover. */
  caseDrawn?: boolean;
  /** The reader's highlighted regions, in the order they were added. */
  highlights?: readonly HighlightedRegion[];
  /** A practice round's own colours, over every other paint; unset between rounds. */
  practice?: Paint | null | undefined;
}

/**
 * Each highlight colour's channels: the deficits' finding colours in their order. As there, only the
 * first three stay apart under colour-vision deficiency, so the key names every region.
 */
export const HIGHLIGHT_RGB = Object.fromEntries(
  HIGHLIGHT_COLORS.map((name, index) => [name, FINDING_COLORS[index]!]),
) as Readonly<Record<HighlightColor, Rgb>>;

/** The reader's highlights as a paint: each region in its colour, every other in its tissue colour. */
export const highlightPaint = (highlights: readonly HighlightedRegion[]): Paint => ({
  id: `highlight:${highlights.map(({ region, color }) => `${region}:${color}`).join(',')}`,
  colors: new Map(highlights.map(({ region, color }) => [region, HIGHLIGHT_RGB[color]])),
});

/** Which tab a paint belongs to, by its id: `function:…`, `deficit:…`, `lesion:…`, `connectivity:…`, `disorder:…` or the reader's `highlight:…`. */
export const paintKind = (paint: Paint | null | undefined): string | null =>
  paint?.id.slice(0, paint.id.indexOf(':')) || null;

/** The colours of a function compared with the reader's map: its areas, the map's, and where both are. */
export const FUNCTION_OVERLAP_COLOR: Rgb = COMPARE_COLORS[0]!;
export const MAP_OVERLAP: MapOverlap = { map: COMPARE_COLORS[1]!, both: SHARED_COLOR };

/**
 * Whether the reader's drawn map is compared with the open function: one function or term alone,
 * painted, against one map alone (`oneMapDrawn`).
 */
export function comparesMap(
  state: PaintState,
  oneMapDrawn: boolean,
  domains: NeuropsychDomains,
): boolean {
  const id = state.selectedFunction;
  return (
    oneMapDrawn &&
    !state.paintLifted &&
    state.explorer === 'functions' &&
    id !== null &&
    id !== ALL_DOMAINS &&
    !comparedIds(id) &&
    state.atlas === paintAtlas(domains, id, state.atlas)
  );
}

/**
 * The tab's paint: the open function on its own atlas, the open deficit, or in Anatomy the resting
 * connectivity or the disorder a region's sheet asked for, a disorder on Desikan-Killiany only, else
 * the findings near a lesion, whose report is Anatomy's; a deficit's gives way to a drawn stroke case;
 * while that tab is in front and the reader has not chosen a masthead colour or atlas over it. Against
 * the reader's drawn map, a function's areas take one colour, so the map's two colours read against it.
 * Else the reader's highlights, while `highlightStatus` draws them.
 */
export function paintFor(state: HighlightState, sources: PaintSources): Paint | null {
  if (sources.practice !== undefined) return sources.practice;
  const highlights = sources.highlights ?? [];
  if (highlights.length && highlightStatus(state, sources) === 'drawn') {
    return highlightPaint(highlights);
  }
  return state.paintLifted ? null : evidencePaint(state, sources);
}

/**
 * Where the reader's highlights stand: set aside while the tab in front shows evidence (an open
 * function, deficit, lesson or map, or one of Anatomy's paints while it is drawn) or, as `overlay`, by
 * the reader's own map, so they never mix with it, and back once it closes; lifted by a masthead choice over them,
 * with any Anatomy paint that choice lifted too; else drawn.
 */
export function highlightStatus(
  state: HighlightState,
  sources: PaintSources,
): 'drawn' | 'aside' | 'overlay' | 'lifted' {
  if (sources.mapsDrawn) return 'overlay';
  const { explorer, lesson } = state;
  const aside =
    (explorer === 'functions' && state.selectedFunction !== null) ||
    (explorer === 'deficits' && state.selectedDeficit !== null) ||
    (explorer === 'circuits' && (lesson.circuit !== null || Boolean(lesson.map))) ||
    // A lifted Anatomy paint is not on the stage, and its section offers to paint it again.
    (!state.paintLifted && evidencePaint(state, sources) !== null);
  if (aside) return 'aside';
  return state.paintLifted ? 'lifted' : 'drawn';
}

/** The paint the tab in front asks for, before the reader's lift. */
function evidencePaint(
  state: PaintState,
  {
    domains,
    clinical,
    lesion = null,
    connectivity = null,
    disorders = null,
    mapsDrawn = 0,
    caseDrawn = false,
  }: PaintSources,
): Paint | null {
  if (
    state.explorer === 'anatomy' &&
    state.disorderShown &&
    disorders &&
    state.atlas === DISORDER_ATLAS
  ) {
    return disorderPaint(disorders, state.disorderShown, clinical.standIns);
  }
  if (
    state.explorer === 'anatomy' &&
    state.connectivitySeed &&
    connectivity?.atlases[state.atlas]
  ) {
    return connectivityPaint(connectivity, state.connectivitySeed);
  }
  if (state.explorer === 'anatomy' && lesion) return lesion.paint;
  // On its own atlas where the function was measured there, else on HCP-MMP.
  if (
    state.explorer === 'functions' &&
    state.selectedFunction &&
    state.atlas === paintAtlas(domains, state.selectedFunction, state.atlas)
  ) {
    const single = state.selectedFunction !== ALL_DOMAINS && !comparedIds(state.selectedFunction);
    const paint = domainPaint(
      domains,
      state.selectedFunction,
      state.atlas,
      single ? (state.paintFrom ?? domains.threshold_z) : domains.threshold_z,
    );
    if (!comparesMap(state, mapsDrawn === 1, domains)) return paint;
    return {
      id: `${paint.id}:map`,
      colors: new Map([...paint.colors.keys()].map((region) => [region, FUNCTION_OVERLAP_COLOR])),
    };
  }
  if (state.explorer === 'deficits' && state.selectedDeficit && !caseDrawn) {
    return clinical.paint(state.selectedDeficit, state.selectedFinding).paint;
  }
  return null;
}

/** One row of the stage key. */
export interface LegendRow {
  id: string;
  color: Rgb | string;
  label: string;
  pressed: boolean;
  /** Keyed but greyed: no region in this view carries the colour. */
  absent?: boolean;
  /** The visible regions take another finding's colour in the combined view. */
  shared?: boolean;
}

export interface Legend {
  map: 'function' | 'deficit' | 'lesion' | 'connectivity' | 'disorder' | 'highlight';
  title: string;
  note: string;
  /** False for a z scale, whose bands are not toggles. */
  pickable?: boolean;
  rows: LegendRow[];
}

/**
 * What shows where a paint leaves a region: the T1 scan under the scan colour, which draws over a
 * ghost too; a ghost's grey under Focus, a route, Tracts or a see-through paint (the engine's
 * `ghosting`); else tissue.
 */
export const keyGround = (
  state: Pick<ModelState, 'surfaceColor' | 'focused' | 'ghostedAround'>,
): KeyGround =>
  state.surfaceColor === 'mri' ? 'scan' : state.focused || state.ghostedAround ? 'grey' : 'tissue';

/**
 * The stage key for the paint on show: the overview's functions, or the one function chosen on the z
 * scale, strongest band first, or each of the open deficit's findings. Only the overview's and the
 * deficit's rows are toggles; a scale's bands are not. The reader's highlights are keyed region by
 * region, as theirs.
 */
export function legendFor(
  state: PaintState & Pick<ModelState, 'surfaceColor' | 'focused' | 'ghostedAround'>,
  {
    domains,
    clinical,
    drawn,
    lesion = null,
    connectivity = null,
    disorders = null,
    label = null,
    named = null,
    map = null,
  }: {
    domains: NeuropsychDomains;
    clinical: ClinicalCatalog;
    drawn: (region: string, state: PaintState) => boolean;
    lesion?: LesionPaint | null;
    connectivity?: FunctionalConnectivity | null;
    disorders?: DisorderEffects | null;
    /** A region's name, for the connectivity key's seed. */
    label?: ((id: string) => string) | null;
    /** A region's name and side as a sentence gives them ("Cuneus, right"), for the highlighted regions. */
    named?: ((id: string) => string) | null;
    /** The reader's drawn map, which a function's key then reads against. */
    map?: { title: string; threshold: number } | null;
  },
): Legend | null {
  const kind = paintKind(state.paint);
  const lang: Language = state.lang;
  const ground = keyGround(state);
  if (kind === 'highlight') {
    const copy = t(lang, 'display').highlightKey;
    // Named one by one: past the third colour, two may not stay apart under colour-vision deficiency.
    const rows = [...state.paint!.colors].map(([id, color]) => ({
      id,
      color,
      label: named!(id),
      pressed: false,
      absent: !drawn(id, state),
    }));
    return {
      map: 'highlight',
      title: copy.title,
      note: rows.some((row) => row.absent)
        ? `${copy.note(ground)} ${copy.absent}`
        : copy.note(ground),
      pickable: false,
      rows,
    };
  }
  if (kind === 'disorder') {
    const copy = t(lang, 'disorders');
    const { split, smaller, larger } = disorders!.d_scale;
    const bound = decimal(split, 1, lang);
    const disorder = disorders!.disorders.find((entry) => entry.id === state.disorderShown)!;
    // A step no painted region carries is outlined, as a function's band is.
    const carried = new Set([...state.paint!.colors.values()].map((color) => color.join()));
    const row = (id: string, color: Rgb, label: string): LegendRow => ({
      id,
      color,
      label,
      pressed: false,
      absent: !carried.has(color.join()),
    });
    return {
      map: 'disorder',
      title: copy.keyTitle(disorder.name[lang]),
      note: copy.keyNote(percent(disorders!.false_discovery_rate, lang), ground),
      pickable: false,
      rows: [
        row('larger-strong', larger[1], copy.step.largerStrong(bound)),
        row('larger', larger[0], copy.step.larger(bound)),
        row('smaller', smaller[0], copy.step.smaller(bound)),
        row('smaller-strong', smaller[1], copy.step.smallerStrong(bound)),
      ],
    };
  }
  if (kind === 'connectivity') {
    const copy = t(lang, 'connectivity');
    const scale = connectivity!.r_scale;
    // A step no painted area carries is outlined, as a function's band is.
    const carried = new Set([...state.paint!.colors.values()].map((color) => color.join()));
    return {
      map: 'connectivity',
      title: copy.keyTitle(label!(state.connectivitySeed!)),
      note: copy.keyNote(decimal(scale[0]!.from, 2, lang), ground),
      pickable: false,
      rows: scale
        .map((step, index) => ({
          id: `r-${step.from}`,
          color: step.color,
          pressed: false,
          absent: !carried.has(step.color.join()),
          label: copy.step(
            decimal(step.from, 2, lang),
            index + 1 < scale.length ? decimal(scale[index + 1]!.from, 2, lang) : null,
          ),
        }))
        .reverse(),
    };
  }
  if (kind === 'lesion') {
    const copy = t(lang, 'lesionTool');
    const functions = lesion!.kind === 'functions';
    return {
      map: 'lesion',
      title: functions ? copy.keyFunctionsTitle : copy.keyTitle,
      note: functions ? copy.keyFunctionsNote : copy.keyNote,
      pickable: false,
      rows: lesion!.rows.map(({ id, color, title }) => ({
        id,
        color,
        label: title[lang],
        pressed: false,
      })),
    };
  }
  if (kind === 'function') {
    const copy = t(lang, 'domains');
    if (map && comparesMap(state, true, domains)) {
      const name = domainName(domainRecord(domains, state.selectedFunction!)!, lang);
      const floor = decimal(state.paintFrom ?? domains.threshold_z, 1, lang, { trim: true });
      const row = (id: string, color: Rgb, text: string): LegendRow => ({
        id,
        color,
        label: text,
        pressed: false,
      });
      return {
        map: 'function',
        title: `${name} · ${map.title}`,
        pickable: false,
        note: copy.keyMap(state.surfaceColor === 'mri'),
        rows: [
          {
            ...row('function', FUNCTION_OVERLAP_COLOR, copy.keyMapFunction(name, floor)),
            absent: state.paint!.colors.size === 0,
          },
          row(
            'map',
            MAP_OVERLAP.map,
            copy.keyMapAbove(map.title, scaleNumber(map.threshold, lang)),
          ),
          row('shared', MAP_OVERLAP.both, copy.keyShared),
        ],
      };
    }
    const compared = comparedIds(state.selectedFunction);
    if (compared) {
      // A colour no area carries is keyed but greyed, as a deficit's is.
      const carried = new Set([...state.paint!.colors.values()].map((color) => color.join()));
      const row = (id: string, color: Rgb, label: string): LegendRow => ({
        id,
        color,
        label,
        pressed: false,
        absent: !carried.has(color.join()),
      });
      return {
        map: 'function',
        title: functionName(domains, state.selectedFunction!, lang),
        pickable: false,
        note: copy.keyCompare(ground),
        rows: [
          ...compared.map((id, index) =>
            row(id, COMPARE_COLORS[index]!, domainName(domainRecord(domains, id)!, lang)),
          ),
          row('shared', SHARED_COLOR, copy.keyShared),
        ],
      };
    }
    if (state.selectedFunction !== ALL_DOMAINS) {
      const picked = domainRecord(domains, state.selectedFunction!)!;
      // A band no painted area carries, a raised threshold's below it included, is outlined.
      const carried = new Set([...state.paint!.colors.values()].map((color) => color.join()));
      const bands = domains.z_scale
        .map((band, index) => ({
          id: `z-${band.from}`,
          color: band.color,
          pressed: false,
          absent: !carried.has(band.color.join()),
          label: copy.band(
            decimal(band.from, 0, lang),
            index + 1 < domains.z_scale.length
              ? decimal(domains.z_scale[index + 1]!.from, 0, lang)
              : null,
          ),
        }))
        .reverse();
      return {
        map: 'function',
        title: domainName(picked, lang),
        pickable: false,
        note: (isTermId(picked.id) ? copy.keyScaleTerm : copy.keyScale)(
          ground,
          decimal(state.paintFrom ?? domains.threshold_z, 1, lang, { trim: true }),
          state.atlas === 'julich',
        ),
        rows: bands,
      };
    }
    // A function that no area is drawn as is outlined.
    const carried = new Set([...state.paint!.colors.values()].map((color) => color.join()));
    const row = (record: ReturnType<typeof overviewDomains>[number]): LegendRow => ({
      id: record.id,
      color: record.color,
      label: domainName(record, lang),
      pressed: false,
      absent: !carried.has(record.color.join()),
    });
    return {
      map: 'function',
      title: copy.keyTitle,
      note: copy.keyAll(ground),
      rows: overviewDomains(domains).map(row),
    };
  }
  if (kind === 'deficit') {
    const copy = t(lang, 'deficitKey');
    const { findings } = clinical.paint(state.selectedDeficit!);
    const { colors } = state.paint!;
    // A FreeSurfer structure can be drawn through its teaching-set stand-ins.
    const drawnAs = (region: string) =>
      [region, ...clinical.standIns(region)].filter((id) => drawn(id, state));
    const rows = findings.map(({ association, color }): LegendRow => {
      const shown = association.mappings.flatMap(({ region }) => drawnAs(region));
      const shared =
        !state.selectedFinding &&
        shown.length > 0 &&
        !shown.some((id) => colors.get(id)?.join() === color.join());
      return {
        id: association.id,
        color,
        label: association.title[lang]!,
        pressed: association.id === state.selectedFinding,
        absent: !shown.length,
        ...(shared && { shared }),
      };
    });
    // A cited structure can be drawn uncoloured, inside a larger one of this view, and a finding can
    // name a site no region maps.
    const complete = findings.every(
      ({ association }) =>
        !association.undrawn && association.mappings.every(({ region }) => drawnAs(region).length),
    );
    const absent = rows.some((row) => row.absent);
    const uncited = complete && !absent ? ground : null;
    const note = [
      findings.length > 1
        ? state.selectedFinding
          ? copy.keyPicked
          : copy.keyAll(uncited)
        : absent
          ? null
          : copy.keyOne(uncited),
      absent ? copy.keyAbsent : null,
    ]
      .filter(Boolean)
      .join(' ');
    return {
      map: 'deficit',
      title: clinical.get(state.selectedDeficit!).name[lang]!,
      note,
      rows,
    };
  }
  return null;
}
