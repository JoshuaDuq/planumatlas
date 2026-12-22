/** Bilingual UI strings (English and French) for Planum, one file per area under areas/. */
import type { Language } from '../../types/index.ts';
import { SCAN_ANATOMY } from '../assets/local-anatomy.ts';
import type * as scanArea from './areas/scan.ts';
import type { CircuitMap } from '../learning/session.ts';
import type * as templateArea from './areas/template.ts';
import * as agreement from './areas/agreement.ts';
import * as app from './areas/app.ts';
import * as atlases from './areas/atlases.ts';
import * as boundary from './areas/boundary.ts';
import * as circuits from './areas/circuits.ts';
import * as clinical from './areas/clinical.ts';
import * as comparison from './areas/comparison.ts';
import * as coordinate from './areas/coordinate.ts';
import * as cuts from './areas/cuts.ts';
import * as deficitKey from './areas/deficitKey.ts';
import * as diffusion from './areas/diffusion.ts';
import * as display from './areas/display.ts';
import * as dissection from './areas/dissection.ts';
import * as domains from './areas/domains.ts';
import * as errors from './areas/errors.ts';
import * as footer from './areas/footer.ts';
import * as functional from './areas/functional.ts';
import * as functions from './areas/functions.ts';
import * as header from './areas/header.ts';
import * as inspector from './areas/inspector.ts';
import * as layers from './areas/layers.ts';
import * as lesion from './areas/lesion.ts';
import * as link from './areas/link.ts';
import * as menu from './areas/menu.ts';
import * as mri from './areas/mri.ts';
import * as navigator from './areas/navigator.ts';
import * as networks from './areas/networks.ts';
import * as orientation from './areas/orientation.ts';
import * as overlay from './areas/overlay.ts';
import * as reasons from './areas/reasons.ts';
import * as receptors from './areas/receptors.ts';
import * as sheet from './areas/sheet.ts';
import * as stimulation from './areas/stimulation.ts';
import * as connectivity from './areas/connectivity.ts';
import * as disorders from './areas/disorders.ts';
import * as strokeCases from './areas/strokeCases.ts';
import * as territories from './areas/territories.ts';
import * as cerebellarFunctions from './areas/cerebellarFunctions.ts';
import * as shortcuts from './areas/shortcuts.ts';
import * as sides from './areas/sides.ts';
import * as viewport from './areas/viewport.ts';
import * as views from './areas/views.ts';
import * as visualField from './areas/visualField.ts';
import * as bodyMap from './areas/bodyMap.ts';
import * as languageNetwork from './areas/languageNetwork.ts';
import * as workspace from './areas/workspace.ts';

export const TRANSLATIONS = {
  en: {
    agreement: agreement.en,
    app: app.en,
    atlases: atlases.en,
    boundary: boundary.en,
    circuits: circuits.en,
    clinical: clinical.en,
    comparison: comparison.en,
    coordinate: coordinate.en,
    cuts: cuts.en,
    deficitKey: deficitKey.en,
    diffusion: diffusion.en,
    display: display.en,
    dissection: dissection.en,
    domains: domains.en,
    errors: errors.en,
    footer: footer.en,
    functional: functional.en,
    functions: functions.en,
    header: header.en,
    inspector: inspector.en,
    layers: layers.en,
    lesion: lesion.en,
    link: link.en,
    menu: menu.en,
    mri: mri.en,
    navigator: navigator.en,
    networks: networks.en,
    orientation: orientation.en,
    overlay: overlay.en,
    reasons: reasons.en,
    receptors: receptors.en,
    sheet: sheet.en,
    stimulation: stimulation.en,
    connectivity: connectivity.en,
    disorders: disorders.en,
    strokeCases: strokeCases.en,
    territories: territories.en,
    cerebellarFunctions: cerebellarFunctions.en,
    shortcuts: shortcuts.en,
    sides: sides.en,
    viewport: viewport.en,
    views: views.en,
    visualField: visualField.en,
    bodyMap: bodyMap.en,
    languageNetwork: languageNetwork.en,
    workspace: workspace.en,
  },
  fr: {
    agreement: agreement.fr,
    app: app.fr,
    atlases: atlases.fr,
    boundary: boundary.fr,
    circuits: circuits.fr,
    clinical: clinical.fr,
    comparison: comparison.fr,
    coordinate: coordinate.fr,
    cuts: cuts.fr,
    deficitKey: deficitKey.fr,
    diffusion: diffusion.fr,
    display: display.fr,
    dissection: dissection.fr,
    domains: domains.fr,
    errors: errors.fr,
    footer: footer.fr,
    functional: functional.fr,
    functions: functions.fr,
    header: header.fr,
    inspector: inspector.fr,
    layers: layers.fr,
    lesion: lesion.fr,
    link: link.fr,
    menu: menu.fr,
    mri: mri.fr,
    navigator: navigator.fr,
    networks: networks.fr,
    orientation: orientation.fr,
    overlay: overlay.fr,
    reasons: reasons.fr,
    receptors: receptors.fr,
    sheet: sheet.fr,
    stimulation: stimulation.fr,
    connectivity: connectivity.fr,
    disorders: disorders.fr,
    strokeCases: strokeCases.fr,
    territories: territories.fr,
    cerebellarFunctions: cerebellarFunctions.fr,
    shortcuts: shortcuts.fr,
    sides: sides.fr,
    viewport: viewport.fr,
    views: views.fr,
    visualField: visualField.fr,
    bodyMap: bodyMap.fr,
    languageNetwork: languageNetwork.fr,
    workspace: workspace.fr,
  },
};

export type Area = keyof typeof TRANSLATIONS.en;

/** The strings of one area; a language without a table reads English (legacy `t`, i18n/translations.js:1072). */
export function t<A extends Area>(lang: string, area: A): (typeof TRANSLATIONS.en)[A] {
  return (Object.hasOwn(TRANSLATIONS, lang) ? TRANSLATIONS[lang as Language] : TRANSLATIONS.en)[
    area
  ];
}

let template: typeof templateArea | null = null;
let scan: typeof scanArea | null = null;
let scanOpen = false;

/**
 * The wording of a brain other than the default, fetched only when that brain is opened (BUILD-15):
 * the MNI template's or the reader's scan's.
 */
export async function loadTemplateCopy(anatomy: string): Promise<void> {
  scanOpen = anatomy === SCAN_ANATOMY;
  if (scanOpen) scan ??= await import('./areas/scan.ts');
  else template ??= await import('./areas/template.ts');
}

/** The reader's scan's wording; throws until `loadTemplateCopy` has opened it. */
export function scanCopy(lang: string): typeof scanArea.en {
  if (!scan) throw new Error('The scan wording is not loaded.');
  return lang === 'fr' ? scan.fr : scan.en;
}

/** The template's wording; throws until `loadTemplateCopy` has run. */
export function templateCopy(lang: string): typeof templateArea.en {
  if (!template) throw new Error('The template wording is not loaded.');
  return lang === 'fr' ? template.fr : template.en;
}

/** The section's words: on the MNI template the positions are its own millimetres, and named so. */
export const cutCopy = (lang: Language, mni: boolean) =>
  mni ? { ...t(lang, 'cuts'), ...templateCopy(lang).cuts } : t(lang, 'cuts');

/** What the open brain lacks that the default has, in its own wording (`loadTemplateCopy`). */
export function elsewhereCopy(
  lang: string,
): Pick<
  typeof templateArea.en,
  'deficitsElsewhere' | 'circuitsElsewhere' | 'tractElsewhere' | 'tractMissesLandmarks'
> {
  return scanOpen ? scanCopy(lang) : templateCopy(lang);
}

/** Under a finding: `reference`, unless the open brain is the reader's scan, which is no reference. */
export const findingsNote = (lang: string, reference: string): string =>
  scanOpen ? scanCopy(lang).findingsNote : reference;

// The copy area that names each map.
const MAP_AREAS = {
  'visual-field': 'visualField',
  'body-map': 'bodyMap',
  'language-network': 'languageNetwork',
} as const satisfies Record<CircuitMap, Area>;

/** The open map's name on the stage and in its saved image. */
export const circuitMapName = (map: CircuitMap, language: Language) =>
  t(language, MAP_AREAS[map]).name;

/** Masthead atlas switch: a short name. The full title stays on the button’s title. */
export function atlasSwitchLabel(id: string, lang: string = 'en'): string {
  const short: Record<string, string | undefined> = t(lang, 'header').atlasShort;
  const full: Record<string, string | undefined> = t(lang, 'atlases');
  return short[id] ?? full[id] ?? id;
}
