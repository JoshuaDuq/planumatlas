import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readRepoYaml } from '../../../test/repo.ts';
import { tractCatalog } from './diffusion/catalogs.ts';
import { bridgeText, circuitsMatching, elsewhere, noMatchText } from './elsewhere.ts';
import type { CircuitData } from './learning/catalog.ts';
import { tractRows, tractsMatching } from './tracts.ts';

test('the other tabs that find something come in tab order; the searched tab is never counted', () => {
  const found = elsewhere('anatomy', {
    anatomy: () => {
      throw new Error('The searched tab is not counted again.');
    },
    functions: () => 0,
    deficits: () => 5,
    circuits: () => 1,
    diffusion: () => 2,
  });
  assert.deepEqual(found, [
    { mode: 'deficits', count: 5 },
    { mode: 'circuits', count: 1 },
    { mode: 'diffusion', count: 2 },
  ]);
});

const circuit = (id: string, name: string, route: string, nameFr = name, routeFr = route) => ({
  id,
  group: id,
  name: { en: name, fr: nameFr },
  route: { en: route, fr: routeFr },
  steps: [],
});
const circuits = [
  circuit(
    'motor',
    'Basal ganglia motor loops',
    'cortex → putamen → GPi → thalamus',
    'Boucles motrices des ganglions de la base',
    'cortex → putamen → GPi → thalamus',
  ),
  circuit('memory', 'Hippocampal–diencephalic pathway', 'fornix → mammillary bodies'),
];
const groups = [
  { id: 'motor', name: { en: 'Movement', fr: 'Mouvement' } },
  { id: 'memory', name: { en: 'Memory and navigation', fr: 'Mémoire et orientation' } },
];

test('a circuit is found by its name or its route, in the reader’s language, accents and case folded', () => {
  const ids = (query: string, lang: 'en' | 'fr' = 'en') =>
    circuitsMatching(circuits, groups, query, lang).map(({ circuit }) => circuit.id);
  assert.deepEqual(ids('basal ganglia'), ['motor']);
  assert.deepEqual(ids('FORNIX'), ['memory']);
  assert.deepEqual(ids('ganglions de la base', 'fr'), ['motor']);
  assert.deepEqual(ids('ganglions de la base'), []);
  assert.deepEqual(ids('hippocampal–diencephalic'), ['memory']);
  assert.deepEqual(ids('  '), []);
  assert.equal(circuitsMatching(circuits, groups, 'FORNIX', 'en')[0]?.match, 'route');
  assert.equal(circuitsMatching(circuits, groups, 'motor', 'en')[0]?.match, 'name');
});

test('localized landmark names are searchable even when the route omits them', () => {
  const memory = {
    ...circuits[1]!,
    steps: [{ name: { en: 'Left mammillary body', fr: 'Corps mamillaire gauche' } }],
  };
  const found = [{ circuit: memory, match: 0 }];
  assert.deepEqual(circuitsMatching([memory], groups, 'left mammillary body', 'en'), found);
  assert.deepEqual(circuitsMatching([memory], groups, 'corps mamillaire gauche', 'fr'), found);
  assert.deepEqual(circuitsMatching([memory], groups, 'left mammillary body', 'fr'), []);
});

test('a circuit is found by the heading it is listed under, unless its own words match', () => {
  const found = (query: string, lang: 'en' | 'fr' = 'en') =>
    circuitsMatching(circuits, groups, query, lang).map(({ circuit, match }) => [
      circuit.id,
      match,
    ]);
  assert.deepEqual(found('navigation'), [['memory', 'group']]);
  assert.deepEqual(found('memoire', 'fr'), [['memory', 'group']]);
  assert.deepEqual(found('mémoire'), []);
  // “Motor” is in one name, “memory” in the other’s heading.
  assert.deepEqual(found('mo'), [
    ['motor', 'name'],
    ['memory', 'group'],
  ]);
});

test('a circuit is found whether two words are typed with a dash, a hyphen or a space', () => {
  for (const words of [
    'hippocampal–diencephalic',
    'hippocampal-diencephalic',
    'hippocampal dien',
  ]) {
    assert.deepEqual(
      circuitsMatching(circuits, groups, words, 'en').map(({ circuit }) => circuit.id),
      ['memory'],
      words,
    );
  }
  const hyphenated = [circuit('motor', 'Cortico-ponto-cerebellar pathway', 'cortex → pons')];
  assert.equal(circuitsMatching(hyphenated, groups, 'cortico ponto', 'en').length, 1);
  assert.deepEqual(circuitsMatching(hyphenated, groups, '-', 'en'), []);
});

test('several words match a circuit from the start of a word, one word anywhere in it', () => {
  const loops = [
    circuit('motor', 'Motor loops', 'Direct pathway · cortex → putamen'),
    circuit('hyperdirect', 'Motor hyperdirect pathway', 'cortex → subthalamic nucleus'),
    circuit('nigral', 'Nigrostriatal projection', 'substantia nigra (compacta part) → putamen'),
  ];
  const ids = (query: string) =>
    circuitsMatching(loops, groups, query, 'en').map((found) => found.circuit.id);
  assert.deepEqual(ids('direct pathway'), ['motor']);
  assert.deepEqual(ids('direct'), ['motor', 'hyperdirect']);
  assert.deepEqual(ids('striatal'), ['nigral']);
  assert.deepEqual(ids('compacta part'), ['nigral']);
  // Nothing has these words from the start of one, so the inside of a word will do.
  assert.deepEqual(ids('striatal projection'), ['nigral']);
});

test('the published tours are found by the names courses use for them, each given as the reason', () => {
  const data = readRepoYaml<CircuitData>('data/circuits.yaml');
  const found = (query: string, lang: 'en' | 'fr') =>
    circuitsMatching(data.circuits, data.groups, query, lang).map(({ circuit, match }) => [
      circuit.id,
      match,
    ]);
  const named: [string, 'en' | 'fr', string, string][] = [
    ['papez', 'en', 'memory', 'Papez circuit'],
    ['circuit de Papez', 'fr', 'memory', 'Circuit de Papez'],
    ['spinothalamic tract', 'en', 'spinothalamic', 'Spinothalamic tract'],
    ['anterolateral system', 'en', 'spinothalamic', 'Anterolateral system'],
    ['faisceau spinothalamique', 'fr', 'spinothalamic', 'Faisceau spinothalamique'],
    ['nigrostriatal pathway', 'en', 'nigrostriatal', 'Nigrostriatal pathway'],
    ['voie nigrostriee', 'fr', 'nigrostriatal', 'Voie nigrostriée'],
    ['direct pathway', 'en', 'motor', 'Direct pathway'],
    ['indirect pathway', 'en', 'motor', 'Indirect pathway'],
    ['pyramidal tract', 'en', 'corticospinal', 'Pyramidal tract'],
    ['faisceau pyramidal', 'fr', 'corticospinal', 'Faisceau pyramidal'],
    ['dorsal column pathway', 'en', 'touch', 'Dorsal column pathway'],
    ['voie lemniscale', 'fr', 'touch', 'Voie lemniscale'],
    ['dentatothalamic tract', 'en', 'cerebellar', 'Dentatothalamic tract'],
  ];
  for (const [query, lang, id, alias] of named) {
    assert.deepEqual(found(query, lang), [[id, { alias }]], query);
  }
  assert.deepEqual(found('hyperdirect pathway', 'en'), [['motor-hyperdirect', 'name']]);
  assert.deepEqual(found('voie directe', 'fr'), [['motor', 'route']]);
  assert.deepEqual(found('voie hyperdirecte', 'fr'), [['motor-hyperdirect', 'name']]);
});

test('a tract is found by its name in either language, accents folded', () => {
  const rows = tractRows(tractCatalog('cdmd').bundles);
  const keys = (query: string, lang: 'en' | 'fr' = 'en') =>
    tractsMatching(rows, query, lang).map(({ key }) => key);
  assert.deepEqual(keys('arcuate'), ['af']);
  assert.deepEqual(keys('arque', 'fr'), ['af']);
  assert.deepEqual(keys('arcuate', 'fr'), []);
  assert.deepEqual(keys('cortico-spinal', 'fr'), ['cst']);
  // A blank search keeps every row, as the Tracts list shows them all.
  assert.equal(tractsMatching(rows, ' ', 'en').length, rows.length);
});

test('a tract is found by its abbreviation or other name, from its start', () => {
  const rows = tractRows(tractCatalog('cdmd').bundles);
  const keys = (query: string, lang: 'en' | 'fr' = 'en') =>
    tractsMatching(rows, query, lang).map(({ key }) => key);
  assert.deepEqual(keys('SLF'), ['slf', 'slf1', 'slf2', 'slf3']);
  assert.deepEqual(keys('IFOF'), ['ifof']);
  assert.deepEqual(keys('ilf'), ['ilf']);
  assert.deepEqual(keys('CST'), ['cst']);
  assert.deepEqual(keys('pyramidal tract'), ['cst']);
  assert.deepEqual(keys('voie pyramidale', 'fr'), ['cst']);
  assert.deepEqual(keys('faisceau pyramidal', 'fr'), ['cst']);
  assert.deepEqual(keys('FFOI', 'fr'), ['ifof']);
  assert.deepEqual(keys('FLS', 'fr'), ['slf', 'slf1', 'slf2', 'slf3']);
  assert.deepEqual(keys('lf'), []);
});

test('a bridge names the tab, the count and the words, in both languages', () => {
  assert.equal(
    bridgeText('en', { mode: 'anatomy', count: 1 }, 'arcuate'),
    'Anatomy: 1 region matches “arcuate”',
  );
  assert.equal(
    bridgeText('en', { mode: 'anatomy', count: 1, groups: 1 }, 'frontal lobe'),
    'Anatomy: 1 group matches “frontal lobe”',
  );
  assert.equal(
    bridgeText('fr', { mode: 'anatomy', count: 3, groups: 1 }, 'cervelet'),
    'Anatomie\u202f: 1 groupe et 2 régions correspondent à «\u00a0cervelet\u00a0»',
  );
  assert.equal(
    bridgeText('en', { mode: 'diffusion', count: 2 }, 'arcuate'),
    'Tracts: 2 tract bundles match “arcuate”',
  );
  assert.equal(
    bridgeText('en', { mode: 'circuits', count: 1 }, 'basal ganglia'),
    'Circuits: 1 guided circuit matches “basal ganglia”',
  );
  assert.equal(
    bridgeText('en', { mode: 'circuits', count: 3, maps: 1 }, 'visual'),
    'Circuits: 1 map and 2 guided circuits match “visual”',
  );
  assert.equal(
    bridgeText('fr', { mode: 'circuits', count: 1, maps: 1 }, 'langage'),
    'Circuits : 1 carte correspond à « langage »',
  );
  assert.equal(
    bridgeText('en', { mode: 'deficits', count: 5 }, 'aphasia'),
    'Deficits: 5 lesion profiles match “aphasia”',
  );
  assert.equal(
    bridgeText('en', { mode: 'functions', count: 1 }, 'memory'),
    'Functions: 1 activation map matches “memory”',
  );
  assert.equal(
    bridgeText('fr', { mode: 'anatomy', count: 2 }, 'arqué'),
    'Anatomie : 2 régions correspondent à « arqué »',
  );
  assert.equal(
    bridgeText('fr', { mode: 'diffusion', count: 1 }, 'arqué'),
    'Faisceaux : 1 faisceau correspond à « arqué »',
  );
  assert.equal(
    bridgeText('fr', { mode: 'circuits', count: 2 }, 'thalamus'),
    'Circuits : 2 circuits guidés correspondent à « thalamus »',
  );
});

test('an empty list says only its own tab found nothing when another tab did', () => {
  const others = [{ mode: 'deficits', count: 18 } as const];
  assert.equal(noMatchText('en', 'functions', [], 'zzz'), 'No match for “zzz”');
  assert.equal(
    noMatchText('en', 'functions', others, 'neglect'),
    'No match for “neglect” in Functions',
  );
  assert.equal(
    noMatchText('fr', 'diffusion', others, 'négligence'),
    'Aucun résultat pour «\u00a0négligence\u00a0» dans l’onglet Faisceaux',
  );
});
