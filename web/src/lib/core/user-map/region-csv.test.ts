import { expect, test } from 'vitest';
import type { Region } from '../../types/index.ts';
import { regionCsv } from './region-csv.ts';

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
const named = { file: 'zstat1.nii.gz', template: 'mni152nlin2009casym', secondsPerVolume: null };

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
  expect(csv.split('\r\n')).toEqual([
    'atlas,hemisphere,region,source_name,source_code,points,points_with_value,coverage,mean,sd,median,anatomy,template,file',
    'aseg,left,Left Thalamus,Left-Thalamus,10,400,400,1,2.5,0.75,2.25,cdmd,mni152nlin2009casym,zstat1.nii.gz',
    'hcp-mmp,right,"V1, primary ""visual""",R_V1_ROI,1,8,3,0.375,-0.125,0.3333333333333333,0,cdmd,mni152nlin2009casym,zstat1.nii.gz',
    // No points, so no coverage and no values: empty, never 0.
    'hcp-mmp,right,R MST ROI,R_MST_ROI,2,0,0,,,,,cdmd,mni152nlin2009casym,zstat1.nii.gz',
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
    regionCsv(
      { anatomy: 'your-scan', atlas: 'hcp-mmp', regions, table },
      { ...named, template: 'scanner', secondsPerVolume },
    ).split('\r\n');
  expect(csv(2)).toEqual([
    'atlas,hemisphere,region,source_name,source_code,points,points_with_value,coverage,anatomy,template,file,repetition_time_s,volume_1,volume_2,volume_3',
    'aseg,left,Left Thalamus,Left-Thalamus,10,10,9,0.9,your-scan,scanner,zstat1.nii.gz,2,1,2,3',
    'hcp-mmp,right,"V1, primary ""visual""",R_V1_ROI,1,4,0,0,your-scan,scanner,zstat1.nii.gz,2,0.5,,-0.5',
    'hcp-mmp,right,R MST ROI,R_MST_ROI,2,0,0,,your-scan,scanner,zstat1.nii.gz,2,,,',
    '',
  ]);
  // A file whose header gives no spacing numbers its volumes only.
  expect(csv(null)[1]).toBe(
    'aseg,left,Left Thalamus,Left-Thalamus,10,10,9,0.9,your-scan,scanner,zstat1.nii.gz,,1,2,3',
  );
});
