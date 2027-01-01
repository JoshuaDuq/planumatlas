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
const list = (items: readonly string[]) =>
  new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(items);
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
  else if (/^(?:Thalamus|Amygdala)$/.test(location) && !/thalam|pulvinar|amygdal/i.test(name))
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

/** The kinds of evidence, strongest first: 0 compares groups, 1 describes a series, 2 is a single case. */
const tierOf = ({ method }: Study, patients: number | undefined): number =>
  method === 'lesion-mapping' || method === 'meta-analysis'
    ? 0
    : method === 'case-series' && patients !== 1
      ? 1
      : 2;

interface Support {
  study: Study;
  patients: number | undefined;
  tier: number;
}

/** A finding with the studies that support it, and the strongest kind among them. */
interface Weighed {
  finding: Finding;
  tier: number;
  support: Support[];
}

function weigh(finding: Finding, studies: ReadonlyMap<string, Study>): Weighed {
  const support = finding.evidence
    .filter(({ role }) => role === 'supporting')
    .map(({ reference, patients: analysed }) => {
      const study = studies.get(reference)!;
      const patients = analysed ?? study.patients;
      return { study, patients, tier: tierOf(study, patients) };
    });
  return { finding, tier: Math.min(...support.map(({ tier }) => tier)), support };
}

const EVIDENCE = {
  'lesion-mapping': 'lesion-mapping',
  'meta-analysis': 'meta-analytic',
  'case-series': 'case-series',
};

const oneStudy = (support: readonly Support[]) =>
  new Set(support.map(({ study }) => study.id)).size === 1;

const onePatient = (support: readonly Support[]) =>
  oneStudy(support) && support.every(({ patients }) => (patients ?? 1) === 1);
const casesOf = (support: readonly Support[]) =>
  onePatient(support) ? 'a single case' : 'single cases';

/** "n = 17–105": the smallest and largest group, where every study gives its number of patients. */
function sizes(support: readonly Support[]): string {
  const counts = support.flatMap(({ patients }) => patients ?? []);
  if (counts.length < support.length) return '';
  const [least, most] = [Math.min(...counts), Math.max(...counts)].map((n) =>
    n.toLocaleString('en'),
  );
  return `n = ${least === most ? least : `${least}–${most}`}`;
}

/** Every design among the studies, each with its own patients: "one case series", "n = 50". */
function designsOf(support: readonly Support[]): { name: string; size: string }[] {
  const groups = (['lesion-mapping', 'meta-analysis', 'case-series'] as const).flatMap((design) => {
    const alike = support.filter(({ study, tier }) => tier < 2 && study.method === design);
    if (!alike.length) return [];
    const name = oneStudy(alike) ? `one ${copy.designs[design][0]}` : copy.designs[design][1];
    return { name, size: sizes(alike) };
  });
  const cases = support.filter(({ tier }) => tier === 2);
  if (!cases.length) return groups;
  const [report, reports] = copy.designs['case-report'];
  const name = cases.some(({ study }) => study.method !== 'case-report')
    ? casesOf(cases)
    : oneStudy(cases)
      ? `one ${report}`
      : reports;
  return [...groups, { name, size: '' }];
}

const PULVINAR = /^(?:anterior|medial|lateral|inferior) nucleus of pulvinar$/;
/** The four nuclei of the pulvinar, listed together, are the pulvinar the study names. */
function wholePulvinar(places: readonly Place[]): readonly Place[] {
  const nuclei = places.filter(({ phrase }) => PULVINAR.test(phrase));
  if (nuclei.length < 4) return places;
  return places.flatMap((entry) => {
    if (entry === nuclei[0]) return { ...entry, phrase: 'pulvinar' };
    return nuclei.includes(entry) ? [] : entry;
  });
}

/**
 * The injured regions, by side. "Both sides" only where every patient had both: a finding classed as
 * bilateral can also gather patients injured on one side.
 */
function injuries(places: readonly Place[]): string {
  const sided: string[] = [];
  const either: string[] = [];
  const mixed: string[] = [];
  const both: string[] = [];
  for (const { side, sides: drawn, phrase, findings } of wholePulvinar(places)) {
    if (side === 'midline') sided.push(phrase);
    else if (drawn.length === 1) sided.push(`${sides[drawn[0]!]} ${phrase}`);
    else if (findings.every(({ both_sides_injured }) => both_sides_injured)) both.push(phrase);
    else if (findings.some(({ laterality }) => laterality === 'bilateral')) mixed.push(phrase);
    else either.push(phrase);
  }
  const the = (names: readonly string[]) =>
    `${/^CA\d/.test(names[0]!) ? '' : 'the '}${list(names)}`;
  const parts = [
    ...(sided.length ? [the(sided)] : []),
    ...(either.length ? [`${the(either)} on either side`] : []),
    ...(both.length ? [`${the(both)} on both sides`] : []),
    ...(mixed.length ? [`${the(mixed)} on one or both sides`] : []),
  ];
  const last = parts.pop()!;
  return parts.length ? `${parts.join(', to ')}, and to ${last}` : last;
}

/**
 * The page's first answer. The catalogue maps findings to regions, not studies, so a sentence names
 * every design behind its findings. Findings on single cases alone have a sentence of their own.
 */
function answerFor(
  name: string,
  findings: readonly Finding[],
  regions: ReadonlyMap<string, Region>,
  studies: ReadonlyMap<string, Study>,
): string {
  const weighed = findings.map((finding) => weigh(finding, studies));
  const shown = weighed.filter(({ finding }) => finding.mappings.length);
  const unmapped = weighed
    .filter(({ finding }) => !finding.mappings.length)
    .sort((a, b) => a.tier - b.tier);
  const item = ({ finding, tier, support }: Weighed) => {
    const designs = designsOf(support).map(({ name, size }) => name + (size && `, ${size}`));
    return `[${markdown(finding.title.en)}](#${finding.id}) (${tier < 2 ? designs.join('; ') : casesOf(support)})`;
  };

  // A kind of study that no region shows is said first.
  const best = Math.min(...shown.map(({ tier }) => tier));
  const first = unmapped.filter(({ tier }) => tier < best);
  const last = unmapped.filter(({ tier }) => tier >= best);

  const sentences: string[] = [];
  if (first.length) {
    const kinds = Object.entries(EVIDENCE).flatMap(([design, kind]) =>
      first.some(({ support }) =>
        support.some(({ study, tier }) => tier < best && study.method === design),
      )
        ? kind
        : [],
    );
    sentences.push(
      `The ${list(kinds)} evidence on ${name} is not mapped to a region: ${list(first.map(item))}.`,
    );
  }
  const placed = new Set<string>();
  for (const tier of [0, 1, 2]) {
    // A finding whose regions were all named above adds nothing here.
    const mapped = shown.filter(
      (entry) =>
        entry.tier === tier && entry.finding.mappings.some(({ region }) => !placed.has(region)),
    );
    if (!mapped.length) continue;
    const furtherRegions = placed.size > 0;
    for (const { finding } of mapped) for (const { region } of finding.mappings) placed.add(region);

    const support = mapped.flatMap((entry) => entry.support);
    const designs = designsOf(support);
    const named = list(designs.map(({ name, size }) => name + (size && ` (${size})`)));
    const who = capitalised(named) + (designs.length > 1 ? ' together' : '');
    const s = designs.length === 1 && oneStudy(support) ? 's' : '';
    const drawn = mapped.map(({ finding }) => finding);
    const where = `damage to ${injuries(placesOf(drawn, regions))}`;
    const later = sentences.length > 0;
    if (tier === 0) sentences.push(`${who} link${s} ${name} to ${where}.`);
    else if (tier === 1)
      sentences.push(`${who} describe${s} ${later ? '' : `${name} with `}${where}.`);
    else if (furtherRegions)
      sentences.push(
        `${onePatient(support) ? 'One further patient' : 'Further single cases'} had ${where}.`,
      );
    else
      sentences.push(
        `The mapped evidence${later ? '' : ` on ${name}`} is ` +
          `${onePatient(support) ? 'a single case' : 'limited to single cases'}, with ${where}.`,
      );
  }
  if (last.length)
    sentences.push(
      `The finding${last.length > 1 ? 's' : ''} ${list(last.map(item))} ` +
        `${last.length > 1 ? 'are' : 'is'} ${first.length ? 'also ' : ''}not mapped to a region.`,
    );
  return sentences.join(' ');
}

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

    const designs = (Object.keys(copy.designs) as Study['method'][]).flatMap((design) => {
      const alike = cited.filter(({ method }) => method === design).length;
      return alike ? `${alike} ${copy.designs[design][alike === 1 ? 0 : 1]}` : [];
    });

    const sites = findings.flatMap((finding) => (finding.undrawn ? [finding] : []));
    const siteOf = ({ undrawn }: Finding) => undrawnSite(undrawn!);
    const undrawn =
      sites.length === 1
        ? `For ${target(sites[0]!)}, a reported site (${siteOf(sites[0]!)}) is not mapped to a region.`
        : sites.length
          ? 'Some reported sites are not mapped to a region: ' +
            `${sites.map((finding) => `${siteOf(finding)} (${target(finding)})`).join('; ')}.`
          : '';
    const source =
      `This page summarises ${findings.length} findings from ${list(designs)} in the ` +
      '[deficit catalogue](index.md), a selection of published studies. It does not predict the ' +
      'deficit of an individual patient.';

    const basis = (finding: Finding) =>
      evidenceBasis(finding, (id) => studies.get(id)!, 'en').replace(/(?<=\d)\s(?=\d)/g, ',');
    const supportOf = (finding: Finding) =>
      basis({ ...finding, evidence: finding.evidence.filter(({ role }) => role === 'supporting') });
    const rows = places.map(
      (entry) =>
        `| ${markdown(capitalised(entry.phrase))}${entry.side === 'midline' ? '' : `, ${sidesOf(entry)}`} | ` +
        `${entry.findings.map((finding) => `${target(finding)}: ${supportOf(finding)}`).join('<br>')} |`,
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
        `${basis(finding)}.`,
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
      answerFor(name, findings, regions, studies),
      '',
      ...(undrawn.length ? [undrawn, ''] : []),
      source,
      '',
      `[Show the regions on the 3D brain](${viewerLink(deficit)}).`,
      '',
      '| Region | Findings and supporting studies |',
      '| :--- | :--- |',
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
