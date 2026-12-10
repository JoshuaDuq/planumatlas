// How the reader's scan was made, as the archive states it in provenance.json: written with the
// anatomy, since a kept scan may be exported by a later Planum, and read back with the archive.
import { dependencies, version } from '../../../../package.json';
import { STEPS } from './register/chain.ts';
import type { ScanStatistics } from './statistics.ts';

export const PROVENANCE_FILE = 'provenance.json';
/** The exact surface RAS millimetres of each fitted or read surface, float32 x y z, left then right. */
export const vertexSurfaceFile = (surface: 'white' | 'pial' | 'sphere'): string =>
  `vertex-${surface}.bin`;

type Step =
  | { step: 'segmentation'; tool: string; version: string }
  | { step: 'surfaces' | 'lobules'; tool: string; model: string; runtime: string }
  | {
      step: 'registration';
      tool: string;
      target: string;
      /** The left hemisphere's commands; the right's name rh. */
      commands: string[];
      sulcal_depth: string[];
    }
  | { step: 'reading'; tool: string };

export interface ScanProvenance {
  schema_version: 1;
  /** The Planum that built the anatomy. */
  planum: string;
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
  };
  steps: Step[];
  seconds: ScanStatistics['seconds'];
  registration: ScanStatistics['registration'];
  folder_atlases?: string[];
  /** Added by the export: when, and by which Planum. */
  exported?: { date: string; planum: string };
}

const command = ({ tool, command }: (typeof STEPS)[number]) => `${tool} ${command('lh')}`;

/** The provenance of an anatomy built from `statistics`, its `reconstruction` and grid. */
export function scanProvenance(
  statistics: Pick<
    ScanStatistics,
    'input' | 'cortex' | 'seconds' | 'registration' | 'folder_atlases'
  >,
  reconstruction: string,
  voxelToWorld: readonly (readonly number[])[],
): ScanProvenance {
  const { input, cortex, seconds, registration, folder_atlases } = statistics;
  const steps: Step[] =
    cortex === 'subject'
      ? [{ step: 'reading', tool: 'FreeSurfer subject folder' }]
      : [
          {
            step: 'segmentation',
            tool: 'Brainchop MindSnap',
            version: `@brainchop/core ${dependencies['@brainchop/core']}`,
          },
        ];
  if (cortex === 'fitted')
    steps.push({
      step: 'surfaces',
      tool: 'TopoFit',
      model: 'FreeSurfer 8.2 (deepsurfer)',
      runtime: `onnxruntime-web ${dependencies['onnxruntime-web']}, WebGPU`,
    });
  if (seconds.lobules != null)
    steps.push({
      step: 'lobules',
      tool: 'FastSurfer CerebNet',
      model:
        'CerebNet checkpoints v1.0.0 (doi:10.5281/zenodo.10390742, CC BY 4.0), converted by Planum to ONNX with max unpooling rewritten as strided maxima and weights stored as float16',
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
    schema_version: 1,
    planum: version,
    input,
    cortex,
    made_by: reconstruction,
    grid: {
      shape: [256, 256, 256],
      voxel_mm: [1, 1, 1],
      orientation: 'LIA',
      vox2ras: voxelToWorld.map((row) => [...row]),
    },
    steps,
    seconds,
    registration,
    ...(folder_atlases && { folder_atlases }),
  };
}

const isMatrix = (value: unknown) =>
  Array.isArray(value) &&
  value.length === 4 &&
  value.every(
    (row) => Array.isArray(row) && row.length === 4 && row.every((v) => Number.isFinite(v)),
  );

/**
 * An archive's provenance as the anatomy keeps it, the export's own stamp taken off. Only an archive
 * of surfaces is read back: of a fitted scan or a FreeSurfer subject.
 */
export function readProvenance(bytes: ArrayBuffer): ScanProvenance {
  const { exported: _, ...provenance } = JSON.parse(
    new TextDecoder().decode(bytes),
  ) as ScanProvenance;
  const { schema_version, input, cortex, grid, seconds, registration, folder_atlases } = provenance;
  if (
    schema_version !== 1 ||
    typeof input?.file !== 'string' ||
    (cortex !== 'fitted' && cortex !== 'subject') ||
    !isMatrix(grid?.vox2ras) ||
    typeof seconds?.building !== 'number' ||
    (cortex === 'subject') !== Array.isArray(folder_atlases) ||
    (cortex === 'subject' && registration !== null)
  )
    throw new Error('The archive’s provenance.json is not one Planum reads back');
  return provenance;
}
