// A scan atlas's region index at every vertex of its cortical envelopes: the `ribbon_labels` record
// loadRibbonSources cuts parcel solids from (engine/tissues/solid-assets.ts).
import { splitCortex, type Envelope, type ScanAtlas } from './anatomy.ts';
import { IN_LESION } from './lesion/cortex.ts';

type Side = 'left' | 'right';
const SIDES: readonly Side[] = ['left', 'right'];

export const ribbonLabelsFile = (atlas: string): string => `ribbon-${atlas}.labels`;

export interface ScanRibbonLabels {
  /** A region index per envelope vertex, left then right. */
  labels: Uint16Array<ArrayBuffer>;
  vertex_counts: Record<Side, number>;
  region_ids: string[];
}

const same = (a: Uint32Array, b: Uint32Array) =>
  a.length === b.length && a.every((value, n) => value === b[n]);

/**
 * Each envelope vertex's region, as an index into `region_ids`. A label's region is
 * `atlas:side:label`, as the scan names its parcels, so the medial wall, unlabelled vertices and
 * those a lesion takes keep their non-region ids. Throws unless the labels hold one value per vertex of the pial and white
 * envelopes; `checkRibbonCut` checks that they cut the parcels drawn.
 */
export function scanRibbonLabels(
  { entry, vertexLabels }: ScanAtlas,
  envelopes: readonly Envelope[],
): ScanRibbonLabels {
  if (!vertexLabels) throw new Error(`${entry.id} has no vertex labels`);
  const regionIds: string[] = [];
  const labels = new Uint16Array(vertexLabels.left.length + vertexLabels.right.length);
  let at = 0;
  for (const side of SIDES) {
    const own = vertexLabels[side];
    for (const boundary of ['pial', 'white'] as const) {
      const envelope = envelopes.find((e) => e.hemisphere === side && e.boundary === boundary);
      const count = envelope ? envelope.positions.length / 3 : 0;
      if (count !== own.length) {
        throw new Error(
          `${entry.id}: ${own.length} ${side} labels for ${count} vertices of the ${boundary} envelope`,
        );
      }
    }
    const indexOf = new Map<number, number>();
    for (const label of own) {
      let index = indexOf.get(label);
      if (index === undefined) {
        indexOf.set(label, (index = regionIds.length));
        regionIds.push(`${entry.id}:${side}:${label}`);
      }
      labels[at++] = index;
    }
  }
  if (regionIds.length > 1 << 16) throw new Error(`${entry.id}: too many labels for 16 bits`);
  return {
    labels,
    vertex_counts: { left: vertexLabels.left.length, right: vertexLabels.right.length },
    region_ids: regionIds,
  };
}

/** Throws unless an atlas's labels cut, on each pial envelope, exactly the parcels drawn. */
export function checkRibbonCut(
  { entry, meshes, vertexLabels }: ScanAtlas,
  envelopes: readonly Envelope[],
): void {
  if (!vertexLabels) throw new Error(`${entry.id} has no vertex labels`);
  for (const side of SIDES) {
    const pial = envelopes.find((e) => e.hemisphere === side && e.boundary === 'pial');
    if (!pial) throw new Error(`${entry.id}: no ${side} pial envelope`);
    const drawn = new Map(
      meshes
        .filter(({ region }) => region.hemisphere === side)
        .map((mesh) => [mesh.region.id, mesh]),
    );
    const parcels = splitCortex(pial.index, vertexLabels[side]).filter(
      ({ label }) => label !== IN_LESION,
    );
    const cut = parcels.every(({ label, index, vertices }) => {
      const mesh = drawn.get(`${entry.id}:${side}:${label}`);
      return mesh?.native && same(mesh.native, vertices) && same(mesh.index, index);
    });
    if (!cut || parcels.length !== drawn.size) {
      throw new Error(`${entry.id}: the ${side} labels do not cut the parcels drawn`);
    }
  }
}
