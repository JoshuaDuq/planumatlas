/**
 * The pages of docs/deficits/: one for each deficit with at least two findings, and their index.
 * Search engines do not index what follows the "#" of the viewer's address, so the catalogue is
 * published as text here. Region names and evidence wording are the viewer's own.
 *
 * Run `npm run deficit-pages --prefix web` after a change to data/neuropsychology.yaml.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { evidenceBasis } from '../src/features/deficits/evidence-basis.ts';
import { labelOf } from '../src/lib/core/catalog/labels.ts';
import { groupDeficits, mappedRegionIds } from '../src/lib/core/clinical/catalog.ts';
import type { AuthoredClinicalData, ClinicalDeficit } from '../src/lib/core/clinical/types.ts';
import { t } from '../src/lib/core/i18n/index.ts';
import type { Manifest, Region } from '../src/lib/types/index.ts';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const PAGES = resolve(repositoryRoot, 'docs/deficits');

type Finding = AuthoredClinicalData['associations'][number];
type Study = AuthoredClinicalData['references'][number];

const copy = t('en', 'clinical');
const sides = t('en', 'sides').words;

function grouped<T>(items: readonly T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return groups;
}
const list = (items: readonly string[], word: 'and' | 'or' = 'and') =>
  new Intl.ListFormat('en-GB', { type: word === 'and' ? 'conjunction' : 'disjunction' }).format(
    items,
  );
const markdown = (text: string) => text.replace(/[\\`*_[\]{}<>$|~#]/g, '\\$&');
const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** A name inside a sentence: an abbreviation (CA1) and a person's name keep their capital. */
const inSentence = (name: string) =>
  /^(?:[A-Z][A-Z0-9]|(?:Holmes|Foix|Klüver|Fregoli|Cotard|Capgras|Horner)\b)/.test(name)
    ? name
    : name.charAt(0).toLowerCase() + name.slice(1);

const undrawnSite = ({ en }: { en: string }) => markdown(inSentence(en));

const viewerLink = ({ id }: Pick<ClinicalDeficit, 'id'>) =>
  `https://planumatlas.com/#lang=en&tab=deficits&deficit=${id}`;

/** NextBrain's lateral and basolateral nuclei, whose names and group leave out the amygdala. */
const AMYGDALA = /^nextbrain:(?:left|right):(?:10)?(?:216|377)$/;

/** A region as the viewer names it, with the structure its name leaves to the viewer's tree. */
function place(region: Region) {
  const { name, group } = labelOf(region, 'en')!;
  const location = AMYGDALA.test(region.id) ? 'Amygdala' : group;
  let phrase = inSentence(name);
  // "Corpus callosum, anterior" would read as two names in a list.
  phrase = phrase.replace(/^(corpus callosum), (.+)$/, '$2 $1');
  if (location === 'Cerebellum' && !/cerebell/i.test(name)) phrase = `cerebellar ${phrase}`;
  else if (/^(?:Thalamus|Amygdala)$/.test(location) && !/thalam|amygdal/i.test(name))
    phrase = `${phrase} of the ${location.toLowerCase()}`;
  return { name, location, phrase, side: region.hemisphere };
}

interface Place extends ReturnType<typeof place> {
  sides: Region['hemisphere'][];
  findings: Finding[];
}

/** The regions of the findings, each name once with its sides, those with the most studies first. */
function placesOf(findings: readonly Finding[], regions: ReadonlyMap<string, Region>): Place[] {
  const places = new Map<string, Place>();
  for (const finding of findings) {
    for (const { region } of finding.mappings) {
      const found = place(regions.get(region)!);
      const key = `${found.name} ${found.location}`;
      const entry = places.get(key) ?? { ...found, sides: [], findings: [] };
      if (!entry.sides.includes(found.side)) entry.sides.push(found.side);
      if (!entry.findings.includes(finding)) entry.findings.push(finding);
      places.set(key, entry);
    }
  }
  const studies = ({ findings }: Place) =>
    new Set(
      findings.flatMap(({ evidence }) =>
        evidence.filter(({ role }) => role === 'supporting').map(({ reference }) => reference),
      ),
    ).size;
  return [...places.values()].sort((a, b) => studies(b) - studies(a));
}

const ORDER = ['left', 'right', 'midline'] as const;
/** "left or right" where every patient behind the findings was injured on one side only. */
const sidesOf = (entry: Place) =>
  ORDER.filter((side) => entry.sides.includes(side))
    .map((side) => sides[side])
    .join(entry.findings.every(({ laterality }) => laterality === 'either') ? ' or ' : ' and ');
/** "right angular gyrus", "left and right putamen", "vermis VI (declive)". */
const placePhrase = (entry: Place) =>
  entry.side === 'midline' ? entry.phrase : `${sidesOf(entry)} ${entry.phrase}`;

const RELATED = 8;

const surname = (author: string) =>
  author.replace(/ [A-ZÀ-Ý-]{1,5}(?: (?:Jr|Sr|2nd|3rd|II|III))?$/, '');

function citation({ authors, year }: Study): string {
  const names = authors.split(', ').map(surname);
  if (names.length > 2) return `${names[0]} et al. ${year}`;
  return `${names.join(' & ')} ${year}`;
}

/** Each study's short citation, with a letter where two on the page would read the same. */
function citations(studies: readonly Study[]): ReadonlyMap<string, string> {
  const alike = grouped(studies, citation);
  return new Map(
    [...alike].flatMap(([text, same]) =>
      same.map(({ id }, index) => [
        id,
        same.length > 1 ? text + String.fromCharCode(97 + index) : text,
      ]),
    ),
  );
}

/** Older DOIs hold brackets, which would end a Markdown link. */
const doiLink = (doi: string) =>
  `https://doi.org/${encodeURI(doi).replaceAll('(', '%28').replaceAll(')', '%29')}`;

function studyEntry(study: Study, cited: string): string {
  const authors = study.authors.split(', ');
  const named = authors.length > 8 ? `${authors.slice(0, 8).join(', ')}, et al.` : study.authors;
  const title = study.title.replace(/\.$/, '');
  return [
    `**${markdown(cited)}.** ${markdown(named)} (${study.year}).`,
    `[${markdown(title)}](${doiLink(study.doi)})${/[?!]$/.test(title) ? '' : '.'}`,
    `*${markdown(study.journal)}*. [PubMed ${study.pmid}](https://pubmed.ncbi.nlm.nih.gov/${study.pmid}/).`,
    `${copy.methods[study.method]}. ${markdown(study.population.en)}`,
    ...(study.scope === 'abstract' ? [`${copy.abstract}.`] : []),
    ...(study.corrections ?? []).map(
      ({ doi, summary }) => `[${copy.correction}](${doiLink(doi)}). ${markdown(summary.en)}`,
    ),
  ].join(' ');
}

export function readCatalogue() {
  const text = (path: string) => readFileSync(resolve(repositoryRoot, path), 'utf8');
  const data = parse(text('data/neuropsychology.yaml')) as AuthoredClinicalData;
  const manifest = JSON.parse(text('public/models/cdmd/manifest.json')) as Manifest;
  return { data, regions: new Map(manifest.regions.map((region) => [region.id, region])) };
}

/** Every page by its file name in docs/deficits/. */
export function deficitPages({ data, regions }: ReturnType<typeof readCatalogue>) {
  const studies = new Map(data.references.map((study) => [study.id, study]));
  const findingsOf = grouped(data.associations, ({ deficit }) => deficit);
  const published = data.deficits.filter(({ id }) => findingsOf.get(id)!.length > 1);
  const mapped = new Map(published.map(({ id }) => [id, mappedRegionIds(findingsOf.get(id)!)]));

  function page(deficit: ClinicalDeficit): string {
    const name = inSentence(deficit.name.en);
    const findings = findingsOf.get(deficit.id)!;
    const places = placesOf(findings, regions);
    const cited = [
      ...new Set(findings.flatMap(({ evidence }) => evidence.map(({ reference }) => reference))),
    ].map((id) => studies.get(id)!);
    const short = citations(cited);
    const link = (id: string) => `[${markdown(short.get(id)!)}](${doiLink(studies.get(id)!.doi)})`;
    const target = ({ id, title }: Finding) => `[${markdown(title.en)}](#${id})`;

    const unmapped = findings.filter(({ mappings, undrawn }) => !mappings.length && !undrawn);
    const designs = (Object.keys(copy.designs) as Study['method'][]).flatMap((design) => {
      const alike = cited.filter(({ method }) => method === design).length;
      return alike ? `${alike} ${copy.designs[design][alike === 1 ? 0 : 1]}` : [];
    });

    const answer =
      `Published studies of patients associate ${name} with damage to the ` +
      `${list(places.map(placePhrase))}. ` +
      `This page summarises ${findings.length} findings from ${list(designs)}.`;
    const notMapped = [
      ...findings.flatMap((finding) =>
        finding.undrawn
          ? `For ${target(finding)}, a reported site (${undrawnSite(finding.undrawn)}) is not ` +
            'mapped to a region.'
          : [],
      ),
      ...(unmapped.length ? [`No region is mapped for ${list(unmapped.map(target), 'or')}.`] : []),
    ].join(' ');

    const rows = places.map(
      (entry) =>
        `| ${markdown(entry.name)} | ${markdown(entry.location)} | ` +
        `${capitalised(sidesOf(entry))} | ${entry.findings.map(target).join('; ')} |`,
    );

    const sections = findings.map((finding) => {
      const where = placesOf([finding], regions).map(placePhrase);
      const by = (role: 'supporting' | 'qualifying') =>
        finding.evidence.filter((item) => item.role === role).map((item) => link(item.reference));
      const site = [
        where.length ? `${capitalised(list(where))}.` : `${copy.mappingEmpty}.`,
        ...(finding.undrawn
          ? [`A reported site (${undrawnSite(finding.undrawn)}) is not mapped to a region.`]
          : []),
        markdown(finding.mapping_note.en),
      ].join(' ');
      const evidence = [
        `${evidenceBasis(finding, (id) => studies.get(id)!, 'en').replace(/(?<=\d)\s(?=\d)/g, ',')}.`,
        `Supported by ${list(by('supporting'))}.`,
        ...(by('qualifying').length ? [`Qualified by ${list(by('qualifying'))}.`] : []),
      ].join(' ');
      return [
        `(${finding.id})=`,
        `### ${markdown(finding.title.en)}`,
        '',
        markdown(finding.finding.en),
        '',
        'Regions',
        `: ${site}`,
        '',
        'Study design and limitations',
        `: ${markdown(finding.limitation.en)}`,
        '',
        'Evidence',
        `: ${evidence}`,
      ].join('\n');
    });

    const own = mapped.get(deficit.id)!;
    const related = published
      .filter(({ id }) => id !== deficit.id)
      .map((other) => ({ other, shared: own.filter((id) => mapped.get(other.id)!.includes(id)) }))
      .filter(({ shared }) => shared.length)
      .sort((a, b) => b.shared.length - a.shared.length)
      .slice(0, RELATED);

    return `${[
      '---',
      'orphan: true',
      `search_title: ${deficit.name.en}, brain regions and lesion evidence`,
      '---',
      '',
      `# ${markdown(deficit.name.en)}`,
      '',
      markdown(deficit.summary.en),
      '',
      `## Brain regions associated with ${markdown(name)}`,
      '',
      answer,
      '',
      ...(notMapped ? [notMapped, ''] : []),
      `[Show the regions on the 3D brain](${viewerLink(deficit)}).`,
      '',
      '| Region | Location | Side | Findings |',
      '| :--- | :--- | :--- | :--- |',
      ...rows,
      '',
      'The regions are atlas labels that approximate the reported lesion sites. A whole region is ' +
        'listed where a study implicated only part of it.',
      '',
      '## Findings',
      '',
      sections.join('\n\n'),
      '',
      '## Studies',
      '',
      ...cited.map((study) => `- ${studyEntry(study, short.get(study.id)!)}`),
      '',
      ...(related.length
        ? [
            '## Deficits mapped to the same regions',
            '',
            ...related.map(({ other, shared }) => {
              const names = new Set(shared.map((id) => place(regions.get(id)!).phrase));
              return `- [${markdown(other.name.en)}](${other.id}.md) (${markdown([...names].join(', '))})`;
            }),
            '',
            'A shared region does not establish that the lesions overlap.',
            '',
          ]
        : []),
      '## Limitations',
      '',
      'The [deficit catalogue](index.md) is a curated selection of the literature and does not ' +
        'result from a systematic review. Its clinical accuracy has not been validated, and it does ' +
        'not predict the deficit of an individual patient. The [methods](../features/deficits.md) ' +
        'describe how studies were selected and mapped to regions.',
    ].join('\n')}\n`;
  }

  const byName = (a: ClinicalDeficit, b: ClinicalDeficit) => a.name.en.localeCompare(b.name.en);
  const index = `${[
    '---',
    'search_title: Deficits after brain lesions and the regions involved',
    '---',
    '',
    '# Deficit catalogue',
    '',
    'This catalogue lists the deficits that adults can acquire after a brain lesion, by function. ' +
      'The page of a deficit gives the brain regions that published studies of patients associate ' +
      'with it, the findings with their limitations, and the studies.',
    '',
    'The catalogue is a curated selection of the literature and does not result from a systematic ' +
      'review. Its clinical accuracy has not been validated, and it does not predict the deficit of ' +
      'an individual patient. The [methods](../features/deficits.md) describe how studies were ' +
      'selected and mapped to regions.',
    '',
    ...groupDeficits(data.groups, data.deficits).flatMap(({ group, deficits }) => [
      `## ${group.name.en}`,
      '',
      ...[...deficits]
        .sort(byName)
        .map((deficit) =>
          mapped.has(deficit.id)
            ? `- [${markdown(deficit.name.en)}](${deficit.id}.md)`
            : `- [${markdown(deficit.name.en)}](${viewerLink(deficit)}) (one finding, shown on the 3D brain)`,
        ),
      '',
    ]),
  ]
    .join('\n')
    .trimEnd()}\n`;

  return new Map([
    ['index.md', index],
    ...published.map((deficit) => [`${deficit.id}.md`, page(deficit)] as const),
  ]);
}

if (import.meta.main) {
  const pages = deficitPages(readCatalogue());
  rmSync(PAGES, { recursive: true, force: true });
  mkdirSync(PAGES);
  for (const [file, text] of pages) writeFileSync(resolve(PAGES, file), text);
  console.log(`Wrote ${pages.size} pages to docs/deficits/`);
}
