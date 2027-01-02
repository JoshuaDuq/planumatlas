import type { HighlightedRegion, LinkState, LinkedMap, Region } from '../../types/index.ts';
import { PARAMS } from './url-state.ts';

/** What this anatomy publishes: the ids a link may name. */
export interface KnownLinkIds {
  regions: ReadonlyMap<string, Pick<Region, 'kind'>>;
  /** By region, the solid NextBrain's level draws over it: CA1 over its layers. */
  gatherers: ReadonlyMap<string, string>;
  atlases: ReadonlySet<string>;
  details: ReadonlySet<string>;
  views: ReadonlySet<string>;
  surfaceColors: ReadonlySet<string>;
  /** The atlases whose borders each atlas's cortex can draw, by the shown atlas. */
  borders: ReadonlyMap<string, ReadonlySet<string>>;
  explorers: ReadonlySet<string>;
  /** Curated functions, searched terms, the overview and comparisons of them. */
  functions: Pick<ReadonlySet<string>, 'has'>;
  deficits: ReadonlySet<string>;
  /** Each circuit's landmarks, in the tour's order. */
  circuits: ReadonlyMap<string, readonly string[]>;
  /** The interactive maps this anatomy can show. */
  maps: ReadonlySet<string>;
  spinalCord: boolean;
  /** The coordinate spaces published, `unstated` among them; none on an anatomy without them. */
  coordinateSpaces: Pick<ReadonlySet<string>, 'has'>;
  /** NeuroVault's maps can be drawn: a published brain its templates are registered to, not a reader's scan. */
  neurovault: boolean;
  /** The bundles the Tracts tab lists. */
  tracts: ReadonlySet<string>;
  /** The anatomy's own tract bundles a lesion reaches; none on an anatomy without tracts of its own. */
  lesionBundles(lesion: NonNullable<LinkState['lesion']>): readonly string[];
}

/**
 * What a decoded link names, judged against what this anatomy publishes.
 * `known` lists the ids on offer; a field naming anything else is dropped and
 * its link parameter returned in `rejected`, so the reader can be told. `missing` lists the unknown
 * ids of the sets dropped whole for them.
 */
export function checkLink(
  link: Partial<LinkState>,
  known: KnownLinkIds,
): { state: Partial<LinkState>; rejected: string[]; missing: string[] } {
  const state = { ...link };
  const rejected: string[] = [];
  const missing = new Set<string>();
  const reject = (key: keyof LinkState) => {
    delete state[key];
    rejected.push(PARAMS[key]!);
  };
  const region = (id: string) => {
    const record = known.regions.get(id);
    return Boolean(record) && record!.kind !== 'non-region';
  };
  const all = (ids: readonly string[], valid: (id: string) => boolean) => {
    const unknown = ids.filter((id) => !valid(id));
    for (const id of unknown) missing.add(id);
    return !unknown.length;
  };
  const checks: [keyof LinkState, (value: never) => boolean][] = [
    ['atlas', (id: string) => known.atlases.has(id)],
    ['detail', (id: string) => known.details.has(id)],
    ['view', (id: string) => known.views.has(id)],
    ['surfaceColor', (id: string) => known.surfaceColors.has(id)],
    ['explorer', (id: string) => known.explorers.has(id)],
    ['selectedRegion', region],
    ['isolatedRegion', region],
    ['hiddenRegions', (ids: string[]) => all(ids, (id) => known.regions.has(id))],
    ['selectedFunction', (id: string) => known.functions.has(id)],
    ['selectedDeficit', (id: string) => known.deficits.has(id)],
    ['circuit', (id: string) => known.circuits.has(id)],
    ['circuitMap', (id: string) => known.maps.has(id)],
    ['tracts', (ids: string[]) => all(ids, (id) => known.tracts.has(id))],
    // The reader highlights regions they can select; one unknown region and the set is not applied.
    [
      'highlights',
      (marks: HighlightedRegion[]) =>
        all(
          marks.map(({ region: id }) => id),
          region,
        ),
    ],
    [
      'neurovault',
      (maps: LinkedMap[]) =>
        known.neurovault &&
        maps.every(({ space }) => space === null || known.coordinateSpaces.has(space)),
    ],
  ];
  for (const [key, valid] of checks) {
    if (key in state && !(valid as (value: unknown) => boolean)(state[key])) reject(key);
  }
  // A cut-only region is nowhere without a cut: a link to a hippocampal layer from when each had its
  // own surface opens the field that draws it now.
  if (!state.cut || state.cut === 'off') {
    for (const key of ['selectedRegion', 'isolatedRegion'] as const) {
      const id = state[key];
      if (id && known.regions.get(id)!.kind === 'tissue-region') {
        state[key] = known.gatherers.get(id) ?? id;
      }
    }
  }
  // Borders lie on the shown atlas's cortex, the link's own or the first published; never its own.
  const shown = state.atlas ?? [...known.atlases][0]!;
  if ('atlasBorders' in state && !known.borders.get(shown)?.has(state.atlasBorders!)) {
    reject('atlasBorders');
  }
  if (state.circuitStep) {
    const landmarks = known.circuits.get(state.circuit!) ?? [];
    const named = landmarks.includes(state.circuitStep)
      ? state.circuitStep
      : landmarks[Number(state.circuitStep) - 1];
    if (named) state.circuitStep = named;
    else reject('circuitStep');
  }
  if ('circuitRoute' in state && !state.circuit) reject('circuitRoute');
  // A map opens in place of a lesson, and its dot means nothing without it.
  if ('circuitMap' in state && state.circuit) reject('circuitMap');
  if ('mapDot' in state && state.circuitMap !== 'visual-field') reject('mapDot');
  if (state.spinalCordVisible && !known.spinalCord) reject('spinalCordVisible');
  // A coordinate needs its space, one this anatomy publishes; it and a lesion are the one sphere.
  const coordinate = 'coordinate' in state,
    space = 'coordinateSpace' in state;
  if (
    (coordinate && state.lesion) ||
    coordinate !== space ||
    (space && !known.coordinateSpaces.has(state.coordinateSpace!))
  ) {
    if (coordinate && state.lesion) reject('lesion');
    if (coordinate) reject('coordinate');
    if (space) reject('coordinateSpace');
  }
  // Focus is the selection's, and means nothing without one.
  if (state.focused && !state.selectedRegion) reject('focused');
  if (state.focusKeepsCortex && !state.focused) reject('focusKeepsCortex');
  // Stroke cases are picked in a region's sheet, and are not shown without one.
  if ('strokeCases' in state && !state.selectedRegion) reject('strokeCases');
  if ('brainstemSection' in state && !state.selectedRegion) reject('brainstemSection');
  // Ticked tracts are the Tracts tab's, and are drawn from another only while kept.
  if ('tracts' in state && state.explorer !== 'diffusion' && !state.keepTracts) reject('tracts');
  // A lesion's colouring and drawn tract mean nothing without it; the tract must be one it reaches.
  if ('lesionMode' in state && !state.lesion) reject('lesionMode');
  if (
    'lesionTract' in state &&
    !(state.lesion && known.lesionBundles(state.lesion).includes(state.lesionTract!))
  ) {
    reject('lesionTract');
  }
  return { state, rejected, missing: [...missing] };
}
