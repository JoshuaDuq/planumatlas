// How the reader's scan was made, as the archive states it in provenance.json: written with the
// anatomy, since a kept scan may be exported by a later Planum, and read back with the archive.
import { dependencies, version } from '../../../../package.json';
import { isoDay } from '../iso-day.ts';
import type { AtlasEntry } from './anatomy.ts';
import { STEPS } from './register/chain.ts';
import { ScanError } from './scan-failure.ts';
import {
  coarseVoxels,
  disagreeingSides,
  fitOutsideTested,
  olderFolder,
  weakT1Contrast,
  type ScanStatistics,
} from './statistics.ts';
import { hardwareAdapter } from './webgpu.ts';

export const PROVENANCE_FILE = 'provenance.json';
/** The provenance's form; an archive of an earlier one is refused as an earlier Planum's. */
export const PROVENANCE_SCHEMA = 2;
/** The caution of a scan whose labels reach its field of view's edge, which an archive cannot measure again. */
export const LABELS_AT_EDGE = 'labels-at-edge';
export const BACKGROUND_HIDDEN = 'background-hidden';
/** The exact surface RAS millimetres of each fitted or read surface, float32 x y z, left then right. */
export const vertexSurfaceFile = (surface: 'white' | 'pial' | 'sphere'): string =>
  `vertex-${surface}.bin`;
/** A file the archive holds as FreeSurfer writes it, by its path in a subject's folder (export.ts). */
export const freesurferFile = (path: string): string => `freesurfer/${path}`;

/** The SHA-256 of each model's weights, by file, as Planum serves them. */
export const WEIGHTS = {
  mindsnap: { 'mindsnap.bin': '995cdb522ba941b41ba7ab61d0484e8700f6c3d6084398ce28c6ce75d1ca2a1a' },
  topofit: {
    'align.onnx': '13c7cd0842f111972c452a3e461daeac6691ab6ffa071a1bf7a454db02b50002',
    'topofit.onnx': 'e583f49f62760d302fd8a345ca1e3a9fbf90be26f1c827c33b55ecb83102ab24',
  },
  // As lesion/synthstroke.ts checks it.
  synthstroke: {
    'synthstroke.onnx': '0846140f4d5076a709d98c2d4187fe3b2490dbc9e4afaacb5517f2c7af11a9f3',
  },
  // As cerebnet/lobules.ts checks them.
  cerebnet: {
    'cerebnet-axial.onnx': '84e2461c8217b72a68748164e6cd09237d7af7953f7d2131df2d0bda577f3b3e',
    'cerebnet-coronal.onnx': '5499491078073db9cde7d661b8782a1e1e74dc80e7dc4ab167a4b7efe9396665',
    'cerebnet-sagittal.onnx': 'dd7e01262549c3a09476ec74bfcdebc7859c58372a4fd5881338bc47604cfcd1',
  },
} as const;

type Step =
  | { step: 'segmentation'; tool: string; version: string; weights: Record<string, string> }
  | {
      step: 'lesion' | 'surfaces' | 'lobules';
      tool: string;
      model: string;
      weights: Record<string, string>;
      runtime: string;
    }
  | {
      step: 'registration';
      tool: string;
      target: string;
      /** The left hemisphere's commands; the right's name rh. */
      commands: string[];
      sulcal_depth: string[];
    }
  | { step: 'reading'; tool: string; version?: string };

/** The browser that built the anatomy, and the WebGPU adapter it offered the models. */
export interface BrowserRuntime {
  user_agent: string;
  webgpu: { vendor: string; architecture: string } | null;
}

export interface ScanProvenance {
  schema_version: typeof PROVENANCE_SCHEMA;
  /**
   * The Planum that built the anatomy, and the commit it was built from (`-dirty` with changes,
   * `no-git-<version>` without git).
   */
  planum: string;
  commit?: string;
  /** The local day the anatomy was built, ISO 8601. */
  built: string;
  input: ScanStatistics['input'];
  cortex: ScanStatistics['cortex'];
  /** What made each part, as the provenance panel says it. */
  made_by: string;
  /** FreeSurfer's conformed grid, which the volumes and the surfaces' surface RAS are on. */
  grid: {
    shape: number[];
    voxel_mm: number[];
    orientation: 'LIA';
    /** Its voxels to the scan's scanner RAS, mm. */
    vox2ras: number[][];
    /** How the scan's bytes on the grid were made from the input. */
    resampling: string;
  };
  steps: Step[];
  /** The atlases on the cortex, each with where its label at a vertex comes from. */
  atlases: { id: string; label: string; citation: string; source: string }[];
  seconds: ScanStatistics['seconds'];
  registration: ScanStatistics['registration'];
  folder_atlases?: string[];
  /** The lesion's outline the reader accepted. */
  lesion?: ScanStatistics['lesion'];
  /** What the Statistics sheet cautions about above the measurements. */
  cautions: string[];
  browser: BrowserRuntime;
  /** The export stamp and checksums of the scan files as written to the archive. */
  exported?: { date: string; planum: string; sha256?: Record<string, string> };
}

const command = ({ tool, command }: (typeof STEPS)[number]) => `${tool} ${command('lh')}`;

type Described = Pick<
  ScanStatistics,
  | 'input'
  | 'cortex'
  | 'seconds'
  | 'registration'
  | 'folder_atlases'
  | 'white_to_cortex'
  | 'unparcelled'
  | 'labels_at_edge'
  | 'background_hidden'
  | 'csf_caudate'
  | 'lesion'
>;

/** Where an atlas's label at each vertex comes from. */
function atlasSource(
  id: string,
  { cortex, registration, folder_atlases, input }: Described,
): string {
  if (id === 'desikan' && input.desikan_mapped)
    return 'FastSurfer DKT labels mapped to Desikan-Killiany';
  if (folder_atlases?.includes(id)) return 'the subject folder’s own annotation';
  if (cortex === 'subject')
    return 'fsaverage, at each vertex’s nearest fsaverage vertex on the subject’s sphere.reg';
  if (registration)
    return 'fsaverage, at each vertex’s nearest fsaverage vertex on the sphere.reg of FreeSurfer 8.2’s registration';
  return cortex === 'fitted'
    ? 'MindSnap’s labels, the cortical label nearest each vertex'
    : 'MindSnap’s labels, meshed with the cortex';
}

/** Reconstruction differences for subject folders and model checks for raw scans. */
export function scanCautions(statistics: Described) {
  const { cortex, input, white_to_cortex, unparcelled, registration } = statistics;
  if (cortex === 'subject')
    return [
      ...(olderFolder(statistics) ? ['earlier-freesurfer'] : []),
      ...(input.desikan_mapped ? ['desikan-mapped'] : []),
      ...(input.cortex_labels === false ? ['missing-cortex-labels'] : []),
    ];
  return [
    ...(weakT1Contrast(white_to_cortex) ? ['weak-t1-contrast'] : []),
    ...(unparcelled ? disagreeingSides(unparcelled).map((side) => `unparcelled-${side}`) : []),
    ...(coarseVoxels(input.voxel_mm) ? ['coarse-voxels'] : []),
    ...(registration && fitOutsideTested(registration) ? ['registration-outside-tested'] : []),
    ...(statistics.labels_at_edge ? [LABELS_AT_EDGE] : []),
    ...(statistics.background_hidden ? [BACKGROUND_HIDDEN] : []),
    ...(statistics.csf_caudate ? ['caudate-mostly-csf'] : []),
    ...(statistics.lesion ? ['lesion-outlined'] : []),
  ];
}

/** This browser, and the hardware WebGPU adapter it offers (webgpu.ts). */
export async function browserRuntime(): Promise<BrowserRuntime> {
  const info = (await hardwareAdapter())?.info;
  return {
    user_agent: navigator.userAgent,
    webgpu: info ? { vendor: info.vendor, architecture: info.architecture } : null,
  };
}

/**
 * The provenance of an anatomy built from `statistics`, its `reconstruction`, grid and `atlases`, in
 * the browser `runtime` describes.
 */
export function scanProvenance(
  statistics: Described,
  reconstruction: string,
  voxelToWorld: readonly (readonly number[])[],
  atlases: readonly Pick<AtlasEntry, 'id' | 'label' | 'citation'>[],
  runtime: BrowserRuntime,
): ScanProvenance {
  const { input, cortex, seconds, registration, folder_atlases, lesion } = statistics;
  const commit: unknown = import.meta.env.PLANUM_COMMIT;
  const steps: Step[] =
    cortex === 'subject'
      ? [
          {
            step: 'reading',
            tool: input.fastsurfer ? 'FastSurfer subject folder' : 'FreeSurfer subject folder',
            ...(input.freesurfer && { version: `FreeSurfer ${input.freesurfer}` }),
          },
        ]
      : [
          {
            step: 'segmentation',
            tool: 'Brainchop MindSnap',
            version: `@brainchop/core ${dependencies['@brainchop/core']}`,
            weights: WEIGHTS.mindsnap,
          },
        ];
  if (lesion?.from === 'suggestion')
    steps.push({
      step: 'lesion',
      tool: 'SynthStroke',
      model:
        'SynthStroke’s SPM toolbox model (doi:10.59275/j.melba.2025-f3g6, MIT), converted by Planum to ONNX with the lesion’s probability as its output and weights stored as float16',
      weights: WEIGHTS.synthstroke,
      runtime: `onnxruntime-web ${dependencies['onnxruntime-web']}, WebGPU`,
    });
  if (cortex === 'fitted')
    steps.push({
      step: 'surfaces',
      tool: 'TopoFit',
      model: 'FreeSurfer 8.2 (deepsurfer)',
      weights: WEIGHTS.topofit,
      runtime: `onnxruntime-web ${dependencies['onnxruntime-web']}, WebGPU`,
    });
  if (seconds.lobules != null)
    steps.push({
      step: 'lobules',
      tool: 'FastSurfer CerebNet',
      model:
        'CerebNet checkpoints v1.0.0 (doi:10.5281/zenodo.10390742, CC BY 4.0), converted by Planum to ONNX with max unpooling rewritten as strided maxima and weights stored as float16',
      weights: WEIGHTS.cerebnet,
      runtime: `onnxruntime-web ${dependencies['onnxruntime-web']}, WebGPU`,
    });
  if (registration)
    steps.push({
      step: 'registration',
      tool: 'FreeSurfer 8.2, WebAssembly',
      target: 'fsaverage',
      commands: STEPS.filter(({ depth }) => !depth).map(command),
      sulcal_depth: STEPS.filter(({ depth }) => depth).map(command),
    });
  return {
    schema_version: PROVENANCE_SCHEMA,
    planum: version,
    ...(typeof commit === 'string' && { commit }),
    built: isoDay(new Date()),
    input,
    cortex,
    made_by: reconstruction,
    grid: {
      shape: [256, 256, 256],
      voxel_mm: [1, 1, 1],
      orientation: 'LIA',
      vox2ras: voxelToWorld.map((row) => [...row]),
      resampling:
        cortex === 'subject'
          ? 'The subject’s mri/orig.mgz, scaled so that the median of its cerebral white matter reads 144, clipped to 255 and rounded to bytes'
          : 'The input sampled trilinearly at each voxel of the grid MindSnap’s labels are on, scaled so that the median of the cerebral white matter reads 144, clipped to 255 and rounded to bytes',
    },
    steps,
    atlases: atlases.map(({ id, label, citation }) => ({
      id,
      label,
      citation,
      source: atlasSource(id, statistics),
    })),
    seconds,
    registration,
    ...(folder_atlases && { folder_atlases }),
    ...(lesion && { lesion }),
    cautions: scanCautions(statistics),
    browser: runtime,
  };
}

const isMatrix = (value: unknown) =>
  Array.isArray(value) &&
  value.length === 4 &&
  value.every(
    (row) => Array.isArray(row) && row.length === 4 && row.every((v) => Number.isFinite(v)),
  );

const nonnegative = (n: number) => Number.isFinite(n) && n >= 0;

function validRegistration(registration: ScanProvenance['registration']) {
  return (
    registration === null ||
    (['left', 'right'] as const).every((side) => {
      const check = registration?.[side];
      return (
        check &&
        nonnegative(check.distance_error_percent) &&
        Number.isInteger(check.folds) &&
        check.folds >= 0
      );
    })
  );
}

function validLesion({ lesion, cortex }: ScanProvenance) {
  if (lesion === undefined) return true;
  const { left, right } = lesion?.volumes_mm3 ?? {};
  return (
    cortex !== 'subject' &&
    (lesion?.from === 'suggestion'
      ? lesion.file === undefined
      : lesion?.from === 'file' && typeof lesion.file === 'string') &&
    [left, right].every((volume) => Number.isInteger(volume) && volume! >= 0) &&
    left! + right! > 0 &&
    typeof lesion.filled === 'boolean' &&
    nonnegative(lesion.mirrored_in_lesion) &&
    lesion.mirrored_in_lesion <= 1
  );
}

function validTimes({ seconds, cortex, registration, lesion }: ScanProvenance) {
  if (!seconds || !nonnegative(seconds.building)) return false;
  const timed = (value: number | null, ran: boolean) =>
    ran ? value !== null && nonnegative(value) : value === null;
  return (
    timed(seconds.segmentation, cortex !== 'subject') &&
    timed(seconds.surfaces, cortex === 'fitted') &&
    timed(seconds.registration, registration !== null) &&
    timed(seconds.lesion ?? null, lesion !== undefined) &&
    (seconds.lobules == null || nonnegative(seconds.lobules))
  );
}

function validSteps({ steps, cortex, registration, seconds, lesion }: ScanProvenance) {
  if (!Array.isArray(steps)) return false;
  const names = new Set(steps.map((item) => item?.step));
  const expected = new Set<Step['step']>([cortex === 'subject' ? 'reading' : 'segmentation']);
  if (lesion?.from === 'suggestion') expected.add('lesion');
  if (cortex === 'fitted') expected.add('surfaces');
  if (registration !== null) expected.add('registration');
  if (seconds.lobules != null || names.has('lobules')) expected.add('lobules');
  return steps.length === expected.size && [...expected].every((step) => names.has(step));
}

const CORTICES: readonly unknown[] = [
  'fitted',
  'no-webgpu',
  'no-licence',
  'fit-failed',
  'subject',
] satisfies ScanStatistics['cortex'][];

/**
 * An archive's provenance as the anatomy keeps it, the export's own stamp taken off. One of an
 * earlier form was saved by an earlier Planum (`archiveOld`).
 */
export function readProvenance(bytes: ArrayBuffer) {
  const { exported, ...provenance } = JSON.parse(new TextDecoder().decode(bytes)) as ScanProvenance;
  const { schema_version, input, cortex, grid, registration, folder_atlases, cautions } =
    provenance;
  if (typeof schema_version === 'number' && schema_version < PROVENANCE_SCHEMA)
    throw new ScanError('archiveOld');
  const sha256 = exported?.sha256;
  if (
    schema_version !== PROVENANCE_SCHEMA ||
    (sha256 !== undefined &&
      (!sha256 ||
        typeof sha256 !== 'object' ||
        !Object.hasOwn(sha256, 'mri/orig.mgz') ||
        !Object.entries(sha256).every(
          ([path, value]) =>
            // tracts/ holds the TractSeg folder's tracts, checked but not read back (export.ts).
            /^(mri|surf|label|tracts)\//.test(path) &&
            typeof value === 'string' &&
            /^[a-f0-9]{64}$/.test(value),
        ))) ||
    typeof input?.file !== 'string' ||
    !input.file ||
    !Array.isArray(input.shape) ||
    input.shape.length !== 3 ||
    !input.shape.every((n) => Number.isSafeInteger(n) && n > 0) ||
    !Array.isArray(input.voxel_mm) ||
    input.voxel_mm.length !== 3 ||
    !input.voxel_mm.every((n) => Number.isFinite(n) && n > 0) ||
    (input.freesurfer != null && typeof input.freesurfer !== 'string') ||
    (input.fastsurfer !== undefined && input.fastsurfer !== true) ||
    (input.desikan_mapped !== undefined && (input.desikan_mapped !== true || !input.fastsurfer)) ||
    (input.cortex_labels !== undefined && typeof input.cortex_labels !== 'boolean') ||
    (cortex !== 'subject' && (input.fastsurfer || input.cortex_labels !== undefined)) ||
    !CORTICES.includes(cortex) ||
    typeof provenance.made_by !== 'string' ||
    !isMatrix(grid?.vox2ras) ||
    grid.orientation !== 'LIA' ||
    !Array.isArray(grid.shape) ||
    grid.shape.length !== 3 ||
    !grid.shape.every((n) => n === 256) ||
    !Array.isArray(grid.voxel_mm) ||
    grid.voxel_mm.length !== 3 ||
    !grid.voxel_mm.every((n) => n === 1) ||
    !validLesion(provenance) ||
    !validTimes(provenance) ||
    !validSteps(provenance) ||
    !validRegistration(registration) ||
    !Array.isArray(cautions) ||
    !cautions.every((caution) => typeof caution === 'string') ||
    (cortex === 'subject'
      ? !Array.isArray(folder_atlases) ||
        !folder_atlases.includes('desikan') ||
        folder_atlases.some((id) => id !== 'desikan' && id !== 'destrieux') ||
        new Set(folder_atlases).size !== folder_atlases.length
      : folder_atlases !== undefined) ||
    (cortex !== 'fitted' && registration !== null)
  )
    throw new Error('The archive’s provenance.json is not one Planum reads back');
  return { provenance, sha256 };
}
