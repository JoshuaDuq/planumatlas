import { describe, expect, it } from 'vitest';
import { readManifest } from '../../engine/model/test-support.ts';
import { VOXEL_TO_SURFACE } from './anatomy.ts';
import { NIFTI_HEADER_BYTES, writeNiftiHeader } from './mgh.ts';
import { CEREBNET_FILE, CEREBNET_LABELS, subregionLevel } from './subregions.ts';

describe('a subject folder’s CerebNet lobules', () => {
  const grid = {
    shape: [2, 2, 2] as [number, number, number],
    voxelToWorld: VOXEL_TO_SURFACE.map((row) => [...row]),
  };
  function volume(frames: number) {
    const bytes = new Uint8Array(NIFTI_HEADER_BYTES + 8 * 4 * frames);
    writeNiftiHeader(bytes, grid.shape, [1, 1, 1], { nifti: 16, bytes: 4 }, grid.voxelToWorld);
    const view = new DataView(bytes.buffer);
    if (frames > 1) {
      view.setInt16(40, 4, true);
      view.setInt16(48, frames, true);
    }
    return view;
  }

  it('refuses multiple frames instead of reading just the first', async () => {
    await expect(subregionLevel(volume(2).buffer, grid)).rejects.toMatchObject({
      code: 'subregionFile',
      file: CEREBNET_FILE,
    });
  });

  it('refuses a missing label even in the background', async () => {
    const image = volume(1);
    image.setFloat32(NIFTI_HEADER_BYTES, NaN, true);
    await expect(subregionLevel(image.buffer, grid)).rejects.toMatchObject({
      code: 'subregionLabels',
      file: CEREBNET_FILE,
    });
  });

  it('refuses an empty level that would hide the cerebellum', async () => {
    await expect(subregionLevel(volume(1).buffer, grid)).rejects.toMatchObject({
      code: 'subjectData',
      file: CEREBNET_FILE,
    });
  });

  it('are named as the teaching set names them', async () => {
    const teaching = (await readManifest('cdmd')).regions.filter(
      ({ source_atlas }) => source_atlas === 'cerebnet',
    );
    const lobules = CEREBNET_LABELS.filter(({ code }) => code > 600);
    expect(lobules).toHaveLength(teaching.length);
    for (const { code, names } of lobules) {
      const record = teaching.find(({ source_label_ids }) => source_label_ids?.includes(code));
      expect(names, `${code}`).toEqual(record!.display_names);
    }
  });
});
