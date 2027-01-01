import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import type { Manifest, Region } from '../../types/index.ts';
import { mulberry32 } from '../../../../test/mulberry32.ts';
import { createCatalog } from '../catalog/catalog.ts';
import {
  buildRound,
  CHOICES,
  practiceItems,
  ROUND_LENGTH,
  shareName,
  turned,
  type PracticeItem,
} from './questions.ts';

const published = (anatomy: string) => {
  const manifest = JSON.parse(
    readFileSync(
      new URL(`../../../../../public/models/${anatomy}/manifest.json`, import.meta.url),
      'utf8',
    ),
  ) as Manifest;
  const catalog = createCatalog(manifest);
  return {
    regions: new Map(manifest.regions.map((region) => [region.id, region])),
    shown: { atlas: 'destrieux', detail: 'learning' },
    highlights: [] as string[],
    nameOf: (id: string) => catalog.label(id).name,
  };
};
const brains = ['cdmd', 'mni152'].map((anatomy) => ({ anatomy, sources: published(anatomy) }));

const SIDES = ['left:', 'right:', ''];

/** A structure of `kind` at `x` millimetres. */
const at = (id: string, x: number, kind: Region['kind'] = 'structure') =>
  [{ id, kind, centroid_ras_mm: [x, 0, 0] } as unknown as Region] as PracticeItem;
const ids = (items: readonly PracticeItem[]) => items.map(([region]) => region!.id);

test.each(brains)('$anatomy asks a structure once, with both of its sides', ({ sources }) => {
  for (const set of ['deep', 'cortex'] as const) {
    const items = practiceItems(set, sources);
    const names = items.map((item) => new Set(item.map(({ id }) => sources.nameOf(id))));
    assert.ok(names.every((name) => name.size === 1));
    assert.equal(new Set(names.flatMap((name) => [...name])).size, items.length);
    for (const item of items) {
      const sides = item.map(({ hemisphere }) => hemisphere).sort();
      assert.ok(
        ['left,right', 'midline'].includes(String(sides)),
        `${item[0]!.id} has ${String(sides)}`,
      );
    }
  }
});

test.each(brains)('$anatomy publishes every structure of the deep set', ({ sources }) => {
  assert.equal(practiceItems('deep', sources).length, 21);
});

test('highlights are asked from the atlas and level on the stage alone', () => {
  const [{ sources }] = brains as [(typeof brains)[number]];
  const first = (wanted: string, kind: Region['kind']) =>
    [...sources.regions.values()].find((region) => region.atlas === wanted && region.kind === kind)!
      .id;
  const gyrus = first('destrieux', 'cortex');
  const deep = first('learning', 'structure');
  const highlights = [gyrus, first('desikan', 'cortex'), first('aseg', 'structure'), deep];
  assert.deepEqual(ids(practiceItems('highlights', { ...sources, highlights })), [gyrus, deep]);
});

test.each(brains)('$anatomy never offers a name that fits the answer too', ({ sources }) => {
  // The pairs as the region definitions put them: isthmus and posterior cingulate, and so on.
  const pairs = [
    ['desikan:left:10', 'desikan:left:23'],
    ['desikan:left:6', 'desikan:left:16'],
    ['desikan:left:31', 'desikan:left:8'],
  ];
  const pool = practiceItems('cortex', sources);
  const holding = (id: string) => pool.find((item) => item.some((side) => side.id === id))!;
  for (const [one, other] of pairs) {
    assert.ok(shareName(holding(one!)[0]!, holding(other!)[1]!));
    const { choices } = buildRound([holding(one!)], pool, mulberry32(1))[0]!;
    assert.ok(!choices.includes(holding(other!)));
    const back = buildRound([holding(other!)], pool, mulberry32(1))[0]!;
    assert.ok(!back.choices.includes(holding(one!)));
  }
});

test.each(brains)(
  '$anatomy opens a round on large structures and leaves thin ones for later',
  ({ sources }) => {
    const pool = practiceItems('deep', sources);
    const volume = (item: PracticeItem) => item[0]!.segmentation_volume_mm3!;
    const largest = pool.map(volume).sort((a, b) => b - a);
    assert.equal(largest.filter((mm3) => mm3 < 300).length, 7);
    for (let seed = 0; seed < 30; seed++) {
      const round = buildRound(pool, pool, mulberry32(seed));
      for (const { item } of round.slice(0, 2)) assert.ok(volume(item) >= largest[4]!, item[0]!.id);
      for (const { item } of round.slice(2, 4))
        assert.ok(volume(item) > largest.at(-7)!, item[0]!.id);
    }
  },
);

test('a structure other parts cover is found on a section, and may be named in 3D', () => {
  const pool = [at('learning:left:red-nucleus', 0), at('b', 1), at('c', 2), at('d', 3)];
  const [find, name] = buildRound([pool[0]!], pool, mulberry32(1));
  assert.deepEqual([find!.kind, find!.section], ['find', true]);
  assert.deepEqual([name!.kind, name!.section], ['name', false]);
});

test.each(['pallidum-external', 'pallidum-internal', 'subthalamic', 'substantia-nigra'])(
  'the %s is named on a section',
  (unit) => {
    const pool = [at(`learning:left:${unit}`, 0), at('b', 1), at('c', 2), at('d', 3)];
    const round = buildRound([pool[0]!], pool, mulberry32(1));
    assert.deepEqual(
      round.map(({ kind, section }) => [kind, section]),
      [
        ['find', true],
        ['name', true],
      ],
    );
  },
);

test.each(brains)('$anatomy opens a cortical round on two familiar gyri', ({ sources }) => {
  const familiar = ['precentral', 'postcentral', 'superiorfrontal', 'superiortemporal'];
  const pool = practiceItems('cortex', sources);
  for (let seed = 0; seed < 30; seed++) {
    for (const { item } of buildRound(pool, pool, mulberry32(seed)).slice(0, 2)) {
      assert.ok(familiar.includes(item[0]!.label.split(' · ')[0]!), item[0]!.label);
    }
  }
});

test('structures of earlier rounds come after those not asked yet', () => {
  const pool = Array.from({ length: 20 }, (_, index) => at(`s${index}`, index));
  for (let seed = 0; seed < 30; seed++) {
    const first = buildRound(pool, pool, mulberry32(seed)).map(({ item }) => item);
    const second = buildRound(pool, pool, mulberry32(seed + 100), new Set(first.flat()));
    const repeats = second.map(({ item }) => first.includes(item));
    assert.deepEqual(repeats, [...Array<boolean>(8).fill(false), ...Array<boolean>(4).fill(true)]);
  }
});

test('a missed question comes back the other way', () => {
  const pool = Array.from({ length: 6 }, (_, index) => at(`s${index}`, index));
  for (const question of buildRound(pool, pool, mulberry32(4))) {
    const again = turned(question, pool, mulberry32(5));
    assert.equal(again.item, question.item);
    assert.notEqual(again.kind, question.kind);
    assert.ok(again.choices.includes(question.item));
  }
});

test('the wrong names offered are the nearest structures', () => {
  const pool = [
    at('a', 0),
    at('far', 90),
    at('b', 5),
    at('c', -8),
    at('d', 12),
    at('farther', 200),
  ];
  for (const { item, choices } of buildRound(pool, pool, mulberry32(3))) {
    assert.equal(choices.length, CHOICES);
    assert.ok(choices.includes(item));
    if (item[0]!.id === 'a') assert.deepEqual(ids(choices).sort(), ['a', 'b', 'c', 'd']);
  }
});

test('a round alternates finding and naming, the 3D view and sections', () => {
  // Stand-ins on the putamen's side labels, which the 3D view shows.
  const pool = Array.from({ length: 20 }, (_, index) =>
    at(`learning:${SIDES[index % 3]}putamen`, index),
  );
  const round = buildRound(pool, pool, mulberry32(1));
  assert.equal(round.length, ROUND_LENGTH);
  assert.equal(new Set(round.map(({ item }) => item)).size, ROUND_LENGTH);
  assert.deepEqual(
    round.slice(0, 4).map(({ kind, section }) => [kind, section]),
    [
      ['find', false],
      ['name', false],
      ['find', true],
      ['name', true],
    ],
  );
});

test('gyri are never asked on a section', () => {
  const pool = Array.from({ length: 12 }, (_, index) => at(`g${index}`, index, 'cortex'));
  assert.ok(buildRound(pool, pool, mulberry32(1)).every(({ section }) => !section));
});

test.each([1, 4, 5])('a list of %i comes round once more, asked the other way', (length) => {
  const pool = Array.from({ length: 12 }, (_, index) => at(`s${index}`, index));
  const asked = pool.slice(0, length);
  const round = buildRound(asked, pool, mulberry32(2));
  assert.equal(round.length, 2 * length);
  for (const item of asked) {
    const kinds = round.filter((question) => question.item === item).map(({ kind }) => kind);
    assert.deepEqual(kinds.sort(), ['find', 'name']);
  }
});
