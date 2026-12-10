import type { Language, Region } from '../../types/index.ts';
import { labelOf } from '../catalog/labels.ts';
import { decimal, grouped, withUnit } from '../format.ts';
import { atlasSwitchLabel, t } from '../i18n/index.ts';
import * as words from '../i18n/areas/statistics.ts';
import reference from '../user-scan/statistics-reference.json';
import {
  COARSE_VOXEL_MM,
  coarseVoxels,
  disagreeingSides,
  fitOutsideTested,
  weakT1Contrast,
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
  /** Paired aseg structures' volumes by side, then midline structures', where there are any. */
  structures: StatisticsTable;
  midline: StatisticsTable | null;
  /** The same of each family of a subject folder's subregion files (user-scan/subregions.ts). */
  subregions: {
    title: string;
    structures: StatisticsTable | null;
    midline: StatisticsTable | null;
  }[];
  surfaces: StatisticsTable | null;
  /** The pial area and mean thickness of the atlas on screen's regions, where TopoFit fitted the cortex. */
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
  /**
   * What the reader is told above the measurements: a contrast that does not look T1-weighted,
   * surfaces and labels that disagree, and voxels coarser than the scans the method was checked on.
   */
  cautions: string[];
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
  const thick = (value: number) => withUnit(decimal(value, 2, lang), 'mm', lang);

  const shown = regions.filter((region) => region.atlas === atlas && region.kind === 'cortex');
  const measured = regions.filter(
    (region) => region.kind === 'structure' && region.segmentation_volume_mm3 !== undefined,
  );
  // Each structure's volume by side, in the manifest's order.
  const tables = (structures: readonly Region[]) => {
    const volumes = new Map<string, Partial<Record<Region['hemisphere'], number>>>();
    for (const region of structures) {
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
    };
  };
  // A subject folder's subregions by family, each family's structures in the manifest's order.
  const families = new Map<string, Region[]>();
  for (const region of measured) {
    if (region.atlas === 'aseg') continue;
    const family = labelOf(region, lang)!.subgroup!;
    families.set(family, [...(families.get(family) ?? []), region]);
  }
  const { input, seconds, surfaces, thickness, registration } = statistics;
  const times: { label: string; value: string }[] = [];
  for (const stage of [
    'segmentation',
    'surfaces',
    'registration',
    'building',
    'lobules',
  ] as const) {
    const value = seconds[stage];
    if (value !== null && value !== undefined)
      times.push({
        label: copy.stages[stage],
        value: withUnit(decimal(value, 0, lang), 's', lang),
      });
  }
  const tested = reference.agreement as Record<string, TestedAgreement | undefined>;
  const { unparcelled } = statistics;
  // A subject's labels and surfaces are FreeSurfer's: the cautions on MindSnap's and TopoFit's do not bear.
  const subject = statistics.cortex === 'subject';
  const cautions: string[] = [];
  if (!subject && weakT1Contrast(statistics.white_to_cortex)) {
    cautions.push(copy.weakContrast(decimal(statistics.white_to_cortex, 2, lang)));
  }
  const disagreeing = unparcelled && !subject ? disagreeingSides(unparcelled) : [];
  if (disagreeing.length) {
    const words = t(lang, 'sides').words;
    cautions.push(
      copy.disagreement(
        disagreeing.map((s) => copy.shareOnSide(percent(unparcelled![s] * 100), words[s])),
      ),
    );
  }
  if (!subject && coarseVoxels(input.voxel_mm)) {
    cautions.push(copy.coarseVoxels(withUnit(decimal(COARSE_VOXEL_MM, 1, lang), 'mm', lang)));
  }

  return {
    ...tables(measured.filter((region) => region.atlas === 'aseg')),
    subregions: [...families].map(([title, structures]) => {
      const family = tables(structures);
      return {
        title,
        structures: family.structures.rows.length ? family.structures : null,
        midline: family.midline,
      };
    }),
    surfaces: surfaces && {
      columns: [copy.side, copy.white, copy.pial, ...(thickness ? [copy.meanThickness] : [])],
      rows: SIDES.map((s) => [
        cell(side[s]),
        cell(mm(surfaces[s].white_mm2, 'mm²')),
        cell(mm(surfaces[s].pial_mm2, 'mm²')),
        ...(thickness ? [cell(thick(thickness.hemispheres[s]))] : []),
      ]),
    },
    regions: surfaces && {
      title: copy.regions(atlasSwitchLabel(atlas, lang), shown.length),
      table: {
        columns: [copy.region, copy.side, copy.pialArea, ...(thickness ? [copy.thickness] : [])],
        rows: shown.map((region) => [
          cell(nameOf(region, lang)),
          cell(side[region.hemisphere]),
          cell(mm(region.surface_area_mm2!, 'mm²')),
          // A region whose vertices all lie where the labels find no cortex has none.
          ...(thickness
            ? [cell(thickness.regions[region.id] ? thick(thickness.regions[region.id]![0]) : '')]
            : []),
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
    cortex: {
      text: copy.cortexValue[statistics.cortex],
      meshed: statistics.cortex !== 'fitted' && !subject,
    },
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
    cautions,
    agreement: registration && {
      columns: [copy.atlas, copy.testScansColumn, copy.fastsurfer],
      rows: atlases
        .filter((id) => tested[id])
        .map((id) => [
          cell(atlasSwitchLabel(id, lang)),
          cell(span(tested[id]!.route, 2, lang)),
          cell(span(tested[id]!.fastsurfer, 2, lang)),
        ]),
    },
  };
}
