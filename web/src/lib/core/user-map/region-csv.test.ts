import { expect, test } from 'vitest';
import type { Region } from '../../types/index.ts';
import { withoutBuild } from '../csv-test-support.ts';
import manifest from '../../../../../public/models/cdmd/manifest.json' with { type: 'json' };
import { SMALL_MM3, regionCsv } from './region-csv.ts';

const regions = [
  {
    id: 'aseg:left:10',
    label: 'Left Thalamus',
    source_name: 'Left-Thalamus',
    source_label_id: 10,
    hemisphere: 'left',
    kind: 'structure',
    atlas: 'aseg',
  },
  {
    id: 'hcp-mmp:right:1',
    label: 'V1, primary "visual"',
    source_name: 'R_V1_ROI',
    source_label_id: 1,
    hemisphere: 'right',
    kind: 'cortex',
    atlas: 'hcp-mmp',
  },
  {
    id: 'hcp-mmp:right:2',
    label: 'R MST ROI',
    source_name: 'R_MST_ROI',
    source_label_id: 2,
    hemisphere: 'right',
    kind: 'cortex',
    atlas: 'hcp-mmp',
  },
] as Region[];
const named = {
  title: 'Faces > Houses',
  file: 'zstat1.nii.gz',
  space: 'unstated',
  readAs: 'mni152nlin2009casym',
  statistic: 't',
  secondsPerVolume: null,
  registered: true,
  scan: null,
};

test('a map gives each region’s mean, SD and median with its coverage, named as its atlas names it', () => {
  const csv = regionCsv(
    {
      anatomy: 'cdmd',
      atlas: 'hcp-mmp',
      regions,
      table: {
        volumes: 1,
        points: Uint32Array.of(400, 8, 0),
        counts: Uint32Array.of(400, 3, 0),
        means: Float64Array.of(2.5, -0.125, Number.NaN),
        spread: {
          sd: Float64Array.of(0.75, 1 / 3, Number.NaN),
          median: Float64Array.of(2.25, 0, Number.NaN),
        },
      },
    },
    named,
  );
  expect(withoutBuild(csv).split('\r\n')).toEqual([
    'atlas,hemisphere,region,source_name,source_code,points,points_nonzero,coverage_nonzero,mean_nonzero,sd_nonzero,median_nonzero,withheld,anatomy,statistic,space,read_as,title,file',
    'aseg,left,Left Thalamus,Left-Thalamus,10,400,400,1,2.5,0.75,2.25,,cdmd,t,unstated,mni152nlin2009casym,Faces > Houses,zstat1.nii.gz',
    'hcp-mmp,right,"V1, primary ""visual""",R_V1_ROI,1,8,3,0.375,-0.125,0.3333333333333333,0,,cdmd,t,unstated,mni152nlin2009casym,Faces > Houses,zstat1.nii.gz',
    // No points, so no coverage and no values: empty, never 0.
    'hcp-mmp,right,R MST ROI,R_MST_ROI,2,0,0,,,,,,cdmd,t,unstated,mni152nlin2009casym,Faces > Houses,zstat1.nii.gz',
    '',
  ]);
});

test('a series gives the region × volume matrix, with the repetition time and the fewest points with a value', () => {
  const table = {
    volumes: 3,
    points: Uint32Array.of(10, 4, 0),
    counts: Uint32Array.of(10, 9, 10, 4, 0, 4, 0, 0, 0),
    means: Float64Array.of(1, 2, 3, 0.5, Number.NaN, -0.5, Number.NaN, Number.NaN, Number.NaN),
    spread: null,
  };
  const csv = (secondsPerVolume: number | null) =>
    withoutBuild(
      regionCsv(
        { anatomy: 'your-scan', atlas: 'hcp-mmp', regions, table },
        {
          ...named,
          space: 'scanner',
          readAs: 'scanner',
          statistic: null,
          secondsPerVolume,
          registered: false,
          scan: 'sub-01_T1w.nii.gz',
        },
      ),
    ).split('\r\n');
  expect(csv(2)).toEqual([
    'atlas,hemisphere,region,source_name,source_code,points,points_nonzero,coverage_nonzero,withheld,anatomy,scan,statistic,space,read_as,title,file,repetition_time_s,mean_nonzero_volume_1,mean_nonzero_volume_2,mean_nonzero_volume_3',
    'aseg,left,Left Thalamus,Left-Thalamus,10,10,9,0.9,,your-scan,sub-01_T1w.nii.gz,,scanner,scanner,Faces > Houses,zstat1.nii.gz,2,1,2,3',
    'hcp-mmp,right,"V1, primary ""visual""",R_V1_ROI,1,4,0,0,,your-scan,sub-01_T1w.nii.gz,,scanner,scanner,Faces > Houses,zstat1.nii.gz,2,0.5,,-0.5',
    'hcp-mmp,right,R MST ROI,R_MST_ROI,2,0,0,,,your-scan,sub-01_T1w.nii.gz,,scanner,scanner,Faces > Houses,zstat1.nii.gz,2,,,',
    '',
  ]);
  // A file whose header gives no spacing numbers its volumes only.
  expect(csv(null)[1]).toBe(
    'aseg,left,Left Thalamus,Left-Thalamus,10,10,9,0.9,,your-scan,sub-01_T1w.nii.gz,,scanner,scanner,Faces > Houses,zstat1.nii.gz,,1,2,3',
  );
});

test('a structure under 100 mm³ has no value of a registered map, and its row says why', () => {
  const [thalamus, area] = regions as [Region, Region];
  const small = { ...thalamus, label: 'Left VTA', segmentation_volume_mm3: 99.9 };
  const large = { ...thalamus, segmentation_volume_mm3: 100 };
  const table = {
    volumes: 1,
    points: Uint32Array.of(90, 100, 50),
    counts: Uint32Array.of(80, 100, 50),
    means: Float64Array.of(4, 5, 6),
    spread: { sd: Float64Array.of(1, 1, 1), median: Float64Array.of(4, 5, 6) },
  };
  const made = { anatomy: 'cdmd', atlas: 'hcp-mmp', regions: [small, large, area], table };
  const rows = (registered: boolean) =>
    regionCsv(made, { ...named, registered })
      .split('\r\n')
      .slice(1, 4);
  const carried = rows(true);
  expect(carried[0]).toContain(',10,90,,,,,,"under 100 mm3, registered map",cdmd');
  expect(carried[1]).toContain(',10,100,100,1,5,1,5,,cdmd');
  expect(carried[2]).toContain(',50,50,1,6,1,6,,cdmd');
  // A map in this brain's own space crossed no registration.
  expect(rows(false)[0]).toContain(',10,90,80,0.8888888888888888,4,1,4,,cdmd');
  // A scan's NextBrain nucleus states no volume, only that it is small.
  const { segmentation_volume_mm3: _, ...unstated } = small;
  expect(
    regionCsv(
      { ...made, regions: [{ ...unstated, small: true }, large, area] },
      { ...named, registered: true },
    ).split('\r\n')[1],
  ).toBe(carried[0]);

  const series = { ...table, volumes: 2, counts: Uint32Array.of(80, 80, 100, 100, 50, 50) };
  const matrix = regionCsv(
    {
      ...made,
      table: { ...series, means: Float64Array.of(4, 4, 5, 5, 6, 6), spread: null },
    },
    named,
  );
  expect(withoutBuild(matrix).split('\r\n')[1]).toMatch(
    /,10,90,,,"under 100 mm3, registered map",.*,,,$/,
  );
});

test('the reader’s map follows the volume the published layers follow', () => {
  expect(SMALL_MM3).toBe(manifest.landing.under_mm3);
});
