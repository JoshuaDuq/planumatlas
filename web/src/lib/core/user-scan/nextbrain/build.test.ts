import { expect, test } from 'vitest';
import type { NiftiImage } from '../../user-map/nifti.ts';
import { GRID_TO_SCANNER } from '../files-test-support.ts';
import { readGlb } from '../glb.ts';
import {
  blockMajority,
  buildNextbrain,
  join,
  overlap,
  readLut,
  type NextbrainInput,
} from './build.ts';

type Triple = [number, number, number];
const json = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer;
const through = (bytes: BufferSource, stream: CompressionStream | DecompressionStream) =>
  new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer();

/** A box of `size` voxels an edge at `from`, set to `label`. */
function box(
  data: Float32Array | Int32Array,
  [nx, ny]: Triple,
  from: Triple,
  size: Triple,
  label: number,
) {
  for (let k = 0; k < size[2]; k++)
    for (let j = 0; j < size[1]; j++)
      for (let i = 0; i < size[0]; i++)
        data[from[0] + i + nx * (from[1] + j + ny * (from[2] + k))] = label;
}

/** A hemisphere's file as FreeSurfer writes one: float32 at 0.4 mm along L, I and A. */
const SIDE: Triple = [40, 30, 30];
const AT = [100, 104, 104];
function side(
  boxes: [from: Triple, size: Triple, label: number][],
  i0: number,
): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(352 + 4 * SIDE[0] * SIDE[1] * SIDE[2]);
  const view = new DataView(bytes.buffer);
  view.setInt32(0, 348, true);
  [3, ...SIDE, 1, 1, 1, 1].forEach((size, n) => view.setInt16(40 + n * 2, size, true));
  view.setInt16(70, 16, true);
  view.setInt16(72, 32, true);
  [1, 0.4, 0.4, 0.4].forEach((size, n) => view.setFloat32(76 + n * 4, size, true));
  view.setFloat32(108, 352, true);
  view.setUint8(123, 2);
  view.setInt16(254, 1, true);
  // Its first voxel lies on the scan's voxel (i0, 104, 104).
  const affine = [-0.4, 0, 0, 131 - i0, 0, 0, 0.4, AT[2]! - 132, 0, -0.4, 0, 133 - AT[1]!];
  affine.forEach((value, n) => view.setFloat32(280 + n * 4, value, true));
  bytes.set(new TextEncoder().encode('n+1\0'), 344);
  const data = new Float32Array(bytes.buffer, 352);
  for (const [from, size, label] of boxes) box(data, SIDE, from, size, label);
  return through(bytes, new CompressionStream('gzip'));
}

const CODES = [10, 11, 12, 13, 17, 18, 49, 50, 51, 52, 53, 54];
const CROP: Triple = [60, 40, 24];
const CORNER: Triple = [90, 95, 98];
const LUT = [
  '# code name r g b a',
  '7 white_matter_of_forebrain 245 245 245 0',
  '215 lateral_nucleus 10 20 30 0',
  '216 tiny_nucleus 1 2 3 0',
  '310 substantia_nigra_reticulata 9 9 9 0',
  '352 substantia_nigra_compacta 40 50 60 0',
  '2035 ctx-rh-insula 70 80 90 0',
].join('\n');

/** The scan's deep structures, one box each, as its labels (and SuperSynth's, moved `by` voxels). */
function structures(by = 0): Int32Array {
  const data = new Int32Array(CROP[0] * CROP[1] * CROP[2]);
  CODES.forEach((code, n) =>
    box(data, CROP, [2 + 9 * (n % 6) + by, 4 + 16 * Math.floor(n / 6), 8], [6, 6, 6], code),
  );
  return data;
}

/** SuperSynth's segmentation as FreeSurfer writes it: int32, big-endian, on the scan's own voxels. */
function outlines(by = 0): Promise<ArrayBuffer> {
  const data = structures(by);
  const bytes = new Uint8Array(284 + 4 * data.length);
  const view = new DataView(bytes.buffer);
  [1, ...CROP, 1, 1, 0].forEach((value, n) => view.setInt32(n * 4, value));
  view.setInt16(28, 1);
  const centre = CORNER.map((corner, axis) => corner + CROP[axis]! / 2);
  const ras = GRID_TO_SCANNER.slice(0, 3).map(
    ([a, b, c, d]) => a! * centre[0]! + b! * centre[1]! + c! * centre[2]! + d!,
  );
  [1, 1, 1, -1, 0, 0, 0, 0, -1, 0, 1, 0, ...ras].forEach((value, n) =>
    view.setFloat32(30 + n * 4, value),
  );
  data.forEach((value, n) => view.setInt32(284 + n * 4, value));
  return through(bytes, new CompressionStream('gzip'));
}

async function input(change: Partial<NextbrainInput> = {}): Promise<NextbrainInput> {
  return {
    left: await side(
      [
        [[0, 0, 0], [20, 20, 4], 7],
        [[4, 6, 8], [8, 8, 8], 215],
        [[14, 6, 8], [2, 2, 2], 216],
        [[20, 6, 8], [4, 8, 8], 352],
        [[24, 6, 8], [4, 8, 8], 310],
      ],
      AT[0]!,
    ),
    right: await side(
      [
        [[4, 6, 8], [8, 8, 8], 215],
        [[20, 6, 8], [8, 8, 8], 2035],
      ],
      140,
    ),
    lut: LUT,
    outlines: await outlines(),
    volumes: json({
      grid_to_scanner_ras_mm: GRID_TO_SCANNER,
      segmentation: { shape: CROP, dtype: '<u2', order: 'F', crop_corner_voxel: CORNER },
    }),
    labels: await through(Uint16Array.from(structures()), new CompressionStream('gzip')),
    ...change,
  };
}

test('a folder’s labels become the scan’s NextBrain level, by the published level’s rules', async () => {
  const shares: number[] = [];
  const level = await buildNextbrain(await input(), (share) => shares.push(share));
  expect(shares.at(-1)).toBe(1);
  expect(shares).toEqual([...shares].sort((a, b) => a - b));

  // White matter, cortex and what is under 10 mm³ are cut labels alone; 352 and 310 are one.
  expect(level.regions.map(({ id, kind }) => [id, kind])).toEqual([
    ['nextbrain:left:7', 'tissue-region'],
    ['nextbrain:left:215', 'structure'],
    ['nextbrain:left:216', 'tissue-region'],
    ['nextbrain:left:9001', 'structure'],
    ['nextbrain:right:10215', 'structure'],
    ['nextbrain:right:12035', 'tissue-region'],
  ]);
  // 102.4 mm³ of white matter; every other label here is under 100.
  expect(level.regions.map(({ small }) => small)).toEqual([undefined, ...Array(5).fill(true)]);
  const [, lateral, , nigra, , insula] = level.regions;
  expect(lateral).toMatchObject({
    label: 'lateral nucleus · left',
    source_name: 'lateral_nucleus',
    source_published_name: 'Left-lateral_nucleus',
    source_label_id: 215,
    hemisphere: 'left',
    notes: { en: 'Estimated by fitting an atlas to your scan. Not for diagnosis or targeting.' },
  });
  expect(insula).toMatchObject({
    source_name: 'insula',
    source_published_name: 'Right-ctx-rh-insula',
  });
  expect(nigra!.notes!.en).toMatch(
    /^Estimated by fitting an atlas to your scan\. Not for diagnosis or targeting\. Draws/,
  );
  // A cut says the labels are estimated, not segmented.
  expect(level.cutAtlas.procedure).toBe('atlas-estimate');
  // No region states a volume or a count: Statistics and the tables would read it as measured.
  for (const region of level.regions) {
    expect(region).not.toHaveProperty('segmentation_volume_mm3');
    expect(region).not.toHaveProperty('voxel_count');
    expect(region.notes!.fr).toMatch(
      /^Estimée en ajustant un atlas à votre IRM\. Ni pour le diagnostic, ni pour le ciblage\./,
    );
  }

  // The box's centre: the scan's voxel (100 + 0.4·7.5, …), at surface RAS (128 − i, k − 128, 128 − j).
  const centre = [128 - 103, 104 + 0.4 * 11.5 - 128, 128 - (104 + 0.4 * 9.5)];
  lateral!.centroid_ras_mm!.forEach((value, axis) => expect(value).toBeCloseTo(centre[axis]!, 5));

  const meshes = readGlb(level.glb);
  expect(meshes.map(({ name, color, extras }) => [name, color, extras])).toEqual([
    [
      'nextbrain:left:215',
      [10, 20, 30],
      expect.objectContaining({ region_id: 'nextbrain:left:215', kind: 'structure' }),
    ],
    ['nextbrain:left:9001', [40, 50, 60], expect.anything()],
    ['nextbrain:right:10215', [10, 20, 30], expect.anything()],
  ]);
  // Cuts rank overlapping structures by the mesh's own figure.
  expect((meshes[0]!.extras as Record<string, number>)['segmentation_volume_mm3']).toBeCloseTo(
    512 * 0.4 ** 3,
    6,
  );
  // World metres: x right, y up, z back. The mesh lies about the same centre.
  const { positions } = meshes[0]!;
  [centre[0]!, centre[2]!, -centre[1]!].forEach((value, axis) => {
    const on = positions.filter((_, n) => n % 3 === axis).map((v) => v * 1000);
    expect((Math.min(...on) + Math.max(...on)) / 2).toBeCloseTo(value, 2);
    // Smoothed, it still parts the box's own outer voxel centres from the next ones out.
    expect(Math.max(...on) - Math.min(...on)).toBeGreaterThan(7 * 0.4);
    expect(Math.max(...on) - Math.min(...on)).toBeLessThan(9 * 0.4);
  });

  // The cut's volume: 0.8 mm voxels that index the labels, at the same place.
  const {
    labels,
    shape,
    voxel_to_surface_ras_mm: affine,
  } = level.tissues as typeof level.tissues & {
    shape: Triple;
    voxel_to_surface_ras_mm: number[][];
  };
  expect(labels.map(({ name }) => name)).toEqual([
    'Unknown',
    'Left-white_matter_of_forebrain',
    'Left-lateral_nucleus',
    'Left-tiny_nucleus',
    'Left-substantia_nigra',
    'Right-lateral_nucleus',
    'Right-ctx-rh-insula',
  ]);
  const cut = new Uint16Array(await through(level.volume, new DecompressionStream('gzip')));
  expect(cut).toHaveLength(shape[0] * shape[1] * shape[2]);
  const sum = [0, 0, 0];
  let count = 0;
  cut.forEach((value, voxel) => {
    if (labels[value]!.region_id !== 'nextbrain:left:215') return;
    const at = [
      voxel % shape[0],
      Math.floor(voxel / shape[0]) % shape[1],
      Math.floor(voxel / shape[0] / shape[1]),
    ];
    count++;
    for (let r = 0; r < 3; r++)
      sum[r]! +=
        affine[r]![0]! * at[0]! +
        affine[r]![1]! * at[1]! +
        affine[r]![2]! * at[2]! +
        affine[r]![3]!;
  });
  expect(count).toBe(64);
  sum.forEach((value, axis) => expect(value / count).toBeCloseTo(centre[axis]!, 5));
});

test('a folder of another scan is refused, by where its deep structures lie', async () => {
  // Three of six voxels off: each structure's Dice is 0.5.
  await expect(buildNextbrain(await input({ outlines: await outlines(3) }))).rejects.toMatchObject({
    code: 'nextbrainMatch',
  });
  // One voxel off, 0.83, is what two segmentations of one scan differ by.
  await expect(buildNextbrain(await input({ outlines: await outlines(1) }))).resolves.toBeTruthy();
});

test('a structure one segmentation lacks counts as no overlap', () => {
  const scan = { labels: Uint16Array.from(structures()), shape: CROP, toScanner: GRID_TO_SCANNER };
  const data = Float32Array.from(structures());
  const image = {
    shape: CROP,
    voxelToWorld: GRID_TO_SCANNER,
    volumes: [data],
  } as unknown as NiftiImage;
  expect(overlap(scan, image)).toBe(1);
  const lacking = data.map((code) => (code > 13 ? 0 : code));
  expect(overlap(scan, { ...image, volumes: [lacking] })).toBe(0);
});

test('a file that cannot be read, or that holds a label its table lacks or none, is named', async () => {
  const refused = async (change: Partial<NextbrainInput>) =>
    expect(buildNextbrain(await input(change))).rejects;
  const whole = (await input()).right;
  await (
    await refused({ right: whole.slice(0, whole.byteLength / 2) })
  ).toMatchObject({ code: 'nextbrainRead', file: 'seg.right.nii.gz' });
  await (
    await refused({ outlines: json('not a volume') })
  ).toMatchObject({ code: 'nextbrainRead', file: 'SuperSynth/segmentation.mgz' });
  await (
    await refused({ lut: LUT.replace('216 tiny', '202 tiny') })
  ).toMatchObject({ code: 'nextbrainLabels', file: 'seg.left.nii.gz' });
  // A name in the table does not make a label one of NextBrain's: the app has no place for it.
  await (
    await refused({
      left: await side([[[4, 6, 8], [8, 8, 8], 999]], AT[0]!),
      lut: `${LUT}\n999 lesion 1 1 1 0`,
    })
  ).toMatchObject({ code: 'nextbrainLabels', file: 'seg.left.nii.gz' });
  await (
    await refused({ right: await side([], 140) })
  ).toMatchObject({ code: 'nextbrainLabels', file: 'seg.right.nii.gz' });
  expect(() => readLut('215 lateral_nucleus ten 20 30')).toThrow(
    expect.objectContaining({ code: 'nextbrainRead', file: 'lut.txt' }),
  );
});

test('a voxel both hemispheres label goes to the side whose own voxel lies nearer', () => {
  const identity = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
  ];
  // One labelled voxel at (3, 3, 3) of a 0.4 mm grid that starts `off` mm along x.
  const image = (off: number) => {
    const data = new Float32Array(7 ** 3);
    data[3 + 7 * (3 + 7 * 3)] = 1;
    const voxelToWorld = [
      [0.4, 0, 0, 40 + off],
      [0, 0.4, 0, 40],
      [0, 0, 0.4, 40],
      [0, 0, 0, 1],
    ];
    return { shape: [7, 7, 7], voxelToWorld, volumes: [data] } as unknown as NiftiImage;
  };
  for (const [left, right, winner] of [
    [0, 0.12, 1],
    [0.12, 0, 10_001],
  ] as const) {
    const sides = [
      { image: image(left), offset: 0 },
      { image: image(right), offset: 10_000 },
    ];
    for (const order of [sides, [...sides].reverse()]) {
      const { labels, shape, origin } = join(order, identity);
      expect(new Set(labels)).toEqual(new Set([0, winner]));
      const at = labels.findIndex(Boolean);
      const x = origin[0] + 0.4 * (at % shape[0]);
      expect(x).toBeCloseTo(41.2, 5);
      expect(shape.every((size) => size % 2 === 0)).toBe(true);
    }
  }
});

test('a block takes its most frequent label; a tie goes to the rarer, then the smaller', () => {
  /** Rows of voxels along x, each filling its column of the blocks' other two axes. */
  const majority = (columns: number[]) => {
    const n = columns.length;
    const labels = Uint16Array.from({ length: n * 4 }, (_, voxel) => columns[voxel % n]!);
    return blockMajority(labels, [n, 2, 2]);
  };
  // 7 fills three columns, 4 and 9 two each, 0 one.
  const { labels, shape } = majority([7, 4, 7, 7, 4, 9, 9, 0]);
  expect(shape).toEqual([4, 1, 1]);
  expect([...labels]).toEqual([4, 7, 4, 0]);
  // Five voxels of 7 win over three of the rarer 4.
  const eight = Uint16Array.from([7, 7, 7, 7, 7, 4, 4, 4]);
  expect([...blockMajority(eight, [2, 2, 2]).labels]).toEqual([7]);
});
