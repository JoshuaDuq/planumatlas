import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Manifest } from '../../types/index.ts';
import tracking from '../../../../../public/diffusion/cdmd-sub-013/provenance.json';
import { SCAN_ANATOMY } from '../assets/local-anatomy.ts';
import type { Disorder } from '../catalog/disorder-effects.ts';
import { tractCatalog } from '../diffusion/catalogs.ts';
import { readRepoJson } from '../../../../test/repo.ts';
import {
  bibtex,
  citationFields,
  citationOf,
  identifiersOf,
  referenceText,
  ris,
  viewCitations,
  viewReferences,
  type ListedWork,
  type OnScreen,
  type ReferenceLibrary,
  type Work,
} from './citations.ts';
import { referenceListRows } from './provenance.ts';

const NONE = {
  journal: null,
  book: null,
  volume: null,
  issue: null,
  pages: null,
  publisher: null,
  doi: null,
  pmid: null,
  url: null,
};
const destrieux: Work = {
  ...NONE,
  type: 'article',
  title:
    'Automatic parcellation of human cortical gyri and sulci using standard anatomical nomenclature',
  authors: ['Destrieux C', 'Fischl B', 'Dale A', 'Halgren E'],
  year: 2010,
  journal: 'NeuroImage',
  volume: '53',
  issue: '1',
  pages: '1-15',
  doi: '10.1016/j.neuroimage.2010.06.010',
  pmid: '20547229',
};
const mills: Work = {
  ...NONE,
  type: 'dataset',
  title: 'HCP-MMP1.0 projected on fsaverage',
  authors: ['Mills K'],
  year: 2016,
  publisher: 'figshare',
  doi: '10.6084/m9.figshare.3498446.v2',
};
const planum: Work = {
  ...NONE,
  type: 'software',
  title: 'Planum',
  authors: ['Duquette J'],
  year: 2026,
  doi: '10.5281/zenodo.24428325',
  url: 'https://planumatlas.com',
  version: '0.1.3, commit 8891dad5',
  accessed: '2026-12-21',
};
/** A Bookshelf chapter, as the build writes it. */
const chapter: Work = {
  ...NONE,
  type: 'chapter',
  title: 'Central Visual Pathways',
  authors: [],
  editors: ['Purves D', 'Augustine GJ', 'Fitzpatrick D', 'et al.'],
  year: 2001,
  book: 'Neuroscience. 2nd edition',
  publisher: 'Sunderland (MA): Sinauer Associates',
  url: 'https://www.ncbi.nlm.nih.gov/books/NBK11034/',
};
const listed = (...works: Work[]): ListedWork[] =>
  works.map((work, index) => ({ key: `k${index}`, work, behind: ['atlas'] }));

test('a citation field names the DOIs and PubMed records it links, and nothing else', () => {
  assert.deepEqual(
    identifiersOf(
      'https://doi.org/10.1016/S1053-8119(09)70884-5; https://doi.org/10.1016/j.neuroimage.2005.02.018',
    ),
    { dois: ['10.1016/s1053-8119(09)70884-5', '10.1016/j.neuroimage.2005.02.018'], pmids: [] },
  );
  assert.deepEqual(
    identifiersOf('https://github.com/MICA-MNI/ENIGMA, https://pubmed.ncbi.nlm.nih.gov/34194050/'),
    { dois: [], pmids: ['34194050'] },
  );
  assert.deepEqual(
    identifiersOf('Fonov VS, Evans AC (2009) Unbiased templates. NeuroImage 47:S102'),
    {
      dois: [],
      pmids: [],
    },
  );
});

test('the citation fields are citation, citations, doi, source_url and any *_citation, however deep', () => {
  const record = {
    citation: 'a',
    url: 'not a citation',
    anatomy: { source_url: 'b', label: 'c' },
    retinotopy: { method_citation: 'd' },
    spaces: [{ doi: 'e', citation: 'f' }],
    layers: [{ citations: ['g', 'h'], license_url: 'i' }],
  };
  assert.deepEqual(citationFields(record).sort(), ['a', 'b', 'd', 'e', 'f', 'g', 'h']);
});

const opening: OnScreen = {
  atlas: 'destrieux',
  surfaceColor: 'atlas',
  paint: null,
  cut: 'off',
  detail: 'learning',
  internalVisible: true,
  arousalNuclei: false,
  spinalCordVisible: false,
  explorer: 'anatomy',
  selectedFunction: null,
  connectivitySeed: null,
  disorder: null,
  deficit: null,
  tour: null,
  tracts: null,
  strokeCases: false,
  visualFieldMap: false,
  bodyMap: false,
  languageNetwork: false,
  coordinate: null,
  overlays: [],
};
const manifest = {
  anatomy: { source_url: 'https://doi.org/10.1/subject' },
  atlases: [
    { id: 'destrieux', citation: 'https://doi.org/10.1/destrieux' },
    { id: 'hcp-mmp', citation: 'https://doi.org/10.1/glasser' },
  ],
  cut_atlases: [
    { id: 'hcp-mmp', citation: 'https://doi.org/10.1/glasser' },
    { id: 'nextbrain', citation: 'https://doi.org/10.1/nextbrain' },
    { id: 'arterial', citation: 'https://doi.org/10.1/liu' },
  ],
  detail_levels: [
    { id: 'aseg' },
    { id: 'nextbrain' },
    { id: 'learning', source_grids: { nextbrain: {}, aseg: {}, cerebnet: {} } },
  ],
  regions: [
    { atlas: 'nextbrain' },
    { atlas: 'learning', source_atlas: 'cerebnet', also_drawn_in: ['nextbrain'] },
    { atlas: 'learning', source_atlas: 'aseg', also_drawn_in: ['nextbrain'] },
    { atlas: 'learning', source_atlas: 'aseg', also_drawn_in: ['nextbrain'] },
  ],
  networks: {
    citation: 'https://doi.org/10.1/yeo',
    parcellation: { citation: 'https://doi.org/10.1/schaefer' },
  },
  networks_17: {
    citation: 'https://doi.org/10.1/yeo',
    parcellation: { citation: 'https://doi.org/10.1/schaefer' },
  },
  cab_np: { citation: 'https://doi.org/10.1/ji' },
  arterial_territories: { citation: 'https://doi.org/10.1/liu' },
  striatal_networks: { citation: 'https://doi.org/10.1/choi' },
  cerebellar_functions: { citation: 'https://doi.org/10.1/nettekoven' },
  functional_connectivity: {
    citations: ['https://doi.org/10.1/domhof-data', 'https://pubmed.ncbi.nlm.nih.gov/34746628/'],
  },
  disorder_effects: { citations: ['https://pubmed.ncbi.nlm.nih.gov/34194050/'] },
  supplemental_layers: [
    { id: 'pam50', citations: ['https://doi.org/10.1/pam50'] },
    { id: 'aan', citations: ['https://doi.org/10.1/olchanyi'] },
  ],
  neuropsych_domains: {
    citations: ['https://doi.org/10.1/glasser', 'https://doi.org/10.1/neurosynth'],
  },
  neurosynth_terms: { citations: ['https://doi.org/10.1/neurosynth'] },
  stroke_cases: { citations: ['https://doi.org/10.1/arc'] },
  retinotopy: {
    citation: 'https://doi.org/10.1/benson18',
    method_citation: 'https://doi.org/10.1/benson14',
    template_citation: 'https://doi.org/10.1/winawer',
    visual_areas: { citation: 'https://doi.org/10.1/wang' },
  },
  body_map: {
    citations: [
      'https://doi.org/10.1/barch',
      'https://doi.org/10.1/vanessen',
      'https://doi.org/10.1/wu',
    ],
  },
  language_network: { citations: ['https://doi.org/10.1/lipkin'] },
} as unknown as Partial<Manifest>;
const ASEG = 'https://doi.org/10.1016/S0896-6273(02)00569-X';
const CEREBNET = 'https://doi.org/10.1016/j.neuroimage.2022.119703';
const cited = (view: Partial<OnScreen>) =>
  viewCitations(manifest, { ...opening, ...view }).cited.map(
    ({ behind, citation }) => `${behind} ${citation.replace('https://doi.org/10.1/', '')}`,
  );

test('the opening view cites its subject, its atlas and the segmentations its internal anatomy is built from', () => {
  assert.deepEqual(cited({}), [
    'subject subject',
    'atlas destrieux',
    'internal nextbrain',
    `internal ${ASEG}`,
    `internal ${CEREBNET}`,
  ]);
  assert.deepEqual(cited({ detail: 'aseg' }).slice(2), [`internal ${ASEG}`]);
  // NextBrain's level draws the lobules, ventricles and callosum of the learning set too.
  assert.deepEqual(cited({ detail: 'nextbrain' }).slice(2), [
    'internal nextbrain',
    `internal ${CEREBNET}`,
    `internal ${ASEG}`,
  ]);
  assert.equal(viewCitations(manifest, opening).hcp, false);
});

test('each colouring and paint cites its own source', () => {
  assert.deepEqual(cited({ surfaceColor: 'network' }).slice(2, 4), [
    'colouring yeo',
    'colouring schaefer',
  ]);
  // A cut face paints the striatum by Choi's voxels, unless a paint covers the colouring.
  const cut = { surfaceColor: 'network', cut: 'coronal' } as const;
  assert.deepEqual(cited(cut).slice(2, 5), [
    'colouring yeo',
    'colouring schaefer',
    'colouring choi',
  ]);
  assert.ok(!cited({ surfaceColor: 'network' }).includes('colouring choi'));
  assert.ok(!cited({ ...cut, surfaceColor: 'network-17' }).includes('colouring choi'));
  assert.ok(!cited({ ...cut, paint: {} as OnScreen['paint'] }).includes('colouring choi'));
  // Yeo's 17 networks are his paper's too, read through the same parcellation.
  assert.deepEqual(cited({ surfaceColor: 'network-17' }).slice(2, 4), [
    'colouring yeo',
    'colouring schaefer',
  ]);
  assert.deepEqual(cited({ surfaceColor: 'cab-np' })[2], 'colouring ji');
  assert.deepEqual(cited({ surfaceColor: 'territory' })[2], 'colouring liu');
  assert.deepEqual(cited({ surfaceColor: 'striatal' })[2], 'colouring choi');
  assert.deepEqual(cited({ surfaceColor: 'cerebellar' })[2], 'colouring nettekoven');
  assert.deepEqual(cited({ connectivitySeed: 'destrieux:left:1' }).slice(2, 4), [
    'colouring domhof-data',
    'colouring https://pubmed.ncbi.nlm.nih.gov/34746628/',
  ]);
  assert.equal(
    cited({ surfaceColor: 'thickness' })[2],
    'colouring https://doi.org/10.1073/pnas.200033797',
  );
  // A disorder's own studies, one per measure, then the toolbox its tables come from.
  const disorder = {
    measures: { thickness: { pmid: 29960671 }, volume: { pmid: 26033243 } },
  } as unknown as Disorder;
  assert.deepEqual(
    cited({ disorder }).slice(2, 5),
    [29960671, 26033243, 34194050].map(
      (pmid) => `colouring https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
    ),
  );
  assert.ok(!cited({ disorder, explorer: 'circuits' }).some((c) => c.includes('29960671')));
  // A paint asked for in Anatomy is not on screen once another tab is in front.
  assert.ok(
    !cited({ connectivitySeed: 'x', explorer: 'circuits' }).some((c) => c.includes('34746628')),
  );
});

test('Julich-Brain and HCP-MMP cite the release drawn beside their paper, as atlas or as borders', () => {
  const HCP_MMP = 'atlas https://doi.org/10.6084/m9.figshare.3498446.v2';
  assert.deepEqual(cited({ atlas: 'hcp-mmp' }).slice(1, 3), ['atlas glasser', HCP_MMP]);
  assert.ok(cited({ atlasBorders: 'hcp-mmp' }).includes(HCP_MMP));
  assert.ok(cited({ atlas: 'julich' }).includes('atlas https://doi.org/10.25493/KNSN-XB4'));
  assert.ok(!cited({}).some((c) => c.includes('KNSN-XB4') || c === HCP_MMP));
});

test('the arousal nuclei are cited with the internal anatomy that draws them, not with the cord', () => {
  assert.ok(cited({ arousalNuclei: true }).includes('internal olchanyi'));
  assert.ok(!cited({}).some((c) => c.includes('olchanyi')));
  assert.ok(!cited({ arousalNuclei: true, internalVisible: false }).includes('internal olchanyi'));
  assert.deepEqual(
    cited({ spinalCordVisible: true }).filter((c) => c.startsWith('spinalCord')),
    ['spinalCord pam50'],
  );
});

test('an open circuit tour cites each of its references, papers and Bookshelf chapters', () => {
  assert.deepEqual(
    cited({ explorer: 'circuits', tour: [{ pmid: '10906097' }, { nbk: 'NBK11034' }] }).slice(-2),
    [
      'tour https://pubmed.ncbi.nlm.nih.gov/10906097/',
      'tour https://www.ncbi.nlm.nih.gov/books/NBK11034/',
    ],
  );
});

test('the drawn tracts cite their dataset and what named their bundles', () => {
  const tracts = (id: string, source: string, bundles: string[] = []) =>
    cited({ tracts: { id, source, bundles } })
      .filter((c) => c.startsWith('tracts'))
      .map((c) => c.replace('tracts ', ''));
  const RECOBUNDLES = [
    'https://doi.org/10.1016/j.neuroimage.2017.07.015',
    // The HCP842 atlas its models come from.
    'https://doi.org/10.1016/j.neuroimage.2018.05.027',
  ];
  const TRACTSEG = 'https://doi.org/10.1016/j.neuroimage.2018.07.070';
  const cdmd = (...bundles: string[]) =>
    tracts('cdmd-sub-013', 'https://doi.org/10.1/cdmd', bundles);
  assert.deepEqual(cdmd('slf-left', 'slf1-left'), ['cdmd', ...RECOBUNDLES, TRACTSEG]);
  // Each bundle alone, by the method its file records.
  const { bundles } = tractCatalog('cdmd');
  assert.equal(bundles.length, 35);
  for (const { id, file } of bundles) {
    const { method } = tracking.files.find((record) => file.endsWith(`/${record.file}`))!;
    const methods = { RecoBundles: RECOBUNDLES, TractSeg: [TRACTSEG] }[method!]!;
    assert.deepEqual(cdmd(id), ['cdmd', ...methods], id);
  }
  // The template's bundles are the atlas's own; a reader's come from a TractSeg folder.
  assert.deepEqual(tracts('mni152-hcp1065', 'https://doi.org/10.1/yeh'), ['yeh']);
  assert.deepEqual(tracts(SCAN_ANATOMY, ''), [TRACTSEG]);
});

test('a T1 opened in the browser cites its segmentation and surface fit; a subject folder is the reader’s own', () => {
  const subject = (cortex: string) =>
    viewCitations({ scan_statistics: { cortex } } as unknown as Partial<Manifest>, {
      ...opening,
      detail: 'aseg',
    }).cited.map(({ behind, citation }) => `${behind} ${citation}`);
  const BRAINCHOP = 'subject https://doi.org/10.52294/001c.123059';
  assert.deepEqual(subject('fitted'), [
    BRAINCHOP,
    'subject https://pubmed.ncbi.nlm.nih.gov/37220495/',
  ]);
  assert.deepEqual(subject('no-webgpu'), [BRAINCHOP]);
  assert.deepEqual(subject('subject'), []);
});

test('a scan’s lesion cites SynthStroke where SynthStroke suggested its outline', () => {
  const synthStroke = (lesion?: 'suggestion' | 'file') =>
    viewCitations(
      { scan_statistics: { cortex: 'fitted', lesion } } as unknown as Partial<Manifest>,
      opening,
    ).cited.some(({ citation }) => citation === 'https://doi.org/10.59275/j.melba.2025-f3g6');
  assert.equal(synthStroke('suggestion'), true);
  assert.equal(synthStroke('file'), false);
  assert.equal(synthStroke(), false);
});

test('the cord, an open function, deficit, stroke cohort and visual field map each add theirs', () => {
  assert.ok(cited({ spinalCordVisible: true }).includes('spinalCord pam50'));
  assert.deepEqual(
    cited({ explorer: 'functions', selectedFunction: 'language' }).filter((c) =>
      c.startsWith('function'),
    ),
    ['function glasser', 'function neurosynth'],
  );
  assert.deepEqual(
    cited({ explorer: 'functions', selectedFunction: 'term:pain' }).filter((c) =>
      c.startsWith('function'),
    ),
    ['function glasser', 'function neurosynth', 'function neurosynth'],
  );
  assert.ok(cited({ deficit: ['https://doi.org/10.1/dronkers'] }).includes('deficit dronkers'));
  assert.ok(cited({ strokeCases: true }).includes('strokeCases arc'));
  assert.deepEqual(
    cited({ visualFieldMap: true }).filter((c) => c.startsWith('visualField')),
    ['visualField benson18', 'visualField benson14', 'visualField winawer', 'visualField wang'],
  );
  assert.ok(!cited({ internalVisible: false }).some((c) => c.startsWith('internal')));
});

test('the HCP acknowledgement goes with HCP-MMP, CAB-NP, HCP connectivity and the HCP 7T visual field map', () => {
  const hcp = (view: Partial<OnScreen>) => viewCitations(manifest, { ...opening, ...view }).hcp;
  assert.equal(hcp({ atlas: 'hcp-mmp' }), true);
  assert.equal(hcp({ surfaceColor: 'cab-np' }), true);
  assert.equal(hcp({ connectivitySeed: 'destrieux:left:1' }), true);
  assert.equal(hcp({ visualFieldMap: true }), true);
  assert.equal(hcp({ surfaceColor: 'network' }), false);
});

test('SHARE-3 a visible border atlas is cited beside the base atlas, with its HCP acknowledgement', () => {
  assert.deepEqual(
    cited({ atlasBorders: 'hcp-mmp' }).filter((c) => c.startsWith('atlas')),
    ['atlas destrieux', 'atlas glasser', 'atlas https://doi.org/10.6084/m9.figshare.3498446.v2'],
  );
  assert.equal(viewCitations(manifest, { ...opening, atlasBorders: 'hcp-mmp' }).hcp, true);
  assert.equal(viewCitations(manifest, { ...opening, atlasBorders: null }).hcp, false);
});

test('SHARE-5 the subject also cites its native coordinate space, not the other spaces', () => {
  const template = {
    ...manifest,
    coordinate_spaces: {
      spaces: [
        { id: 'spm12', doi: 'https://doi.org/10.1/ashburner' },
        { id: 'mni152nlin2009casym', doi: 'https://doi.org/10.1/fonov', native: { scale: 1 } },
      ],
    },
  } as unknown as Partial<Manifest>;
  assert.deepEqual(
    viewCitations(template, opening)
      .cited.filter(({ behind }) => behind === 'subject')
      .map(({ citation }) => citation),
    ['https://doi.org/10.1/subject', 'https://doi.org/10.1/fonov'],
  );
});

test('SHARE-7 drawn HCP1065 streamlines bring the HCP acknowledgement', () => {
  const hcp = (view: Partial<OnScreen>) => viewCitations(manifest, { ...opening, ...view }).hcp;
  assert.equal(hcp({ tracts: { id: 'mni152-hcp1065', source: '', bundles: ['af-left'] } }), true);
  assert.equal(hcp({ tracts: { id: 'cdmd-sub-013', source: '', bundles: ['af-left'] } }), false);
});

test('BODY-07 the open body map cites its task, project and registration papers, with the HCP acknowledgement', () => {
  assert.deepEqual(
    cited({ bodyMap: true }).filter((c) => c.startsWith('bodyMap')),
    ['bodyMap barch', 'bodyMap vanessen', 'bodyMap wu'],
  );
  assert.ok(!cited({ bodyMap: false }).some((c) => c.startsWith('bodyMap')));
  assert.equal(viewCitations(manifest, { ...opening, bodyMap: true }).hcp, true);
  assert.equal(viewCitations(manifest, { ...opening, bodyMap: false }).hcp, false);
});

test('LANG-06 the open language network cites the LanA atlas, without the HCP acknowledgement', () => {
  assert.deepEqual(
    cited({ languageNetwork: true }).filter((c) => c.startsWith('languageNetwork')),
    ['languageNetwork lipkin'],
  );
  assert.ok(!cited({ languageNetwork: false }).some((c) => c.startsWith('languageNetwork')));
  assert.equal(viewCitations(manifest, { ...opening, languageNetwork: true }).hcp, false);
});

/** A published brain's own spaces, atlases and probability maps. */
const published = (id: string) => readRepoJson<Manifest>(`public/models/${id}/manifest.json`);
const FONOV = 'https://doi.org/10.1016/S1053-8119(09)70884-5';
const ASHBURNER = 'https://doi.org/10.1016/j.neuroimage.2005.02.018';
const behindOf = (from: Partial<Manifest>, behind: string, view: Partial<OnScreen>) =>
  viewCitations(from, { ...opening, ...view })
    .cited.filter((work) => work.behind === behind)
    .map(({ citation }) => citation);

test('a coordinate cites its template, and Julich-Brain while the report lists its probabilities', () => {
  const maps = readRepoJson<{ space: string; dataset: string; citations: string[] }>(
    'public/models/mni152nlin2009casym/julich-probabilities.json',
  );
  const julich = [...maps.citations, maps.dataset];
  for (const id of ['cdmd', 'mni152']) {
    const at = (space: string, reported: boolean) =>
      behindOf(published(id), 'coordinate', { coordinate: { space, reported } });
    assert.deepEqual(at(maps.space, true), [FONOV, ...julich]);
    assert.deepEqual(at(maps.space, false), [FONOV]);
    // A template not stated is read as MNI152NLin2009cAsym.
    assert.deepEqual(at('unstated', true), [FONOV, ...julich]);
    // The probabilities are published for the one template.
    assert.deepEqual(at('spm12', true), [ASHBURNER]);
    assert.deepEqual(behindOf(published(id), 'coordinate', {}), []);
  }
});

test('a drawn overlay cites the template it is read in; a scan’s own space cites none', () => {
  const overlays = (from: Partial<Manifest>, ...spaces: string[]) =>
    behindOf(from, 'overlay', { overlays: spaces });
  assert.deepEqual(overlays(published('cdmd'), 'unstated', 'spm12'), [FONOV, ASHBURNER]);
  assert.deepEqual(overlays(published('cdmd')), []);
  const scan = {
    coordinate_spaces: {
      spaces: [{ id: 'scanner', doi: '', native: { scanner: true } }],
      unstated: { reads_as: 'scanner' },
    },
  } as unknown as Partial<Manifest>;
  assert.deepEqual(overlays(scan, 'scanner'), []);
  assert.deepEqual(
    behindOf(scan, 'coordinate', { coordinate: { space: 'scanner', reported: true } }),
    [],
  );
});

const library: ReferenceLibrary = {
  works: {
    'pmid:20547229': destrieux,
    'doi:10.6084/m9.figshare.3498446.v2': mills,
    'nbk:NBK11034': chapter,
  },
  planum,
  hcpAcknowledgement: 'Data were provided [in part] by the Human Connectome Project.',
};

test('a work cited for two parts of the view is listed once, under both, after Planum', () => {
  const list = viewReferences(
    {
      cited: [
        { behind: 'atlas', citation: 'https://doi.org/10.1016/J.NEUROIMAGE.2010.06.010' },
        { behind: 'subject', citation: 'https://doi.org/10.6084/m9.figshare.3498446.v2' },
        { behind: 'function', citation: 'https://pubmed.ncbi.nlm.nih.gov/20547229/' },
        { behind: 'tour', citation: 'https://www.ncbi.nlm.nih.gov/books/NBK11034/' },
      ],
    },
    library,
    '2026-12-21',
  );
  assert.equal(list[0]!.work.accessed, '2026-12-21');
  assert.deepEqual(
    list.map(({ key, behind }) => [key, behind]),
    [
      ['planum', ['planum']],
      ['pmid:20547229', ['atlas', 'function']],
      ['doi:10.6084/m9.figshare.3498446.v2', ['subject']],
      ['nbk:NBK11034', ['tour']],
    ],
  );
  assert.deepEqual(
    referenceListRows(list, null, 'en').map(({ label }) => label),
    ['Planum', 'Atlas · Function', 'Subject', 'Circuit tour'],
  );
});

test('a citation the library has no record for fails', () => {
  assert.throws(
    () =>
      viewReferences(
        { cited: [{ behind: 'atlas', citation: 'https://doi.org/10.1/none' }] },
        library,
        '2026-12-21',
      ),
    /no record for doi:10\.1\/none/,
  );
});

test('a work is cited as the manifest cites: authors (year) title. journal volume(issue):pages', () => {
  assert.equal(
    citationOf(destrieux),
    'Destrieux C, Fischl B, Dale A, Halgren E (2010) Automatic parcellation of human cortical gyri and sulci using standard anatomical nomenclature. NeuroImage 53(1):1–15.',
  );
  assert.equal(
    citationOf(mills),
    'Mills K (2016) HCP-MMP1.0 projected on fsaverage [dataset]. figshare.',
  );
  assert.equal(
    citationOf(planum),
    'Duquette J (2026) Planum [software]. Version 0.1.3, commit 8891dad5. https://planumatlas.com, accessed 2026-12-21.',
  );
  assert.equal(
    citationOf(chapter),
    'Central Visual Pathways (2001). In: Purves D, Augustine GJ, Fitzpatrick D, et al. (eds) Neuroscience. 2nd edition. Sunderland (MA): Sinauer Associates.',
  );
  const many = { ...destrieux, authors: ['A A', 'B B', 'C C', 'D D', 'E E', 'F F', 'G G'] };
  assert.ok(citationOf(many).startsWith('A A, B B, C C, D D, E E, F F, et al. (2010) '));
});

test('the text list gives each work a line with its link, then the acknowledgement', () => {
  assert.equal(
    referenceText(listed(planum, mills), 'Data were provided by the HCP.'),
    [
      'Duquette J (2026) Planum [software]. Version 0.1.3, commit 8891dad5. https://planumatlas.com, accessed 2026-12-21. https://doi.org/10.5281/zenodo.24428325',
      'Mills K (2016) HCP-MMP1.0 projected on fsaverage [dataset]. figshare. https://doi.org/10.6084/m9.figshare.3498446.v2',
      '',
      'Data were provided by the HCP.',
      '',
    ].join('\n'),
  );
});

test('an article’s BibTeX entry', () => {
  assert.equal(
    bibtex(listed(destrieux)),
    [
      '@article{destrieux2010,',
      '  author = {Destrieux, C. and Fischl, B. and Dale, A. and Halgren, E.},',
      '  title = {{Automatic parcellation of human cortical gyri and sulci using standard anatomical nomenclature}},',
      '  journal = {NeuroImage},',
      '  year = {2010},',
      '  volume = {53},',
      '  number = {1},',
      '  pages = {1--15},',
      '  doi = {10.1016/j.neuroimage.2010.06.010},',
      '  pmid = {20547229},',
      '}',
      '',
    ].join('\n'),
  );
});

test('BibTeX escapes TeX’s specials, keeps suffixes and group names, and letters a repeated key', () => {
  const awkward: Work = {
    ...destrieux,
    title: 'Pain & touch: 50% of {cases} in #3_a',
    authors: ['Van Valin RD Jr', 'GENIC Investigators'],
  };
  const entries = bibtex(listed(awkward, { ...awkward, title: 'Second' }));
  assert.ok(
    entries.includes('  title = {{Pain \\& touch: 50\\% of \\{cases\\} in \\#3\\_a}},'),
    entries,
  );
  assert.ok(
    entries.includes('  author = {Van Valin, Jr, R. D. and {GENIC Investigators}},'),
    entries,
  );
  assert.deepEqual(
    [...entries.matchAll(/^@article\{(\w+),$/gm)].map(([, key]) => key),
    ['vanvalin2010', 'vanvalin2010b'],
  );
});

test('a dataset and Planum are BibTeX misc entries that say what they are', () => {
  assert.equal(
    bibtex(listed(mills)),
    [
      '@misc{mills2016,',
      '  author = {Mills, K.},',
      '  title = {{HCP-MMP1.0 projected on fsaverage}},',
      '  publisher = {figshare},',
      '  year = {2016},',
      '  doi = {10.6084/m9.figshare.3498446.v2},',
      '  note = {Dataset},',
      '}',
      '',
    ].join('\n'),
  );
  assert.equal(
    bibtex([{ key: 'planum', work: planum, behind: ['planum'] }]),
    [
      '@misc{planum,',
      '  author = {Duquette, J.},',
      '  title = {{Planum}},',
      '  year = {2026},',
      '  doi = {10.5281/zenodo.24428325},',
      '  version = {0.1.3, commit 8891dad5},',
      '  url = {https://planumatlas.com},',
      '  urldate = {2026-12-21},',
      '  note = {Software, version 0.1.3, commit 8891dad5, accessed 2026-12-21},',
      '}',
      '',
    ].join('\n'),
  );
});

test('a Bookshelf chapter keeps its editors and its page in BibTeX and RIS', () => {
  assert.equal(
    bibtex(listed(chapter)),
    [
      '@incollection{purves2001,',
      '  editor = {Purves, D. and Augustine, G. J. and Fitzpatrick, D. and others},',
      '  title = {{Central Visual Pathways}},',
      '  booktitle = {Neuroscience. 2nd edition},',
      '  publisher = {Sunderland (MA): Sinauer Associates},',
      '  year = {2001},',
      '  url = {https://www.ncbi.nlm.nih.gov/books/NBK11034/},',
      '}',
      '',
    ].join('\n'),
  );
  assert.equal(
    ris(listed(chapter)),
    [
      'TY  - CHAP',
      'A2  - Purves, D.',
      'A2  - Augustine, G.J.',
      'A2  - Fitzpatrick, D.',
      'TI  - Central Visual Pathways',
      'T2  - Neuroscience. 2nd edition',
      'PY  - 2001',
      'PB  - Sunderland (MA): Sinauer Associates',
      'UR  - https://www.ncbi.nlm.nih.gov/books/NBK11034/',
      'ER  - ',
      '',
    ].join('\r\n'),
  );
});

test('an article’s RIS record, with CRLF line ends and the ER tag that ends it', () => {
  assert.equal(
    ris(listed(destrieux)),
    [
      'TY  - JOUR',
      'AU  - Destrieux, C.',
      'AU  - Fischl, B.',
      'AU  - Dale, A.',
      'AU  - Halgren, E.',
      'TI  - Automatic parcellation of human cortical gyri and sulci using standard anatomical nomenclature',
      'T2  - NeuroImage',
      'PY  - 2010',
      'VL  - 53',
      'IS  - 1',
      'SP  - 1',
      'EP  - 15',
      'DO  - 10.1016/j.neuroimage.2010.06.010',
      'UR  - https://doi.org/10.1016/j.neuroimage.2010.06.010',
      'ER  - ',
      '',
    ].join('\r\n'),
  );
  assert.ok(ris(listed(mills)).startsWith('TY  - DATA\r\nAU  - Mills, K.\r\n'));
  assert.ok(ris(listed(mills)).includes('\r\nPB  - figshare\r\n'));
  // Planum's own record gives the release it is read at, its page and the day.
  assert.ok(
    ris(listed(planum)).endsWith(
      [
        'ET  - 0.1.3, commit 8891dad5',
        'DO  - 10.5281/zenodo.24428325',
        'UR  - https://planumatlas.com',
        'Y2  - 2026/12/21',
        'ER  - ',
        '',
      ].join('\r\n'),
    ),
  );
});
