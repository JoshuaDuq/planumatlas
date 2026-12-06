import { describe, expect, it } from 'vitest';
import type { Region } from '../../types/index.ts';
import reference from '../user-scan/statistics-reference.json';
import { describeRegion } from '../user-scan/mindsnap.ts';
import type { ScanStatistics } from '../user-scan/statistics.ts';
import { atlasCaveat, statisticsSheet, type StatisticsTable } from './statistics.ts';

const NNBSP = ' ';
const regions: Region[] = [
  { ...describeRegion(16), segmentation_volume_mm3: 20_586 },
  { ...describeRegion(10), segmentation_volume_mm3: 7412 },
  { ...describeRegion(49), segmentation_volume_mm3: 7390 },
  { ...describeRegion(17), segmentation_volume_mm3: 3517 },
  { ...describeRegion(2028), surface_area_mm2: 4321.4 },
  { ...describeRegion(1028), atlas: 'destrieux', surface_area_mm2: 99 },
];
const unregistered: ScanStatistics = {
  schema_version: 1,
  input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1.2] },
  cortex: 'no-webgpu',
  seconds: { segmentation: 31.6, surfaces: null, registration: null, building: 4.2 },
  surfaces: null,
  registration: null,
};
const registered: ScanStatistics = {
  ...unregistered,
  cortex: 'fitted',
  seconds: { segmentation: 31.6, surfaces: 7, registration: 131, building: 12 },
  surfaces: {
    left: { white_mm2: 80_123.4, pial_mm2: 190_000, vertices: 245_762 },
    right: { white_mm2: 81_000, pial_mm2: 191_500.6, vertices: 245_762 },
  },
  registration: {
    left: { distance_error_percent: 19.27, folds: 0 },
    right: { distance_error_percent: 18.04, folds: 2 },
  },
};
const sheet = (statistics: ScanStatistics, lang: 'en' | 'fr' = 'en', atlases = ['desikan']) =>
  statisticsSheet({ regions, atlases, statistics, atlas: 'desikan', lang });
// A range as the sheet gives it: one value where both ends round alike.
const range = (values: number[], comma = false) => {
  const ends = [Math.min(...values), Math.max(...values)].map((value) =>
    comma ? value.toFixed(2).replace('.', ',') : value.toFixed(2),
  );
  return ends[0] === ends[1] ? ends[0] : ends.join('–');
};
const texts = (table: StatisticsTable | null) =>
  table?.rows.map((row) => row.map(({ text }) => text));

describe('the Statistics sheet', () => {
  it('pairs each structure’s volumes by side, lists midline ones apart, and the pial areas of the atlas on screen', () => {
    const en = sheet(registered);
    expect(en.structures.columns).toEqual(['Structure', 'Left', 'Right']);
    expect(texts(en.structures)).toEqual([
      ['Thalamus', `7${NNBSP}412${NNBSP}mm³`, `7${NNBSP}390${NNBSP}mm³`],
      ['Hippocampus', `3${NNBSP}517${NNBSP}mm³`, ''],
    ]);
    expect(texts(en.midline)).toEqual([['Brainstem', `20${NNBSP}586${NNBSP}mm³`]]);
    expect(en.regions!.title).toBe('Desikan-Killiany regions (1)');
    expect(en.regions!.table.columns).toEqual(['Region', 'Side', 'Pial area']);
    expect(texts(en.regions!.table)).toEqual([
      ['Superior frontal gyrus', 'Right', `4${NNBSP}321${NNBSP}mm²`],
    ]);
    expect(texts(sheet(registered, 'fr').regions!.table)).toEqual([
      ['Gyrus frontal supérieur', 'Droite', `4${NNBSP}321${NNBSP}mm²`],
    ]);
  });

  it('reads the input and leaves out the stages, surfaces, areas and checks that did not run', () => {
    const en = sheet(unregistered);
    expect(en.file).toBe('sub-01_T1w.nii.gz');
    // No break inside the shape or the voxel size.
    const x = ' × ';
    expect(en.input).toBe(`176${x}256${x}256 voxels of 1${x}1${x}1.2${NNBSP}mm`);
    expect(en.times).toEqual([
      { label: 'Reading and segmentation', value: `32${NNBSP}s` },
      { label: 'Building the 3D view', value: `4${NNBSP}s` },
    ]);
    // Without TopoFit the cortex is the hemisphere's envelope, whose area is no pial area.
    expect([en.surfaces, en.regions, en.registration, en.agreement]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(en.outsideTested).toBe(false);
    // How the cortex was made is said whichever way it was.
    expect(en.cortex).toEqual({
      text: 'Meshed from the labels; this browser has no WebGPU',
      meshed: true,
    });
    expect(sheet({ ...unregistered, cortex: 'fit-failed' }).cortex).toEqual({
      text: 'Meshed from the labels; the surface fit did not run on this device',
      meshed: true,
    });
    expect(sheet(registered).cortex).toEqual({
      text: 'White and pial surfaces fitted by TopoFit',
      meshed: false,
    });
    expect(sheet(unregistered, 'fr').input).toBe(
      `176${x}256${x}256 voxels de 1${x}1${x}1,2${NNBSP}mm`,
    );
  });

  it('sets each registration check beside the test scans’ range', () => {
    const [low, high] = [
      Math.min(...reference.registration.distance_error_percent.left),
      Math.max(...reference.registration.distance_error_percent.left),
    ];
    const en = sheet(registered);
    expect(texts(en.surfaces)).toEqual([
      ['Left', `80${NNBSP}123${NNBSP}mm²`, `190${NNBSP}000${NNBSP}mm²`],
      ['Right', `81${NNBSP}000${NNBSP}mm²`, `191${NNBSP}501${NNBSP}mm²`],
    ]);
    expect(en.registration!.rows[0]).toEqual([
      { text: 'Left' },
      { text: '19.3%', note: `Test scans: ${low.toFixed(1)}–${high.toFixed(1)}%` },
      { text: '0', note: 'Test scans: 0' },
    ]);
    expect(en.registration!.rows[1]![2]!.text).toBe('2');
    // 19.3% on the left is above every test scan, and so is a fold on the right.
    expect(en.outsideTested).toBe(true);
    const fr = sheet(registered, 'fr').registration!.rows[0]![1]!;
    expect(fr).toEqual({
      text: `19,3${NNBSP}%`,
      note: `IRM de test${NNBSP}: ${low.toFixed(1).replace('.', ',')}–${high.toFixed(1).replace('.', ',')}${NNBSP}%`,
    });
  });

  it('gives the tested agreement of the scan’s own atlases only, marking those the gate failed', () => {
    const { agreement } = sheet(registered, 'en', ['destrieux', 'desikan', 'learning']);
    expect(agreement!.rows.map(([atlas]) => atlas!.note)).toEqual([undefined, undefined]);
    expect(sheet(registered, 'en', ['hcp-mmp']).agreement!.rows[0]![0]).toEqual({
      text: 'HCP-MMP',
      note: 'Below 90% of FastSurfer on a test scan',
    });
    expect(agreement!.columns).toEqual(['Atlas', 'Test scans', 'FastSurfer']);
    const { route, fastsurfer } = reference.agreement.desikan;
    expect(texts(agreement)).toEqual([
      expect.arrayContaining(['Destrieux']),
      ['Desikan-Killiany', range(route), range(fastsurfer)],
    ]);
  });

  it('adds the test scans’ Dice to the note of an atlas the gate failed, in the reader’s language', () => {
    const { route, fastsurfer } = reference.agreement['hcp-mmp'];
    expect(atlasCaveat('hcp-mmp', 'en')).toContain(
      `(median Dice ${range(route)}, FastSurfer ${range(fastsurfer)})`,
    );
    expect(atlasCaveat('hcp-mmp', 'fr')).toContain(
      `(Dice médian ${range(route, true)}, FastSurfer ${range(fastsurfer, true)})`,
    );
    expect(atlasCaveat('desikan', 'en')).toBeNull();
  });
});
