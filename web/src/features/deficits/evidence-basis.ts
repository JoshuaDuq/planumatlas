import type { ClinicalAssociation, ClinicalReference } from '../../lib/core/clinical/types.ts';
import { t } from '../../lib/core/i18n/index.ts';
import type { Language } from '../../lib/types/index.ts';

const DESIGNS = ['meta-analysis', 'lesion-mapping', 'case-series', 'case-report'] as const;

/**
 * What a finding rests on, for its closed row: its supporting studies by design, then how many
 * others qualify it. It counts and names; it does not grade the evidence.
 */
export function evidenceBasis(
  { evidence }: Pick<ClinicalAssociation, 'evidence'>,
  reference: (id: string) => Pick<ClinicalReference, 'method'>,
  lang: Language,
): string {
  const copy = t(lang, 'clinical');
  const supporting = evidence.filter(({ role }) => role === 'supporting');
  const designs = DESIGNS.flatMap((design) => {
    const count = supporting.filter((item) => reference(item.reference).method === design).length;
    return count ? `${count}\u00a0${copy.designs[design][count === 1 ? 0 : 1]}` : [];
  });
  const qualifying = evidence.length - supporting.length;
  return `${designs.join(', ')}${qualifying ? copy.qualifiedBy(qualifying, supporting.length) : ''}`;
}
