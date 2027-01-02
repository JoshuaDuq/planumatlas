import { beforeAll, describe, expect, it } from 'vitest';
import { GRID, shadedAnatomy } from './anatomy.ts';
import { annotationName, colourTable, writeVertexValues } from './annotation.ts';
import { readAnnotation } from './annotation-test-support.ts';
import {
  EXPORT_LABELS,
  EXPORT_README,
  EXPORT_STATISTICS,
  EXPORT_T1,
  scanExport,
} from './export.ts';
import { scanFiles, wholeFiles } from './files.ts';
import { addCaudates, GRID_TO_SCANNER, syntheticScan } from './files-test-support.ts';
import { readLayers } from './fsaverage/read.ts';
import { occlusionOf } from './occlusion.ts';
import { contrastByRegion, contrastFiles, writeVertexMgh } from './quality.ts';
import { stubOcclusionWorkers } from './occlusion-test-support.ts';
import { PROVENANCE_FILE } from './provenance.ts';
import { readSurface, writeSurface } from './register/surface-file.ts';
import { WARP_FILE } from './mni.ts';
import { surfaceAreas, whiteToCortex } from './scan.ts';
import { STATISTICS_FILE, type ScanStatistics } from './statistics.ts';
import { readSubjectFiles, unpacked, type SubjectBuffers } from './subject.ts';
import type { Hemisphere } from './topofit/preprocess.ts';
import type { HemisphereSurfaces } from './topofit/surfaces.ts';
import { scanVolumes } from './volumes.ts';
import { readZip } from './zip-test-support.ts';
import type { CoordinateSpaces } from '../../types/index.ts';
import { readNifti } from '../user-map/nifti.ts';
import {
  buffers,
  buildSubject,
  cast,
  expectCarried,
  expectReadBack,
  faces,
  files,
  fsaverage,
  given,
  HEMISPHERES,
  inCortex,
  inflated,
  json,
  MAKER,
  medial,
  NAME,
  placed,
  shells,
  subjectFiles,
  subjectFolder,
  sulcAt,
  TALAIRACH,
  vertices,
  warp,
} from './subject-test-support.ts';

describe('the anatomy of a subject', () => {
  beforeAll(buildSubject, 120_000);

  it('exports a subject folder Planum reads back: its files as the scan shows them, and the atlases it lacks', async () => {
    const { name, bytes } = await scanExport(files, new Date(2026, 11, 8));
    expect(name).toBe('bert-planum.zip');
    const entries = new Map(readZip(bytes).map((entry) => [entry.name, entry.bytes]));
    const both = (file: string) => HEMISPHERES.map((hemi) => `${hemi}.${file}`);
    expect([...entries.keys()]).toEqual(
      [
        EXPORT_README,
        PROVENANCE_FILE,
        EXPORT_T1,
        'mri/aparc+aseg.mgz',
        ...['white', 'pial', 'sphere.reg', 'thickness', 'sulc']
          .flatMap(both)
          .map((f) => `surf/${f}`),
        ...given.atlasRecords.atlases
          .flatMap(({ id }) => both(`${annotationName(id as never)}.annot`))
          .map((f) => `label/${f}`),
        ...both('cortex.label').map((f) => `label/${f}`),
        // In the order of their paths.
        'mri/aseg.mgz',
        'mri/norm.mgz',
        WARP_FILE,
        'mri/transforms/talairach.xfm',
        EXPORT_STATISTICS,
      ].map((entry) => `bert-planum/${entry}`),
    );
    // The folder's own files its measures and MNI space are read from: their grids and values byte
    // for byte, without what FreeSurfer wrote of who made them, where.
    const own = (path: string, bytes: ArrayBuffer | Uint8Array) =>
      expect(
        Buffer.compare(inflated(entries.get(`bert-planum/${path}`)!), inflated(bytes)),
        path,
      ).toBe(0);
    own(EXPORT_T1, buffers.t1.slice(0, -`mri_convert ${MAKER}`.length));
    own('mri/aparc+aseg.mgz', buffers.labels);
    own('mri/transforms/talairach.xfm', new TextEncoder().encode(TALAIRACH));
    own(WARP_FILE, warp);
    own('mri/norm.mgz', buffers.quality['mri/norm.mgz']!);
    own('mri/aseg.mgz', buffers.aseg!);
    for (const hemi of HEMISPHERES) {
      own(`label/${hemi}.cortex.label`, buffers.cortex![hemi]);
      // Its own Desikan-Killiany and Destrieux annotations, as it holds them.
      own(`label/${hemi}.aparc.annot`, buffers.hemispheres![hemi].desikan!);
      own(`label/${hemi}.aparc.a2009s.annot`, buffers.hemispheres![hemi].destrieux!);
    }
    for (const [path, bytes] of entries)
      expect(Buffer.from(inflated(bytes)).includes('someone'), path).toBe(false);
    const readme = new TextDecoder().decode(entries.get('bert-planum/README.txt'));
    expect(readme).toContain('Subject: bert');
    expect(readme).toContain(
      'label/lh.cortex.label, label/rh.cortex.label\n  The subject’s cortex labels',
    );
    expect(readme).toContain('Exported: 2026-12-08');
    expect(readme).toContain(
      `mri/aseg.mgz, mri/norm.mgz, ${WARP_FILE}, mri/transforms/talairach.xfm\n  The subject folder’s own files`,
    );
    // The areas and thickness of the atlases the folder has no table of.
    expect(new TextDecoder().decode(entries.get(`bert-planum/${EXPORT_STATISTICS}`))).toContain(
      'bert,pial surface area,hcp-mmp,left,',
    );
    expect(readme).toContain('label/lh.HCPMMP1.annot, label/rh.HCPMMP1.annot');
    expect(readme).toContain('aparc and aparc.a2009s are the folder’s own');
    expect(readme).not.toContain('MindSnap');
    expect(readme).not.toContain('Unoutlined lesions');
    expect(readAnnotation(entries.get('bert-planum/label/rh.HCPMMP1.annot')!).values).toHaveLength(
      vertices.length,
    );
    // The folder's own sphere.reg, to the bit.
    expect(readSurface(entries.get('bert-planum/surf/lh.sphere.reg')!).vertices).toEqual(
      readSurface(new Uint8Array(buffers.hemispheres!.lh.sphere!)).vertices,
    );
  });

  it('names the TractSeg folder among what names something, of a subject with tracts alone', async () => {
    const readme = async (held: typeof files) =>
      new TextDecoder()
        .decode(readZip((await scanExport(held, new Date(2026, 11, 8))).bytes)[0]!.bytes)
        .replace(/\s+/g, ' ');
    const named = 'the TractSeg folder, in tracts/provenance.json; the browser';
    expect(await readme(files)).not.toContain(named);
    const withTracts = new Map([
      ...files,
      ['tracts/provenance.json', new TextEncoder().encode('{}').buffer],
    ]);
    expect(await readme(withTracts)).toContain(named);
  });

  it('reads its archive back as the same anatomy, every measure and MNI152 with it, and names the file an archive lacks', async () => {
    // The folder with every file of the quality measures, and a vertex of its right cortex label
    // under Desikan-Killiany's `unknown`, which aparc.stats' MeanThickness counts, as on AOMIC.
    const desikan = new Uint8Array(buffers.hemispheres!.rh.desikan!.slice(0));
    const unknown = vertices.findIndex(
      ([x, y], v) => !medial('rh', x!) && y! < 0 && v !== inCortex,
    );
    const [r, g, b] = colourTable('desikan', 'rh')[0]!.rgbt;
    new DataView(desikan.buffer).setInt32(4 + 8 * unknown + 4, r + 256 * g + 65536 * b);
    const complete: SubjectBuffers = {
      ...buffers,
      hemispheres: {
        ...buffers.hemispheres!,
        rh: { ...buffers.hemispheres!.rh, desikan: desikan.buffer },
      },
      quality: {
        ...buffers.quality,
        ...Object.fromEntries(
          HEMISPHERES.flatMap((hemi) => [
            [
              `surf/${hemi}.w-g.pct.mgh`,
              writeVertexMgh(Float32Array.from(vertices, ([, y]) => 20 + y!)),
            ],
            [
              `surf/${hemi}.orig.nofix`,
              (() => {
                // As mris_make_surfaces writes it: who made it, where.
                const surface = writeSurface(shells(hemi).white, faces);
                const made = 3 + 'created by planum'.length;
                return new Uint8Array([
                  ...surface.subarray(0, 3),
                  ...new TextEncoder().encode(`created by ${MAKER}`),
                  ...surface.subarray(made),
                ]).buffer;
              })(),
            ],
            [
              `surf/${hemi}.defect_labels`,
              writeVertexValues(
                Float32Array.from(vertices, (_, v) => (v % 5 ? 0 : 1 + (v % 3))),
                faces.length / 3,
              ).slice().buffer,
            ],
          ]),
        ),
      },
    };
    stubOcclusionWorkers(cast);
    const saved = await subjectFiles(NAME, complete, given, fsaverage, {
      onView() {},
      onProgress() {},
    });
    const { quality } = JSON.parse(
      new TextDecoder().decode(saved.get(STATISTICS_FILE)),
    ) as ScanStatistics;
    for (const measure of Object.values(quality)) expect(measure).not.toHaveProperty('missing');
    // The `unknown` vertex is counted, as aparc.stats counts it.
    expect(
      (JSON.parse(new TextDecoder().decode(saved.get(STATISTICS_FILE))) as ScanStatistics)
        .thickness!.hemispheres,
    ).toEqual(json<ScanStatistics>(STATISTICS_FILE).thickness!.hemispheres);
    const { name, bytes } = await scanExport(saved, new Date(2026, 11, 8));
    const subject = subjectFolder(await unpacked([new File([bytes as BlobPart], name)]))!;
    expect(subject).toMatchObject({ name: 'bert-planum', archive: true });
    const reopened = await subjectFiles(
      subject.name,
      await readSubjectFiles(subject),
      given,
      fsaverage,
      { onView() {}, onProgress() {} },
    );
    expectReadBack(saved, reopened, 'bert-planum', 'subject');
    const entries = new Map(readZip(bytes).map((entry) => [entry.name, entry.bytes]));
    expectCarried(reopened, entries);
    for (const hemi of HEMISPHERES) {
      const nofix = entries.get(`bert-planum/surf/${hemi}.orig.nofix`)!;
      expect(Buffer.from(nofix).includes('someone')).toBe(false);
      expect(readSurface(nofix)).toMatchObject({
        vertices: readSurface(new Uint8Array(complete.quality[`surf/${hemi}.orig.nofix`]!))
          .vertices,
        faces,
      });
    }
    // Its archive holds the files it was read from; the README adds that it was read back.
    const again = await scanExport(reopened, new Date(2026, 11, 8));
    expect(again.name).toBe(name);
    const [first, second] = [bytes, again.bytes].map((zipped) =>
      readZip(zipped).filter(({ name }) => !name.endsWith(EXPORT_README)),
    );
    expect(second!.map(({ name }) => name)).toEqual(first!.map(({ name }) => name));
    second!.forEach((entry, n) =>
      expect(Buffer.compare(entry.bytes, first![n]!.bytes), entry.name).toBe(0),
    );
    // Avoid serialising the full subject buffers if a damaged archive unexpectedly opens.
    const check = async (files: Map<string, File>) => {
      await readSubjectFiles({ ...subject, files });
    };
    for (const file of ['mri/norm.mgz', 'label/lh.cortex.label', 'mri/transforms/talairach.xfm']) {
      const files = new Map(subject.files);
      expect(files.delete(file)).toBe(true);
      await expect(check(files)).rejects.toMatchObject({ code: 'archiveFile', file });
    }
    const changed = new Map(subject.files);
    const thickness = 'surf/lh.thickness';
    const altered = new Uint8Array(await changed.get(thickness)!.arrayBuffer());
    altered[altered.length - 1] = altered.at(-1)! ^ 1;
    changed.set(thickness, placed(thickness, altered));
    await expect(check(changed)).rejects.toMatchObject({
      code: 'archiveChanged',
      file: thickness,
    });
    // Previous exports named the optional inputs in the README without checksums.
    const legacy = new Map(subject.files);
    legacy.set(PROVENANCE_FILE, placed(PROVENANCE_FILE, saved.get(PROVENANCE_FILE)!));
    await expect(readSubjectFiles({ ...subject, files: legacy })).resolves.toHaveProperty('cortex');
    legacy.delete('label/rh.cortex.label');
    await expect(check(legacy)).rejects.toMatchObject({
      code: 'archiveFile',
      file: 'label/rh.cortex.label',
    });
    subject.files.delete('surf/rh.sulc');
    await expect(readSubjectFiles(subject)).rejects.toMatchObject({
      code: 'archiveFile',
      file: 'surf/rh.sulc',
    });
  }, 120_000);

  it('leaves a warp it refused out of its archive', async () => {
    stubOcclusionWorkers(cast);
    const refused = await subjectFiles(
      NAME,
      { ...buffers, warp: new TextEncoder().encode('no gzip').buffer },
      given,
      fsaverage,
      { onView() {}, onProgress() {} },
    );
    const { coordinate_spaces: spaces } = JSON.parse(
      new TextDecoder().decode(refused.get('manifest.json')),
    ) as { coordinate_spaces: CoordinateSpaces };
    expect(spaces.warp_refused).toEqual({ reason: 'gzip' });
    const { bytes } = await scanExport(refused, new Date(2026, 11, 10));
    const names = readZip(bytes).map(({ name }) => name);
    expect(names).toContain('bert-planum/mri/aseg.mgz');
    expect(names).not.toContain(`bert-planum/${WARP_FILE}`);
  }, 120_000);

  describe('of a fitted scan’s archive', () => {
    /** TopoFit's two shells around a hemisphere, with the registration's sphere and depth. */
    const fittedSurfaces = (hemi: Hemisphere, registered: boolean): HemisphereSurfaces => {
      const centre = hemi === 'lh' ? -40 : 40;
      const shell = (radius: number) =>
        Float32Array.from(
          vertices.flatMap(([x, y, z]) => [centre + radius * x!, radius * y!, radius * z!]),
        );
      return {
        white: shell(18.5),
        pial: shell(23),
        faces,
        ...(registered && {
          sphere: Float32Array.from(vertices.flat(), (x) => 100 * x!),
          sulc: Float32Array.from(vertices, ([, , z]) => sulcAt(hemi, z!)),
        }),
      };
    };
    /** The front of the left hemisphere, 13 mm or more from its centre, as a lesion; its voxels. */
    const outline = (codes: Uint16Array) => {
      let voxels = 0;
      codes.forEach((code, v) => {
        if (!code || v % GRID[0] <= 128 || v < 141 * GRID[0] * GRID[1]) return;
        codes[v] = 25;
        voxels++;
      });
      return voxels;
    };
    /** The scan as scan.ts builds it from MindSnap's labels and TopoFit's surfaces. */
    const fittedScan = async (registered: boolean, lesion?: ScanStatistics['lesion']) => {
      const { codes, t1 } = syntheticScan();
      if (lesion) outline(codes);
      // White matter off the byte toBytes would scale it to: an archive's bytes are read as they are.
      t1.forEach((byte, voxel) => void (byte === 144 && (t1[voxel] = 150)));
      const surfaces = {
        lh: fittedSurfaces('lh', registered),
        rh: fittedSurfaces('rh', registered),
      };
      const carried = (layer: 'labels' | 'language' | 'body') =>
        Object.fromEntries(
          HEMISPHERES.map((hemi) => [
            hemi,
            readLayers(fsaverage, hemi, surfaces[hemi].sphere!)[layer],
          ]),
        ) as never;
      stubOcclusionWorkers(cast);
      const anatomy = await shadedAnatomy(
        codes,
        t1,
        occlusionOf(given.appearance),
        surfaces,
        registered
          ? {
              ...given.atlasRecords,
              labels: carried('labels'),
              language: carried('language'),
              body: carried('body'),
            }
          : undefined,
      );
      const build = await scanFiles({
        codes,
        t1,
        // Placed where single precision cannot hold the scan's offsets exactly.
        voxelToWorld: GRID_TO_SCANNER.map((row, r) =>
          row.map((v, c) => (c === 3 && r < 3 ? v + 0.3 : v)),
        ),
        anatomy,
        surfaces,
        ...given,
        segmentation: 'MindSnap; cortical surfaces by TopoFit (FreeSurfer 8.2)',
        statistics: () => ({
          schema_version: 1,
          input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1.2] },
          white_to_cortex: whiteToCortex(codes, t1),
          // The scan's field of view is not in the archive: its provenance's cautions give it back.
          labels_at_edge: registered,
          cortex: 'fitted',
          seconds: {
            segmentation: 30,
            surfaces: 12,
            registration: registered ? 250 : null,
            building: 4,
            ...(lesion && { lesion: 9 }),
          },
          surfaces: surfaceAreas(surfaces, anatomy.inLesion),
          ...(lesion && { lesion }),
          registration: registered
            ? {
                left: { distance_error_percent: 18, folds: 0 },
                right: { distance_error_percent: 17, folds: 1 },
              }
            : null,
          volumes: scanVolumes(codes, GRID, lesion ? null : surfaces),
        }),
      });
      // The contrast read on the scan as acquired, which the archive holds at each vertex.
      const contrast = {
        left: Float32Array.from(vertices, ([, y]) => 20 + y!),
        right: Float32Array.from(vertices, ([, , z]) => 18 - z!),
      };
      return wholeFiles(build, {
        quality: {
          contrast: contrastByRegion(contrast, anatomy, anatomy.thickness!.fields),
          cnr: { absent: 'scan' },
          wm_snr: { absent: 'scan' },
          euler: { absent: 'template' },
          defects: { absent: 'template' },
        },
        freesurfer: contrastFiles(contrast),
      });
    };

    for (const registered of [true, false])
      it(`reads back as the scan it was saved from, ${registered ? 'registered' : 'before the registration'}`, async () => {
        const saved = await fittedScan(registered);
        const { name, bytes } = await scanExport(saved, new Date(2026, 11, 8));
        const subject = subjectFolder(await unpacked([new File([bytes as BlobPart], name)]))!;
        const read = await readSubjectFiles(subject);
        // Without sphere.reg, its atlases are its labels' Desikan-Killiany alone.
        expect(read.hemispheres!.lh.sphere !== undefined).toBe(registered);
        expect(read.hemispheres!.lh.desikan).toBeUndefined();
        stubOcclusionWorkers(cast);
        const reopened = await subjectFiles(subject.name, read, given, fsaverage, {
          onView() {},
          onProgress() {},
        });
        expectReadBack(saved, reopened, 'sub-01_T1w-planum', 'fitted');
      }, 120_000);

    for (const [registered, origin] of [
      [true, { from: 'suggestion', filled: true }],
      [false, { from: 'file', file: 'mask.nii.gz', filled: false }],
    ] as const)
      it(`reads back a lesion ${registered ? 'SynthStroke suggested' : 'from a mask file'}, and says how the labels hold it`, async () => {
        const lesion = {
          ...origin,
          volumes_mm3: { left: outline(syntheticScan().codes), right: 0 },
          mirrored_in_lesion: registered ? 0 : 0.4,
        };
        const saved = await fittedScan(registered, lesion);
        const { name, bytes } = await scanExport(saved, new Date(2026, 11, 8));
        const entries = new Map(
          readZip(bytes).map((entry) => [entry.name.replace(/^[^/]*\//, ''), entry.bytes]),
        );
        const readme = new TextDecoder().decode(entries.get(EXPORT_README)).replace(/\s+/g, ' ');
        expect(readme).toContain('The lesion is 25 (Left-Lesion) and 57 (Right-Lesion).');
        expect(readme).toContain(
          registered
            ? 'SynthStroke suggested its outline, which was accepted. The labels around it, and any surfaces, were made on the scan with the lesion filled'
            : 'Its outline is the mask file mask.nii.gz. It was not filled',
        );
        expect(readme).toContain(
          `What names something: the source file, here and in provenance.json; ${registered ? '' : 'the lesion’s mask file, here and in provenance.json; '}and the browser`,
        );
        expect(readme).toContain('0 also in the lesion and within 10 mm of it.');
        expect(readme).toContain('The medial wall and the lesion are left out.');
        const labels = inflated(entries.get(EXPORT_LABELS)!);
        const { volumes } = await readNifti(labels.slice().buffer);
        expect(volumes[0]!.reduce((sum, code) => sum + +(code === 25), 0)).toBe(
          lesion.volumes_mm3.left,
        );
        const subject = subjectFolder(await unpacked([new File([bytes as BlobPart], name)]))!;
        stubOcclusionWorkers(cast);
        const reopened = await subjectFiles(
          subject.name,
          await readSubjectFiles(subject),
          given,
          fsaverage,
          { onView() {}, onProgress() {} },
        );
        expectReadBack(saved, reopened, 'sub-01_T1w-planum', 'fitted');
        const statistics = JSON.parse(
          new TextDecoder().decode(reopened.get(STATISTICS_FILE)),
        ) as ScanStatistics;
        expect(statistics.lesion).toEqual(lesion);
      }, 120_000);

    it('reads back a scan whose cortex was meshed from the labels, without surfaces', async () => {
      const { codes, t1 } = syntheticScan();
      // The left caudate mostly CSF, which the archive finds again.
      addCaudates(codes, t1);
      t1.forEach((byte, voxel) => void (byte === 144 && (t1[voxel] = 150)));
      stubOcclusionWorkers(cast);
      const anatomy = await shadedAnatomy(codes, t1, occlusionOf(given.appearance));
      const build = await scanFiles({
        codes,
        t1,
        voxelToWorld: GRID_TO_SCANNER,
        anatomy,
        ...given,
        segmentation: 'MindSnap',
        csfCaudates: [11],
        statistics: () => ({
          schema_version: 1,
          input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1.2] },
          white_to_cortex: whiteToCortex(codes, t1),
          labels_at_edge: true,
          // Its provenance's cautions give this back too.
          background_hidden: true,
          cortex: 'no-licence',
          seconds: { segmentation: 30, surfaces: null, registration: null, building: 4 },
          surfaces: null,
          registration: null,
          volumes: scanVolumes(codes, GRID, null),
        }),
      });
      const meshed = { absent: 'meshed' } as const;
      const notGiven = { absent: 'scan' } as const;
      const saved = wholeFiles(build, {
        quality: {
          contrast: meshed,
          cnr: notGiven,
          wm_snr: notGiven,
          euler: meshed,
          defects: meshed,
        },
      });
      // With the tracts of a TractSeg folder, which the archive checks and does not read back.
      const track = 'tracts/AF_left.trk';
      const withTracts = new Map([
        ...saved,
        ['tracts/provenance.json', new TextEncoder().encode('{}').buffer],
        [track, new Uint8Array([1, 2, 3]).buffer],
      ]);
      const { name, bytes } = await scanExport(withTracts, new Date(2026, 11, 8));
      const readme = new TextDecoder().decode(readZip(bytes)[0]!.bytes).replace(/\s+/g, ' ');
      expect(readme).toContain('Planum opens it again from Open your scan');
      expect(readme).toContain('; the TractSeg folder, in tracts/provenance.json; and the browser');
      const subject = subjectFolder(await unpacked([new File([bytes as BlobPart], name)]))!;
      const read = await readSubjectFiles(subject);
      expect(read.hemispheres).toBeNull();
      const reopened = await subjectFiles(subject.name, read, given, fsaverage, {
        onView() {},
        onProgress() {},
      });
      expectReadBack(saved, reopened, 'sub-01_T1w-planum', 'no-licence');
      const lacking = new Map(subject.files);
      lacking.delete(track);
      await expect(readSubjectFiles({ ...subject, files: lacking })).rejects.toMatchObject({
        code: 'archiveFile',
        file: track,
      });
    }, 120_000);
  });
});
