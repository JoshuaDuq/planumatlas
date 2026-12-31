import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { deficitPages, readCatalogue } from './deficit-pages.ts';

const folder = new URL('../../docs/deficits/', import.meta.url);
const catalogue = readCatalogue();
const { data } = catalogue;
const pages = deficitPages(catalogue);
const findingsOf = (id: string) => data.associations.filter(({ deficit }) => deficit === id);

test('docs/deficits holds the pages of the catalogue (npm run deficit-pages rewrites them)', () => {
  expect(readdirSync(folder).sort()).toEqual([...pages.keys()].sort());
  for (const [file, text] of pages)
    expect(readFileSync(new URL(file, folder), 'utf8'), file).toBe(text);
});

test('the index lists every deficit, and those with two findings or more have a page', () => {
  const index = pages.get('index.md')!;
  for (const { id } of data.deficits) {
    const paged = findingsOf(id).length > 1;
    expect(pages.has(`${id}.md`), id).toBe(paged);
    expect(index, id).toContain(paged ? `](${id}.md)` : `&deficit=${id})`);
  }
});

test('a page cites every study of its deficit', () => {
  const studies = new Map(data.references.map((study) => [study.id, study]));
  for (const { id } of data.deficits) {
    const page = pages.get(`${id}.md`);
    if (!page) continue;
    for (const { reference } of findingsOf(id).flatMap(({ evidence }) => evidence))
      expect(page, id).toContain(
        `(https://pubmed.ncbi.nlm.nih.gov/${studies.get(reference)!.pmid}/)`,
      );
  }
});

const answerOf = (id: string) =>
  /^Published studies of patients .*$/m.exec(pages.get(`${id}.md`)!)![0];

test('the answer names the side of each region', () => {
  expect(answerOf('neglect')).toContain('right angular gyrus');
  // Patients injured on one side only, some on the left and others on the right.
  expect(answerOf('lateropulsion')).toContain('with damage to the left or right thalamus.');
  expect(answerOf('coma')).toContain('left and right midbrain territory');
});

test('a page states what is not mapped to a region', () => {
  expect(pages.get('hemiparesis.md')).toContain(
    'a reported site (corticospinal tract) is not mapped to a region.',
  );
  expect(pages.get('coma.md')).toContain('No region is mapped for [Focal dorsolateral pontine');
});
