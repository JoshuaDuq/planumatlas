import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, test, vi } from 'vitest';
import { readRepoJson, repoRoot } from '../../../../test/repo.ts';
import { regionTableCsv, regionTableFilename, type RegionTableScope } from './region-table.ts';
import type { Manifest, Region } from '../../types/index.ts';
import { asRegion, readModel } from './test-support.ts';

const commit = '0123456789abcdef0123456789abcdef01234567';
beforeEach(() => void vi.stubEnv('PLANUM_COMMIT', commit));
afterEach(() => void vi.unstubAllEnvs());

const area = asRegion({
  id: 'destrieux:left:1',
  label: 'G and S frontomargin · left',
  source_name: 'G_and_S_frontomargin',
  atlas: 'destrieux',
  hemisphere: 'left',
  kind: 'cortex',
  surface_area_mm2: 898.744924840933,
  centroid_ras_mm: [-18.193548387096776, 53.51404786680541, 39.37669094693028],
  anchor_ras_mm: [-18, 54, 39],
  networks: [
    { network: 'Limbic', fraction: 0.5298988040478381 },
    { network: 'Default', fraction: 0.42686292548298066 },
  ],
  territories: [{ territory: 'mca-frontal', fraction: 0.9981600735970562 }],
});
const unit = asRegion({
  id: 'learning:left:caudate',
  label: 'Caudate nucleus · left',
  source_name: 'Caudate nucleus',
  atlas: 'learning',
  hemisphere: 'left',
  kind: 'structure',
  display_names: { en: 'Caudate nucleus, "head"', fr: 'Noyau caudé' },
  system_names: { en: 'Basal ganglia', fr: 'Ganglions de la base' },
  segmentation_volume_mm3: 2967.8721326742184,
  surface_area_mm2: 1923.1364464385833,
  centroid_ras_mm: [-11.152585180665051, 10.826940992121797, 33.895656734724895],
  anchor_ras_mm: [-11.200000703334808, 10.8000029027462, 34.000001937150955],
});
const cord = asRegion({
  id: 'pam50:left:gracile-fasciculus',
  label: 'Gracile fasciculus · left',
  source_name: 'left fasciculus gracilis',
  atlas: 'pam50',
  hemisphere: 'left',
  kind: 'structure',
  supplemental: true,
  display_names: { en: 'Gracile fasciculus', fr: 'Faisceau gracile' },
  system_names: { en: 'Spinal cord', fr: 'Moelle épinière' },
  segmentation_volume_mm3: 12.5,
  centroid_ras_mm: [-1, -40, -60],
  anchor_ras_mm: [-1, -40, -60],
});
const left = [
  asRegion({ id: 'destrieux:left:-1', kind: 'non-region', atlas: 'destrieux' }),
  asRegion({ id: 'hcp-mmp:left:1', kind: 'cortex', atlas: 'hcp-mmp' }),
  asRegion({ id: 'aseg:left:11', kind: 'structure', atlas: 'aseg' }),
  asRegion({ id: 'arterial:left:1', kind: 'tissue-region', atlas: 'arterial' }),
];
const published = {
  cdmd: readModel<Manifest>('cdmd/manifest.json'),
  mni152: readModel<Manifest>('mni152/manifest.json'),
};
/** A published brain's manifest holding these regions alone. */
const brain = (regions: Region[], id: keyof typeof published = 'cdmd'): Manifest => ({
  ...published[id],
  regions,
});
const yourScan = (regions: Region[]): Manifest => {
  const { coordinate_spaces: _, ...rest } = published.cdmd;
  const { source_url: __, ...anatomy } = rest.anatomy;
  return { ...rest, anatomy: { ...anatomy, id: 'your-scan' }, regions };
};
const scope: RegionTableScope = {
  manifest: brain([...left, area, unit, cord]),
  atlas: 'destrieux',
  detail: 'learning',
  acknowledgement: '',
};
const named = (csv: string) => {
  const [header, ...rows] = records(csv);
  return rows.map((row) => Object.fromEntries(header!.map((key, index) => [key, row[index]!])));
};

/** RFC 4180 records: quoted cells may hold commas and doubled quotes. */
function records(csv: string) {
  const cells = (line: string) =>
    [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^",]*))/g)].map(([, quoted, plain]) =>
      quoted === undefined ? plain : quoted.replaceAll('""', '"'),
    );
  return csv.trimEnd().split('\r\n').map(cells);
}

test('the region table names its columns once, in a fixed order', () => {
  assert.deepEqual(records(regionTableCsv(scope))[0], [
    'id',
    'atlas',
    'name_en',
    'name_fr',
    'hemisphere',
    'group_en',
    'group_fr',
    'source_label',
    'surface_area_mm2',
    'volume_mm3',
    'drawn_volume_mm3',
    'centroid_surface_ras_x_mm',
    'centroid_surface_ras_y_mm',
    'centroid_surface_ras_z_mm',
    'anchor_surface_ras_x_mm',
    'anchor_surface_ras_y_mm',
    'anchor_surface_ras_z_mm',
    'largest_network',
    'largest_network_share',
    'largest_territory',
    'largest_territory_share',
    'anatomy',
    'anatomy_source',
    'label_sources',
    'label_licence',
    'hcp_acknowledgement',
    'network_partition',
    'planum_version',
    'planum_commit',
  ]);
});

test('on the MNI template positions are given in its millimetres too, and sizes say they are drawn', () => {
  const table = (anatomy: 'cdmd' | 'mni152') => {
    const amygdala = published[anatomy].regions.filter(({ id }) => id === 'learning:left:amygdala');
    return named(regionTableCsv({ ...scope, manifest: brain(amygdala, anatomy) }))[0]!;
  };
  const template = table('mni152');
  const at = (name: string) =>
    ['x', 'y', 'z'].map((axis) => Number(template[`${name}_${axis}_mm`]).toFixed(1));
  assert.deepEqual(at('centroid_surface_ras'), ['-21.9', '11.3', '-34.2']);
  assert.deepEqual(at('centroid_mni152nlin2009casym'), ['-23.9', '-4.9', '-19.5']);
  for (const [axis, shift] of [-0.45, 15.75, -16.65].entries()) {
    const [mni, ras] = ['mni152nlin2009casym', 'surface_ras'].map((space) =>
      Number(template[`anchor_${space}_${'xyz'[axis]}_mm`]),
    );
    assert.ok(Math.abs(0.9 * mni! + shift - ras!) < 1e-4, `${mni} ${ras}`);
  }
  assert.equal(
    template['size_note'],
    "Area and volume at the drawn size: 0.81 and 0.73 of the template's own",
  );
  // A person's table has neither.
  assert.deepEqual(Object.keys(table('cdmd')), records(regionTableCsv(scope))[0]);
});

test('a structure drawn whole has no drawn volume: its solid is not its label’s', () => {
  const whole = { ...unit, whole_shape: { method: 'supersynth' } } as unknown as typeof unit;
  const [header, plain, drawnWhole] = records(
    regionTableCsv({ ...scope, manifest: brain([unit, whole]) }),
  );
  const column = header!.indexOf('drawn_volume_mm3');
  assert.equal(plain![column], '2967.8721326742184');
  assert.equal(drawnWhole![column], '');
});

test('the shown atlas’s areas and the level’s structures are its rows; nothing else is', () => {
  const ids = records(regionTableCsv(scope))
    .slice(1)
    .map(([id]) => id);
  assert.deepEqual(ids, [area.id, unit.id, cord.id]);
});

test('an area’s row carries its measurements at full precision and its largest shares', () => {
  assert.equal(
    regionTableCsv(scope).split('\r\n')[1],
    [
      'destrieux:left:1',
      'destrieux',
      'Frontomarginal gyrus and sulcus',
      'Gyrus et sillon fronto-marginaux',
      'left',
      'Frontal',
      'Frontal',
      'G_and_S_frontomargin',
      '898.744924840933',
      '',
      '',
      '-18.193548387096776',
      '53.51404786680541',
      '39.37669094693028',
      '-18',
      '54',
      '39',
      'Limbic',
      '0.5298988040478381',
      'mca-frontal',
      '0.9981600735970562',
      'cdmd',
      'https://doi.org/10.6084/m9.figshare.c.5315474.v1',
      'https://doi.org/10.1016/j.neuroimage.2010.06.010',
      'CC0 1.0',
      '',
      '"Yeo et al. 2011, 7 networks"',
      readRepoJson<{ version: string }>('web/package.json').version,
      commit,
    ].join(','),
  );
});

test('an area projected over the hippocampus gives no surface area, network or territory', () => {
  const projected = {
    ...area,
    id: 'julich:right:23',
    atlas: 'julich',
    source_name: 'CA2 (Hippocampus)',
  };
  const [head, row] = regionTableCsv({
    ...scope,
    manifest: brain([projected]),
    atlas: 'julich',
  })
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(','));
  const cells = Object.fromEntries(head!.map((name, index) => [name, row![index]]));
  assert.deepEqual(
    ['surface_area_mm2', 'largest_network', 'largest_network_share', 'largest_territory'].map(
      (name) => cells[name],
    ),
    ['', '', '', ''],
  );
  assert.equal(cells['id'], projected.id);
});

test('a structure gives its volume, not its mesh area, and leaves unmeasured shares empty', () => {
  const [header, , row] = records(regionTableCsv(scope));
  const named = Object.fromEntries(header.map((key, index) => [key, row[index]]));
  assert.equal(named['volume_mm3'], '2967.8721326742184');
  assert.equal(named['drawn_volume_mm3'], '2967.8721326742184');
  assert.equal(named['surface_area_mm2'], '');
  assert.equal(named['largest_network'], '');
  assert.equal(named['largest_territory_share'], '');
});

test('a NextBrain region of the reader’s scan is marked as an estimate and has no volume; elsewhere one is required', () => {
  const nucleus = asRegion({
    id: 'nextbrain:left:215',
    source_name: 'lateral_nucleus',
    source_label_id: 215,
    atlas: 'nextbrain',
    hemisphere: 'left',
    kind: 'structure',
    centroid_ras_mm: [1, 2, 3],
    anchor_ras_mm: [1, 2, 3],
  });
  const ventricle = asRegion({
    ...nucleus,
    id: 'aseg:left:4',
    source_name: 'Left-Lateral-Ventricle',
    source_label_id: 4,
    atlas: 'aseg',
    also_drawn_in: ['nextbrain'],
    segmentation_volume_mm3: 6432,
  });
  const table = (manifest: Manifest) => regionTableCsv({ ...scope, detail: 'nextbrain', manifest });
  const [header, row, borrowed] = records(table(yourScan([nucleus, ventricle])));
  assert.equal(row[header.indexOf('id')], 'nextbrain:left:215');
  assert.equal(row[header.indexOf('volume_mm3')], '');
  assert.equal(row[header.indexOf('position_basis')], 'atlas_estimate');
  assert.equal(borrowed[header.indexOf('volume_mm3')], '6432');
  assert.equal(borrowed[header.indexOf('position_basis')], '');
  assert.throws(() => table(brain([nucleus, ventricle])), /has no volume/);
  // A published table keeps its columns.
  const [columns] = records(table(brain([ventricle])));
  assert.ok(!columns.includes('position_basis'));
});

test('a NextBrain structure gives its own volume beside the volume drawn', () => {
  const manifest = brain([{ ...unit, posterior_volume_mm3: 3010.25 }]);
  const [header, row] = records(regionTableCsv({ ...scope, manifest }));
  assert.equal(row[header.indexOf('volume_mm3')], '3010.25');
  assert.equal(row[header.indexOf('drawn_volume_mm3')], '2967.8721326742184');
});

test('the CSV includes a measured striatal network and its full-precision share', () => {
  // CDMD aseg label 11 contains 1,559 voxels of Choi network 6 out of 3,185.
  const caudate = published.cdmd.regions.find((region) => region.id === 'aseg:left:11')!;
  const [header, row] = records(
    regionTableCsv({ ...scope, detail: 'aseg', manifest: brain([caudate]) }),
  );
  assert.equal(row[header.indexOf('largest_network')], 'Cont');
  assert.equal(row[header.indexOf('largest_network_share')], String(1559 / 3185));
});

test('a cell holding a comma or a quote is quoted, its quotes doubled', () => {
  const line = regionTableCsv(scope).split('\r\n')[2];
  assert.ok(line.startsWith('learning:left:caudate,learning,"Caudate nucleus, ""head""",'), line);
  assert.equal(records(regionTableCsv(scope))[2][2], 'Caudate nucleus, "head"');
});

test('a region without its centroid fails rather than writing an empty cell', () => {
  assert.throws(
    () =>
      regionTableCsv({
        ...scope,
        manifest: brain([asRegion({ ...area, centroid_ras_mm: undefined })]),
      }),
    /destrieux:left:1 has no centroid/,
  );
});

test('the file is named by brain, atlas and level', () => {
  assert.equal(regionTableFilename(scope), 'planum-regions-cdmd-destrieux-learning.csv');
});

/** The licence references.md gives the files of its row that starts with `files`. */
const recorded = (files: string) => {
  const row = readFileSync(join(repoRoot, 'docs/reference/references.md'), 'utf8')
    .split('\n')
    .find((line) => line.startsWith(`| ${files}`))!;
  return row.split('|')[3]!.trim();
};

test('each row names its brain, the works behind its label and the label’s recorded licence', () => {
  const table = (id: keyof typeof published, atlas: string, detail: string) =>
    named(
      regionTableCsv({
        manifest: published[id],
        atlas,
        detail,
        acknowledgement: atlas === 'hcp-mmp' ? 'Data were provided by the HCP.' : '',
      }),
    );
  const licences = (rows: Record<string, string>[], prefix: string) => [
    ...new Set(rows.filter(({ id }) => id!.startsWith(prefix)).map((row) => row['label_licence'])),
  ];
  const cdmd = table('cdmd', 'julich', 'learning');
  assert.deepEqual([...new Set(cdmd.map((row) => row['anatomy']))], ['cdmd']);
  assert.deepEqual(licences(cdmd, 'julich:'), [recorded('`cortex-julich.glb`')]);
  assert.deepEqual(licences(cdmd, 'pam50:'), [recorded('`spinal-cord.glb`')]);
  assert.deepEqual(licences(cdmd, 'aan:'), [recorded('`arousal-nuclei.glb`')]);
  const row = (rows: Record<string, string>[], id: string) => rows.find((one) => one['id'] === id)!;
  assert.equal(
    row(cdmd, 'julich:left:1')['label_sources'],
    'https://doi.org/10.1126/science.abb4588',
  );
  // The manifest's own citations of the cord.
  assert.equal(
    cdmd.find(({ id }) => id!.startsWith('pam50:'))!['label_sources'],
    (
      published.cdmd.supplemental_layers!.find(({ id }) => id === 'pam50')!.citations as string[]
    ).join(' '),
  );
  // A teaching unit takes its constituent segmentation's.
  for (const region of published.cdmd.regions.filter(({ atlas }) => atlas === 'learning')) {
    const expected = {
      aseg: recorded('`cdmd` assets'),
      nextbrain: recorded('NextBrain-derived files'),
      cerebnet: 'CC BY 4.0 for the model',
    }[region.source_atlas as 'aseg'];
    assert.equal(row(cdmd, region.id)['label_licence'], expected, region.id);
  }
  const hcp = table('cdmd', 'hcp-mmp', 'aseg');
  assert.deepEqual(licences(hcp, 'hcp-mmp:'), [recorded('HCP-MMP-derived files')]);
  assert.deepEqual(licences(hcp, 'aseg:'), [recorded('`cdmd` assets')]);
  for (const { id, hcp_acknowledgement: credit } of hcp) {
    assert.equal(credit, id!.startsWith('hcp-mmp:') ? 'Data were provided by the HCP.' : '', id);
  }
  const schaefer = table('mni152', 'schaefer', 'nextbrain');
  assert.deepEqual(licences(schaefer, 'schaefer:'), [recorded('`cortex-schaefer.glb`')]);
  assert.equal(schaefer[0]!['anatomy'], 'mni152');
  // The template by its paper, as every other table of it does.
  assert.equal(schaefer[0]!['anatomy_source'], 'https://doi.org/10.1016/S1053-8119(09)70884-5');
  // No licence is recorded for FreeSurfer's labels of the template.
  assert.deepEqual(licences(table('mni152', 'destrieux', 'aseg'), ''), [
    '',
    'FreeSurfer Software License',
  ]);
});

test('the reader’s own scan has no published source, and FreeSurfer’s labels of it no licence', () => {
  const [row] = named(regionTableCsv({ ...scope, manifest: yourScan([area]) }));
  assert.equal(row!['anatomy'], 'your-scan');
  assert.equal(row!['anatomy_source'], '');
  assert.equal(row!['label_licence'], '');
});

test('an HCP-MMP table is refused without the acknowledgement its terms require', () => {
  assert.throws(
    () => regionTableCsv({ ...scope, manifest: published.cdmd, atlas: 'hcp-mmp' }),
    /acknowledgement/,
  );
});

test('a lobule of the reader’s scan is CerebNet’s, by its paper and its model’s licence', () => {
  const lobule = asRegion({
    ...unit,
    id: 'subregions:left:601',
    source_name: 'Left_I_IV',
    atlas: 'subregions',
  });
  const [row] = named(
    regionTableCsv({ ...scope, detail: 'subregions', manifest: yourScan([lobule]) }),
  );
  assert.equal(row!['label_sources'], 'https://doi.org/10.1016/j.neuroimage.2022.119703');
  assert.equal(row!['label_licence'], 'CC BY 4.0 for the model');
});

test('the largest network’s partition is named: Yeo’s seven on the cortex, Choi’s map of them in the striatum', () => {
  for (const manifest of Object.values(published)) {
    const rows = named(regionTableCsv({ ...scope, manifest, detail: 'aseg' }));
    const sevens = new Set(manifest.networks!['networks'] as string[]);
    for (const row of rows) {
      const region = manifest.regions.find(({ id }) => id === row['id'])!;
      const expected = region.networks?.length
        ? 'Yeo et al. 2011, 7 networks'
        : region.striatal_networks?.length
          ? 'Choi et al. 2012, the 7 networks in the striatum'
          : '';
      assert.equal(row['network_partition'], expected, region.id);
      if (row['largest_network']) assert.ok(sevens.has(row['largest_network']), region.id);
    }
    assert.ok(rows.some((row) => row['network_partition']!.startsWith('Choi')));
  }
});

test('a Schaefer table adds each parcel’s network of the 17, which its name follows; no other table has the column', () => {
  for (const [id, manifest] of Object.entries(published)) {
    const shares = readModel<{ regions: Record<string, [string, number][]> }>(
      `${id}/networks-17.json`,
    ).regions;
    const rows = named(regionTableCsv({ ...scope, manifest, atlas: 'schaefer' }));
    const parcels = rows.filter((row) => row['atlas'] === 'schaefer');
    assert.equal(parcels.length, 400);
    // The published shares give each parcel whole to one network.
    for (const row of parcels)
      assert.equal(row['network_17'], shares[row['id']!]![0]![0], row['id']);
    assert.equal(parcels[0]!['largest_network'], 'Vis');
    assert.equal(parcels[0]!['network_17'], 'DorsAttnA');
    for (const row of rows.slice(400)) assert.equal(row['network_17'], '');
  }
  assert.ok(!records(regionTableCsv(scope))[0]!.includes('network_17'));
});
