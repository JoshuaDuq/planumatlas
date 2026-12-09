import { describe, expect, it } from 'vitest';
import { partnersOf, type FunctionalConnectivity } from '../catalog/functional-connectivity.ts';
import type { NeurosynthTerms } from '../catalog/neuropsych-domains.ts';
import type { StimulationFtract } from '../catalog/stimulation-ftract.ts';
import { scanConnectivity, scanFtract, scanTables, scanTerms, type GroupTables } from './tables.ts';

const drawnOf = (ids: string[]) => (id: string) => ids.includes(id);

describe('scanConnectivity', () => {
  // Four areas; pair (i, j) holds 10·i + j.
  const published = {
    atlases: {
      julich: { regions: ['a', 'b', 'c', 'd'], r: [1, 2, 3, 12, 13, 23] },
      other: { regions: ['x', 'y'], r: [5] },
    },
  } as unknown as FunctionalConnectivity;

  it('keeps each remaining pair’s value where an area between them is gone', () => {
    const carried = scanConnectivity(published, drawnOf(['a', 'c', 'd', 'x']));
    expect(carried.atlases['julich']).toEqual({ regions: ['a', 'c', 'd'], r: [2, 3, 23] });
    expect(partnersOf(carried, 'c')).toEqual([
      { region: 'd', r: 0.23 },
      { region: 'a', r: 0.02 },
    ]);
  });

  it('drops an atlas with fewer than two of its areas', () => {
    const carried = scanConnectivity(published, drawnOf(['a', 'c', 'd', 'x']));
    expect(Object.keys(carried.atlases)).toEqual(['julich']);
  });
});

describe('scanFtract', () => {
  const parcel = (name: string, region: string | null) => ({
    name,
    hemisphere: 'left' as const,
    region,
    area: region && name,
  });
  const published = {
    parcels: [
      parcel('A', 'julich:left:1'),
      parcel('B', 'julich:left:2'),
      parcel('C', 'julich:left:3'),
    ],
    // The distances are another brain's.
    delays: [
      [0, 1, 20, 4, 99],
      [0, 0, 12, 3, null],
      [1, 2, 30, 5, 77],
    ],
  } as unknown as StimulationFtract;
  const regions = new Map<string, { atlas: string; centroid_ras_mm?: [number, number, number] }>([
    ['julich:left:1', { atlas: 'julich', centroid_ras_mm: [0, 0, 0] }],
    ['julich:left:2', { atlas: 'julich', centroid_ras_mm: [3, 4, 0.2] }],
  ]);

  it('measures each delay’s distance between the scan’s own centroids, and none within an area', () => {
    const { delays } = scanFtract(published, regions);
    expect(delays[0]).toEqual([0, 1, 20, 4, 5]);
    expect(delays[1]).toEqual([0, 0, 12, 3, null]);
  });

  it('gives a parcel whose area the scan lacks no region, and its delays no distance', () => {
    const { parcels, delays } = scanFtract(published, regions);
    expect(parcels[2]).toEqual({ name: 'C', hemisphere: 'left', region: null, area: null });
    expect(parcels[1]!.region).toBe('julich:left:2');
    expect(delays[2]).toEqual([1, 2, 30, 5, null]);
  });

  it('fails on a placed area without a centroid', () => {
    const unplaced = new Map([...regions, ['julich:left:3', { atlas: 'julich' }]]);
    expect(() => scanFtract(published, unplaced)).toThrow('julich:left:3 has no centroid');
  });
});

describe('scanTerms', () => {
  const published = {
    regions: ['s', 'a', 'b', 'c'],
    terms: [
      [
        'pain',
        500,
        'function',
        [
          [1, 4.5],
          [3, 3.2],
        ],
      ],
      ['music', 90, 'function', [[2, 6]]],
    ],
    neurosynth_org_missing: ['music'],
    atlases: {
      julich: { regions: ['j1', 'j2'], terms: { pain: [[1, 3.5]], music: [[0, 4]] } },
      schaefer: { regions: ['p1'], terms: { pain: [], music: [] } },
    },
    shares: {
      desikan: {
        regions: ['d1', 'd2'],
        terms: {
          pain: [
            [0, 0.4, 3.1],
            [1, 0.6, 5],
          ],
          music: [],
        },
      },
    },
  } as unknown as NeurosynthTerms;
  const carried = scanTerms(published, drawnOf(['a', 'c', 'j2', 'd2']), {
    region_atlases: ['julich'],
    share_atlases: ['desikan'],
  });

  it('counts each row’s region again among the regions the scan draws', () => {
    expect(carried.regions).toEqual(['a', 'c']);
    expect(carried.terms).toEqual([
      [
        'pain',
        500,
        'function',
        [
          [0, 4.5],
          [1, 3.2],
        ],
      ],
    ]);
    expect(carried.atlases['julich']).toEqual({ regions: ['j2'], terms: { pain: [[0, 3.5]] } });
    expect(carried.shares['desikan']).toEqual({ regions: ['d2'], terms: { pain: [[0, 0.6, 5]] } });
  });

  it('leaves out a term that reaches no region of the scan, and the atlases its domains dropped', () => {
    expect(carried.terms.map(([term]) => term)).toEqual(['pain']);
    expect(carried.neurosynth_org_missing).toEqual([]);
    expect(Object.keys(carried.atlases)).toEqual(['julich']);
  });
});

describe('scanTables', () => {
  const entry = { file: 'table.json' };
  const tables = {
    cab_np: { entry, data: { atlas: 'hcp-mmp', regions: { 'hcp-mmp:left:1': 'Visual1' } } },
    functional_regions: {
      entry,
      data: { regions: { named: {}, sections: { 'hcp-mmp:left:1': 'section-1' } } },
    },
    neurosynth_terms: {
      entry,
      data: {
        atlas: 'hcp-mmp',
        regions: [],
        terms: [],
        neurosynth_org_missing: [],
        atlases: {},
        shares: {},
      },
    },
    receptor_fingerprints: { entry, data: { regions: { 'aseg:left:12': ['Pu'] } } },
    stimulation_responses: {
      entry,
      data: { regions: { 'aseg:left:10': { labels: ['antTH'], basis: 'name' } } },
    },
    stimulation_ftract: {
      entry,
      data: {
        parcels: [{ name: 'A', hemisphere: 'left', region: 'julich:left:1', area: 'A' }],
        delays: [],
      },
    },
    functional_connectivity: {
      entry,
      data: { atlases: { julich: { regions: ['julich:left:1', 'julich:left:2'], r: [40] } } },
    },
    network_matrix: { entry, data: { id: 'network-matrix' } },
    cortical_layers: {
      entry,
      data: {
        regions: { 'desikan:left:11': [1, 2, 3, 4, 5, 6] },
        cells: { datasets: [], regions: {} },
      },
    },
  } as unknown as GroupTables;
  const domains = { region_atlases: [], share_atlases: [] };
  const regionsOf = (ids: string[]) =>
    new Map(ids.map((id) => [id, { atlas: id.slice(0, id.indexOf(':')) }]));

  it('leaves out each table none of whose regions the scan draws', () => {
    const carried = scanTables(
      tables,
      regionsOf(['aseg:left:10', 'desikan:left:11']),
      domains,
      false,
    );
    expect(Object.keys(carried)).toEqual(['stimulation_responses', 'cortical_layers']);
  });

  it('carries the term search with its atlas, and the network matrix with Yeo’s networks', () => {
    const scan = regionsOf(['hcp-mmp:left:1']);
    expect(Object.keys(scanTables(tables, scan, domains, false))).toEqual([
      'cab_np',
      'functional_regions',
      'neurosynth_terms',
    ]);
    expect(scanTables(tables, scan, domains, true).network_matrix).toBe(tables.network_matrix);
  });
});
