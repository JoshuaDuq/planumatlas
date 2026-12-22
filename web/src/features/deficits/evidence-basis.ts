import type { ClinicalAssociation, ClinicalReference } from '../../lib/core/clinical/types.ts';
import { grouped } from '../../lib/core/format.ts';
import { t } from '../../lib/core/i18n/index.ts';
import type { Language } from '../../lib/types/index.ts';

const DESIGNS = ['meta-analysis', 'lesion-mapping', 'case-series', 'case-report'] as const;

/** The patients behind studies of one design, smallest and largest when they differ; null when a study gives none. */
function patientRange(studies: readonly Pick<ClinicalReference, 'patients'>[]): string | null {
  const sizes = studies.flatMap(({ patients }) => patients ?? []);
  if (sizes.length < studies.length) return null;
  const [least, most] = [Math.min(...sizes), Math.max(...sizes)];
  return least === most ? grouped(least) : `${grouped(least)}–${grouped(most)}`;
}

/**
 * What a finding rests on, for its closed row: its supporting studies by design, each with its
 * patients, then how many others qualify it. It counts and names; it does not grade the evidence.
 */
export function evidenceBasis(
  { evidence }: Pick<ClinicalAssociation, 'evidence'>,
  reference: (id: string) => Pick<ClinicalReference, 'method' | 'patients'>,
  lang: Language,
): string {
  const copy = t(lang, 'clinical');
  const supporting = evidence.filter(({ role }) => role === 'supporting');
  const studies = supporting.map((item) => {
    const { method, patients } = reference(item.reference);
    return { method, patients: item.patients ?? patients };
  });
  const designs = DESIGNS.flatMap((design) => {
    const alike = studies.filter(({ method }) => method === design);
    if (!alike.length) return [];
    const patients = patientRange(alike);
    const name = `${alike.length}\u00a0${copy.designs[design][alike.length === 1 ? 0 : 1]}`;
    return patients ? `${name} ${copy.patients(patients)}` : name;
  });
  const qualifying = evidence.length - supporting.length;
  return `${designs.join(', ')}${qualifying ? copy.qualifiedBy(qualifying, supporting.length) : ''}`;
}
