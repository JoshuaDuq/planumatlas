// fsaverage's group maps on a cortex that carries its atlases, by the rules brain_model publishes
// them on an anatomy with: Yeo's 17 networks (layers/networks_17.py), the LanA language atlas
// (layers/language_network.py) and the body map (layers/body_map.py).
import type {
  BodyMap,
  BodyMapHemisphere,
  LanguageNetwork,
  Networks17,
  Region,
} from '../../types/index.ts';

type Side = 'left' | 'right';

/** The default anatomy's entries of the maps, without what each build measures. */
export type Networks17Entry = Pick<
  Networks17,
  'id' | 'label' | 'networks' | 'colors' | 'citation' | 'parcellation' | 'pairing'
>;
export type LanguageEntry = Pick<
  LanguageNetwork,
  'label' | 'source' | 'dataset' | 'citations' | 'license' | 'people' | 'levels' | 'display'
>;
export type BodyEntry = Pick<
  BodyMap,
  'label' | 'source' | 'citations' | 'license' | 'parts' | 'people' | 'floor'
>;

export const NETWORKS_17_FILE = 'networks-17.json';
export const LANGUAGE_VOLUME = 'language-network.volume';
export const networks17Field = (atlas: string): string => `networks-17-${atlas}.field`;
export const languageField = (atlas: string): string => `language-${atlas}.field`;
export const bodyField = (atlas: string): string => `body-map-${atlas}.field`;

/** The shares of the group the language record counts cortex at or above. */
const SHARE_FLOORS = ['0.1', '0.25', '0.5'] as const;

/**
 * A Schaefer parcel's Yeo 17-network, numbered from 1 in the published order; 0 for a record without
 * a 17-network name, the medial wall. `17Networks_LH_DefaultA_PFCd_1` names its network third.
 */
export function network17Of(
  { source_17_network_name: name }: Pick<Region, 'source_17_network_name'>,
  networks: readonly string[],
): number {
  if (name === undefined) return 0;
  const fields = name.split('_');
  const n = fields[0] === '17Networks' ? networks.indexOf(fields[2]!) : -1;
  if (n < 0) throw new Error(`${name}: unknown Yeo 17-network`);
  return n + 1;
}

/** The assigned vertices among `vertices` by network, most first, ties in the published order. */
export function networkCounts(
  field: Uint8Array,
  vertices: Iterable<number>,
  networks: readonly string[],
): [network: string, vertices: number][] {
  const counts = new Uint32Array(networks.length + 1);
  for (const vertex of vertices) counts[field[vertex]!]!++;
  return networks
    .map((network, n): [string, number] => [network, counts[n + 1]!])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
}

/** A third of each triangle's area at each of its corners, midway between the white and pial surfaces. */
export function midThicknessAreas(
  white: Float32Array,
  pial: Float32Array,
  faces: Uint32Array,
): Float64Array {
  const areas = new Float64Array(white.length / 3);
  const mid = (vertex: number, k: number) => (white[vertex * 3 + k]! + pial[vertex * 3 + k]!) / 2;
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
    const [ux, uy, uz] = [0, 1, 2].map((k) => mid(b, k) - mid(a, k)) as [number, number, number];
    const [vx, vy, vz] = [0, 1, 2].map((k) => mid(c, k) - mid(a, k)) as [number, number, number];
    const third = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 6;
    areas[a]! += third;
    areas[b]! += third;
    areas[c]! += third;
  }
  return areas;
}

/** One hemisphere's language bytes, vertex areas and cortex (non-zero), a value per vertex each. */
interface LanguageHemisphere {
  bytes: Uint8Array;
  area: Float64Array;
  cortex: ArrayLike<number>;
}

/**
 * The language record's figures: the share of each hemisphere's cortex area at or above each floor,
 * its maximum, and the left hemisphere's part of the value summed over cortex area.
 */
export function languageSummary(
  hemispheres: Record<Side, LanguageHemisphere>,
  levels: number,
  lesioned = false,
): Pick<LanguageNetwork, 'hemispheres' | 'left_share'> {
  const rounded = (value: number) => +value.toFixed(3);
  const measure = (side: Side) => {
    const { bytes, area, cortex } = hemispheres[side];
    if (area.length !== bytes.length || cortex.length !== bytes.length)
      throw new Error(`The ${side} language map, areas and cortex differ in their vertices`);
    const above = SHARE_FLOORS.map(() => 0);
    let [total, mass, maximum] = [0, 0, 0];
    for (let v = 0; v < bytes.length; v++) {
      if (!cortex[v]) continue;
      const value = bytes[v]! / levels;
      total += area[v]!;
      mass += value * area[v]!;
      maximum = Math.max(maximum, value);
      SHARE_FLOORS.forEach((floor, f) => value >= +floor && (above[f]! += area[v]!));
    }
    return {
      mass,
      record: {
        share_at_least: Object.fromEntries(
          SHARE_FLOORS.map((floor, f) => [floor, rounded(above[f]! / total)]),
        ) as Record<(typeof SHARE_FLOORS)[number], number>,
        maximum: rounded(maximum),
      },
    };
  };
  const [left, right] = [measure('left'), measure('right')];
  return {
    hemispheres: { left: left.record, right: right.record },
    left_share: lesioned ? null : rounded(left.mass / (left.mass + right.mass)),
  };
}

/**
 * One hemisphere's central strip, non-zero at its vertices: the cortex vertices whose Destrieux label
 * is one of the strip's, found by name among the default anatomy's records.
 */
export function centralStrip(
  regions: readonly Region[],
  side: Side,
  strip: readonly string[],
  destrieux: Int16Array,
  cortex: ArrayLike<number>,
): Uint8Array {
  const labels = new Set(
    regions
      .filter(
        ({ atlas, hemisphere, source_name: name }) =>
          atlas === 'destrieux' && hemisphere === side && strip.includes(name!),
      )
      .map(({ source_label_id: label }) => label!),
  );
  if (labels.size !== strip.length)
    throw new Error(`Destrieux lacks a label of the central strip on the ${side}`);
  return Uint8Array.from(destrieux, (label, vertex) => +(cortex[vertex]! && labels.has(label)));
}

/**
 * Each vertex's body-map code: on the strip, the part its fsaverage byte names in its low two bits;
 * 0 off it.
 */
export function bodyCodes(bytes: Uint8Array, strip: ArrayLike<number>): Uint8Array {
  if (strip.length !== bytes.length)
    throw new Error('The body map and the strip differ in their vertices');
  return bytes.map((byte, vertex) => (strip[vertex] ? byte & 3 : 0));
}

/** One hemisphere's fsaverage body bytes, vertex areas, cortex and strip (non-zero), a value per vertex each. */
interface BodyHemisphere {
  bytes: Uint8Array;
  area: Float64Array;
  cortex: ArrayLike<number>;
  strip: ArrayLike<number>;
}

/**
 * A hemisphere's body-map figures: its strip's area, the share of it a part wins, each part's area
 * on it, and the share of each part's cortex above the floor that lies off it.
 */
export function bodySummary(
  { bytes, area, cortex, strip }: BodyHemisphere,
  parts: BodyMap['parts'],
  lesioned = false,
): Omit<BodyMapHemisphere, 'moves'> {
  if ([area.length, cortex.length, strip.length].some((length) => length !== bytes.length))
    throw new Error('The body map, areas, cortex and strip differ in their vertices');
  // By code: the area a part wins on the strip, and its area above the floor on and off the strip.
  const won = new Float64Array(4);
  const above = new Float64Array(4);
  const off = new Float64Array(4);
  let total = 0;
  for (let v = 0; v < bytes.length; v++) {
    if (strip[v]) {
      total += area[v]!;
      won[bytes[v]! & 3]! += area[v]!;
    }
    if (!cortex[v]) continue;
    for (const { code } of parts) {
      if (!((bytes[v]! >> (1 + code)) & 1)) continue;
      above[code]! += area[v]!;
      if (!strip[v]) off[code]! += area[v]!;
    }
  }
  for (const { code, id } of parts)
    if (!won[code] && !lesioned) throw new Error(`No ${id} territory`);
  const each = <Value>(value: (code: number) => Value) =>
    Object.fromEntries(parts.map(({ code, id }) => [id, value(code)])) as Record<
      BodyMap['parts'][number]['id'],
      Value
    >;
  return {
    strip_mm2: +total.toFixed(1),
    assigned_share: total ? +((total - won[0]!) / total).toFixed(3) : null,
    area_mm2: each((code) => +won[code]!.toFixed(1)),
    off_strip_share: each((code) => (above[code] ? +(off[code]! / above[code]!).toFixed(3) : null)),
  };
}
