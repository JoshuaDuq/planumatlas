import type { Language } from '../../types/index.ts';
import { encodeCsv } from '../csv.ts';
import type { ClinicalCatalog } from './catalog.ts';
import type {
  ClinicalAssociation,
  ClinicalEvidence,
  ClinicalProse,
  ClinicalReference,
} from './types.ts';

export interface FindingUse {
  finding: ClinicalAssociation;
  // A paper has a role on a finding, never on an individual region.
  citation?: { paper: ClinicalReference; role: ClinicalEvidence['role'] };
}

function append(index: Map<string, FindingUse[]>, key: string, use: FindingUse) {
  const uses = index.get(key);
  if (uses) uses.push(use);
  else index.set(key, [use]);
}

function indexProfile(catalog: ClinicalCatalog, id: string) {
  const labels = new Map<string, FindingUse[]>();
  const papers = new Map<string, FindingUse[]>();
  const unmapped: FindingUse[] = [];
  for (const finding of catalog.forDeficit(id)) {
    if (!finding.mappings.length) unmapped.push({ finding });
    for (const { region } of finding.mappings) append(labels, region, { finding });
    for (const { reference, role } of finding.evidence) {
      const paper = catalog.reference(reference);
      append(papers, paper.pmid, { finding, citation: { paper, role } });
    }
  }
  return { labels, papers, unmapped };
}

/** Catalogue search already accounts for aliases and availability on this anatomy. */
export function comparisonChoices(
  catalog: ClinicalCatalog,
  id: string,
  query: string,
  lang: Language,
) {
  const first = indexProfile(catalog, id);
  const choices = catalog
    .search(query, lang)
    .filter((profile) => profile.id !== id)
    .map((profile) => {
      const findings = catalog.forDeficit(profile.id);
      const label = findings.some((f) => f.mappings.some((m) => first.labels.has(m.region)));
      const paper = findings.some((f) =>
        f.evidence.some((e) => first.papers.has(catalog.reference(e.reference).pmid)),
      );
      return { profile, label, paper };
    });
  // Keep exact search hits first. Only the unfiltered list groups common entries first.
  return query.trim()
    ? choices
    : choices.sort((a, b) => Number(b.label || b.paper) - Number(a.label || a.paper));
}

export interface ComparisonRow {
  key: string;
  first: FindingUse[];
  second: FindingUse[];
}

function join(first: Map<string, FindingUse[]>, second: Map<string, FindingUse[]>) {
  const both: ComparisonRow[] = [];
  const firstOnly: ComparisonRow[] = [];
  const secondOnly: ComparisonRow[] = [];
  for (const key of new Set([...first.keys(), ...second.keys()])) {
    const row = { key, first: first.get(key) ?? [], second: second.get(key) ?? [] };
    if (!row.first.length) secondOnly.push(row);
    else if (!row.second.length) firstOnly.push(row);
    else both.push(row);
  }
  return { both, firstOnly, secondOnly };
}

/** Match exact authored IDs, before the scene substitutes teaching units for structures. */
export function compareProfiles(catalog: ClinicalCatalog, a: string, b: string) {
  const first = indexProfile(catalog, a);
  const second = indexProfile(catalog, b);
  return {
    labels: join(first.labels, second.labels),
    papers: join(first.papers, second.papers),
    unmapped: { first: first.unmapped, second: second.unmapped },
  };
}

/** One row per citation within a finding. Never multiply citations by the number of labels. */
export function comparisonCsv(
  catalog: ClinicalCatalog,
  prose: ClinicalProse,
  a: string,
  b: string,
  lang: Language,
) {
  const { labels, papers } = compareProfiles(catalog, a, b);
  const sharedLabels = new Set(labels.both.map((row) => row.key));
  const sharedPapers = new Set(papers.both.map((row) => row.key));
  return encodeCsv(
    [a, b].flatMap((id) =>
      catalog.forDeficit(id).flatMap((finding) => {
        const regions = finding.mappings.map((m) => m.region);
        const text = prose.associations[finding.id];
        return finding.evidence.map(({ reference, role }) => {
          const paper = catalog.reference(reference);
          const publication = prose.references[reference];
          return {
            catalogue: 'Planum · data/neuropsychology.yaml',
            revised: catalog.revised,
            language: lang,
            profile_id: id,
            profile: catalog.get(id).name[lang],
            compared_with: id === a ? b : a,
            finding_id: finding.id,
            title: finding.title[lang],
            laterality: finding.laterality,
            both_sides_injured: finding.both_sides_injured ?? false,
            reported_finding: text.finding[lang],
            interpretation: text.limitation[lang],
            finding_region_ids: regions.join('|'),
            shared_region_ids: regions.filter((r) => sharedLabels.has(r)).join('|'),
            mapping_note: text.mapping_note[lang],
            role_for_finding: role,
            pmid: paper.pmid,
            doi: paper.doi,
            cited_in_both_profiles: sharedPapers.has(paper.pmid),
            method: paper.method,
            source_scope: paper.scope,
            population: publication.population[lang],
            corrections:
              publication.corrections?.map((c) => c.doi + ' ' + c.summary[lang]).join('|') ?? '',
          };
        });
      }),
    ),
  );
}
