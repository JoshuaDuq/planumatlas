/** A circuit landmark of another atlas, the share of it a region holds, and the share of the region in it. */
export type LandmarkOverlap = readonly [landmark: string, held: number, within: number];
/** A Destrieux region with mapped deficits, and the share of a region of another atlas inside it. */
export type EvidenceOverlap = readonly [region: string, share: number];

/**
 * What a cortical region reaches through another atlas, as the build derives it for one brain from its
 * published atlas comparisons (build/region-overlaps.ts). Shares are of whole pial areas.
 */
export interface RegionOverlaps {
  landmarks: Readonly<Record<string, readonly LandmarkOverlap[]>>;
  /** Largest share first. */
  evidence: Readonly<Record<string, readonly EvidenceOverlap[]>>;
}

/** Where the site serves a brain's overlaps, beside the page. */
export const regionOverlapsFile = (anatomy: string) => `region-overlaps/${anatomy}.json`;
