import { encodeState } from '../../web/src/lib/core/state/url-state.ts';
import { type Language, type Region, type Side, sizeOf } from './regions.ts';

/** The most regions one Planum link can highlight. */
const MOST_HIGHLIGHTS = 12;
/** The view's colours, by the names Planum has for them. */
export const COLORS = ['blue', 'raspberry', 'green', 'violet'] as const;

/**
 * The structures on planumatlas.com, in the view's colours, on one side where both do not fit, and
 * what the link leaves out.
 */
export function planumLink(regions: Region[], sides: Side[], language: Language) {
  // Planum draws one cortical atlas at a time, so a link with a sulcus leaves out the gyri.
  const sulci = regions.some(isSulcus);
  const structures = regions.filter(
    (region) => !region.tract && (!sulci || !region.cortical || isSulcus(region)),
  );
  const tracts = regions
    .filter(({ tract }) => tract)
    .flatMap(({ members }) => [...sides.flatMap((side) => members[side]), ...members.midline])
    .map((id) => id.slice('tract:'.length));
  const cortical = regions.every((region) => region.cortical);
  const marks = (shown: Side[]) => {
    const colors = new Map(
      // Of two structures that share a unit, the smaller one's colour is drawn, as in the view.
      bySize(structures).flatMap((region) =>
        [...shown.flatMap((side) => region.members[side]), ...region.members.midline].map(
          (id) => [id, COLORS[regions.indexOf(region)]!] as const,
        ),
      ),
    );
    return [...colors].map(([region, color]) => ({ region, color }));
  };
  const one = marks(sides.slice(0, 1));
  const all = marks(sides);
  const highlights = [all, one].find((list) => list.length <= MOST_HIGHLIGHTS);
  const shown = !structures.length
    ? { explorer: 'diffusion' as const }
    : one.length === 1
      ? { selectedRegion: one[0]!.region, focused: true }
      : {
          // The cortex would hide what lies inside it.
          cortexVisible: cortical,
          ...(highlights ? { highlights } : cortical && { surfaceColor: 'lobe' as const }),
        };
  const state = {
    anatomy: 'cdmd',
    lang: language,
    atlas: sulci ? 'destrieux' : 'desikan',
    detail: 'learning',
    ...shown,
    ...(tracts.length && { tracts, ...(structures.length && { keepTracts: true }) }),
  };
  const less = [
    // Of a structure alone, Planum opens one side.
    ...(structures.length && all.length > one.length && (one.length === 1 || highlights === one)
      ? [`the ${sides[0]} side only`]
      : []),
    ...(structures.length && one.length > 1 && !highlights ? ['without these colours'] : []),
    ...(sulci && regions.some((region) => region.cortical && !isSulcus(region))
      ? ['the sulci without the gyri']
      : []),
  ];
  return { url: `https://planumatlas.com/#${encodeState(state)}`, less };
}

export const isSulcus = ({ members }: Region) => /^destrieux:/.test(members.left[0] ?? '');
/** Largest first, so that a part is drawn over the whole it belongs to. */
export const bySize = (regions: Region[]) => regions.toSorted((a, b) => sizeOf(b) - sizeOf(a));
