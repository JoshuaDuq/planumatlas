import assert from 'node:assert/strict';
import { render } from 'svelte/server';
import { describe, expect, test } from 'vitest';
import { readRepoYaml } from '../../../test/repo.ts';
import FunctionProfile from './FunctionProfile.svelte';
import type { FunctionExplorer } from './functions-explorer.svelte.ts';
import { createCatalog } from '../../lib/core/catalog/catalog.ts';
import { readModel } from '../../lib/core/catalog/test-support.ts';
import {
  validateFunctionalRegions,
  type FunctionalRegions,
} from '../../lib/core/catalog/functional-regions.ts';
import {
  ALL_DOMAINS,
  COMPARE_COLORS,
  comparedAreas,
  domainAreas,
  domainPaint,
  functionsAt,
  validateNeuropsychDomains,
  type NeuropsychDomains,
  type NeurosynthTerms,
} from '../../lib/core/catalog/neuropsych-domains.ts';
import { createClinicalCatalog } from '../../lib/core/clinical/catalog.ts';
import type { ClinicalData } from '../../lib/core/clinical/types.ts';
import { loadTemplateCopy, t } from '../../lib/core/i18n/index.ts';
import type { Manifest } from '../../lib/types/index.ts';
import {
  AREAS_SHOWN,
  TERMS_SHOWN,
  areaCount,
  areaCountShort,
  functionList,
  comparisonProfile,
  functionProfile,
  resultsSentence,
  sharedCount,
} from './functions-view.ts';

const manifest = readModel<Manifest>('cdmd/manifest.json');
const regions = new Map(manifest.regions.map((region) => [region.id, region]));
const domains = validateNeuropsychDomains(
  readModel<NeuropsychDomains>('cdmd/neuropsych-domains.json'),
  regions,
  readModel<NeurosynthTerms>('cdmd/neurosynth-terms.json'),
);
const functionalRegions = validateFunctionalRegions(
  readModel<FunctionalRegions>('cdmd/functional-regions.json'),
  regions,
);
const clinical = createClinicalCatalog(
  readRepoYaml<ClinicalData>('data/neuropsychology.yaml'),
  manifest,
  domains.units,
);
const deps = (found = 0) => ({
  atlas: domains.atlas,
  domains,
  anatomy: createCatalog(manifest),
  functionalRegions,
  clinical,
  deficitsMatching: () => found,
});

describe('the selected region’s functions (1.1)', () => {
  const region = (id: string) => regions.get(id)!;
  const amygdala = manifest.regions.find((entry) => entry.source_name === 'Left-Amygdala')!;

  test('FUNC-40 · a scored region leads the list with its functions, highest z first; nothing selected, none', () => {
    const list = functionList(domains, '', 'en', amygdala);
    const ids = list.atRegion!.rows.map((row) => row.id);
    expect(ids).toEqual(functionsAt(domains, amygdala.id).map((record) => record.id));
    expect(ids).toContain('fear');
    const z = functionsAt(domains, amygdala.id).map((record) => record.z);
    expect(z).toEqual([...z].sort((a, b) => b - a));
    expect(list.atRegion!.rows[0]!.figure).toBe(z[0]!.toFixed(2));
    expect(list.atRegion!.unit).toBe(false);
    expect(functionList(domains, '', 'en').atRegion).toBeNull();
    expect(functionList(domains, '', 'en', null).atRegion).toBeNull();
  });

  test('FUNC-41 · a Julich-Brain or Schaefer area lists its own atlas’s scores; Destrieux its shares', () => {
    const julich = manifest.regions.find(
      (entry) =>
        entry.atlas === 'julich' &&
        entry.source_name === 'Area 44 (IFG)' &&
        entry.hemisphere === 'left',
    )!;
    const rows = functionList(domains, '', 'en', julich).atRegion!.rows;
    expect(rows.map((row) => row.id)).toContain('language');
    // Left Area 44 peaks at 14.4791 for language, below the 14.5 paint threshold.
    expect(rows[0]).toMatchObject({ id: 'language', figure: '14.48' });
    expect(functionList(domains, '', 'en', julich).atRegion!.share).toBe(false);
    // Pars opercularis on Destrieux: language first, its share in the column, its z read after it.
    const opercular = functionList(domains, '', 'en', region('destrieux:left:12')).atRegion!;
    expect(opercular.share).toBe(true);
    const { domain, share, z } = domains.share_regions.destrieux!['destrieux:left:12']![0]!;
    expect(domain).toBe('language');
    expect(opercular.rows[0]).toMatchObject({
      id: 'language',
      figure: `${Math.round(share! * 100)}%`,
      detail: `${Math.round(share! * 100)}% · z ${z.toFixed(2)}`,
    });
  });

  test('FUNC-42 · a query hides the group; a scored region reaching nothing has an empty group; French figures', () => {
    expect(functionList(domains, 'fear', 'en', amygdala).atRegion).toBeNull();
    const quiet = manifest.regions.find(
      (entry) => entry.atlas === 'hcp-mmp' && entry.kind === 'cortex' && !domains.regions[entry.id],
    )!;
    expect(functionList(domains, '', 'en', quiet).atRegion!.rows).toEqual([]);
    expect(functionList(domains, '', 'fr', amygdala).atRegion!.rows[0]!.figure).toMatch(
      /^\d+,\d\d$/,
    );
  });
});

describe('a function painted on the reader’s atlas (3.1)', () => {
  test('FUNC-47 · on Julich-Brain the profile lists its areas and counts them as Julich-Brain’s; lesion checks say they are HCP-MMP’s', () => {
    const profile = functionProfile({ ...deps(), atlas: 'julich' }, 'language', 'en');
    expect(profile.areas.length).toBe(domainAreas(domains, 'language', 'julich').length);
    expect(profile.areas.every((row) => /^(julich|aseg):/.test(row.region))).toBe(true);
    expect(profile.lesionsOn).toBe('Cortical shares use HCP-MMP areas.');
    expect(areaCount(domains, 'language', 'en', 'julich')).toMatch(
      /^\d+ Julich-Brain areas( and \d+ structures?)? at z\u00a0≥\u00a03$/,
    );
    // On HCP-MMP nothing changes.
    expect(functionProfile(deps(), 'language', 'en').lesionsOn).toBeNull();
    expect(areaCount(domains, 'language', 'en')).toMatch(/^95 HCP-MMP areas/);
  });

  test('FUNC-47 · the overview and the list count Language on the selected atlas: HCP-MMP 95, Julich-Brain 77, Schaefer 96', () => {
    const overview = (atlas: string) =>
      functionProfile({ ...deps(), atlas }, ALL_DOMAINS, 'en').overview.find(
        (row) => row.id === 'language',
      )!.detail;
    const listed = (atlas: string) =>
      functionList(domains, '', 'en', null, atlas)
        .groups.flatMap(({ rows }) => rows)
        .find((row) => row.id === 'language')!.detail;
    for (const [atlas, count] of [
      [domains.atlas, 95],
      ['julich', 77],
      ['schaefer', 96],
    ] as const) {
      expect(overview(atlas)).toBe(`${count} areas`);
      expect(listed(atlas)).toMatch(new RegExp(` · ${count} areas$`));
    }
  });

  test('FUNC-47 · the method names the atlas the values are averaged over', () => {
    const method = (atlas: string) =>
      functionProfile({ ...deps(), atlas }, 'language', 'en').method;
    expect(method(domains.atlas)).toMatch(/over this whole HCP-MMP area for each term/);
    expect(method('julich')).toMatch(/over this whole Julich-Brain area on fsaverage/);
    expect(method('schaefer')).toMatch(/over this whole Schaefer[^,]* area on fsaverage/);
  });

  test('FUNC-57 · on Julich-Brain a function and the overview say its gap maps are unscored; other atlases say nothing', () => {
    const julich = { ...deps(), atlas: 'julich' };
    expect(functionProfile(julich, 'executive', 'en').unmapped).toMatch(
      /^Julich-Brain has not yet mapped about a quarter/,
    );
    expect(functionProfile(julich, ALL_DOMAINS, 'fr').unmapped).toMatch(
      /^Julich-Brain n’a pas encore cartographié/,
    );
    expect(functionProfile(deps(), 'executive', 'en').unmapped).toBeNull();
    expect(
      functionProfile({ ...deps(), atlas: 'schaefer' }, 'executive', 'en').unmapped,
    ).toBeNull();
  });
});

describe('functionList', () => {
  test('without a query: the overview row, then every curated function under its group, no terms', () => {
    const list = functionList(domains, '', 'en');
    assert.equal(list.overview?.id, ALL_DOMAINS);
    assert.equal(list.overview?.studies, null);
    assert.deepEqual(
      list.groups.map(({ id }) => id),
      domains.groups.map(({ id }) => id),
    );
    assert.equal(list.groups.flatMap(({ rows }) => rows).length, domains.domains.length);
    assert.equal(list.termGroups.length, 0);
    assert.equal(list.suggestion, null);
    const first = list.groups[0]!.rows[0]!;
    assert.match(first.detail, /^[\d,]+ studies? · \d+ areas?/);
    assert.equal(first.lang, null);
  });

  test('a query lists terms: at most 20 shown, the rest counted, clinical groups apart, marked English in French', () => {
    const list = functionList(domains, ' a ', 'fr');
    assert.equal(list.overview, null);
    const shown = list.termGroups.flatMap(({ rows }) => rows);
    assert.equal(shown.length, TERMS_SHOWN);
    assert.equal(list.termsMore, list.matches.terms - TERMS_SHOWN);
    assert.ok(shown.every((row) => row.lang === 'en'));
    assert.deepEqual(
      list.termGroups.map(({ id }) => id),
      ['terms-function', 'terms-population'].filter((id) =>
        list.termGroups.some((group) => group.id === id),
      ),
    );
    const english = functionList(domains, 'a', 'en');
    assert.ok(english.termGroups.flatMap(({ rows }) => rows).every((row) => row.lang === null));
  });

  test('a query that matches nothing offers the nearest name', () => {
    const list = functionList(domains, 'langauge', 'en');
    assert.deepEqual(list.matches, { functions: 0, terms: 0 });
    assert.equal(list.suggestion !== null && list.suggestion.length > 0, true);
    assert.equal(functionList(domains, 'language', 'en').suggestion, null);
  });

  test('the result sentence is the existing one in either language', () => {
    assert.equal(
      resultsSentence({ functions: 1, terms: 2 }, 'en'),
      '1 function and 2 Neurosynth terms',
    );
    assert.equal(resultsSentence({ functions: 0, terms: 0 }, 'en'), 'No match');
    assert.equal(resultsSentence({ functions: 0, terms: 0 }, 'fr'), 'Aucun résultat');
  });
});

describe('area counts', () => {
  test('say areas and structures at the threshold', () => {
    const id = domains.domains[0]!.id;
    assert.match(
      areaCount(domains, id, 'en'),
      /^\d+ HCP-MMP areas?( and \d+ structures?)? at z ≥ 3$/,
    );
    assert.match(areaCountShort(domains, id, 'en'), /^\d+ areas?(, \d+ structures?)?$/);
  });
});

test('a function reaching only deep structures has no cortical denominator for map coverage', () => {
  // At z ≥ 23.5 the published Emotion map reaches only the left amygdala.
  const from = 23.5;
  const paint = domainPaint(domains, 'emotion', domains.atlas, from);
  expect([...paint.colors.keys()].filter((id) => !id.startsWith('learning:'))).toEqual([
    'aseg:left:18',
  ]);
  const model = {
    ...deps(),
    selected: 'emotion',
    lang: 'en',
    paintFrom: from,
    mapOverlap: { title: 'mask', threshold: 0.5, areas: { map: 40, function: 0, both: 0 } },
  } as unknown as FunctionExplorer;
  const text = render(FunctionProfile, { props: { model } }).body;
  expect(text).toContain('No cortical area reaches the function threshold.');
  expect(text).not.toContain('covers 0% of their cortex');
});

describe('functionProfile', () => {
  test('a displayed z stays below the next colour band and selectable paint threshold', () => {
    const id = 'hcp-mmp:left:73';
    const name = 'language';
    const profile = functionProfile(deps(), name, 'en');
    const area = (id: string) => profile.areas.find((row) => row.region === id)!.z;
    expect(domainPaint(domains, name).colors.get(id)).toEqual([150, 200, 240]);
    expect(domainPaint(domains, name, domains.atlas, 5).colors.has(id)).toBe(false);
    expect(area(id)).toBe('4.98');
    expect(area('hcp-mmp:left:25')).toBe('5.47');
    const list = functionList(domains, '', 'fr', regions.get(id)!);
    expect(list.atRegion!.rows.find((row) => row.id === name)!.figure).toBe('4,98');
    const pair = comparisonProfile(deps(), 'compare:language,working-memory', 'fr');
    expect(pair.shared.areas.find((row) => row.region === id)!.z).toEqual(['4,98', '5,60']);
  });

  test('the overview lists the overview functions as links and has no areas', () => {
    const profile = functionProfile(deps(), ALL_DOMAINS, 'en');
    assert.equal(profile.all, true);
    assert.equal(profile.name, 'All functions');
    assert.equal(profile.term, null);
    assert.equal(profile.areas.length, 0);
    assert.equal(profile.lesions, null);
    assert.equal(profile.overview.length, domains.domains.filter((d) => d.overview).length);
  });

  test('a curated function: areas strongest first with side, division and z; lesion checks; its kind line', () => {
    const id = domains.domains.find((d) => domainAreas(domains, d.id).length > AREAS_SHOWN)!.id;
    const profile = functionProfile(deps(), id, 'en');
    assert.equal(profile.searched, false);
    assert.equal(profile.areas.length, domainAreas(domains, id).length);
    const zs = profile.areas.map(({ z }) => Number(z));
    assert.deepEqual(
      zs,
      [...zs].sort((a, b) => b - a),
    );
    assert.match(profile.areas[0]!.name, / · (Left|Right)/);
    assert.ok(profile.areas.some(({ division }) => division !== null));
    assert.ok(profile.lesions !== null);
    assert.match(
      `${profile.term!.before}${profile.term!.term}${profile.term!.after}`,
      /^Neurosynth meta-analysis of [\d\s]+ studies that use the term “.+”\.$/,
    );
    assert.equal(profile.lesionBridge, null);
  });

  test('a term whose abstracts depart from the function’s name says so, in both languages', () => {
    const planning = functionProfile(deps(), 'planning', 'en');
    expect(planning.studiesNote).toMatch(/^About two thirds .* not executive planning\.$/);
    expect(functionProfile(deps(), 'planning', 'fr').studiesNote).toMatch(
      /^Environ les deux tiers/,
    );
    expect(functionProfile(deps(), 'language', 'en').studiesNote).toBeNull();
    const model = { ...deps(), selected: 'planning', lang: 'en', paintFrom: 3 };
    const { body } = render(FunctionProfile, {
      props: { model: model as unknown as FunctionExplorer },
    });
    expect(body).toContain(planning.studiesNote);
  });

  test('on a scan, the lesion checks whose parcels it lacks are counted, not listed', async () => {
    await loadTemplateCopy('your-scan');
    // As `scanDomains` narrows them: one of Language's six checks kept, five on CDMD alone.
    const narrowed = {
      ...domains,
      lesion_checks: {
        ...domains.lesion_checks,
        language: (domains.lesion_checks['language'] as unknown[]).slice(0, 1),
      },
      lesion_checks_elsewhere: { language: 5 },
    };
    const profile = functionProfile({ ...deps(), domains: narrowed }, 'language', 'en');
    expect(profile.lesions).toHaveLength(1);
    expect(profile.lesionsElsewhere).toBe(
      '5 lesion checks map regions your scan does not carry, and are on CDMD sub_013 only.',
    );
    // A published anatomy counts none.
    expect(functionProfile(deps(), 'language', 'en').lesionsElsewhere).toBeNull();
  });

  test('lesion checks identify the published threshold even when Emotion shows one amygdala', () => {
    const model = {
      ...deps(),
      selected: 'emotion',
      lang: 'en',
      paintFrom: 23.5,
    } as unknown as FunctionExplorer;
    const text = render(FunctionProfile, { props: { model } }).body.replace(/<[^>]*>/g, '');
    expect(text).toContain('Amygdala (R) 100%');
    expect(text).toContain('in this map’s areas at z\u00a0≥\u00a03.');
    expect(text).toContain('the whole structure’s mean');
  });

  test('a lesion check has the map’s share of the whole cortex to compare with, on the sides it checks', () => {
    const baseline = (id: string, lang: 'en' | 'fr' = 'en') =>
      functionProfile(deps(), id, lang).lesionBaseline;
    const { left, right } = domains.cortex_coverage['language']!;
    // Language's findings are all on the left; neglect's are on the right.
    expect(baseline('language')).toBe(
      `For comparison, the map covers ${Math.round(left * 100)}% of the left hemisphere’s cortex.`,
    );
    expect(left).toBeGreaterThan(right);
    expect(baseline('language', 'fr')).toBe(
      `À titre de comparaison, la carte couvre ${Math.round(left * 100)}\u202f% du cortex de l’hémisphère gauche.`,
    );
    expect(baseline('spatial-attention')).toContain('right hemisphere’s cortex');
    // Fear's one check is the amygdala: no cortical share to compare.
    expect(baseline('fear')).toBeNull();
    expect(baseline('working-memory')).toBeNull();
  });

  test('FUNC-21 · a lesion check is named by its finding, and its parcels as the regions they are, not by source name', () => {
    const anatomy = createCatalog(manifest);
    const [first, , third] = functionProfile({ ...deps(), anatomy }, 'language', 'en').lesions!;
    assert.equal(first!.name, 'Word and sentence comprehension');
    assert.equal(first!.detail, 'Aphasia · Middle temporal gyrus (L) 76%');
    assert.doesNotMatch(third!.detail, /G_|_and_|&/);
    anatomy.setLanguage('fr');
    const [french] = functionProfile({ ...deps(), anatomy }, 'language', 'fr').lesions!;
    assert.match(french!.detail, /^Aphasie · Gyrus temporal moyen \(G\) 76\u202f%$/);
    assert.doesNotMatch(french!.detail, /G_temporal_middle/);
  });

  test('a searched term has no lesion section; a population term bridges only where Deficits match', () => {
    const population = [...domains.search!.terms.values()].find((r) => r.kind === 'population')!;
    const withMatches = functionProfile(deps(3), population.id, 'en');
    assert.equal(withMatches.searched, true);
    assert.equal(withMatches.lesions, null);
    assert.equal(withMatches.lesionBridge?.query, population.term);
    assert.match(withMatches.lesionBridge!.text, /^Deficits: 3 lesion profiles match “/);
    assert.equal(functionProfile(deps(0), population.id, 'en').lesionBridge, null);
    const fn = [...domains.search!.terms.values()].find((r) => r.kind === 'function')!;
    assert.equal(functionProfile(deps(3), fn.id, 'en').lesionBridge, null);
  });

  test('a function no lesion study checks bridges to its own words in Deficits; a checked one, or one checked elsewhere, does not', async () => {
    expect(functionProfile(deps(2), 'working-memory', 'fr').lesionBridge).toEqual({
      text: 'Déficits\u202f: 2 profils lésionnels correspondent à «\u00a0Mémoire de travail\u00a0»',
      query: 'Mémoire de travail',
    });
    expect(functionProfile(deps(0), 'working-memory', 'en').lesionBridge).toBeNull();
    expect(functionProfile(deps(2), 'language', 'en').lesionBridge).toBeNull();
    expect(functionProfile(deps(2), ALL_DOMAINS, 'en').lesionBridge).toBeNull();
    await loadTemplateCopy('your-scan');
    const scan = { ...domains, lesion_checks_elsewhere: { 'working-memory': 1 } };
    expect(
      functionProfile({ ...deps(2), domains: scan }, 'working-memory', 'en').lesionBridge,
    ).toBeNull();
  });

  // Read one by one for relevance. A deficit that joins or leaves a list needs the same reading.
  test('the deficits a function’s bridge leads to are those reviewed for it', () => {
    const bridged = (lang: 'en' | 'fr') =>
      Object.fromEntries(
        domains.domains.flatMap(({ id }) => {
          const bridge = functionProfile(
            { ...deps(), deficitsMatching: (query, l) => clinical.search(query, l).length },
            id,
            lang,
          ).lesionBridge;
          return bridge
            ? [
                [
                  id,
                  clinical
                    .search(bridge.query, lang)
                    .map((deficit) => deficit.id)
                    .sort(),
                ],
              ]
            : [];
        }),
      );
    const shared = {
      'working-memory': ['agraphia', 'working-memory'],
      flexibility: ['executive'],
      'theory-of-mind': ['theory-of-mind'],
      reasoning: ['fluid-intelligence', 'moral-judgement'],
      'autobiographical-memory': [
        'focal-retrograde-autobiographical-amnesia',
        'transient-global-amnesia',
      ],
      imagery: ['aphantasia', 'representational-neglect'],
      empathy: ['emotional-empathy'],
      'sustained-attention': ['sustained-attention'],
      'verbal-fluency': ['verbal-fluency'],
      'object-recognition': ['agnosia'],
      'moral-reasoning': ['moral-judgement'],
    };
    const eyes = [
      'central-positional-nystagmus',
      'ocular-bobbing',
      'saccadic-dysmetria',
      'seesaw-nystagmus',
    ];
    expect(bridged('en')).toEqual({
      ...shared,
      'eye-movements': [...eyes, 'smooth-pursuit'],
      timing: ['interval-timing'],
      smell: ['acquired-phantosmia', 'olfactory-detection-loss', 'olfactory-recognition'],
    });
    expect(bridged('fr')).toEqual({
      ...shared,
      'eye-movements': eyes,
      smell: ['olfactory-detection-loss'],
    });
  });

  test('the caveat names the kind of evidence', () => {
    const copyOf = (id: string) => functionProfile(deps(), id, 'en').caveat;
    const term = [...domains.search!.terms.values()];
    assert.notEqual(
      copyOf(domains.domains[0]!.id),
      copyOf(term.find((r) => r.kind === 'function')!.id),
    );
    assert.notEqual(
      copyOf(term.find((r) => r.kind === 'function')!.id),
      copyOf(term.find((r) => r.kind === 'population')!.id),
    );
  });

  test('FUNC-44, FUNC-45 · a profile carries its Neurosynth page, by term; the overview and a term without a page carry none', () => {
    assert.deepEqual(functionProfile(deps(), 'working-memory', 'fr').neurosynth, {
      term: 'working memory',
      href: 'https://neurosynth.org/analyses/terms/working%20memory/',
    });
    assert.equal(functionProfile(deps(), 'term:placebo', 'en').neurosynth?.term, 'placebo');
    assert.equal(functionProfile(deps(), 'emotion', 'en').neurosynth, null);
    assert.equal(functionProfile(deps(), 'term:trauma', 'en').neurosynth, null);
    assert.equal(functionProfile(deps(), ALL_DOMAINS, 'en').neurosynth, null);
  });

  test('an unknown function fails loudly', () => {
    assert.throws(() => functionProfile(deps(), 'no-such-function', 'en'), /Unknown function/);
  });
});

describe('comparisonProfile', () => {
  test('each function in its colour, the areas both reach with both z, then each one’s own areas', () => {
    const id = 'compare:working-memory,term:action';
    const profile = comparisonProfile(deps(), id, 'fr');
    const memory = domainAreas(domains, 'working-memory');
    const action = domainAreas(domains, 'term:action');
    const actionRegions = new Set(action.map(({ region }) => region));
    const both = memory.filter(({ region }) => actionRegions.has(region));
    assert.ok(both.length > 0 && both.length < memory.length);

    assert.equal(profile.name, 'Mémoire de travail · action');
    assert.deepEqual(
      profile.functions.map((entry) => [entry.id, entry.lang, entry.colour]),
      [
        ['working-memory', null, COMPARE_COLORS[0]],
        ['term:action', 'en', COMPARE_COLORS[1]],
      ],
    );
    // One Neurosynth page per compared function.
    assert.deepEqual(
      profile.functions.map((entry) => entry.neurosynth?.href),
      [
        'https://neurosynth.org/analyses/terms/working%20memory/',
        'https://neurosynth.org/analyses/terms/action/',
      ],
    );
    assert.deepEqual(
      profile.shared.areas.map(({ region }) => region).sort(),
      both.map(({ region }) => region).sort(),
    );
    const first = profile.shared.areas[0]!;
    const zOf = (areas: typeof memory) =>
      areas
        .find(({ region }) => region === first.region)!
        .z.toFixed(2)
        .replace('.', ',');
    assert.deepEqual(first.z, [zOf(memory), zOf(action)]);
    assert.match(first.name, / · (Gauche|Droit|Médian)/);
    // Every area appears once: shared, or under the one function that reaches it.
    assert.equal(profile.only[0]!.areas.length, memory.length - both.length);
    assert.equal(profile.only[1]!.areas.length, action.length - both.length);
    assert.ok(profile.only[0]!.areas.every(({ region }) => !actionRegions.has(region)));
    assert.equal(
      sharedCount(domains, id, 'en'),
      `Both reach ${areaCountShortOf(both.map(({ region }) => region))} at z\u00a0≥\u00a03`,
    );
    assert.equal(comparedAreas(domains, id).length, memory.length + action.length - both.length);
  });

  test('each compared map carries the caveat of its own kind of evidence; maps of one kind share it', () => {
    const copy = t('en', 'functions');
    const caveats = (id: string) => {
      const profile = comparisonProfile(deps(), id, 'en');
      return [profile.functions.map((entry) => entry.caveat), profile.commonCaveat];
    };
    expect(caveats('compare:language,term:aphasia')).toEqual([
      [copy.caveat, copy.populationCaveat],
      null,
    ]);
    expect(caveats('compare:language,term:action')).toEqual([[copy.caveat, copy.termCaveat], null]);
    expect(caveats('compare:language,working-memory')).toEqual([
      [copy.caveat, copy.caveat],
      copy.caveat,
    ]);
  });

  test('a function or the overview is not a comparison', () => {
    assert.throws(() => comparisonProfile(deps(), 'working-memory', 'en'), /Not a comparison/);
    assert.throws(() => comparisonProfile(deps(), ALL_DOMAINS, 'en'), /Not a comparison/);
  });
});

/** The short count the list rows use, for a set of regions. */
function areaCountShortOf(regions: string[]): string {
  const structures = regions.filter((region) => region.startsWith(`${domains.structure_atlas}:`));
  const areas = regions.length - structures.length;
  return `${areas} ${areas === 1 ? 'area' : 'areas'}${structures.length ? `, ${structures.length} ${structures.length === 1 ? 'structure' : 'structures'}` : ''}`;
}
