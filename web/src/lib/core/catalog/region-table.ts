import type { CoordinateSpaces, Region } from '../../types/index.ts';
import { atlasEstimate, NEXTBRAIN_LEVEL, SCAN_ANATOMY } from '../assets/local-anatomy.ts';
import { readoutOf, type Readout } from '../coordinates/readout.ts';
import { encodeCsv } from '../csv.ts';
import { HIPPOCAMPAL_PROJECTIONS } from './hippocampal-projection.ts';
import { labelOf } from './labels.ts';
import { regionVolume } from './region-volume.ts';
import { belongsToDetail } from './visibility.ts';

/** What the table covers: one surface atlas and one internal-anatomy level of one brain. */
export interface RegionTableScope {
  anatomy: string;
  atlas: string;
  detail: string;
  regions: readonly Region[];
  /** The manifest's `coordinate_spaces`: on the MNI template a position is given in its millimetres too. */
  spaces?: CoordinateSpaces | undefined;
}

const required = <T>(value: T | undefined, field: string, region: Region): T => {
  if (value === undefined) throw new Error(`Region ${region.id} has no ${field}.`);
  return value;
};

/** The areas of the atlas, then the structures of the level, in manifest order; unlabelled surface is no region. */
const tabled = ({ atlas, detail, regions }: RegionTableScope) =>
  regions.filter(
    (region) =>
      (region.kind === 'cortex' && region.atlas === atlas) ||
      (region.kind === 'structure' && belongsToDetail(region, detail)),
  );

const position = (name: string, [x, y, z]: readonly number[]) => ({
  [`${name}_x_mm`]: x,
  [`${name}_y_mm`]: y,
  [`${name}_z_mm`]: z,
});

function row(region: Region, { anatomy, detail }: RegionTableScope, readout: Readout) {
  const { mni, scale, point } = readout;
  const en = labelOf(region, 'en')!;
  const fr = labelOf(region, 'fr')!;
  const cortex = region.kind === 'cortex';
  const estimated = atlasEstimate(anatomy, region);
  const centroid = required(region.centroid_ras_mm, 'centroid', region);
  const anchor = required(region.anchor_ras_mm, 'anchor', region);
  // Cortical and striatal network shares are published separately, each largest first.
  const projected = HIPPOCAMPAL_PROJECTIONS.has(region.id);
  const network = projected ? undefined : (region.networks?.[0] ?? region.striatal_networks?.[0]);
  const territory = projected ? undefined : region.territories?.[0];
  return {
    id: region.id,
    atlas: required(region.atlas, 'atlas', region),
    name_en: en.name,
    name_fr: fr.name,
    hemisphere: region.hemisphere,
    group_en: en.group,
    group_fr: fr.group,
    source_label: required(region.source_name, 'source label', region),
    surface_area_mm2:
      cortex && !projected ? required(region.surface_area_mm2, 'surface area', region) : '',
    volume_mm3: cortex || estimated ? '' : required(regionVolume(region), 'volume', region),
    drawn_volume_mm3:
      cortex || estimated || region.whole_shape
        ? ''
        : required(region.segmentation_volume_mm3, 'drawn volume', region),
    ...(mni && {
      size_note: `Area and volume at the drawn size: ${(scale ** 2).toFixed(2)} and ${(scale ** 3).toFixed(2)} of the template's own`,
      ...position('centroid_mni152nlin2009casym', point(centroid)),
      ...position('anchor_mni152nlin2009casym', point(anchor)),
    }),
    ...position('centroid_surface_ras', centroid),
    ...position('anchor_surface_ras', anchor),
    largest_network: network?.network ?? '',
    largest_network_share: network?.fraction ?? '',
    largest_territory: territory?.territory ?? '',
    largest_territory_share: territory?.fraction ?? '',
    ...(anatomy === SCAN_ANATOMY &&
      detail === NEXTBRAIN_LEVEL && { position_basis: estimated ? 'atlas_estimate' : '' }),
  };
}

/** One row per region of the shown atlas and internal-anatomy level, at the manifest's full precision. */
export function regionTableCsv(scope: RegionTableScope): string {
  const readout = readoutOf(scope.spaces);
  const rows = tabled(scope).map((region) => row(region, scope, readout));
  if (!rows.length) throw new Error(`No regions in ${scope.atlas} or ${scope.detail}.`);
  return encodeCsv(rows);
}

export const regionTableFilename = ({ anatomy, atlas, detail }: RegionTableScope) =>
  `planum-regions-${anatomy}-${atlas}-${detail}.csv`;
