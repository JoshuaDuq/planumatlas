// The cerebellar lobules of FastSurfer's CerebNet, from a subject folder's file beside aparc+aseg or
// run in this browser (cerebnet/), drawn on the conformed grid, every code a structure of its own, on
// a detail level beside the aseg one.
import type { Region } from '../../types/index.ts';
import { readNifti, type NiftiImage } from '../user-map/nifti.ts';
import {
  GRID,
  placements,
  toWorld,
  vertexNormals,
  areaMm2,
  type CutLabel,
  type ScanMesh,
} from './anatomy.ts';
import { sameGrid } from './conform.ts';
import { meshLabels } from './mesh.ts';
import { ScanError } from './scan-error.ts';

/** The detail level, cut atlas and region atlas the lobules are drawn as. */
export const SUBREGION_LEVEL = 'subregions';

type Rgb = readonly [number, number, number];
type Side = Region['hemisphere'];
type Names = { en: string; fr: string };

/** A code of the file: FreeSurfer's name and colour, the names Planum shows, and its name's side. */
interface SubregionLabel {
  code: number;
  /** FreeSurferColorLUT.txt's name, which FastSurfer writes. */
  name: string;
  /** FreeSurferColorLUT.txt's colour. */
  color: Rgb;
  names: Names;
  side: Side;
}

const CEREBELLUM: Names = { en: 'Cerebellum', fr: 'Cervelet' };

const label = (
  code: number,
  name: string,
  color: Rgb,
  en: string,
  fr: string,
  side: Side,
): SubregionLabel => ({ code, name, color, names: { en, fr }, side });

const cerebellar = (code: number, name: string, color: Rgb, en: string, fr = en) =>
  label(
    code,
    name,
    color,
    en,
    fr,
    name.includes('Left') ? 'left' : name.includes('Right') ? 'right' : 'midline',
  );

// FreeSurferColorLUT.txt's names and colours; the lobules' names are the teaching set's.
export const CEREBNET_LABELS: readonly SubregionLabel[] = [
  label(
    7,
    'Left-Cerebellum-White-Matter',
    [220, 248, 164],
    'Cerebellar white matter',
    'Substance blanche cérébelleuse',
    'left',
  ),
  label(
    46,
    'Right-Cerebellum-White-Matter',
    [220, 248, 164],
    'Cerebellar white matter',
    'Substance blanche cérébelleuse',
    'right',
  ),
  cerebellar(601, 'Cbm_Left_I_IV', [0, 69, 190], 'Lobules I–IV'),
  cerebellar(602, 'Cbm_Right_I_IV', [70, 170, 180], 'Lobules I–IV'),
  cerebellar(603, 'Cbm_Left_V', [205, 62, 78], 'Lobule V'),
  cerebellar(604, 'Cbm_Right_V', [205, 102, 78], 'Lobule V'),
  cerebellar(605, 'Cbm_Left_VI', [196, 58, 250], 'Lobule VI'),
  cerebellar(606, 'Cbm_Vermis_VI', [0, 148, 0], 'Vermis VI (declive)', 'Vermis VI (déclive)'),
  cerebellar(607, 'Cbm_Right_VI', [196, 98, 250], 'Lobule VI'),
  cerebellar(608, 'Cbm_Left_CrusI', [230, 148, 34], 'Crus I'),
  cerebellar(610, 'Cbm_Right_CrusI', [230, 188, 34], 'Crus I'),
  cerebellar(611, 'Cbm_Left_CrusII', [122, 200, 120], 'Crus II'),
  cerebellar(613, 'Cbm_Right_CrusII', [122, 240, 120], 'Crus II'),
  cerebellar(614, 'Cbm_Left_VIIb', [0, 149, 208], 'Lobule VIIb'),
  cerebellar(616, 'Cbm_Right_VIIb', [0, 189, 208], 'Lobule VIIb'),
  cerebellar(617, 'Cbm_Left_VIIIa', [220, 205, 20], 'Lobule VIIIa'),
  cerebellar(619, 'Cbm_Right_VIIIa', [220, 245, 20], 'Lobule VIIIa'),
  cerebellar(620, 'Cbm_Left_VIIIb', [60, 58, 210], 'Lobule VIIIb'),
  cerebellar(622, 'Cbm_Right_VIIIb', [60, 98, 210], 'Lobule VIIIb'),
  cerebellar(623, 'Cbm_Left_IX', [90, 135, 35], 'Lobule IX (tonsil)', 'Lobule IX (tonsille)'),
  cerebellar(624, 'Cbm_Vermis_IX', [225, 60, 160], 'Vermis IX (uvula)', 'Vermis IX (luette)'),
  cerebellar(625, 'Cbm_Right_IX', [158, 233, 19], 'Lobule IX (tonsil)', 'Lobule IX (tonsille)'),
  cerebellar(626, 'Cbm_Left_X', [165, 42, 42], 'Lobule X (flocculus)'),
  cerebellar(627, 'Cbm_Vermis_X', [0, 255, 127], 'Vermis X (nodulus)', 'Vermis X (nodule)'),
  cerebellar(628, 'Cbm_Right_X', [165, 82, 42], 'Lobule X (flocculus)'),
  cerebellar(
    630,
    'Cbm_Vermis_VII',
    [230, 73, 25],
    'Vermis VII (folium and tuber)',
    'Vermis VII (folium et tuber)',
  ),
  cerebellar(
    631,
    'Cbm_Vermis_VIII',
    [103, 255, 255],
    'Vermis VIII (pyramis)',
    'Vermis VIII (pyramide)',
  ),
];

/** CerebNet's file in a FastSurfer subject folder. */
export const CEREBNET_FILE = 'mri/cerebellum.CerebNet.nii.gz';
const CEREBNET_SOURCE = 'FastSurfer CerebNet (cerebellum.CerebNet.nii.gz)';
const CEREBNET_CITATION = 'https://doi.org/10.1016/j.neuroimage.2022.119703';
/** The aseg codes the lobules refine, which the level leaves out: cerebellar white matter and cortex. */
const REFINES: ReadonlySet<number> = new Set([7, 8, 46, 47]);

/** The level the lobules make: their structures, the aseg codes they refine, and its cut. */
export interface SubregionLevel {
  meshes: ScanMesh[];
  refines: ReadonlySet<number>;
  /** The cut's labels, and each voxel's 1-based index among them on the conformed grid; 0 elsewhere. */
  labels: CutLabel[];
  cut: Uint16Array;
  citation: string;
  /** What made the lobules, as the manifest's level and the provenance name it. */
  label: string;
  source: string;
}

/** Where a level's lobules come from: the subject folder's file, or CerebNet run in this browser. */
export type LobuleOrigin = Pick<SubregionLevel, 'label' | 'source'>;

const FOLDER: LobuleOrigin = {
  label: 'CerebNet lobules from the subject folder',
  source: CEREBNET_SOURCE,
};

export const BROWSER_LOBULES: LobuleOrigin = {
  label: 'CerebNet lobules run in this browser',
  source:
    'cerebellar lobules by FastSurfer’s CerebNet (checkpoints v1.0.0, as ONNX with float16 weights) on onnxruntime-web’s WebGPU',
};

const BY_CODE = new Map(CEREBNET_LABELS.map((entry) => [entry.code, entry]));

async function readVolume(buffer: ArrayBuffer): Promise<NiftiImage> {
  try {
    return await readNifti(buffer);
  } catch (cause) {
    throw new ScanError('subregionFile', { file: CEREBNET_FILE, cause });
  }
}

/** The file's codes on the grid; a value CerebNet does not write is refused (`subregionLabels`). */
function fileCodes(values: Float32Array, known: ReadonlySet<number>): Uint16Array {
  const codes = new Uint16Array(values.length);
  let labelled = false;
  for (let i = 0; i < values.length; i++) {
    const value = values[i]!;
    if (value === 0) continue;
    if (!known.has(value)) throw new ScanError('subregionLabels', { file: CEREBNET_FILE });
    labelled = true;
    codes[i] = value;
  }
  if (!labelled) throw new ScanError('subjectData', { file: CEREBNET_FILE });
  return codes;
}

/**
 * The level of CerebNet's file `buffer`, on the conformed grid of the subject's labels `grid`
 * (`subregionGrid`), made as `origin` says: by FastSurfer in the folder unless an archive says the
 * browser labelled them. Null where the folder holds none.
 */
export async function subregionLevel(
  buffer: ArrayBuffer | undefined,
  grid: Pick<NiftiImage, 'shape' | 'voxelToWorld'>,
  origin: LobuleOrigin = FOLDER,
): Promise<SubregionLevel | null> {
  if (!buffer) return null;
  const volume = await readVolume(buffer);
  if (volume.volumes.length !== 1) throw new ScanError('subregionFile', { file: CEREBNET_FILE });
  if (!sameGrid(volume, grid)) throw new ScanError('subregionGrid', { file: CEREBNET_FILE });
  return lobuleLevel(fileCodes(volume.volumes[0]!, new Set(BY_CODE.keys())), origin);
}

/** The level of lobule `codes` on the conformed grid (FreeSurfer's, 0 elsewhere), from `origin`. */
export function lobuleLevel(codes: Uint16Array, origin: LobuleOrigin): SubregionLevel {
  const placed = placements(codes, GRID);
  const meshes: ScanMesh[] = [];
  const labels: CutLabel[] = [];
  const cutIndex = new Map<number, number>();
  for (const mesh of meshLabels(codes, GRID, BY_CODE.keys())) {
    const entry = BY_CODE.get(mesh.label)!;
    const { code, side } = entry;
    const id = `${SUBREGION_LEVEL}:${side}:${code}`;
    const { positions, index } = toWorld(mesh.positions, mesh.index);
    const { voxel_count, centroid_ras_mm, anchor_ras_mm } = placed.get(code)!;
    meshes.push({
      region: {
        id,
        label: side === 'midline' ? entry.names.en : `${entry.names.en} · ${side}`,
        source_name: entry.name,
        atlas: SUBREGION_LEVEL,
        hemisphere: side,
        source_label_id: code,
        kind: 'structure',
        display_names: entry.names,
        system_names: CEREBELLUM,
        family_names: CEREBELLUM,
        voxel_count,
        voxel_size_mm: [1, 1, 1],
        vertex_count: positions.length / 3,
        triangle_count: index.length / 3,
        surface_area_mm2: areaMm2(positions, index),
        segmentation_volume_mm3: voxel_count,
        centroid_ras_mm,
        anchor_ras_mm,
      },
      color: entry.color,
      positions,
      normals: vertexNormals(positions, index),
      index,
    });
    labels.push({
      source_label_id: code,
      name: entry.name,
      color: entry.color,
      hemisphere: side,
      kind: 'tissue',
      region_id: id,
    });
    cutIndex.set(code, labels.length);
  }
  const cut = new Uint16Array(codes.length);
  for (let i = 0; i < codes.length; i++) if (codes[i]) cut[i] = cutIndex.get(codes[i]!)!;
  return {
    meshes,
    refines: REFINES,
    labels,
    cut,
    citation: CEREBNET_CITATION,
    ...origin,
  };
}
