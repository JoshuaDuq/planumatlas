// mindsnap's labels and the reader's scan to the files of an anatomy, as the scan worker runs it.
import { readNifti, type NiftiImage } from '../user-map/nifti.ts';
import { placedTwice } from './placed-twice.ts';
import {
  buildAnatomy,
  GRID,
  meshArea,
  scanCortices,
  shadedAnatomy,
  VOXEL_TO_SURFACE,
  type AtlasRecords,
} from './anatomy.ts';
import { RegistrationError, ScanError, scanChunk, type RegistrationFailure } from './scan-error.ts';
import { sameGrid, scanBytes, targetToSource } from './conform.ts';
import { scanFiles, scanVolume, wholeFiles, type ScanSources } from './files.ts';
import { withLesion, type MidPlane } from './lesion/fill.ts';
import type { LesionOrigin } from './lesion/review.ts';
import { isCortex, LESION_CODES, MINDSNAP_CODES } from './mindsnap.ts';
import { occlusionOf } from './occlusion.ts';
import { contrastFiles, scanContrast, scanQuality } from './quality.ts';
import {
  voxelSizes,
  type LesionRecord,
  type ScanStatistics,
  type Side,
  type SurfaceAreas,
} from './statistics.ts';
import { BROWSER_LOBULES, lobuleLevel, type SubregionLevel } from './subregions.ts';
import type { LobuleRefusal } from './cerebnet/lobules.ts';
import type { LobuleInput } from './cerebnet/worker.ts';
import { networkWorker } from './network-worker.ts';
import type { Grid } from './conform.ts';
import type { Dims } from './mesh.ts';
import type { TopoFitSurfaces } from './topofit/surfaces.ts';
import { brainCentre, labelPlanes, surfaceOutlines, type ScanViewUpdate } from './view.ts';
import { scanVolumes } from './volumes.ts';

/**
 * The reader's scan, read once: a single 3-D volume. Brainchop places it with a qform coded above
 * the sform; one that puts a corner of the volume elsewhere than the sform does is refused, since
 * the labels would not lie on the scan Planum reads. Brainchop does not convert spatial units, so a
 * grid not in millimetres is refused.
 */
export async function readScan(buffer: ArrayBuffer): Promise<NiftiImage> {
  const scan = await readNifti(buffer, 'millimetres');
  if (scan.volumes.length !== 1) throw new ScanError('series');
  if (scan.shape.includes(1)) throw new ScanError('input');
  // NIfTI-1's statistical intents, LABEL and NEURONAME describe maps, not T1 intensities.
  const { intent } = scan;
  if ((intent >= 2 && intent <= 24) || intent === 1002 || intent === 1003)
    throw new ScanError('mapIntent');
  if (await placedTwice(buffer, scan)) throw new ScanError('placement');
  return scan;
}

/** Whether a volume lies on FreeSurfer's conformed grid: 256³ voxels of 1 mm, LIA. */
export function isConformed({ shape, voxelToWorld }: Pick<NiftiImage, 'shape' | 'voxelToWorld'>) {
  const linear = voxelToWorld.slice(0, 3).map((row) => row.slice(0, 3));
  const conformed = VOXEL_TO_SURFACE.slice(0, 3).map((row) => row.slice(0, 3));
  return (
    shape.join() === GRID.join() &&
    linear.every((row, r) => row.every((value, c) => Math.abs(value - conformed[r]![c]!) <= 1e-4))
  );
}

/** mindsnap's classes as FreeSurfer codes, on a grid that must be FreeSurfer's conformed one. */
export async function readLabels(buffer: ArrayBuffer) {
  const labels = await readNifti(buffer);
  if (!isConformed(labels)) {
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

/** mindsnap's classes without the background. */
const CLASSES = MINDSNAP_CODES.filter(Boolean);

/**
 * Stops labels an anatomy cannot be built from (`input`): they must hold cerebral white matter and
 * cortex in each hemisphere, and at least half of mindsnap's classes. A volume that is not a head
 * leaves most classes out. The model labels whatever it is shown, so this is no test of contrast
 * (`whiteToCortex` measures that).
 */
export function checkLabels(codes: Uint16Array): void {
  const seen = new Uint8Array(1 + Math.max(...CLASSES));
  for (let i = 0; i < codes.length; i++) seen[codes[i]!] = 1;
  const labelled = CLASSES.filter((code) => seen[code]);
  const hemispheres = [
    [2, 1000],
    [41, 2000],
  ].every(
    ([white, cortex]) =>
      seen[white!] && labelled.some((code) => code > cortex! && code < cortex! + 1000),
  );
  if (!hemispheres || labelled.length * 2 < CLASSES.length) throw new ScanError('input');
}

/** How near a side of the grid the scan continues past a label counts as cut, in mm: MindSnap's end short of it. */
const CUT_MM = 10;

/**
 * Whether mindsnap's labels reach the edge of the scan's field of view: a labelled voxel of the
 * conformed grid lies on or beside one whose centre the scan does not cover, beyond its first or last
 * voxel on an axis or beyond the grid, or within `CUT_MM` of a side the scan continues past. This can
 * indicate incomplete coverage.
 */
export function labelsAtEdge(codes: Uint16Array, scan: Grid, labels: number[][]): boolean {
  const [n] = GRID;
  const toScan = targetToSource(scan, { dims: GRID, voxelToWorld: labels });
  // How far a voxel's six neighbours lie from it along each of the scan's axes, at most.
  const reach = toScan.map((row) => Math.max(...row.slice(0, 3).map(Math.abs)));
  const covers = (at: number[]) =>
    toScan.every((row, r) => {
      const s = row[0]! * at[0]! + row[1]! * at[1]! + row[2]! * at[2]! + row[3]!;
      return s >= -1e-3 && s <= scan.dims[r]! - 1 + 1e-3;
    });
  for (let v = 0; v < codes.length; v++) {
    if (!codes[v]) continue;
    const [x, y, z] = [v % n, Math.floor(v / n) % n, Math.floor(v / (n * n))];
    if (Math.min(x, y, z) < 1 || Math.max(x, y, z) > n - 2) return true;
    for (let a = 0; a < 3; a++) {
      const at = [x, y, z];
      const side = at[a]! < CUT_MM ? -1 : at[a]! > n - 1 - CUT_MM ? n : null;
      if (side === null) continue;
      at[a] = side;
      if (covers(at)) return true;
    }
    for (let r = 0; r < 3; r++) {
      const row = toScan[r]!;
      const at = row[0]! * x + row[1]! * y + row[2]! * z + row[3]!;
      if (at - reach[r]! < -1e-3 || at + reach[r]! > scan.dims[r]! - 1 + 1e-3) return true;
    }
  }
  return false;
}

/** The scan on its labels' grid, checked to be one an anatomy can be built from. */
export async function conformScan(scan: NiftiImage, labelsFile: ArrayBuffer) {
  const { codes, voxelToWorld } = await readLabels(labelsFile);
  checkPlacement(scan, voxelToWorld);
  checkLabels(codes);
  const { bytes, zero, backgroundHidden } = scanBytes(
    scan.volumes[0]!,
    { dims: scan.shape, voxelToWorld: scan.voxelToWorld },
    { dims: GRID, voxelToWorld },
    (voxel) => codes[voxel] === 2 || codes[voxel] === 41,
  );
  return { codes, voxelToWorld, t1: bytes, zero, backgroundHidden };
}

export type ConformedScan = Awaited<ReturnType<typeof conformScan>>;

/** The lesion the reader accepted, and what the scan is built with around it. */
export interface OutlinedLesion {
  /** The scan as it was labelled before the lesion was filled. */
  conformed: ConformedScan;
  outline: Uint8Array;
  plane: MidPlane;
  /** The scan with the lesion filled; null where too much of its mirror image is lesion (lesion/fill.ts). */
  filled: Uint8Array<ArrayBuffer> | null;
  mirrored: number;
}

/**
 * The scan built around `lesion`: the labels of the scan with the lesion filled, the lesion laid over
 * them, on the bytes the scan was first read in, which the lesion does not scale.
 */
async function aroundLesion(
  labelsFile: ArrayBuffer,
  { conformed, outline, plane }: OutlinedLesion,
): Promise<ConformedScan> {
  const { codes, voxelToWorld } = await readLabels(labelsFile);
  if (!sameGrid({ shape: GRID, voxelToWorld }, { shape: GRID, ...conformed }))
    throw new Error('The filled scan was labelled on another grid');
  checkLabels(codes);
  return { ...conformed, codes: withLesion(codes, outline, plane) };
}

/** The median byte of a histogram, or none where it is empty. */
function medianByte(counts: Uint32Array): number | undefined {
  const half = counts.reduce((sum, count) => sum + count, 0) / 2;
  let below = 0;
  const median = counts.findIndex((count) => (below += count) > half);
  return median < 0 ? undefined : median;
}

/**
 * The median byte of the cerebral white matter over that of the cerebral cortex, on mindsnap's
 * labels: about 1.4 to 1.7 on a T1-weighted scan, and near or below 1 on another contrast. A cortex
 * that reads 0 counts as 1, the least byte with signal.
 */
export function whiteToCortex(codes: Uint16Array, t1: Uint8Array): number {
  const white = new Uint32Array(256);
  const cortex = new Uint32Array(256);
  for (let i = 0; i < codes.length; i++) {
    const code = codes[i]!;
    if (code === 2 || code === 41) white[t1[i]!]!++;
    else if (isCortex(code)) cortex[t1[i]!]!++;
  }
  const [bright, grey] = [medianByte(white), medianByte(cortex)];
  if (bright === undefined || grey === undefined)
    throw new Error('The labels hold no cerebral white matter or cortex');
  return +(bright / Math.max(1, grey)).toFixed(3);
}

/**
 * The caudates of mindsnap's labels (11 and 50) that lie mostly in CSF, as beside a ventricle
 * enlarged by an old stroke: more than half their voxels are nearer the median byte of the lateral
 * ventricles than that of the putamina (docs/features/your-scan.md › Segmentation).
 */
export function csfCaudates(codes: Uint16Array, t1: Uint8Array): number[] {
  const [ventricles, putamina, left, right] = [0, 0, 0, 0].map(() => new Uint32Array(256));
  const histograms = new Map([
    [4, ventricles!],
    [43, ventricles!],
    [12, putamina!],
    [51, putamina!],
    [11, left!],
    [50, right!],
  ]);
  codes.forEach((code, voxel) => {
    const counts = histograms.get(code);
    if (counts) counts[t1[voxel]!]!++;
  });
  const [csf, grey] = [medianByte(ventricles!), medianByte(putamina!)];
  if (csf === undefined || grey === undefined) return [];
  return [11, 50].filter((code) => {
    let balance = 0;
    histograms.get(code)!.forEach((count, byte) => {
      balance += Math.abs(byte - csf) < Math.abs(byte - grey) ? count : -count;
    });
    return balance > 0;
  });
}

export type ScanStage =
  | 'reading'
  | 'segmenting'
  | 'outlining'
  | 'fitting'
  | 'registering'
  | 'building'
  | 'lobules'
  | 'measuring';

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
  /** The anatomy's files before its registration, which takes minutes: the scan opens on them meanwhile. */
  onOpen: (files: Map<string, ArrayBuffer>) => void;
  /** After the scan opened: its files with the cerebellar lobules, or why it has none. */
  onLobules: (lobules: Map<string, ArrayBuffer> | LobuleRefusal) => void;
  /** Why the registration failed; the files given to `onOpen` stand. */
  onRegistrationFailed: (failure: RegistrationFailure) => void;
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

/** The cerebellar lobules' level, and the seconds CerebNet took to label them and Planum to mesh them. */
interface Lobules {
  level: SubregionLevel;
  seconds: number;
}

export type ScanCompanions = Pick<
  ScanSources,
  'appearance' | 'domains' | 'disorders' | 'tables' | 'segmentation'
> & {
  /** Reading and segmenting the scan, before this worker builds it. */
  segmentationSeconds: number;
  /** Where the accepted lesion's outline comes from, and the time outlining and filling it took. */
  lesion?: { origin: LesionOrigin; seconds: number };
  /** The default anatomy's entries and records of fsaverage's atlases and group maps. */
  atlasRecords: AtlasRecords;
};

/** CerebNet's worker (cerebnet/worker.ts), started as the scan is read so its models come down meanwhile. */
export const lobuleWorker = () =>
  networkWorker<LobuleInput, Uint16Array | LobuleRefusal>(
    new Worker(new URL('./cerebnet/worker.ts', import.meta.url), { type: 'module' }),
    'CerebNet',
  );

export type LobuleWorker = Pick<ReturnType<typeof lobuleWorker>, 'run'>;

/**
 * Every file of the reader's anatomy: their scan resampled onto the labels' grid, meshed and described.
 * Where this browser has WebGPU its cortex is fitted by TopoFit, and where the registration tools are
 * served it carries fsaverage's atlases. Both are FreeSurfer's and run only under the reader's
 * `licence`. A fit that fails on this device is reported
 * (`onFitFailed`, the statistics' `cortex`) and the cortex is meshed from the labels, as it is without
 * WebGPU or without a licence.
 * Where this browser has WebGPU (`cerebnet` is given) a scan is built more than once: `onOpen` takes
 * its first files, then `onLobules` them with the lobules `cerebnet` labels or why there are none, and
 * the files returned carry fsaverage's atlases. Null where it is not registered, or the registration
 * failed on this device: the files given before stand. Without WebGPU it is built once and returned.
 */
export async function buildScanFiles(
  file: string,
  scan: NiftiImage,
  labelsFile: ArrayBuffer,
  { atlasRecords, segmentationSeconds, lesion, ...companions }: ScanCompanions,
  { onProgress, onView, onFitFailed, onOpen, onLobules, onRegistrationFailed }: BuildListener,
  fits: boolean,
  licence: string | null,
  cerebnet: LobuleWorker | null,
  outlined: OutlinedLesion | null,
): Promise<Map<string, ArrayBuffer> | null> {
  const started = performance.now();
  const seconds = (since: number) => (performance.now() - since) / 1000;
  const { codes, voxelToWorld, t1, zero, backgroundHidden } = await (outlined
    ? aroundLesion(labelsFile, outlined)
    : conformScan(scan, labelsFile));
  const contrast = whiteToCortex(codes, t1);
  const inCsf = csfCaudates(codes, t1);
  const atEdge = labelsAtEdge(
    codes,
    { dims: scan.shape, voxelToWorld: scan.voxelToWorld },
    voxelToWorld,
  );
  const centre = brainCentre(codes);
  onView(labelPlanes(t1, codes, centre));
  const fitting = performance.now();
  let fitted: TopoFitSurfaces | undefined;
  let cortex: ScanStatistics['cortex'] =
    licence === null ? 'no-licence' : fits ? 'fitted' : 'no-webgpu';
  if (fits && licence !== null) {
    onProgress({
      stage: 'fitting',
      fraction: 0,
      until: FIT_STEPS.align,
      expect: segmentationSeconds * ALIGNMENT_PER_SEGMENTATION,
    });
    const { fitSurfaces, loadTopoFit } = await scanChunk(import('./topofit/surfaces.ts'));
    // Code or weights that cannot be fetched stop the scan; only a fit that fails on this device
    // falls back.
    await loadTopoFit().catch((cause: unknown) => {
      throw cause instanceof ScanError ? cause : new ScanError('download', { cause });
    });
    // When the step now running began: the alignment, then each hemisphere.
    let began = performance.now();
    try {
      fitted = await fitSurfaces(outlined?.filled ?? t1, voxelToWorld, {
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
  const occlusion = occlusionOf(companions.appearance);
  // Neither depends on the registration, so the builds before and after it share them.
  let cortices: ReturnType<typeof scanCortices> | undefined;
  let mri: ReturnType<typeof scanVolume> | undefined;
  /** The anatomy built once, and a writer of its files, which adds the lobules once they are labelled. */
  const build = async (
    registered?: Awaited<ReturnType<typeof import('./register/register.ts').registeredLayers>> & {
      seconds: number;
    },
    shaded = true,
  ) => {
    const building = performance.now();
    const surfaces =
      fitted && registered
        ? {
            lh: { ...fitted.lh, sulc: registered.sulc.lh, sphere: registered.sphere.lh },
            rh: { ...fitted.rh, sulc: registered.sulc.rh, sphere: registered.sphere.rh },
          }
        : fitted;
    cortices ??= scanCortices(codes, t1, surfaces);
    const anatomy = shaded
      ? await shadedAnatomy(codes, t1, occlusion, surfaces, registered?.layers, cortices)
      : buildAnatomy(codes, t1, surfaces, undefined, cortices);
    const conformed = { dims: GRID, voxelToWorld };
    const grayWhite = scanContrast({
      scan: {
        data: scan.volumes[0]!,
        zero,
        dims: scan.shape,
        voxelToWorld: scan.voxelToWorld,
      },
      conformed,
      surfaces: fitted,
      anatomy,
    });
    const quality = scanQuality({
      contrast: grayWhite,
      conformed,
      codes,
      t1,
      surfaces: fitted,
      anatomy,
    });
    // The building's own seconds, as its first files were written; files written again keep them.
    let built: number | undefined;
    return async (lobules?: Lobules) =>
      wholeFiles(
        await scanFiles({
          codes,
          t1,
          mri: (mri ??= scanVolume(t1)),
          voxelToWorld,
          anatomy,
          surfaces,
          ...companions,
          ...(lobules && { subregions: lobules.level }),
          csfCaudates: inCsf,
          segmentation: [
            companions.segmentation,
            outlined && lesionMethod(lesion!.origin, outlined),
            fitted && 'cortical surfaces by TopoFit (FreeSurfer 8.2)',
            registered &&
              'cortical atlases, Yeo’s 17 networks, the language network and the body map read from fsaverage through FreeSurfer 8.2’s sphere registration',
            registered && 'sulcal depth by FreeSurfer 8.2’s mris_inflate',
            lobules && lobules.level.source,
          ]
            .filter(Boolean)
            .join('; '),
          statistics: () => ({
            schema_version: 1,
            input: scanInput(file, scan),
            white_to_cortex: contrast,
            labels_at_edge: atEdge,
            ...(backgroundHidden && { background_hidden: true }),
            cortex,
            seconds: {
              segmentation: segmentationSeconds,
              surfaces: surfacesSeconds,
              registration: registered?.seconds ?? null,
              // Conforming the scan before the fit, and meshing and writing after it; a fit that failed is not counted.
              building: (built ??= seconds(building)) + (fitting - started) / 1000,
              ...(lesion && { lesion: lesion.seconds }),
              ...(lobules && { lobules: lobules.seconds }),
            },
            surfaces: fitted ? surfaceAreas(fitted, anatomy.inLesion) : null,
            ...(outlined && { lesion: lesionRecord(lesion!.origin, outlined, codes) }),
            registration: registered?.registration ?? null,
            volumes: scanVolumes(codes, GRID, (!outlined && fitted) || null),
          }),
        }),
        // The contrast at each vertex, which the archive holds as FreeSurfer's files.
        { quality, ...(grayWhite && { freesurfer: contrastFiles(grayWhite) }) },
      );
  };
  // The lobules are labelled after the scan opens, on the GPU TopoFit has released.
  const labelLobules = async (worker: LobuleWorker): Promise<Lobules | LobuleRefusal> => {
    const since = performance.now();
    onProgress({ stage: 'lobules', fraction: null });
    const labelled = await worker.run({
      t1,
      codes,
      scan: { dims: scan.shape as Dims, voxelToWorld: scan.voxelToWorld },
      labels: { voxelToWorld },
    });
    if (typeof labelled === 'string') return labelled;
    // A lobule ends where the lesion begins.
    const outside = outlined
      ? labelled.map((code, v) => (outlined.outline[v] ? 0 : code))
      : labelled;
    return { level: lobuleLevel(outside, BROWSER_LOBULES), seconds: seconds(since) };
  };
  const tools = import.meta.env.SCAN_TOOLS;
  if (!fitted || !tools || licence === null || !cerebnet) {
    onProgress({ stage: 'building', fraction: null });
    const write = await build();
    if (!cerebnet) return write();
    onOpen(await write());
    const lobules = await labelLobules(cerebnet);
    onLobules(typeof lobules === 'string' ? lobules : await write(lobules));
    return null;
  }
  const registering = performance.now();
  onProgress({ stage: 'registering', fraction: 0 });
  // The registration runs on its own workers while this one builds the files the scan opens on,
  // then labels the lobules. Its code not fetched fails it, and the scan opens without it.
  const outcome = import('./register/register.ts')
    .catch((cause: unknown) => {
      throw new RegistrationError({ cause: 'chunk' }, { cause });
    })
    .then(({ registeredLayers }) =>
      registeredLayers(fitted, atlasRecords, tools, licence, (fraction) =>
        onProgress({ stage: 'registering', fraction }),
      ),
    )
    .then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    );
  // The cast of TopoFit's surfaces would hold the first view back about 5 s: it opens unshaded.
  const write = await build(undefined, false);
  onOpen(await write());
  const lobules = await labelLobules(cerebnet);
  onLobules(typeof lobules === 'string' ? lobules : await write(lobules));
  const result = await outcome;
  if ('error' in result) {
    const { error } = result;
    if (!(error instanceof RegistrationError)) console.error(error);
    onRegistrationFailed(
      error instanceof RegistrationError ? error.failure : { cause: 'unexpected' },
    );
    return null;
  }
  const registered = { ...result.value, seconds: seconds(registering) };
  onProgress({ stage: 'building', fraction: null });
  return (await build(registered))(typeof lobules === 'string' ? undefined : lobules);
}

/**
 * Each hemisphere's white and pial surface area; TopoFit's surfaces are in millimetres. A triangle
 * with most of its corners `inLesion` is left out, as the cortex drawn leaves it out.
 */
export function surfaceAreas(
  surfaces: TopoFitSurfaces,
  inLesion?: Record<Side, Uint8Array>,
): Record<Side, SurfaceAreas> {
  const of = ({ white, pial, faces }: TopoFitSurfaces['lh'], taken?: Uint8Array): SurfaceAreas => {
    const kept = taken
      ? faces.filter((_, corner) => {
          const at = corner - (corner % 3);
          return taken[faces[at]!]! + taken[faces[at + 1]!]! + taken[faces[at + 2]!]! < 2;
        })
      : faces;
    return {
      white_mm2: meshArea(white, kept),
      pial_mm2: meshArea(pial, kept),
      vertices: white.length / 3,
    };
  };
  return { left: of(surfaces.lh, inLesion?.left), right: of(surfaces.rh, inLesion?.right) };
}

/** The lesion as the statistics and the provenance record it. */
function lesionRecord(
  origin: LesionOrigin,
  { filled, mirrored }: OutlinedLesion,
  codes: Uint16Array,
): LesionRecord {
  const count = (code: number) => codes.reduce((sum, value) => sum + +(value === code), 0);
  return {
    ...origin,
    volumes_mm3: { left: count(LESION_CODES.left), right: count(LESION_CODES.right) },
    filled: filled !== null,
    mirrored_in_lesion: +mirrored.toFixed(4),
  };
}

/** What outlined the lesion and how the brain was built around it, for the provenance. */
const lesionMethod = (origin: LesionOrigin, { filled }: OutlinedLesion) =>
  `lesion ${origin.from === 'file' ? 'from a mask file' : 'suggested by SynthStroke and accepted'}, ${
    filled
      ? 'filled with the other hemisphere’s mirrored tissue before the brain was labelled again and the cortex fitted'
      : 'not filled, since its mirror image lies partly in the lesion'
  }`;
