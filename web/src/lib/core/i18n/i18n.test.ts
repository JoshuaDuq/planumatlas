import assert from 'node:assert/strict';
import { test } from 'vitest';
import asegStats from '../../../../../data/cdmd/stats/aseg.stats?raw';
import { count } from '../format.ts';
import * as landmarkSections from './areas/landmark-sections.ts';
import * as languageParcels from './areas/language-parcels.ts';
import * as mpr from './areas/mpr.ts';
import * as networks from './areas/networks.ts';
import * as overlayTable from './areas/overlayTable.ts';
import * as visualFieldPanel from './areas/visualFieldPanel.ts';
import * as comparison from './areas/comparison.ts';
import * as mri from './areas/mri.ts';
import * as provenance from './areas/provenance.ts';
import * as shortcuts from './areas/shortcuts.ts';
import { TRANSLATIONS, atlasSwitchLabel, t } from './index.ts';

const SHORTCUTS = { en: shortcuts.en, fr: shortcuts.fr };
const both = <A extends keyof typeof TRANSLATIONS.en>(area: A) => ({
  en: TRANSLATIONS.en[area],
  fr: TRANSLATIONS.fr[area],
});
const CLINICAL_TEXT = both('clinical');
const CIRCUIT_TEXT = both('circuits');
const DIFFUSION_TEXT = both('diffusion');

test('visual field readings distinguish small positive angles from fixation and zero radius', () => {
  const { en, fr } = visualFieldPanel;
  assert.equal(en.radius(0.01), 'radius 0.01°');
  assert.equal(fr.radius(0.01), 'rayon 0,01°');
  assert.equal(en.place(0.03, null, 'right'), '0.03° from fixation, right horizontal meridian');
  assert.equal(fr.place(0.03, null, 'right'), '0,03° de la fixation, méridien horizontal droit');
  assert.equal(en.place(0.003, 'upper', null), '<0.01° from fixation, upper vertical meridian');
  assert.equal(en.place(0, null, null), 'At fixation');
});

test('count formats plural nouns in French correctly', () => {
  assert.equal(count(0, 'region', 'fr'), '0 région');
  assert.equal(count(1, 'region', 'fr'), '1 région');
  assert.equal(count(2, 'region', 'fr'), '2 régions');
  assert.equal(count(183, 'region', 'fr'), '183 régions');
  assert.equal(count(1, 'match', 'fr'), '1 correspondance');
  assert.equal(count(5, 'match', 'fr'), '5 correspondances');
});

test('translations dictionary returns valid sections and falls back safely', () => {
  assert.ok(t('fr', 'header').languageSwitch === 'Langue');
  assert.ok(t('en', 'header').languageSwitch === 'Language');
  assert.ok(t('unknown', 'header').languageSwitch === 'Language');
  assert.equal(t('constructor', 'header'), TRANSLATIONS.en.header);
});

test('atlas switch labels are short names, not the full atlas title', () => {
  assert.equal(atlasSwitchLabel('destrieux', 'en'), 'Destrieux');
  assert.equal(atlasSwitchLabel('hcp-mmp', 'en'), 'HCP-MMP');
  assert.equal(atlasSwitchLabel('hcp-mmp', 'fr'), 'HCP-MMP');
  assert.equal(atlasSwitchLabel('destrieux', 'fr'), 'Destrieux');
  assert.equal(atlasSwitchLabel('nextbrain', 'en'), 'NextBrain');
  assert.equal(atlasSwitchLabel('learning', 'en'), 'Teaching set');
  assert.equal(atlasSwitchLabel('learning', 'fr'), 'Ensemble pédagogique');
  assert.equal(atlasSwitchLabel('unheard-of'), 'unheard-of');
});

test('UI actions and shortcuts are fully translated in English and French', () => {
  for (const lang of ['en', 'fr'] as const) {
    assert.ok(t(lang, 'header').atlas);
    assert.ok(t(lang, 'navigator').clearSearch);
    assert.ok(t(lang, 'inspector').centroid);
    assert.ok(t(lang, 'viewport').snapshot);

    const keys = SHORTCUTS[lang].groups.flatMap(([, items]) => items).map(([key]) => key);
    const escape = lang === 'fr' ? 'Échap' : 'Esc';
    for (const expectedKey of ['F', 'I', 'M', 'C', 'S', 'H', '0', '1 – 6', '/', escape]) {
      assert.ok(keys.includes(expectedKey), `Missing shortcut ${expectedKey} in ${lang}`);
    }
  }
});

test('the colophon and slice note name whichever brain was actually built', () => {
  // The viewer publishes one model at a time and must describe that one. A
  // sentence hardcoded to a subject outlives the build that made it true.
  const subject = { display_name: 'FreeSurfer “bert”', individual: true };
  const template = { display_name: 'FreeSurfer fsaverage', individual: false };

  for (const lang of ['en', 'fr']) {
    const colophon = (entry: typeof subject) =>
      t(lang, 'footer').colophon(entry.display_name, entry.individual);
    assert.match(colophon(subject), /bert/);
    assert.match(colophon(template), /fsaverage/);
    assert.notEqual(colophon(subject), colophon(template));
    // Neither description may survive into the other brain's colophon.
    assert.doesNotMatch(colophon(template), /bert/);

    const { note } = lang === 'fr' ? mpr.fr : mpr.en;
    assert.match(note(subject), /1\smm/);
    assert.notEqual(note(subject), note(template));
  }

  assert.notEqual(
    t('en', 'footer').colophon('bert', true),
    t('fr', 'footer').colophon('bert', true),
  );
});

test('the landmark and language sheets, open on both brains, leave the space to each value', () => {
  for (const words of [
    landmarkSections.en,
    landmarkSections.fr,
    languageParcels.en,
    languageParcels.fr,
  ])
    assert.doesNotMatch(JSON.stringify(words), /\bRAS\b|FreeSurfer/);
});

test('the region table’s hint defines the coverage its file holds, in two sentences', () => {
  for (const series of [false, true]) {
    const [en, fr] = [overlayTable.en.hint(series), overlayTable.fr.hint(series)];
    assert.match(
      en,
      /^[^.]+\. Coverage is the share of the region’s points that are non-zero[^.]*\.$/,
    );
    assert.match(
      fr,
      /^[^.]+\. La couverture est la part des points de la région qui sont non nuls[^.]*\.$/,
    );
    // A series' file gives the coverage of the volume with the fewest (region-csv.ts).
    assert.equal(/in the volume with the fewest/.test(en), series);
    assert.equal(/dans le volume qui en a le moins/.test(fr), series);
  }
});

/** Every area file is composed exactly once into each language, and nothing else is. */
test('every area file is composed into both languages, once', () => {
  // Loaded on demand: the template's wording with that brain (`loadTemplateCopy`), the tour's with the
  // tour, the Linked MRI's and its serial sections' with the Linked MRI, About this data's when one opens,
  // the network matrix's with its dialog, the body map, language network and visual field panels' with the panel, a coordinate's Julich-Brain
  // probabilities' with the coordinate report, the donor section's with the first NextBrain region, the connectivity, stimulation, boundary, layer, network and agreement sections' with the section, the Statistics sheet's with
  // the sheet, the scan's with the data lists and the scan, a batch of scans' with its view, and the Overlay popover's and region table's
  // with the Overlay tool. The lesion report's, the atlas overlap's, the provenance sheet's, the shortcuts dialog's, the receptor and disorder sections' and the scan's tissue names load with what shows them.
  // Each comparison or finder dialog's wording loads with the dialog.
  // A saved image's caption loads with the snapshot's code.
  // What a scan's lesion is loads with the region definitions.
  const files = Object.keys(import.meta.glob('./areas/*.ts'))
    .map((path) => path.replace(/^\.\/areas\/(.*)\.ts$/, '$1'))
    .filter(
      (area) =>
        ![
          'template',
          'guide',
          'mpr',
          'serial',
          'info',
          'networkMatrix',
          'networks',
          'agreement',
          'bodyMapPanel',
          'languageNetworkPanel',
          'visualFieldPanel',
          'julichProbabilities',
          'donor',
          'lesionRegion',
          'brainstem-sections',
          'ftract',
          'stimulation',
          'boundary',
          'layers',
          'statistics',
          'scan',
          'scanBatch',
          'neurovault',
          'overlayPopover',
          'overlayTable',
          'mapCourse',
          'comparison',
          'lesion',
          'provenance',
          'shortcuts',
          'receptors',
          'disordersPanel',
          'connectivityPanel',
          'mri',
          'bilateral-effects',
          'cerebellar-lobules',
          'deficit-comparison',
          'donor-pair',
          'endpoint-search',
          'field-sweep',
          'highlight-sets',
          'landmark-sections',
          'language-parcels',
          'morphometry',
          'network-crosswalk',
          'parcel-match',
          'peaks',
          'practice',
          'receptor-comparison',
          'sign-trace',
          'snapshot',
          'stroke-case-types',
          'strokeCasesPanel',
          'territory-browser',
          'tract-profile',
        ].includes(area),
    )
    .sort();
  assert.deepEqual(Object.keys(TRANSLATIONS.en).sort(), files);
  assert.deepEqual(Object.keys(TRANSLATIONS.fr).sort(), files);
  assert.equal(new Set(files).size, files.length);
});

/** Every leaf of a table by path; a function or an array is one leaf. */
const paths = (object: object, prefix = ''): string[] =>
  Object.entries(object).flatMap(([key, value]) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? paths(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );

test('every English string has a French counterpart', () => {
  const en = paths(TRANSLATIONS.en);
  const fr = paths(TRANSLATIONS.fr);
  assert.deepEqual(
    en.filter((key) => !fr.includes(key)),
    [],
    'missing French strings',
  );
  assert.deepEqual(
    fr.filter((key) => !en.includes(key)),
    [],
    'French strings with no English',
  );
});

const strings = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') return [String(value(1, 4)), String(value(3, 4))];
  return Object.values(value as object).flatMap(strings);
};

test('deficit, lesson and tract copy exists in English and French alike', () => {
  for (const table of [CLINICAL_TEXT, CIRCUIT_TEXT, DIFFUSION_TEXT]) {
    assert.deepEqual(Object.keys(table.fr).sort(), Object.keys(table.en).sort());
  }
});

test('panel copy names no tab the redesign removed', () => {
  const stale =
    /\bView →|\bVue →|\bSections\b|\bCoupes\b|\bRegion tab|in the explorer|dans l’explorateur/;
  const tables = { CLINICAL_TEXT, CIRCUIT_TEXT, DIFFUSION_TEXT };
  for (const [name, table] of Object.entries(tables)) {
    for (const lang of ['en', 'fr'] as const) {
      for (const text of strings(table[lang])) {
        assert.doesNotMatch(text, stale, `${name}.${lang}: ${text}`);
      }
    }
  }
});

test('an open deficit says how much of its mapping the stage outlines, or only shows while cut', () => {
  const { en, fr } = CLINICAL_TEXT;
  assert.equal(en.regionsMarked(7, 7, true), '7 regions coloured');
  assert.equal(en.regionsMarked(10, 11, true), '10 of 11 regions coloured');
  assert.equal(en.regionsMarked(1, 1, true), '1 region coloured');
  assert.equal(en.regionsMarked(0, 1, true), '0 of 1 region coloured');
  assert.equal(en.regionsMarked(7, 7, false), '7 regions visible');
  assert.equal(fr.regionsMarked(7, 7, true), '7 régions colorées');
  assert.equal(fr.regionsMarked(10, 11, true), '10 régions sur 11 colorées');
  assert.equal(fr.regionsMarked(1, 1, true), '1 région colorée');
  assert.equal(fr.regionsMarked(1, 3, true), '1 région sur 3 colorée');
  assert.equal(fr.regionsMarked(2, 3, false), '2 régions sur 3 visibles');
  assert.equal(fr.regionsMarked(1, 1, false), '1 région visible');
});

test('a tract row counts streamlines, and what the length filter keeps of them', () => {
  assert.equal(DIFFUSION_TEXT.en.streamlines(721, 721), '721 streamlines');
  assert.equal(DIFFUSION_TEXT.en.streamlines(640, 721), '640 of 721 streamlines');
  assert.equal(DIFFUSION_TEXT.en.streamlines(1, 1), '1 streamline');
  assert.equal(DIFFUSION_TEXT.fr.streamlines(2140, 2140), '2\u202f140 trajectoires');
  assert.equal(DIFFUSION_TEXT.en.streamlines(12345, 12345), '12 345 streamlines');
  assert.equal(DIFFUSION_TEXT.fr.streamlines(640, 721), '640 sur 721 trajectoires');
});

test('the circuits list counts its lessons and their landmarks in both languages', () => {
  assert.equal(CIRCUIT_TEXT.en.coverage(8, 33), '8 guided circuits, 33 landmarks');
  assert.equal(CIRCUIT_TEXT.fr.coverage(8, 33), '8 parcours guidés, 33 repères');
  assert.deepEqual([1, 4].map(CIRCUIT_TEXT.en.landmarkCount), ['1 landmark', '4 landmarks']);
  assert.deepEqual([1, 4].map(CIRCUIT_TEXT.fr.landmarkCount), ['1 repère', '4 repères']);
});

test('the MRI area names every tissue label in both languages', () => {
  const { tissueNames } = mri.fr;
  assert.deepEqual(Object.keys(tissueNames), Object.keys(mri.en.tissueNames));
  assert.equal(tissueNames['Left-Cerebral-Cortex'], 'Cortex cérébral gauche');
  assert.equal(mri.en.tissueNames['Left-Cerebral-Cortex'], 'Left cerebral cortex');
});

test('both languages explain the actual denominator and the display threshold', () => {
  const { en: english, fr: french } = networks;
  assert.match(english.notes.vertices, /vertices/);
  assert.match(english.notes.voxels, /voxels/);
  assert.match(french.notes.vertices, /sommets/);
  assert.match(french.notes.voxels, /voxels/);
  for (const notes of [english.notes, french.notes]) {
    for (const note of Object.values(notes)) assert.match(note, /5\s?%/);
  }
});

test('the spoken tract filter result counts bundles in the reader’s grammar', () => {
  assert.equal(t('en', 'diffusion').matches(1), '1 tract bundle');
  assert.equal(t('en', 'diffusion').matches(12), '12 tract bundles');
  assert.equal(t('fr', 'diffusion').matches(1), '1 faisceau');
  assert.equal(t('fr', 'diffusion').matches(12), '12 faisceaux');
});

test('the French Escape row names the function and the deficit, as the English row does', () => {
  const row = (lang: 'en' | 'fr') =>
    SHORTCUTS[lang].groups
      .flatMap(([, items]) => items)
      .find(([key]) => key === (lang === 'fr' ? 'Échap' : 'Esc'))![1];
  assert.match(row('en'), /function or deficit$/);
  assert.match(row('fr'), /la fonction ou le déficit$/);
});

test('counted phrases read right for a count of 1 and of 2, in both languages', () => {
  const functions = both('functions');
  assert.equal(provenance.en.sourceFiles(1, false), '1 source file');
  assert.equal(provenance.en.sourceFiles(2, false), '2 source files');
  assert.equal(provenance.en.sourceFiles(1, true), '1 source file, with a SHA-256 checksum');
  assert.equal(provenance.en.sourceFiles(2, true), '2 source files, each with a SHA-256 checksum');
  assert.equal(provenance.fr.sourceFiles(1, false), '1 fichier source');
  assert.equal(provenance.fr.sourceFiles(2, false), '2 fichiers sources');
  assert.equal(provenance.fr.sourceFiles(1, true), '1 fichier source, avec une somme SHA-256');
  assert.equal(
    provenance.fr.sourceFiles(2, true),
    '2 fichiers sources, chacun avec une somme SHA-256',
  );

  assert.match(
    functions.en.coverage(1, 1),
    /^1 function, a Neurosynth meta-analysis .*finds 1 more Neurosynth term or clinical group\./,
  );
  assert.match(
    functions.en.coverage(2, 2),
    /^2 functions, each a Neurosynth meta-analysis .*finds 2 more Neurosynth terms and clinical groups\./,
  );
  assert.match(
    functions.fr.coverage(1, 1),
    /^1 fonction, une méta-analyse Neurosynth .*trouve aussi 1 autre terme ou groupe clinique Neurosynth\./,
  );
  assert.match(
    functions.fr.coverage(2, 2),
    /^2 fonctions, chacune une méta-analyse Neurosynth .*trouve aussi 2 autres termes et groupes cliniques Neurosynth\./,
  );

  assert.equal(CIRCUIT_TEXT.en.coverage(1, 1), '1 guided circuit, 1 landmark');
  assert.equal(CIRCUIT_TEXT.en.coverage(2, 2), '2 guided circuits, 2 landmarks');
  assert.equal(CIRCUIT_TEXT.fr.coverage(1, 1), '1 parcours guidé, 1 repère');
  assert.equal(CIRCUIT_TEXT.fr.coverage(2, 2), '2 parcours guidés, 2 repères');

  assert.equal(DIFFUSION_TEXT.en.bundlesDrawn(0, 1), '0 of 1 tract bundle selected');
  assert.equal(DIFFUSION_TEXT.en.bundlesDrawn(2, 30), '2 of 30 tract bundles selected');
  assert.equal(DIFFUSION_TEXT.fr.bundlesDrawn(1, 30), '1 faisceau sélectionné sur 30');
  assert.equal(DIFFUSION_TEXT.fr.bundlesDrawn(2, 30), '2 faisceaux sélectionnés sur 30');
});

test('the contested-section note uses typographic apostrophes', () => {
  assert.equal(
    both('functional').en.contested(3, 5),
    'Glasser’s Table 1 gives section 3 as this area’s primary section; the supplement’s section text lists it under section 5.',
  );
});

const NNBSP = ' ';

test('I18N-05 · the strings later chunks asked for read as approved, in both languages', () => {
  const rows: [string, string, string, string][] = [
    [
      'viewport.navigationHintTouch',
      'Drag to rotate, pinch to zoom, tap to inspect',
      'Glisser\u202f: tourner, pincer\u202f: zoom, toucher\u202f: inspecter',
      '',
    ],
    [
      'viewport.navigationHintTractsTouch',
      'Drag to rotate, pinch to zoom',
      'Glisser\u202f: tourner, pincer\u202f: zoom',
      '',
    ],
    ['viewport.exitFullscreen', 'Exit full screen', 'Quitter le plein écran', ''],
    ['viewport.dockLabel', '3D viewer tools', 'Outils du visualiseur 3D', ''],
    ['viewport.orbitGroup', 'Turn the model', 'Faire pivoter le modèle', ''],
    ['viewport.orbitLeft', 'Turn left', 'Tourner à gauche', ''],
    ['viewport.orbitRight', 'Turn right', 'Tourner à droite', ''],
    ['viewport.orbitUp', 'Turn up', 'Tourner vers le haut', ''],
    ['viewport.orbitDown', 'Turn down', 'Tourner vers le bas', ''],
    ['viewport.keyAbsent', 'Not shown in this view', 'Absent de cette vue', ''],
    ['workspace.panelAria', 'Atlas panel', 'Panneau de l’atlas', ''],
    ['link.newTab', '(opens in a new tab)', '(s’ouvre dans un nouvel onglet)', ''],
    ['comparison.ready', 'Atlas comparison loaded.', 'Comparaison des atlas chargée.', ''],
    [
      'comparison.exported',
      'Atlas comparison CSV downloaded.',
      'Fichier CSV de la comparaison des atlas téléchargé.',
      '',
    ],
    ['diffusion.tryAgain', 'Try again', 'Réessayer', ''],
    ['diffusion.restored', 'Default tracts restored.', 'Faisceaux initiaux rétablis.', ''],
    ['diffusion.exported', 'Lengths CSV exported.', 'CSV des longueurs exporté.', ''],
    ['shortcuts.rangeTo', 'to', 'à', ''],
  ];
  const at = (lang: 'en' | 'fr', path: string) =>
    path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], {
      ...TRANSLATIONS[lang],
      comparison: lang === 'fr' ? comparison.fr : comparison.en,
      shortcuts: SHORTCUTS[lang],
    });
  for (const [path, en, fr] of rows) {
    assert.equal(at('en', path), en, path);
    assert.equal(at('fr', path), fr, path);
  }
  const call = (lang: 'en' | 'fr', path: string, ...args: unknown[]) =>
    (at(lang, path) as (...a: unknown[]) => string)(...args);
  assert.equal(call('en', 'dissection.partHidden', 'X', 'Y'), 'Hidden: X, Y.');
  assert.equal(call('fr', 'dissection.partHidden', 'X', 'Y'), 'Masqué\u202f: X, Y.');
  assert.equal(call('en', 'dissection.partShown', 'X', 'Y'), 'Shown: X, Y.');
  assert.equal(call('fr', 'dissection.partShown', 'X', 'Y'), 'Affiché\u202f: X, Y.');
  assert.equal(call('en', 'diffusion.loaded', 'X'), 'Loaded: X');
  assert.equal(call('fr', 'diffusion.loaded', 'X'), 'Chargé\u202f: X');
  const detent = (lang: 'en' | 'fr') => Object.values(TRANSLATIONS[lang].sheet.detent);
  assert.deepEqual(detent('en'), ['Panel collapsed', 'Panel half open', 'Panel fully open']);
  assert.deepEqual(detent('fr'), [
    'Panneau replié',
    'Panneau à moitié ouvert',
    'Panneau entièrement ouvert',
  ]);
});

test('I18N-06 · the loading line gives megabytes at one decimal in the reader’s notation', () => {
  const bytes = [12.3 * 1_048_576, 46.1 * 1_048_576] as const;
  assert.equal(
    TRANSLATIONS.en.viewport.loadingWithTotal(...bytes),
    `Loading anatomy · 12.3${NNBSP}MB / 46.1${NNBSP}MB`,
  );
  assert.equal(
    TRANSLATIONS.fr.viewport.loadingWithTotal(...bytes),
    `Chargement de l’anatomie · 12,3${NNBSP}Mo / 46,1${NNBSP}Mo`,
  );
});

test('I18N-08 · the linked MRI names its tissue labels and edge letters in the reader’s language', () => {
  assert.equal(mri.en.tissueNames.Unknown, 'Unlabelled');
  assert.equal(mri.fr.tissueNames.Unknown, 'Non étiqueté');
  assert.equal(Object.keys(mri.en.tissueNames).length, 12);
  assert.equal(Object.keys(mri.fr.tissueNames).length, 12);
  assert.deepEqual(TRANSLATIONS.en.orientation, { R: 'R', L: 'L', S: 'S', I: 'I', P: 'P', A: 'A' });
  assert.deepEqual(TRANSLATIONS.fr.orientation, { R: 'D', L: 'G', S: 'S', I: 'I', P: 'P', A: 'A' });
});

test('I18N-09 · the shortcut sheet’s Escape and M rows say what each key does', () => {
  const row = (lang: 'en' | 'fr', key: string) =>
    SHORTCUTS[lang].groups.flatMap(([, items]) => items).find(([name]) => name === key)![1];
  assert.equal(
    row('en', 'Esc'),
    'In a detail view: back to the list. Elsewhere: clear the search, then the selection, then the function or deficit',
  );
  assert.match(row('fr', 'Échap'), /puis la sélection, puis la fonction ou le déficit$/);
  assert.equal(row('en', 'M'), 'Open or close linked MRI slices; in Tracts, they draw the tracts');
  assert.equal(
    row('fr', 'M'),
    'Ouvrir ou fermer les coupes IRM\u202f; dans Faisceaux, elles tracent les faisceaux',
  );
});

test('I18N-10 · the atlas switch shows the short name, else the id (the full-title branch is unreachable: every atlas has a short name)', () => {
  assert.equal(atlasSwitchLabel('wmparc', 'en'), 'wmparc');
  assert.equal(atlasSwitchLabel('nextbrain', 'fr'), 'NextBrain');
  assert.equal(atlasSwitchLabel('unheard-of', 'fr'), 'unheard-of');
  assert.equal(atlasSwitchLabel('learning', 'xx'), 'Teaching set');
  assert.equal(atlasSwitchLabel('learning'), 'Teaching set');
});

test('I18N-11 · a counted phrase agrees with its count in both languages', () => {
  assert.equal(CIRCUIT_TEXT.en.step(1, 2), 'Landmark 2 of 2');
  assert.equal(CIRCUIT_TEXT.fr.step(1, 2), 'Repère 2 sur 2');
  assert.deepEqual([1, 2].map(TRANSLATIONS.en.dissection.hiddenCount), [
    '1 part hidden',
    '2 parts hidden',
  ]);
  assert.deepEqual([1, 2].map(TRANSLATIONS.fr.dissection.hiddenCount), [
    '1 partie masquée',
    '2 parties masquées',
  ]);
  assert.equal(DIFFUSION_TEXT.en.streamlines(12345, 12345), `12${NNBSP}345 streamlines`);
});

test('MAST-36 · every atlas and level says what it is in both languages, and the field is Subject', () => {
  for (const lang of ['en', 'fr'] as const) {
    const briefs: Record<string, string> = TRANSLATIONS[lang].header.briefs;
    for (const id of ['destrieux', 'hcp-mmp', 'learning', 'aseg', 'nextbrain']) {
      assert.ok(briefs[id]!.length > 10, `${lang} ${id}`);
    }
    const titles = TRANSLATIONS[lang].display.surfaceColorTitles;
    for (const choice of ['tissue', 'mri', 'lobe', 'network', 'cab-np']) {
      assert.ok(Object.hasOwn(titles, choice), `${lang} ${choice}`);
    }
    assert.doesNotMatch(JSON.stringify(TRANSLATIONS[lang].header), /Specimen|Spécimen/);
  }
  assert.equal(TRANSLATIONS.en.header.subject, 'Subject');
  assert.equal(TRANSLATIONS.fr.header.subject, 'Sujet');
});

// Not among the browser tests: their CI checkout leaves out the folders of data/.
test('CDMD’s brain size is the one FreeSurfer measured, in both languages', () => {
  const measured = /BrainSegVolNotVent,[^,]+, ([\d.]+), mm\^3/.exec(asegStats)!;
  const size = `: ${Math.round(Number(measured[1]) / 1000)}\u202fcm³`;
  for (const lang of ['en', 'fr'] as const)
    assert.ok(TRANSLATIONS[lang].inspector.smallBrain.includes(size), lang);
});
