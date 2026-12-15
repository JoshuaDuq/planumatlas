import { expect, test } from 'vitest';
import type { ScanTractCatalog } from '../../diffusion/scan-catalog.ts';
import { ScanError } from '../scan-failure.ts';
import { buildTracts, type TractInput, type TractProvenance } from './build.ts';
import { rigid } from './fit.ts';
import { invertRigid, moved, multiply } from './lines.ts';
import { readTrk } from './trk.ts';

const N = 48;
const CORNER = [10, 12, 14];
// A conformed (LIA) grid's matrix to scanner millimetres, and the cropped labels' to the surfaces'.
const GRID_TO_SCANNER = [-1, 0, 0, 40, 0, 0, 1, -38, 0, -1, 0, 42, 0, 0, 0, 1];
const TO_SURFACE = [-1, 0, 0, 24, 0, 0, 1, -24, 0, -1, 0, 24, 0, 0, 0, 1];
// prettier-ignore
const CROP_TO_SCANNER = multiply(GRID_TO_SCANNER, [
  1, 0, 0, CORNER[0]!, 0, 1, 0, CORNER[1]!, 0, 0, 1, CORNER[2]!, 0, 0, 0, 1,
]);
/** Where the folder's frame lies in the scanner's: what the fit is to find. */
const PLACED = rigid([9, -5, 6, 4, -7, 5], [0, 0, 0]);

const rows = (m: number[]) => [0, 1, 2, 3].map((row) => m.slice(row * 4, row * 4 + 4));
const json = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer;
const parsed = <T>(buffer: ArrayBuffer) => JSON.parse(new TextDecoder().decode(buffer)) as T;
const gzip = (bytes: Uint8Array<ArrayBuffer>) =>
  new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();

/** Three bars of unequal length along the three axes, 3 voxels thick: no rotation maps them onto themselves. */
function bars(): Uint8Array {
  const mask = new Uint8Array(N ** 3);
  [26, 18, 10].forEach((length, axis) => {
    for (let step = 0; step < length; step++)
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++) {
          const voxel = [12, 14, 16];
          voxel[axis]! += step;
          voxel[(axis + 1) % 3]! += a;
          voxel[(axis + 2) % 3]! += b;
          mask[voxel[0]! + N * (voxel[1]! + N * voxel[2]!)] = 1;
        }
  });
  return mask;
}

/** A NIfTI-1 file of `mask` (uint8) on the grid `toWorld`. */
function nifti(mask: Uint8Array, toWorld: number[]): ArrayBuffer {
  const bytes = new Uint8Array(352 + mask.length);
  const view = new DataView(bytes.buffer);
  view.setInt32(0, 348, true);
  [3, N, N, N, 1, 1, 1, 1].forEach((size, index) => view.setInt16(40 + index * 2, size, true));
  view.setInt16(70, 2, true);
  view.setInt16(72, 8, true);
  [1, 1, 1, 1].forEach((size, index) => view.setFloat32(76 + index * 4, size, true));
  view.setFloat32(108, 352, true);
  view.setUint8(123, 2);
  view.setInt16(254, 1, true);
  toWorld.slice(0, 12).forEach((value, index) => view.setFloat32(280 + index * 4, value, true));
  bytes.set(new TextEncoder().encode('n+1\0'), 344);
  bytes.set(mask, 352);
  return bytes.buffer;
}

/** An MRtrix file of one streamline through `points` (xyz triplets). */
function tck(points: Float32Array): ArrayBuffer {
  const head = (offset: number) => `mrtrix tracks\ndatatype: Float32LE\nfile: . ${offset}\nEND\n`;
  const offset = head(100).length;
  const bytes = new Uint8Array(offset + (points.length + 6) * 4);
  bytes.set(new TextEncoder().encode(head(offset)));
  const view = new DataView(bytes.buffer, offset);
  [...points, NaN, NaN, NaN, Infinity, Infinity, Infinity].forEach((value, index) =>
    view.setFloat32(index * 4, value, true),
  );
  return bytes.buffer;
}

/** The scan: the bars as cerebral white matter in a block of cortex, in a cropped conformed grid. */
async function scan(dtype = '<u2') {
  const white = bars();
  const labels = new Uint16Array(N ** 3);
  for (let voxel = 0; voxel < labels.length; voxel++) {
    const [i, j, k] = [voxel % N, Math.floor(voxel / N) % N, Math.floor(voxel / N ** 2)];
    const inBlock = [i, j, k].every((at) => at >= 6 && at < 42);
    labels[voxel] = white[voxel] ? 2 : inBlock ? 3 : 0;
  }
  return {
    volumes: json({
      grid_to_scanner_ras_mm: rows(GRID_TO_SCANNER),
      segmentation: {
        shape: [N, N, N],
        dtype,
        order: 'F',
        voxel_spacing_mm: [1, 1, 1],
        voxel_to_surface_ras_mm: rows(TO_SURFACE),
        crop_corner_voxel: CORNER,
        source_shape: [80, 80, 80],
      },
    }),
    labels: await gzip(new Uint8Array(labels.buffer)),
  };
}

/** Crop voxels (xyz triplets) as the folder holds them: in its own frame. */
const inFolder = (voxels: number[]) =>
  moved(Float32Array.from(voxels), multiply(invertRigid(PLACED), CROP_TO_SCANNER));
/** The mask's grid: the scan's crop voxels, seen from the folder's frame. */
const mask = () => nifti(bars(), multiply(invertRigid(PLACED), CROP_TO_SCANNER));
// Along the long bar's middle, from 9 voxels before the block of cortex to the bar's end.
const along = Array.from({ length: 41 }, (_, step) => [step - 3, 15, 17]).flat();

async function input(tracks: TractInput['tracks'], others: string[] = []): Promise<TractInput> {
  return {
    folder: 'tractseg_output',
    masks: [{ name: 'bundle_segmentations/AF_left.nii.gz', buffer: mask() }],
    tracks,
    others,
    ...(await scan()),
  };
}

test('a folder’s tracts are fitted to the scan’s white matter, trimmed to its brain and listed', async () => {
  const shares: number[] = [];
  const files = await buildTracts(
    await input(
      [
        { bundle: 'AF_left', name: 'TOM_trackings/AF_left.tck', buffer: tck(inFolder(along)) },
        // A bundle that lies outside the scan's brain is not drawn.
        {
          bundle: 'CST_right',
          name: 'TOM_trackings/CST_right.tck',
          buffer: tck(inFolder([2, 2, 2, 3, 2, 2, 4, 2, 2])),
        },
      ],
      ['FX_left'],
    ),
    (share) => shares.push(share),
  );
  expect([...files.keys()].sort()).toEqual([
    'tracts/af.left.trk',
    'tracts/catalog.json',
    'tracts/provenance.json',
    'tracts/surface-space.json',
  ]);
  expect(parsed<ScanTractCatalog>(files.get('tracts/catalog.json')!)).toEqual({
    schema_version: 1,
    resample_step_mm: 0.5,
    bundles: [{ id: 'af-left', file: 'af.left.trk' }],
  });
  expect(shares.at(-1)).toBe(1);
  expect(shares).toEqual([...shares].sort((a, b) => a - b));

  const provenance = parsed<TractProvenance>(files.get('tracts/provenance.json')!);
  expect(provenance.fit.cost).toBeLessThan(0.1);
  expect(provenance.not_drawn).toEqual(['CST_right', 'FX_left']);
  expect(provenance.bundles).toHaveLength(1);
  expect(provenance.bundles[0]).toMatchObject({
    id: 'af-left',
    tractseg: 'AF_left',
    file: 'tracts/af.left.trk',
    input: 'TOM_trackings/AF_left.tck',
    streamlines: 1,
    dropped: 0,
  });
  // The trimmed line runs 31 voxels in the block, the last 25 of them in the bar.
  expect(provenance.bundles[0]!.white_matter_share).toBeGreaterThan(0.75);
  expect(provenance.bundles[0]!.white_matter_share).toBeLessThan(0.9);

  // The line starts where it enters the block of cortex and ends where it was drawn, in scanner mm.
  const { points, offsets } = readTrk(files.get('tracts/af.left.trk')!);
  expect(Array.from(offsets)).toEqual([0, points.length / 3]);
  const [first, last] = [points.subarray(0, 3), points.subarray(-3)];
  const wanted = moved(Float32Array.from([6, 15, 17, 37, 15, 17]), CROP_TO_SCANNER);
  for (let axis = 0; axis < 3; axis++) {
    expect(Math.abs(first[axis]! - wanted[axis]!)).toBeLessThan(0.3);
    expect(Math.abs(last[axis]! - wanted[3 + axis]!)).toBeLessThan(0.3);
  }
  expect(
    Math.hypot(points[3]! - points[0]!, points[4]! - points[1]!, points[5]! - points[2]!),
  ).toBeCloseTo(0.5, 1);

  // Scanner millimetres to the surfaces': through the cropped labels' voxels.
  const space = parsed<{ anatomy: string; scanner_ras_to_surface_ras: number[][] }>(
    files.get('tracts/surface-space.json')!,
  );
  expect(space.anatomy).toBe('your-scan');
  const voxel = [20, 5, 31];
  const scanner = moved(Float32Array.from(voxel), CROP_TO_SCANNER);
  const surface = moved(scanner, space.scanner_ras_to_surface_ras.flat());
  const direct = moved(Float32Array.from(voxel), TO_SURFACE);
  surface.forEach((value, axis) => expect(value).toBeCloseTo(direct[axis]!, 3));
});

test('a folder whose masks leave the fit undetermined is refused', async () => {
  // Seven voxels along the long bar's axis: any small move keeps them inside the white matter.
  const rod = new Uint8Array(N ** 3);
  for (let step = 9; step < 16; step++) rod[12 + step + N * (15 + N * 17)] = 1;
  const track = {
    bundle: 'AF_left',
    name: 'TOM_trackings/AF_left.tck',
    buffer: tck(inFolder(along)),
  };
  const partial = {
    ...(await input([track])),
    masks: [
      {
        name: 'bundle_segmentations/AF_left.nii.gz',
        buffer: nifti(rod, multiply(invertRigid(PLACED), CROP_TO_SCANNER)),
      },
    ],
  };
  await expect(buildTracts(partial)).rejects.toMatchObject({ code: 'tractFit' });
});

test('a folder none of whose bundles reaches the brain, or whose masks differ in grid, is refused', async () => {
  const outside = {
    bundle: 'AF_left',
    name: 'TOM_trackings/AF_left.tck',
    buffer: tck(inFolder([2, 2, 2, 3, 2, 2])),
  };
  await expect(buildTracts(await input([outside]))).rejects.toMatchObject({ code: 'tractFolder' });

  const other = { ...(await input([outside])) };
  other.masks.push({
    name: 'bundle_segmentations/CST_right.nii.gz',
    buffer: nifti(bars(), CROP_TO_SCANNER),
  });
  const refused = await buildTracts(other).catch((error: unknown) => error);
  expect(refused).toBeInstanceOf(ScanError);
  expect(refused).toMatchObject({
    code: 'tractFile',
    file: 'bundle_segmentations/CST_right.nii.gz',
  });
});

test('a tracking that is not a tract file is refused by its name', async () => {
  const bad = { bundle: 'AF_left', name: 'TOM_trackings/AF_left.trk', buffer: new ArrayBuffer(8) };
  await expect(buildTracts(await input([bad]))).rejects.toMatchObject({
    code: 'tractFile',
    file: 'TOM_trackings/AF_left.trk',
  });
});

test('labels that are not the scan’s 16-bit grid stop the build', async () => {
  const given = { ...(await input([])), ...(await scan('<u1')) };
  await expect(buildTracts(given)).rejects.toThrow('not 16-bit');
});
