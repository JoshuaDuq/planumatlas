import { describe, expect, it } from 'vitest';
import { readManifest } from '../../engine/model/test-support.ts';
import { CEREBNET_LABELS } from './subregions.ts';

describe('a subject folder’s CerebNet lobules', () => {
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
