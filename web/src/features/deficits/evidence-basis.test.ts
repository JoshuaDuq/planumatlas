import { expect, test } from 'vitest';
import type { ClinicalAssociation, ClinicalReference } from '../../lib/core/clinical/types.ts';
import { evidenceBasis } from './evidence-basis.ts';

type Studies = [ClinicalReference['method'], 'supporting' | 'qualifying'][];

function basis(studies: Studies, lang: 'en' | 'fr' = 'en'): string {
  const evidence = studies.map(([, role], index) => ({ reference: String(index), role }));
  return evidenceBasis(
    { evidence } as unknown as ClinicalAssociation,
    (id) => ({ method: studies[Number(id)]![0] }) as ClinicalReference,
    lang,
  ).replaceAll('\u00a0', ' ');
}

test('counts the supporting studies by design, group studies before cases, then the qualifying ones', () => {
  const studies: Studies = [
    ['case-report', 'supporting'],
    ['lesion-mapping', 'supporting'],
    ['lesion-mapping', 'supporting'],
    ['case-series', 'qualifying'],
  ];
  expect(basis(studies)).toBe('2 lesion-mapping studies, 1 case report, qualified by 1');
  expect(basis(studies.slice(0, 1))).toBe('1 case report');
});
