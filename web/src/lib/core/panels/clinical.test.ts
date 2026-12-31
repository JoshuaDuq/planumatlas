import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readRepoYaml } from '../../../../test/repo.ts';
import type { AuthoredClinicalData } from '../clinical/types.ts';
import { TRANSLATIONS } from '../i18n/index.ts';
import {
  deficitsByStudies,
  deficitsForRegion,
  overlappingEvidence,
  publishedCorrections,
  relatedRegionVisible,
  revealNotice,
  findingSide,
  sharedSide,
  sideStated,
  stageMessage,
  type RevealSettings,
} from './clinical.ts';

const CLINICAL_TEXT = { en: TRANSLATIONS.en.clinical, fr: TRANSLATIONS.fr.clinical };
const idle = {
  opening: false,
  busy: 'loading',
  error: null,
  failure: null,
  operation: 'deficit',
  lang: 'en',
  status: 'shown',
} as const;

test('an opened deficit says what the stage shows', () => {
  for (const lang of ['en', 'fr'] as const) {
    assert.equal(stageMessage(CLINICAL_TEXT[lang], { ...idle, lang }), 'shown');
  }
});

test('work in progress names itself: opening anatomy, or restoring the view', () => {
  const text = CLINICAL_TEXT.en;
  assert.equal(stageMessage(text, { ...idle, opening: true }), text.loading);
  assert.equal(stageMessage(text, { ...idle, opening: true, busy: 'restoring' }), text.restoring);
});

test('failures are said in the reader’s language, never as the developer’s message', () => {
  const error = new Error('Unknown clinical region: x');
  assert.equal(
    stageMessage(CLINICAL_TEXT.fr, { ...idle, lang: 'fr', error, failure: 'restoreFailed' }),
    CLINICAL_TEXT.fr.restoreFailed,
  );
  assert.equal(
    stageMessage(CLINICAL_TEXT.en, { ...idle, error, operation: 'deficit' }),
    'Could not show this deficit’s regions.',
  );
  const offline = Object.assign(new Error('Asset request failed: HTTP 503'), {
    code: 'asset-fetch',
  });
  const said = stageMessage(CLINICAL_TEXT.fr, {
    ...idle,
    lang: 'fr',
    error: offline,
    operation: 'region',
  });
  assert.match(said, /^Impossible d’afficher la région\. Un fichier n’a pas pu être téléchargé/);
  assert.doesNotMatch(said, /HTTP/);
});

const settings: RevealSettings = {
  atlas: 'destrieux',
  colour: 'atlas',
  detail: 'learning',
  cut: false,
  isolated: false,
  hemisphere: 'both',
  cortex: true,
  internal: true,
};

test('opening a deficit claims no change when nothing in the reader’s settings changed', () => {
  for (const lang of ['en', 'fr'] as const) {
    assert.equal(revealNotice(lang, settings, { ...settings }), null);
  }
});

test('what opening a deficit changed is said once, as one sentence naming only what happened', () => {
  const after = { ...settings, detail: 'aseg' };
  assert.equal(revealNotice('en', settings, after), 'Internal anatomy set to FreeSurfer aseg.');
  assert.equal(revealNotice('fr', settings, after), 'Anatomie interne réglée sur FreeSurfer aseg.');
  const cut = { ...settings, cut: true, isolated: true };
  assert.equal(
    revealNotice('en', cut, after),
    'Section closed, isolation cleared, and internal anatomy set to FreeSurfer aseg.',
  );
  assert.equal(
    revealNotice('fr', cut, after),
    'Coupe fermée, isolement retiré et anatomie interne réglée sur FreeSurfer aseg.',
  );
});

test('a section moved to the region is said after what else changed', () => {
  const after = { ...settings, atlas: 'hcp-mmp' };
  const cutMoved = { cutMoved: true };
  assert.equal(revealNotice('en', settings, settings, cutMoved), 'Section moved to the region.');
  assert.equal(revealNotice('fr', settings, settings, cutMoved), 'Coupe déplacée sur la région.');
  assert.equal(
    revealNotice('en', settings, after, cutMoved),
    'Atlas set to HCP-MMP and section moved to the region.',
  );
});

test('an atlas moved is named once: the cut is labelled by it without a word of its own', () => {
  const after = { ...settings, atlas: 'hcp-mmp' };
  assert.equal(revealNotice('en', settings, after), 'Atlas set to HCP-MMP.');
  assert.equal(revealNotice('fr', settings, after), 'Atlas réglé sur HCP-MMP.');
});

test('lobes giving way to an atlas that has none are not named beside that atlas', () => {
  const before = { ...settings, colour: 'lobe' } as const;
  const after = { ...settings, atlas: 'hcp-mmp' };
  assert.equal(revealNotice('en', before, after), 'Atlas set to HCP-MMP.');
  // On an atlas that keeps its lobes, a colour the reveal changed is still said.
  assert.equal(
    revealNotice('en', before, { ...settings, atlas: 'julich' }),
    'Atlas set to Julich-Brain and colour set to Regions.',
  );
  // The lobe families are one atlas's, so any other atlas ends them.
  assert.equal(
    revealNotice('en', { ...settings, colour: 'lobe-regions' }, { ...settings, atlas: 'julich' }),
    'Atlas set to Julich-Brain.',
  );
});

test('an atlas, colouring, side or cortex the reveal changed is named; a cut or isolation is only ever cleared', () => {
  const before = { ...settings, atlas: 'hcp-mmp', colour: 'cab-np', hemisphere: 'left' } as const;
  assert.equal(
    revealNotice('en', before, { ...settings, cortex: false }),
    'Atlas set to Destrieux, colour set to Regions, both hemispheres shown, and cortex hidden.',
  );
  // A cut or isolation the reader makes after opening is not something the reveal cleared.
  assert.equal(revealNotice('en', settings, { ...settings, cut: true, isolated: true }), null);
});

test('region links drop the side their association already states, and keep it when sides differ', () => {
  assert.equal(sideStated('left', ['left', 'left']), true);
  assert.equal(sideStated('right', ['right']), true);
  assert.equal(sideStated('bilateral', ['left', 'right']), false);
  assert.equal(sideStated('left', ['left', 'right']), false);
  assert.equal(sideStated('left', ['midline']), false);
  assert.equal(sideStated('left', []), false);
});

test('a profile whose findings all share one side states it once; mixed sides stay on each finding', () => {
  assert.equal(sharedSide(['left', 'left', 'left', 'left', 'left', 'left']), 'left');
  assert.equal(sharedSide(['right']), 'right');
  assert.equal(sharedSide(['bilateral', 'bilateral']), 'bilateral');
  assert.equal(sharedSide(['left', 'right']), null);
  assert.equal(sharedSide(['left', 'bilateral', 'left']), null);
  assert.equal(sharedSide([]), null);
});

test('a finding is called bilateral only where every patient was injured on both sides', () => {
  const side = (regions: string[], more = {}) =>
    findingSide({
      laterality: 'bilateral',
      mappings: regions.map((region) => ({ region, source_name: '' })),
      ...more,
    });
  assert.equal(side(['destrieux:left:45', 'destrieux:right:45']), 'mixed');
  assert.equal(side([]), 'mixed');
  assert.equal(side(['aseg:midline:255', 'aseg:left:3']), 'mixed');
  assert.equal(side(['aseg:midline:252']), 'midline');
  // An infarct of the vermis can lie on one side of it.
  assert.equal(side(['learning:vermis-x']), 'mixed');
  assert.equal(side(['destrieux:left:45'], { both_sides_injured: true }), 'bilateral');
  assert.equal(side(['destrieux:left:45'], { laterality: 'either' }), 'either');
});

test('a reference’s published corrections are listed in the reader’s language with their DOI', () => {
  const data = readRepoYaml<AuthoredClinicalData>('data/neuropsychology.yaml');
  const corrected = data.references.filter((reference) => reference.corrections);
  assert.ok(corrected.length > 0);
  for (const reference of corrected) {
    for (const lang of ['en', 'fr'] as const) {
      const listed = publishedCorrections(reference, lang);
      assert.equal(listed.length, reference.corrections!.length);
      for (const [index, entry] of listed.entries()) {
        assert.equal(entry.href, `https://doi.org/${reference.corrections![index].doi}`);
        assert.equal(entry.summary, reference.corrections![index].summary[lang]);
      }
    }
  }
  assert.deepEqual(publishedCorrections({}, 'en'), []);
  for (const lang of ['en', 'fr'] as const) assert.ok(CLINICAL_TEXT[lang].correction);
});

test('DEF-34 · a region’s deficits are those mapped on it or on anatomy it shares, each once', () => {
  const mapped: Record<string, { deficit: string }[]> = {
    gyrus: [{ deficit: 'aphasia' }, { deficit: 'apraxia' }],
    part: [{ deficit: 'aphasia' }, { deficit: 'neglect' }],
    elsewhere: [{ deficit: 'alexia' }],
  };
  const explorer = {
    involved: (id: string) => new Set(id === 'gyrus' ? ['gyrus', 'part'] : [id]),
    deps: { clinical: { forRegion: (id: string) => mapped[id]! } },
  };
  assert.deepEqual(deficitsForRegion(explorer, 'gyrus'), ['aphasia', 'apraxia', 'neglect']);
  assert.deepEqual(deficitsForRegion(explorer, 'elsewhere'), ['alexia']);
});

/** Three groups in the tab's order; the mappings below name their deficits in another. */
const GROUPED = [
  { group: { id: 'memory' }, deficits: [{ id: 'amnesia' }] },
  { group: { id: 'language' }, deficits: [{ id: 'agraphia' }, { id: 'aphasia' }] },
  { group: { id: 'motor' }, deficits: [{ id: 'apraxia' }, { id: 'paresis' }] },
];
const supporting = (...references: string[]) =>
  references.map((reference) => ({ reference, role: 'supporting' }));
const FINDINGS: Record<string, { deficit: string; evidence: object[] }[]> = {
  gyrus: [
    { deficit: 'paresis', evidence: supporting('a', 'b') },
    // A second finding on the same region: one of its studies is counted already.
    { deficit: 'paresis', evidence: supporting('b', 'c') },
    { deficit: 'apraxia', evidence: supporting('d') },
    // More studies in all than apraxia, as many that support it.
    {
      deficit: 'aphasia',
      evidence: [...supporting('e'), { reference: 'f', role: 'qualifying' }],
    },
  ],
  // Anatomy the gyrus shares.
  part: [{ deficit: 'agraphia', evidence: supporting('g', 'h') }],
};
const METHODS: Record<string, string> = {
  a: 'lesion-mapping',
  b: 'meta-analysis',
  c: 'case-series',
  // Qualifying, so it counts in neither column.
  f: 'lesion-mapping',
};
const linked = {
  involved: (id: string) => (id === 'gyrus' ? ['gyrus', 'part'] : [id]),
  deps: {
    clinical: {
      forRegion: (id: string) => FINDINGS[id] ?? [],
      grouped: () => GROUPED,
      reference: (id: string) => ({ method: METHODS[id] ?? 'case-report' }),
    },
  },
} as unknown as Parameters<typeof deficitsByStudies>[0];

test('a region’s deficits run by their supporting studies there, each study once, then in the tab’s order', () => {
  assert.deepEqual(
    deficitsByStudies(linked, 'gyrus', 'en').map(({ deficit, studies, group }) => [
      deficit.id,
      studies,
      group,
    ]),
    [
      ['paresis', 3, 2],
      ['agraphia', 2, 0],
      ['aphasia', 1, 0],
      ['apraxia', 1, 0],
    ],
  );
  assert.deepEqual(deficitsByStudies(linked, 'sulcus', 'en'), []);
});

test('an area’s overlaps name the regions that carry deficits, each with its own, and none that carries none', () => {
  const overlaps = {
    evidence: {
      area: [
        ['gyrus', 0.6],
        ['sulcus', 0.3],
      ],
    },
  } as const;
  assert.deepEqual(overlappingEvidence(linked, overlaps, 'area', 'en'), [
    { region: 'gyrus', share: 0.6, linked: deficitsByStudies(linked, 'gyrus', 'en') },
  ]);
  assert.deepEqual(overlappingEvidence(linked, overlaps, 'elsewhere', 'en'), []);
  assert.deepEqual(overlappingEvidence(linked, null, 'area', 'en'), []);
});

test('neuropsychology is omitted when the region has no associations', () => {
  assert.equal(relatedRegionVisible(null, 0), false);
  assert.equal(relatedRegionVisible({ id: 'destrieux:left:1' }, 0), false);
  assert.equal(relatedRegionVisible({ id: 'destrieux:left:1' }, 2), true);
});

test('PANEL-13 a changed asset says to reload, in the reader’s language', () => {
  const updated = Object.assign(new Error('Asset changed'), { code: 'asset-updated' });
  assert.equal(
    stageMessage(CLINICAL_TEXT.en, { ...idle, error: updated }),
    'A file on the server no longer matches this page; Planum has probably been updated. Reload to continue.',
  );
  assert.equal(
    stageMessage(CLINICAL_TEXT.fr, { ...idle, lang: 'fr', error: updated, operation: 'region' }),
    'Un fichier du serveur ne correspond plus à cette page ; Planum a probablement été mis à jour. Rechargez la page pour continuer.',
  );
});

test('PANEL-13 the Functions tab brings its own busy and failure text', () => {
  const functions = {
    ...CLINICAL_TEXT.en,
    loading: TRANSLATIONS.en.functions.loading('HCP-MMP'),
    failed: TRANSLATIONS.en.functions.failed('HCP-MMP'),
  };
  const state = { ...idle, operation: 'colour', error: new Error('x') };
  assert.equal(
    stageMessage(functions, { ...state, error: null, opening: true }),
    'Preparing the HCP-MMP areas…',
  );
  assert.equal(
    stageMessage(functions, { ...state, failure: 'failed' }),
    'The HCP-MMP areas could not be shown.',
  );
  assert.equal(
    stageMessage(functions, { ...state, failure: 'restoreFailed' }),
    'The previous view could not be fully restored.',
  );
});

test('PANEL-15 the fifteen published corrections are listed with their DOI, link and summary', () => {
  const data = readRepoYaml<AuthoredClinicalData>('data/neuropsychology.yaml');
  const corrected = data.references.filter((reference) => reference.corrections);
  assert.deepEqual(
    corrected.map((reference) => reference.id),
    [
      'aron-2003-stop-signal',
      'karnath-2000',
      'karnath-2005-thalamic-pushing',
      'choi-2022',
      'bouvier-2006',
      'kawakami-2024',
      'saygin-2003-environmental-sounds',
      'woolgar-2010',
      'morrison-2013-met-revised',
      'ding-2020-connected-speech',
      'weaver-2021',
      'dede-2013-memory-recognition',
      'barojas-alvarez-2021',
      'kim-lee-2002',
      'ten-brink-2016',
    ],
  );
  const reference = (id: string) => corrected.find((r) => r.id === id)!;
  assert.deepEqual(publishedCorrections(reference('karnath-2000'), 'en'), [
    {
      doi: 'doi:10.1073/pnas.98.2.777-e',
      href: 'https://doi.org/10.1073/pnas.98.2.777-e',
      summary:
        'Corrects the spelling “centrolateralis” in the discussion and a missing colon in the Table 2 legend. No finding is affected.',
    },
  ]);
  assert.deepEqual(publishedCorrections(reference('karnath-2000'), 'fr'), [
    {
      doi: 'doi:10.1073/pnas.98.2.777-e',
      href: 'https://doi.org/10.1073/pnas.98.2.777-e',
      summary:
        'Corrige l’orthographe « centrolateralis » dans la discussion et un deux-points manquant dans la légende du tableau 2. Aucun résultat n’est modifié.',
    },
  ]);
  assert.equal(
    publishedCorrections(reference('bouvier-2006'), 'en')[0].doi,
    'doi:10.1093/cercor/bhl065',
  );
  assert.match(
    publishedCorrections(reference('bouvier-2006'), 'fr')[0].summary,
    /^Corrige une phrase/,
  );
  assert.equal(
    publishedCorrections(reference('woolgar-2010'), 'en')[0].doi,
    'doi:10.1073/pnas.1513862112',
  );
  assert.match(
    publishedCorrections(reference('woolgar-2010'), 'fr')[0].summary,
    /^Corrige le résultat du groupe frontal/,
  );
  assert.equal(
    publishedCorrections(reference('weaver-2021'), 'en')[0].doi,
    'doi:10.1016/s1474-4422(24)00094-2',
  );
  const consent = reference('barojas-alvarez-2021');
  assert.equal(
    publishedCorrections(consent, 'en')[0].href,
    'https://doi.org/10.1016/j.cccb.2022.100130',
  );
  assert.match(publishedCorrections(consent, 'en')[0].summary, /consent/);
  assert.match(publishedCorrections(consent, 'fr')[0].summary, /consentement/);
});
