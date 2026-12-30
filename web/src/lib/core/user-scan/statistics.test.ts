import { describe, expect, it } from 'vitest';
import type { Region } from '../../types/index.ts';
import reference from './statistics-reference.json';
import {
  cortexMeanThickness,
  countFolds,
  DISTANCE_ERROR_MARGIN,
  fitOutsideTested,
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

// No measure given, so no quality row.
const ABSENT = {
  contrast: { absent: 'meshed' },
  cnr: { absent: 'meshed' },
  wm_snr: { missing: 'mri/norm.mgz' },
  euler: { absent: 'meshed' },
  defects: { absent: 'meshed' },
} as const;

describe('statisticsCsv', () => {
  const statistics = {
    input: { file: 'sub-01, T1w.nii.gz' },
    white_to_cortex: 1.532,
    surfaces: {
      left: { white_mm2: 80_000.126, pial_mm2: 190_000, vertices: 245_762 },
      right: { white_mm2: 81_000, pial_mm2: 191_000.5, vertices: 245_762 },
    },
    unparcelled: { left: 0.0731, right: 0 },
    thickness: {
      hemispheres: { left: 2.486, right: 2.504 },
      regions: { b: [1.812, 0.433] },
    },
    // Out of FreeSurfer's order, which the rows keep.
    volumes: {
      EstimatedTotalIntraCranialVol: 1_654_070.712,
      CortexVol: 492_908.9876,
      rhCortexVol: 245_580.548,
      lhCortexVol: 247_328.4396,
      BrainSegVol: 1_507_133,
    },
    gray_volumes: { b: 3_372.9934 },
    // Out of aparc.stats's order, which the rows keep.
    surface_measures: { b: { MeanCurv: 0.1328, NumVert: 1150, SurfArea: 853.21 } },
    quality: ABSENT,
  } as unknown as ScanStatistics;
  const regions = [
    {
      id: 'a',
      label: 'Left Thalamus',
      source_name: 'Left-Thalamus',
      source_label_id: 10,
      hemisphere: 'left',
      kind: 'structure',
      atlas: 'aseg',
      segmentation_volume_mm3: 7_412,
    },
    {
      id: 'b',
      label: 'V1, primary "visual"',
      source_name: 'R_V1_ROI',
      source_label_id: 1,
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
      surface_area_mm2: 9_500,
    },
  ] as Region[];

  it('has no row for an area projected over the hippocampus', () => {
    const projected = { ...regions[1]!, id: 'hcp-mmp:left:120', source_name: 'L_H_ROI' };
    const measured = {
      ...statistics,
      thickness: { ...statistics.thickness!, regions: { 'hcp-mmp:left:120': [2, 0.5] } },
      gray_volumes: { 'hcp-mmp:left:120': 1000 },
      surface_measures: { 'hcp-mmp:left:120': { NumVert: 1150 } },
    } as unknown as ScanStatistics;
    expect(statisticsCsv([projected], measured)).not.toContain('L_H_ROI');
  });

  it('has no volume of a caudate that is mostly CSF', () => {
    const caudate = { ...regions[0]!, id: 'aseg:left:11', source_name: 'Left-Caudate' };
    const row = '"sub-01, T1w.nii.gz",volume,aseg,left,Left Thalamus,Left-Caudate,10,7412,mm3';
    expect(statisticsCsv([caudate], statistics)).toContain(row);
    expect(statisticsCsv([{ ...caudate, mostly_csf: true }], statistics)).not.toContain('Caudate');
  });

  it('lists each structure’s volume, each hemisphere’s surfaces and thickness, each region’s pial area and thickness, then the global volumes by FreeSurfer’s names and each region’s GrayVol and other columns of aparc.stats, each row with the scan’s file and each region with its atlas’s own name and code', () => {
    expect(statisticsCsv(regions, statistics).split('\n')).toEqual([
      'scan,measure,atlas,hemisphere,region,source_name,source_code,value,unit',
      '"sub-01, T1w.nii.gz",volume,aseg,left,Left Thalamus,Left-Thalamus,10,7412,mm3',
      '"sub-01, T1w.nii.gz",white matter to cortex intensity,,,,,,1.532,ratio',
      '"sub-01, T1w.nii.gz",white surface area,,left,,,,80000.13,mm2',
      '"sub-01, T1w.nii.gz",pial surface area,,left,,,,190000,mm2',
      '"sub-01, T1w.nii.gz",white surface area,,right,,,,81000,mm2',
      '"sub-01, T1w.nii.gz",pial surface area,,right,,,,191000.5,mm2',
      // As the scan recorded it, not the 9,500 of 190,000 mm² this list leaves without a parcel.
      '"sub-01, T1w.nii.gz",pial surface without a parcel,desikan,left,,,,7.31,%',
      '"sub-01, T1w.nii.gz",pial surface without a parcel,desikan,right,,,,0,%',
      '"sub-01, T1w.nii.gz",mean cortical thickness,,left,,,,2.486,mm',
      '"sub-01, T1w.nii.gz",mean cortical thickness,,right,,,,2.504,mm',
      '"sub-01, T1w.nii.gz",pial surface area,hcp-mmp,right,"V1, primary ""visual""",R_V1_ROI,1,1234.57,mm2',
      '"sub-01, T1w.nii.gz","cortical thickness, mean",hcp-mmp,right,"V1, primary ""visual""",R_V1_ROI,1,1.812,mm',
      '"sub-01, T1w.nii.gz","cortical thickness, SD",hcp-mmp,right,"V1, primary ""visual""",R_V1_ROI,1,0.433,mm',
      '"sub-01, T1w.nii.gz",BrainSegVol,,,,,,1507133,mm3',
      '"sub-01, T1w.nii.gz",lhCortexVol,,left,,,,247328.44,mm3',
      '"sub-01, T1w.nii.gz",rhCortexVol,,right,,,,245580.55,mm3',
      '"sub-01, T1w.nii.gz",CortexVol,,,,,,492908.99,mm3',
      '"sub-01, T1w.nii.gz",EstimatedTotalIntraCranialVol,,,,,,1654070.71,mm3',
      '"sub-01, T1w.nii.gz",GrayVol,hcp-mmp,right,"V1, primary ""visual""",R_V1_ROI,1,3372.99,mm3',
      '"sub-01, T1w.nii.gz",NumVert,hcp-mmp,right,"V1, primary ""visual""",R_V1_ROI,1,1150,unitless',
      '"sub-01, T1w.nii.gz",SurfArea,hcp-mmp,right,"V1, primary ""visual""",R_V1_ROI,1,853.21,mm2',
      '"sub-01, T1w.nii.gz",MeanCurv,hcp-mmp,right,"V1, primary ""visual""",R_V1_ROI,1,0.1328,mm-1',
      '',
    ]);
  });

  it('has no mean thickness row for a hemisphere a lesion leaves unmeasured', () => {
    const rows = statisticsCsv(regions, {
      ...statistics,
      thickness: { ...statistics.thickness!, hemispheres: { left: null, right: 2.504 } },
    })
      .split('\n')
      .filter((row) => row.includes('mean cortical thickness,,'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('mean cortical thickness,,right,,,,2.504,mm');
  });

  it('names the averaging method when a subject lacks cortex labels', () => {
    const csv = statisticsCsv(regions, {
      ...statistics,
      cortex: 'subject',
      input: { ...statistics.input, file: 'bert', cortex_labels: false },
    });
    expect(csv).toContain(
      'bert,mean cortical thickness,,left,,positive thickness vertices,,2.486,mm',
    );
  });

  it('lists the volumes and the contrast alone where no surfaces were fitted', () => {
    const unfitted = {
      input: { file: 'orig.mgz' },
      white_to_cortex: 0.96,
      surfaces: null,
      volumes: { BrainSegVolNotVent: 1_181_641, CerebralWhiteMatterVol: 466_968 },
      gray_volumes: null,
      quality: ABSENT,
    } as ScanStatistics;
    expect(statisticsCsv(regions, unfitted).split('\n')).toEqual([
      'scan,measure,atlas,hemisphere,region,source_name,source_code,value,unit',
      'orig.mgz,volume,aseg,left,Left Thalamus,Left-Thalamus,10,7412,mm3',
      'orig.mgz,white matter to cortex intensity,,,,,,0.96,ratio',
      'orig.mgz,BrainSegVolNotVent,,,,,,1181641,mm3',
      'orig.mgz,CerebralWhiteMatterVol,,,,,,466968,mm3',
      '',
    ]);
  });

  it('follows a subject folder’s voxel count with aseg.stats’ Volume_mm3 where it is corrected', () => {
    const corrected = { ...statistics, partial_volumes: { a: 7_781.9 } } as ScanStatistics;
    expect(statisticsCsv(regions, corrected).split('\n').slice(1, 4)).toEqual([
      '"sub-01, T1w.nii.gz",volume,aseg,left,Left Thalamus,Left-Thalamus,10,7412,mm3',
      '"sub-01, T1w.nii.gz",Volume_mm3,aseg,left,Left Thalamus,Left-Thalamus,10,7781.9,mm3',
      '"sub-01, T1w.nii.gz",white matter to cortex intensity,,,,,,1.532,ratio',
    ]);
  });
});

describe('cortexMeanThickness', () => {
  const label = (vertices: number[]) =>
    [
      '#!ascii label',
      String(vertices.length),
      ...vertices.map((v) => `${v}  1.000  2.000  3.000 0.0000000000`),
      '',
    ].join('\n');

  it('averages the label’s vertices that carry an annotation, each once and zeros included, as aparc.stats’ MeanThickness', () => {
    const thickness = Float32Array.of(2, 0, 3, 5, 7);
    // Vertex 2 listed twice, vertex 3 without an annotation, vertex 4 outside the label.
    const annotation = Int32Array.of(1639705, 1639705, 9182740, 0, 9182740);
    expect(cortexMeanThickness(label([0, 1, 2, 2, 3]), annotation, thickness)).toBe(1.66667);
  });

  it('sums in single precision, as FreeSurfer does', () => {
    // 2⁻²⁴ added to 1 is lost in single precision; a hundred of them move the sixth digit in double.
    const thickness = Float32Array.from({ length: 101 }, (_, v) => (v ? 2 ** -24 : 1));
    const all = Array.from({ length: 101 }, (_, v) => v);
    const mean = cortexMeanThickness(label(all), new Int32Array(101).fill(1), thickness);
    expect(mean).toBe(0.00990099);
    expect(+((1 + 100 * 2 ** -24) / 101).toPrecision(6)).not.toBe(mean);
  });

  it('refuses a label whose count is not its rows’, or a row that names no vertex of the surface', () => {
    const thickness = new Float32Array(3).fill(2);
    const annotation = new Int32Array(3).fill(1);
    expect(() =>
      cortexMeanThickness(label([0, 1]).replace('\n2\n', '\n3\n'), annotation, thickness),
    ).toThrow('count');
    expect(() => cortexMeanThickness(label([0, 3]), annotation, thickness)).toThrow('no vertex');
    // Number('') is zero. An empty row must not add vertex 0 to the hemisphere's mean.
    expect(() =>
      cortexMeanThickness('#!ascii label\n2\n  \n1 1 2 3 0', annotation, thickness),
    ).toThrow('no vertex');
    expect(() => cortexMeanThickness(label([0, 2]), annotation.slice(0, 2), thickness)).toThrow(
      'vertices',
    );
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

describe('fitOutsideTested', () => {
  const highest = Math.max(...reference.registration.distance_error_percent.right);
  const check = (distance_error_percent: number, folds = 0) => ({
    left: { distance_error_percent: 18, folds: 0 },
    right: { distance_error_percent, folds },
  });

  it('flags a distance error past the test scans’ highest by more than two runs of one scan differ', () => {
    // bert's right hemisphere run again: 20.1 against the 19.99 in the reference.
    expect(fitOutsideTested(check(highest + 0.11))).toBe(false);
    expect(fitOutsideTested(check(highest + DISTANCE_ERROR_MARGIN))).toBe(false);
    expect(fitOutsideTested(check(highest + DISTANCE_ERROR_MARGIN + 0.01))).toBe(true);
  });

  it('flags a fold the test scans did not leave', () => {
    expect(fitOutsideTested(check(18, 1))).toBe(true);
  });
});

describe('statisticsCsv’s quality rows', () => {
  const region = {
    id: 'desikan:right:28',
    label: 'Superior frontal gyrus',
    source_name: 'superiorfrontal',
    source_label_id: 28,
    hemisphere: 'right',
    kind: 'cortex',
    atlas: 'desikan',
  } as Region;
  const statistics = {
    input: { file: 'bert' },
    white_to_cortex: 1.4,
    surfaces: null,
    volumes: {},
    quality: {
      contrast: {
        hemispheres: { left: 19.174196, right: 18.713188 },
        regions: { 'desikan:right:28': [17.123456, 6.987654] },
      },
      cnr: {
        left: { gray_white: 1.9457461, gray_csf: 0.830287 },
        right: { gray_white: 1.848964, gray_csf: 0.890973 },
      },
      wm_snr: { snr: 37.575603, mean: 107.769875, sd: 2.868081, voxels: 53_601 },
      euler: { left: -24, right: -22 },
      defects: { left: 18, right: 17 },
    },
  } as unknown as ScanStatistics;

  it('names each quality row after FreeSurfer’s file or tool, at the decimals it prints, after the volumes', () => {
    expect(statisticsCsv([region], statistics).split('\n').slice(2)).toEqual([
      'bert,w-g.pct Mean,desikan,left,,,,19.1742,%',
      'bert,w-g.pct Mean,desikan,right,,,,18.7132,%',
      'bert,w-g.pct Mean,desikan,right,Superior frontal gyrus,superiorfrontal,28,17.1235,%',
      'bert,w-g.pct StdDev,desikan,right,Superior frontal gyrus,superiorfrontal,28,6.9877,%',
      'bert,mri_cnr gray/white CNR,,left,,,,1.945746,ratio',
      'bert,mri_cnr gray/csf CNR,,left,,,,0.830287,ratio',
      'bert,mri_cnr gray/white CNR,,right,,,,1.848964,ratio',
      'bert,mri_cnr gray/csf CNR,,right,,,,0.890973,ratio',
      'bert,wm-anat-snr SNR,,,,,,37.5756,ratio',
      'bert,orig.nofix Euler number,,left,,,,-24,unitless',
      'bert,orig.nofix Euler number,,right,,,,-22,unitless',
      'bert,orig.nofix defects,,left,,,,18,count',
      'bert,orig.nofix defects,,right,,,,17,count',
      '',
    ]);
  });

  it('writes no row for an absent measure', () => {
    const absent = { ...statistics, quality: ABSENT } as ScanStatistics;
    expect(statisticsCsv([region], absent).split('\n')).toHaveLength(3);
  });
});
