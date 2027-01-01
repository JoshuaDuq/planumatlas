import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  FINDING_COLORS,
  createClinicalCatalog,
  findingPaint,
  groupDeficits,
  mappedRegionIds,
} from './catalog.ts';
import type { ClinicalData } from './types.ts';

const text = { en: 'Memory', fr: 'Mémoire' };
const manifest = {
  regions: [
    {
      id: 'aseg:left:17',
      label: 'Left-Hippocampus',
      atlas: 'aseg',
      kind: 'structure',
      source_name: 'Left-Hippocampus',
      hemisphere: 'left',
    },
  ],
} as const;

function fixture() {
  return structuredClone({
    revised: '2026-09-11',
    groups: [
      {
        id: 'memory',
        name: { en: 'Memory and navigation', fr: 'Mémoire et orientation spatiale' },
      },
    ],
    deficits: [
      {
        id: 'amnesia',
        name: { en: 'Amnesia', fr: 'Amnésie' },
        group: 'memory',
        domain: text,
        summary: text,
        aliases: { en: ['forgetfulness'], fr: ['oubli'] },
      },
    ],
    references: [
      {
        id: 'memory-study',
        title: 'Memory study',
        authors: 'Author A',
        year: 1986,
        journal: 'Journal of Neuroscience',
        doi: '10.1523/example',
        pmid: '3760943',
        method: 'case-report',
        population: text,
        scope: 'abstract',
      },
    ],
    associations: [
      {
        id: 'hippocampal-amnesia',
        deficit: 'amnesia',
        title: text,
        finding: text,
        limitation: text,
        network: text,
        mapping_note: text,
        laterality: 'left',
        evidence: [{ reference: 'memory-study', role: 'supporting' }],
        mappings: [{ region: 'aseg:left:17', source_name: 'Left-Hippocampus' }],
      },
    ],
  }) as Record<string, any>;
}

const create = (data: object, regions: readonly object[] = manifest.regions) =>
  createClinicalCatalog(
    data as ClinicalData,
    { regions } as Parameters<typeof createClinicalCatalog>[1],
    {},
  );

test('deficit search supports translated names, domains, synonyms and accents', () => {
  const catalog = create(fixture());
  for (const [query, lang] of [
    ['amnesie', 'fr'],
    ['mémoire', 'fr'],
    ['oubli', 'fr'],
    ['forgetfulness', 'en'],
    ['memory', 'en'],
  ] as const) {
    assert.deepEqual(
      catalog.search(query, lang).map((d) => d.id),
      ['amnesia'],
    );
  }
  assert.equal(catalog.search('', 'en').length, 1);
  assert.deepEqual(catalog.search('unlisted', 'en'), []);
  assert.deepEqual(catalog.search('-', 'en'), [], 'a hyphen alone is not an empty search');
});

test('a query that finds nothing is retried without the side a sign is written with', () => {
  const data = fixture();
  data.deficits.push(
    {
      ...data.deficits[0],
      id: 'hemianopia',
      name: { en: 'Hemianopia', fr: 'Hémianopsie' },
      domain: { en: 'Vision', fr: 'Vision' },
      aliases: { en: ['visual field loss'], fr: [] },
    },
    {
      ...data.deficits[0],
      id: 'disorientation',
      name: { en: 'Left–right disorientation', fr: 'Désorientation droite–gauche' },
      domain: { en: 'Space', fr: 'Espace' },
      aliases: { en: [], fr: [] },
    },
  );
  for (const id of ['hemianopia', 'disorientation'])
    data.associations.push({ ...data.associations[0], id: `${id}-finding`, deficit: id });
  const catalog = create(data);
  const found = (query: string, lang: 'en' | 'fr' = 'en') =>
    catalog.grouped(query, lang).flatMap(({ deficits }) => deficits.map(({ id }) => id));
  assert.deepEqual(found('left hemianopia'), ['hemianopia']);
  assert.deepEqual(found('Hemianopia right'), ['hemianopia']);
  assert.deepEqual(found('hémianopsie gauche', 'fr'), ['hemianopia']);
  assert.deepEqual(found('hémianopsie droite', 'fr'), ['hemianopia']);
  assert.deepEqual(found('left visual field loss'), ['hemianopia']);
  assert.deepEqual(catalog.searchContext('hemianopia', 'left visual field loss', 'en'), {
    source: 'keyword',
    text: 'visual field loss',
  });
  // A side that is part of a name is searched as typed, alone or not.
  assert.deepEqual(found('left-right disorientation'), ['disorientation']);
  assert.deepEqual(found('left right'), ['disorientation']);
  assert.deepEqual(found('left'), ['disorientation']);
  assert.deepEqual(found('left unlisted'), []);
  assert.equal(catalog.nearest('left hemianopai', 'en'), 'Hemianopia');
});

test('an exact name leads the groups, also once its side is set aside', () => {
  const data = fixture();
  data.groups.push({ id: 'vision', name: { en: 'Vision', fr: 'Vision' } });
  data.deficits[0].aliases.en.push('memory after hemianopia');
  data.deficits.push({
    ...data.deficits[0],
    id: 'hemianopia',
    name: { en: 'Hemianopia', fr: 'Hémianopsie' },
    group: 'vision',
    aliases: { en: [], fr: [] },
  });
  data.associations.push({ ...data.associations[0], id: 'field', deficit: 'hemianopia' });
  const catalog = create(data);
  for (const query of ['hemianopia', 'left hemianopia'])
    assert.deepEqual(
      catalog.grouped(query, 'en').map(({ group }) => group.id),
      ['vision', 'memory'],
      query,
    );
});

test('both exploration routes resolve the same cited association', () => {
  const catalog = create(fixture());
  const [association] = catalog.forDeficit('amnesia');
  assert.equal(catalog.forRegion('aseg:left:17')[0], association);
  assert.equal(catalog.reference(association.evidence[0].reference).pmid, '3760943');
  assert.equal(catalog.get(association.deficit).name.fr, 'Amnésie');
});

test('a teaching-set unit stands in for a cited structure only when it is the whole of that structure', () => {
  const unit = (id: string, sources: string[], volume: number) => ({
    id: `learning:${id}`,
    atlas: 'learning',
    kind: 'structure',
    constituent_regions: sources,
    segmentation_volume_mm3: volume,
  });
  const cited = { ...manifest.regions[0], segmentation_volume_mm3: 900 };
  const catalog = create(fixture(), [
    cited,
    unit('same', [cited.id], 900),
    unit('part', [cited.id], 200),
    unit('larger', [cited.id, 'aseg:left:18'], 1400),
  ]);
  assert.deepEqual(catalog.standIns(cited.id), ['learning:same']);
  const { colors } = catalog.paint('amnesia').paint;
  assert.deepEqual([...colors.keys()], [cited.id, 'learning:same']);
});

test('an uncovered region has empty coverage without inheriting another atlas mapping', () => {
  const extra = {
    id: 'hcp-mmp:left:1',
    source_name: 'L_V1_ROI',
    hemisphere: 'left',
    kind: 'cortex',
    atlas: 'hcp-mmp',
  };
  const catalog = create(fixture(), [...manifest.regions, extra]);
  assert.deepEqual(catalog.forRegion(extra.id), []);
  assert.throws(() => catalog.get('unknown'), /Unknown deficit/);
});

test('invalid scientific links and missing translations fail with record context', () => {
  const cases: [(data: ReturnType<typeof fixture>) => void, RegExp][] = [
    [
      (data) => {
        data.deficits.push(data.deficits[0]);
      },
      /Duplicate deficit.*amnesia/,
    ],
    [
      (data) => {
        data.associations[0].deficit = 'missing';
      },
      /hippocampal-amnesia.*deficit/,
    ],
    [
      (data) => {
        data.associations[0].evidence[0].reference = 'missing';
      },
      /hippocampal-amnesia.*reference/,
    ],
    [
      (data) => {
        data.associations[0].evidence = [];
      },
      /hippocampal-amnesia.*supporting/,
    ],
    [
      (data) => {
        data.associations[0].mappings[0].region = 'aseg:right:53';
      },
      /hippocampal-amnesia.*region/,
    ],
    [
      (data) => {
        data.associations[0].mappings[0].source_name = 'Right-Hippocampus';
      },
      /hippocampal-amnesia.*source_name/,
    ],
    [
      (data) => {
        data.associations[0].laterality = 'right';
      },
      /hippocampal-amnesia.*hemisphere/,
    ],
    [
      (data) => {
        data.deficits[0].summary = { en: 'Memory' } as never;
      },
      /amnesia.*summary.fr/,
    ],
    [
      (data) => {
        data.references[0].doi = 'javascript:alert(1)';
      },
      /memory-study.*doi/,
    ],
    [
      (data) => {
        data.deficits[0].group = 'invented';
      },
      /amnesia.*group/,
    ],
    [
      (data) => {
        data.groups.push({ id: 'empty', name: text });
      },
      /empty.*no deficits/,
    ],
    [
      (data) => {
        delete (data.groups[0].name as Record<string, string>).fr;
      },
      /memory.*name.fr/,
    ],
  ];
  for (const [mutate, expected] of cases) {
    const data = fixture();
    mutate(data);
    assert.throws(() => create(data), expected);
  }
});

test('deficits list under their group in authored group order, empty groups omitted', () => {
  const groups = [{ id: 'language' }, { id: 'memory' }, { id: 'motor' }];
  const deficits = [
    { id: 'amnesia', group: 'memory' },
    { id: 'aphasia', group: 'language' },
    { id: 'dysarthria', group: 'language' },
  ];
  assert.deepEqual(
    groupDeficits(groups, deficits).map(({ group, deficits }) => [
      group.id,
      deficits.map((d) => d.id),
    ]),
    [
      ['language', ['aphasia', 'dysarthria']],
      ['memory', ['amnesia']],
    ],
  );
  assert.deepEqual(groupDeficits(groups, []), []);
  const catalog = create(fixture());
  assert.deepEqual(
    catalog.grouped('oubli', 'fr').map((entry) => entry.group.name.fr),
    ['Mémoire et orientation spatiale'],
  );
  assert.deepEqual(catalog.grouped('unlisted', 'en'), []);
});

test('a deficit maps each cited region once, in citation order', () => {
  const associations = [
    { mappings: [{ region: 'a' }, { region: 'b' }] },
    { mappings: [] },
    { mappings: [{ region: 'b' }, { region: 'c' }] },
  ];
  assert.deepEqual(mappedRegionIds(associations), ['a', 'b', 'c']);
  const catalog = create(fixture());
  assert.deepEqual(catalog.mappedRegions('amnesia'), ['aseg:left:17']);
  assert.throws(() => catalog.mappedRegions('unknown'), /Unknown deficit/);
});

test('each finding takes the next colour, a region shared by two the first, and one finding can be shown alone', () => {
  const associations = [
    { id: 'naming', mappings: [{ region: 'a' }, { region: 'b' }] },
    { id: 'repetition', mappings: [{ region: 'b' }, { region: 'c' }] },
  ];
  const all = findingPaint('aphasia', associations);
  assert.deepEqual(
    all.findings.map(({ association, color }) => [association.id, color]),
    [
      ['naming', FINDING_COLORS[0]],
      ['repetition', FINDING_COLORS[1]],
    ],
  );
  assert.equal(all.paint.id, 'deficit:aphasia');
  assert.deepEqual(
    [...all.paint.colors],
    [
      ['a', FINDING_COLORS[0]],
      ['b', FINDING_COLORS[0]],
      ['c', FINDING_COLORS[1]],
    ],
  );
  const alone = findingPaint('aphasia', associations, 'repetition');
  assert.equal(alone.paint.id, 'deficit:aphasia:repetition');
  assert.deepEqual(
    [...alone.paint.colors],
    [
      ['b', FINDING_COLORS[1]],
      ['c', FINDING_COLORS[1]],
    ],
  );
  assert.throws(
    () => findingPaint('aphasia', associations, 'reading'),
    /aphasia has no finding reading/,
  );
});

test('an eponym matches with or without its possessive, and with either dash', () => {
  const data = fixture();
  data.deficits[0].aliases = {
    en: ['Dejerine–Roussy syndrome', 'Capgras’ syndrome'],
    fr: ['syndrome d’Anton'],
  };
  const catalog = create(data);
  for (const [query, lang] of [
    ['Dejerine-Roussy', 'en'],
    ['Dejerine–Roussy’s syndrome', 'en'],
    ["Dejerine-Roussy's", 'en'],
    ["Dejerine-Roussy'", 'en'],
    ['Capgras syndrome', 'en'],
    ["syndrome d'", 'fr'],
    ["d'Anton", 'fr'],
  ] as const) {
    assert.equal(catalog.search(query, lang).length, 1, query);
  }
  assert.deepEqual(catalog.searchContext('amnesia', "Dejerine-Roussy's", 'en'), {
    source: 'keyword',
    text: 'Dejerine–Roussy syndrome',
  });
});

test('a hyphen, a dash and a space are the same in a name or a keyword; a finding keeps its hyphens', () => {
  const data = fixture();
  data.deficits[0].name = { en: 'Locked-in syndrome', fr: 'Syndrome de Klüver–Bucy' };
  data.deficits[0].aliases = { en: ['word finding'], fr: ['Claude Bernard-Horner'] };
  data.deficits.push({
    ...structuredClone(fixture().deficits[0]),
    id: 'self-awareness',
    name: { en: 'Self-awareness', fr: 'Conscience de soi' },
  });
  data.associations.push({
    ...structuredClone(data.associations[0]),
    id: 'self-awareness',
    deficit: 'self-awareness',
    network: { en: 'Appraisal of word-finding ability', fr: 'Évaluation' },
  });
  const catalog = create(data);
  const ids = (query: string, lang: 'en' | 'fr' = 'en') =>
    catalog.search(query, lang).map(({ id }) => id);
  for (const query of ['locked in', 'locked-in', 'Locked–in syndrome'])
    assert.deepEqual(ids(query), ['amnesia'], query);
  assert.deepEqual(ids('claude bernard horner', 'fr'), ['amnesia']);
  assert.deepEqual(ids('kluver bucy', 'fr'), ['amnesia']);
  assert.equal(catalog.searchContext('amnesia', 'claude bernard horner', 'fr')?.source, 'keyword');
  // The other profile only mentions word-finding ability.
  assert.deepEqual(ids('word finding'), ['amnesia']);
  assert.deepEqual(ids('word-finding'), ['amnesia', 'self-awareness']);
  // The exact name still leads.
  assert.equal(catalog.grouped('locked in syndrome', 'en')[0]!.deficits[0]!.id, 'amnesia');
});

test('search context retains the matching words only when the name and domain cannot explain a hit', () => {
  const data = fixture();
  data.associations[0].title = { en: 'Memory study', fr: 'Étude de la mémoire' };
  data.associations[0].network = { en: 'Memory network', fr: 'Réseau de la mémoire' };
  const catalog = create(data);
  const context = (query: string) => catalog.searchContext('amnesia', query, 'fr');
  for (const q of ['', 'amnesie', 'memoire', 'absent']) assert.equal(context(q), null);
  assert.deepEqual(context(' OUBLI '), { source: 'keyword', text: 'oubli' });
  assert.deepEqual(context('etude'), { source: 'finding', text: 'Étude de la mémoire' });
  assert.deepEqual(context('reseau'), { source: 'network', text: 'Réseau de la mémoire' });
  assert.equal(catalog.searchContext('amnesia', 'oubli', 'en'), null);
});

test('CAT-45 · a deficit named by the query comes first, then the rest alphabetically; an unknown language fails', () => {
  const data = fixture();
  data.groups.push({ id: 'language', name: text });
  data.deficits.push(
    {
      ...structuredClone(data.deficits[0]),
      id: 'amnesia-transient',
      name: { en: 'Aaa amnesia', fr: 'Aaa amnésie' },
      group: 'memory',
    },
    {
      ...structuredClone(data.deficits[0]),
      id: 'aphasia',
      name: { en: 'Aphasia', fr: 'Aphasie' },
      group: 'language',
      domain: { en: 'Amnesia domain', fr: 'Domaine' },
    },
  );
  for (const deficit of ['amnesia-transient', 'aphasia']) {
    data.associations.push({ ...structuredClone(data.associations[0]), id: deficit, deficit });
  }
  const catalog = create(data);
  assert.deepEqual(
    catalog.search('amnesia', 'en').map((d) => d.id),
    // "Aaa amnesia" sorts first by name, but the deficit named by the query leads.
    ['amnesia', 'amnesia-transient', 'aphasia'],
  );
  assert.throws(() => catalog.search('x', 'de' as never), { message: 'Unknown language: de' });
});

test('CAT-47 · a deficit, reference, region or finding that does not exist fails by name', () => {
  const catalog = create(fixture());
  const unknown: [(id: string) => unknown, string][] = [
    [catalog.get, 'Unknown deficit: missing'],
    [catalog.reference, 'Unknown reference: missing'],
    [catalog.forDeficit, 'Unknown deficit: missing'],
    [catalog.forRegion, 'Unknown region: missing'],
    [catalog.mappedRegions, 'Unknown deficit: missing'],
    [catalog.paint, 'Unknown deficit: missing'],
  ];
  for (const [call, message] of unknown) assert.throws(() => call('missing'), { message });
});

test('CAT-49 · the six finding colours, and a seventh finding fails', () => {
  assert.deepEqual(FINDING_COLORS, [
    [57, 135, 229],
    [213, 81, 129],
    [0, 131, 0],
    [201, 133, 0],
    [98, 80, 214],
    [232, 123, 164],
  ]);
  const seven = Array.from({ length: 7 }, (_, i) => ({ id: `f${i}`, mappings: [] }));
  assert.throws(() => findingPaint('aphasia', seven), {
    message: 'aphasia has more findings than finding colours.',
  });
  assert.equal(findingPaint('aphasia', seven.slice(0, 6)).findings.length, 6);
});

test('CAT-42 · a misspelt deficit is offered the closest name or alias in the reader’s language', () => {
  const catalog = create(fixture());
  assert.equal(catalog.nearest('amnesai', 'en'), 'Amnesia');
  assert.equal(catalog.nearest('amnesie', 'fr'), 'Amnésie');
  assert.equal(catalog.nearest('forgetfulnes', 'en'), 'forgetfulness');
  assert.equal(catalog.nearest('abc', 'en'), null);
  assert.equal(catalog.nearest('zzzzzz', 'en'), null);
});
