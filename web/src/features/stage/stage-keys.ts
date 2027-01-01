// What the stage's colour keys say and how they fit the stage.
import { SULC_RAMP } from '../../lib/core/catalog/sulcal-depth.ts';
import { THICKNESS_RAMP } from '../../lib/core/catalog/thickness-ramp.ts';
import {
  cabNpName,
  network17Name,
  networkCss,
  networkName,
} from '../../lib/core/catalog/networks.ts';
import { decimal, withUnit } from '../../lib/core/format.ts';
import { atlasSwitchLabel, t } from '../../lib/core/i18n/index.ts';
import type { Legend } from '../../lib/core/state/paint.ts';
import { modelUsable } from '../../lib/core/state/session.ts';
import type {
  ArterialTerritory,
  CerebellarFunctionRegion,
  Language,
  LoadStatus,
  ModelState,
  Rgb,
  SurfaceColor,
} from '../../lib/types/index.ts';

/** A key longer than this many rows starts folded where the stage is crowded. */
const KEY_FOLD_ROWS = 8;
/** Narrower than the stage of a 1280 px window beside the panel, 920 px. */
const KEY_FOLD_WIDTH_PX = 900;
/** Stage room to keep for the anatomy before expanding a phone's legend. */
const PHONE_ANATOMY_ROOM_PX = 240;
const KEY_ROW_PX = 24;
const TOUCH_ROW_PX = 44;
/** A colour scale over its range, and the width two of them take side by side. */
const KEY_SCALE_PX = 38;
const TWO_SCALES_PX = 160;
/** What the orientation marks, the gutters and the plate's padding take off a line of a phone's key. */
const PHONE_KEY_ASIDE_PX = 200;
/** A line of a note, the mean width of its characters and the space under it. */
const NOTE_LINE_PX = 18;
const NOTE_CHAR_PX = 6.3;
const NOTE_FOOT_PX = 8;
/** A line of a desktop's key: 280 px less its padding and edges. */
const KEY_MAX_TEXT_PX = 254;
/** Narrower than this, a paint key keeps its rows and drops its note. */
export const KEY_NOTE_MIN_WIDTH_PX = 600;
/** The title row, foot and edges of a plate. */
const KEY_HEAD_PX = 42;
/** The space between stacked plates (`--space-2`). */
export const KEY_GAP_PX = 8;

export type KeyName = 'map' | 'map-2' | 'network' | 'paint' | 'borders' | 'cases' | 'direction';

export interface KeyRow {
  id: string;
  /** A swatch colour, or null when the row names a palette rather than one colour. */
  color: Rgb | string | null;
  label: string;
  pressed: boolean;
  /** Keyed but not drawn in this view. */
  absent: boolean;
  /** A visible finding whose mapped regions take an earlier finding's colour. */
  shared?: boolean;
  /** A colour scale instead of one colour: CSS colours from its start to its end. */
  ramp?: readonly string[];
  /** Values named under the scale, each `at` a share of its width; the label is then its text alternative. */
  ticks?: readonly { at: number; label: string }[];
  /** The line another atlas's borders are drawn with instead of a colour (`BORDER_LINE`). */
  line?: boolean;
}

interface KeyAction {
  id: 'network-matrix' | 'network-maps' | 'territory-browser' | 'lobules' | 'remove-borders';
  label: string;
}

/** One plate of the stage key, in the order the plates are drawn. */
export interface KeyPlate {
  name: KeyName;
  /** What the reader's fold is remembered under. */
  map: string;
  title: string;
  rows: KeyRow[];
  /** The sentence under its rows: the paint key's, where a volumetric map is drawn, or what an overlay's scale is; empty for the others. */
  note: string;
  /** Each row is a toggle that shows that row alone. */
  pickable: boolean;
  /** A command under the rows. */
  action?: KeyAction;
  /** A second command, after the first. */
  also?: KeyAction;
  /** A deficit can return to its full paint while showing one finding. */
  clearPick?: string;
}

/** A partition with named colours: Yeo's networks and CAB-NP. */
export interface ColoredNetworks {
  networks: readonly string[];
  colors: Readonly<Record<string, Rgb>>;
}

export interface KeySources {
  lang: Language;
  status: LoadStatus;
  surfaceColor: SurfaceColor;
  /** The atlas supplying the region colours beneath another atlas's borders. */
  atlas?: string;
  networks: ColoredNetworks | null;
  /** Yeo's 17 networks, in their published numbering, when the build publishes them. */
  networks17?: ColoredNetworks | null;
  cabNp: ColoredNetworks | null;
  /** The arterial territories' palette, in the atlas's order, when the build publishes them. */
  territories?: readonly ArterialTerritory[] | null;
  /** The cerebellar functional regions, in the atlas's order, when the build publishes them. */
  cerebellar?: readonly CerebellarFunctionRegion[] | null;
  /** The thickness key's ends in mm, when the build publishes this brain's cortical thickness. */
  thickness?: readonly [number, number] | null;
  /** The thickness lies between TopoFit's surfaces of the reader's scan, not FreeSurfer's. */
  thicknessFitted?: boolean;
  /** The scan has an outlined lesion, around which no thickness is given. */
  thicknessLesion?: boolean;
  /** The build publishes the network matrix (`manifest.network_matrix`). */
  networkMatrix?: boolean;
  /** The build publishes what the network map comparison reads (Yeo 17, CAB-NP, their pial overlap). */
  networkMaps?: boolean;
  /** The sulcal depth key's half-width in mm, centred on 0, when the cortex carries the depth's span. */
  sulc?: number | null;
  /** The lobes of the atlas on screen, in key order (`lobeRows`); empty for an atlas grouped otherwise. */
  lobes?: readonly { id: string; color: Rgb; label: string }[] | null;
  /** The key of the paint on show (`legendFor`), or null. */
  legend: Legend | null;
  /** The atlas whose borders are drawn over the cortex, or null. */
  borders?: string | null;
  /** The stroke cases on the stage: each one's colour and name, and the shared colour for two. */
  cases?: { title: string; rows: { id: string; color: Rgb | string; label: string }[] } | null;
  /** The streamlines are drawn, coloured by direction. */
  directionShown: boolean;
  /** The reader's own maps on the stage, the one on top first: each one's slot, name, each sign's colour scale and range, and a sentence under them. */
  maps?: {
    slot: number;
    title: string;
    rows: { id: string; ramp: readonly string[]; label: string }[];
    note?: string;
  }[];
}

const row = (
  id: string,
  color: KeyRow['color'],
  label: string,
  pressed = false,
  absent = false,
) => ({
  id,
  color,
  label,
  pressed,
  absent,
});

/** The whole numbers from `low` to `high`. */
const wholeBetween = (low: number, high: number) =>
  Array.from({ length: Math.floor(high) - Math.ceil(low) + 1 }, (_, step) => Math.ceil(low) + step);

/** Millimetre values along a scale from `low` to `high`; the last one carries the unit. */
const scaleTicks = (
  values: readonly number[],
  low: number,
  high: number,
  lang: Language,
  signed = false,
) =>
  values.map((value, index) => {
    const label = decimal(value, 0, lang, { signed: signed && value > 0 });
    return {
      at: (value - low) / (high - low),
      label: index === values.length - 1 ? withUnit(label, 'mm', lang) : label,
    };
  });

/** The line's sRGB inks, as the cortex draws it facing the light (`BORDER_LINE`, linear). */
export const BORDER_INK = { core: '#f2f2f2', casing: '#1b1b1b' };

/** The swatch's CSS colour. */
export const swatchColor = (color: Rgb | string) =>
  typeof color === 'string' ? color : networkCss(color);

/**
 * The surface colour the key explains: none while a ghost keeps no region in it, as the held tracts
 * do with nothing selected; the selection and a route's regions keep it.
 */
export const keyedSurface = (
  state: Pick<ModelState, 'surfaceColor' | 'ghostedAround' | 'selectedRegion'>,
): SurfaceColor | undefined =>
  state.ghostedAround?.size === 0 && !state.selectedRegion && state.surfaceColor !== 'mri'
    ? undefined
    : state.surfaceColor;

/**
 * The plates the stage shows now, in drawing order. A paint covers the masthead's colour, so that
 * colour's plate would explain nothing on screen and is left out while a paint's key is up.
 */
export function keyPlates(sources: KeySources): KeyPlate[] {
  const { lang, surfaceColor, legend } = sources;
  const ready = modelUsable(sources.status);
  const plates: KeyPlate[] = [];
  for (const map of ready ? (sources.maps ?? []) : []) {
    plates.push({
      // One plate per slot, each folded on its own.
      name: map.slot === 0 ? 'map' : 'map-2',
      map: map.slot === 0 ? 'user-map' : 'user-map-2',
      title: map.title,
      rows: map.rows.map((entry) => ({
        ...row(entry.id, entry.ramp[0]!, entry.label),
        ramp: entry.ramp,
      })),
      note: map.note ?? '',
      pickable: false,
    });
  }
  // A key is titled as the masthead's Colour field names its map.
  const maps: Record<string, string> = t(lang, 'display').surfaceColors;

  // A volumetric map colours only the cut: the structures it reaches keep their tissue whole.
  const onCuts = t(lang, 'display').mapOnCuts;
  const partition =
    ready && !legend
      ? surfaceColor === 'network' || surfaceColor === 'striatal'
        ? sources.networks
        : surfaceColor === 'network-17'
          ? (sources.networks17 ?? null)
          : surfaceColor === 'cab-np'
            ? sources.cabNp
            : null
      : null;
  if (partition) {
    const name =
      surfaceColor === 'cab-np'
        ? cabNpName
        : surfaceColor === 'network-17'
          ? // A network the catalogue does not name keeps its published key.
            (key: string, lang: Language) => network17Name(key, lang) ?? key
          : networkName;
    plates.push({
      name: 'network',
      map: surfaceColor,
      title: maps[surfaceColor]!,
      rows: partition.networks.map((key) => row(key, partition.colors[key]!, name(key, lang))),
      note:
        surfaceColor === 'striatal'
          ? onCuts
          : surfaceColor === 'network-17'
            ? t(lang, 'display').network17Note
            : '',
      pickable: false,
      ...(surfaceColor === 'network' &&
        sources.networkMatrix && {
          action: { id: 'network-matrix' as const, label: t(lang, 'display').networkMatrix },
        }),
      ...(surfaceColor !== 'striatal' &&
        sources.networkMaps && {
          also: { id: 'network-maps' as const, label: t(lang, 'display').networkMaps },
        }),
    });
  }

  if (ready && !legend && surfaceColor === 'cerebellar' && sources.cerebellar) {
    plates.push({
      name: 'network',
      map: surfaceColor,
      title: maps[surfaceColor]!,
      rows: sources.cerebellar.map((region) =>
        row(region.id, region.color, lang === 'fr' ? region.name_fr : region.name),
      ),
      note: t(lang, 'display').mapOnCerebellum,
      action: { id: 'lobules', label: t(lang, 'cerebellarFunctions').browser },
      pickable: false,
    });
  }

  if (ready && !legend && surfaceColor === 'thickness' && sources.thickness) {
    const [low, high] = sources.thickness;
    const words = t(lang, 'display');
    plates.push({
      name: 'network',
      map: surfaceColor,
      title: maps[surfaceColor]!,
      rows: [
        {
          ...row(
            'thickness',
            THICKNESS_RAMP[0]!,
            words.keyRange(decimal(low, 1, lang), withUnit(decimal(high, 1, lang), 'mm', lang)),
          ),
          ramp: THICKNESS_RAMP.map(networkCss),
          ticks: scaleTicks(wholeBetween(low, high), low, high, lang),
        },
      ],
      note: [
        sources.thicknessFitted ? words.thicknessFittedNote : words.thicknessNote,
        ...(sources.thicknessLesion ? [words.thicknessNearLesion] : []),
      ].join(' '),
      pickable: false,
    });
  }

  if (ready && !legend && surfaceColor === 'sulc' && sources.sulc) {
    const words = t(lang, 'display');
    plates.push({
      name: 'network',
      map: surfaceColor,
      title: maps[surfaceColor]!,
      rows: [
        {
          ...row(
            'sulc',
            SULC_RAMP[0]!,
            words.keyRange(
              decimal(-sources.sulc, 0, lang),
              withUnit(decimal(sources.sulc, 0, lang, { signed: true }), 'mm', lang),
            ),
          ),
          ramp: SULC_RAMP.map(networkCss),
          ticks: scaleTicks(
            [-sources.sulc, 0, sources.sulc],
            -sources.sulc,
            sources.sulc,
            lang,
            true,
          ),
        },
      ],
      note: words.sulcNote,
      pickable: false,
    });
  }

  if (ready && !legend && surfaceColor === 'territory' && sources.territories) {
    plates.push({
      name: 'network',
      map: surfaceColor,
      title: maps[surfaceColor]!,
      action: { id: 'territory-browser', label: t(lang, 'territories').browser },
      rows: sources.territories.map((territory) =>
        row(territory.id, territory.color, lang === 'fr' ? territory.name_fr : territory.name),
      ),
      note: '',
      pickable: false,
    });
  }

  if (ready && !legend && surfaceColor === 'lobe' && sources.lobes?.length) {
    plates.push({
      name: 'network',
      map: surfaceColor,
      title: maps[surfaceColor]!,
      rows: sources.lobes.map((lobe) => row(lobe.id, lobe.color, lobe.label)),
      note: '',
      pickable: false,
    });
  }

  if (ready && legend) {
    plates.push({
      name: 'paint',
      map: legend.map,
      title: legend.title,
      rows: legend.rows.map((entry) => ({
        ...row(entry.id, entry.color, entry.label, entry.pressed, entry.absent),
        ...(entry.shared && { shared: true }),
      })),
      note: legend.note,
      pickable: legend.pickable !== false && legend.rows.length > 1,
      ...(legend.map === 'deficit' &&
        legend.rows.some((entry) => entry.pressed) && {
          clearPick: t(lang, 'deficitKey').allFindings,
        }),
    });
  }

  if (ready && sources.borders) {
    const words = t(lang, 'display');
    const overlay = atlasSwitchLabel(sources.borders, lang);
    const fill =
      (surfaceColor === 'atlas' || surfaceColor === 'lobe-regions') &&
      !legend &&
      !sources.maps?.length &&
      sources.atlas
        ? atlasSwitchLabel(sources.atlas, lang)
        : null;
    plates.push({
      name: 'borders',
      map: 'borders',
      title: fill ? words.atlasComparison : words.bordersKey(overlay),
      rows: [
        ...(fill ? [row('fill', null, words.bordersFill(fill))] : []),
        {
          ...row('line', BORDER_INK.core, fill ? words.bordersOverlay(overlay) : words.bordersLine),
          line: true,
        },
      ],
      note: '',
      pickable: false,
      action: { id: 'remove-borders', label: words.removeBorders },
    });
  }

  if (ready && sources.cases) {
    plates.push({
      name: 'cases',
      map: 'cases',
      title: sources.cases.title,
      rows: sources.cases.rows.map((entry) => row(entry.id, entry.color, entry.label)),
      note: '',
      pickable: false,
    });
  }

  if (ready && sources.directionShown) {
    const copy = t(lang, 'viewport').directionKey;
    plates.push({
      name: 'direction',
      map: 'direction',
      title: copy.title,
      rows: [
        row('lr', 'var(--scene-direction-lr)', copy.leftRight),
        row('ap', 'var(--scene-direction-ap)', copy.anteriorPosterior),
        row('si', 'var(--scene-direction-si)', copy.superiorInferior),
      ],
      note: '',
      pickable: false,
    });
  }
  return plates;
}

/**
 * The saved image's caption line for the reader's highlights: the key's title, that they are the
 * reader's marks, then the regions the image draws, named as the key names them. Null without that key.
 */
export function highlightCaption(
  plates: readonly KeyPlate[],
  lang: Language,
): { title: string; details: string[] } | null {
  const plate = plates.find((entry) => entry.map === 'highlight');
  if (!plate) return null;
  return {
    title: plate.title,
    details: [
      t(lang, 'display').highlightKey.marks,
      ...plate.rows.filter((entry) => !entry.absent).map((entry) => entry.label),
    ],
  };
}

/** What `defaultOpen` weighs: the stage's visible rectangle, its gutter and the dock's height. */
export interface StageRoom {
  width: number;
  height: number;
  gutter: number;
  dockHeight: number;
}

type SizedPlate = Pick<KeyPlate, 'name' | 'map' | 'pickable'> &
  Partial<Pick<KeyPlate, 'note'>> & { count: number };
type KeyDevice = { phone: boolean; coarse: boolean };
const isMap = ({ name }: Pick<KeyPlate, 'name'>) => name === 'map' || name === 'map-2';

/**
 * Keys whose rows run one to a line on a phone: a finding is a sentence, a highlighted region a full name
 * with its side, and a network, territory or functional region a name that half the key would break mid-word.
 */
const SINGLE_COLUMN = new Set([
  'deficit',
  'lesion',
  'highlight',
  'network',
  'network-17',
  'cab-np',
  'striatal',
  'cerebellar',
  'territory',
]);
export const singleColumn = ({ name, map }: Pick<KeyPlate, 'name' | 'map'>): boolean =>
  name === 'direction' || SINGLE_COLUMN.has(map);

/** The height a plate takes, open or folded to its title, on a stage `width` pixels wide. */
export function keyHeight(
  plate: SizedPlate,
  { phone, coarse }: KeyDevice,
  open: boolean,
  width = Infinity,
): number {
  if (!open) return KEY_HEAD_PX;
  if (isMap(plate)) {
    const line = phone ? width - PHONE_KEY_ASIDE_PX : KEY_MAX_TEXT_PX;
    const scales = phone && line >= TWO_SCALES_PX ? Math.ceil(plate.count / 2) : plate.count;
    const lines = Math.ceil(((plate.note?.length ?? 0) * NOTE_CHAR_PX) / line);
    return KEY_HEAD_PX + scales * KEY_SCALE_PX + (lines && lines * NOTE_LINE_PX + NOTE_FOOT_PX);
  }
  const columns = phone && !singleColumn(plate) ? 2 : 1;
  const rowPx = plate.pickable && (phone || coarse) ? TOUCH_ROW_PX : KEY_ROW_PX;
  return KEY_HEAD_PX + Math.ceil(plate.count / columns) * rowPx;
}

/**
 * Whether a plate starts open when the reader has not folded it. A long
 * key starts folded to its title where the stage is narrow or its rows would not fit above the dock;
 * on a phone an expanded key uses at most half that room and leaves room for the anatomy. Weigh
 * each plate under the `above` pixels taken by earlier plates and their gaps. `stage` is null until
 * the stage has a size.
 */
export function defaultOpen(
  plate: SizedPlate,
  device: KeyDevice,
  stage: StageRoom | null,
  above = 0,
): boolean {
  const need = above + keyHeight(plate, device, true, stage?.width);
  const room = stage ? stage.height - 3 * stage.gutter - stage.dockHeight : -Infinity;
  const crowded = Boolean(stage?.width) && (stage!.width < KEY_FOLD_WIDTH_PX || need > room);
  const phoneBudget = Math.min(room / 2, room - PHONE_ANATOMY_ROOM_PX);
  return !(
    (plate.count > KEY_FOLD_ROWS && crowded) ||
    (device.phone && Boolean(stage?.height) && need > phoneBudget)
  );
}

/** A folded title as its plate sets it: each word's width, a space's, a line's height and the plate's own edges. */
export interface KeyTitle {
  words: readonly number[];
  space: number;
  line: number;
  edges: { width: number; height: number };
}

/**
 * Whether a folded key fits beside the dock on a stage `width` pixels wide, its title wrapped between
 * whole words within the dock's height. There it takes no band off the framing.
 */
export function fitsBesideDock(
  { words, space, line, edges }: KeyTitle,
  width: number,
  dock: { width: number; height: number },
  gutter: number,
): boolean {
  const room = width - 2 * gutter - dock.width - KEY_GAP_PX - edges.width;
  if (!dock.height || words.some((word) => word > room)) return false;
  let lines = 1;
  let used = 0;
  for (const word of words) {
    const next = used ? used + space + word : word;
    if (next > room) lines += 1;
    used = next > room ? word : next;
  }
  return lines * line + edges.height <= dock.height;
}

/**
 * The band the keys take off the framing rectangle: the top strip down
 * to the keys' foot or the right column, whichever leaves the anatomy the larger square, above the
 * `dock` pixels at the foot of a stage wider than it is tall. Nothing while the keys or the stage have
 * no size.
 */
export function keyBand(
  size: { width: number; height: number },
  visible: { width: number; height: number } | null,
  gutter: number,
  dock = 0,
): { top: number; right: number } {
  if (!size.width || !size.height || !visible?.width || !visible.height)
    return { top: 0, right: 0 };
  const top = Math.round(gutter + size.height);
  const right = Math.round(gutter + size.width);
  const { width } = visible;
  const height = width > visible.height ? visible.height - dock : visible.height;
  return Math.min(width, height - top) >= Math.min(width - right, height)
    ? { top, right: 0 }
    : { top: 0, right };
}
