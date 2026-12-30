// The NextBrain level of a scan from the folder FreeSurfer wrote, by the published level's rules
// (brain_model/labels/nextbrain.py, scripts/segment_nextbrain.py, config/model.yaml), except that a
// structure in pieces stays so: the atlas's surface needs a registration the folder does not hold.
import type { Region } from '../../../types/index.ts';
import { NEXTBRAIN_LEVEL } from '../../assets/local-anatomy.ts';
import { isNextbrainLabel } from '../../catalog/nextbrain-systems.ts';
import { readNifti, type NiftiImage } from '../../user-map/nifti.ts';
import { SMALL_MM3 } from '../../user-map/region-csv.ts';
import { placements, surfaceRas, toWorld, vertexNormals, type CutLabel } from '../anatomy.ts';
import { invert } from '../conform.ts';
import { glbRegion, writeGlb } from '../glb.ts';
import { DISPLAY_GEOMETRY, labelBoxes, meshLabels, SMOOTHING, type Dims } from '../mesh.ts';
import { mghToNifti } from '../mgh.ts';
import { isLesion } from '../mindsnap.ts';
import { ScanError } from '../scan-error.ts';
import { volumeFile } from '../volume-file.ts';
import { apply, multiply, scaled, type Matrix } from './affine.ts';
import { CUT_FILE, type NextbrainLevel } from './level.ts';
import { regionNotes } from './notes.ts';
import { SETTINGS } from './settings.ts';
import { mainPiece, tissueShapes } from './shapes.ts';

type Rgb = readonly [number, number, number];

const LABEL = 'NextBrain labels from the FreeSurfer folder';
const CITATION = 'https://doi.org/10.1038/s41586-025-09708-2; https://doi.org/10.1162/imag.a.1244';
/** Right-hemisphere labels are the left's plus this. */
const RIGHT = 10_000;
const SPACING_MM = 0.4;
/** Cut faces sample blocks of this many voxels an edge. */
const BLOCK = 2;
const MINIMUM_MESH_MM3 = 10;
const [MERGED] = SETTINGS.merged_labels;
const FIELDS = SETTINGS.fields.groups;
const isMerged = (code: number) => MERGED.labels.includes(code);
/** The most voxels a hemisphere's file may hold: 512 MB as FreeSurfer's float32 and its copy. */
const MOST_VOXELS = 64 * 2 ** 20;

/**
 * The deep structures both segmentations label, whose overlap says whether the folder is the scan's:
 * thalamus, caudate, putamen, pallidum, hippocampus and amygdala of each side. Their median Dice was
 * 0.84–0.93 for five brains' own folders and at most 0.30 for another's, or 0.75 with the two heads
 * moved to one centre. With both scans in one template's space another's reached 0.85, and passes.
 */
const COMPARED = [10, 11, 12, 13, 17, 18, 49, 50, 51, 52, 53, 54];
export const LEAST_OVERLAP = 0.75;

export interface NextbrainInput {
  left: ArrayBuffer;
  right: ArrayBuffer;
  lut: string;
  outlines: ArrayBuffer;
  /** The open scan's volumes.json and aseg.volume. */
  volumes: ArrayBuffer;
  labels: ArrayBuffer;
}

interface ScanVolumes {
  grid_to_scanner_ras_mm: number[][];
  segmentation: {
    shape: [number, number, number];
    dtype: string;
    order: string;
    crop_corner_voxel: [number, number, number];
  };
}

async function volumeOf(name: string, reading: Promise<NiftiImage>): Promise<NiftiImage> {
  let image;
  try {
    image = await reading;
  } catch (cause) {
    throw new ScanError('nextbrainRead', { file: name, cause });
  }
  if (image.volumes.length !== 1) throw new ScanError('nextbrainRead', { file: name });
  return image;
}

/** FreeSurfer's colour table: each code's name and colour. */
export function readLut(text: string): Map<number, { name: string; color: Rgb }> {
  const table = new Map<number, { name: string; color: Rgb }>();
  for (const line of text.split(/\r?\n/)) {
    const [code, name, ...color] = line.trim().split(/\s+/);
    if (!code || code.startsWith('#')) continue;
    const values = [code, ...color.slice(0, 3)].map(Number);
    if (values.length !== 4 || !values.every(Number.isInteger))
      throw new ScanError('nextbrainRead', { file: 'lut.txt' });
    table.set(values[0]!, { name: name!, color: [values[1]!, values[2]!, values[3]!] });
  }
  return table;
}

/**
 * The median Dice of the deep structures of the scan's labels and SuperSynth's, in scanner RAS, outside
 * a lesion outlined on the scan: SuperSynth labels it as anatomy.
 */
export function overlap(
  scan: { labels: Uint16Array; shape: Dims; toScanner: Matrix },
  outlines: NiftiImage,
): number {
  const both = new Map(COMPARED.map((code) => [code, 0]));
  const sizes = new Map(both);
  const add = (to: Map<number, number>, code: number) => {
    const count = to.get(code);
    if (count !== undefined) to.set(code, count + 1);
  };
  const m = multiply(invert(outlines.voxelToWorld), scan.toScanner);
  const [nx, ny, nz] = scan.shape;
  const [mx, my, mz] = outlines.shape;
  const [data] = outlines.volumes;
  let voxel = 0;
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++, voxel++) {
        const code = scan.labels[voxel]!;
        if (isLesion(code)) continue;
        const [x, y, z] = apply(m, i, j, k).map(Math.round) as [number, number, number];
        const inside = x >= 0 && y >= 0 && z >= 0 && x < mx && y < my && z < mz;
        const other = inside ? data![x + mx * (y + my * z)]! : 0;
        add(sizes, code);
        add(sizes, other);
        if (code === other) add(both, code);
      }
  const dice = COMPARED.map((code) => (2 * both.get(code)!) / Math.max(1, sizes.get(code)!));
  dice.sort((a, b) => a - b);
  return (dice[COMPARED.length / 2 - 1]! + dice[COMPARED.length / 2]!) / 2;
}

/**
 * Both hemispheres' labels on one 0.4 mm grid along the conformed grid's axes, by nearest neighbour:
 * `origin` is its first voxel in conformed voxels. A voxel both label takes the side whose own voxel
 * centre is nearer.
 */
export function join(
  sides: readonly { image: NiftiImage; offset: number }[],
  scannerToGrid: Matrix,
): { labels: Uint16Array; shape: Dims; origin: [number, number, number] } {
  const lower = [Infinity, Infinity, Infinity];
  const upper = [-Infinity, -Infinity, -Infinity];
  const placed = sides.map(({ image, offset }) => {
    const toGrid = multiply(scannerToGrid, image.voxelToWorld);
    const [data] = image.volumes;
    const box = { lower: [Infinity, Infinity, Infinity], upper: [-Infinity, -Infinity, -Infinity] };
    for (const { lower: low, upper: high } of labelBoxes(data!, image.shape).values())
      for (const x of [low[0], high[0]])
        for (const y of [low[1], high[1]])
          for (const z of [low[2], high[2]])
            apply(toGrid, x, y, z).forEach((value, axis) => {
              box.lower[axis] = Math.min(box.lower[axis]!, value);
              box.upper[axis] = Math.max(box.upper[axis]!, value);
            });
    box.lower.forEach((value, axis) => (lower[axis] = Math.min(lower[axis]!, value)));
    box.upper.forEach((value, axis) => (upper[axis] = Math.max(upper[axis]!, value)));
    return { data: data!, shape: image.shape, offset, box, toGrid };
  });
  // Whole blocks from a fixed lattice, a voxel clear of the labels on every side.
  const step = SPACING_MM * BLOCK;
  const origin = lower.map((value) => Math.floor((value - SPACING_MM) / step) * step) as [
    number,
    number,
    number,
  ];
  const shape = upper.map(
    (value, axis) => BLOCK * Math.ceil((value + SPACING_MM - origin[axis]!) / step + 1),
  ) as [number, number, number];
  const labels = new Uint16Array(shape[0] * shape[1] * shape[2]);
  const missOf = new Float32Array(labels.length);
  for (const { data, shape: size, offset, box, toGrid } of placed) {
    const m = multiply(invert(toGrid), [...scaled(SPACING_MM, origin), [0, 0, 0, 1]]);
    const from = box.lower.map((v, a) =>
      Math.max(0, Math.floor((v - origin[a]!) / SPACING_MM) - 1),
    );
    const to = box.upper.map((v, a) =>
      Math.min(shape[a]! - 1, Math.ceil((v - origin[a]!) / SPACING_MM) + 1),
    );
    for (let k = from[2]!; k <= to[2]!; k++)
      for (let j = from[1]!; j <= to[1]!; j++) {
        const row = shape[0] * (j + shape[1] * k);
        let [x, y, z] = apply(m, from[0]!, j, k);
        for (let i = from[0]!; i <= to[0]!; i++) {
          const [a, b, c] = [Math.round(x), Math.round(y), Math.round(z)];
          if (a >= 0 && b >= 0 && c >= 0 && a < size[0] && b < size[1] && c < size[2]) {
            const label = data[a + size[0] * (b + size[1] * c)]!;
            if (label) {
              const miss = (x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2;
              if (!labels[row + i] || miss < missOf[row + i]!) {
                labels[row + i] = label + offset;
                missOf[row + i] = miss;
              }
            }
          }
          x += m[0]![0]!;
          y += m[1]![0]!;
          z += m[2]![0]!;
        }
      }
  }
  return { labels, shape, origin };
}

/**
 * Each block's most frequent label, a tie going to the label rarer in the volume, then to the
 * smaller one (brain_model/labels/nextbrain.py `block_majority`). `shape` is whole blocks.
 */
export function blockMajority(labels: Uint16Array, [nx, ny, nz]: Dims) {
  const counts = new Uint32Array(0x10000);
  for (const label of labels) counts[label]!++;
  const shape = [nx / BLOCK, ny / BLOCK, nz / BLOCK] as [number, number, number];
  const out = new Uint16Array(shape[0] * shape[1] * shape[2]);
  const corners: number[] = [];
  for (let z = 0; z < BLOCK; z++)
    for (let y = 0; y < BLOCK; y++)
      for (let x = 0; x < BLOCK; x++) corners.push(x + nx * (y + ny * z));
  let at = 0;
  for (let k = 0; k < nz; k += BLOCK)
    for (let j = 0; j < ny; j += BLOCK)
      for (let i = 0; i < nx; i += BLOCK) {
        const first = i + nx * (j + ny * k);
        let best = labels[first]!;
        if (corners.some((corner) => labels[first + corner] !== best)) {
          let most = 0;
          for (const corner of corners) {
            const label = labels[first + corner]!;
            let votes = 0;
            for (const other of corners) if (labels[first + other] === label) votes++;
            const rarer =
              counts[label]! < counts[best]! || (counts[label] === counts[best] && label < best);
            if (votes > most || (votes === most && rarer)) [best, most] = [label, votes];
          }
        }
        out[at++] = best;
      }
  return { labels: out, shape };
}

/** Clears the labels of a volume (`toScan` its voxels to the scan's) in a lesion outlined on the scan. */
export function clearLesion(
  labels: Uint16Array | Float32Array,
  [nx, ny, nz]: Dims,
  toScan: Matrix,
  scan: { labels: Uint16Array; shape: Dims },
): void {
  if (!scan.labels.some(isLesion)) return;
  const [sx, sy, sz] = scan.shape;
  let voxel = 0;
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++, voxel++) {
        if (!labels[voxel]) continue;
        const [x, y, z] = apply(toScan, i, j, k).map(Math.round) as [number, number, number];
        if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) continue;
        if (isLesion(scan.labels[x + sx * (y + sy * z)]!)) labels[voxel] = 0;
      }
}

/**
 * White matter, the cerebellar cortical layers and the cortical parcels are cut labels alone,
 * whatever their size: they enclose the nuclei, and the cortex has surfaces of its own.
 */
const isBulk = (name: string) =>
  name.includes('ctx-') || name.includes('white_matter') || name.includes('_of_pva');

/**
 * The NextBrain level of the open scan. Refused where the folder's outlines do not lie on the scan's
 * structures: it is another scan's.
 */
export async function buildNextbrain(
  input: NextbrainInput,
  onProgress: (share: number) => void = () => {},
): Promise<NextbrainLevel> {
  const { grid_to_scanner_ras_mm: gridToScanner, segmentation } = JSON.parse(
    new TextDecoder().decode(input.volumes),
  ) as ScanVolumes;
  if (segmentation.dtype !== '<u2' || segmentation.order !== 'F')
    throw new Error('The scan’s labels are not 16-bit, in Fortran order.');
  const scan = new Uint16Array(
    await new Response(
      new Blob([input.labels]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer(),
  );
  const corner = [...scaled(1, segmentation.crop_corner_voxel), [0, 0, 0, 1]];
  const outlines = await volumeOf(
    'SuperSynth/segmentation.mgz',
    mghToNifti(input.outlines).then((nifti) => readNifti(nifti)),
  );
  const shared = overlap(
    { labels: scan, shape: segmentation.shape, toScanner: multiply(gridToScanner, corner) },
    outlines,
  );
  if (shared < LEAST_OVERLAP) throw new ScanError('nextbrainMatch');
  onProgress(0.1);

  const table = readLut(input.lut);
  const sides = [];
  for (const [side, offset] of [
    ['left', 0],
    ['right', RIGHT],
  ] as const) {
    const file = `seg.${side}.nii.gz`;
    const image = await volumeOf(file, readNifti(input[side], 'convert', MOST_VOXELS));
    let labelled = false;
    let last = 0;
    for (const value of image.volumes[0]!) {
      if (value === last) continue;
      last = value;
      if (value === 0) continue;
      if (!table.has(value) || !(isNextbrainLabel(value) || isMerged(value)))
        throw new ScanError('nextbrainLabels', { file });
      labelled = true;
    }
    if (!labelled) throw new ScanError('nextbrainLabels', { file });
    sides.push({ image, offset });
    onProgress(offset ? 0.4 : 0.25);
  }
  const { labels, shape, origin } = join(sides, invert(gridToScanner));
  sides.length = 0;
  const inScan = { labels: scan, shape: segmentation.shape };
  const gridToScan = invert(corner);
  clearLesion(
    labels,
    shape,
    multiply(gridToScan, [...scaled(SPACING_MM, origin), [0, 0, 0, 1]]),
    inScan,
  );
  clearLesion(
    outlines.volumes[0]!,
    outlines.shape,
    multiply(gridToScan, multiply(invert(gridToScanner), outlines.voxelToWorld)),
    inScan,
  );
  for (let voxel = 0; voxel < labels.length; voxel++) {
    const base = labels[voxel]! % RIGHT;
    if (isMerged(base)) labels[voxel] = labels[voxel]! - base + MERGED.label;
  }
  onProgress(0.55);

  const describe = (label: number) => {
    const right = label > RIGHT;
    const code = right ? label - RIGHT : label;
    const group = [MERGED, ...FIELDS].find((entry) => entry.label === code);
    const { name } = group ?? table.get(code)!;
    const { color } = table.get(group?.labels[0] ?? code)!;
    const hemisphere = right ? ('right' as const) : ('left' as const);
    return { code, name, color, hemisphere, id: `${NEXTBRAIN_LEVEL}:${hemisphere}:${label}` };
  };
  const gridVoxels = scaled(SPACING_MM, origin);
  const toGrid = (x: number, y: number, z: number) => apply(gridVoxels, x, y, z);
  const place = (of: Uint16Array) =>
    placements(of, shape, (x, y, z) => surfaceRas(...toGrid(x, y, z)));
  // A field's layers keep their own labels, for the cuts, and are drawn as the field alone.
  const fieldOf = new Uint16Array(0x10000);
  for (const field of FIELDS)
    for (const code of field.labels)
      for (const offset of [0, RIGHT]) fieldOf[code + offset] = field.label + offset;
  const fields = new Uint16Array(labels.length);
  for (let voxel = 0; voxel < labels.length; voxel++) fields[voxel] = fieldOf[labels[voxel]!]!;
  const placedLabels = place(labels);
  const placedFields = place(fields);
  const placed = new Map([...placedLabels, ...placedFields]);
  onProgress(0.7);
  const present = [...placedLabels.keys()].sort((a, b) => a - b);
  const volume = (label: number) => placed.get(label)!.voxel_count * SPACING_MM ** 3;
  const drawnFields = [...placedFields.keys()]
    .filter((label) => volume(label) >= MINIMUM_MESH_MM3)
    .sort((a, b) => a - b);
  const drawnLabels = present.filter(
    (label) =>
      !fieldOf[label] && volume(label) >= MINIMUM_MESH_MM3 && !isBulk(describe(label).name),
  );
  const solid = new Set([...drawnLabels, ...drawnFields]);
  // No volume or area is stated: the borders inside a nucleus group come from the atlas.
  const regions = new Map(
    [...present, ...drawnFields].map((label): [number, Region] => {
      const { code, name, hemisphere, id } = describe(label);
      const source_name = name.replace(/^ctx-[lr]h-/, '');
      const { centroid_ras_mm, anchor_ras_mm } = placed.get(label)!;
      const layers = placedFields.has(label) && present.filter((own) => fieldOf[own] === label);
      return [
        label,
        {
          id,
          label: `${source_name.replaceAll('_', ' ')} · ${hemisphere}`,
          source_name,
          source_published_name: `${hemisphere === 'left' ? 'Left' : 'Right'}-${name}`,
          atlas: NEXTBRAIN_LEVEL,
          hemisphere,
          source_label_id: layers ? null : label,
          ...(layers && {
            source_label_ids: layers,
            constituent_regions: layers.map((own) => describe(own).id),
          }),
          kind: solid.has(label) ? 'structure' : 'tissue-region',
          centroid_ras_mm,
          anchor_ras_mm,
          ...(volume(label) < SMALL_MM3 && { small: true }),
          notes: regionNotes(code),
        },
      ];
    }),
  );
  const tissue = tissueShapes(
    { labels, shape, toGrid: gridVoxels },
    {
      labels: outlines.volumes[0]!,
      shape: outlines.shape,
      toGrid: multiply(invert(gridToScanner), outlines.voxelToWorld),
    },
    new Map(drawnLabels.map((label) => [label, placed.get(label)!.centroid_ras_mm])),
    RIGHT,
  );
  const displacement = SMOOTHING.maximumDisplacement / SPACING_MM;
  const surfaces = [
    ...meshLabels(
      labels,
      shape,
      drawnLabels.filter((label) => !tissue.has(label)),
      displacement,
    ),
    ...meshLabels(fields, shape, drawnFields, displacement),
  ].map(({ label, positions, index }) => ({
    label,
    index,
    positions: positions.map((value, q) => origin[q % 3]! + SPACING_MM * value),
  }));
  for (const [label, { positions, index, anchor }] of tissue) {
    surfaces.push({ label, positions, index });
    regions.get(label)!.anchor_ras_mm = anchor;
  }
  const glb = writeGlb(
    surfaces.map(({ label, positions: voxels, index: wound }) => {
      const region = regions.get(label)!;
      const { positions, index } = toWorld(voxels, wound);
      region.vertex_count = positions.length / 3;
      region.triangle_count = index.length / 3;
      const { code, color } = describe(label);
      region.notes = regionNotes(code, {
        tissue: tissue.has(label),
        broken: mainPiece(positions, index) < SETTINGS.whole_shapes.minimum_main_piece,
      });
      return {
        name: region.id,
        // Cuts and the linked MRI rank overlapping structures by it; no sheet reads it.
        extras: { ...glbRegion(region), segmentation_volume_mm3: volume(label) },
        color,
        positions,
        normals: vertexNormals(positions, index),
        index,
      };
    }),
  );
  onProgress(0.9);

  const coarse = blockMajority(labels, shape);
  const cutLabels = [...new Set(coarse.labels)].sort((a, b) => a - b);
  if (cutLabels[0] !== 0) cutLabels.unshift(0);
  const valueOf = new Uint16Array(0x10000);
  cutLabels.forEach((label, value) => (valueOf[label] = value));
  const spacing_mm = SPACING_MM * BLOCK;
  const { compressed, record } = await volumeFile(
    CUT_FILE,
    coarse.labels.map((label) => valueOf[label]!),
    coarse.shape,
    toGrid((BLOCK - 1) / 2, (BLOCK - 1) / 2, (BLOCK - 1) / 2),
    { spacing_mm },
  );
  onProgress(1);
  const [x, y, z] = surfaceRas(...origin);
  return {
    regions: [...regions.values()],
    glb,
    level: {
      id: NEXTBRAIN_LEVEL,
      label: LABEL,
      voxel_to_surface_ras_mm: [
        [-SPACING_MM, 0, 0, x],
        [0, 0, SPACING_MM, y],
        [0, -SPACING_MM, 0, z],
        [0, 0, 0, 1],
      ],
      voxel_size_mm: [SPACING_MM, SPACING_MM, SPACING_MM],
      display_geometry: DISPLAY_GEOMETRY,
    },
    cutAtlas: {
      id: NEXTBRAIN_LEVEL,
      label: LABEL,
      citation: CITATION,
      surface: false,
      procedure: 'atlas-estimate',
    },
    tissues: {
      ...record,
      labels: cutLabels.map((label): CutLabel => {
        if (!label)
          return {
            source_label_id: 0,
            name: 'Unknown',
            color: [0, 0, 0],
            hemisphere: 'midline',
            kind: 'tissue',
            region_id: null,
          };
        const { name, color, hemisphere, id } = describe(label);
        return {
          source_label_id: label,
          name: `${hemisphere === 'left' ? 'Left' : 'Right'}-${name}`,
          color,
          hemisphere,
          kind: 'tissue',
          region_id: id,
        };
      }),
    },
    volume: compressed,
  };
}
