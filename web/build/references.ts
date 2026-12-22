import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { parse } from 'yaml';
import {
  citationFields,
  bookshelfLink,
  createCitationLookup,
  disorderLinks,
  METHOD_CITATIONS,
  pubmedLink,
  REFERENCES_FILE,
  tourLink,
  type ReferenceLibrary,
  type Work,
} from '../src/lib/core/panels/citations.ts';
import type { DisorderEffects } from '../src/lib/core/catalog/disorder-effects.ts';
import type { CircuitData } from '../src/lib/core/learning/catalog.ts';
import { ASSET_BASE } from './site.ts';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));

/** A record of `data/reference-records.json`, as scripts/fetch_references.py writes it. */
interface FetchedRecord {
  type?: Work['type'];
  title: string;
  authors?: string[];
  editors?: string[];
  year: number;
  journal?: string | null;
  book?: string | null;
  volume?: string | null;
  issue?: string | null;
  pages?: string | null;
  publisher?: string | null;
  doi?: string | null;
  pmid?: string;
  nbk?: string;
}

/** What the library is built from, as read from the repository. */
export interface LibrarySources {
  records: Readonly<Record<string, FetchedRecord>>;
  /** Every published manifest. */
  manifests: readonly unknown[];
  /**
   * Every other link a view can cite: the tract catalogs' sources, the methods citations.ts names,
   * the deficit findings, the circuit tours and the disorders' studies.
   */
  links: readonly string[];
  /** `CITATION.cff`, parsed. */
  citation: {
    title: string;
    url: string;
    version: string;
    'date-released': string;
    authors: { 'family-names': string; 'given-names'?: string }[];
  };
  /** The DOI of every release, from the page's metadata (`web/index.html`); CITATION.cff's is one release's. */
  doi: string;
  /** The commit the site is built from. */
  commit: string;
  /** `docs/reference/references.md`. */
  bibliography: string;
}

const initials = (given: string) =>
  given
    .split(/[\s.-]+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase())
    .join('');

function workOf(record: FetchedRecord): Work {
  return {
    type: record.type ?? (record.nbk ? 'chapter' : 'article'),
    title: record.title,
    authors: record.authors ?? [],
    // Bookshelf ends a sole editor's list with "editor.".
    ...(record.editors && { editors: record.editors.filter((name) => name !== 'editor.') }),
    year: record.year,
    journal: record.journal ?? null,
    book: record.book ?? null,
    volume: record.volume ?? null,
    issue: record.issue ?? null,
    pages: record.pages ?? null,
    // Bookshelf's publisher ends in the year or the span: "Sinauer Associates; 2001".
    publisher: record.publisher?.replace(/;\s*\d{4}.*$/, '') ?? null,
    doi: record.doi ?? null,
    pmid: record.pmid ?? null,
    url: record.nbk ? bookshelfLink(record.nbk) : null,
  };
}

/** The DOI among the page's own structured data (schema.org `identifier`). */
function pageDoi(page: string): string {
  const [, data] = /<script type="application\/ld\+json">([^]*?)<\/script>/.exec(page)!;
  const { identifier } = JSON.parse(data!) as { identifier: string[] };
  const link = identifier.find((id) => id.startsWith('https://doi.org/'));
  if (!link) throw new Error('index.html names no DOI for Planum.');
  return link.slice('https://doi.org/'.length);
}

/** The acknowledgement the HCP terms require, quoted under its heading in the bibliography. */
function hcpAcknowledgement(bibliography: string): string {
  const lines = bibliography.split('\n');
  const heading = lines.findIndex((line) => line.startsWith('**Human Connectome Project.**'));
  const quote = lines.slice(heading + 1).find((line) => line.startsWith('> '));
  if (heading < 0 || !quote) throw new Error('references.md quotes no HCP acknowledgement.');
  return quote.slice(2);
}

/**
 * The records every citation of the published manifests and every other link names, with Planum
 * itself and the HCP acknowledgement. A cited work without a record stops the build.
 */
export function libraryFrom(sources: LibrarySources): ReferenceLibrary {
  const keysFor = createCitationLookup(sources.records);
  const cited = [
    ...sources.manifests.flatMap((manifest) => citationFields(manifest)),
    ...sources.links,
  ];
  const sorted = [...new Set(cited.flatMap(keysFor))].sort();
  const missing = sorted.filter((key) => !Object.hasOwn(sources.records, key));
  if (missing.length) {
    throw new Error(
      `data/reference-records.json has no record for ${missing.join(', ')}. ` +
        'Add each with `uv run python scripts/fetch_references.py --doi <DOI>` (or `--pmid <PMID>`).',
    );
  }
  const { citation } = sources;
  // A tree without git has no commit to name (vite.config.ts).
  const commit = /^[0-9a-f]{8}/.exec(sources.commit)?.[0];
  return {
    works: Object.fromEntries(sorted.map((key) => [key, workOf(sources.records[key]!)])),
    planum: {
      type: 'software',
      title: citation.title,
      authors: citation.authors.map((author) =>
        [author['family-names'], initials(author['given-names'] ?? '')].filter(Boolean).join(' '),
      ),
      year: Number(citation['date-released'].slice(0, 4)),
      journal: null,
      book: null,
      volume: null,
      issue: null,
      pages: null,
      publisher: null,
      doi: sources.doi,
      pmid: null,
      url: citation.url,
      version: commit ? `${citation.version}, commit ${commit}` : citation.version,
    },
    hcpAcknowledgement: hcpAcknowledgement(sources.bibliography),
  };
}

/** The library from the repository's own files, of the site built from `commit`. */
export function readLibrary(commit: string, root = repositoryRoot): ReferenceLibrary {
  const text = (path: string) => readFileSync(resolve(root, path), 'utf8');
  const index = JSON.parse(text('public/models/anatomies.json')) as { anatomies: { id: string }[] };
  const { references: findings } = parse(text('data/neuropsychology.yaml')) as {
    references: { pmid: string }[];
  };
  const { references: tours } = parse(text('data/circuits.yaml')) as Pick<
    CircuitData,
    'references'
  >;
  const studies = index.anatomies.flatMap(({ id }) =>
    (
      JSON.parse(text(`public/models/${id}/disorder-effects.json`)) as DisorderEffects
    ).disorders.flatMap(disorderLinks),
  );
  return libraryFrom({
    records: (
      JSON.parse(text('data/reference-records.json')) as { records: LibrarySources['records'] }
    ).records,
    manifests: index.anatomies.map(({ id }) =>
      JSON.parse(text(`public/models/${id}/manifest.json`)),
    ),
    links: [
      ...readdirSync(resolve(root, 'data'))
        .filter((file) => /^diffusion-.+\.yaml$/.test(file))
        .map((file) => (parse(text(`data/${file}`)) as { source: string }).source),
      ...METHOD_CITATIONS,
      ...findings.map(({ pmid }) => pubmedLink(pmid)),
      ...tours.map(tourLink),
      ...studies,
    ],
    citation: parse(text('CITATION.cff')) as LibrarySources['citation'],
    doi: pageDoi(text('web/index.html')),
    commit,
    bibliography: text('docs/reference/references.md'),
  });
}

/**
 * Writes `references.json`, the records the view's reference list reads, and fails the build when a
 * manifest cites a DOI or PMID with no record. The development server checks at start and serves the
 * library read afresh, so a fetched record shows on the next opening.
 */
export function referenceLibrary(commit: string): Plugin {
  let library: ReferenceLibrary;
  return {
    name: 'reference-library',
    buildStart() {
      library = readLibrary(commit);
    },
    configureServer(server) {
      server.middlewares.use(`${ASSET_BASE}${REFERENCES_FILE}`, (_request, response) => {
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(readLibrary(commit)));
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: REFERENCES_FILE, source: JSON.stringify(library) });
    },
  };
}
