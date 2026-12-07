import { describe, expect, it } from 'vitest';
import type { Region } from '../../types/index.ts';
import reference from './statistics-reference.json';
import {
  countFolds,
  fitOutsideTested,
  lowerAgreement,
  statisticsCsv,
  statisticsCsvName,
  voxelSizes,
  type ScanStatistics,
} from './statistics.ts';

// An octahedron about the origin, its eight faces wound outward.
const OCTAHEDRON = Float32Array.of(1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1);
const FACES = Uint32Array.of(
  0,
  2,
  4,
  2,
  1,
  4,
  1,
  3,
  4,
  3,
  0,
  4,
  2,
  0,
  5,
  1,
  2,
  5,
  3,
  1,
  5,
  0,
  3,
  5,
);

describe('countFolds', () => {
  it('counts the triangles that face inward', () => {
    expect(countFolds(OCTAHEDRON, FACES)).toBe(0);
    const folded = FACES.slice();
    folded.set([2, 0, 4], 0);
    expect(countFolds(OCTAHEDRON, folded)).toBe(1);
    expect(countFolds(OCTAHEDRON, FACES.slice().reverse())).toBe(8);
  });
});

describe('voxelSizes', () => {
  it('reads each axis’s size from its column, whatever the rotation', () => {
    // Columns of 0.8, 1 and 1.2 mm, the first two turned 90° about z.
    const turned = [
      [0, -1, 0, 0],
      [0.8, 0, 0, 0],
      [0, 0, 1.2, 0],
      [0, 0, 0, 1],
    ];
    expect(voxelSizes(turned)).toEqual([0.8, 1, 1.2]);
  });
});

describe('statisticsCsv', () => {
  const statistics = {
    input: { file: 'sub-01, T1w.nii.gz' },
    surfaces: {
      left: { white_mm2: 80_000.126, pial_mm2: 190_000, vertices: 245_762 },
      right: { white_mm2: 81_000, pial_mm2: 191_000.5, vertices: 245_762 },
    },
  } as ScanStatistics;
  const regions = [
    {
      id: 'a',
      label: 'Left Thalamus',
      hemisphere: 'left',
      kind: 'structure',
      atlas: 'aseg',
      segmentation_volume_mm3: 7_412,
    },
    {
      id: 'b',
      label: 'V1, primary "visual"',
      hemisphere: 'right',
      kind: 'cortex',
      atlas: 'hcp-mmp',
      surface_area_mm2: 1_234.567,
    },
    {
      id: 'c',
      label: 'Unknown · left',
      hemisphere: 'left',
      kind: 'non-region',
      atlas: 'desikan',
      surface_area_mm2: 9,
    },
  ] as Region[];

  it('lists each structure’s volume, each hemisphere’s surfaces, then each region’s pial area, each row with the scan’s file', () => {
    expect(statisticsCsv(regions, statistics).split('\n')).toEqual([
      'scan,measure,atlas,hemisphere,region,value,unit',
      '"sub-01, T1w.nii.gz",volume,aseg,left,Left Thalamus,7412,mm3',
      '"sub-01, T1w.nii.gz",white surface area,,left,,80000.13,mm2',
      '"sub-01, T1w.nii.gz",pial surface area,,left,,190000,mm2',
      '"sub-01, T1w.nii.gz",white surface area,,right,,81000,mm2',
      '"sub-01, T1w.nii.gz",pial surface area,,right,,191000.5,mm2',
      '"sub-01, T1w.nii.gz",pial surface area,hcp-mmp,right,"V1, primary ""visual""",1234.57,mm2',
      '',
    ]);
  });

  it('lists volumes alone where no surfaces were fitted', () => {
    const unfitted = { input: { file: 'orig.mgz' }, surfaces: null } as ScanStatistics;
    expect(statisticsCsv(regions, unfitted).split('\n')).toEqual([
      'scan,measure,atlas,hemisphere,region,value,unit',
      'orig.mgz,volume,aseg,left,Left Thalamus,7412,mm3',
      '',
    ]);
  });
});

describe('statisticsCsvName', () => {
  it('names the CSV after the scan’s file, without its NIfTI or MGH extension', () => {
    expect(statisticsCsvName('sub-01_T1w.nii.gz')).toBe('sub-01_T1w-planum-statistics.csv');
    expect(statisticsCsvName('orig.mgz')).toBe('orig-planum-statistics.csv');
    expect(statisticsCsvName('rawavg.MGH')).toBe('rawavg-planum-statistics.csv');
    expect(statisticsCsvName('nu.mgh.gz')).toBe('nu-planum-statistics.csv');
    expect(statisticsCsvName('Sujet été 2.NII')).toBe('Sujet_été_2-planum-statistics.csv');
    // No name a file system would refuse, and none that is empty.
    expect(statisticsCsvName('a/b:c?.nii')).toBe('a_b_c_-planum-statistics.csv');
    expect(statisticsCsvName('.nii.gz')).toBe('scan-planum-statistics.csv');
  });
});

describe('lowerAgreement', () => {
  it('gives the test scans’ Dice of an atlas the gate failed, and nothing for one it passed or never tested', () => {
    expect(lowerAgreement('hcp-mmp')).toEqual(reference.agreement['hcp-mmp']);
    expect(lowerAgreement('destrieux')).toBeNull();
    expect(lowerAgreement('yeo17')).toBeNull();
  });
});

describe('fitOutsideTested', () => {
  const highest = Math.max(...reference.registration.distance_error_percent.right);
  const check = (distance_error_percent: number, folds = 0) => ({
    left: { distance_error_percent: 18, folds: 0 },
    right: { distance_error_percent, folds },
  });

  it('flags a distance error above the test scans’ highest as the sheet rounds it', () => {
    expect(fitOutsideTested(check(highest + 0.04))).toBe(false);
    expect(fitOutsideTested(check(highest + 0.1))).toBe(true);
  });

  it('flags a fold the test scans did not leave', () => {
    expect(fitOutsideTested(check(18, 1))).toBe(true);
  });
});
