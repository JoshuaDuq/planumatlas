import type { Language, Region } from '../../types/index.ts';
import { labelOf } from '../catalog/labels.ts';
import { decimal, grouped, withUnit } from '../format.ts';
import { atlasSwitchLabel, t } from '../i18n/index.ts';
import * as words from '../i18n/areas/statistics.ts';
import reference from '../user-scan/statistics-reference.json';
import {
  fitOutsideTested,
  lowerAgreement,
  type ScanStatistics,
  type Side,
  type TestedAgreement,
} from '../user-scan/statistics.ts';

export interface StatisticsCell {
  text: string;
  /** A second line under the value: the range the test scans gave. */
  note?: string;
}

export interface StatisticsTable {
  columns: string[];
  rows: StatisticsCell[][];
}

/** What the Statistics sheet shows, in the reader's language. */
export interface StatisticsSheet {
  /** Paired structures' volumes by side, then midline structures', where there are any. */
  structures: StatisticsTable;
  midline: StatisticsTable | null;
  surfaces: StatisticsTable | null;
  /** The pial areas of the atlas on screen's regions, where TopoFit fitted the cortex. */
  regions: { title: string; table: StatisticsTable } | null;
  /** The name of the file the reader opened, then its grid. */
  file: string;
  input: string;
  /** How the cortex was made, and whether that is other than TopoFit's fit. */
  cortex: { text: string; meshed: boolean };
  times: { label: string; value: string }[];
  registration: StatisticsTable | null;
  /** Whether the registration went past the test scans' checks. */
  outsideTested: boolean;
  agreement: StatisticsTable | null;
}

const SIDES: readonly Side[] = ['left', 'right'];
// Shape and voxel size stay on one line each.
const TIMES = '\u00a0×\u00a0';

/** The sheet's wording, loaded with it rather than with the page (BUILD-15); English by default. */
export const statisticsCopy = (lang: string): typeof words.en =>
  lang === 'fr' ? words.fr : words.en;

/** The test scans' lowest and highest values, or one value where they agree. */
function span(values: number[], digits: number, lang: Language, unit?: string): string {
  const [low, high] = [Math.min(...values), Math.max(...values)].map((v) =>
    decimal(v, digits, lang),
  );
  const text = low === high ? low! : `${low}–${high}`;
  return unit ? withUnit(text, unit, lang) : text;
}

/** What the note of an atlas the test scans failed adds while the reader's scan is the subject; null for any other. */
export function atlasCaveat(atlas: string, lang: Language): string | null {
  const tested = lowerAgreement(atlas);
  return (
    tested &&
    statisticsCopy(lang).lowerAgreement(
      span(tested.route, 2, lang),
      span(tested.fastsurfer, 2, lang),
    )
  );
}

function nameOf(region: Region, lang: Language): string {
  const label = labelOf(region, lang);
  if (!label) throw new Error(`${region.id} has no name`);
  return label.name;
}

/**
 * The sheet from the scan's own records: its regions and atlases (the manifest) and its statistics
 * file. The agreement table lists the scan's atlases the test scans measured, only where the scan's
 * atlases were read through the registration those scans tested.
 */
export function statisticsSheet({
  regions,
  atlases,
  statistics,
  atlas,
  lang,
}: {
  regions: readonly Region[];
  atlases: readonly string[];
  statistics: ScanStatistics;
  atlas: string;
  lang: Language;
}): StatisticsSheet {
  const copy = statisticsCopy(lang);
  const side = t(lang, 'sides').capitalized;
  const cell = (text: string, note?: string): StatisticsCell => (note ? { text, note } : { text });
  const mm = (value: number, unit: string) => withUnit(grouped(Math.round(value)), unit, lang);
  const percent = (value: number) => withUnit(decimal(value, 1, lang), '%', lang);

  const shown = regions.filter((region) => region.atlas === atlas && region.kind === 'cortex');
  // Each structure's volume by side, in the manifest's order.
  const volumes = new Map<string, Partial<Record<Region['hemisphere'], number>>>();
  for (const region of regions) {
    if (region.kind !== 'structure' || region.segmentation_volume_mm3 === undefined) continue;
    const name = nameOf(region, lang);
    const sides = volumes.get(name) ?? {};
    if (sides[region.hemisphere] !== undefined)
      throw new Error(`${name} has two ${region.hemisphere} volumes`);
    sides[region.hemisphere] = region.segmentation_volume_mm3;
    if (sides.midline !== undefined && (sides.left ?? sides.right) !== undefined) {
      throw new Error(`${name} is both midline and lateral`);
    }
    volumes.set(name, sides);
  }
  const lateral = [...volumes].filter(([, sides]) => sides.midline === undefined);
  const midline = [...volumes].filter(([, sides]) => sides.midline !== undefined);
  const { input, seconds, surfaces, registration } = statistics;
  const times: { label: string; value: string }[] = [];
  for (const stage of ['segmentation', 'surfaces', 'registration', 'building'] as const) {
    const value = seconds[stage];
    if (value !== null)
      times.push({
        label: copy.stages[stage],
        value: withUnit(decimal(value, 0, lang), 's', lang),
      });
  }
  const tested = reference.agreement as Record<string, TestedAgreement | undefined>;

  return {
    structures: {
      columns: [copy.structure, side.left, side.right],
      rows: lateral.map(([name, { left, right }]) => [
        cell(name),
        ...[left, right].map((volume) => cell(volume === undefined ? '' : mm(volume, 'mm³'))),
      ]),
    },
    midline: midline.length
      ? {
          columns: [copy.structure, copy.volume],
          rows: midline.map(([name, sides]) => [cell(name), cell(mm(sides.midline!, 'mm³'))]),
        }
      : null,
    surfaces: surfaces && {
      columns: [copy.side, copy.white, copy.pial],
      rows: SIDES.map((s) => [
        cell(side[s]),
        cell(mm(surfaces[s].white_mm2, 'mm²')),
        cell(mm(surfaces[s].pial_mm2, 'mm²')),
      ]),
    },
    regions: surfaces && {
      title: copy.regions(atlasSwitchLabel(atlas, lang), shown.length),
      table: {
        columns: [copy.region, copy.side, copy.pialArea],
        rows: shown.map((region) => [
          cell(nameOf(region, lang)),
          cell(side[region.hemisphere]),
          cell(mm(region.surface_area_mm2!, 'mm²')),
        ]),
      },
    },
    file: input.file,
    input: copy.inputValue(
      input.shape.join(TIMES),
      withUnit(
        input.voxel_mm.map((v) => decimal(v, 2, lang, { trim: true })).join(TIMES),
        'mm',
        lang,
      ),
    ),
    cortex: { text: copy.cortexValue[statistics.cortex], meshed: statistics.cortex !== 'fitted' },
    times,
    registration: registration && {
      columns: [copy.side, copy.distanceError, copy.folds],
      rows: SIDES.map((s) => [
        cell(side[s]),
        cell(
          percent(registration[s].distance_error_percent),
          copy.testScans(span(reference.registration.distance_error_percent[s], 1, lang, '%')),
        ),
        cell(
          grouped(registration[s].folds),
          copy.testScans(span(reference.registration.folds[s], 0, lang)),
        ),
      ]),
    },
    outsideTested: registration !== null && fitOutsideTested(registration),
    agreement: registration && {
      columns: [copy.atlas, copy.testScansColumn, copy.fastsurfer],
      rows: atlases
        .filter((id) => tested[id])
        .map((id) => [
          cell(atlasSwitchLabel(id, lang), tested[id]!.passed ? undefined : copy.belowFastsurfer),
          cell(span(tested[id]!.route, 2, lang)),
          cell(span(tested[id]!.fastsurfer, 2, lang)),
        ]),
    },
  };
}
