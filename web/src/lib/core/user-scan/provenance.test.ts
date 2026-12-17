import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { GRID_TO_SCANNER } from './files-test-support.ts';
import {
  browserRuntime,
  PROVENANCE_SCHEMA,
  readProvenance,
  scanProvenance,
  WEIGHTS,
} from './provenance.ts';
import { ScanError } from './scan-error.ts';

const FITTED: Parameters<typeof scanProvenance>[0] = {
  input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1.2] },
  cortex: 'fitted',
  seconds: { segmentation: 30, surfaces: 12, registration: null, building: 4 },
  registration: null,
  white_to_cortex: 1.4,
  unparcelled: { left: 0.1, right: 0.12 },
};
const SUBJECT = {
  ...FITTED,
  input: { ...FITTED.input, freesurfer: '8.2.0' },
  cortex: 'subject',
  seconds: { segmentation: null, surfaces: null, registration: null, building: 3 },
  folder_atlases: ['desikan', 'destrieux'],
} satisfies typeof FITTED;
const MESHED = {
  ...FITTED,
  cortex: 'no-licence',
  seconds: { ...FITTED.seconds, surfaces: null },
  unparcelled: null,
} satisfies typeof FITTED;
const ATLASES = [
  { id: 'desikan', label: 'Desikan-Killiany', citation: 'https://doi.org/10.1016/1' },
  { id: 'hcp-mmp', label: 'HCP-MMP', citation: 'https://doi.org/10.1038/2' },
];
const RUNTIME = {
  user_agent: 'Mozilla/5.0 Chrome/143',
  webgpu: { vendor: 'apple', architecture: 'metal-3' },
};
const made = (statistics: Parameters<typeof scanProvenance>[0]) =>
  scanProvenance(statistics, 'Made by', GRID_TO_SCANNER, ATLASES, RUNTIME);

const bytes = (provenance: object) => new TextEncoder().encode(JSON.stringify(provenance)).buffer;

describe('provenance.json', () => {
  it('reads back what the anatomy wrote, without the export’s stamp', () => {
    for (const statistics of [FITTED, SUBJECT, MESHED]) {
      const written = made(statistics);
      const exported = { ...written, exported: { date: '2026-12-09', planum: '0.1.2' } };
      expect(readProvenance(bytes(exported))).toEqual({ provenance: written, sha256: undefined });
    }
    // The checksums of the files exported, the tracts of a TractSeg folder among them.
    const sha256 = { 'mri/orig.mgz': 'a'.repeat(64), 'tracts/AF_left.trk': 'b'.repeat(64) };
    const exported = { ...made(FITTED), exported: { date: '2026-12-17', planum: '0.1.2', sha256 } };
    expect(readProvenance(bytes(exported)).sha256).toEqual(sha256);
    // The folder's FreeSurfer, where its build stamp names one.
    expect(made(SUBJECT).steps).toEqual([
      { step: 'reading', tool: 'FreeSurfer subject folder', version: 'FreeSurfer 8.2.0' },
    ]);
    expect(made({ ...SUBJECT, input: { ...FITTED.input, freesurfer: null } }).steps).toEqual([
      { step: 'reading', tool: 'FreeSurfer subject folder' },
    ]);
    expect(made(MESHED).steps.map(({ step }) => step)).toEqual(['segmentation']);
  });

  it('names the weights each model ran with by their SHA-256, as Planum serves them', async () => {
    const sha256 = async (path: string) =>
      createHash('sha256')
        .update(await readFile(new URL(path, import.meta.url)))
        .digest('hex');
    const served = {
      mindsnap: {
        'mindsnap.bin': '../../../../node_modules/@brainchop/core/dist/models/mindsnap.bin',
      },
      topofit: { 'align.onnx': './topofit/align.onnx', 'topofit.onnx': './topofit/topofit.onnx' },
      cerebnet: Object.fromEntries(
        ['axial', 'coronal', 'sagittal'].map((plane) => [
          `cerebnet-${plane}.onnx`,
          `./cerebnet/cerebnet-${plane}.onnx`,
        ]),
      ),
    };
    for (const [model, files] of Object.entries(served))
      for (const [name, path] of Object.entries(files))
        expect(WEIGHTS[model as keyof typeof WEIGHTS], name).toHaveProperty(
          [name],
          await sha256(path),
        );
    const written = made({ ...FITTED, seconds: { ...FITTED.seconds, lobules: 5.4 } });
    expect(written.steps.map((step) => 'weights' in step && step.weights)).toEqual([
      WEIGHTS.mindsnap,
      WEIGHTS.topofit,
      WEIGHTS.cerebnet,
    ]);
  });

  it('records the grid’s resampling, each atlas’s source, the browser and the sheet’s cautions', () => {
    const fitted = made(FITTED);
    expect(fitted.grid.resampling).toMatch(/^The input sampled trilinearly/);
    expect(made(SUBJECT).grid.resampling).toMatch(/^The subject’s mri\/orig\.mgz/);
    expect(fitted.atlases).toEqual([
      { ...ATLASES[0], source: expect.stringMatching(/^MindSnap’s labels/) as unknown },
      { ...ATLASES[1], source: expect.stringMatching(/^MindSnap’s labels/) as unknown },
    ]);
    const registration = {
      left: { distance_error_percent: 18, folds: 0 },
      right: { distance_error_percent: 90, folds: 0 },
    };
    expect(made({ ...FITTED, registration }).atlases[1]!.source).toMatch(
      /^fsaverage, .* FreeSurfer 8\.2’s registration$/,
    );
    expect(made(SUBJECT).atlases.map(({ source }) => source)).toEqual([
      'the subject folder’s own annotation',
      expect.stringMatching(/^fsaverage, .* the subject’s sphere\.reg$/),
    ]);
    expect(fitted.browser).toEqual(RUNTIME);
    expect(fitted.cautions).toEqual([]);
    expect(
      made({
        ...FITTED,
        input: { ...FITTED.input, voxel_mm: [1, 1, 1.6] },
        white_to_cortex: 1.1,
        unparcelled: { left: 0.1, right: 0.2 },
        registration,
        labels_at_edge: true,
      }).cautions,
    ).toEqual([
      'weak-t1-contrast',
      'unparcelled-right',
      'coarse-voxels',
      'registration-outside-tested',
      'labels-at-edge',
    ]);
    expect(made({ ...FITTED, labels_at_edge: false }).cautions).toEqual([]);
    expect(made({ ...FITTED, background_hidden: true }).cautions).toEqual(['background-hidden']);
    // A subject's labels and surfaces are FreeSurfer's: the sheet's cautions on them do not bear.
    expect(made({ ...SUBJECT, white_to_cortex: 1.1 }).cautions).toEqual([]);
    // Its FreeSurfer's does.
    for (const freesurfer of ['5.2.0', null])
      expect(made({ ...SUBJECT, input: { ...SUBJECT.input, freesurfer } }).cautions).toEqual([
        'earlier-freesurfer',
      ]);
  });

  it('names CerebNet’s run where the scan’s lobules were labelled in the browser', () => {
    const steps = (lobules: number | null) =>
      made({ ...FITTED, seconds: { ...FITTED.seconds, lobules } }).steps.map(({ step }) => step);
    expect(steps(5.4)).toEqual(['segmentation', 'surfaces', 'lobules']);
    expect(steps(null)).toEqual(['segmentation', 'surfaces']);
    const written = made({ ...FITTED, seconds: { ...FITTED.seconds, lobules: 5.4 } });
    expect(written.steps[2]).toMatchObject({
      tool: 'FastSurfer CerebNet',
      model: expect.stringContaining('doi:10.5281/zenodo.10390742, CC BY 4.0'),
    });
    expect(readProvenance(bytes(written)).provenance).toEqual(written);
  });

  it('refuses one of an earlier form as an earlier Planum’s', () => {
    const earlier = { ...made(FITTED), schema_version: PROVENANCE_SCHEMA - 1 };
    const refusal: unknown = (() => {
      try {
        return readProvenance(bytes(earlier));
      } catch (error) {
        return error;
      }
    })();
    expect(refusal).toBeInstanceOf(ScanError);
    expect(refusal).toMatchObject({ code: 'archiveOld' });
  });

  it('refuses one of a later version, or that contradicts itself', () => {
    const fitted = made(FITTED);
    const subject = made(SUBJECT);
    const cases: Record<string, object> = {
      version: { ...fitted, schema_version: PROVENANCE_SCHEMA + 1 },
      'no input file': { ...fitted, input: { shape: [256, 256, 256] } },
      'invalid checksum': {
        ...fitted,
        exported: { date: '2026-11-10', planum: '0.1.2', sha256: { 'mri/orig.mgz': 'abc' } },
      },
      'a checksum outside the folder': {
        ...fitted,
        exported: {
          date: '2026-11-10',
          planum: '0.1.2',
          sha256: { 'mri/orig.mgz': 'a'.repeat(64), 'stats/aseg.stats': 'b'.repeat(64) },
        },
      },
      'missing processing steps': { ...fitted, steps: undefined },
      'invalid processing step': { ...fitted, steps: [null] },
      'a fitted cortex with only a reading step': { ...fitted, steps: subject.steps },
      'fractional shape': { ...fitted, input: { ...fitted.input, shape: [176, 220.5, 220] } },
      'zero voxel size': { ...fitted, input: { ...fitted.input, voxel_mm: [1, 1, 0] } },
      'wrong grid': { ...fitted, grid: { ...fitted.grid, shape: [255, 256, 256] } },
      'wrong orientation': { ...fitted, grid: { ...fitted.grid, orientation: 'RAS' } },
      'negative duration': { ...fitted, seconds: { ...fitted.seconds, building: -1 } },
      'missing hemisphere': {
        ...fitted,
        registration: { left: { distance_error_percent: 5, folds: 0 } },
        seconds: { ...fitted.seconds, registration: 5 },
      },
      'unknown folder atlas': { ...subject, folder_atlases: ['desikan', 'custom'] },
      'no Desikan annotation': { ...subject, folder_atlases: [] },
      'invalid version type': { ...subject, input: { ...subject.input, freesurfer: 8 } },
      'another cortex': { ...fitted, cortex: 'inflated' },
      'no grid': { ...fitted, grid: { ...fitted.grid, vox2ras: GRID_TO_SCANNER.slice(0, 3) } },
      'a grid of text': {
        ...fitted,
        grid: { ...fitted.grid, vox2ras: GRID_TO_SCANNER.map((row) => row.map(String)) },
      },
      'no building time': { ...fitted, seconds: { ...fitted.seconds, building: null } },
      'no cautions': { ...fitted, cautions: undefined },
      'a caution not named': { ...fitted, cautions: [1] },
      'a fitted scan with folder atlases': { ...fitted, folder_atlases: ['desikan'] },
      'a subject without them': { ...subject, folder_atlases: undefined },
      'a registered subject': { ...subject, registration: {} },
      'a registered meshed cortex': { ...made(MESHED), registration: {} },
    };
    for (const [name, provenance] of Object.entries(cases)) {
      expect(() => readProvenance(bytes(provenance)), name).toThrow(
        'The archive’s provenance.json is not one Planum reads back',
      );
    }
  });
});

describe('browserRuntime', () => {
  it('names the hardware adapter the models run on, and none for a software one or a refusal', async () => {
    const answering = (answer: () => Promise<unknown>) =>
      vi.stubGlobal('navigator', { userAgent: 'Test', gpu: { requestAdapter: answer } });
    try {
      answering(async () => ({ info: { vendor: 'apple', architecture: 'metal-3' } }));
      expect(await browserRuntime()).toEqual({
        user_agent: 'Test',
        webgpu: { vendor: 'apple', architecture: 'metal-3' },
      });
      answering(async () => ({ info: { vendor: 'google', architecture: 'swiftshader' } }));
      expect((await browserRuntime()).webgpu).toBeNull();
      // A subject folder uses no WebGPU, and opens whatever the browser answers.
      answering(() => Promise.reject(new Error('WebGPU is disabled')));
      expect((await browserRuntime()).webgpu).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
