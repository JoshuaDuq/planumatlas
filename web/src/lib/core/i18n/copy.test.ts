import { expect, test } from 'vitest';
import * as brainstemSections from './areas/brainstem-sections.ts';
import * as bodyMapPanel from './areas/bodyMapPanel.ts';
import * as agreement from './areas/agreement.ts';
import * as connectivityPanel from './areas/connectivityPanel.ts';
import * as donor from './areas/donor.ts';
import * as boundary from './areas/boundary.ts';
import * as ftract from './areas/ftract.ts';
import * as layers from './areas/layers.ts';
import * as stimulation from './areas/stimulation.ts';
import * as guide from './areas/guide.ts';
import * as info from './areas/info.ts';
import * as julichProbabilities from './areas/julichProbabilities.ts';
import * as languageNetworkPanel from './areas/languageNetworkPanel.ts';
import * as networkMatrix from './areas/networkMatrix.ts';
import * as networks from './areas/networks.ts';
import * as mpr from './areas/mpr.ts';
import * as neurovault from './areas/neurovault.ts';
import * as comparison from './areas/comparison.ts';
import * as lesion from './areas/lesion.ts';
import * as lesionRegion from './areas/lesionRegion.ts';
import * as mri from './areas/mri.ts';
import * as overlayPopover from './areas/overlayPopover.ts';
import * as practice from './areas/practice.ts';
import * as provenance from './areas/provenance.ts';
import * as receptors from './areas/receptors.ts';
import * as disordersPanel from './areas/disordersPanel.ts';
import * as mapCourse from './areas/mapCourse.ts';
import * as overlayTable from './areas/overlayTable.ts';
import * as scan from './areas/scan.ts';
import * as scanBatch from './areas/scanBatch.ts';
import * as serial from './areas/serial.ts';
import * as shortcuts from './areas/shortcuts.ts';
import * as snapshot from './areas/snapshot.ts';
import * as statistics from './areas/statistics.ts';
import * as template from './areas/template.ts';
import * as bilateralEffects from './areas/bilateral-effects.ts';
import * as cerebellarLobules from './areas/cerebellar-lobules.ts';
import * as deficitComparison from './areas/deficit-comparison.ts';
import * as donorPair from './areas/donor-pair.ts';
import * as endpointSearch from './areas/endpoint-search.ts';
import * as fieldSweep from './areas/field-sweep.ts';
import * as highlightSets from './areas/highlight-sets.ts';
import * as landmarkSections from './areas/landmark-sections.ts';
import * as languageParcels from './areas/language-parcels.ts';
import * as morphometry from './areas/morphometry.ts';
import * as networkCrosswalk from './areas/network-crosswalk.ts';
import * as parcelMatch from './areas/parcel-match.ts';
import * as peaks from './areas/peaks.ts';
import * as receptorComparison from './areas/receptor-comparison.ts';
import * as signTrace from './areas/sign-trace.ts';
import * as strokeCaseTypes from './areas/stroke-case-types.ts';
import * as strokeCasesPanel from './areas/strokeCasesPanel.ts';
import * as territoryBrowser from './areas/territory-browser.ts';
import * as tractProfile from './areas/tract-profile.ts';
import * as visualFieldPanel from './areas/visualFieldPanel.ts';
import { TRANSLATIONS } from './index.ts';

// The tour's, the template's, the Linked MRI's, About this data's, the network matrix's, the body map, language
// network and visual field panels', a coordinate's Julich-Brain probabilities', the connectivity, donor, stimulation, boundary, layer, network and agreement sections', the Statistics
// sheet's, the Overlay popover's and region table's, the lesion report's, the atlas overlap's, the provenance sheet's, the shortcuts dialog's, the receptors', the scan's tissue names, the reader's scan's and its batch's wording load on demand, but are approved as
// the rest is. So is each comparison or finder dialog's.
const TABLES = {
  en: {
    ...TRANSLATIONS.en,
    guide: guide.en,
    template: template.en,
    mpr: mpr.en,
    serial: serial.en,
    info: info.en,
    networkMatrix: networkMatrix.en,
    networks: networks.en,
    agreement: agreement.en,
    bodyMapPanel: bodyMapPanel.en,
    languageNetworkPanel: languageNetworkPanel.en,
    visualFieldPanel: visualFieldPanel.en,
    julichProbabilities: julichProbabilities.en,
    connectivityPanel: connectivityPanel.en,
    donor: donor.en,
    'brainstem-sections': brainstemSections.en,
    ftract: ftract.en,
    stimulation: stimulation.en,
    boundary: boundary.en,
    layers: layers.en,
    statistics: statistics.en,
    scan: scan.en,
    scanBatch: scanBatch.en,
    neurovault: neurovault.en,
    overlayPopover: overlayPopover.en,
    overlayTable: overlayTable.en,
    mapCourse: mapCourse.en,
    comparison: comparison.en,
    lesion: lesion.en,
    lesionRegion: lesionRegion.en,
    mri: mri.en,
    practice: practice.en,
    provenance: provenance.en,
    shortcuts: shortcuts.en,
    receptors: receptors.en,
    disordersPanel: disordersPanel.en,
    'bilateral-effects': bilateralEffects.en,
    'cerebellar-lobules': cerebellarLobules.en,
    'deficit-comparison': deficitComparison.en,
    'donor-pair': donorPair.en,
    'endpoint-search': endpointSearch.en,
    'field-sweep': fieldSweep.en,
    'highlight-sets': highlightSets.en,
    'landmark-sections': landmarkSections.en,
    'language-parcels': languageParcels.en,
    morphometry: morphometry.en,
    'network-crosswalk': networkCrosswalk.en,
    'parcel-match': parcelMatch.en,
    peaks: peaks.en,
    'receptor-comparison': receptorComparison.en,
    'sign-trace': signTrace.en,
    snapshot: snapshot.en,
    'stroke-case-types': strokeCaseTypes.en,
    strokeCasesPanel: strokeCasesPanel.en,
    'territory-browser': territoryBrowser.en,
    'tract-profile': tractProfile.en,
  },
  fr: {
    ...TRANSLATIONS.fr,
    guide: guide.fr,
    template: template.fr,
    mpr: mpr.fr,
    serial: serial.fr,
    info: info.fr,
    networkMatrix: networkMatrix.fr,
    networks: networks.fr,
    agreement: agreement.fr,
    bodyMapPanel: bodyMapPanel.fr,
    languageNetworkPanel: languageNetworkPanel.fr,
    visualFieldPanel: visualFieldPanel.fr,
    julichProbabilities: julichProbabilities.fr,
    connectivityPanel: connectivityPanel.fr,
    donor: donor.fr,
    'brainstem-sections': brainstemSections.fr,
    ftract: ftract.fr,
    stimulation: stimulation.fr,
    boundary: boundary.fr,
    layers: layers.fr,
    statistics: statistics.fr,
    scan: scan.fr,
    scanBatch: scanBatch.fr,
    neurovault: neurovault.fr,
    overlayPopover: overlayPopover.fr,
    overlayTable: overlayTable.fr,
    mapCourse: mapCourse.fr,
    comparison: comparison.fr,
    lesion: lesion.fr,
    lesionRegion: lesionRegion.fr,
    mri: mri.fr,
    practice: practice.fr,
    provenance: provenance.fr,
    shortcuts: shortcuts.fr,
    receptors: receptors.fr,
    disordersPanel: disordersPanel.fr,
    'bilateral-effects': bilateralEffects.fr,
    'cerebellar-lobules': cerebellarLobules.fr,
    'deficit-comparison': deficitComparison.fr,
    'donor-pair': donorPair.fr,
    'endpoint-search': endpointSearch.fr,
    'field-sweep': fieldSweep.fr,
    'highlight-sets': highlightSets.fr,
    'landmark-sections': landmarkSections.fr,
    'language-parcels': languageParcels.fr,
    morphometry: morphometry.fr,
    'network-crosswalk': networkCrosswalk.fr,
    'parcel-match': parcelMatch.fr,
    peaks: peaks.fr,
    'receptor-comparison': receptorComparison.fr,
    'sign-trace': signTrace.fr,
    snapshot: snapshot.fr,
    'stroke-case-types': strokeCaseTypes.fr,
    strokeCasesPanel: strokeCasesPanel.fr,
    'territory-browser': territoryBrowser.fr,
    'tract-profile': tractProfile.fr,
  },
};

/**
 * The approved copy. Each language's table is written to a committed snapshot, every
 * function called at fixed arguments, so a change of wording shows up in review. Regenerate with
 * `vitest -u` only for a reviewed change of the record.
 */

/** Argument pools by parameter kind; the i-th call takes the (i + position)-th member of each. */
const POOLS = {
  s: ['Alpha', ''],
  n: [0, 1, 2, 183, 12345],
  b: [true, false],
  g: ['tissue', 'scan', 'grey'],
  a: [['a', 'b'], ['one'], []],
  l: [null, '3.5'],
  o: [{ individual: true }, { individual: false }],
  v: ['subject', 'fitted', 'labels'],
  d: [
    [1, 2, 3],
    [182, 218, 182],
  ],
  // Seconds to wait, or none given.
  w: [null, 1, 60],
} as const;

/** Parameter kinds of every function that takes anything but strings, by `area.leaf`. */
const KINDS: Record<string, string> = {
  'brainstem-sections.progress': 'nn',
  'brainstem-sections.picture': 'sn',
  'dissection.hiddenCount': 'n',
  'functional.section': 'n',
  'functional.contested': 'nn',
  'statistics.regions': 'sn',
  'statistics.volumesNote': 'v',
  'statistics.olderFolder': 'l',
  'statistics.structuresNote': 'b',
  'footer.colophon': 'sb',
  'template.deficitsElsewhere': 'n',
  'template.circuitsElsewhere': 'n',
  'scan.deficitsElsewhere': 'n',
  'scan.circuitsElsewhere': 'n',
  'scan.checksElsewhere': 'n',
  'scan.dialog.several': 'n',
  'scan.registration.exit': 'sns',
  'scanBatch.ended': 'nn',
  'scanBatch.begun': 'nns',
  'scanBatch.done': 'nn',
  'statistics.disagreement': 'a',
  'statistics.qualityNote': 'bb',
  'statistics.lead': 'b',
  'statistics.qualityAbsentAs': 'as',
  'footer.kind': 'b',
  'overlayTable.hint': 'b',
  'provenance.sourceFiles': 'nb',
  'footer.feedbackFailed.rateLimited': 'w',
  'boundary.summary': 'snn',
  'boundary.more': 'n',
  'receptors.note': 'snnsn',
  'territories.unassigned': 's',
  'languageNetworkPanel.intro': 'n',
  'languageNetworkPanel.range': 'nn',
  'languageNetworkPanel.under': 'n',
  'languageNetworkPanel.atLeast': 'n',
  'languageNetworkPanel.percent': 'n',
  'languageNetworkPanel.left': 'n',
  'languageNetworkPanel.maximum': 'nn',
  'languageNetworkPanel.group': 'n',
  'cerebellarFunctions.unassigned': 's',
  'comparison.more': 'n',
  'domains.band': 'sl',
  'domains.keyScale': 'gs',
  'domains.keyScaleTerm': 'gs',
  'domains.keyAll': 'g',
  'domains.keyCompare': 'g',
  'domains.keyMap': 'b',
  'deficitKey.keyAll': 'g',
  'deficitKey.keyOne': 'g',
  'connectivity.keyNote': 'sg',
  'domains.lesionCheck': 'a',
  'functions.areas': 'nns',
  'functions.areasShort': 'nn',
  'functions.coverage': 'nn',
  'functions.deficitBridge': 'ns',
  'functions.more': 'n',
  'functions.results': 'nn',
  'functions.termsMore': 'n',
  'mpr.note': 'o',
  'donor.donor': 'ns',
  'donor.source': 'snn',
  'donor.picture': 'ns',
  'mpr.readout': 'ssn',
  'navigator.showingCapped': 'ns',
  'workspace.groupBridge': 'nns',
  'clinical.evidenceKind': 'n',
  'clinical.functionBridge': 'ns',
  'clinical.results': 'n',
  'clinical.regionsMarked': 'nnb',
  'circuits.searchCount': 'nn',
  'circuits.mapBridge': 'nns',
  'circuits.landmarkCount': 'n',
  'circuits.coverage': 'nn',
  'circuits.step': 'nn',
  'circuits.stepShort': 'nn',
  'diffusion.matches': 'n',
  'diffusion.streamlines': 'nn',
  'diffusion.bundlesDrawn': 'nn',
  'diffusion.drawnMore': 'n',
  'mri.grid': 'ds',
  'mri.dialog.grid': 'ds',
  'mri.dialog.range': 'n',
  'mri.dialog.moved': 'd',
  'viewport.loadingWithTotal': 'nn',
  'lesion.cited': 'sn',
  'lesion.notReached': 'n',
  'overlay.reasons.fileSize': 'nn',
  'overlay.reasons.declared': 'nn',
  'overlay.reasons.inflated': 'n',
  'overlay.reasons.rank': 'n',
  'overlay.reasons.volumes': 'n',
  'overlay.reasons.tooLarge': 'sn',
  'overlay.reasons.storedType': 'sn',
  'overlay.reasons.unknownType': 'n',
  'overlay.reasons.offset': 'n',
  'overlay.reasons.truncated': 'nn',
  'overlay.reasons.intercept': 'n',
  'overlay.reasons.overflow': 'n',
};

type Fn = (...args: unknown[]) => unknown;

/** Each call of a function at the fixed arguments, with what it says or the error it throws. */
function calls(fn: Fn, path: string): { args: unknown[]; said: unknown; threw: boolean }[] {
  const kinds = KINDS[path] ?? 's'.repeat(fn.length);
  return Array.from({ length: 5 }, (_, i) => {
    const args = [...kinds].map((kind, position) => {
      const pool = POOLS[kind as keyof typeof POOLS] as readonly unknown[];
      return pool[(i + position) % pool.length];
    });
    try {
      return { args, said: fn(...args), threw: false };
    } catch (error) {
      return { args, said: `throws ${(error as Error).message}`, threw: true };
    }
  });
}

/** What a function says at the fixed arguments; a throw is recorded too. */
function sample(fn: Fn, path: string): string[] {
  const said = calls(fn, path).map(
    ({ args, said }) => `${JSON.stringify(args)} → ${JSON.stringify(said)}`,
  );
  return [...new Set(said)];
}

/** The table with each function replaced by what it says. */
function resolve(node: unknown, path: string): unknown {
  if (typeof node === 'function') return sample(node as Fn, path);
  if (Array.isArray(node)) return node.map((item) => resolve(item, path));
  if (node && typeof node === 'object') {
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => [
        key,
        resolve(value, path ? `${path}.${key}` : key),
      ]),
    );
  }
  return node;
}

/** Spaces and hyphens that look alike are written by name, so a review can see them. */
const visible = (json: string) =>
  json.replaceAll(' ', '<NNBSP>').replaceAll(' ', '<NBSP>').replaceAll('\u2011', '<NBHY>');

for (const lang of ['en', 'fr'] as const) {
  test(`I18N-04 · the ${lang} interface says the approved copy`, async () => {
    const text = JSON.stringify(resolve(TABLES[lang], ''), null, 1);
    await expect(visible(text)).toMatchFileSnapshot(`./__snapshots__/copy.${lang}.txt`);
  });
}

/** Every string a table says, by `area.leaf` path; functions are called as for the snapshot. */
function texts(node: unknown, path: string): { path: string; text: string }[] {
  if (typeof node === 'string') return [{ path, text: node }];
  if (typeof node === 'function') {
    return calls(node as Fn, path).flatMap(({ said, threw }) => (threw ? [] : texts(said, path)));
  }
  if (Array.isArray(node)) return node.flatMap((item) => texts(item, path));
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([key, value]) =>
      texts(value, path ? `${path}.${key}` : key),
    );
  }
  return [];
}

const NNBSP = String.fromCodePoint(0x202f);
const NBSP = String.fromCodePoint(0x00a0);

/** A mark after any character without NNBSP before it, or « » without NBSP inside. */
const MISSPACED = new RegExp(`(?<=.)(?<!${NNBSP})[;:?!]|«(?!${NBSP})|(?<!${NBSP})»`, 'gsu');

/** Each place a text breaks the French spacing rule, with the characters before it. */
const misspaced = (text: string) =>
  [...text.matchAll(MISSPACED)].map(({ index }) => text.slice(Math.max(0, index - 16), index + 1));

/** French text kept as written although a mark has no NNBSP before it. */
const FRENCH_SPACING_KEPT = [
  { path: 'shortcuts.singleKeysNote', excerpt: '/ et ?', why: 'names the / and ? keys' },
];

test('I18N-31 · the French spacing check finds a missing or wrong space', () => {
  const kept = [`Accord${NNBSP}: a${NNBSP}; b${NNBSP}? c${NNBSP}!`, '?', `«${NBSP}a${NBSP}»`];
  expect(kept.map(misspaced)).toEqual([[], [], []]);
  const broken = ['Accord : a', 'Accord: a', `Accord${NBSP}: a`, '« a »', `«${NNBSP}a${NNBSP}»`];
  expect(broken.map((text) => misspaced(text).length)).toEqual([1, 1, 1, 2, 2]);
});

test('I18N-31 · French sets NNBSP before ; : ? ! and NBSP inside « »', () => {
  const unused = new Set(FRENCH_SPACING_KEPT);
  const found = texts(TABLES.fr, '').flatMap(({ path, text }) => {
    let rest = text;
    for (const kept of FRENCH_SPACING_KEPT) {
      if (kept.path !== path || !rest.includes(kept.excerpt)) continue;
      rest = rest.replaceAll(kept.excerpt, '');
      unused.delete(kept);
    }
    return misspaced(rest).map((at) => `${path}: ${visible(at)}`);
  });
  expect([...new Set(found)]).toEqual([]);
  // An exception that no longer matches would excuse nothing: drop it.
  expect([...unused]).toEqual([]);
});
