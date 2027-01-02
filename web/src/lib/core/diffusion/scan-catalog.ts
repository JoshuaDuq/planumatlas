import { localFiles, SCAN_ANATOMY, stagedFiles } from '../assets/local-anatomy.ts';
import type { TractCatalog } from './catalogs.ts';

/** The scan's files that hold its tracts (core/user-scan/tracts/build.ts), and the list of them. */
export const SCAN_TRACT_FILES = 'tracts/';
export const SCAN_TRACT_CATALOG = `${SCAN_TRACT_FILES}catalog.json`;

/** The scan's tracts as its files list them: each bundle by the published catalog's id. */
export interface ScanTractCatalog {
  schema_version: 1;
  resample_step_mm: number;
  bundles: { id: string; file: string }[];
}

const TEXT: TractCatalog['text'] = {
  en: {
    dataset: 'Your scan · TractSeg folder',
    reference: 'Tracts from your TractSeg folder, drawn in your scan.',
    source: '',
    otherAnatomy: '',
    files:
      'Files: each tract is one TRK streamline file, read from the folder’s TOM_trackings, placed on the scan by a rigid fit of the folder’s bundle masks to the scan’s white matter, its ends trimmed where they left the brain and resampled to 0.5 mm steps. The fit is not checked against the diffusion scan.',
  },
  fr: {
    dataset: 'Votre IRM · dossier TractSeg',
    reference: 'Faisceaux de votre dossier TractSeg, dessinés dans votre IRM.',
    source: '',
    otherAnatomy: '',
    files:
      'Fichiers\u202f: chaque faisceau est un fichier de trajectoires TRK, lu dans le dossier TOM_trackings, placé sur l’IRM par un ajustement rigide des masques de faisceaux du dossier à la substance blanche de l’IRM, ses extrémités coupées là où elles sortaient du cerveau puis rééchantillonné à des pas de 0,5 mm. L’ajustement n’est pas vérifié contre l’IRM de diffusion.',
  },
};

/**
 * The open scan's own tract catalog, or null for a scan without tracts: the bundles its files list,
 * named and classed as `published` names them, in the folder of the scan's files (diffusion-assets.ts).
 */
export function scanTractCatalog(
  published: Pick<TractCatalog, 'bundles' | 'overlay_cortex_opacity'>,
): TractCatalog | null {
  const bytes = localFiles()?.get(SCAN_TRACT_CATALOG);
  if (!bytes) return null;
  const listed = JSON.parse(new TextDecoder().decode(bytes)) as ScanTractCatalog;
  if (listed.schema_version !== 1 || !listed.bundles.length) {
    throw new Error('The scan’s tract list is not one this Planum reads.');
  }
  return {
    id: SCAN_ANATOMY,
    name: { en: TEXT.en.dataset, fr: TEXT.fr.dataset },
    source: '',
    license: '',
    provenance: `${SCAN_ANATOMY}/${SCAN_TRACT_FILES}provenance.json`,
    anatomy: SCAN_ANATOMY,
    reference_space: `${SCAN_ANATOMY}/${SCAN_TRACT_FILES}surface-space.json`,
    overlay_cortex_opacity: published.overlay_cortex_opacity,
    resample_step_mm: listed.resample_step_mm,
    text: TEXT,
    maps: [],
    bundles: listed.bundles.map(({ id, file }, index) => {
      const named = published.bundles.find((bundle) => bundle.id === id);
      if (!named) throw new Error(`The scan’s tract list names an unknown bundle: ${id}`);
      const { name, class: fibreClass, segment } = named;
      return {
        id,
        file: `${SCAN_ANATOMY}/${SCAN_TRACT_FILES}${file}`,
        name,
        class: fibreClass,
        // Not measured: a lesion counts both sides, whose files are at hand.
        past_midline_mm: Infinity,
        ...(segment && { segment }),
        ...(index === 0 && { initial: true }),
      };
    }),
  };
}

/** `files`, a later build of the open scan, with the tract files the scan holds: no build makes them. */
export function withScanTracts(
  files: ReadonlyMap<string, ArrayBuffer>,
): ReadonlyMap<string, ArrayBuffer> {
  const held = [...((stagedFiles() ?? localFiles())?.entries() ?? [])].filter(([name]) =>
    name.startsWith(SCAN_TRACT_FILES),
  );
  return held.length ? new Map([...files, ...held]) : files;
}
