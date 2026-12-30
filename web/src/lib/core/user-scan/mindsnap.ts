// brainchop's mindsnap classes as FreeSurfer codes and Planum regions.
import type { Region } from '../../types/index.ts';

type Rgb = readonly [number, number, number];

const desikan = (offset: number) =>
  // aparc's colour table skips 4, corpus callosum.
  [1, 2, 3, ...Array.from({ length: 31 }, (_, i) => i + 5)].map((n) => offset + n);

/** FreeSurfer code of each mindsnap class, in `MODELS.mindsnap.colormap.labels` order. */
export const MINDSNAP_CODES: readonly number[] = [
  0,
  ...desikan(1000),
  ...desikan(2000),
  10,
  49,
  11,
  50,
  12,
  51,
  13,
  52,
  17,
  53,
  18,
  54,
  26,
  58,
  28,
  60,
  2,
  41,
  4,
  5,
  43,
  44,
  14,
  15,
  24,
  16,
  7,
  46,
  8,
  47,
  251,
  252,
  253,
  254,
  255,
];

/** FreeSurferColorLUT's names and colours of the aseg codes mindsnap labels, as CDMD publishes them. */
export const ASEG_LABELS: ReadonlyMap<number, { name: string; color: Rgb }> = new Map(
  (
    [
      [2, 'Left-Cerebral-White-Matter', [245, 245, 245]],
      [4, 'Left-Lateral-Ventricle', [120, 18, 134]],
      [5, 'Left-Inf-Lat-Vent', [196, 58, 250]],
      [7, 'Left-Cerebellum-White-Matter', [220, 248, 164]],
      [8, 'Left-Cerebellum-Cortex', [230, 148, 34]],
      [10, 'Left-Thalamus-Proper', [0, 118, 14]],
      [11, 'Left-Caudate', [122, 186, 220]],
      [12, 'Left-Putamen', [236, 13, 176]],
      [13, 'Left-Pallidum', [12, 48, 255]],
      [14, '3rd-Ventricle', [204, 182, 142]],
      [15, '4th-Ventricle', [42, 204, 164]],
      [16, 'Brain-Stem', [119, 159, 176]],
      [17, 'Left-Hippocampus', [220, 216, 20]],
      [18, 'Left-Amygdala', [103, 255, 255]],
      [24, 'CSF', [60, 60, 60]],
      [26, 'Left-Accumbens-area', [255, 165, 0]],
      [28, 'Left-VentralDC', [165, 42, 42]],
      [41, 'Right-Cerebral-White-Matter', [245, 245, 245]],
      [43, 'Right-Lateral-Ventricle', [120, 18, 134]],
      [44, 'Right-Inf-Lat-Vent', [196, 58, 250]],
      [46, 'Right-Cerebellum-White-Matter', [220, 248, 164]],
      [47, 'Right-Cerebellum-Cortex', [230, 148, 34]],
      [49, 'Right-Thalamus-Proper', [0, 118, 14]],
      [50, 'Right-Caudate', [122, 186, 220]],
      [51, 'Right-Putamen', [236, 13, 176]],
      [52, 'Right-Pallidum', [13, 48, 255]],
      [53, 'Right-Hippocampus', [220, 216, 20]],
      [54, 'Right-Amygdala', [103, 255, 255]],
      [58, 'Right-Accumbens-area', [255, 165, 0]],
      [60, 'Right-VentralDC', [165, 42, 42]],
      [251, 'CC_Posterior', [0, 0, 64]],
      [252, 'CC_Mid_Posterior', [0, 0, 112]],
      [253, 'CC_Central', [0, 0, 160]],
      [254, 'CC_Mid_Anterior', [0, 0, 208]],
      [255, 'CC_Anterior', [0, 0, 255]],
    ] as const
  ).map(([code, name, color]) => [code, { name, color }]),
);

/** aparc's names and colours by colour-table index, the same in both hemispheres. */
export const DESIKAN_LABELS: ReadonlyMap<number, { name: string; color: Rgb }> = new Map(
  (
    [
      [1, 'bankssts', [25, 100, 40]],
      [2, 'caudalanteriorcingulate', [125, 100, 160]],
      [3, 'caudalmiddlefrontal', [100, 25, 0]],
      [5, 'cuneus', [220, 20, 100]],
      [6, 'entorhinal', [220, 20, 10]],
      [7, 'fusiform', [180, 220, 140]],
      [8, 'inferiorparietal', [220, 60, 220]],
      [9, 'inferiortemporal', [180, 40, 120]],
      [10, 'isthmuscingulate', [140, 20, 140]],
      [11, 'lateraloccipital', [20, 30, 140]],
      [12, 'lateralorbitofrontal', [35, 75, 50]],
      [13, 'lingual', [225, 140, 140]],
      [14, 'medialorbitofrontal', [200, 35, 75]],
      [15, 'middletemporal', [160, 100, 50]],
      [16, 'parahippocampal', [20, 220, 60]],
      [17, 'paracentral', [60, 220, 60]],
      [18, 'parsopercularis', [220, 180, 140]],
      [19, 'parsorbitalis', [20, 100, 50]],
      [20, 'parstriangularis', [220, 60, 20]],
      [21, 'pericalcarine', [120, 100, 60]],
      [22, 'postcentral', [220, 20, 20]],
      [23, 'posteriorcingulate', [220, 180, 220]],
      [24, 'precentral', [60, 20, 220]],
      [25, 'precuneus', [160, 140, 180]],
      [26, 'rostralanteriorcingulate', [80, 20, 140]],
      [27, 'rostralmiddlefrontal', [75, 50, 125]],
      [28, 'superiorfrontal', [20, 220, 160]],
      [29, 'superiorparietal', [20, 180, 140]],
      [30, 'superiortemporal', [140, 220, 220]],
      [31, 'supramarginal', [80, 160, 20]],
      [32, 'frontalpole', [100, 0, 100]],
      [33, 'temporalpole', [70, 20, 170]],
      [34, 'transversetemporal', [150, 150, 200]],
      [35, 'insula', [255, 192, 32]],
    ] as const
  ).map(([index, name, color]) => [index, { name, color }]),
);

/**
 * A lesion outlined on the scan (lesion/), by side: FreeSurferColorLUT's codes and names, in a colour
 * no other structure has. MindSnap labels none.
 */
export const LESION_CODES: Record<'left' | 'right', number> = { left: 25, right: 57 };
const LESION_COLOR: Rgb = [238, 136, 255];
const LESION_LABELS = new Map([
  [LESION_CODES.left, { name: 'Left-Lesion', color: LESION_COLOR }],
  [LESION_CODES.right, { name: 'Right-Lesion', color: LESION_COLOR }],
]);

export const isLesion = (code: number) => LESION_LABELS.has(code);

/** An aseg structure's name and colour, a lesion's included. */
export const asegLabel = (code: number) => ASEG_LABELS.get(code) ?? LESION_LABELS.get(code);

/** The grey CDMD's medial wall ("Unknown") is drawn in. */
export const UNKNOWN_COLOR: Rgb = [128, 128, 128];

const LEFT = new Set([2, 4, 5, 7, 8, 10, 11, 12, 13, 17, 18, 25, 26, 28]);
const RIGHT = new Set([41, 43, 44, 46, 47, 49, 50, 51, 52, 53, 54, 57, 58, 60]);
// Labelled by mindsnap but not drawn as a region by Planum's aseg anatomy.
const UNDRAWN = new Set([2, 41, 24]);

export type Side = Region['hemisphere'];

export const isCortex = (code: number) =>
  (code > 1000 && code < 1036) || (code > 2000 && code < 2036);

/** The side an aseg code names, or midline. */
export const asegSide = (code: number): Side =>
  LEFT.has(code) ? 'left' : RIGHT.has(code) ? 'right' : 'midline';

/** The Planum region id a FreeSurfer code is drawn as, or undefined for white matter and CSF. */
export function regionId(code: number): string | undefined {
  if (code > 1000 && code < 1036) return `desikan:left:${code - 1000}`;
  if (code > 2000 && code < 2036) return `desikan:right:${code - 2000}`;
  if (!code || UNDRAWN.has(code)) return undefined;
  return `aseg:${asegSide(code)}:${code}`;
}

/** The manifest record of a FreeSurfer code's region, as brain_model/build.py describes it. */
export function describeRegion(code: number): Region {
  if (isCortex(code)) {
    const hemisphere = code < 2000 ? 'left' : 'right';
    const index = code % 1000;
    const { name } = DESIKAN_LABELS.get(index)!;
    return {
      id: regionId(code)!,
      label: `${name} · ${hemisphere}`,
      source_name: name,
      atlas: 'desikan',
      hemisphere,
      source_label_id: index,
      kind: 'cortex',
    };
  }
  const { name } = asegLabel(code)!;
  return {
    id: regionId(code)!,
    label: name.replaceAll('-', ' '),
    source_name: name,
    atlas: 'aseg',
    hemisphere: asegSide(code),
    source_label_id: code,
    kind: 'structure',
  };
}

/** The medial wall of one hemisphere's cortex: surface no Desikan parcel labels. */
export function unknownRegion(hemisphere: 'left' | 'right'): Region {
  return {
    id: `desikan:${hemisphere}:-1`,
    label: `Unknown · ${hemisphere}`,
    source_name: 'Unknown',
    atlas: 'desikan',
    hemisphere,
    source_label_id: -1,
    kind: 'non-region',
  };
}
