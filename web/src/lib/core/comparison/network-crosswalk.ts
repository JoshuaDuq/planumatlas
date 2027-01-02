import type { Language, Manifest, Region } from '../../types/index.ts';
import {
  cabNpName,
  network17Name,
  networkName,
  validateCabNp,
  type CabNpPartition,
} from '../catalog/networks.ts';
import type { Networks17Shares } from '../catalog/networks-17.ts';
import { readoutOf } from '../coordinates/readout.ts';
import { encodeCsv } from '../csv.ts';
import { comparisonDeclaration, createComparisonCatalog, type ComparisonData } from './catalog.ts';
import { DICE_SOURCE } from './match.ts';

export const partitions = ['yeo7', 'yeo17', 'cab'] as const;
export type Partition = (typeof partitions)[number];
export const maps = { yeo7: 'Yeo 7', yeo17: 'Yeo 17', cab: 'CAB-NP' };
export type Side = 'left' | 'right' | 'both';
export const outside = 'unassigned';
/** The map a painted one is first compared with: the independently derived one. Yeo 17 refines
 * Yeo 7's parcels, so that pair would mostly show the one inside the other. */
export const partnerOf = (painted: Partition): Partition => (painted === 'cab' ? 'yeo7' : 'cab');

export const pairFiles = (manifest: Manifest) =>
  comparisonDeclaration(manifest, ['hcp-mmp', 'schaefer']);

export function networkLabel(map: Partition, key: string, lang: Language) {
  if (key === outside) return lang === 'fr' ? 'Sans attribution' : 'Unassigned';
  if (map === 'cab') return cabNpName(key, lang);
  return map === 'yeo17' ? (network17Name(key, lang) ?? key) : networkName(key, lang);
}

export interface Part {
  region: Region;
  key: string;
}
export interface Patch {
  area: number;
  a: Part;
  b: Part;
}
type Index = Record<Partition, Map<string, Part>>;

function whole(
  region: Region,
  shares: Region['networks'],
  source: string | undefined,
  keys: readonly string[],
) {
  const unit = shares?.[0];
  if (
    !unit ||
    shares?.length !== 1 ||
    unit.fraction !== 1 ||
    !keys.includes(unit.network) ||
    source?.split('_')[2] !== unit.network ||
    source?.split('_')[1] !== (region.hemisphere === 'left' ? 'LH' : 'RH')
  )
    throw new Error('Ambiguous Schaefer network assignment.');
  return unit.network;
}

/** Read one checked pial partition, retaining each atlas's non-region in the margins.
 * The per-vertex fractions of HCP areas never enter the calculation. */
export function networkIndex(
  manifest: Manifest,
  source: unknown,
  cab: CabNpPartition,
  shares: Networks17Shares,
) {
  const data = source as ComparisonData;
  const file = pairFiles(manifest);
  if (!file || data.atlases.join(',') !== 'hcp-mmp,schaefer')
    throw new Error('Wrong pial comparison.');
  createComparisonCatalog(data, manifest);
  const areas = new Map(manifest.regions.map((r) => [r.id, r]));
  validateCabNp(cab, areas);
  if (cab.atlas !== 'hcp-mmp' || !manifest.networks_17) throw new Error('Wrong cortical atlas.');
  const keys: Record<Partition, string[]> = {
    yeo7: manifest.networks?.networks as string[],
    yeo17: manifest.networks_17.networks,
    cab: cab.networks,
  };
  const index: Index = { yeo7: new Map(), yeo17: new Map(), cab: new Map() };
  for (const id of Object.keys(data.totals)) {
    const region = areas.get(id)!;
    const unlabelled = region.kind === 'non-region';
    if (region.atlas === 'schaefer') {
      const seven = unlabelled
        ? outside
        : whole(region, region.networks, region.source_name, keys.yeo7);
      const seventeen = unlabelled
        ? outside
        : whole(region, shares.get(id), region.source_17_network_name, keys.yeo17);
      index.yeo7.set(id, { region, key: seven });
      index.yeo17.set(id, { region, key: seventeen });
    } else {
      const key = unlabelled ? outside : cab.regions[id];
      if (!key) throw new Error('Missing CAB-NP assignment.');
      index.cab.set(id, { region, key });
    }
  }
  for (const map of partitions) {
    const list = keys[map];
    if (
      new Set(list).size !== { yeo7: 7, yeo17: 17, cab: 12 }[map] ||
      list.includes(outside) ||
      new Set(list).size !== list.length
    )
      throw new Error('Incomplete network key.');
    for (const side of ['left', 'right']) {
      const entries = [...index[map].values()].filter((p) => p.region.hemisphere === side);
      if (
        entries.length !== (map === 'cab' ? 181 : 201) ||
        entries.filter((p) => p.key === outside).length !== 1
      )
        throw new Error('Incomplete cortical parcellation.');
    }
  }
  return { index, keys, data, file };
}
export type NetworkIndex = ReturnType<typeof networkIndex>;

/** Use both exact assignments when the selected parcel has them. A partial
 * share in another atlas is never treated as a whole assignment to map B. */
export interface NetworkCell {
  a: string;
  b: string;
  totalA: number;
  totalB: number;
  area: number;
  shareA: number | null;
  shareB: number | null;
  dice: number | null;
  patches: Patch[];
}

/** The two Yeo orderings use exactly the same Schaefer parcels. Against CAB-NP
 * split each parcel once by the HCP annotation, including its uncovered area. */
export function crosswalk(input: NetworkIndex, from: Partition, to: Partition, side: Side) {
  if (from === to) throw new Error('Choose two different maps.');
  const { data, index, keys } = input;
  const rows = [...keys[from], outside];
  const columns = [...keys[to], outside];
  const table = new Map(
    rows.map((a) => [
      a,
      new Map(
        columns.map((b) => [
          b,
          {
            a,
            b,
            totalA: 0,
            totalB: 0,
            area: 0,
            shareA: null,
            shareB: null,
            dice: null,
            patches: [],
          } as NetworkCell,
        ]),
      ),
    ]),
  );
  function add(aId: string, bId: string, area: number) {
    const a = index[from].get(aId)!,
      b = index[to].get(bId)!;
    if (side !== 'both' && a.region.hemisphere !== side) return;
    const cell = table.get(a.key)!.get(b.key)!;
    cell.area += area;
    cell.patches.push({ a, b, area });
  }
  if (from === 'cab' || to === 'cab') {
    for (const pair of data.pairs) {
      const [hcp, schaefer] = pair.region_ids;
      if (from === 'cab') add(hcp!, schaefer!, pair.area_mm2);
      else add(schaefer!, hcp!, pair.area_mm2);
    }
  } else for (const id of index.yeo7.keys()) add(id, id, data.totals[id]!);
  const cells = [...table.values()].flatMap((row) => [...row.values()]);
  const sumsA = new Map<string, number>(),
    sumsB = new Map<string, number>();
  for (const c of cells) {
    sumsA.set(c.a, (sumsA.get(c.a) ?? 0) + c.area);
    sumsB.set(c.b, (sumsB.get(c.b) ?? 0) + c.area);
  }
  for (const c of cells) {
    c.totalA = sumsA.get(c.a)!;
    c.totalB = sumsB.get(c.b)!;
    c.shareA = c.totalA ? c.area / c.totalA : null;
    c.shareB = c.totalB ? c.area / c.totalB : null;
    c.dice =
      c.a !== outside && c.b !== outside && c.totalA && c.totalB
        ? (2 * c.area) / (c.totalA + c.totalB)
        : null;
    c.patches.sort((x, y) => y.area - x.area);
  }
  return { rows, columns, cells, from, to, side };
}

export type Crosswalk = ReturnType<typeof crosswalk>;
export function rankedRow(matrix: Crosswalk, key: string, order: 'area' | 'dice') {
  return matrix.cells
    .filter((c) => c.a === key)
    .sort((x, y) => (order === 'dice' ? (y.dice ?? -1) - (x.dice ?? -1) : 0) || y.area - x.area);
}

export function networkSources(m: Manifest) {
  return [
    m.anatomy.individual ? m.anatomy.source_url! : 'https://doi.org/10.1016/S1053-8119(09)70884-5',
    m.networks_17!.citation,
    m.networks_17!.parcellation.citation,
    m.atlases.find((a) => a.id === 'hcp-mmp')!.citation,
    String(m.cab_np!.citation),
    DICE_SOURCE,
  ];
}

/** All cells, including zero cells and both unassigned margins. No parcel assignment file. */
export function networkCsv(m: Manifest, matrix: Crosswalk, credit: string) {
  const file = pairFiles(m)!;
  const citations = networkSources(m).join(' ');
  const cab = matrix.from === 'cab' || matrix.to === 'cab';
  const drawnScale = readoutOf(m.coordinate_spaces).scale;
  return encodeCsv(
    matrix.cells.map((c) => ({
      anatomy: m.anatomy.id,
      hemisphere: matrix.side,
      map_a: maps[matrix.from],
      network_a: c.a,
      map_b: maps[matrix.to],
      network_b: c.b,
      pial_a_mm2: c.totalA,
      pial_b_mm2: c.totalB,
      shared_mm2: c.area,
      fraction_a: c.shareA ?? '',
      fraction_b: c.shareB ?? '',
      dice: c.dice ?? '',
      method: 'barycentric-vertex-cells',
      area_file: file.file,
      sha256: file.sha256,
      assignments: ['manifest.json', m.networks_17!.file, ...(cab ? [m.cab_np!.file] : [])].join(
        ' ',
      ),
      references: citations,
      cab_terms: cab ? String(m.cab_np!.license) : '',
      cab_license_file: cab ? String(m.cab_np!.license_file) : '',
      hcp_acknowledgement: credit,
      drawn_scale: drawnScale,
    })),
  );
}
