// mindsnap's labels and the reader's scan to the files of an anatomy, as the scan worker runs it.
import { readNifti, type NiftiImage } from '../user-map/nifti.ts';
import { buildAnatomy, GRID, meshArea, VOXEL_TO_SURFACE, type AtlasLayers } from './anatomy.ts';
import { ScanError } from './scan-error.ts';
import { resample, toBytes } from './conform.ts';
import { scanFiles, type ScanSources } from './files.ts';
import { MINDSNAP_CODES } from './mindsnap.ts';
import {
  voxelSizes,
  type RegistrationCheck,
  type ScanStatistics,
  type Side,
  type SurfaceAreas,
} from './statistics.ts';
import type { TopoFitSurfaces } from './topofit/surfaces.ts';

/** The reader's scan, read once: a single 3-D volume. */
export async function readScan(buffer: ArrayBuffer): Promise<NiftiImage> {
  const scan = await readNifti(buffer);
  if (scan.volumes.length !== 1) throw new ScanError('series');
  return scan;
}

/** mindsnap's classes as FreeSurfer codes, on a grid that must be FreeSurfer's conformed one. */
export async function readLabels(buffer: ArrayBuffer) {
  const labels = await readNifti(buffer);
  const linear = labels.voxelToWorld.slice(0, 3).map((row) => row.slice(0, 3));
  const conformed = VOXEL_TO_SURFACE.slice(0, 3).map((row) => row.slice(0, 3));
  if (
    labels.shape.join() !== GRID.join() ||
    linear.some((row, r) => row.some((value, c) => Math.abs(value - conformed[r]![c]!) > 1e-4))
  ) {
    throw new Error('mindsnap’s labels are not on the conformed 256³ 1 mm LIA grid');
  }
  const classes = labels.volumes[0]!;
  const codes = new Uint16Array(classes.length);
  for (let i = 0; i < classes.length; i++) {
    const code = MINDSNAP_CODES[classes[i]!];
    if (code === undefined) throw new Error(`mindsnap gave an unknown class ${classes[i]}`);
    codes[i] = code;
  }
  return { codes, voxelToWorld: labels.voxelToWorld };
}

/**
 * Brainchop centres its conformed grid on the scan with the qform where qform_code > sform_code; Planum
 * reads the sform, as nibabel does. Where the two centres part, the labels would not lie on the scan.
 */
export function checkPlacement(
  scan: Pick<NiftiImage, 'shape' | 'voxelToWorld'>,
  labels: number[][],
) {
  const centre = (affine: number[][], shape: readonly number[]) =>
    affine
      .slice(0, 3)
      .map((row) =>
        row.slice(0, 3).reduce((sum, value, axis) => sum + value * shape[axis]! * 0.5, row[3]!),
      );
  const [a, b] = [centre(scan.voxelToWorld, scan.shape), centre(labels, GRID)];
  if (Math.hypot(...a.map((value, axis) => value - b[axis]!)) > 0.1) {
    throw new ScanError('placement');
  }
}

export type ScanStage = 'reading' | 'segmenting' | 'fitting' | 'registering' | 'building';

export interface ScanProgress {
  stage: ScanStage;
  /** How far segmentation or registration has run, 0 to 1; null for the other stages. */
  fraction: number | null;
}

export type ScanCompanions = Pick<
  ScanSources,
  'appearance' | 'domains' | 'disorders' | 'segmentation'
> & {
  /** Reading and segmenting the scan, before this worker builds it. */
  segmentationSeconds: number;
  /** The default anatomy's entries and records of fsaverage's atlases. */
  atlasRecords: Omit<AtlasLayers, 'labels'>;
};

/**
 * Every file of the reader's anatomy: their scan resampled onto the labels' grid, meshed and described.
 * Where this browser has WebGPU its cortex is fitted by TopoFit, and where the registration tools are
 * served it carries fsaverage's atlases.
 */
export async function buildScanFiles(
  scan: NiftiImage,
  labelsFile: ArrayBuffer,
  { atlasRecords, segmentationSeconds, ...companions }: ScanCompanions,
  onProgress: (progress: ScanProgress) => void,
): Promise<Map<string, ArrayBuffer>> {
  const started = performance.now();
  const seconds = (since: number) => (performance.now() - since) / 1000;
  const { codes, voxelToWorld } = await readLabels(labelsFile);
  checkPlacement(scan, voxelToWorld);
  const values = resample(
    scan.volumes[0]!,
    { dims: scan.shape, voxelToWorld: scan.voxelToWorld },
    { dims: GRID, voxelToWorld },
  );
  const t1 = toBytes(values, (voxel) => codes[voxel] === 2 || codes[voxel] === 41);
  const fitting = performance.now();
  const webGpu = await hasWebGpu();
  if (webGpu) onProgress({ stage: 'fitting', fraction: null });
  const fitted = webGpu
    ? await (await import('./topofit/surfaces.ts')).fitSurfaces(t1, voxelToWorld)
    : undefined;
  const surfacesSeconds = fitted ? seconds(fitting) : null;
  const tools = import.meta.env.SCAN_TOOLS;
  let layers: AtlasLayers | undefined;
  let registration: Record<Side, RegistrationCheck> | null = null;
  let registrationSeconds: number | null = null;
  if (fitted && tools) {
    const registering = performance.now();
    const { registeredLayers } = await import('./register/register.ts');
    ({ layers, registration } = await registeredLayers(fitted, atlasRecords, tools, (fraction) =>
      onProgress({ stage: 'registering', fraction }),
    ));
    registrationSeconds = seconds(registering);
  }
  onProgress({ stage: 'building', fraction: null });
  return scanFiles({
    codes,
    t1,
    anatomy: buildAnatomy(codes, t1, fitted?.surfaces, layers),
    ...companions,
    segmentation: [
      companions.segmentation,
      fitted && 'cortical surfaces by TopoFit (FreeSurfer 8.2)',
      layers && 'cortical atlases read from fsaverage through FreeSurfer 8.2’s sphere registration',
    ]
      .filter(Boolean)
      .join('; '),
    statistics: (): ScanStatistics => ({
      schema_version: 1,
      input: { shape: [...scan.shape], voxel_mm: voxelSizes(scan.voxelToWorld) },
      seconds: {
        segmentation: segmentationSeconds,
        surfaces: surfacesSeconds,
        registration: registrationSeconds,
        building: seconds(started) - (surfacesSeconds ?? 0) - (registrationSeconds ?? 0),
      },
      surfaces: fitted ? surfaceAreas(fitted.surfaces) : null,
      registration,
    }),
  });
}

/** Each hemisphere's white and pial surface area; TopoFit's surfaces are in millimetres. */
export function surfaceAreas(surfaces: TopoFitSurfaces): Record<Side, SurfaceAreas> {
  const of = ({ white, pial, faces }: TopoFitSurfaces['lh']): SurfaceAreas => ({
    white_mm2: meshArea(white, faces),
    pial_mm2: meshArea(pial, faces),
    vertices: white.length / 3,
  });
  return { left: of(surfaces.lh), right: of(surfaces.rh) };
}

/** Whether this worker can run TopoFit: WebGPU with an adapter. Without it the cortex is meshed from the labels. */
async function hasWebGpu(): Promise<boolean> {
  const { gpu } = navigator as { gpu?: { requestAdapter(): Promise<unknown> } };
  return Boolean(gpu && (await gpu.requestAdapter()));
}
