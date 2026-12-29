import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import type { Language, Manifest, Region } from '../../types/index.ts';
import { createCatalog } from './catalog.ts';
import {
  FUNCTIONAL_LEVELS,
  functionalName,
  functionalRegionOf,
  validateFunctionalRegions,
  type FunctionalRegions,
} from './functional-regions.ts';
import { beneathCortex, labelOf } from './labels.ts';
import { networkBasis, networksOf, validateCabNp, type CabNpPartition } from './networks.ts';
import {
  ALL_DOMAINS,
  domainAreas,
  domainPaint,
  domainStudies,
  functionsAt,
  groupedDomains,
  matchingTerms,
  nearestName,
  overviewDomains,
  scoredRegion,
  validateNeuropsychDomains,
  zBand,
  type NeuropsychDomains,
  type NeurosynthTerms,
} from './neuropsych-domains.ts';
import { asRegion, asSettings, readModel } from './test-support.ts';

// The published anatomy, parsed and validated once for every test in this file.
let manifest: Manifest;
let regionsById: Map<string, Region>;
let cabNp: CabNpPartition;
let functional: FunctionalRegions;
let domains: NeuropsychDomains;
let terms: NeurosynthTerms;
const catalogs = {} as Record<Language, ReturnType<typeof createCatalog>>;

beforeAll(() => {
  manifest = readModel<Manifest>('cdmd/manifest.json');
  regionsById = new Map(manifest.regions.map((region) => [region.id, region]));
  cabNp = readModel<CabNpPartition>(`cdmd/${manifest.cab_np!.file}`);
  functional = readModel<FunctionalRegions>(`cdmd/${manifest.functional_regions!.file}`);
  terms = readModel<NeurosynthTerms>(`cdmd/${manifest.neurosynth_terms!.file}`);
  domains = validateNeuropsychDomains(
    readModel<NeuropsychDomains>(`cdmd/${manifest.neuropsych_domains!.file}`),
    regionsById,
    terms,
  );
  for (const lang of ['en', 'fr'] as const) catalogs[lang] = createCatalog(manifest, lang, cabNp);
});

const settings = (over: object = {}) =>
  asSettings({
    atlas: 'destrieux',
    detail: 'aseg',
    hemisphere: 'both',
    cortexVisible: true,
    cortexOpacity: 1,
    internalVisible: true,
    spinalCordVisible: true,
    isolatedRegion: null,
    hiddenRegions: new Set(),
    cutAtlas: null,
    cutActive: false,
    surfaceColor: 'atlas',
    lang: 'en',
    ...over,
  });

const sizes = (groups: { key: string; rows: unknown[] }[]) =>
  Object.fromEntries(groups.map((group) => [group.key, group.rows.length]));

test('CAT-07: a region without a label stops the catalogue from building', () => {
  const nameless = asRegion({ id: 'x:l:1', atlas: 'x', kind: 'structure', source_name: 'Nowhere' });
  assert.throws(() => createCatalog({ regions: [nameless] }), /Region has no label: x:l:1/);
});

describe('the published cdmd anatomy', () => {
  test('CAT-07: all 2136 regions have a non-empty name and group in English and French', () => {
    assert.equal(manifest.regions.length, 2136);
    for (const region of manifest.regions) {
      for (const lang of ['en', 'fr'] as const) {
        const label = labelOf(region, lang);
        assert.ok(label?.name && label.group, `${region.id} ${lang}`);
      }
    }
  });

  test('CAT-16: deep forebrain structures and the insides of the brainstem and cerebellum lie hidden', () => {
    const beneath = manifest.regions.filter(beneathCortex).map((region) => region.id);
    for (const id of [
      'aseg:left:17',
      'aseg:left:12',
      'aseg:midline:253',
      'learning:left:fornix',
      'nextbrain:left:9001',
      'learning:left:dentate',
    ])
      assert.ok(beneath.includes(id), id);
    for (const id of [
      'aseg:left:8',
      'aseg:midline:16',
      'learning:left:pons',
      'learning:lobule-v-left',
      'destrieux:left:38',
    ])
      assert.ok(!beneath.includes(id), id);
    assert.ok(manifest.regions.filter((r) => r.kind === 'cortex').every((r) => !beneathCortex(r)));
  });

  test('CAT-18: the 34 spinal cord regions are registered to the MRI, like every region', () => {
    const cord = manifest.regions.filter((region) => region.atlas === 'pam50');
    assert.equal(cord.length, 34);
    assert.ok(cord.every((region) => region.mri_registered === true));
    assert.ok(!manifest.regions.some((region) => region.mri_registered === false));
  });

  test('CAT-22: "Broca", "cunéus" and "cuneus" find the published rows', () => {
    const french = settings({ lang: 'fr' });
    const ids = (query: string, lang: Language, over: object = {}) =>
      catalogs[lang].search(query, settings({ lang, ...over })).rows.map((row) => row.region.id);
    assert.deepEqual(ids('Broca', 'fr', { lang: 'fr' }), [
      'destrieux:left:12',
      'destrieux:right:12',
      'destrieux:left:14',
      'destrieux:right:14',
      'hcp-mmp:left:74',
      'hcp-mmp:right:74',
      'hcp-mmp:left:75',
      'hcp-mmp:right:75',
      'julich:left:2',
      'julich:right:2',
      'julich:left:1',
      'julich:right:1',
      'nextbrain:left:111',
      'nextbrain:right:10111',
    ]);
    assert.deepEqual(ids('cunéus', 'fr'), ids('cuneus', 'fr'));
    assert.ok(catalogs.fr.search('cuneus', french).rows.some((r) => r.label.name === 'Cunéus'));
    const english = catalogs.en.search('cuneus', settings());
    assert.equal(english.total, 40);
    // Destrieux's, on screen, ahead of the exact names of atlases that are not, Desikan-Killiany's first.
    assert.deepEqual(
      english.rows.slice(0, 5).map((row) => row.region.id),
      [
        'destrieux:left:11',
        'destrieux:right:11',
        'destrieux:left:30',
        'destrieux:right:30',
        'desikan:left:5',
      ],
    );
    assert.equal(catalogs.en.search('V1', settings({ atlas: 'hcp-mmp' })).rows[0].label.code, 'V1');
  });

  test('a network’s name finds the same parcels with “network” or « réseau » as without', () => {
    const ids = (query: string, lang: Language) =>
      catalogs[lang]
        .search(query, settings({ lang, atlas: 'schaefer' }), Infinity)
        .rows.map((row) => row.region.id);
    for (const [lang, query, bare] of [
      ['en', 'default mode network', 'default mode'],
      ['en', 'dorsal attention network', 'dorsal attention'],
      ['en', 'right limbic network', 'right limbic'],
      ['fr', 'réseau du mode par défaut', 'mode par défaut'],
      ['fr', 'réseau de l’attention dorsale', 'attention dorsale'],
    ] as const) {
      const found = ids(query, lang);
      assert.ok(found[0]?.startsWith('schaefer:'), query);
      assert.deepEqual(found, ids(bare, lang), query);
    }
  });

  test('CAT-22: the published search totals are fixed', () => {
    const total = (query: string, lang: Language) =>
      catalogs[lang].search(query, settings({ lang })).total;
    assert.equal(total('s', 'en'), 951);
    assert.equal(total('noyau', 'fr'), 277);
    assert.equal(total('zzz', 'en'), 0);
    assert.equal(total('', 'en'), 0);
  });

  test('CAT-24: a search for "s" is capped at 50 rows of 951', () => {
    const found = catalogs.en.search('s', settings());
    assert.equal(found.rows.length, 50);
    assert.equal(found.total, 951);
    assert.equal(catalogs.en.search('s', settings(), 5).rows.length, 5);
  });

  test('CAT-72: classical names find the HCP-MMP and Julich-Brain areas they name, in English and French', () => {
    // Left-side HCP-MMP and Julich-Brain matches only.
    const areas = (query: string, lang: Language) =>
      catalogs[lang]
        .search(query, settings({ lang }), Infinity)
        .rows.map((row) => row.region.id)
        .filter((id) => /^(hcp-mmp|julich):left:/.test(id))
        .sort();
    const motor = ['hcp-mmp:left:8', 'julich:left:47', 'julich:left:48'];
    const visual = ['hcp-mmp:left:1', 'julich:left:8'];
    const somatosensory = [
      'hcp-mmp:left:51',
      'hcp-mmp:left:52',
      'hcp-mmp:left:53',
      'hcp-mmp:left:9',
      'julich:left:49',
      'julich:left:50',
      'julich:left:51',
      'julich:left:81',
    ];
    const auditory = ['hcp-mmp:left:24', 'julich:left:11', 'julich:left:14', 'julich:left:16'];
    const area44 = ['hcp-mmp:left:74', 'julich:left:2'];
    const area45 = ['hcp-mmp:left:75', 'julich:left:1'];
    const cases: [string, string, string[]][] = [
      ['primary motor cortex', 'cortex moteur primaire', motor],
      ['motor cortex', 'cortex moteur', motor],
      ['M1', 'M1', motor],
      ['primary visual cortex', 'cortex visuel primaire', visual],
      ['striate cortex', 'cortex strié', visual],
      ['Brodmann 17', 'aire de Brodmann 17', visual],
      ['primary somatosensory cortex', 'cortex somesthésique primaire', somatosensory],
      ['primary somatosensory', 'cortex somatosensoriel primaire', somatosensory],
      ['primary auditory cortex', 'cortex auditif primaire', auditory],
      ['BA 44', 'BA44', area44],
      ['area 44', 'aire 44', area44],
      ['Brodmann area 45', 'aire 45 de Brodmann', area45],
      ['Broca', 'Broca', [...area45, ...area44].sort()],
      ['area 55b', 'aire 55b', ['hcp-mmp:left:12']],
      ['Wernicke', 'Wernicke', []],
    ];
    for (const [english, french, expected] of cases) {
      assert.deepEqual(areas(english, 'en'), expected, english);
      assert.deepEqual(areas(french, 'fr'), expected, french);
    }
  });

  test('CAT-23: common abbreviations and other names find the structures the atlases draw', () => {
    const first = (query: string, lang: 'en' | 'fr' = 'en') =>
      catalogs[lang].search(query, { ...settings({ detail: 'learning' }), lang }).rows[0]?.region
        .id;
    assert.equal(first('STN'), 'learning:left:subthalamic');
    assert.equal(first('NST', 'fr'), 'learning:left:subthalamic');
    assert.equal(first('LGN'), 'learning:left:lateral-geniculate');
    assert.equal(first('CGL', 'fr'), 'learning:left:lateral-geniculate');
    assert.equal(first('corps genouillé latéral', 'fr'), 'learning:left:lateral-geniculate');
    assert.equal(first('MGN'), 'learning:left:medial-geniculate');
    assert.equal(first('GPe'), 'learning:left:pallidum-external');
    assert.equal(first('SNc'), 'learning:left:substantia-nigra');
    assert.equal(first('NAcc'), 'learning:left:accumbens');
    assert.equal(first('Sylvian fissure'), 'destrieux:left:41');
    // Destrieux's opercular part, the first of the two that form it.
    for (const query of ["Broca's area", "Broca's", 'broca']) {
      assert.equal(first(query), 'destrieux:left:12', query);
    }
    assert.equal(first('aire de Broca', 'fr'), 'destrieux:left:12');
    for (const query of ['VPL', 'VMH', 'brain stem']) assert.ok(first(query), query);
  });

  // English names from FIPAT's Terminologia Neuroanatomica, French from FIPAT's TA98 list and the
  // Académie nationale de médecine's dictionary.
  describe('CAT-23: a textbook name finds the structure it names, or the parts that make it up', () => {
    const CALLOSUM = ['Corpus callosum, anterior', 'CC_Anterior'];
    const BODY = ['mid-anterior', 'central', 'mid-posterior'].map(
      (part) => `Corpus callosum, ${part}`,
    );
    const BODY_ASEG = ['CC_Mid_Anterior', 'CC_Central', 'CC_Mid_Posterior'];
    const SPLENIUM = ['Corpus callosum, posterior', 'CC_Posterior'];
    const INTERPOSED = [
      'Interposed nuclei',
      'lateral_interpositus_(emboliform)_nucleus',
      'medial_interpositus_(globose)_nucleus',
    ];
    const DEEP_CEREBELLAR = [
      'Cerebellar dentate nucleus',
      'dentate_(lateral)_nucleus',
      'Fastigial nucleus',
      'fastigial_(medial)_nucleus',
      ...INTERPOSED,
    ];
    const VERMIS = [
      'Vermis VI (declive)',
      'Vermis VII (folium and tuber)',
      'Vermis VIII (pyramis)',
      'Vermis IX (uvula)',
      'Vermis X (nodulus)',
    ];
    const AMYGDALA = ['Amygdala and transition areas', 'Amygdala', 'amygdaloid_complex'];
    const POSTERIOR_FUNICULUS = ['fasciculus gracilis', 'fasciculus cuneatus'];
    test.each<[Language, string, string[]]>([
      ['en', 'mammillary body', ['Mammillary nuclei']],
      ['en', 'mammillary bodies', ['Mammillary nuclei']],
      [
        'en',
        'lateral geniculate body',
        ['Lateral geniculate nucleus', 'dorsal_lateral_geniculate_nucleus'],
      ],
      [
        'en',
        'medial geniculate body',
        ['Dorsal medial geniculate nucleus', 'dorsal_medial_geniculate_nucleus'],
      ],
      ['en', 'pineal gland', ['pineal_body']],
      ['fr', 'glande pinéale', ['pineal_body']],
      ['en', 'subthalamic nuclei', ['Subthalamic nucleus']],
      ['en', 'head of the caudate nucleus', ['head_of_caudate']],
      ['en', 'body of caudate nucleus', ['body_of_caudate']],
      ['en', 'tail of caudate nucleus', ['tail_of_caudate']],
      ['en', 'amygdaloid body', AMYGDALA],
      ['en', 'amygdaloid nuclei', AMYGDALA],
      ['fr', 'corps amygdaloïde', AMYGDALA],
      ['en', 'genu of corpus callosum', CALLOSUM],
      ['en', 'rostrum of corpus callosum', CALLOSUM],
      ['en', 'body of corpus callosum', [...BODY, ...BODY_ASEG]],
      ['en', 'splenium of the corpus callosum', SPLENIUM],
      ['fr', 'genou du corps calleux', CALLOSUM],
      ['fr', 'tronc du corps calleux', [...BODY, ...BODY_ASEG]],
      ['fr', 'splénium du corps calleux', SPLENIUM],
      ['en', 'vermis of cerebellum', VERMIS],
      ['fr', 'vermis du cervelet', VERMIS],
      ['en', 'anterior lobe of the cerebellum', ['Lobules I–IV', 'Lobule V']],
      ['fr', 'lobe antérieur du cervelet', ['Lobules I–IV', 'Lobule V']],
      ['en', 'tonsil of cerebellum', ['Lobule IX (tonsil)']],
      ['en', 'cerebellar tonsil', ['Lobule IX (tonsil)']],
      ['fr', 'amygdale cérébelleuse', ['Lobule IX (tonsil)']],
      ['en', 'flocculonodular lobe', ['Lobule X (flocculus)', 'Vermis X (nodulus)']],
      ['fr', 'lobe floculonodulaire', ['Lobule X (flocculus)', 'Vermis X (nodulus)']],
      ['fr', 'lobe flocculonodulaire', ['Lobule X (flocculus)', 'Vermis X (nodulus)']],
      ['en', 'nodule of vermis', ['Vermis X (nodulus)']],
      ['en', 'deep cerebellar nuclei', DEEP_CEREBELLAR],
      ['fr', 'noyaux du cervelet', DEEP_CEREBELLAR],
      ['en', 'interposed nucleus', INTERPOSED],
      ['en', 'raphe nuclei', ['DR', 'MnR', 'dorsal_raphe_nucleus']],
      ['en', 'locus ceruleus', ['LC']],
      ['en', 'pontine nuclei', ['pontine_nucleus']],
      ['fr', 'noyaux du pont', ['pontine_nucleus']],
      ['en', 'posterior funiculus', POSTERIOR_FUNICULUS],
      ['fr', 'cordon postérieur', POSTERIOR_FUNICULUS],
      ['fr', 'locus niger', ['Substantia nigra', 'substantia_nigra']],
      ['fr', 'protubérance', ['Pontine territory', 'pons']],
      ['en', 'basilar artery', ['basilar']],
      ['fr', 'tronc basilaire', ['basilar']],
      ['en', 'superior cerebellar artery', ['superior-cerebellar']],
      ['fr', 'artère cérébelleuse supérieure', ['superior-cerebellar']],
      ['en', 'posterior inferior cerebellar artery', ['inferior-cerebellar']],
      ['en', 'anterior inferior cerebellar artery', ['inferior-cerebellar']],
      ['en', 'PICA', ['inferior-cerebellar']],
      ['en', 'AICA', ['inferior-cerebellar']],
      ['en', 'lenticulostriate artery', ['lateral-lenticulostriate']],
      ['en', 'anterior choroidal artery', ['anterior-choroidal-thalamoperforating']],
      ['en', 'transverse temporal gyri', ['G_temp_sup-G_T_transv']],
      ['en', 'insular lobe', ['insula']],
      [
        'en',
        'ventral posterolateral nucleus',
        [
          'rostral_division_of_ventral_posterior_lateral_nucleus',
          'caudal_division_of_ventral_posterior_lateral_nucleus',
        ],
      ],
      [
        'en',
        'ventral posteromedial nucleus',
        ['ventral_posterior_medial_nucleus', 'parvocellular_division_of_vpm'],
      ],
    ])('%s · %s', (lang, query, expected) => {
      const found = catalogs[lang]
        .search(query, settings({ lang, detail: 'learning' }), Infinity)
        .rows.filter((row) => !row.via)
        .map((row) => row.region.source_name!.replace(/^(?:left|right)[- ]/i, ''));
      assert.deepEqual([...new Set(found)].sort(), [...expected].sort());
    });
  });

  test.each([
    ['en', 'lateral sulcus'],
    ['fr', 'sillon latéral'],
  ] as const)(
    'CAT-23: %s · “%s” finds Destrieux’s lateral fissure before the sulci with both words',
    (lang, query) => {
      const [first] = catalogs[lang].search(query, settings({ lang })).rows;
      assert.equal(first?.region.source_name, 'Lat_Fis-post');
    },
  );

  test('CAT-23: an artery’s name is a search name of its territory, not its title', () => {
    for (const lang of ['en', 'fr'] as const) {
      const territories = catalogs[lang].search(
        lang === 'en' ? 'artery territory' : 'territoire de l’artère',
        settings({ lang }),
      ).rows;
      assert.ok(territories.length > 0, lang);
      for (const { label } of territories) {
        assert.doesNotMatch(label.name, /^(artery|artère|tronc)\b/i);
        assert.ok(
          label.aliases
            .filter((name) => /art[eè]re?|tronc/i.test(name))
            .every((name) => /territ/i.test(name)),
          label.name,
        );
      }
    }
  });

  test('ANAT-36: the empty search is right that no nerve, meninx, cistern or vessel is drawn', () => {
    for (const { id, atlas } of manifest.regions) {
      // An arterial region is tissue: the territory of the artery it is named for.
      if (atlas === 'arterial') continue;
      const { name } = catalogs.en.label(id);
      assert.doesNotMatch(
        name,
        /\b(nerve|dura|arachnoid|pia|falx|tentorium|cistern|artery|vein|sinus)\b/i,
        id,
      );
    }
  });

  test('CAT-22: three letters match no word’s inside, but a numbered code’s', () => {
    const found = (query: string) =>
      catalogs.en.search(query, settings({ detail: 'learning' }), Infinity).rows;
    // SMA is Julich-Brain's Area 6mp, not the hypothalamus's suprachiasmatic nucleus.
    const sma = found('SMA');
    assert.ok(sma.length);
    assert.ok(sma.every(({ region }) => region.atlas === 'julich'));
    assert.ok(found('MV1').some(({ region }) => region.source_name === 'L_VMV1_ROI'));
  });

  test('CAT-25: the destrieux list holds the published groups and row counts', () => {
    const groups = catalogs.en.groups(settings());
    assert.deepEqual(sizes(groups), {
      'cortex:Central': 6,
      'cortex:Cingulate': 14,
      'cortex:Frontal': 38,
      'cortex:Insula': 10,
      'cortex:Lateral fissure': 6,
      'cortex:Limbic': 4,
      'cortex:Occipital': 26,
      'cortex:Parietal': 18,
      'cortex:Temporal': 26,
      'structure:Basal ganglia': 8,
      'structure:Brainstem': 17,
      'structure:Cerebellum': 4,
      'structure:Corpus callosum': 5,
      'structure:Diencephalon': 4,
      'structure:Limbic': 4,
      'structure:Spinal cord': 34,
      'structure:Ventricles and CSF': 6,
    });
  });

  test('CAT-25: a nextbrain cut adds 19 tissue groups', () => {
    const groups = catalogs.en.groups(settings({ cutAtlas: 'nextbrain', cutActive: true }));
    assert.equal(groups.filter((group) => group.kind === 'tissue').length, 19);
  });

  test('CAT-25: with the cortex hidden the structures are listed first', () => {
    const groups = catalogs.en.groups(settings({ cortexVisible: false }));
    assert.equal(groups[0].kind, 'structure');
    assert.equal(groups.at(-1)!.kind, 'cortex');
  });

  test('CAT-25: exploring a system lists only that system among the structures', () => {
    const groups = catalogs.en.groups(settings({ internalSystem: 'Basal ganglia' }));
    const structures = groups.filter((group) => group.kind === 'structure');
    assert.deepEqual(sizes(structures), { 'structure:Basal ganglia': 8 });
  });

  test('CAT-26: hcp-mmp areas group by Yeo network, or by CAB-NP network when it colours', () => {
    const hcp = { atlas: 'hcp-mmp', detail: 'aseg', cortexVisible: true };
    const cortexSizes = (over: object) =>
      Object.fromEntries(
        Object.entries(sizes(catalogs.en.groups(settings({ ...hcp, ...over })))).filter(([key]) =>
          key.startsWith('cortex:'),
        ),
      );
    assert.deepEqual(cortexSizes({}), {
      'cortex:Default mode': 88,
      'cortex:Dorsal attention': 41,
      'cortex:Frontoparietal control': 43,
      'cortex:Limbic': 27,
      'cortex:Salience / ventral attention': 48,
      'cortex:Somatomotor': 49,
      'cortex:Visual': 64,
    });
    assert.deepEqual(cortexSizes({ surfaceColor: 'cab-np' }), {
      'cortex:Auditory': 15,
      'cortex:Cingulo-opercular': 56,
      'cortex:Default mode': 77,
      'cortex:Dorsal attention': 23,
      'cortex:Frontoparietal': 50,
      'cortex:Language': 23,
      'cortex:Orbito-affective': 6,
      'cortex:Posterior multimodal': 7,
      'cortex:Primary visual': 6,
      'cortex:Secondary visual': 54,
      'cortex:Somatomotor': 39,
      'cortex:Ventral multimodal': 4,
    });
  });

  test('CAT-27: the visible rows are 230 on destrieux, 442 on hcp-mmp and 82 with the cortex hidden', () => {
    const count = (over: object) =>
      catalogs.en.groups(settings(over)).flatMap(({ rows }) => rows.filter((row) => row.visible))
        .length;
    assert.equal(count({}), 230);
    assert.equal(count({ atlas: 'hcp-mmp' }), 442);
    assert.equal(count({ cortexVisible: false }), 82);
  });

  test('CAT-28: switching en, fr, en, fr gives the lists of a fresh catalogue; an unknown id has no entry', () => {
    const switched = createCatalog(manifest, 'en', cabNp);
    for (const lang of ['fr', 'en', 'fr'] as const) {
      switched.setLanguage(lang);
      assert.deepEqual(
        switched.groups(settings({ lang })),
        catalogs[lang].groups(settings({ lang })),
      );
    }
    assert.deepEqual(
      switched
        .groups(settings({ lang: 'fr' }))
        .filter((group) => group.kind !== 'tissue')
        .map((group) => group.name),
      [
        'Central',
        'Cingulaire',
        'Frontal',
        'Insula',
        'Limbique',
        'Occipital',
        'Pariétal',
        'Scissure latérale',
        'Temporal',
        'Cervelet',
        'Corps calleux',
        'Diencéphale',
        'Ganglions de la base',
        'Limbique',
        'Moelle épinière',
        'Tronc cérébral',
        'Ventricules et LCR',
      ],
    );
    assert.equal(switched.get('not-a-region'), null);
  });

  test('CAT-31: the published CAB-NP partition is valid, with 12 networks and 360 assignments', () => {
    assert.equal(cabNp.id, 'cab-np');
    assert.equal(cabNp.atlas, 'hcp-mmp');
    assert.deepEqual(cabNp.networks, [
      'Visual1',
      'Visual2',
      'Somatomotor',
      'Cingulo-Opercular',
      'Dorsal-Attention',
      'Language',
      'Frontoparietal',
      'Auditory',
      'Default',
      'Posterior-Multimodal',
      'Ventral-Multimodal',
      'Orbito-Affective',
    ]);
    assert.equal(Object.keys(cabNp.regions).length, 360);
    assert.equal(validateCabNp(structuredClone(cabNp), regionsById).id, 'cab-np');
  });

  test('CAT-32: all 1355 regions with network shares have a counting basis', () => {
    const withNetworks = manifest.regions.filter((region) => networksOf(region).length > 0);
    assert.equal(withNetworks.length, 1355);
    for (const region of withNetworks) assert.ok(networkBasis(region), region.id);
  });

  test('CAT-34: the published functional regions are 2 levels, 22 sections and 21 named regions', () => {
    const checked = validateFunctionalRegions(structuredClone(functional), regionsById);
    assert.deepEqual(FUNCTIONAL_LEVELS, ['named', 'sections']);
    assert.equal(checked.levels.sections.length, 22);
    assert.equal(checked.levels.named.length, 21);
    assert.deepEqual(
      checked.levels.named.map((record) => record.id),
      [
        'v1',
        'mt',
        'ffc',
        'm1',
        's1',
        's2',
        'sma',
        'fef',
        'pef',
        'broca',
        'a1',
        'lateral-ofc',
        'medial-ofc',
        'subgenual-cingulate',
        'pregenual-acc',
        'area-10',
        'supracallosal-acc',
        'midcingulate',
        'pcc-1',
        'pcc-2',
        'pcc-3',
      ],
    );
    const areas = manifest.regions.filter((r) => r.atlas === 'hcp-mmp' && r.kind === 'cortex');
    assert.ok(areas.every((area) => functionalRegionOf(checked, 'sections', area.id)));
    assert.equal(areas.filter((a) => functionalRegionOf(checked, 'named', a.id)).length, 114);
    assert.deepEqual(
      [
        ...new Set([...checked.levels.named, ...checked.levels.sections].map((r) => r.source)),
      ].sort(),
      ['glasser-2016', 'rolls-2022-ofc', 'rolls-2023-pcc'],
    );
  });

  test('CAT-34: area 8 is the primary motor cortex in section 6; area 84 is in no named region', () => {
    const m1 = functionalRegionOf(functional, 'named', 'hcp-mmp:left:8')!;
    assert.equal(m1.id, 'm1');
    assert.equal(functionalName(m1, 'fr'), 'Cortex moteur primaire (M1)');
    assert.equal(functionalRegionOf(functional, 'sections', 'hcp-mmp:left:8')!.id, 'section-6');
    const broca = ['left:74', 'left:75', 'right:74', 'right:75'].map((id) =>
      functionalName(functionalRegionOf(functional, 'named', `hcp-mmp:${id}`)!),
    );
    const homologue = 'Right homologue of Broca’s area';
    assert.deepEqual(broca, ['Broca’s area', 'Broca’s area', homologue, homologue]);
    assert.equal(functionalRegionOf(functional, 'named', 'hcp-mmp:left:84'), null);
    const section = functionalRegionOf(functional, 'sections', 'hcp-mmp:left:84')!;
    assert.equal(section.id, 'section-22');
  });

  test('CAT-37: the empty Functions query lists the six groups with 14, 8, 13, 14, 10 and 11 domains', () => {
    const listed = groupedDomains(domains, '', 'en');
    assert.deepEqual(
      listed.map((entry) => [entry.group.id, entry.domains.length]),
      [
        ['attention-executive', 14],
        ['memory', 8],
        ['language-number', 13],
        ['perception', 14],
        ['sensorimotor', 10],
        ['social-emotional', 11],
      ],
    );
  });

  test('CAT-38: language reaches 95 regions on 1101 studies, strongest hcp-mmp:left:74 then :81', () => {
    const areas = domainAreas(domains, 'language');
    assert.equal(areas.length, 95);
    assert.deepEqual(
      areas.slice(0, 2).map((area) => [area.region, Math.round(area.z * 100) / 100]),
      [
        ['hcp-mmp:left:74', 19.74],
        ['hcp-mmp:left:81', 19.44],
      ],
    );
    assert.equal(domainStudies(domains, 'language'), 1101);
  });

  test('CAT-39: the published bands start at 3, 5 and 10 and pick the last one the z reaches', () => {
    assert.deepEqual(
      domains.z_scale.map((band) => band.from),
      [3, 5, 10],
    );
    assert.equal(zBand(domains, 2.9), undefined);
    for (const [z, from] of [
      [3, 3],
      [4.99, 3],
      [5, 5],
      [10, 10],
      [25, 10],
    ])
      assert.equal(zBand(domains, z)!.from, from, String(z));
  });

  test('CAT-39: the overview paints 241 of the 294 regions that reach a domain, and 12 teaching units (no caudate or accumbens); an unknown domain throws', () => {
    const painted = [...domainPaint(domains, ALL_DOMAINS).colors.keys()];
    assert.equal(painted.length, 241 + 12);
    assert.equal(painted.filter((id) => id in domains.units).length, 12);
    assert.equal(Object.keys(domains.regions).length, 294);
    assert.throws(
      () => domainPaint(domains, 'praxis'),
      /Unknown neuropsychological domain: praxis/,
    );
    assert.throws(() => domainPaint(domains, 'term:praxis'), /Unknown neuropsychological domain/);
  });

  test('CAT-41: the term "fear" finds "fearful" (221 studies) then "fearful faces" (91)', () => {
    const found = matchingTerms(domains, 'fear').map((record) => [record.term, record.studies]);
    assert.deepEqual(found.slice(0, 2), [
      ['fearful', 221],
      ['fearful faces', 91],
    ]);
  });

  test('CAT-42: a misspelt Functions query is offered the closest domain name', () => {
    assert.equal(nearestName(domains, 'langauge', 'en'), 'Language');
    assert.equal(nearestName(domains, 'abc', 'en'), null);
  });

  test('CAT-43: the published domains and terms', () => {
    assert.equal(domains.atlas, 'hcp-mmp');
    assert.equal(domains.threshold_z, 3);
    assert.equal(domains.domains.length, 70);
    assert.deepEqual(
      domains.groups.map((group) => group.id),
      [
        'attention-executive',
        'memory',
        'language-number',
        'perception',
        'sensorimotor',
        'social-emotional',
      ],
    );
    assert.deepEqual(
      overviewDomains(domains).map((domain) => domain.id),
      [
        'executive',
        'working-memory',
        'long-term-memory',
        'language',
        'attention',
        'visuospatial',
        'social-cognition',
        'visual-perception',
        'motor',
        'auditory-perception',
        'emotion',
      ],
    );
    const records = [...domains.search!.terms.values()];
    assert.equal(terms.regions.length, 376);
    // Every scored region, the 16 teaching units that carry a sampled structure's score, the areas
    // of the two atlases that passed the gate (278 Julich-Brain, 400 Schaefer), and the regions of the
    // two listed by share (148 Destrieux, 68 Desikan-Killiany).
    assert.deepEqual(domains.region_atlases, ['julich', 'schaefer']);
    assert.deepEqual(domains.share_atlases, ['desikan', 'destrieux']);
    assert.equal(
      manifest.regions.filter((region) => scoredRegion(domains, region)).length,
      376 + 16 + 278 + 400 + 148 + 68,
    );
    // The share atlases' anatomical anchors: Heschl's gyrus, the calcarine sulcus, pars opercularis.
    const first = (id: string) => functionsAt(domains, id)[0]!.id;
    assert.equal(first('destrieux:left:33'), 'auditory-perception');
    assert.equal(first('destrieux:left:45'), 'visual-perception');
    assert.equal(first('desikan:left:18'), 'language');
    assert.equal(records.length, 298);
    assert.equal(records.filter((record) => record.kind === 'function').length, 254);
    assert.equal(records.filter((record) => record.kind === 'population').length, 44);
    // Every term is measured on both listed atlases; six reach no area of each at z 3.
    assert.deepEqual(domains.search!.atlases, ['julich', 'schaefer']);
    for (const atlas of domains.region_atlases) {
      assert.equal(records.filter((record) => !record.atlasAreas[atlas]!.length).length, 6);
    }
    // Every term is measured on both share atlases; eight cover 5% of no region of each.
    for (const atlas of domains.share_atlases) {
      assert.equal(records.filter((record) => !record.atlasShares[atlas]!.length).length, 8);
    }
  });
});
