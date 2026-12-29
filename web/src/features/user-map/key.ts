import { UNSTATED, readIn } from '../../lib/core/coordinates/spaces.ts';
import { percent } from '../../lib/core/format.ts';
import { scanCopy, t } from '../../lib/core/i18n/index.ts';
import {
  COLOUR_SCALES,
  keyLimits,
  mapNumber,
  scaleNumber,
  volumeParts,
} from '../../lib/core/user-map/display.ts';
import type { MapReach } from '../../lib/state/map-reach.svelte.ts';
import type { MapLayer, UserMapStore } from '../../lib/state/user-map.svelte.ts';
import type { CoordinateSpaces, Language } from '../../lib/types/index.ts';
import type { CaptionFacts } from '../snapshot/snapshot.ts';
import type { KeySources } from '../stage/stage-keys.ts';

const css = (ramp: readonly (readonly number[])[]) =>
  ramp.map((rgb) => `rgb(${rgb.map((channel) => Math.round(channel * 255)).join(' ')})`);

/**
 * A map's key: its title (with a series' volume, by its time when the header gives one), and a
 * colour scale for each sign the map has beyond its threshold, in the map's colours.
 */
export function mapKey(
  map: MapLayer,
  lang: Language,
  reach: ReturnType<MapReach['of']> = null,
): NonNullable<KeySources['maps']>[number] | null {
  const { state, settings, statistic } = map;
  if (!map.drawn || state.status !== 'ready') return null;
  const cutoff = Math.fround(settings.threshold);
  const [threshold, max] = keyLimits(settings);
  const { positive, negative } = COLOUR_SCALES[settings.colours];
  const [low, high] = state.summary.range;
  const copy = t(lang, 'overlay');
  const rows = [];
  if (high > cutoff) {
    rows.push({
      id: 'positive',
      ramp: css(positive),
      label: copy.keyRange(statistic, scaleNumber(threshold, lang), scaleNumber(max, lang)),
    });
  }
  if (low < -cutoff) {
    rows.push({
      id: 'negative',
      ramp: css(negative),
      label: copy.keyRange(statistic, scaleNumber(-threshold, lang), scaleNumber(-max, lang)),
    });
  }
  const { slot } = map;
  const note = [map.byViewer ? copy.byViewer : '', reachNote(map, reach, lang)]
    .filter(Boolean)
    .join(' ');
  if (state.summary.volumes < 2) return { slot, title: map.title, rows, note };
  const [place, count, time] = volumeParts(state.summary, map.volume, lang);
  return { slot, title: copy.keyVolume(map.title, time ?? `${place}/${count}`), rows, note };
}

/** What a screen reader hears of a map a link drew: all that its key says. */
export function mapSaid(map: MapLayer, lang: Language, reach: ReturnType<MapReach['of']>): string {
  const { title, rows, note } = mapKey(map, lang, reach)!;
  const scales = rows.map((row) => row.label).join(', ');
  return [`${title}.`, scales && `${scales}.`, note].filter(Boolean).join(' ');
}

/** Says that the cortex on screen shows none of the map, which an empty brain alone could pass off as no effect. */
function reachNote(
  { settings, minVoxels }: MapLayer,
  reach: ReturnType<MapReach['of']>,
  lang: Language,
): string {
  if (!reach) return '';
  const { largest } = reach;
  const copy = t(lang, 'overlay');
  // Small clusters are taken out of the values themselves.
  if (minVoxels > 1) {
    return largest === null || largest <= Math.fround(settings.threshold)
      ? copy.reachClusters(String(minVoxels))
      : '';
  }
  if (largest === null) return copy.reachNone;
  return largest > Math.fround(settings.threshold)
    ? ''
    : copy.reachBelow(mapNumber(largest, lang, settings));
}

/** The drawn maps' keys, the one on top first. */
export function mapKeys(
  maps: UserMapStore,
  lang: Language,
  reach: Pick<MapReach, 'of'>,
): KeySources['maps'] {
  return maps.drawnMaps.map((map) => mapKey(map, lang, reach.of(map.slot))!);
}

/**
 * What the exported image's caption says of each drawn map, the one on top first: its title (a file's
 * name only until the reader gives one), a NeuroVault image's number, the template it was carried
 * from, the scale, an opacity below full, and what it is drawn over.
 */
export function mapCaptions(
  maps: UserMapStore,
  spaces: CoordinateSpaces,
  lang: Language,
): NonNullable<CaptionFacts['overlays']> {
  const drawn = maps.drawnMaps;
  return drawn.map((map, index) =>
    mapCaption(map, maps, spaces, lang, index === 0 ? drawn[1]?.title : undefined),
  );
}

function mapCaption(
  map: MapLayer,
  maps: Pick<UserMapStore, 'surface'>,
  spaces: CoordinateSpaces,
  lang: Language,
  over: string | undefined,
): NonNullable<CaptionFacts['overlays']>[number] {
  const { state, settings, statistic } = map;
  if (state.status !== 'ready') throw new Error('Only a loaded map has a caption.');
  const space = readIn(spaces, map.space);
  const copy = t(lang, 'overlay');
  const { threshold, max, opacity } = settings;
  return {
    title: map.title,
    details: [
      ...(map.image === null || map.title === state.name ? [] : [state.name]),
      space.native?.scanner
        ? scanCopy(lang).overlay.caption
        : map.space === UNSTATED
          ? copy.captionUnstated(space.label)
          : copy.captionTemplate(space.label),
      ...(state.summary.volumes > 1
        ? [copy.captionVolume(...volumeParts(state.summary, map.volume, lang))]
        : []),
      copy.captionScale(statistic, scaleNumber(threshold, lang), scaleNumber(max, lang)),
      ...(map.byViewer ? [copy.captionByViewer] : []),
      ...(map.minVoxels > 1 ? [copy.captionMinVoxels(String(map.minVoxels))] : []),
      ...(opacity < 1 ? [copy.captionOpacity(percent(opacity, lang))] : []),
      ...(maps.surface === 'pial' ? [] : [copy.captionSurface(copy.surfaces[maps.surface])]),
      ...(over === undefined ? [] : [copy.captionOver(over)]),
    ],
  };
}
