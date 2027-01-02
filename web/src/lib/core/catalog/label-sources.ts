import type { Manifest, Region } from '../../types/index.ts';
import { SUBREGION_LEVEL } from '../assets/local-anatomy.ts';
import { isLesion } from './structure-groups.ts';

/** The segmentation a region's label comes from: a teaching unit's constituent, CerebNet for a scan's lobules. */
const sourceAtlas = ({ atlas, source_atlas }: Region): string | undefined =>
  atlas === 'learning' ? source_atlas : atlas === SUBREGION_LEVEL ? 'cerebnet' : atlas;

/** A cortical annotation cites its atlas. Teaching units cite their constituent segmentation.
 * A lesion outlined on a scan is no atlas's label, so it cites none.
 * The last two DOIs are the primary method references in docs/reference/references.md.
 */
export function labelSources(manifest: Manifest, region: Region): string[] {
  if (region.kind !== 'cortex' && region.kind !== 'structure') return [];
  if (isLesion(region)) return [];
  const atlas = sourceAtlas(region);
  if (!atlas) return [];
  if (atlas === 'aseg') return ['https://doi.org/10.1016/S0896-6273(02)00569-X'];
  if (atlas === 'cerebnet') return ['https://doi.org/10.1016/j.neuroimage.2022.119703'];
  const citation = (region.kind === 'cortex' ? manifest.atlases : manifest.cut_atlases)?.find(
    (entry) => entry.id === atlas,
  )?.citation;
  return citation?.split(/[,;]\s+/).filter((url) => url.startsWith('https://doi.org/')) ?? [];
}

/** The published brain's own source: a template's paper, a person's dataset. */
export const anatomySource = (manifest: Manifest): string =>
  manifest.coordinate_spaces?.spaces.find((space) => space.native)?.doi ??
  manifest.anatomy.source_url!;

/** As docs/reference/references.md (Licences) records them, whichever brain the labels are on. */
const LICENCES: Readonly<Record<string, string>> = {
  'hcp-mmp': 'WU-Minn HCP Open Access Data Use Terms; CC BY 4.0 for the projection',
  julich: 'CC BY-NC-SA 4.0',
  schaefer: 'MIT',
  nextbrain: "None stated beyond FreeSurfer's",
  cerebnet: 'CC BY 4.0 for the model',
};
/** FreeSurfer's own labels of a scan: a licence is recorded for CDMD's alone. */
const FREESURFER_LABELS: ReadonlySet<string> = new Set(['destrieux', 'desikan', 'aseg']);

/** The licence recorded for a region's label, or empty where none is. */
export function labelLicence(manifest: Manifest, region: Region): string {
  const atlas = sourceAtlas(region);
  if (!atlas || isLesion(region)) return '';
  const layer = manifest.supplemental_layers?.find(({ id }) => id === atlas);
  if (layer) return layer.license as string;
  if (FREESURFER_LABELS.has(atlas)) return manifest.anatomy.id === 'cdmd' ? 'CC0 1.0' : '';
  const licence = LICENCES[atlas];
  if (licence === undefined) throw new Error(`No licence is recorded for ${atlas}.`);
  return licence;
}
