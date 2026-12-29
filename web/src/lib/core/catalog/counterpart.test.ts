import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import type { Region } from '../../types/index.ts';
import { manifests } from '../clinical/test-support.ts';
import { counterpartOn, partsOn } from './counterpart.ts';
import { belongsToDetail } from './visibility.ts';

describe.each(manifests)('a structure on another internal anatomy level, %s', (_name, manifest) => {
  const regions = new Map(manifest.regions.map((region) => [region.id, region]));
  const levels = manifest.detail_levels.map((level) => level.id);
  const get = (id: string) => regions.get(id)!;
  const on = (id: string, detail: string) => counterpartOn(get(id), detail, regions)?.id ?? null;
  const drawnOnly = (from: string, to: string) =>
    manifest.regions.filter(
      (region) =>
        region.kind === 'structure' &&
        !region.supplemental &&
        belongsToDetail(region, from) &&
        !belongsToDetail(region, to),
    );

  test('one that both draw is found each way', () => {
    const substantiaNigra = ['learning:left:substantia-nigra', 'nextbrain:left:9001'] as const;
    assert.equal(on(substantiaNigra[0], 'nextbrain'), substantiaNigra[1]);
    assert.equal(on(substantiaNigra[1], 'learning'), substantiaNigra[0]);
    // The teaching set's third ventricle is drawn on NextBrain as well.
    assert.equal(on('learning:third-ventricle', 'aseg'), 'aseg:midline:14');
    assert.equal(on('aseg:midline:14', 'nextbrain'), 'learning:third-ventricle');
    // FreeSurfer's segmentation has no substantia nigra.
    assert.equal(on('learning:left:substantia-nigra', 'aseg'), null);
  });

  test('is the same segmentation: one side, one volume, and back to where it started', () => {
    let found = 0;
    for (const from of levels) {
      for (const to of levels) {
        for (const region of drawnOnly(from, to)) {
          const same = counterpartOn(region, to, regions);
          if (!same) continue;
          found += 1;
          assert.equal(same.hemisphere, region.hemisphere, region.id);
          assert.equal(same.segmentation_volume_mm3, region.segmentation_volume_mm3, region.id);
          assert.equal(counterpartOn(same, from, regions), region, region.id);
        }
      }
    }
    assert.ok(found >= 88, `${found} found`);
  });

  test('a part is never joined to its whole, nor one segmentation to another', () => {
    assert.equal(on('learning:left:putamen', 'nextbrain'), null);
    // FreeSurfer's putamen is its own segmentation of the scan.
    assert.equal(on('learning:left:putamen', 'aseg'), null);
    assert.equal(on('aseg:left:12', 'learning'), null);
    // One source, FreeSurfer's whole brainstem.
    assert.deepEqual(get('learning:caudal-medulla').constituent_regions, ['aseg:midline:16']);
    assert.equal(on('learning:caudal-medulla', 'aseg'), null);
    assert.equal(on('aseg:midline:16', 'learning'), null);
  });
});

test('the parts a level divides a unit into, counted as its profile lists them', () => {
  const region = (id: string, atlas: string, constituent_regions?: string[]) =>
    ({ id, atlas, kind: 'structure', constituent_regions }) as Region;
  const parts = [
    region('nextbrain:1', 'nextbrain', ['nextbrain:2', 'nextbrain:3']),
    region('nextbrain:2', 'nextbrain'),
    region('nextbrain:3', 'nextbrain'),
    region('nextbrain:4', 'nextbrain'),
  ];
  const unit = region(
    'learning:unit',
    'learning',
    parts.map((part) => part.id),
  );
  const alone = region('learning:alone', 'learning');
  const regions = new Map([unit, alone, ...parts].map((entry) => [entry.id, entry]));
  assert.equal(partsOn(unit, 'nextbrain', regions), 2);
  assert.equal(counterpartOn(unit, 'nextbrain', regions), null);
  // The level draws the structure itself, or none of its parts.
  assert.equal(partsOn(parts[0]!, 'nextbrain', regions), 0);
  assert.equal(partsOn(unit, 'learning', regions), 0);
  assert.equal(partsOn(unit, 'aseg', regions), 0);
  assert.equal(partsOn(alone, 'nextbrain', regions), 0);
});
