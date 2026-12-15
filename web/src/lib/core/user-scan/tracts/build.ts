import { SCAN_ANATOMY } from '../../assets/local-anatomy.ts';
import {
  SCAN_TRACT_CATALOG,
  SCAN_TRACT_FILES,
  type ScanTractCatalog,
} from '../../diffusion/scan-catalog.ts';
import { readNifti } from '../../user-map/nifti.ts';
import { ScanError } from '../scan-failure.ts';
import { distanceTo } from './edt.ts';
import { fitRigid, type Fit } from './fit.ts';
import { TRACTSEG_BUNDLES } from './bundles.ts';
import { invertRigid, moved, multiply, shareIn, trimmed, type Lines } from './lines.ts';
import { readTck } from './tck.ts';
import { readTrk, writeTrk } from './trk.ts';

const PROVENANCE = `${SCAN_TRACT_FILES}provenance.json`;
const SPACE = `${SCAN_TRACT_FILES}surface-space.json`;

/**
 * FreeSurfer's codes, in the scan's labels, for what ribbon.mgz counts as cerebral white matter (the
 * white matter and the deep grey inside the white surface), cerebellar white matter, the brainstem
 * and the ventral diencephalon: the white matter of the published tracts (docs/features/tracts.md).
 * A FreeSurfer folder's labels add the callosal segments and white-matter hypointensities.
 */
const WHITE_MATTER = [
  2, 41, 77, 251, 252, 253, 254, 255, 10, 11, 12, 13, 26, 49, 50, 51, 52, 58, 7, 46, 16, 28, 60,
];
const CSF = 24;
/** The fit reads distances up to this far from white matter, mm; beyond, a point costs this. */
const CAP_MM = 10;
const FIT_POINTS = 20_000;
/**
 * The least a fit's cost must rise under a move of one parameter (`Fit.rise`). Masks of a few
 * bundles can sit loosely in the white matter, far from their place. On two subjects every fit of
 * part of the masks that landed more than 3 mm from the full folder's rose by 0.017 mm or less,
 * and the full folders by 0.064 and 0.073 mm.
 */
const RISE_MIN_MM = 0.02;
/** The step the published tracts are resampled to (data/diffusion-cdmd.yaml). */
const STEP_MM = 0.5;

/** The scan's volumes.json, as far as its labels' grid. */
interface ScanVolumes {
  grid_to_scanner_ras_mm: number[][];
  segmentation: {
    shape: [number, number, number];
    dtype: string;
    order: string;
    voxel_spacing_mm: number[];
    voxel_to_surface_ras_mm: number[][];
    crop_corner_voxel: [number, number, number];
    source_shape: [number, number, number];
  };
}

export interface TractInput {
  /** The folder's name, as the reader chose it. */
  folder: string;
  masks: { name: string; buffer: ArrayBuffer }[];
  /** Each tracking the catalog names (bundles.ts), by TractSeg's bundle name; `name` is its path. */
  tracks: { bundle: string; name: string; buffer: ArrayBuffer }[];
  /** The folder's other trackings, by TractSeg's bundle name. */
  others: string[];
  /** The open scan's volumes.json and aseg.volume. */
  volumes: ArrayBuffer;
  labels: ArrayBuffer;
}

export interface TractProvenance {
  schema_version: 1;
  folder: string;
  method: string;
  fit: Fit & { points: number; cap_mm: number; white_matter_labels: number[] };
  resample_step_mm: number;
  bundles: {
    id: string;
    tractseg: string;
    file: string;
    input: string;
    input_sha256: string;
    streamlines: number;
    /** Streamlines with fewer than two points inside the scan's brain, left out. */
    dropped: number;
    /** The share of the drawn length whose nearest voxel is white matter in the scan's labels. */
    white_matter_share: number;
  }[];
  /**
   * The folder's trackings left out, by TractSeg's name: those Planum's catalog does not name, and
   * any with no streamline inside the scan's brain.
   */
  not_drawn: string[];
}

const json = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer;
const hex = async (buffer: ArrayBuffer) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

/** A seeded generator (mulberry32), so one folder gives one fit. */
function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Voxel centres, in the masks' millimetres, of at most FIT_POINTS voxels any bundle mask holds. */
async function maskPoints(masks: TractInput['masks']): Promise<Float32Array> {
  let union: Uint8Array | null = null;
  let shape: number[] = [];
  let toWorld: number[][] = [];
  for (const { name, buffer } of masks) {
    let image;
    try {
      image = await readNifti(buffer);
    } catch (cause) {
      throw new ScanError('tractFile', { file: name, cause });
    }
    if (!union) {
      union = new Uint8Array(image.volumes[0]!.length);
      ({ shape, voxelToWorld: toWorld } = image);
    } else if (
      image.shape.some((size, axis) => size !== shape[axis]) ||
      image.voxelToWorld
        .flat()
        .some((value, index) => Math.abs(value - toWorld.flat()[index]!) > 1e-3)
    ) {
      throw new ScanError('tractFile', { file: name });
    }
    const data = image.volumes[0]!;
    for (let voxel = 0; voxel < data.length; voxel++) if (data[voxel]! > 0) union[voxel] = 1;
  }
  if (!union) throw new ScanError('tractFolder');
  const held: number[] = [];
  for (let voxel = 0; voxel < union.length; voxel++) if (union[voxel]) held.push(voxel);
  if (!held.length) throw new ScanError('tractFolder');
  // A partial Fisher–Yates shuffle: the first FIT_POINTS are a sample without replacement.
  const next = random(13);
  const count = Math.min(FIT_POINTS, held.length);
  for (let index = 0; index < count; index++) {
    const other = index + Math.floor(next() * (held.length - index));
    [held[index], held[other]] = [held[other]!, held[index]!];
  }
  const m = toWorld.flat();
  const points = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) {
    const voxel = held[index]!;
    const i = voxel % shape[0]!;
    const j = Math.floor(voxel / shape[0]!) % shape[1]!;
    const k = Math.floor(voxel / (shape[0]! * shape[1]!));
    for (let row = 0; row < 3; row++)
      points[index * 3 + row] =
        m[row * 4]! * i + m[row * 4 + 1]! * j + m[row * 4 + 2]! * k + m[row * 4 + 3]!;
  }
  return points;
}

function readLines(name: string, buffer: ArrayBuffer): Lines {
  try {
    return name.endsWith('.tck') ? readTck(buffer) : readTrk(buffer);
  } catch (cause) {
    throw new ScanError('tractFile', { file: name, cause });
  }
}

/**
 * The open scan's tract files from a TractSeg folder: the folder's frame is fitted rigidly to the
 * scan's white matter, each bundle the catalog names is moved, trimmed to the scan's brain and
 * resampled, and written as a TRK file in the scan's scanner frame, with the list of them the Tracts
 * tab reads (diffusion/scan-catalog.ts). `onProgress` is told the share done, 0 to 1.
 */
export async function buildTracts(
  input: TractInput,
  onProgress: (share: number) => void = () => {},
): Promise<Map<string, ArrayBuffer>> {
  const volumes = JSON.parse(new TextDecoder().decode(input.volumes)) as ScanVolumes;
  const { segmentation } = volumes;
  if (
    segmentation.dtype !== '<u2' ||
    segmentation.order !== 'F' ||
    segmentation.voxel_spacing_mm.some((size) => size !== 1)
  )
    throw new Error('The scan’s labels are not 16-bit, in Fortran order, on 1 mm voxels.');
  // The scan's labels are stored gzipped (files.ts).
  const labels = new Uint16Array(
    await new Response(
      new Blob([input.labels]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer(),
  );
  const shape = segmentation.shape;
  if (labels.length !== shape[0] * shape[1] * shape[2])
    throw new Error('The scan’s labels do not fill their grid.');
  const [ci, cj, ck] = segmentation.crop_corner_voxel;
  // prettier-ignore
  const corner = [1, 0, 0, ci, 0, 1, 0, cj, 0, 0, 1, ck, 0, 0, 0, 1];
  const gridToScanner = volumes.grid_to_scanner_ras_mm.flat();
  const grid = { shape, toVoxel: invertRigid(multiply(gridToScanner, corner)) };

  const white = new Uint8Array(labels.length);
  const brain = new Uint8Array(labels.length);
  const centre = [0, 0, 0];
  let whites = 0;
  const isWhite = new Set(WHITE_MATTER);
  for (let voxel = 0; voxel < labels.length; voxel++) {
    const label = labels[voxel]!;
    if (label && label !== CSF) brain[voxel] = 1;
    if (!isWhite.has(label)) continue;
    white[voxel] = 1;
    whites++;
    centre[0]! += voxel % shape[0];
    centre[1]! += Math.floor(voxel / shape[0]) % shape[1];
    centre[2]! += Math.floor(voxel / (shape[0] * shape[1]));
  }
  if (!whites) throw new Error('The scan’s labels hold no white matter.');
  const toScanner = invertRigid(grid.toVoxel);
  const target = [0, 1, 2].map(
    (row) =>
      (toScanner[row * 4]! * centre[0]! +
        toScanner[row * 4 + 1]! * centre[1]! +
        toScanner[row * 4 + 2]! * centre[2]!) /
        whites +
      toScanner[row * 4 + 3]!,
  );
  onProgress(0.05);
  const points = await maskPoints(input.masks);
  onProgress(0.25);
  const fit = fitRigid(points, distanceTo(white, shape, CAP_MM), grid, target, CAP_MM);
  if (!(fit.rise >= RISE_MIN_MM)) throw new ScanError('tractFit');
  onProgress(0.5);

  const files = new Map<string, ArrayBuffer>();
  const bundles: ScanTractCatalog['bundles'] = [];
  const records: TractProvenance['bundles'] = [];
  const header = { shape: segmentation.source_shape, voxelToRas: gridToScanner };
  // The catalog's own order, whatever order the folder's files came in.
  const tracks = new Map(input.tracks.map((track) => [track.bundle, track]));
  const notDrawn = [...input.others];
  const named = [...TRACTSEG_BUNDLES].filter(([bundle]) => tracks.has(bundle));
  for (const [index, [tractseg, id]] of named.entries()) {
    const { name, buffer } = tracks.get(tractseg)!;
    const read = readLines(name, buffer);
    const { lines, dropped } = trimmed(
      { points: moved(read.points, fit.matrix), offsets: read.offsets },
      brain,
      grid,
      STEP_MM,
    );
    onProgress(0.5 + (0.5 * (index + 1)) / named.length);
    if (lines.offsets.length < 2) {
      notDrawn.push(tractseg);
      continue;
    }
    const file = `${id.replace('-', '.')}.trk`;
    files.set(`${SCAN_TRACT_FILES}${file}`, writeTrk(lines, header));
    bundles.push({ id, file });
    records.push({
      id,
      tractseg,
      file: `${SCAN_TRACT_FILES}${file}`,
      input: name,
      input_sha256: await hex(buffer),
      streamlines: lines.offsets.length - 1,
      dropped,
      white_matter_share: shareIn(lines, white, grid),
    });
  }
  if (!bundles.length) throw new ScanError('tractFolder');
  const catalog: ScanTractCatalog = { schema_version: 1, resample_step_mm: STEP_MM, bundles };
  const provenance: TractProvenance = {
    schema_version: 1,
    folder: input.folder,
    method:
      'Rigid fit of the voxels of TractSeg’s bundle_segmentations to the scan’s white-matter labels ' +
      '(mean capped distance, Nelder–Mead from five pitches; refused where a move of 2° or 2 mm on ' +
      'one parameter raises that distance by less than 0.02 mm); streamlines moved by it, trimmed to the scan’s ' +
      'brain and resampled.',
    fit: { ...fit, points: points.length / 3, cap_mm: CAP_MM, white_matter_labels: WHITE_MATTER },
    resample_step_mm: STEP_MM,
    bundles: records,
    not_drawn: notDrawn.sort(),
  };
  const toSurface = multiply(segmentation.voxel_to_surface_ras_mm.flat(), grid.toVoxel);
  files.set(SCAN_TRACT_CATALOG, json(catalog));
  files.set(PROVENANCE, json(provenance));
  files.set(
    SPACE,
    json({
      anatomy: SCAN_ANATOMY,
      scanner_ras_to_surface_ras: [0, 1, 2, 3].map((row) => toSurface.slice(row * 4, row * 4 + 4)),
    }),
  );
  return files;
}
