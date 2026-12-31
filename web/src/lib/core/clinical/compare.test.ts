import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readRepoYaml } from '../../../../test/repo.ts';
import { createClinicalCatalog } from './catalog.ts';
import { compareProfiles, comparisonChoices, comparisonCsv } from './compare.ts';
import { splitClinicalData } from './prose.ts';
import { manifests } from './test-support.ts';
import type { AuthoredClinicalData } from './types.ts';

const data = readRepoYaml<AuthoredClinicalData>('data/neuropsychology.yaml');
const { index, prose } = splitClinicalData(data);
const catalog = createClinicalCatalog(index, manifests.find(([id]) => id === 'cdmd')![1], {});
const a = 'speech-apraxia';
const b = 'dysarthria';

test('published pair shares only the left precentral label, even with a bilateral finding', () => {
  const { labels } = compareProfiles(catalog, a, b);
  assert.deepEqual(
    labels.both.map((row) => row.key),
    ['destrieux:left:29'],
  );
  assert.deepEqual(
    labels.firstOnly.map((row) => row.key),
    ['destrieux:left:18', 'destrieux:left:12'],
  );
  assert.ok(labels.secondOnly.some((row) => row.key === 'destrieux:right:29'));
  assert.equal(labels.both[0].first[0].finding.id, 'speech-apraxia-motor');
  assert.equal(labels.both[0].second[0].finding.id, 'dysarthria-corticobulbar');
  assert.deepEqual(
    compareProfiles(catalog, b, a).labels.firstOnly.map((row) => row.key),
    labels.secondOnly.map((row) => row.key),
  );
});

test('no mapping is a separate state and its citations are still searchable', () => {
  const { unmapped, papers } = compareProfiles(catalog, a, b);
  assert.deepEqual(unmapped.first, []);
  assert.deepEqual(
    unmapped.second.map((u) => u.finding.id),
    ['dysarthria-medullary'],
  );
  const medulla = catalog.reference('zhao-2026-medullary');
  assert.ok(
    papers.secondOnly.some(
      (row) => row.key === medulla.pmid && row.second[0].finding.id === 'dysarthria-medullary',
    ),
  );
});

test('a repeated paper keeps all roles on both sides, even with two reference keys for one PMID', () => {
  const shared = catalog.reference('dronkers-1996');
  const duplicate = {
    ...catalog,
    reference: (id: string) =>
      id === 'zhao-2026-medullary' ? { ...shared, id } : catalog.reference(id),
  };
  const { papers } = compareProfiles(duplicate, a, b);
  const row = papers.both.find((r) => r.key === shared.pmid)!;
  assert.deepEqual(
    row.first.map((u) => [u.finding.id, u.citation?.role]),
    [
      ['speech-apraxia-insula', 'supporting'],
      ['speech-apraxia-frontal', 'qualifying'],
      ['speech-apraxia-motor', 'qualifying'],
    ],
  );
  assert.equal(row.second[0].citation?.paper.id, 'zhao-2026-medullary');
  assert.ok(!papers.firstOnly.some((r) => r.key === shared.pmid));
});

test('identical source names in different atlases and display stand-ins never merge', () => {
  const different = {
    ...catalog,
    drawnAs: () => ['one-display-region'],
    forDeficit: (id: string) =>
      catalog.forDeficit(id).map((f) => ({
        ...f,
        mappings: f.mappings.map((m) =>
          id === b ? { ...m, region: m.region.replace('destrieux:', 'alternate:') } : m,
        ),
      })),
  };
  const { labels } = compareProfiles(different, a, b);
  assert.deepEqual(labels.both, []);
  assert.ok(labels.secondOnly.some((r) => r.key === 'alternate:left:29'));
});

test('partner list follows local search, excludes the current profile and distinguishes paper and label matches', () => {
  const choices = comparisonChoices(catalog, a, '', 'fr');
  assert.ok(!choices.some((c) => c.profile.id === a));
  assert.equal(choices.length, catalog.search('', 'fr').length - 1);
  const firstUnrelated = choices.findIndex((c) => !c.label && !c.paper);
  assert.ok(firstUnrelated > 0 && choices.slice(firstUnrelated).every((c) => !c.label && !c.paper));
  const result = comparisonChoices(catalog, a, 'dysarthrie', 'fr');
  assert.equal(result[0].profile.id, b);
  assert.ok(result[0].label);
  assert.equal(result[0].paper, false);
  const source = catalog.reference('dronkers-1996');
  const paperOnly = comparisonChoices(
    {
      ...catalog,
      forDeficit: (id) =>
        id === b
          ? [
              {
                ...catalog.forDeficit(b)[0],
                mappings: [],
                evidence: [{ reference: source.id, role: 'qualifying' }],
              },
            ]
          : catalog.forDeficit(id),
    },
    a,
    'dysarthria',
    'en',
  );
  assert.equal(paperOnly[0].label, false);
  assert.equal(paperOnly[0].paper, true);
});

test('export preserves one citation per finding use, unmapped rows, limitations and shared IDs', () => {
  const csv = comparisonCsv(catalog, prose, a, b, 'fr').trimEnd().split('\r\n');
  const findings = [...catalog.forDeficit(a), ...catalog.forDeficit(b)];
  assert.equal(csv.length, 1 + findings.reduce((sum, f) => sum + f.evidence.length, 0));
  assert.ok(
    csv[1].includes(catalog.revised + ',fr,speech-apraxia,Apraxie de la parole,dysarthria,'),
  );
  const use = csv.find((row) => row.includes(',dysarthria-corticobulbar,'))!;
  assert.ok(
    use.includes(
      'destrieux:left:29|destrieux:right:29|nextbrain:left:580|nextbrain:left:414|nextbrain:right:10580|nextbrain:right:10414,destrieux:left:29,',
    ),
  );
  const empty = csv.find((row) => row.includes(',dysarthria-medullary,'))!;
  const reference = catalog.reference('zhao-2026-medullary');
  assert.ok(empty.includes(',,,'));
  assert.ok(empty.includes(',supporting,' + reference.pmid + ',' + reference.doi + ',false,'));
  assert.ok(
    csv[1].includes(prose.associations[findings[0].id].limitation.fr.replaceAll('"', '""')),
  );

  // The columns give the two facts apart: the recorded side, and whether every patient had both sides injured.
  assert.ok(csv[0]!.includes(',laterality,both_sides_injured,'));
  const [bilateral] = catalog.associations.filter((f) => f.laterality === 'bilateral');
  const sides = comparisonCsv(
    {
      ...catalog,
      forDeficit: (id) =>
        id === a ? [{ ...bilateral!, both_sides_injured: true }] : [findings[0]!],
    },
    prose,
    a,
    b,
    'en',
  );
  assert.ok(
    sides.includes(`${bilateral!.title.en},bilateral,true,`) || sides.includes('",bilateral,true,'),
  );
  assert.ok(sides.includes(`,${findings[0]!.laterality},false,`));

  const shared = catalog.reference('nishio-2026');
  const sharedRows = comparisonCsv(catalog, prose, a, 'buccofacial-apraxia', 'en')
    .split('\r\n')
    .filter((row) => row.includes(',' + shared.pmid + ',' + shared.doi + ',true,'));
  assert.equal(sharedRows.filter((row) => row.includes(',qualifying,')).length, 3);
  assert.equal(sharedRows.filter((row) => row.includes(',supporting,')).length, 1);
});
