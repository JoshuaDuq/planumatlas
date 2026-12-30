import { gunzipSync, gzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { createField } from '../coordinates/field.ts';
import { GRID } from './anatomy.ts';
import { colourTable, writeAnnotation, writeVertexValues } from './annotation.ts';
import { measuredScan } from './batch.ts';
import { EXPORT_README, EXPORT_STATISTICS, EXPORT_T1 } from './export.ts';
import { addCaudates, glbField, icosphere, syntheticScan } from './files-test-support.ts';
import { readLayers } from './fsaverage/read.ts';
import { readGlb } from './glb.ts';
import { castOpenness } from './occlusion.ts';
import { stubOcclusionWorkers } from './occlusion-test-support.ts';
import { freesurferFile, PROVENANCE_FILE } from './provenance.ts';
import { writeSurface } from './register/surface-file.ts';
import { createCoordinateSpaces, UNSTATED } from '../coordinates/spaces.ts';
import { WARP_FILE } from './mni.ts';
import { csfCaudates } from './scan.ts';
import { ScanError } from './scan-error.ts';
import {
  STATISTICS_FILE,
  vertexLabelsFile,
  VERTEX_SULC_FILE,
  VERTEX_THICKNESS_FILE,
  type ScanStatistics,
} from './statistics.ts';
import {
  annotationLabels,
  readSubjectFiles,
  subjectBuffers,
  subjectCodes,
  subjectFolders,
  stampedVersion,
  unpacked,
  type SubjectBuffers,
} from './subject.ts';
import { CEREBNET_FILE } from './subregions.ts';
import type { Hemisphere } from './topofit/preprocess.ts';
import { cortexVolume, structureVolumes, vertexGrayVolume } from './volumes.ts';
import { zip } from './zip.ts';
import type {
  BodyMap,
  CoordinateSpaces,
  LanguageNetwork,
  Networks17,
  Region,
} from '../../types/index.ts';
import {
  aseg,
  buffers,
  buildSubject,
  casts,
  codes,
  COMMENTED,
  conformed,
  cortexVertices,
  destrieux,
  faces,
  FILES,
  files,
  folderFile,
  folderThickness,
  fsaverage,
  given,
  HEMISPHERES,
  json,
  listener,
  markerOf,
  measures,
  medial,
  mgh,
  NAME,
  norm,
  opening,
  opennessAt,
  pathOf,
  placed,
  shells,
  SIDE,
  stages,
  STAMP_5_2,
  STAMP_8_2,
  subjectFiles,
  subjectFolder,
  sulcAt,
  vertices,
  views,
} from './subject-test-support.ts';

describe('a FreeSurfer subject among the files of a folder', () => {
  it('is the folder that holds surf/lh.white, with its files by their path in it', () => {
    const files = [
      placed('study/notes.txt'),
      placed('study/bert/surf/lh.white'),
      placed('study/bert/mri/orig.mgz'),
      placed('study/bert/mri/orig/001.mgz'),
    ];
    const subject = subjectFolder(files)!;
    expect(subject.name).toBe('bert');
    expect([...subject.files.keys()]).toEqual([
      'surf/lh.white',
      'mri/orig.mgz',
      'mri/orig/001.mgz',
    ]);
    expect(subject.files.get('mri/orig.mgz')).toBe(files[2]);
    // The folder itself, chosen or dropped.
    expect(subjectFolder([placed('bert/surf/lh.white')])!.name).toBe('bert');
  });

  it('is none among DICOM files, or files that only end like the mark', () => {
    expect(
      subjectFolder([placed('session/t1/0001.dcm'), placed('session/t1/0002.dcm')]),
    ).toBeNull();
    expect(
      subjectFolder([placed('bert/oldsurf/lh.white'), placed('bert/surf/lh.white.H')]),
    ).toBeNull();
  });

  it('are each folder of a SUBJECTS_DIR that holds surf/lh.white, each with its own files', () => {
    const several = [
      placed('subjects/bert/surf/lh.white'),
      placed('subjects/ernie/mri/orig.mgz'),
      placed('subjects/ernie/surf/lh.white'),
      placed('subjects/bert/mri/orig.mgz'),
    ];
    expect(subjectFolders(several).map(({ name, files }) => [name, [...files.values()]])).toEqual([
      ['bert', [several[0], several[3]]],
      ['ernie', [several[1], several[2]]],
    ]);
  });

  it('leaves fsaverage out where the folder holds one subject beside it', () => {
    // A SUBJECTS_DIR, or the folder fMRIPrep writes, holds a copy of fsaverage beside the subject.
    const beside = [
      placed('freesurfer/fsaverage/surf/lh.white'),
      placed('freesurfer/fsaverage6/surf/lh.white'),
      placed('freesurfer/sub-01/surf/lh.white'),
      placed('freesurfer/sub-01/mri/orig.mgz'),
    ];
    const subject = subjectFolder(beside)!;
    expect(subject.name).toBe('sub-01');
    expect([...subject.files.keys()]).toEqual(['surf/lh.white', 'mri/orig.mgz']);
    // fsaverage alone is a subject's folder like another, and two subjects beside it are still two.
    expect(subjectFolder([placed('fsaverage/surf/lh.white')])!.name).toBe('fsaverage');
    expect(
      subjectFolders([...beside, placed('freesurfer/sub-02/surf/lh.white')]).map(
        ({ name }) => name,
      ),
    ).toEqual(['sub-01', 'sub-02']);
  });

  it('is an archive Planum saved, as a ZIP file or its folder, unless it cannot be opened again', async () => {
    const archive = (...paths: string[]) =>
      paths.map((path) => placed(`sub-01_T1w-planum/${path}`));
    const top = [EXPORT_README, PROVENANCE_FILE, EXPORT_STATISTICS];
    const folder = archive(...top, EXPORT_T1, 'surf/lh.white');
    expect(
      subjectFolder(archive(PROVENANCE_FILE, EXPORT_STATISTICS, EXPORT_T1, 'surf/lh.white')),
    ).toMatchObject({ archive: true });
    const subject = subjectFolder(folder)!;
    expect(subject).toMatchObject({ name: 'sub-01_T1w-planum', archive: true });
    expect([...subject.files.keys()]).toEqual([...top, EXPORT_T1, 'surf/lh.white']);
    // One saved before the archive held its provenance, with or without surfaces.
    for (const old of [
      archive(EXPORT_README, EXPORT_STATISTICS, 'surf/lh.white'),
      archive(EXPORT_README, EXPORT_STATISTICS),
    ])
      expect(() => subjectFolder(old)).toThrow(expect.objectContaining({ code: 'archiveOld' }));
    // One of a cortex meshed from the labels, which holds no surfaces.
    expect(subjectFolder(archive(...top, EXPORT_T1))).toMatchObject({
      name: 'sub-01_T1w-planum',
      archive: true,
    });
    // A T1's, which holds no table of its estimates.
    expect(subjectFolder(archive(EXPORT_README, PROVENANCE_FILE, EXPORT_T1))).toMatchObject({
      name: 'sub-01_T1w-planum',
      archive: true,
    });
    // A subject's folder that a CSV of Planum's measurements, or a note, was put in alone is none.
    for (const kept of [EXPORT_STATISTICS, EXPORT_README])
      expect(subjectFolder([placed(`bert/${kept}`), placed('bert/surf/lh.white')])).toEqual({
        name: 'bert',
        files: expect.any(Map) as unknown,
      });
    // An archive is opened alone: beside another, or beside a subject of a SUBJECTS_DIR.
    expect(() =>
      subjectFolders([...folder, ...folder.map((file) => placed(`copy/${pathOf(file)}`))]),
    ).toThrow(expect.objectContaining({ code: 'archiveAlone' }));
    const beside = (path: string) =>
      folder.map((file) => placed(`subjects/${pathOf(file)}`)).concat(placed(path));
    expect(() => subjectFolders(beside('subjects/bert/surf/lh.white'))).toThrow(
      expect.objectContaining({ code: 'archiveAlone' }),
    );
    // fsaverage beside it is left out, as beside a subject.
    expect(subjectFolders(beside('subjects/fsaverage/surf/lh.white'))).toEqual([
      expect.objectContaining({ name: 'sub-01_T1w-planum', archive: true }),
    ]);
    // A ZIP archive's entries under a folder named as the file; other files as they are.
    const bytes = await zip(
      [EXPORT_README, PROVENANCE_FILE, 'surf/lh.white', EXPORT_STATISTICS].map((path) => ({
        name: `sub-01_T1w-planum/${path}`,
        bytes: new TextEncoder().encode(path),
      })),
      new Date(2026, 11, 9),
    );
    const files = await unpacked([new File([bytes as BlobPart], 'saved.ZIP')]);
    expect(files.map(pathOf)).toEqual(
      [EXPORT_README, PROVENANCE_FILE, 'surf/lh.white', EXPORT_STATISTICS].map(
        (path) => `saved.ZIP/sub-01_T1w-planum/${path}`,
      ),
    );
    expect(await files[2]!.text()).toBe('surf/lh.white');
    expect(subjectFolder(files)).toMatchObject({ name: 'sub-01_T1w-planum', archive: true });
    // Files that hold no lone ZIP file are as given: a ZIP file within a chosen folder is not read.
    const within = [placed('subjects/saved.zip'), placed('subjects/bert/surf/lh.white')];
    for (const given of [folder, within]) expect(await unpacked(given)).toEqual(given);
    // The file manager's hidden files are left out: macOS's AppleDouble files beside each file on
    // a FAT drive, and under __MACOSX in a ZIP archive Finder made.
    const anat = [placed('anat/T1w.nii.gz'), placed('anat/._T1w.nii.gz'), placed('anat/.DS_Store')];
    expect(await unpacked(anat)).toEqual([anat[0]]);
    const doubled = await unpacked([
      new File([bytes as BlobPart], 'saved.zip'),
      new File([], '._saved.zip'),
    ]);
    expect(doubled.map(pathOf)).toEqual(files.map((file) => pathOf(file).replace('.ZIP', '.zip')));
    const finder = await zip(
      ['bert/mri/orig.mgz', '__MACOSX/bert/mri/._orig.mgz', '__MACOSX/._bert'].map((name) => ({
        name,
        bytes: new Uint8Array(1),
      })),
      new Date(2026, 11, 17),
    );
    expect((await unpacked([new File([finder as BlobPart], 'bert.zip')])).map(pathOf)).toEqual([
      'bert.zip/bert/mri/orig.mgz',
    ]);
    // A ZIP file given beside other files is refused, whichever they are.
    for (const other of [folder[0]!, new File([], 'T1w.nii.gz'), new File([], 'other.zip')]) {
      await expect(unpacked([new File([bytes as BlobPart], 'saved.zip'), other])).rejects.toThrow(
        expect.objectContaining({ code: 'archiveAlone' }),
      );
    }
  });

  it('reads each file the anatomy is made from, and names the first one missing', async () => {
    const all = FILES.map((path) => folderFile('bert', path));
    const text = (buffer: ArrayBuffer) => new TextDecoder().decode(buffer);
    const read = await readSubjectFiles(subjectFolder(all)!);
    expect(markerOf(read.labels, true)).toBe('mri/aparc+aseg.mgz');
    expect(text(read.t1)).toBe('mri/orig.mgz');
    expect(
      Object.fromEntries(Object.entries(read.hemispheres!.rh).map(([k, v]) => [k, text(v)])),
    ).toEqual({
      white: 'surf/rh.white',
      pial: 'surf/rh.pial',
      sphere: 'surf/rh.sphere.reg',
      thickness: 'surf/rh.thickness',
      sulc: 'surf/rh.sulc',
      desikan: 'label/rh.aparc.annot',
      destrieux: 'label/rh.aparc.a2009s.annot',
    });
    expect(subjectBuffers(read)).toHaveLength(16);
    expect(read.desikanMapped).toBe(false);
    // talairach.xfm is read where the folder holds it, and its absence refuses nothing.
    expect(read).not.toHaveProperty('talairach');
    // So is the build stamp that names the FreeSurfer which wrote the folder.
    expect(read).not.toHaveProperty('stamp');
    const stamp = placed('bert/scripts/build-stamp.txt', STAMP_5_2);
    expect((await readSubjectFiles(subjectFolder([...all, stamp])!)).stamp).toBe(STAMP_5_2);
    const transform = placed('bert/mri/transforms/talairach.xfm', 'Linear_Transform =');
    expect((await readSubjectFiles(subjectFolder([...all, transform])!)).talairach).toBe(
      'Linear_Transform =',
    );
    // So is FreeSurfer 8.2's warp to MNI, sent to the worker with the other files.
    expect(read).not.toHaveProperty('warp');
    const warp = placed(`bert/${WARP_FILE}`, 'warp');
    const withWarp = await readSubjectFiles(subjectFolder([...all, warp])!);
    expect(text(withWarp.warp!)).toBe('warp');
    expect(subjectBuffers(withWarp)).toContain(withWarp.warp);
    // So are both hemispheres' cortex labels, and not one alone.
    expect(read).not.toHaveProperty('cortex');
    const labelOf = (hemi: string) => placed(`bert/label/${hemi}.cortex.label`, `${hemi} cortex`);
    expect(await readSubjectFiles(subjectFolder([...all, labelOf('lh')])!)).not.toHaveProperty(
      'cortex',
    );
    const withCortex = await readSubjectFiles(
      subjectFolder([...all, labelOf('lh'), labelOf('rh')])!,
    );
    expect(text(withCortex.cortex!.rh)).toBe('rh cortex');
    expect(subjectBuffers(withCortex)).toEqual(
      expect.arrayContaining([withCortex.cortex!.lh, withCortex.cortex!.rh]),
    );
    // So is aseg.mgz, whose structures are corrected for partial volume.
    expect(read).not.toHaveProperty('aseg');
    const aseg = placed('bert/mri/aseg.mgz', 'aseg');
    const withAseg = await readSubjectFiles(subjectFolder([...all, aseg])!);
    expect(text(withAseg.aseg!)).toBe('aseg');
    expect(subjectBuffers(withAseg)).toContain(withAseg.aseg);
    // So is a quality measure's file, and it travels to the worker with the others.
    expect(read.quality).toEqual({});
    const contrast = placed('bert/surf/lh.w-g.pct.mgh', 'surf/lh.w-g.pct.mgh');
    const withContrast = await readSubjectFiles(subjectFolder([...all, contrast])!);
    expect(Object.keys(withContrast.quality)).toEqual(['surf/lh.w-g.pct.mgh']);
    expect(subjectBuffers(withContrast)).toHaveLength(17);
    expect(read.cerebnet).toBeUndefined();
    // FastSurfer's CerebNet lobules, where the folder holds them, are read with the rest.
    const lobules = await readSubjectFiles(
      subjectFolder([...all, placed(`bert/${CEREBNET_FILE}`, CEREBNET_FILE)])!,
    );
    expect(text(lobules.cerebnet!)).toBe(CEREBNET_FILE);
    expect(subjectBuffers(lobules)).toHaveLength(17);
    for (const missing of [
      'mri/aparc+aseg.mgz',
      'surf/rh.sphere.reg',
      'label/lh.aparc.a2009s.annot',
    ]) {
      const without = subjectFolder(
        all.filter((file) => file.webkitRelativePath !== `bert/${missing}`),
      )!;
      await expect(readSubjectFiles(without), missing).rejects.toMatchObject({
        name: 'ScanError',
        code: 'subjectFile',
        file: missing,
      });
    }
  });

  it('reads a folder FastSurfer wrote without --fsaparc: no Destrieux annotation, and a Desikan-Killiany one mapped from its DKT labels', async () => {
    const own = FILES.filter((path) => !path.endsWith('.aparc.a2009s.annot'));
    const mapped = HEMISPHERES.map((hemi) => `label/${hemi}.aparc.DKTatlas.mapped.annot`);
    // FastSurfer links aparc.annot to its mapped annotation, and a folder is read through its links.
    const bytes = (path: string) => (path.endsWith('.annot') ? `DKT ${path.slice(6, 8)}` : path);
    const fast = [...own, ...mapped].map((path) =>
      path.endsWith('.annot') ? placed(`sub-01/${path}`, bytes(path)) : folderFile('sub-01', path),
    );
    const read = await readSubjectFiles(subjectFolder(fast)!);
    expect(read.fastsurfer).toBe(true);
    expect(read.desikanMapped).toBe(true);
    expect(Object.keys(read.hemispheres!.lh)).toEqual([
      'white',
      'pial',
      'sphere',
      'thickness',
      'sulc',
      'desikan',
    ]);
    expect(subjectBuffers(read)).toHaveLength(14);

    // With --fsaparc the folder holds FreeSurfer's own annotation beside the mapped one.
    const mixed = fast.map((file) =>
      file.name === 'rh.aparc.annot' ? placed('sub-01/label/rh.aparc.annot', 'recon-all’s') : file,
    );
    await expect(readSubjectFiles(subjectFolder(mixed)!)).rejects.toMatchObject({
      code: 'subjectAnnotations',
    });
    const both = fast.map((file) =>
      file.name.endsWith('.aparc.annot') ? placed(pathOf(file), 'recon-all’s') : file,
    );
    expect(await readSubjectFiles(subjectFolder(both)!)).toMatchObject({
      fastsurfer: true,
      desikanMapped: false,
    });
    expect(
      await readSubjectFiles(subjectFolder(FILES.map((f) => folderFile('bert', f)))!),
    ).toMatchObject({ fastsurfer: false, desikanMapped: false });
  });

  it('reads FastSurfer’s mapped files where its links to them were not followed', async () => {
    const unlinked = [
      ...FILES.filter((path) => !/aparc/.test(path)),
      'mri/aparc.DKTatlas+aseg.mapped.mgz',
      ...HEMISPHERES.map((hemi) => `label/${hemi}.aparc.DKTatlas.mapped.annot`),
    ].map((path) => folderFile('sub-01', path));
    const read = await readSubjectFiles(subjectFolder(unlinked)!);
    const text = (buffer: ArrayBuffer) => new TextDecoder().decode(buffer);
    expect(markerOf(read.labels, true)).toBe('mri/aparc.DKTatlas+aseg.mapped.mgz');
    expect(text(read.hemispheres!.rh.desikan!)).toBe('label/rh.aparc.DKTatlas.mapped.annot');
    expect(read.desikanMapped).toBe(true);
  });

  it('reads the pial surface FreeSurfer 7 links to, where the link was not followed', async () => {
    const linked = [
      ...FILES.filter((path) => path !== 'surf/lh.pial').map((path) => folderFile('bert', path)),
      placed('bert/surf/lh.pial.T1', 'the linked surface'),
    ];
    const read = await readSubjectFiles(subjectFolder(linked)!);
    expect(new TextDecoder().decode(read.hemispheres!.lh.pial)).toBe('the linked surface');
    // recon-all -T2pial and -FLAIRpial link the pial surface to the refined one, and keep pial.T1.
    for (const refined of ['T2', 'FLAIR']) {
      const withRefined = [
        ...linked,
        placed(`bert/surf/lh.pial.${refined}`, `refined on ${refined}`),
      ];
      const read = await readSubjectFiles(subjectFolder(withRefined)!);
      expect(new TextDecoder().decode(read.hemispheres!.lh.pial)).toBe(`refined on ${refined}`);
    }
    // The file itself is read where both are there.
    const both = [...linked, placed('bert/surf/lh.pial', 'the surface')];
    const own = await readSubjectFiles(subjectFolder(both)!);
    expect(new TextDecoder().decode(own.hemispheres!.lh.pial)).toBe('the surface');
  });

  it('refuses labels off the conformed grid, as -hires leaves them, before reading the other files', async () => {
    const read: string[] = [];
    // Each file read is recorded.
    const watched = (file: File) => {
      for (const method of ['arrayBuffer', 'text'] as const) {
        const own = file[method].bind(file);
        Object.defineProperty(file, method, {
          value: () => (read.push(pathOf(file)), own()),
        });
      }
      return file;
    };
    const gzip = (bytes: Uint8Array) => new Uint8Array(gzipSync(bytes));
    const hires = gzip(new Uint8Array(mgh(new Uint8Array(0), [320, 320, 320], 0.8)));
    const folder = (labels: Uint8Array<ArrayBuffer>) =>
      subjectFolder(
        FILES.map((path) =>
          watched(
            path === 'mri/aparc+aseg.mgz'
              ? placed(`bert/${path}`, labels)
              : folderFile('bert', path),
          ),
        ),
      )!;
    await expect(readSubjectFiles(folder(hires))).rejects.toMatchObject({ code: 'subjectGrid' });
    expect(read).toEqual(['bert/mri/aparc+aseg.mgz']);
    // Gzipped on the grid, as recon-all writes it, every file is read.
    read.length = 0;
    await readSubjectFiles(folder(gzip(conformed())));
    expect(read.sort()).toEqual(FILES.map((path) => `bert/${path}`).sort());
  });

  it('takes a folder within a subject’s, as xhemireg’s xhemi, for part of it', () => {
    const xhemi = [placed('bert/surf/lh.white'), placed('bert/xhemi/surf/lh.white')];
    expect(subjectFolder(xhemi)).toMatchObject({ name: 'bert' });
    expect([...subjectFolder(xhemi)!.files.keys()]).toEqual([
      'surf/lh.white',
      'xhemi/surf/lh.white',
    ]);
    // fsaverage, which FreeSurfer installs with one, is fsaverage; a SUBJECTS_DIR's subjects stay apart.
    const average = [placed('fsaverage/surf/lh.white'), placed('fsaverage/xhemi/surf/lh.white')];
    expect(subjectFolder(average)).toMatchObject({ name: 'fsaverage' });
    expect(
      subjectFolders([
        ...xhemi.map((file) => placed(`subjects/${pathOf(file)}`)),
        placed('subjects/ernie/surf/lh.white'),
      ]).map(({ name }) => name),
    ).toEqual(['bert', 'ernie']);
  });
});

describe('a subject folder’s FreeSurfer version', () => {
  it('is the one its build stamp names, and none where a development build wrote it', () => {
    expect(
      [
        STAMP_8_2,
        STAMP_5_2,
        'freesurfer-Linux-centos4_x86_64-stable-pub-v5.3.0',
        'freesurfer-Linux-centos6_x86_64-stable-pub-v6.0.0-2beb96c',
        'freesurfer-linux-ubuntu22_x86_64-7.4.1-20230614-7eb8460',
        'freesurfer-Linux-centos4_x86_64-dev-20100420',
        undefined,
      ].map(stampedVersion),
    ).toEqual(['8.2.0', '5.2.0', '5.3.0', '6.0.0', '7.4.1', null, null]);
  });
});

describe('a subject’s labels', () => {
  it.each([NaN, Infinity, -1, 10.25])('rejects %s instead of treating it as background', (code) => {
    expect(() => subjectCodes(Float32Array.of(0, code))).toThrow(
      expect.objectContaining({ code: 'subjectData', file: 'mri/aparc+aseg.mgz' }),
    );
  });

  it('keeps the codes the anatomy draws or reads, and no other', () => {
    // Thalamus, white matter, CSF, a parcel of each side; hypointensities, choroid plexus, the
    // unknown cortex and the callosal "parcel" are not drawn.
    const codes = Float32Array.of(0, 10, 2, 41, 24, 1028, 2035, 251, 77, 31, 63, 1000, 2004, 85);
    expect([...subjectCodes(codes)]).toEqual([0, 10, 2, 41, 24, 1028, 2035, 251, 0, 0, 0, 0, 0, 0]);
  });

  it('keeps a lesion where it was outlined here, and none a FreeSurfer folder labels', () => {
    const codes = Float32Array.of(25, 57, 10, 77);
    expect([...subjectCodes(codes, 'mri/aparc+aseg.mgz', true)]).toEqual([25, 57, 10, 0]);
    expect([...subjectCodes(codes)]).toEqual([0, 0, 10, 0]);
  });

  it('reads an annotation as the default anatomy’s labels, the medial wall as none', () => {
    const table = colourTable('desikan', 'lh');
    const regions = [
      { atlas: 'desikan', hemisphere: 'left', source_name: 'superiorfrontal', source_label_id: 28 },
      { atlas: 'desikan', hemisphere: 'left', source_name: 'Unknown', source_label_id: -1 },
      // Another side's and another atlas's regions of the same name are not this annotation's.
      { atlas: 'desikan', hemisphere: 'right', source_name: 'cuneus', source_label_id: 99 },
      { atlas: 'destrieux', hemisphere: 'left', source_name: 'cuneus', source_label_id: 98 },
      { atlas: 'desikan', hemisphere: 'left', source_name: 'cuneus', source_label_id: 5 },
    ] as Region[];
    // superiorfrontal, no value, "unknown", "corpuscallosum", cuneus.
    const bytes = writeAnnotation(Int16Array.of(28, -1, 0, 4, 5), table);
    expect([...annotationLabels(bytes, 'desikan', 'lh', regions)]).toEqual([28, -1, -1, -1, 5]);
  });

  it('refuses an annotation of another atlas', () => {
    const other = writeAnnotation(Int16Array.of(1), colourTable('destrieux', 'lh'));
    expect(() => annotationLabels(other, 'desikan', 'lh', [])).toThrow(
      'G_and_S_frontomargin is no entry of fsaverage’s desikan table',
    );
  });
});

describe('the anatomy of a subject', () => {
  beforeAll(buildSubject, 120_000);

  it('opens on the files it draws; its statistics, MNI field and ribbon labels follow, with the folder’s files they are read from', () => {
    const { coordinate_spaces: spaces } = json<{ coordinate_spaces: CoordinateSpaces }>(
      'manifest.json',
    );
    const field = spaces.spaces.find(({ id }) => id === 'mni152nlin2009casym')!.field!.file;
    const ribbons = json<{ atlases: { ribbon_labels: { file: string } }[] }>(
      'manifest.json',
    ).atlases.map(({ ribbon_labels }) => ribbon_labels.file);
    const folder = {
      'mri/orig.mgz': buffers.t1,
      'mri/aparc+aseg.mgz': buffers.labels,
      [WARP_FILE]: buffers.warp!,
      'mri/norm.mgz': buffers.quality['mri/norm.mgz']!,
      'mri/aseg.mgz': buffers.aseg!,
      'label/lh.cortex.label': buffers.cortex!.lh,
      'label/rh.cortex.label': buffers.cortex!.rh,
      ...Object.fromEntries(
        HEMISPHERES.flatMap((hemi) => [
          [`label/${hemi}.aparc.annot`, buffers.hemispheres![hemi].desikan!],
          [`label/${hemi}.aparc.a2009s.annot`, buffers.hemispheres![hemi].destrieux!],
        ]),
      ),
    };
    const talairach = 'mri/transforms/talairach.xfm';
    expect([...measures.keys()].sort()).toEqual(
      [
        'manifest.json',
        STATISTICS_FILE,
        field,
        ...ribbons,
        ...[...Object.keys(folder), talairach].map(freesurferFile),
      ].sort(),
    );
    // As the folder holds them, for its archive.
    for (const [path, bytes] of Object.entries(folder))
      expect(measures.get(freesurferFile(path)), path).toBe(bytes);
    expect(new TextDecoder().decode(measures.get(freesurferFile(talairach)))).toBe(COMMENTED);
    for (const name of measures.keys()) expect(opening.has(name)).toBe(name === 'manifest.json');
    // The first manifest offers the scan's own space alone.
    const first = JSON.parse(new TextDecoder().decode(opening.get('manifest.json'))) as {
      coordinate_spaces: CoordinateSpaces;
    };
    expect(first.coordinate_spaces.spaces.map(({ id }) => id)).toEqual(['scanner']);
  });

  it('publishes MNI152NLin2009cAsym from the folder’s warp after the scan’s own space, which an unstated coordinate still reads as', async () => {
    const { coordinate_spaces: spaces } = json<{ coordinate_spaces: CoordinateSpaces }>(
      'manifest.json',
    );
    expect(spaces.spaces.map(({ id }) => id)).toEqual(['scanner', 'mni152nlin2009casym']);
    expect(spaces.unstated.reads_as).toBe('scanner');
    expect(spaces).not.toHaveProperty('warp_refused');
    const placed = createCoordinateSpaces(spaces, 'https://planum.test/', async (record) => {
      expect(files.has(record.file)).toBe(true);
      const bytes = gunzipSync(new Uint8Array(files.get(record.file)!));
      return createField(record, new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2));
    });
    // The left thalamus, on the left of MNI as of this brain.
    const point = [-40, 0, 0] as [number, number, number];
    const landed = (await placed.map(point, 'mni152nlin2009casym'))!;
    expect(Math.hypot(...landed.map((value, axis) => value - point[axis]!))).toBeLessThan(0.01);
    expect(await placed.map(point, UNSTATED)).toEqual([-43, 4, -5]);
  });

  it('shows the labels, then each hemisphere’s surfaces, and builds', () => {
    expect(views).toEqual(['labels', 'surfaces', 'surfaces']);
    expect(stages).toEqual(['building']);
  });

  it('opens on all five atlases, and says where its cortex comes from', () => {
    const manifest = json<{
      atlases: { id: string }[];
      anatomy: { reconstruction: string };
      scan_statistics: { cortex: string; outside_tested: boolean; input_file: string };
      solid_envelopes: { source: string };
      cortical_thickness: { source: string; method: string };
      regions: Region[];
    }>('manifest.json');
    expect(manifest.atlases.map(({ id }) => id)).toEqual(
      given.atlasRecords.atlases.map(({ id }) => id),
    );
    expect(manifest.atlases).toHaveLength(5);
    expect(manifest.scan_statistics).toMatchObject({
      cortex: 'subject',
      outside_tested: false,
      input_file: NAME,
    });
    expect(manifest.anatomy.reconstruction).toMatch(/^FreeSurfer subject folder/);
    expect(manifest.solid_envelopes.source).toMatch(/^FreeSurfer’s pial and white surfaces/);
    expect(manifest.cortical_thickness.source).toBe(
      'FreeSurfer’s thickness of this subject (surf/?h.thickness)',
    );
    expect(manifest.cortical_thickness.method).toMatch(/^FreeSurfer’s thickness at each vertex/);
    // The hypointensities are no region, and their voxels no label.
    expect(manifest.regions.some(({ id }) => id.endsWith(':77') && id.startsWith('aseg'))).toBe(
      false,
    );
    expect(manifest.regions.some(({ id }) => id === 'aseg:left:10')).toBe(true);
    expect(Object.keys(json<{ labels: object }>('volumes.json').labels)).not.toContain('77');
  });

  it('records what was read: no segmentation, fit or registration ran', () => {
    const statistics = json<ScanStatistics>('statistics.json');
    expect(statistics).toMatchObject({
      input: { file: NAME, shape: [256, 256, 256], voxel_mm: [1, 1, 1] },
      cortex: 'subject',
      // The synthetic scan's white matter reads 144 and its cortex 96.
      white_to_cortex: 1.5,
      registration: null,
    });
    expect(statistics.seconds).toMatchObject({
      segmentation: null,
      surfaces: null,
      registration: null,
    });
    expect(statistics.folder_atlases).toEqual(['desikan', 'destrieux']);
    expect(statistics.surfaces!.left.vertices).toBe(vertices.length);
    expect(statistics.surfaces!.left.pial_mm2 / statistics.surfaces!.left.white_mm2).toBeCloseTo(
      (23 / 18.5) ** 2,
      6,
    );
  });

  it('gives FreeSurfer’s global volumes of its labels and surfaces, its eTIV, and each region’s GrayVol', () => {
    const { volumes, gray_volumes, thickness } = json<ScanStatistics>('statistics.json');
    const count = (code: number) => codes.filter((label) => label === code).length;
    // The hypointensity lies in the left white matter, at x −37 mm: left of MNI305's midline too.
    expect(count(77)).toBe(1);
    expect(volumes).toMatchObject({
      BrainSegVol: codes.filter(Boolean).length,
      lhCerebralWhiteMatterVol: count(2) + 1,
      rhCerebralWhiteMatterVol: count(41),
      SubCortGrayVol: count(10) + count(49),
    });
    expect(volumes!.EstimatedTotalIntraCranialVol).toBeCloseTo(1_948_106 / 1.05 ** 3, 4);
    expect(volumes!.lhCortexVol).toBeCloseTo(cortexVolume(shells('lh')), 6);
    expect(volumes!.TotalGrayVol).toBeCloseTo(
      volumes!.SubCortGrayVol! + volumes!.lhCortexVol! + volumes!.rhCortexVol!,
      6,
    );
    // Every cortical region with a thickness has a volume, and a hemisphere's Desikan-Killiany
    // regions hold all its grey matter but the medial wall's vertices' share.
    expect(Object.keys(gray_volumes!).sort()).toEqual(Object.keys(thickness!.regions).sort());
    for (const hemi of HEMISPHERES) {
      const shares = vertexGrayVolume(shells(hemi), folderThickness(hemi));
      const parcelled = vertices.reduce(
        (sum, [x], v) => sum + (medial(hemi, x!) ? 0 : shares[v]!),
        0,
      );
      const side = SIDE[hemi];
      expect(
        gray_volumes![`desikan:${side}:28`]! + gray_volumes![`desikan:${side}:11`]!,
      ).toBeCloseTo(parcelled, 2);
    }
  });

  it('corrects each structure it draws for partial volume as aseg.stats does, on aseg.mgz and norm.mgz', () => {
    const { partial_volumes } = json<ScanStatistics>('statistics.json');
    const structures = json<{ regions: Region[] }>('manifest.json').regions.filter(
      ({ atlas, kind }) => atlas === 'aseg' && kind === 'structure',
    );
    expect(partial_volumes).toEqual(structureVolumes(aseg, norm, GRID, structures));
    // aseg.mgz's wider left thalamus, not aparc+aseg's.
    const drawn = structureVolumes(codes, norm, GRID, structures)['aseg:left:10']!;
    expect(partial_volumes!['aseg:left:10']).toBeGreaterThan(drawn + 500);
  });

  it('gives each hemisphere aparc.stats’ MeanThickness over its cortex label, the vertex of 0 there counted', () => {
    const { thickness } = json<ScanStatistics>('statistics.json');
    const cortex = cortexVertices('rh').length;
    // The medial wall's zeros lie outside the label; the right cortex's one vertex of 0 lowers its mean.
    expect(thickness!.hemispheres).toEqual({
      left: 4.25,
      right: +Math.fround((4.25 * (cortex - 1)) / cortex).toPrecision(6),
    });
  });

  it('gives the quality measures the folder’s files allow, and names each file it lacks', () => {
    const { quality } = json<ScanStatistics>('statistics.json');
    expect(quality).toMatchObject({
      contrast: { missing: 'surf/lh.w-g.pct.mgh' },
      euler: { missing: 'surf/lh.orig.nofix' },
      defects: { missing: 'surf/lh.defect_labels' },
    });
    // mri_cnr on orig.mgz and wm-anat-snr on norm.mgz are computed, recon-all running neither.
    for (const side of ['left', 'right'] as const) {
      const cnr = (quality!.cnr as Record<typeof side, { gray_white: number }>)[side];
      expect(cnr.gray_white).toBeGreaterThan(0);
    }
    expect((quality!.wm_snr as { voxels: number }).voxels).toBeGreaterThan(0);
  });

  it('gives each region every other column of aparc.stats, measured on its white surface', () => {
    const { surface_measures, thickness } = json<ScanStatistics>('statistics.json');
    // A region with a thickness among them; one on the medial wall's zero thickness too.
    expect(Object.keys(surface_measures!)).toEqual(
      expect.arrayContaining(Object.keys(thickness!.regions)),
    );
    for (const columns of Object.values(surface_measures!)) {
      expect(Object.keys(columns)).toEqual([
        'NumVert',
        'SurfArea',
        'MeanCurv',
        'GausCurv',
        'FoldInd',
        'CurvInd',
      ]);
    }
    // Two Desikan-Killiany regions a side hold every vertex but the medial wall's.
    for (const hemi of HEMISPHERES) {
      const side = SIDE[hemi];
      const parcelled = vertices.filter(([x]) => !medial(hemi, x!)).length;
      const [a, b] = [28, 11].map((code) => surface_measures![`desikan:${side}:${code}`]!);
      expect(a!.NumVert! + b!.NumVert!).toBe(parcelled);
    }
  });

  it('draws the folder’s own surfaces', () => {
    const envelopes = new Map(readGlb(files.get('tissue-envelopes.glb')!).map((e) => [e.name, e]));
    const pial = envelopes.get('left:pial')!;
    expect(pial.positions.length).toBe(vertices.length * 3);
    expect([...pial.index]).toEqual([...faces]);
    // World metres: x right, y superior, z posterior, from surface RAS millimetres.
    vertices.slice(0, 50).forEach(([x, y, z], v) => {
      expect(pial.positions[v * 3]! * 1000).toBeCloseTo(-40 + 23 * x!, 3);
      expect(pial.positions[v * 3 + 1]! * 1000).toBeCloseTo(23 * z!, 3);
      expect(pial.positions[v * 3 + 2]! * 1000).toBeCloseTo(-23 * y!, 3);
    });
  });

  it('takes Desikan-Killiany and Destrieux from the folder’s annotations, and the other atlases from fsaverage through sphere.reg', () => {
    const labels = (atlas: string) => new Int16Array(files.get(vertexLabelsFile(atlas))!);
    const expected = (front: (hemi: Hemisphere) => number, back: (hemi: Hemisphere) => number) =>
      HEMISPHERES.flatMap((hemi) =>
        vertices.map(([x, y]) => (medial(hemi, x!) ? -1 : y! > 0 ? front(hemi) : back(hemi))),
      );
    expect([...labels('desikan')]).toEqual(
      expected(
        () => 28,
        () => 11,
      ),
    );
    expect([...labels('destrieux')]).toEqual(
      expected(
        (hemi) => destrieux[hemi].front,
        (hemi) => destrieux[hemi].back,
      ),
    );
    const sphere = Float32Array.from(vertices.flat(), (x) => 100 * x!);
    const carried = HEMISPHERES.map((hemi) => readLayers(fsaverage, hemi, sphere).labels);
    for (const atlas of ['hcp-mmp', 'julich', 'schaefer'] as const) {
      expect([...labels(atlas)], atlas).toEqual(carried.flatMap((side) => [...side[atlas]]));
    }
    // fsaverage's own Desikan-Killiany on that sphere is another labelling, and is not used.
    expect([...labels('desikan')]).not.toEqual(carried.flatMap((side) => [...side.desikan]));
  });

  it('carries Yeo’s 17 networks and the language atlas from fsaverage through sphere.reg', () => {
    const manifest = json<{ networks_17: Networks17; language_network: LanguageNetwork }>(
      'manifest.json',
    );
    const atlases = given.atlasRecords.atlases.map(({ id }) => id);
    expect(Object.keys(manifest.networks_17.files)).toEqual(atlases);
    expect(Object.keys(manifest.language_network.files)).toEqual(atlases);
    expect(files.has(manifest.language_network.volume.file)).toBe(true);
    const sphere = Float32Array.from(vertices.flat(), (x) => 100 * x!);
    for (const hemi of HEMISPHERES) {
      const { language, labels } = readLayers(fsaverage, hemi, sphere);
      // The largest value where the folder's own aparc labels cortex: its medial wall takes none.
      const cortex = language.filter((_, v) => !medial(hemi, vertices[v]![0]!));
      expect(manifest.language_network.hemispheres[SIDE[hemi]].maximum, hemi).toBe(
        +(Math.max(...cortex) / 255).toFixed(3),
      );
      // Every vertex in a Schaefer parcel is assigned one of the 17.
      expect(manifest.networks_17.assigned_vertices[SIDE[hemi]], hemi).toBe(
        labels.schaefer.filter((label) => label > 0).length,
      );
    }
  });

  it('carries the body map from fsaverage onto the strip the folder’s own Destrieux labels', () => {
    const { body_map: record } = json<{ body_map: BodyMap }>('manifest.json');
    expect(Object.keys(record.files)).toEqual(given.atlasRecords.atlases.map(({ id }) => id));
    const sphere = Float32Array.from(vertices.flat(), (x) => 100 * x!);
    for (const hemi of HEMISPHERES) {
      const { body } = readLayers(fsaverage, hemi, sphere);
      const figures = record.hemispheres[SIDE[hemi]];
      expect(figures.moves).toBe(hemi === 'lh' ? 'right' : 'left');
      // The folder labels every cortex vertex as the strip, so no part's map lies off it: fsaverage's
      // own Destrieux on that sphere would leave most of the foot's off.
      expect(figures.off_strip_share, hemi).toEqual({ foot: 0, hand: 0, tongue: 0 });
      // Vertices are near enough equal in area for the assigned share to be the share of vertices.
      const cortex = body.filter((_, v) => !medial(hemi, vertices[v]![0]!));
      expect(figures.assigned_share, hemi).toBeCloseTo(
        cortex.filter((byte) => byte & 3).length / cortex.length,
        1,
      );
    }
  });

  it('publishes the folder’s sulcal depth at each vertex, and its span as the cortex’s range', () => {
    const expected = HEMISPHERES.flatMap((hemi) =>
      vertices.map(([, , z]) => Math.fround(sulcAt(hemi, z!))),
    );
    expect([...new Float32Array(files.get(VERTEX_SULC_FILE)!)]).toEqual(expected);
    const { appearance } = json<{ appearance: { field_ranges: Record<string, number[]> } }>(
      'manifest.json',
    );
    // The right hemisphere's lowest value and the left's highest.
    expect(appearance.field_ranges).toEqual({
      _SULC: [Math.min(...expected), Math.max(...expected)],
    });
    expect(appearance.field_ranges['_SULC']![0]).toBeLessThan(-6);
  });

  it('casts each hemisphere’s pial surface with the appearance’s occlusion, and shades every parcel vertex by it', () => {
    const { appearance } = json<{ appearance: { occlusion: object } }>('manifest.json');
    expect(appearance.occlusion).toEqual({ radius_mm: 10, direction_count: 256 });
    expect(casts.jobs.length).toBeGreaterThanOrEqual(1);
    for (const { surfaces, occlusion } of casts.jobs) {
      expect(occlusion).toEqual(appearance.occlusion);
      // The left pial surface, then the right.
      expect(surfaces.map(({ positions }) => positions.length)).toEqual([
        vertices.length * 3,
        vertices.length * 3,
      ]);
      expect(surfaces[0]!.positions[0]).toBeLessThan(0);
      expect(surfaces[1]!.positions[0]).toBeGreaterThan(0);
    }
    for (const atlas of ['desikan', 'hcp-mmp']) {
      const meshes = glbField(files.get(`cortex-${atlas}.glb`)!, '_OPENNESS');
      const shares = new Set<number>();
      for (const { positions, values } of meshes)
        values.forEach((share, v) => {
          expect(share).toBe(opennessAt(positions[v * 3]!, positions[v * 3 + 1]!));
          shares.add(share);
        });
      expect(shares.size).toBeGreaterThan(100);
    }
  });

  it('publishes FreeSurfer’s thickness, not the distance between the surfaces', () => {
    const thickness = new Float32Array(files.get(VERTEX_THICKNESS_FILE)!);
    expect([...thickness]).toEqual(HEMISPHERES.flatMap((hemi) => [...folderThickness(hemi)]));
    const statistics = json<ScanStatistics>('statistics.json');
    expect(statistics.thickness!.regions['desikan:left:28']).toEqual([4.25, 0]);
  });

  it('counts every vertex of a region of its own annotations, 0 included, and of a carried atlas the measured ones', () => {
    const { thickness, folder_atlases } = json<ScanStatistics>('statistics.json');
    expect(folder_atlases).toEqual(['desikan', 'destrieux']);
    const counted = { own: 0, carried: 0 };
    for (const [id, [mean, sd]] of Object.entries(thickness!.regions)) {
      const [atlas, side, label] = id.split(':') as [string, string, string];
      const hemi: Hemisphere = side === 'left' ? 'lh' : 'rh';
      const labels = new Int16Array(files.get(vertexLabelsFile(atlas))!);
      const offset = hemi === 'lh' ? 0 : vertices.length;
      const values = [...folderThickness(hemi)].filter(
        (_, v) => labels[offset + v] === Number(label),
      );
      const own = folder_atlases!.includes(atlas);
      const kept = own ? values : values.filter(Boolean);
      if (values.some((value) => !value)) counted[own ? 'own' : 'carried']++;
      const expected = kept.reduce((sum, value) => sum + value, 0) / kept.length;
      // statistics.json keeps three decimals.
      expect(mean).toBeCloseTo(expected, 3);
      expect(sd).toBeCloseTo(
        Math.sqrt(kept.reduce((sum, value) => sum + (value - expected) ** 2, 0) / kept.length),
        3,
      );
    }
    // Regions that hold a vertex of 0: the right front gyri of its own annotations, carried ones on the medial wall.
    expect(counted.own).toBe(2);
    expect(counted.carried).toBeGreaterThan(0);
  });

  it('measures a subject that never opens as it measures one that does, and draws nothing of it', async () => {
    const cast = casts.jobs.length;
    const measured = await subjectFiles(NAME, buffers, given, fsaverage, listener, false);
    expect(measuredScan(measured)).toEqual(measuredScan(files));
    expect(measuredScan(measured).csv.split('\n').length).toBeGreaterThan(1000);
    expect([...measured.keys()].filter((name) => name.endsWith('.glb'))).toEqual([]);
    for (const drawn of ['mri.volume', 'aseg.volume', 'tissues-desikan.volume'])
      expect([files.has(drawn), measured.has(drawn)], drawn).toEqual([true, false]);
    expect(casts.jobs).toHaveLength(cast);
  }, 60_000);

  it('gives the volume of a dark caudate, which recon-all labelled', async () => {
    const labels = codes.slice();
    const { t1 } = syntheticScan();
    addCaudates(labels, t1);
    expect(csfCaudates(labels, t1)).toEqual([11]);
    const folder = { ...buffers, labels: mgh(labels), t1: mgh(t1), aseg: undefined };
    const measured = await subjectFiles(NAME, folder, given, fsaverage, listener, false);
    expect(measuredScan(measured).csv).toMatch(/,volume,aseg,left,[^\n]*,Left-Caudate,11,8,mm3/);
  }, 60_000);

  it('refuses a pial surface with a vertex that has no normal, whether the subject opens or is only measured', async () => {
    // The triangles around one vertex of the left pial surface folded onto it: none has an area.
    const folded = 300;
    const { pial } = shells('lh');
    for (let f = 0; f < faces.length; f += 3) {
      const corners = faces.subarray(f, f + 3);
      if (corners.includes(folded))
        for (const vertex of corners) pial.copyWithin(vertex * 3, folded * 3, folded * 3 + 3);
    }
    const damaged: SubjectBuffers = {
      ...buffers,
      hemispheres: {
        ...buffers.hemispheres!,
        lh: { ...buffers.hemispheres!.lh, pial: writeSurface(pial, faces).slice().buffer },
      },
    };
    // As occlusion-worker.ts answers.
    stubOcclusionWorkers(({ surfaces, occlusion, first, stride }) => {
      try {
        return {
          openness: surfaces.map((surface) => castOpenness(surface, occlusion, first, stride)),
        };
      } catch (error) {
        return { error: (error as Error).message };
      }
    });
    for (const opens of [true, false])
      await expect(
        subjectFiles(NAME, damaged, given, fsaverage, listener, opens),
        `opens: ${opens}`,
      ).rejects.toThrow(`Occlusion: Vertex ${folded} has no normal`);
  }, 60_000);

  it('refuses volumes off the conformed grid, whichever of the two it is', async () => {
    const small = (values: Uint16Array | Uint8Array) => mgh(values, [2, 2, 2]);
    const refused = { name: 'ScanError', code: 'subjectGrid' };
    await expect(
      subjectFiles(
        NAME,
        { ...buffers, labels: small(new Uint16Array(8)) },
        given,
        fsaverage,
        listener,
      ),
    ).rejects.toMatchObject(refused);
    await expect(
      subjectFiles(NAME, { ...buffers, t1: small(new Uint8Array(8)) }, given, fsaverage, listener),
    ).rejects.toMatchObject(refused);
    await expect(
      subjectFiles(
        NAME,
        { ...buffers, quality: { 'mri/norm.mgz': small(new Uint8Array(8)) } },
        given,
        fsaverage,
        listener,
      ),
    ).rejects.toMatchObject(refused);
    // Both on 256³ voxels of 0.8 mm, as recon-all -hires leaves them.
    const { codes, t1 } = syntheticScan();
    await expect(
      subjectFiles(
        NAME,
        { ...buffers, labels: mgh(codes, GRID, 0.8), t1: mgh(t1, GRID, 0.8) },
        given,
        fsaverage,
        listener,
      ),
    ).rejects.toMatchObject(refused);
  });

  it('refuses files that do not describe the same vertices', async () => {
    const lh = (
      change: Partial<NonNullable<SubjectBuffers['hemispheres']>['lh']>,
    ): SubjectBuffers => ({
      ...buffers,
      hemispheres: { ...buffers.hemispheres!, lh: { ...buffers.hemispheres!.lh, ...change } },
    });
    const fewer = icosphere(2);
    const mismatched = {
      thickness: writeVertexValues(new Float32Array(10), 20).slice().buffer,
      sulc: writeVertexValues(new Float32Array(10), 20).slice().buffer,
      sphere: writeSurface(
        Float32Array.from(fewer.vertices.flat(), (x) => 100 * x!),
        fewer.faces,
      ).slice().buffer,
      desikan: writeAnnotation(new Int16Array(10).fill(-1), colourTable('desikan', 'lh')).slice()
        .buffer,
      // The same vertices under other triangles.
      pial: writeSurface(
        new Float32Array(vertices.length * 3),
        faces.map((_, n) => faces[n - (n % 3) + ((n + 1) % 3)]!),
      ).slice().buffer,
    };
    const cases = [
      // The sphere has as many vertices as the cortex but a different triangulation.
      {
        sphere: writeSurface(
          Float32Array.from(vertices.flat(), (x) => 100 * x!),
          faces.slice(0, -3),
        ).slice().buffer,
      },
      {
        thickness: writeVertexValues(
          new Float32Array(vertices.length).fill(-1),
          faces.length / 3,
        ).slice().buffer,
      },
      // A pial surface that ends a triangle early.
      {
        pial: writeSurface(new Float32Array(vertices.length * 3), faces.slice(0, -3)).slice()
          .buffer,
      },
      ...Object.entries(mismatched).map(([key, value]) => ({ [key]: value })),
    ];
    for (const change of cases) {
      const key = Object.keys(change)[0]!;
      const failure: unknown = await subjectFiles(
        NAME,
        lh(change),
        given,
        fsaverage,
        listener,
      ).catch((error: unknown) => error);
      expect(failure, key).toBeInstanceOf(ScanError);
      expect((failure as ScanError).code, key).toBe('subject');
    }
  }, 120_000);
});
