import { expect, test } from 'vitest';
import type { Manifest, Region } from '../../types/index.ts';
import { createCatalog } from './catalog.ts';
import { labelSources } from './label-sources.ts';
import { labelOf } from './labels.ts';
import definitionOf, { fullText } from './region-definitions.ts';
import { isLesion } from './structure-groups.ts';
import { asSettings, readModel } from './test-support.ts';

const published = readModel<Manifest>('cdmd/manifest.json');
/** A lesion as a scan's manifest describes it (user-scan/mindsnap.ts `describeRegion`). */
const lesion = (hemisphere: 'left' | 'right'): Region => {
  const side = hemisphere === 'left' ? 'Left' : 'Right';
  const code = hemisphere === 'left' ? 25 : 57;
  return {
    id: `aseg:${hemisphere}:${code}`,
    label: `${side} Lesion`,
    source_name: `${side}-Lesion`,
    atlas: 'aseg',
    hemisphere,
    source_label_id: code,
    kind: 'structure',
  };
};
const scan = { ...published, regions: [...published.regions, lesion('left'), lesion('right')] };
const settings = asSettings({
  atlas: 'destrieux',
  cutAtlas: 'destrieux',
  cutActive: false,
  detail: 'aseg',
  hemisphere: 'both',
  cortexVisible: true,
  cortexOpacity: 1,
  isolatedRegion: null,
  internalVisible: true,
});

test.each([
  ['en', 'Lesion'],
  ['fr', 'Lésion'],
] as const)('a scan’s lesion has a name, a group and a search result in %s', (lang, name) => {
  expect(labelOf(lesion('left'), lang)).toMatchObject({ name, group: name });
  const catalog = createCatalog(scan, lang);
  const group = catalog.groups(settings).find((entry) => entry.name === name)!;
  expect(group.kind).toBe('structure');
  expect(group.rows.map(({ region, visible }) => [region.hemisphere, visible])).toEqual([
    ['left', true],
    ['right', true],
  ]);
  const found = catalog.search('lesion', settings).rows.map(({ region }) => region.id);
  expect(found.slice(0, 2)).toEqual(['aseg:left:25', 'aseg:right:57']);
});

test('no published region is a lesion', () => {
  for (const anatomy of ['cdmd', 'mni152']) {
    const { regions } = readModel<Manifest>(`${anatomy}/manifest.json`);
    expect(regions.filter(isLesion)).toEqual([]);
  }
});

test('a lesion is defined by its outline, and credits no atlas, function or partner', () => {
  for (const region of [lesion('left'), lesion('right')]) {
    const definition = definitionOf(region.id)!;
    expect(definition).toMatchObject({ functions: {}, connection: null, sources: [] });
    expect(fullText(definition, 'en')).toMatch(/belongs to no anatomical region.*not a diagnosis/);
    expect(fullText(definition, 'fr')).toMatch(/n’appartient à aucune région.*pas un diagnostic/);
    expect(labelSources(scan, region)).toEqual([]);
  }
});
