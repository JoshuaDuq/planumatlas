import type { CutMode, Explorer, Manifest, Paint, SurfaceColor } from '../../types/index.ts';
import { SCAN_ANATOMY } from '../assets/local-anatomy.ts';
import { readIn } from '../coordinates/spaces.ts';
import type { Disorder } from '../catalog/disorder-effects.ts';
import type { TractCatalog } from '../diffusion/catalogs.ts';
import type { CircuitReference } from '../learning/catalog.ts';

/** One cited work, as the build writes it to `references.json` (build/references.ts). */
export interface Work {
  type: 'article' | 'chapter' | 'dataset' | 'software';
  title: string;
  /** PubMed's form, "Van Essen DC"; a name that is not in it (a group's) is kept whole. */
  authors: readonly string[];
  /** A book chapter's, where Bookshelf gives them; "et al." ends a list it shortens. */
  editors?: readonly string[];
  year: number | null;
  journal: string | null;
  book: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  publisher: string | null;
  doi: string | null;
  pmid: string | null;
  url: string | null;
  /** Of Planum alone: the release and commit the site is built from, and the day it was read. */
  version?: string;
  accessed?: string;
}

export interface ReferenceLibrary {
  /** Keyed as `data/reference-records.json` keys them: `pmid:…`, `doi:…` or `nbk:…`. */
  works: Readonly<Record<string, Work>>;
  /** Planum itself, from `CITATION.cff` and the page's own metadata. */
  planum: Work;
  /** The wording the HCP data use terms require (`docs/reference/references.md`, Acknowledgements). */
  hcpAcknowledgement: string;
}

/** Where the site serves the library, beside the page (build/references.ts writes it). */
export const REFERENCES_FILE = 'references.json';

/** The library, revalidated at each request so it always matches the manifest the deploy publishes. */
export async function fetchReferenceLibrary(base: string): Promise<ReferenceLibrary> {
  const response = await fetch(`${base}${REFERENCES_FILE}`, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${REFERENCES_FILE}: HTTP ${response.status}`);
  return (await response.json()) as ReferenceLibrary;
}

/** What on screen a work is behind, in the order the list gives them. */
export const BEHIND = [
  'planum',
  'subject',
  'atlas',
  'colouring',
  'internal',
  'spinalCord',
  'function',
  'deficit',
  'tour',
  'tracts',
  'strokeCases',
  'visualField',
  'bodyMap',
  'languageNetwork',
  'coordinate',
  'overlay',
] as const;
export type Behind = (typeof BEHIND)[number];

/** One citation as a section publishes it, and what on screen it is behind. */
export interface Cited {
  behind: Behind;
  citation: string;
}

/** What is on screen, as the reference list reads it. */
export interface OnScreen {
  atlas: string;
  /** The additional atlas whose borders are drawn over the base atlas. */
  atlasBorders?: string | null;
  surfaceColor: SurfaceColor;
  /** The paint over the colouring, on the surface and the cut faces; null without one. */
  paint: Paint | null;
  cut: CutMode;
  detail: string;
  internalVisible: boolean;
  /** SegmentAAN's nuclei are downloaded, so the internal anatomy draws them. */
  arousalNuclei: boolean;
  spinalCordVisible: boolean;
  explorer: Explorer;
  selectedFunction: string | null;
  /** The connectivity seed while its paint is drawn; null when lifted or not shown. */
  connectivitySeed: string | null;
  /** The drawn disorder, for its studies; null when its paint is lifted or not shown. */
  disorder: Pick<Disorder, 'measures'> | null;
  /** The open deficit's references as DOI links; null when no deficit is open in front. */
  deficit: readonly string[] | null;
  /** The open circuit tour's references; null when no tour is open in front. */
  tour: readonly Pick<CircuitReference, 'pmid' | 'nbk'>[] | null;
  /** The drawn tracts' catalog and which of its bundles, or null when none are drawn. */
  tracts: (Pick<TractCatalog, 'id' | 'source'> & { bundles: readonly string[] }) | null;
  strokeCases: boolean;
  visualFieldMap: boolean;
  bodyMap: boolean;
  languageNetwork: boolean;
  /** The placed coordinate's chosen space, and whether its report is open; null without one. */
  coordinate: { space: string; reported: boolean } | null;
  /** The chosen space of each of the reader's maps drawn. */
  overlays: readonly string[];
}

export interface ViewCitations {
  cited: readonly Cited[];
  /** An HCP-derived layer is shown, so the acknowledgement the HCP terms require goes with the list. */
  hcp: boolean;
}

const DOI_URL = 'https://doi.org/';
const PUBMED_URL = /^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)\/?$/;
const BOOKSHELF_URL = /^https:\/\/www\.ncbi\.nlm\.nih\.gov\/books\/(NBK\d+)\/$/;
export const pubmedLink = (pmid: string | number) => `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
export const bookshelfLink = (nbk: string) => `https://www.ncbi.nlm.nih.gov/books/${nbk}/`;
/** A tour reference's PubMed record, else its Bookshelf chapter. */
export const tourLink = ({ pmid, nbk }: Pick<CircuitReference, 'pmid' | 'nbk'>) =>
  pmid ? pubmedLink(pmid) : bookshelfLink(nbk!);
/** The studies a disorder's measures come from. */
export const disorderLinks = ({ measures }: Pick<Disorder, 'measures'>) =>
  Object.values(measures).map((study) => pubmedLink(study.pmid));

// Works behind a view that no manifest or catalog cites.
/** The release of an atlas, beside its paper: Julich-Brain 3.1, and HCP-MMP's projection to fsaverage. */
const ATLAS_DATA: Partial<Record<string, string>> = {
  julich: 'https://doi.org/10.25493/KNSN-XB4',
  'hcp-mmp': 'https://doi.org/10.6084/m9.figshare.3498446.v2',
};
/** The published brains' segmentations no cut atlas names: FreeSurfer's aseg and CerebNet's lobules. */
const SEGMENTATIONS: Partial<Record<string, string>> = {
  aseg: 'https://doi.org/10.1016/S0896-6273(02)00569-X',
  cerebnet: 'https://doi.org/10.1016/j.neuroimage.2022.119703',
};
/** Cortical thickness as FreeSurfer measures it (Fischl and Dale 2000). */
const THICKNESS = 'https://doi.org/10.1073/pnas.200033797';
/** RecoBundles, and the HCP842 atlas it recognised CDMD's bundles with. */
const RECOBUNDLES = [
  'https://doi.org/10.1016/j.neuroimage.2017.07.015',
  'https://doi.org/10.1016/j.neuroimage.2018.05.027',
];
const TRACTSEG = 'https://doi.org/10.1016/j.neuroimage.2018.07.070';
/** CDMD's bundles that TractSeg segmented (`provenance.json`); RecoBundles recognised the others. */
const TRACTSEG_BUNDLES = /^(?:slf[123]|callosum|mcp|icp|atr)\b/;
/** What named the drawn bundles; the template's are named by the atlas it cites. */
function tractMethods({ id, bundles }: NonNullable<OnScreen['tracts']>): readonly string[] {
  if (id === SCAN_ANATOMY) return [TRACTSEG];
  if (id !== 'cdmd-sub-013') return [];
  const segmented = bundles.filter((bundle) => TRACTSEG_BUNDLES.test(bundle));
  return [
    ...(segmented.length < bundles.length ? RECOBUNDLES : []),
    ...(segmented.length ? [TRACTSEG] : []),
  ];
}
const HCP_TRACTS = 'mni152-hcp1065';
/** What segments a reader's T1, what fits its surfaces, and what suggests a lesion's outline on it. */
const BRAINCHOP = 'https://doi.org/10.52294/001c.123059';
const TOPOFIT = pubmedLink(37220495);
const SYNTHSTROKE = 'https://doi.org/10.59275/j.melba.2025-f3g6';
/** Each of them, for the library the build writes. */
export const METHOD_CITATIONS: readonly string[] = [
  ...Object.values(ATLAS_DATA),
  ...Object.values(SEGMENTATIONS),
  THICKNESS,
  ...RECOBUNDLES,
  TRACTSEG,
  BRAINCHOP,
  TOPOFIT,
  SYNTHSTROKE,
].map((citation) => citation!);

/**
 * The works one citation field names: its DOI and PubMed links, where a field may list several
 * separated by commas or semicolons. Any other text (a repository, a tool's page) names no work.
 * scripts/fetch_references.py reads the fields the same way.
 */
export function identifiersOf(citation: string): { dois: string[]; pmids: string[] } {
  const parts = citation.split(/[,;]\s+/);
  return {
    dois: parts
      .filter((part) => part.startsWith(DOI_URL))
      .map((part) => part.slice(DOI_URL.length).toLowerCase()),
    pmids: parts.flatMap((part) => PUBMED_URL.exec(part)?.[1] ?? []),
  };
}

/** Resolve a citation to record keys. A work listed by PMID may also be cited by DOI. */
export function createCitationLookup(
  records: Readonly<Record<string, { doi?: string | null }>>,
): (citation: string) => string[] {
  const byDoi = new Map(
    Object.entries(records).flatMap(([key, record]) =>
      record.doi ? [[record.doi, key] as const] : [],
    ),
  );
  return (citation) => {
    const chapter = BOOKSHELF_URL.exec(citation)?.[1];
    if (chapter) return [`nbk:${chapter}`];
    const { dois, pmids } = identifiersOf(citation);
    return [
      ...dois.map((doi) => byDoi.get(doi) ?? `doi:${doi}`),
      ...pmids.map((pmid) => `pmid:${pmid}`),
    ];
  };
}

/** A manifest field that cites (scripts/fetch_references.py `CITATION_KEYS`). */
export const isCitationField = (key: string) =>
  ['citation', 'citations', 'doi', 'source_url'].includes(key) || key.endsWith('_citation');

/** Every citation field's text in a published record, however deep. */
export function citationFields(value: unknown, key = ''): string[] {
  if (Array.isArray(value)) return value.flatMap((inner) => citationFields(inner, key));
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).flatMap(([inner, field]) => citationFields(field, inner));
  }
  return typeof value === 'string' && isCitationField(key) ? [value] : [];
}

type Section = { citation?: string; citations?: string[] } | undefined;
const citationsOf = (section: Section) =>
  section ? [...(section.citation ? [section.citation] : []), ...(section.citations ?? [])] : [];

/** The citations behind what is on screen, in the order of `BEHIND`; Planum itself is not among them. */
export function viewCitations(manifest: Partial<Manifest>, view: OnScreen): ViewCitations {
  const cited: Cited[] = [];
  const add = (behind: Behind, citations: readonly (string | undefined)[]) => {
    for (const citation of citations) if (citation) cited.push({ behind, citation });
  };
  // A reader's T1 is segmented and fitted in the browser; a subject folder's labels are its own.
  const cortex = manifest.scan_statistics?.cortex;
  const segmentation = (id: string) =>
    manifest.cut_atlases?.find((atlas) => atlas.id === id)?.citation ??
    (cortex === undefined ? SEGMENTATIONS[id] : undefined);
  const supplemental = (id: string) =>
    manifest.supplemental_layers?.find((layer) => layer.id === id)?.citations ?? [];

  add('subject', [
    manifest.anatomy?.source_url,
    manifest.coordinate_spaces?.spaces.find((space) => space.native)?.doi,
    cortex !== undefined && cortex !== 'subject' ? BRAINCHOP : undefined,
    cortex === 'fitted' ? TOPOFIT : undefined,
    manifest.scan_statistics?.lesion === 'suggestion' ? SYNTHSTROKE : undefined,
  ]);
  // A cut samples the atlas, the colouring's map or the internal anatomy's labels, each cited there.
  add(
    'atlas',
    [view.atlas, view.atlasBorders].flatMap((id) => [
      manifest.atlases?.find((atlas) => atlas.id === id)?.citation,
      id ? ATLAS_DATA[id] : undefined,
    ]),
  );
  const networks = manifest.networks as
    { citation?: string; parcellation?: { citation?: string } } | undefined;
  const colouring = {
    // A cut face takes the striatum's colours from its own voxels' networks.
    network: [
      networks?.citation,
      networks?.parcellation?.citation,
      view.cut !== 'off' && !view.paint ? manifest.striatal_networks?.citation : undefined,
    ],
    'network-17': [manifest.networks_17?.citation, manifest.networks_17?.parcellation.citation],
    'cab-np': citationsOf(manifest.cab_np as Section),
    territory: [manifest.arterial_territories?.citation],
    striatal: [manifest.striatal_networks?.citation],
    cerebellar: [manifest.cerebellar_functions?.citation],
    thickness: [THICKNESS],
  } as Partial<Record<SurfaceColor, (string | undefined)[]>>;
  add('colouring', colouring[view.surfaceColor] ?? []);
  if (view.explorer === 'anatomy' && view.connectivitySeed) {
    add('colouring', citationsOf(manifest.functional_connectivity as Section));
  }
  if (view.explorer === 'anatomy' && view.disorder) {
    add('colouring', [
      ...disorderLinks(view.disorder),
      ...citationsOf(manifest.disorder_effects as Section),
    ]);
  }
  if (view.internalVisible) {
    // A level built from several segmentations (the learning set) cites each one, and a level that
    // also draws another's structures (NextBrain, the lobules, ventricles and callosum) cites theirs.
    const level = manifest.detail_levels?.find(({ id }) => id === view.detail);
    const also = manifest.regions?.filter((region) => region.also_drawn_in?.includes(view.detail));
    const sources = new Set([
      ...Object.keys(level?.source_grids ?? { [view.detail]: null }),
      ...(also ?? []).map((region) => region.source_atlas ?? region.atlas!),
    ]);
    add('internal', [...sources].map(segmentation));
    if (view.arousalNuclei) add('internal', supplemental('aan'));
  }
  if (view.spinalCordVisible) add('spinalCord', supplemental('pam50'));
  if (view.explorer === 'functions' && view.selectedFunction) {
    add('function', citationsOf(manifest.neuropsych_domains as Section));
    if (view.selectedFunction.startsWith('term:')) {
      add('function', citationsOf(manifest.neurosynth_terms as Section));
    }
  }
  add('deficit', view.deficit ?? []);
  add('tour', (view.tour ?? []).map(tourLink));
  if (view.tracts) {
    add('tracts', [view.tracts.source, ...tractMethods(view.tracts)]);
  }
  if (view.strokeCases) add('strokeCases', manifest.stroke_cases?.citations ?? []);
  if (view.visualFieldMap) {
    // The map names the cortex it reads by Wang et al.'s areas.
    add('visualField', [
      manifest.retinotopy?.citation,
      manifest.retinotopy?.method_citation,
      manifest.retinotopy?.template_citation,
      manifest.retinotopy?.visual_areas.citation,
    ]);
  }
  if (view.bodyMap) add('bodyMap', manifest.body_map?.citations ?? []);
  if (view.languageNetwork) add('languageNetwork', manifest.language_network?.citations ?? []);
  // A scan's own space has no work to cite.
  const template = (space: string) => readIn(manifest.coordinate_spaces!, space);
  if (view.coordinate) {
    const { id, doi } = template(view.coordinate.space);
    add('coordinate', [doi]);
    if (view.coordinate.reported && id === manifest.julich_probabilities?.space) {
      add('coordinate', [
        manifest.atlases?.find((atlas) => atlas.id === 'julich')?.citation,
        ATLAS_DATA['julich'],
      ]);
    }
  }
  add(
    'overlay',
    view.overlays.map((space) => template(space).doi),
  );
  const hcp =
    view.tracts?.id === HCP_TRACTS ||
    view.atlas === 'hcp-mmp' ||
    view.atlasBorders === 'hcp-mmp' ||
    view.surfaceColor === 'cab-np' ||
    (view.explorer === 'anatomy' && view.connectivitySeed !== null) ||
    view.visualFieldMap ||
    view.bodyMap;
  return { cited, hcp };
}

/** One work on the list, and everything on screen it is behind. */
export interface ListedWork {
  key: string;
  work: Work;
  behind: Behind[];
}

/**
 * Planum as read on `accessed` (an ISO 8601 day), then each work the citations name, once, with
 * every part of the view it is behind. A citation the library lacks fails: the build refuses a
 * manifest whose citations have no record.
 */
export function viewReferences(
  { cited }: Pick<ViewCitations, 'cited'>,
  library: ReferenceLibrary,
  accessed: string,
): ListedWork[] {
  const keysFor = createCitationLookup(library.works);
  const planum = { ...library.planum, accessed };
  const listed = new Map<string, ListedWork>([
    ['planum', { key: 'planum', work: planum, behind: ['planum'] }],
  ]);
  for (const { behind, citation } of cited) {
    for (const key of keysFor(citation)) {
      const work = library.works[key];
      if (!work) throw new Error(`references.json has no record for ${key}.`);
      const entry = listed.get(key) ?? { key, work, behind: [] };
      if (!entry.behind.includes(behind)) entry.behind.push(behind);
      listed.set(key, entry);
    }
  }
  return [...listed.values()];
}

// Formats. Each takes the listed works and gives the text a reader saves or pastes.

const NAME = /^(.+) (\p{Lu}{1,4})(?: (Jr|Sr|2nd|3rd|II|III|IV))?$/u;

/** A PubMed-form name's parts; null for a name kept whole. */
function nameParts(author: string) {
  const match = NAME.exec(author);
  return match ? { family: match[1]!, initials: [...match[2]!], suffix: match[3] ?? null } : null;
}

const pageRange = (pages: string) => pages.split(/\s*[-–]\s*/);
const doiLink = (work: Work) => (work.doi ? `${DOI_URL}${work.doi}` : null);
/** Where a reader finds the work: its DOI, else its PubMed page, else its own address. */
export const linkOf = (work: Work) =>
  doiLink(work) ?? (work.pmid ? pubmedLink(work.pmid) : null) ?? work.url;

/** Vancouver's six authors before "et al.", in PubMed's form. */
const authorLine = (authors: readonly string[]) =>
  authors.length > 6 ? `${authors.slice(0, 6).join(', ')}, et al.` : authors.join(', ');
const sentence = (text: string) => (/[.?!]$/.test(text) ? text : `${text}.`);
/** What a work that is not a paper is, named in its line and its BibTeX note. */
const KINDS: Partial<Record<Work['type'], string>> = { dataset: 'Dataset', software: 'Software' };

/** One work as a reference list cites it, in the style the manifest's own citations use, without its link. */
export function citationOf(work: Work): string {
  const kind = KINDS[work.type];
  const title = `${work.title}${kind ? ` [${kind.toLowerCase()}]` : ''}`;
  const year = work.year === null ? '' : ` (${work.year})`;
  // A work without authors is dated after its title.
  const parts = work.authors.length
    ? [year ? authorLine(work.authors) + year : sentence(authorLine(work.authors)), sentence(title)]
    : [sentence(title + year)];
  if (work.type === 'article' && work.journal) {
    const issue = work.issue ? `(${work.issue})` : '';
    const pages = work.pages ? `:${pageRange(work.pages).join('–')}` : '';
    parts.push(sentence(`${work.journal}${work.volume ? ` ${work.volume}${issue}` : ''}${pages}`));
  } else if (work.type === 'chapter' && work.book) {
    const editors = work.editors ? `${authorLine(work.editors)} (eds) ` : '';
    parts.push(sentence(`In: ${editors}${work.book}`));
  }
  if (work.type !== 'article' && work.publisher) parts.push(sentence(work.publisher));
  if (work.version) parts.push(sentence(`Version ${work.version}`));
  if (work.accessed) parts.push(sentence(`${work.url}, accessed ${work.accessed}`));
  return parts.filter(Boolean).join(' ');
}

/** The list as plain text: one work a line with its link, then the acknowledgement it carries. */
export function referenceText(
  listed: readonly ListedWork[],
  acknowledgement: string | null,
): string {
  const lines = listed.map(({ work }) =>
    [citationOf(work), linkOf(work)].filter(Boolean).join(' '),
  );
  return `${[...lines, ...(acknowledgement ? ['', acknowledgement] : [])].join('\n')}\n`;
}

const LATEX: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};
/** Text with TeX's special characters escaped. */
const latex = (text: string) =>
  text.replace(/[\\{}&%$#_~^]/g, (char) => LATEX[char] ?? `\\${char}`);
/** A DOI or URL stays verbatim, as BibTeX styles print it; one with a brace would end its field. */
const verbatim = (text: string) => {
  if (/[{}]/.test(text)) throw new Error(`Cannot write ${text} in BibTeX.`);
  return text;
};

function bibName(author: string) {
  if (author === 'et al.') return 'others';
  const parts = nameParts(author);
  if (!parts) return `{${latex(author)}}`;
  const given = parts.initials.map((initial) => `${initial}.`).join(' ');
  return [latex(parts.family), ...(parts.suffix ? [parts.suffix] : []), given].join(', ');
}

/** Each entry's key: its first author's surname and year, lettered where two would share one. */
function bibKeys(listed: readonly ListedWork[]): string[] {
  const seen = new Map<string, number>();
  return listed.map(({ key, work }) => {
    if (key === 'planum') return 'planum';
    const first = work.authors[0] ?? work.editors?.[0] ?? work.title;
    const surname = (nameParts(first)?.family ?? first)
      .normalize('NFD')
      .replace(/[^A-Za-z]/g, '')
      .toLowerCase();
    const base = `${surname || 'anon'}${work.year ?? ''}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count ? `${base}${String.fromCharCode(97 + count)}` : base;
  });
}

const BIB_TYPES: Record<Work['type'], string> = {
  article: 'article',
  chapter: 'incollection',
  dataset: 'misc',
  software: 'misc',
};

/** The list as BibTeX: one entry a work, titles braced so their capitals stay. */
export function bibtex(listed: readonly ListedWork[]): string {
  const keys = bibKeys(listed);
  return listed
    .map(({ work }, index) => {
      const fields: [string, string | null][] = [
        ['author', work.authors.length ? work.authors.map(bibName).join(' and ') : null],
        ['editor', work.editors ? work.editors.map(bibName).join(' and ') : null],
        ['title', `{${latex(work.title)}}`],
        ['journal', work.type === 'article' && work.journal ? latex(work.journal) : null],
        ['booktitle', work.book ? latex(work.book) : null],
        ['publisher', work.type !== 'article' && work.publisher ? latex(work.publisher) : null],
        ['year', work.year === null ? null : String(work.year)],
        ['volume', work.volume ? latex(work.volume) : null],
        ['number', work.issue ? latex(work.issue) : null],
        ['pages', work.pages ? latex(pageRange(work.pages).join('--')) : null],
        ['doi', work.doi ? verbatim(work.doi) : null],
        ['pmid', work.pmid],
        ['version', work.version ? latex(work.version) : null],
        ['url', (!work.doi || work.accessed) && work.url ? verbatim(work.url) : null],
        ['urldate', work.accessed ?? null],
        // Plain BibTeX prints neither `version` nor `urldate`.
        [
          'note',
          [
            KINDS[work.type],
            work.version && `version ${latex(work.version)}`,
            work.accessed && `accessed ${work.accessed}`,
          ]
            .filter(Boolean)
            .join(', ') || null,
        ],
      ];
      const body = fields
        .filter((field): field is [string, string] => field[1] !== null)
        .map(([name, value]) => `  ${name} = {${value}},`);
      return `@${BIB_TYPES[work.type]}{${keys[index]},\n${body.join('\n')}\n}\n`;
    })
    .join('\n');
}

const RIS_TYPES: Record<Work['type'], string> = {
  article: 'JOUR',
  chapter: 'CHAP',
  dataset: 'DATA',
  software: 'COMP',
};

function risName(author: string) {
  const parts = nameParts(author);
  if (!parts) return author;
  const given = parts.initials.map((initial) => `${initial}.`).join('');
  return [parts.family, given, parts.suffix].filter(Boolean).join(', ');
}

/** The list as RIS, with the format's CRLF line ends. */
export function ris(listed: readonly ListedWork[]): string {
  return listed
    .map(({ work }) => {
      const [first, last] = work.pages ? pageRange(work.pages) : [];
      const tags: [string, string | null | undefined][] = [
        ['TY', RIS_TYPES[work.type]],
        ...work.authors.map((author): [string, string] => ['AU', risName(author)]),
        ...(work.editors ?? [])
          .filter((editor) => editor !== 'et al.')
          .map((editor): [string, string] => ['A2', risName(editor)]),
        ['TI', work.title],
        ['T2', work.journal ?? work.book],
        ['PY', work.year === null ? null : String(work.year)],
        ['VL', work.volume],
        ['IS', work.issue],
        ['SP', first],
        ['EP', last],
        ['PB', work.type === 'article' ? null : work.publisher],
        ['ET', work.version],
        ['DO', work.doi],
        ['UR', work.accessed ? work.url : linkOf(work)],
        ['Y2', work.accessed?.replaceAll('-', '/')],
        ['ER', ''],
      ];
      return tags
        .filter((tag): tag is [string, string] => tag[1] !== null && tag[1] !== undefined)
        .map(([tag, value]) => `${tag}  - ${value}`)
        .join('\r\n');
    })
    .map((entry) => `${entry}\r\n`)
    .join('\r\n');
}
