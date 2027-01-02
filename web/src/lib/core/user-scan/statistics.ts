// What the Statistics sheet shows of the reader's scan beside its manifest's regions: the input, the
// time each stage took, its cortical surfaces' areas and the registration's own checks.
import type { Region } from '../../types/index.ts';
import { HIPPOCAMPAL_PROJECTIONS } from '../catalog/hippocampal-projection.ts';
import { csvCell } from '../csv.ts';
import { SURFACE_COLUMNS, type SurfaceColumn } from './curvature.ts';
import type { Measured, ScanQuality } from './quality.ts';
import reference from './statistics-reference.json';
import { BRAIN_VOLUMES, type BrainVolume } from './volumes.ts';

export const STATISTICS_FILE = 'statistics.json';
/** A fitted scan's thickness at every vertex of its surfaces, float32 mm, left then right. */
export const VERTEX_THICKNESS_FILE = 'vertex-thickness.bin';
/** A scan's sulcal depth at every vertex of its surfaces, float32 mm, left then right. */
export const VERTEX_SULC_FILE = 'vertex-sulc.bin';
/** A fitted scan's label of `atlas` at every vertex of its surfaces, int16, left then right. */
export const vertexLabelsFile = (atlas: string): string => `vertex-labels-${atlas}.bin`;

export type Side = 'left' | 'right';

export interface SurfaceAreas {
  white_mm2: number;
  pial_mm2: number;
  vertices: number;
}

/**
 * One hemisphere's registration checks: mris_sphere's final distance error, and the folds left on
 * the remeshed surface's sphere.reg, before it is carried to the fitted vertices.
 */
export interface RegistrationCheck {
  distance_error_percent: number;
  folds: number;
}

/** The lesion the reader accepted (lesion/). */
export interface LesionRecord {
  /** SynthStroke's suggestion, or the reader's own mask `file`. */
  from: 'suggestion' | 'file';
  file?: string;
  volumes_mm3: Record<Side, number>;
  /**
   * Whether the lesion was filled with the other hemisphere's tissue before the brain was labelled
   * and the cortex fitted, and the share of that tissue that lies in the lesion itself.
   */
  filled: boolean;
  mirrored_in_lesion: number;
}

export interface ScanStatistics {
  schema_version: 1;
  /**
   * The file as read: its name, voxels per axis and their size in millimetres. Of a FreeSurfer
   * subject, the FreeSurfer version its scripts/build-stamp.txt names, null where it names none, and
   * of one FastSurfer wrote, `fastsurfer`: its stats files are FastSurfer's.
   */
  input: {
    file: string;
    shape: number[];
    voxel_mm: number[];
    freesurfer?: string | null;
    fastsurfer?: true;
    /** Both aparc annotations match FastSurfer's DKT mappings. */
    desikan_mapped?: true;
    /** Both cortex labels were available for hemispheric MeanThickness. */
    cortex_labels?: boolean;
  };
  /**
   * The median intensity of the cerebral white matter over that of the cerebral cortex, on MindSnap's
   * labels (scan.ts `whiteToCortex`). White matter is the brighter of the two on a T1-weighted scan.
   */
  white_to_cortex: number;
  /**
   * Of a scan segmented here: whether mindsnap's labels reach or nearly reach the edge of its field of view
   * (scan.ts `labelsAtEdge`), and of its archive as its provenance's cautions say. Absent of a
   * FreeSurfer subject.
   */
  labels_at_edge?: boolean;
  /**
   * Of a scan segmented here: its values are offset from 0 and some of its voxels hold none, or many exactly 0, so the
   * background its intensities are scaled from may be the dimmest tissue (conform.ts `scanBytes`).
   * Of its archive, as its provenance's cautions say.
   */
  background_hidden?: true;
  /** Of a scan segmented here: a caudate's label lies mostly in CSF, so its volume is not given (scan.ts `csfCaudates`). */
  csf_caudate?: true;
  /**
   * How the cortex was made: `fitted` by TopoFit, or meshed from the labels because this browser has
   * no WebGPU (`no-webgpu`), because the reader loaded no FreeSurfer licence (`no-licence`) or because
   * the fit failed on this device (`fit-failed`); or read from a FreeSurfer subject's folder
   * (`subject`), whose labels are then recon-all's and not MindSnap's.
   */
  cortex: 'fitted' | 'no-webgpu' | 'no-licence' | 'fit-failed' | 'subject';
  /** Wall time of each stage; null for a stage that did not run. */
  seconds: {
    segmentation: number | null;
    surfaces: number | null;
    registration: number | null;
    building: number;
    /** Outlining, filling and labelling again around a lesion, without the reader's own time. */
    lesion?: number;
    /** CerebNet's cerebellar lobules, labelled and meshed once the scan opened; absent before they ran. */
    lobules?: number | null;
  };
  /** Without the triangles a lesion takes. */
  surfaces: Record<Side, SurfaceAreas> | null;
  /** Of a scan whose reader accepted a lesion's outline. */
  lesion?: LesionRecord;
  /**
   * On surfaces: the share of each hemisphere's pial area without a Desikan-Killiany parcel. Of a
   * scan it is measured on the segmentation's labels and kept through the registration; of a
   * FreeSurfer subject it is its annotation's (`unparcelledShare`).
   */
  unparcelled: Record<Side, number> | null;
  /**
   * Where the cortex was fitted: each hemisphere's mean thickness, and each cortical region's mean
   * and standard deviation by region id, mm (thickness.ts). A hemisphere's mean is over its vertices
   * above 0; of a subject folder with ?h.cortex.label it is aparc.stats' MeanThickness
   * (`cortexMeanThickness`).
   */
  thickness: {
    /** Null where the lesion leaves no vertex measured. */
    hemispheres: Record<Side, number | null>;
    regions: Record<string, [mean: number, sd: number]>;
  } | null;
  registration: Record<Side, RegistrationCheck> | null;
  /** Of a FreeSurfer subject: the atlases its folder gave as annotations. The others are fsaverage's. */
  folder_atlases?: string[];
  /**
   * The global volumes of FreeSurfer's aseg.stats, mm³, by its names (volumes.ts): of a scan only
   * those that agreed with FreeSurfer on the test heads.
   */
  volumes: Partial<Record<BrainVolume, number>>;
  /**
   * Of a FreeSurfer subject with mri/aseg.mgz and mri/norm.mgz: each aseg structure's volume corrected
   * for partial volume as FreeSurfer 8.2's mri_segstats --pv gives aseg.stats' Volume_mm3, to its
   * tenth of a mm³, by region id (volumes.ts `structureVolumes`). A FastSurfer folder's own aseg.stats
   * is segstats.py's, which differs. Absent where a structure's volume is its voxel count, the
   * manifest's `segmentation_volume_mm3`.
   */
  partial_volumes?: Record<string, number>;
  /** Each cortical region's grey-matter volume where its thickness is measured, mm³ (GrayVol), by region id. */
  gray_volumes?: Record<string, number> | null;
  /** FreeSurfer's quality measures (quality.ts). */
  quality: ScanQuality;
  /**
   * Each cortical region's columns of aparc.stats on the white surface, by region id (curvature.ts): of
   * a scan only those that agreed with FreeSurfer on the test heads; null without surfaces.
   */
  surface_measures: Record<string, Partial<Record<SurfaceColumn, number>>> | null;
}

/** A quality measure's value; null where it is absent, its reason then in the measure. */
export const measuredValue = <T extends object>(measure: Measured<T>): T | null =>
  'absent' in measure || 'missing' in measure ? null : (measure as T);

// Two runs of one scan differ by up to 0.11 points of distance error (bert's right hemisphere, 19.99
// and 20.1), so a test scan run again would pass its own highest. The margin is five times that.
export const DISTANCE_ERROR_MARGIN = 0.5;

/**
 * Whether either hemisphere's registration went past the test scans: a distance error more than
 * `DISTANCE_ERROR_MARGIN` points above their highest, or more folds than they left.
 */
export function fitOutsideTested(registration: Record<Side, RegistrationCheck>): boolean {
  const { distance_error_percent, folds } = reference.registration;
  return (['left', 'right'] as const).some(
    (side) =>
      registration[side].distance_error_percent >
        Math.max(...distance_error_percent[side]) + DISTANCE_ERROR_MARGIN ||
      registration[side].folds > Math.max(...folds[side]),
  );
}

/**
 * The share of each hemisphere's pial area that the listed Desikan-Killiany regions leave without a
 * parcel: of a FreeSurfer subject, its annotation's medial wall. A scan records its own share
 * (anatomy.ts `unparcelled`), since its regions are fsaverage's once it is registered.
 */
export function unparcelledShare(
  regions: readonly Region[],
  surfaces: Record<Side, SurfaceAreas>,
): Record<Side, number> {
  const share = (side: Side) =>
    regions
      .filter((r) => r.atlas === 'desikan' && r.kind === 'non-region' && r.hemisphere === side)
      .reduce((sum, region) => sum + (region.surface_area_mm2 ?? 0), 0) / surfaces[side].pial_mm2;
  return { left: share('left'), right: share('right') };
}

/** Above this share, in either hemisphere, the surface and the labels are said to disagree. Not derived. */
export const UNPARCELLED_LIMIT = 0.15;

/** The hemispheres whose share is over the limit, at the sheet's one decimal of a percent. */
export function disagreeingSides(share: Record<Side, number>): Side[] {
  return (['left', 'right'] as const).filter(
    (side) => Math.round(share[side] * 1000) > UNPARCELLED_LIMIT * 1000,
  );
}

/**
 * Whether a FreeSurfer subject's folder names no FreeSurfer 8 or later in its build stamp. Planum
 * measures every folder as FreeSurfer 8.2 does, which on FreeSurfer 5.2's bert put the cortical
 * volumes up to 1.6% and the curvature columns up to 100% from the folder's own stats files
 * (docs/features/your-scan.md › Earlier FreeSurfer versions).
 */
export const olderFolder = ({ cortex, input }: Pick<ScanStatistics, 'cortex' | 'input'>): boolean =>
  cortex === 'subject' && !(Number(input.freesurfer?.split('.')[0]) >= 8);

/** A FastSurfer run can also contain a FreeSurfer build stamp. */
export function reconstructionSoftware({ fastsurfer, freesurfer }: ScanStatistics['input']) {
  if (fastsurfer) return 'FastSurfer';
  return freesurfer ? `FreeSurfer ${freesurfer}` : null;
}

/**
 * The white-to-cortex ratio below which a scan is said not to look T1-weighted. Set before the ratio
 * was measured on any file (docs/features/your-scan.md › Contrast).
 */
export const T1_CONTRAST_LIMIT = 1.15;

/** Whether the sheet cautions about the contrast, at its two decimals. */
export const weakT1Contrast = (whiteToCortex: number): boolean =>
  Math.round(whiteToCortex * 100) < T1_CONTRAST_LIMIT * 100;

/** The voxel side above which a scan is said to be coarse, mm. Both models were made for 1 mm voxels. Not derived. */
export const COARSE_VOXEL_MM = 1.5;

/** Whether a voxel side is over the bound, at the sheet's two decimals. */
export const coarseVoxels = (voxel_mm: readonly number[]): boolean =>
  Math.round(Math.max(...voxel_mm) * 100) > COARSE_VOXEL_MM * 100;

/** Each axis's voxel size, mm: the lengths of the voxel-to-world matrix's columns. */
export function voxelSizes(voxelToWorld: readonly (readonly number[])[]): number[] {
  return [0, 1, 2].map((c) => Math.hypot(...[0, 1, 2].map((r) => voxelToWorld[r]![c]!)));
}

/**
 * aparc.stats' MeanThickness as mris_anatomical_stats -cortex gives it (FreeSurfer v8.2.0): over the
 * vertices of a label file such as ?h.cortex.label, each once, whose annotation value is above 0, the
 * thickness summed in single precision in vertex order and divided by their count, to the six
 * significant digits it prints (%g).
 */
export function cortexMeanThickness(
  label: string,
  annotation: Int32Array,
  thickness: Float32Array,
): number {
  if (annotation.length !== thickness.length)
    throw new Error('The annotation and thickness have different numbers of vertices');
  const [, count, ...rows] = label.trimEnd().split('\n');
  if (Number(count) !== rows.length) throw new Error('The label file’s count is not its rows’');
  const marked = new Uint8Array(thickness.length);
  for (const row of rows) {
    const vertex = Number(row.match(/\S+/)?.[0]);
    if (!Number.isInteger(vertex) || vertex < 0 || vertex >= marked.length)
      throw new Error(`${row} names no vertex of the surface`);
    marked[vertex] = 1;
  }
  let sum = 0;
  let counted = 0;
  for (let vertex = 0; vertex < marked.length; vertex++) {
    if (!marked[vertex] || annotation[vertex]! <= 0) continue;
    sum = Math.fround(sum + thickness[vertex]!);
    counted++;
  }
  if (!counted) throw new Error('No vertex of the label carries an annotation');
  return +Math.fround(sum / counted).toPrecision(6);
}

/** Triangles of a sphere centred on the origin that face inward, for faces wound outward. */
export function countFolds(vertices: Float32Array, faces: Uint32Array): number {
  let folds = 0;
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [faces[f]! * 3, faces[f + 1]! * 3, faces[f + 2]! * 3];
    const u = [0, 1, 2].map((i) => vertices[b + i]! - vertices[a + i]!);
    const v = [0, 1, 2].map((i) => vertices[c + i]! - vertices[a + i]!);
    const normal = [
      u[1]! * v[2]! - u[2]! * v[1]!,
      u[2]! * v[0]! - u[0]! * v[2]!,
      u[0]! * v[1]! - u[1]! * v[0]!,
    ];
    const centre = [0, 1, 2].map((i) => vertices[a + i]! + vertices[b + i]! + vertices[c + i]!);
    if (normal[0]! * centre[0]! + normal[1]! * centre[1]! + normal[2]! * centre[2]! < 0) folds++;
  }
  return folds;
}

/** The scan's file name without its NIfTI or MGH extension, as a name a saved file can start with. */
export function scanStem(file: string): string {
  const stem = file
    .replace(/\.(nii(\.gz)?|mgz|mgh(\.gz)?)$/i, '')
    .replace(/[^\p{L}\p{N}._-]+/gu, '_');
  return stem || 'scan';
}

/**
 * The CSV's file name: the scan's own without its extension, so that the sheets of several scans
 * stay apart once saved.
 */
export function statisticsCsvName(file: string): string {
  return `${scanStem(file)}-planum-statistics.csv`;
}

/**
 * The CSV's measure of a structure's volume corrected for partial volume: aseg.stats' Volume_mm3,
 * or of a FastSurfer folder, whose aseg.stats segstats.py wrote, mri_segstats' on its files.
 */
export const correctedVolumeMeasure = ({ input }: Pick<ScanStatistics, 'input'>): string =>
  input.fastsurfer ? 'mri_segstats Volume_mm3' : 'Volume_mm3';

/**
 * Every measurement as CSV: each structure's volume (its voxel count) and, of a subject folder, its
 * volume corrected for partial volume (`correctedVolumeMeasure`), the white-to-cortex ratio, then
 * where TopoFit fitted the cortex each hemisphere's surfaces, the share of its pial area without a
 * parcel, its mean thickness and each atlas region's pial area and thickness; then the global
 * volumes by FreeSurfer's names, each region's GrayVol and its other columns of aparc.stats, then
 * the quality measures. Each row names the scan's file, so the sheets of several scans can be put
 * together and still be told apart.
 */
export function statisticsCsv(listed: readonly Region[], statistics: ScanStatistics): string {
  // Those areas' measurements are of the medial wall above the hippocampus, not of the area.
  const regions = listed.filter(({ id }) => !HIPPOCAMPAL_PROJECTIONS.has(id));
  const rows: (string | number)[][] = [
    [
      'scan',
      'measure',
      'atlas',
      'hemisphere',
      'region',
      'source_name',
      'source_code',
      'value',
      'unit',
    ],
  ];
  const measured: (string | number)[][] = [];
  // A region's row names it as its atlas's own files do, to join it with their tables.
  const of = (measure: string, region: Region, value: number, unit: string) =>
    measured.push([
      measure,
      region.atlas ?? '',
      region.hemisphere,
      region.label,
      region.source_name ?? '',
      region.source_label_id ?? '',
      value,
      unit,
    ]);
  const whole = (
    measure: string,
    atlas: string,
    side: string,
    value: number,
    unit: string,
    source = '',
  ) => measured.push([measure, atlas, side, '', source, '', value, unit]);
  for (const region of regions) {
    if (region.kind === 'structure' && region.segmentation_volume_mm3 !== undefined) {
      if (region.mostly_csf) continue;
      of('volume', region, region.segmentation_volume_mm3, 'mm3');
      const corrected = statistics.partial_volumes?.[region.id];
      if (corrected !== undefined) of(correctedVolumeMeasure(statistics), region, corrected, 'mm3');
    }
  }
  whole('white matter to cortex intensity', '', '', statistics.white_to_cortex, 'ratio');
  for (const [side, areas] of Object.entries(statistics.surfaces ?? {})) {
    whole('white surface area', '', side, +areas.white_mm2.toFixed(2), 'mm2');
    whole('pial surface area', '', side, +areas.pial_mm2.toFixed(2), 'mm2');
  }
  for (const [side, share] of Object.entries(statistics.unparcelled ?? {})) {
    whole('pial surface without a parcel', 'desikan', side, +(share * 100).toFixed(2), '%');
  }
  for (const [side, mean] of Object.entries(statistics.thickness?.hemispheres ?? {})) {
    const source = statistics.input.cortex_labels === false ? 'positive thickness vertices' : '';
    if (mean !== null) whole('mean cortical thickness', '', side, mean, 'mm', source);
  }
  for (const region of statistics.surfaces ? regions : []) {
    if (region.kind === 'cortex' && region.surface_area_mm2 !== undefined) {
      of('pial surface area', region, +region.surface_area_mm2.toFixed(2), 'mm2');
      const thickness = statistics.thickness?.regions[region.id];
      if (thickness) {
        of('cortical thickness, mean', region, thickness[0], 'mm');
        of('cortical thickness, SD', region, thickness[1], 'mm');
      }
    }
  }
  for (const measure of BRAIN_VOLUMES) {
    const value = statistics.volumes[measure];
    if (value === undefined) continue;
    const side = measure.startsWith('lh') ? 'left' : measure.startsWith('rh') ? 'right' : '';
    whole(measure, '', side, +value.toFixed(2), 'mm3');
  }
  for (const region of regions) {
    const volume = statistics.gray_volumes?.[region.id];
    if (volume !== undefined) of('GrayVol', region, +volume.toFixed(2), 'mm3');
  }
  for (const region of regions) {
    const columns = statistics.surface_measures?.[region.id] ?? {};
    for (const [column, { unit }] of Object.entries(SURFACE_COLUMNS)) {
      const value = columns[column as SurfaceColumn];
      if (value !== undefined) of(column, region, value, unit);
    }
  }
  qualityRows(statistics.quality, regions, of, whole);
  for (const row of measured) rows.push([statistics.input.file, ...row]);
  return rows.map((row) => row.map(csvCell).join(',')).join('\n') + '\n';
}

/**
 * The quality measures' rows under the names of FreeSurfer's files and tools, at the decimals they
 * print: ?h.w-g.pct.stats, mri_cnr's log, wm-anat-snr's sum file. An absent measure has no row.
 */
function qualityRows(
  quality: ScanQuality,
  regions: readonly Region[],
  of: (measure: string, region: Region, value: number, unit: string) => void,
  whole: (measure: string, atlas: string, side: string, value: number, unit: string) => void,
) {
  const contrast = measuredValue(quality.contrast);
  for (const [side, mean] of Object.entries(contrast?.hemispheres ?? {})) {
    whole('w-g.pct Mean', 'desikan', side, +mean.toFixed(4), '%');
  }
  for (const region of contrast ? regions : []) {
    const row = contrast!.regions[region.id];
    if (!row) continue;
    of('w-g.pct Mean', region, +row[0].toFixed(4), '%');
    of('w-g.pct StdDev', region, +row[1].toFixed(4), '%');
  }
  for (const [side, cnr] of Object.entries(measuredValue(quality.cnr) ?? {})) {
    whole('mri_cnr gray/white CNR', '', side, +cnr.gray_white.toFixed(6), 'ratio');
    whole('mri_cnr gray/csf CNR', '', side, +cnr.gray_csf.toFixed(6), 'ratio');
  }
  const snr = measuredValue(quality.wm_snr);
  if (snr) whole('wm-anat-snr SNR', '', '', +snr.snr.toFixed(4), 'ratio');
  for (const [side, euler] of Object.entries(measuredValue(quality.euler) ?? {})) {
    whole('orig.nofix Euler number', '', side, euler, 'unitless');
  }
  for (const [side, defects] of Object.entries(measuredValue(quality.defects) ?? {})) {
    whole('orig.nofix defects', '', side, defects, 'count');
  }
}
