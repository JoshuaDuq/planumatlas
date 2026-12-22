import { expect, test } from 'vitest';
import type { ClinicalAssociation, ClinicalReference } from '../../lib/core/clinical/types.ts';
import { evidenceBasis } from './evidence-basis.ts';

/** Design, role, the study's patients, then those behind this finding where they differ. */
type Studies = [ClinicalReference['method'], 'supporting' | 'qualifying', number?, number?][];

function basis(studies: Studies, lang: 'en' | 'fr' = 'en'): string {
  const evidence = studies.map(([, role, , patients], index) => ({
    reference: String(index),
    role,
    patients,
  }));
  return evidenceBasis(
    { evidence } as unknown as ClinicalAssociation,
    (id) => {
      const [method, , patients] = studies[Number(id)]!;
      return { method, patients } as ClinicalReference;
    },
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

test('gives each design its patients, as a range when its studies differ', () => {
  expect(basis([['lesion-mapping', 'supporting', 480]])).toBe('1 lesion-mapping study (n = 480)');
  const studies: Studies = [
    ['meta-analysis', 'supporting', 2007],
    ['lesion-mapping', 'supporting', 131],
    ['lesion-mapping', 'supporting', 64],
    ['case-series', 'qualifying', 9],
  ];
  expect(basis(studies, 'fr')).toBe(
    '1 méta-analyse (n = 2\u202f007), 2 études lésion–symptôme (n = 64–131), nuancées par 1',
  );
});

test('the patients behind the finding replace those of the whole study', () => {
  expect(basis([['lesion-mapping', 'supporting', 454, 47]])).toBe(
    '1 lesion-mapping study (n = 47)',
  );
  expect(basis([['lesion-mapping', 'supporting', undefined, 35]])).toBe(
    '1 lesion-mapping study (n = 35)',
  );
});

test('a study without a patient count leaves its design without one', () => {
  expect(
    basis([
      ['lesion-mapping', 'supporting', 131],
      ['lesion-mapping', 'supporting'],
      ['case-series', 'supporting', 9],
    ]),
  ).toBe('2 lesion-mapping studies, 1 case series (n = 9)');
});
