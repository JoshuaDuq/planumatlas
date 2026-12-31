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

/** The first paragraph after "Brain regions associated with", without its link targets. */
const answerOf = (id: string, from = pages) =>
  /^## Brain regions.*\n\n(.+)$/m.exec(from.get(`${id}.md`)!)![1]!.replace(/\]\(#[^)]*\)/g, ']');

test('the answer names the side of each region', () => {
  expect(answerOf('neglect')).toContain('right angular gyrus');
  // Patients injured on one side only, some on the left and others on the right.
  expect(answerOf('lateropulsion')).toContain('to damage to the thalamus on either side.');
});

test('a region that rests on one patient is not the answer where series found other sites', () => {
  const answer = answerOf('internuclear-ophthalmoplegia');
  expect(answer).not.toMatch(/\blinks?\b/);
  expect(answer.indexOf('[Infarcts at several levels of the pons and midbrain]')).toBeLessThan(
    answer.indexOf('The mapped evidence is a single case, with damage to the left pons'),
  );
});

/** A page of the catalogue's Amnesia with these findings in place of its own. */
function answerWith(
  findings: {
    title: string;
    by: readonly { method: 'lesion-mapping' | 'case-series' | 'case-report'; patients?: number }[];
    regions?: readonly string[];
    laterality?: 'left' | 'right' | 'bilateral' | 'either';
    both_sides_injured?: true;
  }[],
) {
  const [model] = findingsOf('amnesia');
  const [study] = data.references;
  const references = findings.flatMap(({ by }, f) =>
    by.map(({ method }, i) => ({ ...study!, id: `${f}-${i}`, method, patients: undefined })),
  );
  const associations = findings.map(({ title, by, regions = [], ...rest }, f) => ({
    ...model!,
    laterality: 'bilateral' as const,
    both_sides_injured: undefined,
    ...rest,
    id: `finding-${f}`,
    title: { en: title, fr: title },
    mappings: regions.map((region) => ({ region, source_name: '' })),
    evidence: by.map(({ patients }, i) => ({
      reference: `${f}-${i}`,
      role: 'supporting' as const,
      ...(patients && { patients }),
    })),
  }));
  const deficits = data.deficits.filter(({ id }) => id === 'amnesia');
  const own = { ...data, deficits, references, associations } as typeof data;
  return answerOf('amnesia', deficitPages({ data: own, regions: catalogue.regions }));
}
const [LEFT, RIGHT] = ['aseg:left:12', 'aseg:right:51'] as const; // the putamen

test('single cases are never said to link a deficit to a region', () => {
  const alone = { by: [{ method: 'case-report' }], regions: [LEFT], laterality: 'left' } as const;
  // One patient of a published series is a single case too.
  const fromSeries = { method: 'case-series', patients: 1 } as const;
  expect(
    answerWith([
      { title: 'A', ...alone },
      { title: 'B', by: [fromSeries, fromSeries] },
    ]),
  ).toBe(
    'The mapped evidence on amnesia is a single case, with damage to the left putamen. ' +
      'The finding [B] (single cases) is not mapped to a region.',
  );
});

test('a finding on single cases alone, or with no region, has its own sentence', () => {
  expect(
    answerWith([
      { title: 'A', by: [{ method: 'case-report' }], regions: [RIGHT, LEFT] },
      {
        title: 'B',
        by: [{ method: 'lesion-mapping', patients: 40 }],
        regions: [RIGHT],
        laterality: 'right',
      },
      { title: 'C', by: [{ method: 'case-series', patients: 12 }] },
    ]),
  ).toBe(
    'One lesion-mapping study (n = 40) links amnesia to damage to the right putamen. ' +
      'One further patient had damage to the putamen on one or both sides. ' +
      'The finding [C] (one case series, n = 12) is not mapped to a region.',
  );
  expect(
    answerWith([
      { title: 'A', by: [{ method: 'case-series', patients: 3 }], regions: [LEFT, RIGHT] },
      {
        title: 'B',
        by: [
          { method: 'lesion-mapping', patients: 17 },
          { method: 'lesion-mapping', patients: 40 },
        ],
      },
    ]),
  ).toBe(
    'The lesion-mapping evidence on amnesia is not mapped to a region: ' +
      '[B] (lesion-mapping studies, n = 17–40). ' +
      'One case series (n = 3) describes damage to the putamen on one or both sides.',
  );
});

test('a region is credited to every design behind its finding, each with its own patients', () => {
  const report = { method: 'case-report' } as const;
  expect(
    answerWith([
      {
        title: 'A',
        by: [
          { method: 'case-series', patients: 50 },
          { method: 'lesion-mapping', patients: 107 },
          { method: 'lesion-mapping', patients: 141 },
          report,
        ],
        regions: [RIGHT],
        laterality: 'right',
      },
      {
        title: 'B',
        by: [
          { method: 'case-series', patients: 3 },
          { method: 'case-series', patients: 1 },
        ],
        regions: [LEFT],
        laterality: 'left',
      },
      { title: 'C', by: [{ method: 'lesion-mapping', patients: 9 }, report] },
      { title: 'D', by: [{ method: 'case-series', patients: 2 }] },
    ]),
  ).toBe(
    'Lesion-mapping studies (n = 107–141), one case series (n = 50) and one case report together ' +
      'link amnesia to damage to the right putamen. ' +
      'One case series (n = 3) and a single case together describe damage to the left putamen. ' +
      'The findings [C] (one lesion-mapping study, n = 9; one case report) and ' +
      '[D] (one case series, n = 2) are not mapped to a region.',
  );
});

test('an answer says both sides only where every patient was injured on both', () => {
  const series = { by: [{ method: 'case-series', patients: 5 }], regions: [LEFT, RIGHT] } as const;
  const sideOf = (rest: object) =>
    / the putamen (.+?)\./.exec(
      answerWith([
        { title: 'A', ...series, ...rest },
        { title: 'B', by: [{ method: 'case-report' }] },
      ]),
    )![1];
  expect(sideOf({ both_sides_injured: true })).toBe('on both sides');
  expect(sideOf({})).toBe('on one or both sides');
  expect(sideOf({ laterality: 'either' })).toBe('on either side');
});

test('the table gives the studies behind each region', () => {
  expect(pages.get('internuclear-ophthalmoplegia.md')).toMatch(
    /^\| Pons, left \| \[Outward deviation[^|]+\]\(#[\w-]+\): 1\scase report \|$/m,
  );
});

test('a page cautions the reader below the answer, and names the sites no region shows', () => {
  const page = pages.get('hemiparesis.md')!;
  expect(page.replace(/\]\(#[^)]*\)/g, ']')).toContain(
    'Some reported sites are not mapped to a region: internal capsule and corona radiata ' +
      '([Weakness opposite a hemispheric or pontine stroke]); ' +
      'corticospinal tract ([Voluntary arm movement after hemispheric stroke]).',
  );
  expect(pages.get('neglect.md')).toMatch(
    /^For \[Right-sided omissions[^\]]+\]\(#[\w-]+\), a reported site \(.+\) is not mapped/m,
  );
  expect(page.indexOf('does not predict the deficit of an individual patient')).toBeLessThan(
    page.indexOf('[Show the regions on the 3D brain]'),
  );
});
