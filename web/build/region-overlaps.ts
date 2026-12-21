import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { parse } from 'yaml';
import type { ComparisonData } from '../src/lib/core/comparison/catalog.ts';
import {
  regionOverlapsFile,
  type EvidenceOverlap,
  type LandmarkOverlap,
  type RegionOverlaps,
} from '../src/lib/core/catalog/region-overlaps.ts';
import type { AuthoredStep } from '../src/lib/core/learning/catalog.ts';
import type { Region } from '../src/lib/types/index.ts';
import { ASSET_BASE } from './site.ts';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));

/**
 * A region reaches a landmark when it holds a substantial part of it. An area is often split between a
 * gyrus and its sulci (area 4 between the paracentral lobule, the precentral gyrus and the central
 * sulcus, about a third each), so asking for half would leave such a landmark with no region.
 */
export const MIN_LANDMARK_HELD = 0.3;
/** Or when most of the region lies in it, as a small parcel inside a large landmark does. */
export const MIN_WITHIN_LANDMARK = 0.5;
/** Below a tenth of a region, an overlap can be the misfit of two atlases' borders alone. */
export const MIN_EVIDENCE_SHARE = 0.1;
/** The atlas every cortical deficit finding is mapped on. */
const EVIDENCE_ATLAS = 'destrieux';

/** What one brain's overlaps are derived from. */
export interface OverlapSources {
  regions: readonly Pick<Region, 'id' | 'atlas' | 'kind'>[];
  comparisons: readonly Pick<ComparisonData, 'totals' | 'pairs'>[];
  /** The regions of the circuits' landmarks. */
  landmarks: ReadonlySet<string>;
  /** The regions with a deficit mapped on them. */
  evidence: ReadonlySet<string>;
}

const rounded = (share: number) => Number(share.toFixed(3));

/** The overlaps past the floors, between regions alone: unlabelled cortex and the medial wall are none. */
export function overlapsFrom({
  regions,
  comparisons,
  landmarks,
  evidence,
}: OverlapSources): RegionOverlaps {
  const cortex = new Map(
    regions.filter(({ kind }) => kind === 'cortex').map(({ id, atlas }) => [id, atlas]),
  );
  const reached: Record<string, LandmarkOverlap[]> = {};
  const mapped: Record<string, EvidenceOverlap[]> = {};
  for (const { totals, pairs } of comparisons) {
    for (const { region_ids, area_mm2 } of pairs) {
      const [first, second] = region_ids as [string, string];
      if (!cortex.has(first) || !cortex.has(second)) continue;
      for (const [region, other] of [
        [first, second],
        [second, first],
      ] as const) {
        const within = area_mm2 / totals[region]!;
        const held = area_mm2 / totals[other]!;
        if (landmarks.has(other) && (held >= MIN_LANDMARK_HELD || within >= MIN_WITHIN_LANDMARK)) {
          (reached[region] ??= []).push([other, rounded(held), rounded(within)]);
        }
        if (
          evidence.has(other) &&
          cortex.get(other) === EVIDENCE_ATLAS &&
          within >= MIN_EVIDENCE_SHARE
        ) {
          (mapped[region] ??= []).push([other, rounded(within)]);
        }
      }
    }
  }
  for (const list of Object.values(mapped)) list.sort((a, b) => b[1] - a[1]);
  return { landmarks: reached, evidence: mapped };
}

/** One brain's overlaps from the repository's own files; null when it declares no comparison. */
export function readOverlaps(anatomy: string, root = repositoryRoot): RegionOverlaps | null {
  const text = (path: string) => readFileSync(resolve(root, path), 'utf8');
  const directory = `public/models/${anatomy}`;
  const manifest = JSON.parse(text(`${directory}/manifest.json`)) as {
    regions: Region[];
    atlas_comparisons?: { file: string }[];
  };
  if (!manifest.atlas_comparisons?.length) return null;
  const { circuits } = parse(text('data/circuits.yaml')) as {
    circuits: { steps: AuthoredStep[] }[];
  };
  const { associations } = parse(text('data/neuropsychology.yaml')) as {
    associations: { mappings: { region: string }[] }[];
  };
  return overlapsFrom({
    regions: manifest.regions,
    comparisons: manifest.atlas_comparisons.map(
      ({ file }) => JSON.parse(text(`${directory}/${file}`)) as ComparisonData,
    ),
    landmarks: new Set(
      circuits.flatMap(({ steps }) =>
        steps.flatMap(({ region, alternatives = [] }) => [
          region,
          ...alternatives.flatMap((form) => form.region ?? []),
        ]),
      ),
    ),
    evidence: new Set(associations.flatMap(({ mappings }) => mappings.map(({ region }) => region))),
  });
}

const publishedAnatomies = () =>
  (
    JSON.parse(readFileSync(resolve(repositoryRoot, 'public/models/anatomies.json'), 'utf8')) as {
      anatomies: { id: string }[];
    }
  ).anatomies.map(({ id }) => id);

/**
 * Writes one overlap file for each published brain that declares atlas comparisons. The development
 * server derives a brain's afresh at each request, so an edited landmark or finding shows on reload.
 */
export function regionOverlaps(): Plugin {
  return {
    name: 'region-overlaps',
    configureServer(server) {
      for (const anatomy of publishedAnatomies()) {
        server.middlewares.use(
          `${ASSET_BASE}${regionOverlapsFile(anatomy)}`,
          (_request, response, next) => {
            const overlaps = readOverlaps(anatomy);
            if (!overlaps) return next();
            response.setHeader('Content-Type', 'application/json');
            response.end(JSON.stringify(overlaps));
          },
        );
      }
    },
    generateBundle() {
      for (const anatomy of publishedAnatomies()) {
        const overlaps = readOverlaps(anatomy);
        if (!overlaps) continue;
        this.emitFile({
          type: 'asset',
          fileName: regionOverlapsFile(anatomy),
          source: JSON.stringify(overlaps),
        });
      }
    },
  };
}
