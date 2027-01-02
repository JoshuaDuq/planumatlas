import type { Manifest, Region } from '../../types/index.ts';
import { atlasEstimate, NEXTBRAIN_LEVEL, SCAN_ANATOMY } from '../assets/local-anatomy.ts';
import { readoutOf, type Readout } from '../coordinates/readout.ts';
import { encodeCsv } from '../csv.ts';
import { HIPPOCAMPAL_PROJECTIONS } from './hippocampal-projection.ts';
import { anatomySource, labelLicence, labelSources } from './label-sources.ts';
import { labelOf } from './labels.ts';
import { regionVolume } from './region-volume.ts';
import { schaeferNetwork17 } from './schaefer-labels.ts';
import { belongsToDetail } from './visibility.ts';

/** What the table covers: one surface atlas and one internal-anatomy level of one brain. */
export interface RegionTableScope {
  manifest: Manifest;
  atlas: string;
  detail: string;
  /** The wording the HCP data use terms require, which an HCP-MMP table carries. */
  acknowledgement: string;
}

const required = <T>(value: T | undefined, field: string, region: Region): T => {
  if (value === undefined) throw new Error(`Region ${region.id} has no ${field}.`);
  return value;
};

/** The areas of the atlas, then the structures of the level, in manifest order; unlabelled surface is no region. */
const tabled = ({ manifest, atlas, detail }: RegionTableScope) =>
  manifest.regions.filter(
    (region) =>
      (region.kind === 'cortex' && region.atlas === atlas) ||
      (region.kind === 'structure' && belongsToDetail(region, detail)),
  );

const position = (name: string, [x, y, z]: readonly number[]) => ({
  [`${name}_x_mm`]: x,
  [`${name}_y_mm`]: y,
  [`${name}_z_mm`]: z,
});

/** A supplemental layer's rows cite the layer's own works. */
const sources = (manifest: Manifest, region: Region) =>
  (manifest.supplemental_layers?.find(({ id }) => id === region.atlas)?.citations as
    string[] | undefined) ?? labelSources(manifest, region);

function row(
  region: Region,
  { manifest, atlas, detail, acknowledgement }: RegionTableScope,
  readout: Readout,
) {
  const anatomy = manifest.anatomy.id;
  const { mni, scale, point } = readout;
  const en = labelOf(region, 'en')!;
  const fr = labelOf(region, 'fr')!;
  const cortex = region.kind === 'cortex';
  const estimated = atlasEstimate(anatomy, region);
  const centroid = required(region.centroid_ras_mm, 'centroid', region);
  const anchor = required(region.anchor_ras_mm, 'anchor', region);
  // Cortical and striatal network shares are published separately, each largest first.
  const projected = HIPPOCAMPAL_PROJECTIONS.has(region.id);
  const cortical = projected ? undefined : region.networks?.[0];
  const striatal = region.striatal_networks?.[0];
  const network = cortical ?? striatal;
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
    anatomy,
    anatomy_source: anatomy === SCAN_ANATOMY ? '' : anatomySource(manifest),
    label_sources: sources(manifest, region).join(' '),
    label_licence: labelLicence(manifest, region),
    hcp_acknowledgement: region.atlas === 'hcp-mmp' ? acknowledgement : '',
    network_partition: cortical
      ? 'Yeo et al. 2011, 7 networks'
      : striatal
        ? 'Choi et al. 2012, the 7 networks in the striatum'
        : '',
    // A parcel's name follows the 17 networks, its group and shares the 7.
    ...(atlas === 'schaefer' && {
      network_17: cortex
        ? required(schaeferNetwork17(region) ?? undefined, '17-network name', region)
        : '',
    }),
  };
}

/** One row per region of the shown atlas and internal-anatomy level, at the manifest's full precision. */
export function regionTableCsv(scope: RegionTableScope): string {
  if (scope.atlas === 'hcp-mmp' && !scope.acknowledgement.trim()) {
    throw new Error('Missing HCP acknowledgement.');
  }
  const readout = readoutOf(scope.manifest.coordinate_spaces);
  const rows = tabled(scope).map((region) => row(region, scope, readout));
  if (!rows.length) throw new Error(`No regions in ${scope.atlas} or ${scope.detail}.`);
  return encodeCsv(rows);
}

export const regionTableFilename = ({ manifest, atlas, detail }: RegionTableScope) =>
  `planum-regions-${manifest.anatomy.id}-${atlas}-${detail}.csv`;
