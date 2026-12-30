import type { Language, Region } from '../../types/index.ts';
import { HIPPOCAMPAL_PROJECTIONS } from '../catalog/hippocampal-projection.ts';
import { labelOf } from '../catalog/labels.ts';
import { decimal, grouped, withUnit } from '../format.ts';
import { atlasSwitchLabel, t } from '../i18n/index.ts';
import * as words from '../i18n/areas/statistics.ts';
import {
  COARSE_VOXEL_MM,
  coarseVoxels,
  disagreeingSides,
  fitOutsideTested,
  measuredValue,
  olderFolder,
  reconstructionSoftware,
  weakT1Contrast,
  type ScanStatistics,
  type Side,
} from '../user-scan/statistics.ts';
import type { Absent, ScanQuality } from '../user-scan/quality.ts';
import type { BrainVolume } from '../user-scan/volumes.ts';

export interface StatisticsCell {
  text: string;
  /** A second line under the value: FreeSurfer's term, a hemisphere's sides or a further measure. */
  note?: string;
}

export interface StatisticsTable {
  columns: string[];
  rows: StatisticsCell[][];
}

/** What the Statistics sheet shows, in the reader's language. */
export interface StatisticsSheet {
  /** FreeSurfer's global volumes the scan carries, each under its aseg.stats name; null where it has none. */
  volumes: StatisticsTable | null;
  /** Paired aseg structures' volumes by side, then midline structures', where there are any. */
  structures: StatisticsTable;
  midline: StatisticsTable | null;
  /**
   * Whether the aseg structures' volumes are corrected for partial volume or voxel counts, and, of a
   * T1, how they differ from FreeSurfer's.
   */
  structuresNote: string;
  /** The same of each family of subregions: CerebNet's lobules, a folder's or this browser's (user-scan/subregions.ts). */
  subregions: {
    title: string;
    structures: StatisticsTable | null;
    midline: StatisticsTable | null;
  }[];
  surfaces: StatisticsTable | null;
  /**
   * The pial area and mean thickness of the atlas on screen's regions, where TopoFit fitted the cortex;
   * a subject folder's GrayVol and curvature columns of aparc.stats.
   */
  regions: { title: string; table: StatisticsTable } | null;
  /** The name of the file the reader opened, then its grid. */
  file: string;
  input: string;
  software: string | null;
  /** How the cortex was made, and whether that is other than TopoFit's fit. */
  cortex: { text: string; meshed: boolean };
  /** Where an accepted lesion's outline comes from; null without one. */
  lesion: string | null;
  times: { label: string; value: string }[];
  registration: StatisticsTable | null;
  /** Whether the registration went past the test scans' checks. */
  outsideTested: boolean;
  /**
   * What the reader is told above the measurements: a contrast that does not look T1-weighted,
   * surfaces and labels that disagree, and voxels coarser than the scans the method was checked on.
   */
  cautions: string[];
  /** FreeSurfer's quality measures by hemisphere, the white-matter SNR, and why any measure is absent. */
  quality: {
    table: StatisticsTable | null;
    snr: string | null;
    absent: string[];
    /** What the given measures are computed on; none where no measure is given. */
    note: string | null;
  };
}

const SIDES: readonly Side[] = ['left', 'right'];
/** The global volumes as rows, the two sides of a hemispheric one under its total. */
const VOLUME_ROWS: readonly [
  measure: keyof typeof words.en.volumeNames,
  sides?: [BrainVolume, BrainVolume],
][] = [
  ['BrainSegVol'],
  ['BrainSegVolNotVent'],
  ['CortexVol', ['lhCortexVol', 'rhCortexVol']],
  ['CerebralWhiteMatterVol', ['lhCerebralWhiteMatterVol', 'rhCerebralWhiteMatterVol']],
  ['SubCortGrayVol'],
  ['TotalGrayVol'],
  ['SupraTentorialVol'],
  ['EstimatedTotalIntraCranialVol'],
];
// Shape and voxel size stay on one line each.
const TIMES = '\u00a0×\u00a0';

/** The sheet's wording, loaded with it rather than with the page; English by default. */
export const statisticsCopy = (lang: string): typeof words.en =>
  lang === 'fr' ? words.fr : words.en;

function nameOf(region: Region, lang: Language): string {
  const label = labelOf(region, lang);
  if (!label) throw new Error(`${region.id} has no name`);
  return label.name;
}

/** The sheet from the scan's own records: its regions (the manifest) and its statistics file. */
export function statisticsSheet({
  regions,
  statistics,
  atlas,
  lang,
}: {
  regions: readonly Region[];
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
  const meanThickness = (value: number | null) => (value === null ? '' : thick(value));

  const shown = regions.filter((region) => region.atlas === atlas && region.kind === 'cortex');
  const measured = regions.filter(
    (region) => region.kind === 'structure' && region.segmentation_volume_mm3 !== undefined,
  );
  // A subject folder's aseg structures at aseg.stats' tenth of a mm³; other structures' voxel counts.
  const corrected = statistics.partial_volumes;
  const volumeOf = (region: Region) => {
    if (region.mostly_csf) return cell('', copy.mostlyCsf);
    const volume = corrected?.[region.id];
    return cell(
      volume === undefined
        ? mm(region.segmentation_volume_mm3!, 'mm³')
        : withUnit(grouped(decimal(volume, 1, lang)), 'mm³', lang),
    );
  };
  // Each structure's volume by side, in the manifest's order.
  const tables = (structures: readonly Region[]) => {
    const volumes = new Map<string, Partial<Record<Region['hemisphere'], StatisticsCell>>>();
    for (const region of structures) {
      const name = nameOf(region, lang);
      const sides = volumes.get(name) ?? {};
      if (sides[region.hemisphere] !== undefined)
        throw new Error(`${name} has two ${region.hemisphere} volumes`);
      sides[region.hemisphere] = volumeOf(region);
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
          ...[left, right].map((volume) => volume ?? cell('')),
        ]),
      },
      midline: midline.length
        ? {
            columns: [copy.structure, copy.volume],
            rows: midline.map(([name, sides]) => [cell(name), sides.midline!]),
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
  const grayVolumes = statistics.gray_volumes ?? null;
  const surface = statistics.surface_measures;
  // FreeSurfer's curvature columns: of a subject folder alone (curvature.ts SCAN_SURFACE_COLUMNS).
  const curved =
    surface !== null && Object.values(surface).some((columns) => columns.MeanCurv !== undefined);
  // Under a region's name, its NumVert; under its pial area, the white surface's (SurfArea).
  const vertices = (region: Region) => {
    const count = surface?.[region.id]?.NumVert;
    return count === undefined ? undefined : copy.vertices(grouped(count));
  };
  const white = (region: Region) => {
    const area = surface?.[region.id]?.SurfArea;
    return area === undefined ? undefined : copy.whiteArea(mm(area, 'mm²'));
  };
  // Under the thickness of a region of a subject folder's own annotation: aparc.stats' ThickStd.
  const thickStd = (region: Region) => {
    const measured = thickness?.regions[region.id];
    return measured && statistics.folder_atlases?.includes(atlas)
      ? copy.thickStd(thick(measured[1]))
      : undefined;
  };
  // At the decimals aparc.stats prints.
  const curvature = (region: Region): StatisticsCell => {
    const columns = surface?.[region.id];
    if (columns?.MeanCurv === undefined) return cell('');
    return cell(
      withUnit(decimal(columns.MeanCurv, 3, lang), 'mm⁻¹', lang),
      copy.curvatureNote(
        withUnit(decimal(columns.GausCurv!, 3, lang), 'mm⁻²', lang),
        decimal(columns.FoldInd!, 0, lang),
        decimal(columns.CurvInd!, 1, lang),
      ),
    );
  };
  const measures = [
    copy.pialArea,
    ...(thickness ? [copy.thickness] : []),
    ...(grayVolumes ? [copy.volume] : []),
    ...(curved ? ['MeanCurv'] : []),
  ];
  const given = VOLUME_ROWS.filter(([measure]) => statistics.volumes[measure] !== undefined);
  const times: { label: string; value: string }[] = [];
  for (const stage of [
    'segmentation',
    'lesion',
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
  if (olderFolder(statistics)) cautions.push(copy.olderFolder(input.freesurfer ?? null));
  if (input.desikan_mapped) cautions.push(copy.desikanMapped);
  if (input.cortex_labels === false) cautions.push(copy.noCortexLabels);
  if (statistics.labels_at_edge) cautions.push(copy.labelsAtEdge);
  if (statistics.background_hidden) cautions.push(copy.backgroundHidden);
  if (statistics.csf_caudate) cautions.push(copy.csfCaudate);
  if (statistics.lesion) cautions.push(copy.lesionCaution(statistics.lesion.filled));

  return {
    volumes: given.length
      ? {
          columns: [copy.measure, copy.volume],
          rows: given.map(([measure, sides]) => {
            const [left, right] = (sides ?? []).map((side) => statistics.volumes[side]);
            return [
              cell(copy.volumeNames[measure], measure),
              cell(
                mm(statistics.volumes[measure]!, 'mm³'),
                left !== undefined && right !== undefined
                  ? copy.bySide(mm(left, 'mm³'), mm(right, 'mm³'))
                  : undefined,
              ),
            ];
          }),
        }
      : null,
    ...tables(measured.filter((region) => region.atlas === 'aseg')),
    structuresNote:
      corrected !== undefined && statistics.input.fastsurfer
        ? copy.fastsurferStructuresNote
        : subject
          ? copy.structuresNote(corrected !== undefined)
          : `${copy.structuresNote(false)} ${copy.structuresAgreement}`,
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
        ...(thickness ? [cell(meanThickness(thickness.hemispheres[s]))] : []),
      ]),
    },
    regions: surfaces && {
      title: copy.regions(atlasSwitchLabel(atlas, lang), shown.length),
      table: {
        columns: [copy.region, copy.side, ...measures],
        rows: shown.map((region) => {
          const name = nameOf(region, lang);
          // Measured on the medial wall, not on the area in the hippocampus beneath it.
          if (HIPPOCAMPAL_PROJECTIONS.has(region.id))
            return [cell(name), cell(side[region.hemisphere]), ...measures.map(() => cell(''))];
          return [
            cell(name, vertices(region)),
            cell(side[region.hemisphere]),
            cell(mm(region.surface_area_mm2!, 'mm²'), white(region)),
            // A region whose vertices all lie where the labels find no cortex has none.
            ...(thickness
              ? [
                  cell(
                    thickness.regions[region.id] ? thick(thickness.regions[region.id]![0]) : '',
                    thickStd(region),
                  ),
                ]
              : []),
            ...(grayVolumes
              ? [cell(region.id in grayVolumes ? mm(grayVolumes[region.id]!, 'mm³') : '')]
              : []),
            ...(curved ? [curvature(region)] : []),
          ];
        }),
      },
    },
    file: input.file,
    software: subject ? reconstructionSoftware(input) : null,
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
    lesion: statistics.lesion
      ? copy.lesionValue[statistics.lesion.from](statistics.lesion.file ?? '')
      : null,
    times,
    registration: registration && {
      columns: [copy.side, copy.distanceError, copy.folds],
      rows: SIDES.map((s) => [
        cell(side[s]),
        cell(percent(registration[s].distance_error_percent)),
        cell(grouped(registration[s].folds)),
      ]),
    },
    outsideTested: registration !== null && fitOutsideTested(registration),
    quality: qualitySection(statistics.quality, subject, lang),
    cautions,
  };
}

/** The quality measures as rows by hemisphere, each over the name of its FreeSurfer file or tool. */
function qualitySection(
  quality: ScanQuality,
  subject: boolean,
  lang: Language,
): NonNullable<StatisticsSheet['quality']> {
  const copy = statisticsCopy(lang);
  const names = copy.qualityNames;
  const side = t(lang, 'sides').capitalized;
  const contrast = measuredValue(quality.contrast);
  const cnr = measuredValue(quality.cnr);
  const euler = measuredValue(quality.euler);
  const defects = measuredValue(quality.defects);
  const snr = measuredValue(quality.wm_snr);
  const row = (name: keyof typeof names, source: string, values: Record<Side, string>) => [
    { text: names[name], note: source },
    ...SIDES.map((s) => ({ text: values[s] })),
  ];
  const each = (of: (s: Side) => string) => ({ left: of('left'), right: of('right') });
  const rows = [
    ...(contrast
      ? [
          row(
            'contrast',
            'pctsurfcon',
            each((s) => withUnit(decimal(contrast.hemispheres[s], 2, lang), '%', lang)),
          ),
        ]
      : []),
    ...(cnr
      ? [
          row(
            'grayWhite',
            'mri_cnr',
            each((s) => decimal(cnr[s].gray_white, 2, lang)),
          ),
          row(
            'grayCsf',
            'mri_cnr',
            each((s) => decimal(cnr[s].gray_csf, 2, lang)),
          ),
        ]
      : []),
    ...(euler
      ? [
          row(
            'euler',
            'orig.nofix',
            each((s) => decimal(euler[s], 0, lang)),
          ),
        ]
      : []),
    ...(defects
      ? [
          row(
            'defects',
            'defect_labels',
            each((s) => decimal(defects[s], 0, lang)),
          ),
        ]
      : []),
  ];
  // One sentence per reason, naming the measures it holds back.
  const reasons = new Map<string, string[]>();
  for (const measure of ['contrast', 'cnr', 'wm_snr', 'euler', 'defects'] as const) {
    if (measuredValue(quality[measure])) continue;
    const reason = quality[measure] as Absent;
    const text =
      'missing' in reason ? copy.qualityMissing(reason.missing) : copy.qualityAbsent[reason.absent];
    reasons.set(text, [...(reasons.get(text) ?? []), copy.qualityAbsentNames[measure]]);
  }
  return {
    table: rows.length ? { columns: [copy.measure, side.left, side.right], rows } : null,
    snr: snr && decimal(snr.snr, 2, lang),
    absent: [...reasons].map(([reason, measures]) => copy.qualityAbsentAs(measures, reason)),
    note: rows.length || snr ? copy.qualityNote(subject, contrast !== null) : null,
  };
}
