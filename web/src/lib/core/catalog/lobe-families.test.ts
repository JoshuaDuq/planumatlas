import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Region } from '../../types/index.ts';
import { FAMILY_ATLAS, familyColor } from './lobe-families.ts';
import { anatomies, readModel } from './test-support.ts';

const regions = readModel<{ regions: Region[] }>(`${anatomies.default}/manifest.json`).regions;
const of = (atlas: string) => regions.filter((region) => region.atlas === atlas);

test('every published region of the atlas, the teaching set and the arousal nuclei has a family colour', () => {
  for (const atlas of [FAMILY_ATLAS, 'learning', 'aan']) {
    const drawn = of(atlas).filter((region) => region.kind !== 'non-region');
    assert.ok(drawn.length > 10, atlas);
    assert.deepEqual(
      drawn.filter((region) => !familyColor(region)).map((region) => region.id),
      [],
      atlas,
    );
  }
});

test('the medial wall and the regions of other atlases and detail levels keep their published colour', () => {
  const wall = of(FAMILY_ATLAS).find((region) => region.kind === 'non-region')!;
  for (const region of [wall, of('hcp-mmp')[0]!, of('aseg')[0]!, of('nextbrain')[0]!]) {
    assert.equal(familyColor(region), null, region.id);
  }
});

test('a region has one colour on both sides', () => {
  const sided = (id: string) => familyColor(regions.find((region) => region.id === id)!);
  assert.deepEqual(sided('learning:left:caudate'), [207, 156, 94]);
  assert.deepEqual(sided('learning:right:caudate'), [207, 156, 94]);
  assert.deepEqual(sided('learning:lobule-vi-left'), sided('learning:lobule-vi-right'));
});
