import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Manifest } from '../../types/index.ts';
import { createCatalog, withoutNetwork } from './catalog.ts';
import type { CabNpPartition } from './networks.ts';
import { anatomies, asRegion, asSettings, readModel } from './test-support.ts';

const published = anatomies.default;

const cortex = (id: string, hemisphere: string, source_name: string, atlas = 'destrieux') =>
  asRegion({ id, atlas, hemisphere, kind: 'cortex', source_name });

const manifest = {
  regions: [
    cortex('d:l:1', 'left', 'S_central'),
    cortex('d:r:1', 'right', 'S_central'),
    cortex('d:l:2', 'left', 'G_postcentral'),
    cortex('d:l:3', 'left', 'G_and_S_subcentral'),
    cortex('d:l:4', 'left', 'G_temp_sup-Lateral'),
    cortex('d:l:5', 'left', 'G_Ins_lg_and_S_cent_ins'),
    asRegion({
      id: 'd:l:0',
      atlas: 'destrieux',
      hemisphere: 'left',
      kind: 'non-region',
      source_name: 'Unknown',
    }),
    cortex('h:l:1', 'left', 'L_V1_ROI', 'hcp-mmp'),
    asRegion({
      id: 'a:l:1',
      atlas: 'aseg',
      hemisphere: 'left',
      kind: 'structure',
      source_name: 'Left-Putamen',
    }),
  ],
};

const settings = (over: object = {}) =>
  asSettings({
    atlas: 'destrieux',
    detail: 'aseg',
    hemisphere: 'both',
    cortexVisible: true,
    cortexOpacity: 1,
    isolatedRegion: null,
    ...over,
  });

const catalog = createCatalog(manifest);
const names = (found: ReturnType<typeof catalog.search>) => found.rows.map((row) => row.label.name);

test('an empty query returns nothing rather than everything', () => {
  assert.deepEqual(catalog.search('', settings()), { rows: [], total: 0, guess: false });
  assert.deepEqual(catalog.search('   ', settings()), { rows: [], total: 0, guess: false });
});

test('“network” is let go beside one of Yeo’s seven names only, in both languages', () => {
  const bare = {
    'default mode network': 'default mode',
    'Salience network': 'Salience',
    'ventral attention network': 'ventral attention',
    'frontoparietal control networks': 'frontoparietal control',
    'réseau du mode par défaut': 'mode par défaut',
    'Reseau visuel': 'visuel',
    'réseau de l’attention dorsale': 'attention dorsale',
    "réseau de l'attention ventrale": 'attention ventrale',
    'réseau limbique': 'limbique',
  };
  for (const [typed, name] of Object.entries(bare)) assert.equal(withoutNetwork(typed), name);
  // Another network's name, part of a word, or the word alone is searched as typed.
  for (const typed of ['language network', 'vis network', 'network', 'réseau du langage', 'réseau'])
    assert.equal(withoutNetwork(typed), typed);
});

test('results rank by prefix, then word boundary, then bare substring', () => {
  assert.deepEqual(names(catalog.search('central', settings())), [
    'Central sulcus', // prefix
    'Central sulcus', // prefix, other hemisphere
    'Long insular gyrus and central insular sulcus', // word boundary
    'Postcentral gyrus', // substring only
    'Subcentral gyrus and sulci', // substring only
  ]);
});

test('an exact code match outranks everything else', () => {
  const found = catalog.search('V1', settings({ atlas: 'hcp-mmp' }));
  assert.equal(found.rows[0].label.code, 'V1');
});

test('ties break alphabetically, then left hemisphere before right', () => {
  const found = catalog.search('Central sulcus', settings());
  // The insula's central sulcus, holding both words apart, follows.
  assert.deepEqual(
    found.rows.slice(0, 2).map((row) => row.region.hemisphere),
    ['left', 'right'],
  );
});

test('aliases are searchable', () => {
  assert.deepEqual(names(catalog.search('STG', settings())), [
    'Lateral aspect of the superior temporal gyrus',
  ]);
});

test('a side word limits aliases, codes and ranked matches before the result cap', () => {
  const local = createCatalog(manifest);
  const ids = (query: string) => local.search(query, settings()).rows.map((row) => row.region.id);
  assert.deepEqual(ids('RIGHT central sulcus'), ['d:r:1']);
  assert.deepEqual(ids('central sulcus, right'), ['d:r:1']);
  assert.deepEqual(ids('left STG'), ['d:l:4']);
  assert.deepEqual(ids('Left V1'), ['h:l:1']);
  assert.deepEqual(ids('right putamen'), []);
  const capped = local.search('left central', settings(), 1);
  assert.equal(capped.rows[0]!.region.id, 'd:l:1');
  assert.equal(capped.total, 4);
});

test('a French side word keeps Gyrus droit intact and accepts both forms of right', () => {
  const local = createCatalog({
    regions: [
      ...manifest.regions,
      cortex('l', 'left', 'G_rectus'),
      cortex('r', 'right', 'G_rectus'),
    ],
  });
  const ids = (query: string) =>
    local.search(query, settings({ lang: 'fr' })).rows.map((row) => row.region.id);
  assert.deepEqual(ids('Gyrus droit'), ['l', 'r']);
  assert.deepEqual(ids('Gyrus droit gauche'), ['l']);
  assert.deepEqual(ids('Gyrus droit droit'), ['r']);
  assert.deepEqual(ids('sillon central droit'), ['d:r:1']);
  assert.deepEqual(ids('Rolando droite'), ['d:r:1']);
});

test('hidden regions are returned with the reason, never silently dropped', () => {
  const found = catalog.search('putamen', settings({ hemisphere: 'right' }));
  assert.equal(found.rows.length, 1);
  assert.equal(found.rows[0].visible, false);
  assert.equal(found.rows[0].reason, 'hemisphere');
});

test('unlabelled cortex is never offered as a result', () => {
  assert.deepEqual(catalog.search('unlabelled', settings()).rows, []);
});

test('groups cover the active atlas, then the shared structures', () => {
  const groups = catalog.groups(settings());
  assert.deepEqual(
    groups.map((group) => group.name),
    ['Central', 'Insula', 'Parietal', 'Temporal', 'Basal ganglia'],
  );
  assert.deepEqual(
    groups.map((group) => group.rows.length),
    [3, 1, 1, 1, 1],
  );
  assert.deepEqual(
    groups.map((group) => group.kind),
    ['cortex', 'cortex', 'cortex', 'cortex', 'structure'],
  );
});

test('group keys stay distinct when a lobe and a system share a name', () => {
  // Destrieux has a Limbic lobe and aseg has a Limbic system. Keyed by name
  // alone, expanding one in the tree would expand both.
  const shared = createCatalog({
    regions: [
      cortex('d:l:9', 'left', 'G_oc-temp_med-Parahip'),
      asRegion({
        id: 'a:l:9',
        atlas: 'aseg',
        hemisphere: 'left',
        kind: 'structure',
        source_name: 'Left-Hippocampus',
      }),
    ],
  });
  const groups = shared.groups(settings());
  assert.deepEqual(
    groups.map((group) => group.name),
    ['Limbic', 'Limbic'],
  );
  assert.deepEqual(
    groups.map((group) => group.key),
    ['cortex:Limbic', 'structure:Limbic'],
  );
  assert.equal(new Set(groups.map((group) => group.key)).size, 2);
});

test('switching atlas switches which cortical groups exist', () => {
  assert.deepEqual(
    catalog.groups(settings({ atlas: 'hcp-mmp' })).map((g) => g.name),
    ['V–Z', 'Basal ganglia'],
  );
});

test('while CAB-NP colours the surface, its areas group, label and search by CAB-NP network', () => {
  const yeo = (id: string, source_name: string, network: string) =>
    asRegion({
      ...cortex(id, 'left', source_name, 'hcp-mmp'),
      networks: [{ network, fraction: 1 }],
    });
  const cabNp = createCatalog(
    { regions: [yeo('h:l:44', 'L_44_ROI', 'Default'), yeo('h:l:1', 'L_V1_ROI', 'Vis')] },
    'en',
    { regions: { 'h:l:44': 'Language', 'h:l:1': 'Visual1' } } as unknown as CabNpPartition,
  );
  const groupNames = (over: object) =>
    cabNp.groups(settings({ atlas: 'hcp-mmp', ...over })).map((g) => g.name);

  assert.deepEqual(groupNames({}), ['Default mode', 'Visual']);
  assert.deepEqual(groupNames({ surfaceColor: 'network' }), ['Default mode', 'Visual']);
  assert.deepEqual(groupNames({ surfaceColor: 'cab-np' }), ['Language', 'Primary visual']);
  assert.deepEqual(groupNames({ surfaceColor: 'cab-np', lang: 'fr' }), [
    'Langage',
    'Visuel primaire',
  ]);
  assert.equal(
    cabNp.label('h:l:44', settings({ surfaceColor: 'cab-np', lang: 'en' })).group,
    'Language',
  );
  assert.equal(cabNp.label('h:l:44', settings({ surfaceColor: 'atlas' })).group, 'Default mode');
  assert.equal(
    cabNp.search('44', settings({ atlas: 'hcp-mmp', surfaceColor: 'cab-np' })).rows[0].label.group,
    'Language',
  );
});

test('while Yeo’s 17 networks colour the surface, Schaefer’s parcels group, label and search by their 17-network', () => {
  const real = createCatalog(readModel<Manifest>(`${published}/manifest.json`));
  const on = (over: object) => settings({ atlas: 'schaefer', ...over });
  // Visual in the seven, Dorsal attention A in the seventeen.
  const parcel = readModel<Manifest>(`${published}/manifest.json`).regions.find(
    (region) => region.source_name === '7Networks_LH_Vis_31',
  )!;
  assert.equal(parcel.source_17_network_name, '17Networks_LH_DorsAttnA_SPL_2');
  assert.equal(real.label(parcel.id, on({ surfaceColor: 'atlas' })).group, 'Visual');
  assert.equal(real.label(parcel.id, on({ surfaceColor: 'network' })).group, 'Visual');
  assert.equal(
    real.label(parcel.id, on({ surfaceColor: 'network-17' })).group,
    'Dorsal attention A',
  );
  assert.equal(
    real.label(parcel.id, on({ surfaceColor: 'network-17', lang: 'fr' })).group,
    'Attention dorsale A',
  );
  const groups = (over: object) => real.groups(on(over)).map((group) => group.name);
  assert.equal(groups({ surfaceColor: 'network' }).includes('Temporal parietal'), false);
  const seventeen = groups({ surfaceColor: 'network-17', lang: 'en' });
  for (const name of ['Visual central', 'Temporal parietal', 'Default mode C', 'Limbic B']) {
    assert.ok(seventeen.includes(name), name);
  }
  assert.equal(seventeen.includes('Visual'), false);
  // Another atlas's regions lie in several networks and keep their own groups.
  const destrieux = settings({ atlas: 'destrieux' });
  assert.deepEqual(
    real.groups({ ...destrieux, surfaceColor: 'network-17' }).map((group) => group.name),
    real.groups({ ...destrieux, surfaceColor: 'atlas' }).map((group) => group.name),
  );
});

test('the visible rows exclude unlabelled medial surfaces', () => {
  const real = readModel<Manifest>(`${published}/manifest.json`);
  const full = createCatalog(real);
  const structures = real.detail_levels.find((level) => level.id === 'aseg')!.region_count;
  const supplemental = real.supplemental_layers!.reduce(
    (count, layer) => count + layer.region_count,
    0,
  );
  const internal = structures + supplemental;
  const visible = (over: object) =>
    full.groups(settings(over)).flatMap(({ rows }) => rows.filter((row) => row.visible)).length;
  // Exporter counts exclude medial walls and preserve each specimen's coverage.
  for (const atlas of real.atlases) {
    assert.equal(visible({ atlas: atlas.id }), atlas.region_count + internal);
  }
  assert.equal(visible({ cortexVisible: false }), internal);
});

test('a capped result set reports the true total, never a silent cut', () => {
  // "s" matches hundreds of regions. Returning 50 without saying so is the
  // silent absence this navigator exists to avoid.
  const real = readModel<Manifest>(`${published}/manifest.json`);
  const full = createCatalog(real);
  const found = full.search('s', settings(), 50);
  assert.equal(found.rows.length, 50);
  assert.ok(found.total > 50, `expected more than 50 matches, got ${found.total}`);
});

test('cut-only regions are grouped by the cut atlas, not the surface atlas', () => {
  const manifest = {
    regions: [
      asRegion({
        id: 'destrieux:left:1',
        kind: 'cortex',
        atlas: 'destrieux',
        hemisphere: 'left',
        source_name: 'G_cuneus',
      }),
      asRegion({
        id: 'nextbrain:left:48',
        kind: 'tissue-region',
        atlas: 'nextbrain',
        hemisphere: 'left',
        source_label_id: 48,
        source_name: 'head_of_caudate',
      }),
    ],
  };
  const catalog = createCatalog(manifest);
  const settings = asSettings({
    atlas: 'destrieux',
    cutAtlas: 'nextbrain',
    cutActive: true,
    detail: 'aseg',
    hemisphere: 'both',
    cortexVisible: true,
    cortexOpacity: 1,
    isolatedRegion: null,
  });
  const kinds = catalog.groups(settings).map((group) => group.kind);
  assert.ok(kinds.includes('tissue'), 'a cut-only section is offered');

  // Switching the cut atlas away must drop the section entirely, while the
  // surface atlas choice leaves it alone.
  const other = catalog.groups({ ...settings, cutAtlas: 'destrieux' });
  assert.equal(
    other.some((group) => group.kind === 'tissue'),
    false,
  );
  const otherSurface = catalog.groups({ ...settings, atlas: 'hcp-mmp' });
  assert.equal(
    otherSurface.some((group) => group.kind === 'tissue'),
    true,
  );
});

test('white matter is offered under every cut atlas that carries it', () => {
  const catalog = createCatalog({
    regions: [
      asRegion({
        id: 'wmparc:left:3024',
        kind: 'tissue-region',
        atlas: 'wmparc',
        hemisphere: 'left',
        source_name: 'precentral',
        cut_atlases: ['destrieux', 'hcp-mmp'],
      }),
    ],
  });
  const rows = (cutAtlas: string) =>
    catalog
      .groups(settings({ cutAtlas, cutActive: true }))
      .flatMap((group) => group.rows.map((row) => row.label.name));
  assert.deepEqual(rows('destrieux'), ['White matter of the precentral gyrus']);
  assert.deepEqual(rows('hcp-mmp'), ['White matter of the precentral gyrus']);
  assert.deepEqual(rows('nextbrain'), []);
});

const cordRegion = (
  id: string,
  hemisphere: string,
  name: string,
  family: string,
  order: number,
  aliases: Record<string, string[]> = { en: [], fr: [] },
) =>
  asRegion({
    id: `pam50:${hemisphere}:${id}`,
    atlas: 'pam50',
    kind: 'structure',
    hemisphere,
    supplemental: true,
    source_name: name,
    display_names: { en: name, fr: name },
    system_names: { en: 'Spinal cord', fr: 'Moelle épinière' },
    family: family.toLowerCase(),
    family_names: { en: family, fr: family },
    family_order: order,
    aliases,
  });

test('spinal cord rows sit under their family, in the order the model publishes', () => {
  const cord = createCatalog({
    regions: [
      cordRegion('cauda-equina', 'midline', 'Cauda equina', 'Roots and ganglia', 9),
      cordRegion('gracile-fasciculus', 'right', 'Gracile fasciculus', 'Posterior funiculus', 1),
      cordRegion('anterior-horn', 'left', 'Anterior horn of spinal cord', 'Anterior horn', 7),
      cordRegion('cuneate-fasciculus', 'left', 'Cuneate fasciculus', 'Posterior funiculus', 1),
      cordRegion('gracile-fasciculus', 'left', 'Gracile fasciculus', 'Posterior funiculus', 1),
    ],
  });
  const [group] = cord.groups(settings({ detail: 'learning' }));
  assert.equal(group.name, 'Spinal cord');
  assert.deepEqual(
    group.rows.map((row) => [row.label.subgroup, row.label.name, row.region.hemisphere]),
    [
      ['Posterior funiculus', 'Cuneate fasciculus', 'left'],
      ['Posterior funiculus', 'Gracile fasciculus', 'left'],
      ['Posterior funiculus', 'Gracile fasciculus', 'right'],
      ['Anterior horn', 'Anterior horn of spinal cord', 'left'],
      ['Roots and ganglia', 'Cauda equina', 'midline'],
    ],
  );
});

test('CAT-22 · results in the same tier go by family order, then by name', () => {
  const cord = createCatalog({
    regions: [
      cordRegion('alpha', 'left', 'Alpha tract', 'Second family', 2),
      cordRegion('zeta', 'left', 'Zeta tract', 'First family', 1),
    ],
  });
  const found = cord.search('tract', settings({ detail: 'learning' }));
  assert.deepEqual(
    found.rows.map((row) => row.label.name),
    ['Zeta tract', 'Alpha tract'],
  );
});

test('numbered names go in number order, in results and in groups, in both languages', () => {
  const cord = createCatalog({
    regions: [
      cordRegion('ten', 'left', 'Segment 10', 'Segments', 1),
      cordRegion('two', 'left', 'Segment 2', 'Segments', 1),
    ],
  });
  for (const lang of ['en', 'fr']) {
    const shown = settings({ detail: 'learning', lang });
    const found = cord.search('segment', shown);
    assert.deepEqual(
      found.rows.map((row) => row.label.name),
      ['Segment 2', 'Segment 10'],
    );
    assert.deepEqual(
      cord.groups(shown).flatMap((group) => group.rows.map((row) => row.label.name)),
      ['Segment 2', 'Segment 10'],
    );
  }
});

test('spinal cord structures answer to the clinical aliases of each language', () => {
  const tract = cordRegion(
    'posterolateral-tract',
    'left',
    'Posterolateral tract',
    'White matter',
    0,
    { en: ["Lissauer's tract"], fr: ['Faisceau de Lissauer'] },
  );
  const cord = createCatalog({ regions: [tract] });
  assert.equal(cord.search('lissauer', settings()).rows[0]?.region.id, tract.id);
  assert.equal(
    cord.search('faisceau de lissauer', settings({ lang: 'fr' })).rows[0]?.region.id,
    tract.id,
  );
});

test('an accented letter is not a word start: French "ra" finds “raphé”, not “latérale”', () => {
  const rows = (name: string, id: string) =>
    asRegion({
      id,
      atlas: 'a',
      hemisphere: 'left',
      kind: 'structure',
      supplemental: true,
      source_name: name,
      display_names: { en: name, fr: name },
      system_names: { en: 'S', fr: 'S' },
      family_order: 0,
    });
  const catalog = createCatalog(
    {
      regions: [
        rows('Aire hypothalamique latérale (partie postérieure)', 'a:left:1'),
        rows('Noyau dorsal du raphé', 'a:left:2'),
      ],
    },
    'fr',
  );
  assert.deepEqual(names(catalog.search('ra', settings({ lang: 'fr' }))), [
    'Noyau dorsal du raphé',
  ]);
});

test('what is on screen ranks first, so the first result never changes the anatomy', () => {
  const real = readModel<Manifest>(`${published}/manifest.json`);
  const full = createCatalog(real);
  const found = full.search('putamen', settings({ detail: 'learning' }));
  // FreeSurfer's and NextBrain's putamen match as well as the teaching set's, but are not on screen.
  assert.ok(found.rows.some((row) => !row.visible));
  const firstHidden = found.rows.findIndex((row) => !row.visible);
  assert.ok(found.rows.slice(firstHidden).every((row) => !row.visible));
  assert.deepEqual(
    found.rows.slice(0, 2).map((row) => row.region.id),
    ['learning:left:putamen', 'learning:right:putamen'],
  );
});

test('a match not on screen brings the on-screen region that stands in for it, saying why', () => {
  const real = readModel<Manifest>(`${published}/manifest.json`);
  const { units } = readModel<{ units: Record<string, string> }>(
    `${published}/neuropsych-domains.json`,
  );
  const found = createCatalog(real, 'en', null, units).search(
    'hippocampus',
    settings({ detail: 'learning' }),
  );
  // No teaching-set name says hippocampus: its Hippocampal formation stands in for FreeSurfer's.
  const first = found.rows[0]!;
  assert.equal(first.region.id, 'learning:left:hippocampus');
  assert.equal(first.visible, true);
  assert.equal(first.via?.name, 'Hippocampus');
  assert.ok(found.rows.some((row) => row.region.id === 'aseg:left:17' && !row.visible));
});

test('a misspelt name finds what the name finds, one edit allowed from five letters, two from eight', () => {
  const real = readModel<Manifest>(`${published}/manifest.json`);
  const { units } = readModel<{ units: Record<string, string> }>(
    `${published}/neuropsych-domains.json`,
  );
  const full = createCatalog(real, 'en', null, units);
  const learning = settings({ detail: 'learning' });
  const firstTwo = (query: string) =>
    full
      .search(query, learning)
      .rows.slice(0, 2)
      .map((row) => row.region.id);
  assert.deepEqual(firstTwo('hipocampus'), [
    'learning:left:hippocampus',
    'learning:right:hippocampus',
  ]);
  assert.deepEqual(firstTwo('hipocampus'), firstTwo('hippocampus'));
  const right = full.search('right hipocampus', learning);
  assert.equal(right.rows[0]!.region.id, 'learning:right:hippocampus');
  assert.ok(right.rows.every((row) => row.region.hemisphere === 'right'));
  assert.deepEqual(firstTwo('amigdala'), firstTwo('amygdala'));
  assert.deepEqual(firstTwo('parahipocampal gyrus'), firstTwo('parahippocampal gyrus'));
  // A dropped letter and a swap: two edits in an eleven-letter word.
  assert.ok(names(full.search('hipocampsu', learning)).includes('Hippocampus'));
  // Under five letters nothing is a typo: "ponx" is one edit from Pons.
  assert.equal(full.search('ponx', learning).total, 0);
  assert.equal(full.search('gyrs', learning).total, 0);
  // Two edits in a seven-letter word are too many.
  assert.equal(catalog.search('pttamn', settings()).total, 0);
});

test('names found by a misspelling are a guess; a name, a word order and a plural are not', () => {
  const full = createCatalog(readModel<Manifest>(`${published}/manifest.json`));
  const learning = settings({ detail: 'learning' });
  for (const query of ['hipocampus', 'pinael gland', 'solitary tract']) {
    const found = full.search(query, learning);
    assert.ok(found.total > 0, query);
    assert.equal(found.guess, true, query);
  }
  for (const query of ['hippocampus', 'temporal superior', 'ventricles', 'cerebellar peduncles']) {
    const found = full.search(query, learning);
    assert.ok(found.total > 0, query);
    assert.equal(found.guess, false, query);
  }
  assert.equal(full.search('zzzz', learning).guess, false);
  assert.deepEqual(
    new Set(names(full.search('ventricles', learning))),
    new Set(names(full.search('ventricle', learning))),
  );
});

test('a typo one edit away ranks above one two edits away, whatever the alphabet says', () => {
  const real = readModel<Manifest>(`${published}/manifest.json`);
  // One letter from paracentral, two from precentral; "Inferior part of the precentral sulcus" sorts first.
  const rows = createCatalog(real)
    .search('pxracentral', settings())
    .rows.filter((row) => row.visible)
    .map((row) => row.label.name.toLowerCase());
  const lastOneEdit = rows.findLastIndex((name) => name.includes('paracentral'));
  const firstTwoEdits = rows.findIndex((name) => !name.includes('paracentral'));
  assert.ok(rows.some((name) => name.includes('precentral')));
  assert.ok(lastOneEdit < firstTwoEdits, rows.join('\n'));
});

test('a query spelt as some name is never padded with names a typo away', () => {
  const real = readModel<Manifest>(`${published}/manifest.json`);
  // "central" is one edit from "ventral", so a typo pass beside exact matches would add it.
  const found = createCatalog(real).search('ventral', settings({ detail: 'learning' }));
  assert.ok(found.total > 0);
  for (const { label, via } of found.rows) {
    const names = [label, via].flatMap((found) => (found ? [found.name, ...found.aliases] : []));
    assert.match(names.join(' '), /ventral/i);
  }
});

test('a correctly spelt query finds names holding its words in another order, ranked after names holding it whole', () => {
  const real = readModel<Manifest>(`${published}/manifest.json`);
  const full = createCatalog(real);
  const shown = (query: string) =>
    full
      .search(query, settings())
      .rows.filter((row) => row.visible)
      .map((row) => row.label.name.toLowerCase());
  const superiorTemporal = shown('superior temporal');
  assert.ok(superiorTemporal.length > 0);
  assert.deepEqual(shown('temporal superior').toSorted(), superiorTemporal.toSorted());
  assert.deepEqual(shown('sup temporal').toSorted(), superiorTemporal.toSorted());
  assert.ok(shown('front inf').includes('inferior frontal sulcus'));
  // "Posterior-dorsal cingulate gyrus" holds both words, apart.
  const posterior = shown('posterior cingulate');
  const firstApart = posterior.findIndex((name) => !name.includes('posterior cingulate'));
  assert.ok(posterior.includes('posterior-dorsal cingulate gyrus'));
  assert.ok(firstApart > 0, posterior.join('\n'));
  assert.ok(posterior.slice(firstApart).every((name) => !name.includes('posterior cingulate')));
});
