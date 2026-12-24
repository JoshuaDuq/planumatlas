import { expect, test } from 'vitest';
import { readRepoYaml } from '../../../../test/repo.ts';
import { METHODS_PAGES } from '../methods.ts';
import { en, fr } from './areas/info.ts';
import { en as scanEn, fr as scanFr } from './areas/scan.ts';

const TABS = ['anatomy', 'functions', 'deficits', 'circuits', 'tracts'] as const;
const TOOLS = ['section', 'lesion', 'coordinate', 'overlay', 'display'] as const;
const words = (text: string) => text.trim().split(/\s+/).length;

test('I18N-31 · ten places say what they show, where it comes from and a caution, in both languages', () => {
  for (const lang of ['en', 'fr'] as const) {
    const copy = { en, fr }[lang];
    for (const place of [...TABS, ...TOOLS]) {
      expect(place in METHODS_PAGES, `${place} has a methods page`).toBe(true);
      for (const part of ['shows', 'source', 'caution'] as const) {
        const text = copy[place][part];
        expect(text.trim(), `${lang} ${place}.${part}`).not.toBe('');
        expect(words(text), `${lang} ${place}.${part} in words`).toBeLessThanOrEqual(60);
      }
    }
    // A reader's T1 says its own in the Anatomy tab.
    for (const [part, text] of Object.entries({ en: scanEn, fr: scanFr }[lang].about.scan))
      expect(words(text), `${lang} scan.${part} in words`).toBeLessThanOrEqual(60);
    for (const place of TABS) expect(copy[place].scope.trim()).not.toBe('');
    for (const place of TOOLS) expect('scope' in copy[place]).toBe(false);
  }
  // Only English is held to one short line; French may wrap to two.
  for (const place of TABS) {
    expect(en[place].scope.length, place).toBeLessThanOrEqual(60);
  }
  expect(en.functions.scope).toBe('Where imaging studies of a function report activation.');
  expect(en.deficits.scope).toBe('Lesion evidence: where damage is linked to a deficit.');
});

test('the deficits note counts the studies in the catalogue, and those read from the abstract only', () => {
  const { references } = readRepoYaml<{ references: { scope: string }[] }>(
    'data/neuropsychology.yaml',
  );
  const abstracts = references.filter((reference) => reference.scope === 'abstract').length;
  const grouped = String(references.length).replace(/(\d)(?=\d{3}$)/, '$1\u202f');
  expect(en.deficits.source).toContain(`of ${grouped} PubMed-indexed studies`);
  expect(en.deficits.source).toContain(
    `${abstracts} of them were extracted from the abstract only`,
  );
  expect(fr.deficits.source).toContain(`${grouped} études indexées dans PubMed`);
  expect(fr.deficits.source).toContain(
    `${abstracts} d’entre elles ont été extraites du seul résumé`,
  );
});
