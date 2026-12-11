import type { Translated } from '../clinical/types.ts';
import { percent } from '../format.ts';
import { t } from '../i18n/index.ts';
import type { Language } from '../../types/index.ts';

/** One lesion check of a domain (`neuropsych-domains.json`'s `lesion_checks`). */
export interface LesionCheck {
  deficit_name: Translated;
  references: string[];
  mappings: { source_name: string; region: string; coverage: number | null }[];
}

/**
 * How much of each parcel one lesion check maps a domain's coloured areas cover, each parcel called
 * what `name` gives it: its source name in the provenance record, the region's name in a panel.
 */
export function checkedParcels(
  check: LesionCheck,
  lang: Language,
  name: (mapping: LesionCheck['mappings'][number]) => string,
): string {
  const copy = t(lang, 'domains');
  if (!check.mappings.length) return copy.noParcelsListed;
  const glyphs: Record<string, string | undefined> = t(lang, 'sides').glyphs;
  return check.mappings
    .map((mapping) => {
      // Bilateral findings name one parcel twice; the side tells them apart.
      const parcel = `${name(mapping)} (${glyphs[mapping.region.split(':')[1]]})`;
      return mapping.coverage === null
        ? copy.parcelOffSurface(parcel)
        : copy.parcelCoverage(parcel, percent(mapping.coverage, lang));
    })
    .join(', ');
}
