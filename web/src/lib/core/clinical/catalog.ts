import type { Language, Manifest, Paint, Region, Rgb } from '../../types/index.ts';
import { nearest } from '../catalog/nearest.ts';
import { spellings } from '../spellings.ts';
import type { ClinicalAssociation, ClinicalData, ClinicalDeficit, ClinicalGroup } from './types.ts';
import { validateClinicalData } from './validate.ts';

/** An eponym matches with or without its possessive: "Weber's syndrome", "Weber syndrome". */
const normalize = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/'s?(?=\s|$)/g, '')
    .replace(/–/g, '-');

/** A name or keyword, its hyphens as spaces: "locked in" finds "Locked-in syndrome". */
const normalizeName = (value: string) => normalize(value).replace(/-/g, ' ').trim();

function required<T>(index: ReadonlyMap<string, T>, id: string, kind: string): T {
  const record = index.get(id);
  if (!record) throw new Error(`Unknown ${kind}: ${id}`);
  return record;
}

/** Deficits under their group, in the groups' authored order; a group with no match is left out. */
export function groupDeficits<G extends { id: string }, D extends { group: string }>(
  groups: readonly G[],
  deficits: readonly D[],
) {
  return groups
    .map((group) => ({ group, deficits: deficits.filter((deficit) => deficit.group === group.id) }))
    .filter((entry) => entry.deficits.length > 0);
}

/*
 * Each finding's colour, in citation order. The first three stay apart from one another and from
 * the cortex's tissue colour under every pair, in normal vision and simulated colour-vision
 * deficiency (OKLab ΔE at least 12 and 19). Past three no order can keep every pair apart, so the
 * key names each finding and shows one alone when chosen.
 */
export const FINDING_COLORS: readonly Rgb[] = [
  [57, 135, 229],
  [213, 81, 129],
  [0, 131, 0],
  [201, 133, 0],
  [98, 80, 214],
  [232, 123, 164],
];

type Mapped = { mappings: readonly { region: string }[] };

/**
 * A deficit's findings with their colours, and its paint: each mapped region in the colour of the
 * first finding that cites it, or only the regions of `finding` when one is chosen.
 */
export function findingPaint<A extends Mapped & { id: string }>(
  deficit: string,
  associations: readonly A[],
  finding: string | null = null,
): { findings: { association: A; color: Rgb }[]; paint: Paint } {
  if (associations.length > FINDING_COLORS.length) {
    throw new Error(`${deficit} has more findings than finding colours.`);
  }
  if (finding && !associations.some((association) => association.id === finding)) {
    throw new Error(`${deficit} has no finding ${finding}.`);
  }
  const findings = associations.map((association, index) => ({
    association,
    color: FINDING_COLORS[index],
  }));
  const colors = new Map<string, Rgb>();
  for (const { association, color } of findings) {
    if (finding && association.id !== finding) continue;
    for (const { region } of association.mappings)
      if (!colors.has(region)) colors.set(region, color);
  }
  return { findings, paint: { id: `deficit:${deficit}${finding ? `:${finding}` : ''}`, colors } };
}

/**
 * The teaching-set units each cited structure is drawn as there: those carrying its functions
 * (neuropsych-domains.json `units`), and a unit that is the whole of that one structure.
 */
function teachingStandIns(
  regions: readonly Region[],
  units: Readonly<Record<string, string>>,
): ReadonlyMap<string, readonly string[]> {
  const byId = new Map(regions.map((region) => [region.id, region]));
  const pairs = Object.entries(units);
  for (const { id, atlas, constituent_regions: sources, segmentation_volume_mm3 } of regions) {
    if (atlas !== 'learning' || sources?.length !== 1 || id in units) continue;
    // The caudal medulla has one source too, but is only a part of FreeSurfer's brainstem.
    if (segmentation_volume_mm3 !== byId.get(sources[0]!)?.segmentation_volume_mm3) continue;
    pairs.push([id, sources[0]!]);
  }
  const standIns = new Map<string, string[]>();
  for (const [unit, structure] of pairs) {
    standIns.set(structure, [...(standIns.get(structure) ?? []), unit]);
  }
  return standIns;
}

/** Every region a deficit's associations map, once each, in the order they are cited. */
export function mappedRegionIds(associations: readonly Mapped[]): string[] {
  return [
    ...new Set(associations.flatMap((association) => association.mappings.map((m) => m.region))),
  ];
}

/** A sign is often written with its side, which no deficit's name holds: "left hemianopia", "hémianopsie gauche". */
const withoutSide = (query: string) =>
  query.trim().replace(/^(?:left|right|gauche|droite?)\s+|\s+(?:left|right|gauche|droite?)$/gi, '');

export type ClinicalCatalog = ReturnType<typeof createClinicalCatalog>;

/** Whether a search key holds the words, or a structure's other French names in them. */
function matcher(query: string) {
  const terms = spellings(query).flatMap((words) => {
    const typed = normalize(words);
    // A hyphen alone names nothing, and an empty term would match everything.
    return [typed, normalizeName(words) || typed];
  });
  return (key: string) => terms.some((term) => key.includes(term));
}

// A finding keeps its hyphens: "word finding" names aphasia, not a study of "word-finding ability".
function searchTerm(text: string, source?: 'keyword' | 'finding' | 'network') {
  const key = source === 'finding' || source === 'network' ? normalize(text) : normalizeName(text);
  return { key, context: source ? { source, text } : null };
}

/** `complete`: the anatomy every record must resolve on; elsewhere one that names what it lacks is left out. */
export function createClinicalCatalog(
  data: ClinicalData,
  manifest: Pick<Manifest, 'regions'>,
  units: Readonly<Record<string, string>>,
  complete = true,
) {
  const { groups, deficits, references, associations, regions, unavailable } = validateClinicalData(
    data,
    manifest,
    complete,
  );
  const standIns = teachingStandIns(manifest.regions, units);
  const atlasOf = new Map(manifest.regions.map((region) => [region.id, region.atlas]));
  const byDeficit = new Map<string, ClinicalAssociation[]>(
    [...deficits.keys()].map((id) => [id, []]),
  );
  const byRegion = new Map<string, ClinicalAssociation[]>(
    [...regions.keys()].map((id) => [id, []]),
  );
  for (const association of associations.values()) {
    byDeficit.get(association.deficit)!.push(association);
    for (const mapping of association.mappings) byRegion.get(mapping.region)!.push(association);
  }

  const searchIndexes = new Map(
    (['en', 'fr'] as const).map((lang) => {
      const rows = [...deficits.values()].map((deficit) => {
        const name = searchTerm(deficit.name[lang]);
        // Prefer a match that the ordinary row already shows. Keep the original words of
        // each additional term so a result can say which one was found.
        const terms = [
          name,
          searchTerm(deficit.domain[lang]),
          ...deficit.aliases[lang].map((alias) => searchTerm(alias, 'keyword')),
          ...byDeficit
            .get(deficit.id)!
            .flatMap((a) => [
              searchTerm(a.title[lang], 'finding'),
              searchTerm(a.network[lang], 'network'),
            ]),
        ];
        return { deficit, name: name.key, terms };
      });
      return [lang, { rows, byId: new Map(rows.map((row) => [row.deficit.id, row])) }] as const;
    }),
  );

  const mapped = new Map([...byDeficit].map(([id, list]) => [id, mappedRegionIds(list)]));

  /** The deficits a query finds, and the words that found them: its side is set aside when the whole finds none. */
  function find(query: string, lang: Language): { words: string; deficits: ClinicalDeficit[] } {
    const { rows } = required(searchIndexes, lang, 'language');
    const matches = (words: string) => {
      const finds = matcher(words);
      return rows.filter((entry) => entry.terms.some(({ key }) => finds(key)));
    };
    const whole = matches(query);
    const words = whole.length ? query : withoutSide(query);
    const term = normalizeName(words);
    const deficits = (whole.length ? whole : matches(words))
      .sort(
        (a, b) =>
          Number(b.name === term) - Number(a.name === term) ||
          a.deficit.name[lang].localeCompare(b.deficit.name[lang], lang),
      )
      .map((entry) => entry.deficit);
    return { words, deficits };
  }

  const search = (query: string, lang: Language) => find(query, lang).deficits;

  return {
    revised: data.revised,
    /** Deficits this anatomy cannot place: a finding names a structure it does not have. */
    unavailable,
    groups: [...groups.values()] as ClinicalGroup[],
    /** Every finding, in authored order. */
    associations: [...associations.values()],
    get: (id: string) => required(deficits, id, 'deficit'),
    reference: (id: string) => required(references, id, 'reference'),
    forDeficit: (id: string) => required(byDeficit, id, 'deficit'),
    forRegion: (id: string) => required(byRegion, id, 'region'),
    mappedRegions: (id: string) => required(mapped, id, 'deficit'),
    /** The teaching-set regions a cited structure is drawn as there; none for most regions. */
    standIns: (id: string) => standIns.get(id) ?? [],
    /** The regions a cited one is drawn as: its teaching-set stand-ins, unless its own segmentation is shown. */
    drawnAs: (id: string, detail: string): readonly string[] =>
      (detail !== atlasOf.get(id) && standIns.get(id)) || [id],
    /** The findings and their paint, each stand-in in its structure's colour, the first finding's where two share one. */
    paint: (id: string, finding: string | null = null) => {
      const { findings, paint } = findingPaint(id, required(byDeficit, id, 'deficit'), finding);
      const colors = new Map(paint.colors);
      for (const [region, color] of paint.colors) {
        for (const standIn of standIns.get(region) ?? []) {
          if (!colors.has(standIn)) colors.set(standIn, color);
        }
      }
      return { findings, paint: { ...paint, colors } };
    },
    search,
    /** Only when neither the name nor the domain explains this result. */
    searchContext(id: string, query: string, lang: Language) {
      const index = required(searchIndexes, lang, 'language');
      const { terms } = required(index.byId, id, 'deficit');
      const hit = (words: string) => {
        const finds = matcher(words);
        return terms.find(({ key }) => finds(key));
      };
      return (hit(query) ?? hit(withoutSide(query)))?.context ?? null;
    },
    grouped(query: string, lang: Language) {
      const { words, deficits: matches } = find(query, lang);
      const sections = groupDeficits([...groups.values()], matches);
      // Search ranks an exact name first. Keep it first after grouping, with its own heading
      // and neighbours. Browsing and partial matches retain the authored group order.
      const first = matches[0];
      if (first && normalizeName(first.name[lang]) === normalizeName(words)) {
        const index = sections.findIndex(({ group }) => group.id === first.group);
        if (index > 0) sections.unshift(...sections.splice(index, 1));
      }
      return sections;
    },
    /** The deficit name or alias a query that matched nothing most likely misspells. */
    nearest(query: string, lang: Language) {
      const names = [...deficits.values()].flatMap((deficit) => [
        deficit.name[lang],
        ...deficit.aliases[lang],
      ]);
      return nearest(query, names) ?? nearest(withoutSide(query), names);
    },
  };
}
