import { describe, expect, it } from 'vitest';
import { GRID_TO_SCANNER } from './files-test-support.ts';
import { readProvenance, scanProvenance } from './provenance.ts';
import type { ScanStatistics } from './statistics.ts';

const FITTED: Omit<ScanStatistics, 'thickness' | 'unparcelled'> = {
  schema_version: 1,
  input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1.2] },
  white_to_cortex: 1.5,
  cortex: 'fitted',
  seconds: { segmentation: 30, surfaces: 12, registration: null, building: 4 },
  surfaces: null,
  registration: null,
};
const SUBJECT = {
  ...FITTED,
  cortex: 'subject',
  seconds: { segmentation: null, surfaces: null, registration: null, building: 3 },
  folder_atlases: ['desikan', 'destrieux'],
} satisfies typeof FITTED;

const bytes = (provenance: object) => new TextEncoder().encode(JSON.stringify(provenance)).buffer;

describe('provenance.json', () => {
  it('reads back what the anatomy wrote, without the export’s stamp', () => {
    for (const statistics of [FITTED, SUBJECT]) {
      const written = scanProvenance(statistics, 'Made by', GRID_TO_SCANNER);
      const exported = { ...written, exported: { date: '2026-12-09', planum: '0.1.2' } };
      expect(readProvenance(bytes(exported))).toEqual(written);
    }
    expect(scanProvenance(SUBJECT, 'Made by', GRID_TO_SCANNER).steps).toEqual([
      { step: 'reading', tool: 'FreeSurfer subject folder' },
    ]);
  });

  it('names CerebNet’s run where the scan’s lobules were labelled in the browser', () => {
    const steps = (lobules: number | null) =>
      scanProvenance(
        { ...FITTED, seconds: { ...FITTED.seconds, lobules } },
        'Made by',
        GRID_TO_SCANNER,
      ).steps.map(({ step }) => step);
    expect(steps(5.4)).toEqual(['segmentation', 'surfaces', 'lobules']);
    expect(steps(null)).toEqual(['segmentation', 'surfaces']);
    const written = scanProvenance(
      { ...FITTED, seconds: { ...FITTED.seconds, lobules: 5.4 } },
      'Made by',
      GRID_TO_SCANNER,
    );
    expect(written.steps[2]).toMatchObject({
      tool: 'FastSurfer CerebNet',
      model: expect.stringContaining('doi:10.5281/zenodo.10390742, CC BY 4.0'),
    });
    expect(readProvenance(bytes(written))).toEqual(written);
  });

  it('refuses one of another version, of a cortex meshed from the labels, or that contradicts itself', () => {
    const fitted = scanProvenance(FITTED, 'Made by', GRID_TO_SCANNER);
    const subject = scanProvenance(SUBJECT, 'Made by', GRID_TO_SCANNER);
    const cases: Record<string, object> = {
      version: { ...fitted, schema_version: 2 },
      'no input file': { ...fitted, input: { shape: [256, 256, 256] } },
      'meshed from the labels': { ...fitted, cortex: 'no-licence' },
      'no grid': { ...fitted, grid: { ...fitted.grid, vox2ras: GRID_TO_SCANNER.slice(0, 3) } },
      'a grid of text': {
        ...fitted,
        grid: { ...fitted.grid, vox2ras: GRID_TO_SCANNER.map((row) => row.map(String)) },
      },
      'no building time': { ...fitted, seconds: { ...fitted.seconds, building: null } },
      'a fitted scan with folder atlases': { ...fitted, folder_atlases: ['desikan'] },
      'a subject without them': { ...subject, folder_atlases: undefined },
      'a registered subject': { ...subject, registration: fitted.registration ?? {} },
    };
    for (const [name, provenance] of Object.entries(cases)) {
      expect(() => readProvenance(bytes(provenance)), name).toThrow(
        'The archive’s provenance.json is not one Planum reads back',
      );
    }
  });
});
