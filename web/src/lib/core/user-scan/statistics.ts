// What the Statistics sheet shows of the reader's scan beside its manifest's regions: the input, the
// time each stage took, its cortical surfaces' areas and the registration's own checks.
import type { Region } from '../../types/index.ts';
import reference from './statistics-reference.json';

export const STATISTICS_FILE = 'statistics.json';

export type Side = 'left' | 'right';

export interface SurfaceAreas {
  white_mm2: number;
  pial_mm2: number;
  vertices: number;
}

/** One hemisphere's registration checks: mris_sphere's final distance error, folds left on sphere.reg. */
export interface RegistrationCheck {
  distance_error_percent: number;
  folds: number;
}

export interface ScanStatistics {
  schema_version: 1;
  /** The file as read: its name, voxels per axis and their size in millimetres. */
  input: { file: string; shape: number[]; voxel_mm: number[] };
  /**
   * How the cortex was made: `fitted` by TopoFit, or meshed from the labels because this browser has
   * no WebGPU (`no-webgpu`) or because the fit failed on this device (`fit-failed`).
   */
  cortex: 'fitted' | 'no-webgpu' | 'fit-failed';
  /** Wall time of each stage; null for a stage that did not run. */
  seconds: {
    segmentation: number;
    surfaces: number | null;
    registration: number | null;
    building: number;
  };
  surfaces: Record<Side, SurfaceAreas> | null;
  registration: Record<Side, RegistrationCheck> | null;
}

export interface TestedAgreement {
  /** Median Dice on each test scan. */
  route: number[];
  fastsurfer: number[];
  /** Whether the atlas passed G2 of the second-subject gate on both of its subjects. */
  passed: boolean;
}

/** An atlas the second-subject gate failed, with the test scans' Dice; null for one that passed or was not tested. */
export function lowerAgreement(atlas: string): TestedAgreement | null {
  const tested = (reference.agreement as Record<string, TestedAgreement | undefined>)[atlas];
  return tested && !tested.passed ? tested : null;
}

/**
 * Whether either hemisphere's registration went past the test scans: a distance error above their
 * highest at the sheet's one decimal, or more folds than they left.
 */
export function fitOutsideTested(registration: Record<Side, RegistrationCheck>): boolean {
  const tenths = (value: number) => Math.round(value * 10);
  const { distance_error_percent, folds } = reference.registration;
  return (['left', 'right'] as const).some(
    (side) =>
      tenths(registration[side].distance_error_percent) >
        tenths(Math.max(...distance_error_percent[side])) ||
      registration[side].folds > Math.max(...folds[side]),
  );
}

/** Each axis's voxel size, mm: the lengths of the voxel-to-world matrix's columns. */
export function voxelSizes(voxelToWorld: readonly (readonly number[])[]): number[] {
  return [0, 1, 2].map((c) => Math.hypot(...[0, 1, 2].map((r) => voxelToWorld[r]![c]!)));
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

/**
 * The CSV's file name: the scan's own without its NIfTI or MGH extension, so that the sheets of
 * several scans stay apart once saved.
 */
export function statisticsCsvName(file: string): string {
  const stem = file
    .replace(/\.(nii(\.gz)?|mgz|mgh(\.gz)?)$/i, '')
    .replace(/[^\p{L}\p{N}._-]+/gu, '_');
  return `${stem || 'scan'}-planum-statistics.csv`;
}

const field = (value: string | number) =>
  typeof value === 'string' && /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

/**
 * Every measurement as CSV: each structure's volume, then where TopoFit fitted the cortex each
 * hemisphere's surfaces and each atlas region's pial area. Each row names the scan's file, so the
 * sheets of several scans can be put together and still be told apart.
 */
export function statisticsCsv(regions: readonly Region[], statistics: ScanStatistics): string {
  const rows: (string | number)[][] = [
    ['scan', 'measure', 'atlas', 'hemisphere', 'region', 'value', 'unit'],
  ];
  const measured: (string | number)[][] = [];
  for (const region of regions) {
    if (region.kind === 'structure' && region.segmentation_volume_mm3 !== undefined) {
      const { atlas = '', hemisphere, label, segmentation_volume_mm3: volume } = region;
      measured.push(['volume', atlas, hemisphere, label, volume, 'mm3']);
    }
  }
  for (const [side, areas] of Object.entries(statistics.surfaces ?? {})) {
    measured.push(['white surface area', '', side, '', +areas.white_mm2.toFixed(2), 'mm2']);
    measured.push(['pial surface area', '', side, '', +areas.pial_mm2.toFixed(2), 'mm2']);
  }
  for (const region of statistics.surfaces ? regions : []) {
    if (region.kind === 'cortex' && region.surface_area_mm2 !== undefined) {
      const { atlas = '', hemisphere, label, surface_area_mm2: area } = region;
      measured.push(['pial surface area', atlas, hemisphere, label, +area.toFixed(2), 'mm2']);
    }
  }
  for (const row of measured) rows.push([statistics.input.file, ...row]);
  return rows.map((row) => row.map(field).join(',')).join('\n') + '\n';
}
