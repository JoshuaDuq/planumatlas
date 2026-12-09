// The default anatomy's group tables on the reader's scan. Each is keyed by region id and is the
// same on every published anatomy, so a scan's region takes its row by id. Only F-TRACT's distance
// between two areas is a brain's own, and is measured again on the scan.
import type { Region } from '../../types/index.ts';
import type { CorticalLayers } from '../catalog/cortical-layers.ts';
import { pairAt, type FunctionalConnectivity } from '../catalog/functional-connectivity.ts';
import type { FunctionalRegions } from '../catalog/functional-regions.ts';
import type { NeurosynthTerms } from '../catalog/neuropsych-domains.ts';
import type { CabNpPartition } from '../catalog/networks.ts';
import type { ReceptorFingerprints } from '../catalog/receptor-fingerprints.ts';
import type { StimulationFtract } from '../catalog/stimulation-ftract.ts';
import type { StimulationResponses } from '../catalog/stimulation-responses.ts';

/** A published companion: its manifest entry and its file's contents. */
export interface Companion<T = Record<string, unknown>> {
  entry: Record<string, unknown> & { file: string };
  data: T;
}

export interface GroupTables {
  cab_np: Companion<CabNpPartition>;
  functional_regions: Companion<FunctionalRegions>;
  neurosynth_terms: Companion<NeurosynthTerms>;
  receptor_fingerprints: Companion<ReceptorFingerprints>;
  stimulation_responses: Companion<StimulationResponses>;
  stimulation_ftract: Companion<StimulationFtract>;
  functional_connectivity: Companion<FunctionalConnectivity>;
  network_matrix: Companion;
  cortical_layers: Companion<CorticalLayers>;
}

/** The manifest keys of the tables, in the order they are read. */
export const GROUP_TABLES = [
  'cab_np',
  'functional_regions',
  'neurosynth_terms',
  'receptor_fingerprints',
  'stimulation_responses',
  'stimulation_ftract',
  'functional_connectivity',
  'network_matrix',
  'cortical_layers',
] as const satisfies readonly (keyof GroupTables)[];

type Drawn = (id: string) => boolean;
type ScanRegions = ReadonlyMap<string, Pick<Region, 'atlas' | 'centroid_ras_mm'>>;

const rowsOf = <T>(table: Record<string, T>, drawn: Drawn): Record<string, T> =>
  Object.fromEntries(Object.entries(table).filter(([id]) => drawn(id)));
const some = (table: object) => Object.keys(table).length > 0;

/** A square table on the areas the scan draws: their rows and columns of the published triangle. */
export function scanConnectivity(
  published: FunctionalConnectivity,
  drawn: Drawn,
): FunctionalConnectivity {
  const atlases = Object.entries(published.atlases).flatMap(([atlas, table]) => {
    const n = table.regions.length;
    const kept = table.regions.flatMap((id, index) => (drawn(id) ? [index] : []));
    if (kept.length < 2) return [];
    const r = kept.flatMap((i, at) => kept.slice(at + 1).map((j) => table.r[pairAt(n, i, j)]!));
    return [[atlas, { ...table, regions: kept.map((index) => table.regions[index]!), r }]];
  });
  return { ...published, atlases: Object.fromEntries(atlases) };
}

/**
 * F-TRACT's parcels on the scan: one whose Julich-Brain area the scan lacks takes no region, and
 * each delay's distance is between the two areas' centroids in the scan, to 0.1 mm.
 */
export function scanFtract(published: StimulationFtract, regions: ScanRegions): StimulationFtract {
  const parcels = published.parcels.map((parcel) =>
    parcel.region !== null && regions.has(parcel.region)
      ? parcel
      : { ...parcel, region: null, area: null },
  );
  const centroid = (parcel: number) => {
    const id = parcels[parcel]!.region;
    if (id === null) return null;
    const placed = regions.get(id)!.centroid_ras_mm;
    if (!placed) throw new Error(`${id} has no centroid`);
    return placed;
  };
  return {
    ...published,
    parcels,
    delays: published.delays.map(([from, to, peak, mad]) => {
      const [a, b] = [centroid(from), centroid(to)];
      const apart = from !== to && a && b ? Math.hypot(...a.map((mm, k) => mm - b[k]!)) : null;
      return [from, to, peak, mad, apart === null ? null : Number(apart.toFixed(1))];
    }),
  };
}

type Sparse = [number, ...number[]];

/** A sparse table's regions the scan draws, and its rows with their indices counted again. */
function narrowed(ids: readonly string[], drawn: Drawn) {
  const moved = new Map<number, number>();
  ids.forEach((id, index) => drawn(id) && moved.set(index, moved.size));
  return {
    regions: ids.filter((_, index) => moved.has(index)),
    rows: <Row extends Sparse>(reached: Row[]) =>
      reached.flatMap(([index, ...values]) =>
        moved.has(index) ? [[moved.get(index)!, ...values] as Row] : [],
      ),
  };
}

/**
 * The term search on the scan's regions, with the tables of the atlases its domain partition kept.
 * A term that reaches no region of the scan is left out.
 */
export function scanTerms(
  published: NeurosynthTerms,
  drawn: Drawn,
  domains: { region_atlases: readonly string[]; share_atlases: readonly string[] },
): NeurosynthTerms {
  const base = narrowed(published.regions, drawn);
  const terms = published.terms
    .map(([term, studies, kind, reached]): NeurosynthTerms['terms'][number] => [
      term,
      studies,
      kind,
      base.rows(reached),
    ])
    .filter(([, , , reached]) => reached.length);
  const listed = new Set(terms.map(([term]) => term));
  const table = <Row extends Sparse>(from: { regions: string[]; terms: Record<string, Row[]> }) => {
    const { regions, rows } = narrowed(from.regions, drawn);
    return {
      regions,
      terms: Object.fromEntries(
        Object.entries(from.terms)
          .filter(([term]) => listed.has(term))
          .map(([term, reached]) => [term, rows(reached)]),
      ),
    };
  };
  return {
    ...published,
    regions: base.regions,
    terms,
    neurosynth_org_missing: published.neurosynth_org_missing.filter((term) => listed.has(term)),
    atlases: Object.fromEntries(
      domains.region_atlases.map((atlas) => [atlas, table(published.atlases[atlas]!)]),
    ),
    shares: Object.fromEntries(
      domains.share_atlases.map((atlas) => [atlas, table(published.shares[atlas]!)]),
    ),
  };
}

/**
 * The tables a scan carries, each on the regions it draws. A table none of whose regions the scan
 * draws is left out, as the term search is without its atlas and the network matrix without Yeo's
 * networks.
 */
export function scanTables(
  tables: GroupTables,
  regions: ScanRegions,
  domains: { region_atlases: readonly string[]; share_atlases: readonly string[] },
  networks: boolean,
): Partial<GroupTables> {
  const drawn: Drawn = (id) => regions.has(id);
  const atlases = new Set(Array.from(regions.values(), ({ atlas }) => atlas));
  const carried: Partial<GroupTables> = {};

  const cabNp = rowsOf(tables.cab_np.data.regions, drawn);
  if (some(cabNp)) {
    carried.cab_np = { ...tables.cab_np, data: { ...tables.cab_np.data, regions: cabNp } };
  }
  const functional = tables.functional_regions.data;
  const levels = Object.fromEntries(
    Object.entries(functional.regions).map(([level, table]) => [level, rowsOf(table, drawn)]),
  ) as FunctionalRegions['regions'];
  if (Object.values(levels).some(some)) {
    carried.functional_regions = {
      ...tables.functional_regions,
      data: { ...functional, regions: levels },
    };
  }
  if (atlases.has(tables.neurosynth_terms.data.atlas)) {
    carried.neurosynth_terms = {
      ...tables.neurosynth_terms,
      data: scanTerms(tables.neurosynth_terms.data, drawn, domains),
    };
  }
  const receptors = rowsOf(tables.receptor_fingerprints.data.regions, drawn);
  if (some(receptors)) {
    carried.receptor_fingerprints = {
      ...tables.receptor_fingerprints,
      data: { ...tables.receptor_fingerprints.data, regions: receptors },
    };
  }
  const stimulation = rowsOf(tables.stimulation_responses.data.regions, drawn);
  if (some(stimulation)) {
    carried.stimulation_responses = {
      ...tables.stimulation_responses,
      data: { ...tables.stimulation_responses.data, regions: stimulation },
    };
  }
  const ftract = scanFtract(tables.stimulation_ftract.data, regions);
  if (ftract.parcels.some(({ region }) => region !== null)) {
    carried.stimulation_ftract = { ...tables.stimulation_ftract, data: ftract };
  }
  const connectivity = scanConnectivity(tables.functional_connectivity.data, drawn);
  if (some(connectivity.atlases)) {
    carried.functional_connectivity = { ...tables.functional_connectivity, data: connectivity };
  }
  if (networks) carried.network_matrix = tables.network_matrix;
  const layers = tables.cortical_layers.data;
  const shares = rowsOf(layers.regions, drawn);
  if (some(shares)) {
    carried.cortical_layers = {
      ...tables.cortical_layers,
      data: {
        ...layers,
        regions: shares,
        cells: { ...layers.cells, regions: rowsOf(layers.cells.regions, drawn) },
      },
    };
  }
  return carried;
}
