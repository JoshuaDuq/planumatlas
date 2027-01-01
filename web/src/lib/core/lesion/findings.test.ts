import assert from 'node:assert/strict';
import { test } from 'vitest';
import { FINDING_COLORS } from '../clinical/catalog.ts';
import {
  SLIGHT_SHARE,
  findingsPaint,
  rankFindings,
  unreachable,
  withStructures,
} from './findings.ts';

type Laterality = 'left' | 'right' | 'bilateral' | 'either';
const finding = (id: string, regions: string[], laterality: Laterality = 'left') => ({
  id,
  laterality,
  mappings: regions.map((region) => ({ region })),
});
const inside = (entries: [string, number, number][]) =>
  new Map(entries.map(([id, inside, whole]) => [id, { inside, whole }]));

test('ranks findings by the largest share of a cited region inside the lesion', () => {
  const ranked = rankFindings(
    [
      finding('a', ['r:left:1']),
      finding('b', ['r:left:2', 'r:left:3']),
      finding('c', ['r:left:9']),
    ],
    inside([
      ['r:left:1', 10, 100],
      ['r:left:2', 5, 10],
      ['r:left:3', 1, 100],
    ]),
  );
  assert.deepEqual(
    ranked.shown.map((row) => [row.association.id, row.share]),
    [
      ['b', 0.5],
      ['a', 0.1],
    ],
  );
  const [b] = ranked.shown;
  // Its reached regions largest share first, and how many it cites in all.
  assert.deepEqual(
    b!.reached.map((reach) => [reach.region, reach.share]),
    [
      ['r:left:2', 0.5],
      ['r:left:3', 0.01],
    ],
  );
  assert.equal(b!.cited, 2);
});

test('folds findings whose cited regions are barely reached, without dropping them', () => {
  const ranked = rankFindings(
    [finding('kept', ['r:left:1']), finding('slight', ['r:left:2'])],
    inside([
      ['r:left:1', 1, 100],
      ['r:left:2', 9, 5293],
    ]),
  );
  assert.deepEqual(
    ranked.shown.map((row) => row.association.id),
    ['kept'],
  );
  assert.deepEqual(
    ranked.slight.map((row) => row.association.id),
    ['slight'],
  );
  assert.equal(SLIGHT_SHARE, 0.01);
});

test('marks a bilateral finding the lesion reaches on one side only', () => {
  const ranked = rankFindings(
    [
      finding('both', ['r:left:1', 'r:right:1'], 'bilateral'),
      finding('reached-both', ['r:left:2', 'r:right:2'], 'bilateral'),
      finding('left', ['r:left:3']),
    ],
    inside([
      ['r:left:1', 50, 100],
      ['r:left:2', 50, 100],
      ['r:right:2', 50, 100],
      ['r:left:3', 50, 100],
    ]),
  );
  const sides = Object.fromEntries(ranked.shown.map((row) => [row.association.id, row.oneSide]));
  assert.deepEqual(sides, { both: 'left', 'reached-both': null, left: null });
});

test('a lesion on one side puts last the findings whose patients were injured on both', () => {
  const findings = [
    {
      ...finding('anton', ['r:left:1', 'r:right:1'], 'bilateral'),
      both_sides_injured: true as const,
    },
    finding('hemianopia', ['r:left:2', 'r:right:2'], 'bilateral'),
  ];
  const rows = (right: number) =>
    rankFindings(
      findings,
      inside([
        ['r:left:1', 80, 100],
        ['r:left:2', 40, 100],
        ...(right ? [['r:right:1', right, 100] as [string, number, number]] : []),
      ]),
    ).shown.map((row) => [row.association.id, row.needsBothSides]);
  assert.deepEqual(rows(0), [
    ['hemianopia', false],
    ['anton', true],
  ]);
  // Under 1% of the largest region inside, the other side is only grazed.
  assert.deepEqual(rows(0.7), rows(0));
  assert.deepEqual(rows(40), [
    ['anton', false],
    ['hemianopia', false],
  ]);
  // Across the midline, but in another region than the finding cites there.
  const across = rankFindings(
    findings,
    inside([
      ['r:left:1', 80, 100],
      ['r:right:3', 40, 100],
    ]),
  ).shown[0]!;
  assert.deepEqual([across.oneSide, across.needsBothSides], ['left', true]);
});

test('a bilateral finding that cites regions on one side only is not marked as missed on the other', () => {
  const { shown } = rankFindings(
    [finding('optic-aphasia', ['r:left:1', 'aseg:midline:251'], 'bilateral')],
    inside([['r:left:1', 50, 100]]),
  );
  assert.equal(shown[0]!.oneSide, null);
});

test('a bilateral finding is marked as one-sided when the lesion only grazes the other side', () => {
  const oneSide = (right: number) =>
    rankFindings(
      [finding('both', ['r:left:1', 'r:right:1'], 'bilateral')],
      inside([
        ['r:left:1', 100, 200],
        ['r:right:1', right, 200],
      ]),
    ).shown[0]!.oneSide;
  assert.equal(oneSide(0.9), 'left');
  assert.equal(oneSide(1), null);
});

test('a finding on injuries to either side is not marked as reached on one side only', () => {
  const { shown } = rankFindings(
    [finding('either', ['r:left:1', 'r:right:1'], 'either')],
    inside([['r:left:1', 50, 100]]),
  );
  assert.equal(shown[0]!.oneSide, null);
});

test('a midline region, as the callosum, puts a bilateral finding on neither side', () => {
  const ranked = rankFindings(
    [
      finding('callosum', ['aseg:midline:253', 'aseg:midline:254'], 'bilateral'),
      finding(
        'callosum-and-left',
        ['aseg:midline:255', 'aseg:left:3', 'aseg:right:42'],
        'bilateral',
      ),
    ],
    inside([
      ['aseg:midline:253', 50, 100],
      ['aseg:midline:255', 50, 100],
      ['aseg:left:3', 50, 100],
    ]),
  );
  const sides = Object.fromEntries(ranked.shown.map((row) => [row.association.id, row.oneSide]));
  assert.deepEqual(sides, { callosum: null, 'callosum-and-left': 'left' });
});

test('colours the leading findings, each region in the first colour that cites it', () => {
  const findings = Array.from({ length: FINDING_COLORS.length + 1 }, (_, n) =>
    finding(`f${n}`, [`r:left:${n}`, 'r:left:shared']),
  );
  const ranked = rankFindings(
    findings,
    inside(findings.map((_, n) => [`r:left:${n}`, 100 - n, 100] as [string, number, number])),
  );
  const { findings: coloured, paint } = findingsPaint(ranked.shown, '-45,-25,30:15');
  assert.deepEqual(
    coloured.map((row) => row.color),
    [...FINDING_COLORS, null],
  );
  assert.equal(paint.colors.get('r:left:shared'), FINDING_COLORS[0]);
  assert.equal(paint.colors.get('r:left:1'), FINDING_COLORS[1]);
  // The finding past the palette is listed but not painted.
  assert.equal(paint.colors.has(`r:left:${FINDING_COLORS.length}`), false);
  // A new placement is a new paint: the model ignores a paint whose id it already shows.
  assert.equal(paint.id, 'lesion:-45,-25,30:15');
});

test('a structure drawn over several labels is reached through them, its share of them all', () => {
  const layers = new Map([
    ['n:left:9002', ['n:left:1', 'n:left:2', 'n:left:3']],
    ['n:left:9003', ['n:left:4']],
    ['learning:left:hippocampus', ['n:left:1', 'n:left:2', 'n:left:4']],
  ]);
  const sizes = new Map([
    ['n:left:1', 60],
    ['n:left:2', 40],
    ['n:left:4', 50],
  ]);
  const measured = withStructures(inside([['n:left:1', 30, 60]]), sizes, layers);
  assert.deepEqual(measured.get('n:left:1'), { inside: 30, whole: 60 });
  // The third layer is on no voxel of the cut; the other structure is not reached.
  assert.deepEqual(measured.get('n:left:9002'), { inside: 30, whole: 100 });
  assert.equal(measured.has('n:left:9003'), false);
  // The teaching set draws the same label in a structure of its own.
  assert.deepEqual(measured.get('learning:left:hippocampus'), { inside: 30, whole: 150 });
  const { shown } = rankFindings(
    [finding('amnesia', ['n:left:9002', 'n:right:9002'], 'bilateral')],
    measured,
  );
  assert.deepEqual(
    shown.map((row) => [row.association.id, row.share, row.oneSide]),
    [['amnesia', 0.3, 'left']],
  );
});

test('counts the findings that cite nothing the label volumes measure', () => {
  const findings = [
    finding('no-region', []),
    finding('label', ['n:left:1']),
    finding('structure', ['n:left:9002']),
    finding('lobule', ['learning:vermis-ix']),
    finding('lobule-and-label', ['learning:vermis-ix', 'n:left:1']),
    finding('absent-label', ['n:left:9003']),
  ];
  const structures = new Map([
    ['n:left:9002', ['n:left:1']],
    ['n:left:9003', ['n:left:4']],
  ]);
  // Label 4 is on no voxel of the cut.
  const sizes = new Map([
    ['n:left:1', 60],
    ['n:left:4', 0],
  ]);
  assert.deepEqual(
    unreachable(findings, sizes, structures).map(({ id }) => id),
    ['no-region', 'lobule', 'absent-label'],
  );
});
