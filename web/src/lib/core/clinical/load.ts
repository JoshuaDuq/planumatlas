import type { Manifest } from '../../types/index.ts';
import { cortexSettled } from '../assets/after-cortex.ts';
import { AssetError } from '../assets/published-assets.ts';
import { createClinicalCatalog } from './catalog.ts';
import { validateClinicalProse } from './prose.ts';
import type { ClinicalData, ClinicalProse } from './types.ts';
import proseUrl from '../../../../../data/neuropsychology.yaml?prose';

// Parsed at build time into a chunk of its own, requested behind the cortex, which is drawn first, and
// beside the internal anatomy.
const records = cortexSettled.then(() => import('../../../../../data/neuropsychology.yaml?index'));

/** The records are parsed at build time; nothing reads YAML in the browser. */
export const loadClinicalCatalog = async (
  manifest: Pick<Manifest, 'regions'>,
  units: Readonly<Record<string, string>>,
  complete?: boolean,
) => createClinicalCatalog((await records).default, manifest, units, complete);

async function fetchProse(): Promise<ClinicalProse> {
  try {
    const response = await fetch(proseUrl);
    if (response.ok) return (await response.json()) as ClinicalProse;
    // Its name is its content's hash: a file the server no longer has was replaced by a newer deploy.
    throw new AssetError(
      response.status === 404 ? 'asset-updated' : 'asset-fetch',
      `Asset request failed: HTTP ${response.status} (${proseUrl})`,
      { status: response.status },
    );
  } catch (cause) {
    if (cause instanceof AssetError) throw cause;
    throw new AssetError('asset-fetch', `Asset download failed: ${proseUrl}`, { cause });
  }
}

/** The prose of every record, checked against the index the catalog is made from. */
export async function loadClinicalProse(): Promise<ClinicalProse> {
  const [index, prose] = await Promise.all([records, fetchProse()]);
  validateClinicalProse(prose, index.default as ClinicalData);
  return prose;
}
