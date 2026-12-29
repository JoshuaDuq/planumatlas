import { decimal, grouped, withUnit } from '../format.ts';
import type { ColourScale, Language, Rgb } from '../../types/index.ts';

/** How many of the reader's maps are drawn at once: the cortex carries both in one vec4 attribute. */
export const MAP_SLOTS = 2;

type Ramp = readonly [readonly [number, number, number], readonly [number, number, number]];

/**
 * sRGB ends of each sign's scale, threshold first. The first is FSL's Red-Yellow and Blue-Lightblue.
 * The second keeps 0.19 OKLab ΔE from every colour of the first in normal vision; under simulated
 * protan or deutan vision (Machado 2009) its green meets red–yellow and its magenta blue–cyan.
 */
export const COLOUR_SCALES = {
  'red-yellow': {
    positive: [
      [1, 0, 0],
      [1, 1, 0],
    ],
    negative: [
      [0, 0, 1],
      [0, 1, 1],
    ],
  },
  'green-magenta': {
    positive: [
      [0, 0.6, 0],
      [0, 1, 0],
    ],
    negative: [
      [0.6, 0, 0.6],
      [1, 0, 1],
    ],
  },
} as const satisfies Record<ColourScale, { positive: Ramp; negative: Ramp }>;
export const COLOUR_SCALE_IDS = Object.keys(COLOUR_SCALES) as ColourScale[];

export const POSITIVE_RAMP = COLOUR_SCALES['red-yellow'].positive;

/** How a map is drawn: values whose magnitude exceeds `threshold`, coloured up to `max`, over the grey. */
export interface MapDisplay {
  threshold: number;
  max: number;
  /** 1 draws the map's colours as the key gives them; less lets the tissue show through. */
  opacity: number;
  colours: ColourScale;
}

/** The native surfaces the cortex can be drawn on, all this brain's own, one vertex each. */
export const CORTEX_SURFACES = ['pial', 'mid', 'white'] as const;
export type CortexSurface = (typeof CORTEX_SURFACES)[number];

/** The statistics a key can name its values by. */
export const STATISTICS = ['z', 't', 'F', 'r'] as const;
export type Statistic = (typeof STATISTICS)[number];

/** NIFTI_INTENT_CORREL, _TTEST, _FTEST and _ZSCORE. */
const INTENTS: Readonly<Record<number, Statistic>> = { 2: 'r', 3: 't', 4: 'F', 5: 'z' };
const SPM_STATISTICS: Readonly<Record<string, Statistic>> = { T: 't', F: 'F', Z: 'z' };

/**
 * Use the declared NIfTI intent. Only NIFTI_INTENT_NONE permits a guess from SPM's
 * `SPM{T_[df]}` description or from FSL's and SPM's output names.
 */
export function fileStatistic(intent: number, description: string, name: string): Statistic | null {
  if (intent !== 0) return INTENTS[intent] ?? null;
  const spm = /^SPM\{([TFZ])/.exec(description)?.[1];
  if (spm) return SPM_STATISTICS[spm]!;
  const output = /^(zf?stat|tstat|fstat|spmT_|spmF_)\d/.exec(name)?.[1];
  if (!output) return null;
  return output.startsWith('z') ? 'z' : output.startsWith('t') || output === 'spmT_' ? 't' : 'F';
}

/** A file's name without its NIfTI extension: the map's title until the reader gives another. */
export function mapTitle(name: string): string {
  return name.replace(/\.nii(\.gz)?$/i, '');
}

/** A series plays at most this many volumes a second, slower when a volume takes longer to carry. */
export const VOLUMES_PER_SECOND = 4;

/** What the reader is told about a map once it is carried onto this brain. */
export interface MapSummary {
  shape: [number, number, number];
  /** Voxel edge lengths in template millimetres. */
  voxelMm: [number, number, number];
  /** The smallest and largest finite values in the file. */
  range: [number, number];
  /** Every finite value is 0 or 1: a mask, read at 0.5 as its edge. */
  binary: boolean;
  /** The code of the transform that places the file (NIFTI_XFORM_*). */
  xform?: number;
  /** What the header says the values are, when it says. */
  intent: number;
  description: string;
  /** 1 for a single map; a series' volumes along its fourth axis. */
  volumes: number;
  /** A series' spacing in seconds, when its header gives one. */
  secondsPerVolume: number | null;
  /** NIfTI `toffset` in seconds. Absent means a start at zero. */
  timeOffsetSeconds?: number;
  /** Share of this brain's cortical vertices the map reaches (in any volume, for a series). */
  cortexCovered: number;
}

/** A display is drawable with a threshold of zero or more below a finite top, and an opacity in (0, 1]. */
export function validDisplay({ threshold, max, opacity, colours }: MapDisplay): boolean {
  return (
    Number.isFinite(threshold) &&
    Number.isFinite(max) &&
    threshold >= 0 &&
    max > threshold &&
    opacity > 0 &&
    opacity <= 1 &&
    Object.hasOwn(COLOUR_SCALES, colours)
  );
}

/** Significant digits a map's numbers are shown and its default scale is rounded to. */
const DIGITS = 3;

/** A scale limit as the editable field and the caption give it, which must round-trip. */
export function scaleNumber(value: number, lang: Language): string {
  return String(value)
    .replace(/^-/, '−')
    .replace('.', lang === 'fr' ? ',' : '.');
}

function mapDigits(value: number, significant = DIGITS): number {
  return value === 0 ? 0 : Math.max(0, significant - 1 - Math.floor(Math.log10(Math.abs(value))));
}

/** The scale's limits as the key gives them: to four significant digits, or as many as keep them apart. */
export function keyLimits({ threshold, max }: Pick<MapDisplay, 'threshold' | 'max'>) {
  const apart = mapDigits(max - threshold);
  return [threshold, max].map((limit) =>
    Number(limit.toFixed(Math.max(mapDigits(limit, 4), apart))),
  ) as [number, number];
}

/** Keep a measured value compact unless rounding changes its relation to a colour limit. */
export function mapNumber(
  value: number,
  lang: Language,
  limits?: Pick<MapDisplay, 'threshold' | 'max'>,
): string {
  let digits = mapDigits(value);
  if (limits) {
    const magnitude = Math.abs(value);
    const sample = Math.fround(magnitude);
    const bounds = [limits.threshold, limits.max].filter(Number.isFinite).map(Math.fround);
    // Add only the places needed, so tiny interpolation errors stay out of the MRI readout.
    for (; digits <= 100; digits++) {
      const rounded = Math.fround(Number(magnitude.toFixed(digits)));
      if (bounds.every((limit) => Math.sign(rounded - limit) === Math.sign(sample - limit))) break;
    }
    if (digits > 100) return scaleNumber(value, lang);
  }
  return decimal(value, digits, lang, { trim: true });
}

/** A series volume's place from 1, its count, and its time when the header gives the spacing. */
export function volumeParts(
  {
    volumes,
    secondsPerVolume,
    timeOffsetSeconds = 0,
  }: Pick<MapSummary, 'volumes' | 'secondsPerVolume' | 'timeOffsetSeconds'>,
  volume: number,
  lang: Language,
): [place: string, count: string, time: string | null] {
  const place = grouped(volume + 1);
  const count = grouped(volumes);
  if (secondsPerVolume === null) return [place, count, null];
  const seconds = timeOffsetSeconds + volume * secondsPerVolume;
  // The key identifies a volume by time alone. Keep the interval's precision as time grows.
  const digits = Math.max(mapDigits(seconds), mapDigits(secondsPerVolume));
  const time = decimal(seconds, digits, lang, { trim: true });
  return [place, count, withUnit(time, 's', lang)];
}

/**
 * A statistical map has no threshold until the reader gives one: which is right is their analysis's
 * call, and drawing every value but zero shows mostly noise. The scale runs to the largest magnitude,
 * rounded up to three significant digits so the key's number is the scale's. A mask is thresholded
 * at 0.5, where interpolation puts its edge, as the stroke lesions are.
 */
export function defaultDisplay({ range, binary }: MapSummary, colours: ColourScale): MapDisplay {
  if (binary) return { threshold: 0.5, max: 1, opacity: 1, colours };
  const largest = Math.max(Math.abs(range[0]), Math.abs(range[1]));
  const step = 10 ** (Math.floor(Math.log10(largest)) - (DIGITS - 1));
  const max = Number((Math.ceil(largest / step) * step).toPrecision(DIGITS));
  return { threshold: Number.NaN, max, opacity: 1, colours };
}

/**
 * The scale NeuroVault's viewer opens a map on (Papaya, with `symmetric` set): 25% to 75% of the largest
 * positive value for both signs, in whole numbers unless both ends are below 1. Null for a map without
 * positive values.
 */
export function viewerRange(largest: number): Pick<MapDisplay, 'threshold' | 'max'> | null {
  if (!(largest > 0)) return null;
  const [threshold, max] = [largest - 0.75 * largest, largest - 0.25 * largest];
  return max < 1 ? { threshold, max } : { threshold: Math.round(threshold), max: Math.round(max) };
}

/**
 * The map drawn against a painted function: its positive values beyond the threshold in `map`, or in
 * `both` where the paint is. Negative values are not activation, so they are not drawn.
 */
export interface MapOverlap {
  map: Rgb;
  both: Rgb;
}

/** A value's sRGB colour, or null where it is not drawn (NaN, or not beyond the threshold). */
export function mapColour(
  value: number,
  { threshold, max, colours }: Pick<MapDisplay, 'threshold' | 'max' | 'colours'>,
  overlap: { colours: MapOverlap; painted: boolean } | null = null,
): [number, number, number] | null {
  // The cut shader and cluster table compare in float32, including at a decimal cutoff.
  const cutoff = Math.fround(threshold);
  const sample = Math.fround(value);
  if (overlap) {
    if (!(sample > cutoff)) return null;
    const rgb = overlap.painted ? overlap.colours.both : overlap.colours.map;
    return rgb.map((c) => c / 255) as [number, number, number];
  }
  const magnitude = Math.abs(sample);
  if (!(magnitude > cutoff)) return null;
  const share = Math.min(1, (magnitude - cutoff) / (Math.fround(max) - cutoff));
  const { positive, negative } = COLOUR_SCALES[colours];
  const [low, high] = value > 0 ? positive : negative;
  return [0, 1, 2].map((c) => low[c] + share * (high[c] - low[c])) as [number, number, number];
}
