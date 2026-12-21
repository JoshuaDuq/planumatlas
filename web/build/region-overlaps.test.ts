import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  overlapsFrom,
  readOverlaps,
  regionOverlaps,
  type OverlapSources,
} from './region-overlaps.ts';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const json = <T>(path: string) =>
  JSON.parse(readFileSync(resolve(repositoryRoot, path), 'utf8')) as T;

const region = (id: string, kind: 'cortex' | 'non-region' = 'cortex') => ({
  id,
  kind,
  atlas: id.split(':')[0]!,
});
/** One comparison in which every region measures 1000 mm² unless `totals` says otherwise. */
function derive(
  pairs: [string, string, number][],
  { totals = {}, ...extra }: Partial<OverlapSources> & { totals?: Record<string, number> } = {},
) {
  const ids = [...new Set(pairs.flatMap(([a, b]) => [a, b]))];
  return overlapsFrom({
    regions: ids.map((id) => region(id)),
    comparisons: [
      {
        totals: { ...Object.fromEntries(ids.map((id) => [id, 1000])), ...totals },
        pairs: pairs.map(([a, b, area_mm2]) => ({ region_ids: [a, b], area_mm2, mesh_id: '' })),
      },
    ],
    landmarks: new Set(),
    evidence: new Set(),
    ...extra,
  });
}

describe('the landmarks a region reaches', () => {
  it('are those it holds 30% of or half lies in, each with both shares, in either order of the pair', () => {
    const { landmarks } = derive(
      [
        ['destrieux:left:1', 'hcp-mmp:left:8', 300],
        ['destrieux:left:2', 'hcp-mmp:left:8', 299],
        ['destrieux:left:3', 'hcp-mmp:left:8', 100],
        ['destrieux:left:4', 'hcp-mmp:left:8', 99],
        ['hcp-mmp:left:8', 'schaefer:left:5', 450],
      ],
      {
        totals: { 'destrieux:left:3': 200, 'destrieux:left:4': 200 },
        landmarks: new Set(['hcp-mmp:left:8']),
      },
    );
    expect(landmarks).toEqual({
      'destrieux:left:1': [['hcp-mmp:left:8', 0.3, 0.3]],
      'destrieux:left:3': [['hcp-mmp:left:8', 0.1, 0.5]],
      'schaefer:left:5': [['hcp-mmp:left:8', 0.45, 0.45]],
    });
  });
});

describe('the evidence a region reaches', () => {
  const evidence = new Set(['destrieux:left:1', 'destrieux:left:2', 'hcp-mmp:left:9']);

  it('is the Destrieux regions with deficits that hold a tenth of it, largest share first', () => {
    const { evidence: found } = derive(
      [
        ['destrieux:left:1', 'hcp-mmp:left:8', 100],
        ['destrieux:left:2', 'hcp-mmp:left:8', 500],
        ['destrieux:left:3', 'hcp-mmp:left:8', 400],
        ['destrieux:left:1', 'hcp-mmp:left:7', 99],
        // Of the region's own area, not of the Destrieux region's.
        ['destrieux:left:1', 'hcp-mmp:left:6', 500],
      ],
      { totals: { 'hcp-mmp:left:6': 10_000 }, evidence },
    );
    expect(found).toEqual({
      'hcp-mmp:left:8': [
        ['destrieux:left:2', 0.5],
        ['destrieux:left:1', 0.1],
      ],
    });
  });

  it('is never of another atlas, whatever the pair', () => {
    expect(derive([['hcp-mmp:left:9', 'julich:left:4', 900]], { evidence }).evidence).toEqual({});
  });
});

it('unlabelled cortex and the medial wall neither reach nor are reached', () => {
  const pairs: [string, string, number][] = [
    ['destrieux:left:-1', 'hcp-mmp:left:8', 900],
    ['destrieux:left:1', 'hcp-mmp:left:0', 900],
  ];
  expect(
    derive(pairs, {
      regions: [
        region('destrieux:left:-1', 'non-region'),
        region('hcp-mmp:left:8'),
        region('destrieux:left:1'),
        region('hcp-mmp:left:0', 'non-region'),
      ],
      landmarks: new Set(['hcp-mmp:left:8']),
      evidence: new Set(['destrieux:left:1', 'destrieux:left:-1']),
    }),
  ).toEqual({ landmarks: {}, evidence: {} });
});

describe('the published brains', () => {
  const { anatomies } = json<{ anatomies: { id: string }[] }>('public/models/anatomies.json');
  const declaring = anatomies
    .map(({ id }) => id)
    .filter(
      (id) =>
        json<{ atlas_comparisons?: unknown[] }>(`public/models/${id}/manifest.json`)
          .atlas_comparisons?.length,
    );

  it('the Destrieux precentral gyrus reaches area 4, and area 4 the evidence on that gyrus', () => {
    const { landmarks, evidence } = readOverlaps('cdmd')!;
    expect(landmarks['destrieux:left:29']).toContainEqual(['hcp-mmp:left:8', 0.316, 0.206]);
    expect(evidence['hcp-mmp:left:8']![0]).toEqual(['destrieux:left:29', 0.316]);
  });

  it('each that declares comparisons has its file, beside the page', () => {
    const emitFile = vi.fn();
    (regionOverlaps().generateBundle as unknown as (this: unknown) => void).call({ emitFile });
    expect(declaring).toContain('cdmd');
    expect(emitFile.mock.calls.map(([file]) => file.fileName)).toEqual(
      declaring.map((id) => `region-overlaps/${id}.json`),
    );
    expect(JSON.parse(emitFile.mock.calls[0]![0].source)).toEqual(readOverlaps(declaring[0]!));
  });

  it('the development server serves the same file at the same address', () => {
    const served = new Map<string, (...args: unknown[]) => void>();
    const server = {
      middlewares: {
        use: (path: string, handler: (...args: unknown[]) => void) => served.set(path, handler),
      },
    };
    (regionOverlaps().configureServer as unknown as (value: unknown) => void)(server);
    const [address, handler] = [...served].find(([path]) =>
      path.endsWith('/region-overlaps/cdmd.json'),
    )!;
    expect(address.startsWith('/')).toBe(true);
    const response = { setHeader: vi.fn(), end: vi.fn() };
    const next = vi.fn();
    handler({}, response, next);
    expect(JSON.parse(response.end.mock.calls[0]![0])).toEqual(readOverlaps('cdmd'));
    expect(next).not.toHaveBeenCalled();
  });
});
