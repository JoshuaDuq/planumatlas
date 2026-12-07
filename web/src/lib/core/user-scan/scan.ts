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
import type { FittedSurfaces, TopoFitSurfaces } from './topofit/surfaces.ts';
import { brainCentre, labelPlanes, surfaceOutlines, type ScanViewUpdate } from './view.ts';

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
  /** How far the stage has run, 0 to 1; null for a stage that says nothing until it ends. */
  fraction: number | null;
  /** Where the step now running ends, 0 to 1: the figure counts up with time from `fraction` toward it. */
  until?: number;
  /** The seconds that step is expected to take, where a like step was timed on this device. */
  expect?: number;
  /** The hemisphere TopoFit is fitting. */
  side?: Side;
}

/** The file as read: its name, voxels per axis and their size in millimetres. */
export type ScanInput = ScanStatistics['input'];

export const scanInput = (
  file: string,
  scan: Pick<NiftiImage, 'shape' | 'voxelToWorld'>,
): ScanInput => ({
  file,
  shape: [...scan.shape],
  voxel_mm: voxelSizes(scan.voxelToWorld),
});

/** What the scan worker tells the page as it builds: how far it is, what to draw, and a fit that failed. */
export interface BuildListener {
  onProgress: (progress: ScanProgress) => void;
  onView: (update: ScanViewUpdate) => void;
  /** TopoFit failed on this device; the cortex is meshed from the labels instead. */
  onFitFailed: () => void;
}

/** How far through the fitting stage each step ends: fetching and aligning, then a hemisphere each. */
// A hemisphere's fit against the alignment before it, both on the same GPU: 16 to 22 s against 7 to
// 8 s on an integrated AMD GPU, 2.3 to 2.7 times, and 3.1 to 3.4 s against 1.2 to 1.3 s on an Apple
// M5, 2.4 to 2.7 times. The left hemisphere is expected to take this many times the alignment, and
// the right as long as the left took.
const HEMISPHERE_PER_ALIGNMENT = 2.5;
// Where each step of the fit ends, 0 to 1, in those proportions: the alignment, then each hemisphere.
const FIT_STEPS = {
  align: 1 / (1 + 2 * HEMISPHERE_PER_ALIGNMENT),
  lh: (1 + HEMISPHERE_PER_ALIGNMENT) / (1 + 2 * HEMISPHERE_PER_ALIGNMENT),
  rh: 1,
} as const;
// The alignment against the reading and segmentation before it: 7 to 8 s against 8 to 10 s on the
// AMD GPU, 1.2 to 1.3 s against about 1.6 s on the M5. Where the alignment is quicker than this expects, the figure steps forward as it ends.
const ALIGNMENT_PER_SEGMENTATION = 0.8;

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
 * served it carries fsaverage's atlases. A fit that fails on this device is reported (`onFitFailed`,
 * the statistics' `cortex`) and the cortex is meshed from the labels, as it is without WebGPU.
 */
export async function buildScanFiles(
  file: string,
  scan: NiftiImage,
  labelsFile: ArrayBuffer,
  { atlasRecords, segmentationSeconds, ...companions }: ScanCompanions,
  { onProgress, onView, onFitFailed }: BuildListener,
  fits: boolean,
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
  if (!codes.some((code) => code === 2 || code === 41)) {
    // No cerebral white matter was labelled: not a T1-weighted scan of a head.
    throw new ScanError('input');
  }
  const t1 = toBytes(values, (voxel) => codes[voxel] === 2 || codes[voxel] === 41);
  const centre = brainCentre(codes);
  onView(labelPlanes(t1, codes, centre));
  const fitting = performance.now();
  let fitted: FittedSurfaces | undefined;
  let cortex: ScanStatistics['cortex'] = fits ? 'fitted' : 'no-webgpu';
  if (fits) {
    onProgress({
      stage: 'fitting',
      fraction: 0,
      until: FIT_STEPS.align,
      expect: segmentationSeconds * ALIGNMENT_PER_SEGMENTATION,
    });
    const { fitSurfaces, loadTopoFit } = await import('./topofit/surfaces.ts');
    // Weights that cannot be fetched stop the scan; only a fit that fails on this device falls back.
    await loadTopoFit().catch((cause: unknown) => {
      throw new ScanError('download', { cause });
    });
    // When the step now running began: the alignment, then each hemisphere.
    let began = performance.now();
    try {
      fitted = await fitSurfaces(t1, voxelToWorld, {
        onFitting: (hemi) => {
          const took = seconds(began);
          began = performance.now();
          onProgress({
            stage: 'fitting',
            fraction: hemi === 'lh' ? FIT_STEPS.align : FIT_STEPS.lh,
            until: FIT_STEPS[hemi],
            expect: hemi === 'lh' ? took * HEMISPHERE_PER_ALIGNMENT : took,
            side: hemi === 'lh' ? 'left' : 'right',
          });
        },
        onFitted: (hemi, surfaces) =>
          onView(surfaceOutlines(hemi === 'lh' ? 'left' : 'right', surfaces, centre)),
      });
    } catch (error) {
      // The GPU device can be lost under TopoFit on integrated graphics; the labels still mesh.
      console.error(error);
      cortex = 'fit-failed';
      onFitFailed();
    }
  }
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
  const building = performance.now();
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
      input: scanInput(file, scan),
      cortex,
      seconds: {
        segmentation: segmentationSeconds,
        surfaces: surfacesSeconds,
        registration: registrationSeconds,
        // Conforming the scan before the fit, and meshing and writing after it; a fit that failed is not counted.
        building: seconds(building) + (fitting - started) / 1000,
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
export async function hasWebGpu(): Promise<boolean> {
  const { gpu } = navigator as { gpu?: { requestAdapter(): Promise<unknown> } };
  return Boolean(gpu && (await gpu.requestAdapter()));
}
