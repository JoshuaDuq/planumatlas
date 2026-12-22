import { readFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readManifest } from '../../engine/model/test-support.ts';
import { createField } from '../coordinates/field.ts';
import { GRID, shadedAnatomy, VOXEL_TO_SURFACE } from './anatomy.ts';
import {
  annotationName,
  colourTable,
  writeAnnotation,
  writeLabel,
  writeVertexValues,
} from './annotation.ts';
import { readAnnotation } from './annotation-test-support.ts';
import { EXPORT_README, EXPORT_STATISTICS, EXPORT_T1, scanExport } from './export.ts';
import { scanFiles, wholeFiles } from './files.ts';
import {
  companions,
  glbField,
  GRID_TO_SCANNER,
  icosphere,
  readJson,
  syntheticScan,
} from './files-test-support.ts';
import { FSAVERAGE_ATLASES, readLayers, type Fsaverage } from './fsaverage/read.ts';
import { readGlb } from './glb.ts';
import { occlusionOf } from './occlusion.ts';
import { contrastByRegion, contrastFiles, writeVertexMgh } from './quality.ts';
import { stubOcclusionWorkers } from './occlusion-test-support.ts';
import { mghToNifti } from './mgh.ts';
import { freesurferFile, PROVENANCE_FILE } from './provenance.ts';
import { statisticsSheet } from '../panels/statistics.ts';
import { readSurface, writeSurface } from './register/surface-file.ts';
import { createCoordinateSpaces, UNSTATED } from '../coordinates/spaces.ts';
import { gzipped, warpBytes } from './mni-test-support.ts';
import { WARP_FILE } from './mni.ts';
import { surfaceAreas, whiteToCortex, type ScanCompanions } from './scan.ts';
import { ScanError } from './scan-error.ts';
import {
  STATISTICS_FILE,
  statisticsCsv,
  vertexLabelsFile,
  VERTEX_SULC_FILE,
  VERTEX_THICKNESS_FILE,
  type ScanStatistics,
} from './statistics.ts';
import {
  annotationLabels,
  buildSubjectFiles,
  readSubjectFiles,
  subjectBuffers,
  subjectCodes,
  subjectFolders,
  stampedVersion,
  unpacked,
  type SubjectBuffers,
} from './subject.ts';
import { CEREBNET_FILE } from './subregions.ts';
import { readNifti } from '../user-map/nifti.ts';
import type { Hemisphere } from './topofit/preprocess.ts';
import type { HemisphereSurfaces } from './topofit/surfaces.ts';
import { cortexVolume, scanVolumes, structureVolumes, vertexGrayVolume } from './volumes.ts';
import type { ScanViewUpdate } from './view.ts';
import { zip } from './zip.ts';
import { readZip } from './zip-test-support.ts';
import type {
  BodyMap,
  CoordinateSpaces,
  LanguageNetwork,
  Networks17,
  Region,
} from '../../types/index.ts';

/** A subject's files of its first view and of its measures, as one. */
async function subjectFiles(...args: Parameters<typeof buildSubjectFiles>) {
  const { files, measure } = await buildSubjectFiles(...args);
  return new Map([...files, ...(await measure())]);
}

const SIDE = { lh: 'left', rh: 'right' } as const;
/** Where the synthetic scans' grid centre lies in scanner RAS (`mgh`). */
const CENTRE = [3, -4, 5];
const HEMISPHERES = Object.keys(SIDE) as Hemisphere[];
/** The folder's sulcal depth at a vertex of height z on the unit sphere, 1 mm lower on the right. */
const sulcAt = (hemi: Hemisphere, z: number) => 6 * z - (hemi === 'rh' ? 1 : 0);

/** The one subject among `files`, or none. */
function subjectFolder(files: File[]) {
  const subjects = subjectFolders(files);
  expect(subjects.length).toBeLessThan(2);
  return subjects[0] ?? null;
}

/** A file as a chosen folder gives it: its path from the folder's parent. */
function placed(path: string, bytes: BlobPart = ''): File {
  const file = new File([bytes], path.slice(path.lastIndexOf('/') + 1));
  Object.defineProperty(file, 'webkitRelativePath', { value: path });
  return file;
}

/** A file's path, as a chosen folder or an unpacked archive gives it. */
const pathOf = (file: File) =>
  file.webkitRelativePath || (file as File & { _webkitRelativePath: string })._webkitRelativePath;

/** The files of the scan `saved` other than the two that record its reading, which differ. */
function expectReadBack(
  saved: ReadonlyMap<string, ArrayBuffer>,
  read: ReadonlyMap<string, ArrayBuffer>,
  archive: string,
  cortex: 'fitted' | 'subject' | 'no-licence',
) {
  expect([...read.keys()].sort()).toEqual([...saved.keys()].sort());
  // The folder's files the measures read come back as the archive holds them (`expectCarried`).
  const differing = [...read].filter(([name, bytes]) => {
    if (name === 'manifest.json' || name === 'statistics.json') return false;
    if (name.startsWith(freesurferFile(''))) return false;
    const [a, b] = [new Uint8Array(saved.get(name)!), new Uint8Array(bytes)];
    return a.length !== b.length || a.some((byte, n) => byte !== b[n]);
  });
  expect(differing.map(([name]) => name)).toEqual([]);
  type Manifest = {
    anatomy: { reconstruction: string };
    scan_statistics: { archive?: string; review?: boolean };
    coordinate_spaces?: CoordinateSpaces;
    regions: Region[];
  };
  const parsed = <T>(files: ReadonlyMap<string, ArrayBuffer>, name: string) =>
    JSON.parse(new TextDecoder().decode(files.get(name))) as T;
  const [before, after] = [saved, read].map((files) => parsed<Manifest>(files, 'manifest.json'));
  // The panels say where it was read from; the statistics, how long building it took this time.
  expect(after!.scan_statistics.archive).toBe(archive);
  if (cortex === 'no-licence') expect(after!.scan_statistics.review).toBe(true);
  expect(after!.anatomy.reconstruction).toBe(
    `${before!.anatomy.reconstruction}; read back from the archive ${archive}`,
  );
  delete after!.scan_statistics.archive;
  after!.anatomy.reconstruction = before!.anatomy.reconstruction;
  // MNI152NLin2009cAsym too, where the folder's warp gave it.
  expect(after).toEqual(before);
  const [first, second] = [saved, read].map((files) =>
    parsed<ScanStatistics>(files, 'statistics.json'),
  );
  expect(second!.cortex).toBe(cortex);
  // Every measure, value for value; only building the anatomy is timed again.
  second!.seconds.building = first!.seconds.building;
  expect(second).toEqual(first);
}

/** A file's bytes, inflated where they are gzipped. */
const inflated = (bytes: ArrayBuffer | Uint8Array) => {
  const array = new Uint8Array(bytes);
  return array[0] === 0x1f && array[1] === 0x8b ? new Uint8Array(gunzipSync(array)) : array;
};

/** Who and where made the folder's files, as FreeSurfer writes it into them. */
const MAKER = '/home/someone/subjects/bert on somehost';

/** That every carried file of `read` is the archive's file of the same path, byte for byte. */
function expectCarried(read: ReadonlyMap<string, ArrayBuffer>, entries: Map<string, Uint8Array>) {
  const prefix = freesurferFile('');
  const carried = [...read.keys()].filter((name) => name.startsWith(prefix));
  expect(carried.length).toBeGreaterThan(0);
  for (const name of carried) {
    const entry = [...entries].find(([path]) => path.endsWith(`/${name.slice(prefix.length)}`));
    expect(Buffer.compare(entry![1], new Uint8Array(read.get(name)!)), name).toBe(0);
  }
}

/** An uncompressed MGH volume of `size` mm voxels in LIA order, its centre at (3, −4, 5) mm. */
function mgh(values: Uint16Array | Uint8Array, shape: readonly number[] = GRID, size = 1) {
  const short = values instanceof Uint16Array;
  const out = new Uint8Array(284 + values.length * (short ? 2 : 1));
  const view = new DataView(out.buffer);
  // Version, shape, frames, voxel type (MRI_SHORT or MRI_UCHAR), degrees of freedom.
  [1, ...shape, 1, short ? 4 : 0, 0].forEach((value, n) => view.setInt32(4 * n, value));
  view.setInt16(28, 1);
  [size, size, size, -1, 0, 0, 0, 0, -1, 0, 1, 0, 3, -4, 5].forEach((value, n) =>
    view.setFloat32(30 + 4 * n, value),
  );
  if (short) values.forEach((value, n) => view.setInt16(284 + 2 * n, value));
  else out.set(values, 284);
  return out.buffer;
}

// scripts/build-stamp.txt as FreeSurfer 8.2 and FreeSurfer 5.2 write it.
const STAMP_8_2 = 'freesurfer-macOS-darwin_arm64-8.2.0-20260314-d932c45\n';
const STAMP_5_2 = 'freesurfer-Linux-centos4_x86_64-stable-v5.2.0-20130111\n';

/** A label volume's header on FreeSurfer's conformed grid, then `marker`: all that is read of it before the worker. */
const conformed = (marker = '') =>
  new Uint8Array([...new Uint8Array(mgh(new Uint8Array(0))), ...new TextEncoder().encode(marker)]);
/** A folder's file: a label volume's conformed header and its path, any other file its path. */
const folderFile = (root: string, path: string) =>
  placed(`${root}/${path}`, /aseg[^/]*\.mgz$/.test(path) ? conformed(path) : path);
/** The path a file of `folderFile` holds. */
const markerOf = (buffer: ArrayBuffer, label = false) =>
  new TextDecoder().decode(label ? buffer.slice(284) : buffer);

const FILES = [
  'mri/aparc+aseg.mgz',
  'mri/orig.mgz',
  ...HEMISPHERES.flatMap((hemi) => [
    `surf/${hemi}.white`,
    `surf/${hemi}.pial`,
    `surf/${hemi}.sphere.reg`,
    `surf/${hemi}.thickness`,
    `surf/${hemi}.sulc`,
    `label/${hemi}.aparc.annot`,
    `label/${hemi}.aparc.a2009s.annot`,
  ]),
];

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
  const NAME = 'bert';
  let buffers: SubjectBuffers;
  let given: Omit<ScanCompanions, 'segmentation' | 'segmentationSeconds'>;
  let fsaverage: Fsaverage;
  let files: Map<string, ArrayBuffer>;
  /** The files the folder opens on, and those its measures give after. */
  let opening: Map<string, ArrayBuffer>;
  let measures: Map<string, ArrayBuffer>;
  const views: ScanViewUpdate['kind'][] = [];
  const stages: string[] = [];
  const { vertices, faces } = icosphere(3);
  const medial = (hemi: Hemisphere, x: number) => (hemi === 'lh' ? x : -x) > 0.8;
  // The folder's thickness: 0 on the medial wall and, as recon-all leaves a few, at one vertex of
  // the right hemisphere's cortex.
  const inCortex = vertices.findIndex(([x, y]) => !medial('rh', x!) && y! > 0);
  const cortexVertices = (hemi: Hemisphere) =>
    vertices.flatMap(([x], v) => (medial(hemi, x!) ? [] : [v]));
  const folderThickness = (hemi: Hemisphere) =>
    Float32Array.from(vertices, ([x], v) =>
      medial(hemi, x!) || (hemi === 'rh' && v === inCortex) ? 0 : 4.25,
    );
  let destrieux: Record<Hemisphere, { front: number; back: number }>;
  let codes: Uint16Array;
  let aseg: Uint16Array;
  let norm: Uint8Array;
  /** A hemisphere's shells: its white surface 18.5 mm and its pial one 23 mm in radius. */
  const shells = (hemi: Hemisphere) => {
    const shell = (radius: number) =>
      Float32Array.from(
        vertices.flatMap(([x, y, z]) => [
          (hemi === 'lh' ? -40 : 40) + radius * x!,
          radius * y!,
          radius * z!,
        ]),
      );
    return { white: shell(18.5), pial: shell(23), faces };
  };
  // recon-all's affine to MNI305: 5% larger than the scanner's millimetres, 2 mm to the right.
  const TALAIRACH =
    'MNI Transform File\n\nTransform_Type = Linear;\nLinear_Transform =\n1.05 0 0 2\n0 1.05 0 0\n0 0 1.05 0;\n';
  // As recon-all writes them: the transform with a comment, the scan with its scan parameters and
  // tags, the warp with FreeSurfer's NIfTI extension, each naming where and by whom it was made.
  const COMMENTED = TALAIRACH.replace('\n', `\n%Generated by lta_convert src ${MAKER}\n`);
  const tagged = (volume: ArrayBuffer) =>
    new Uint8Array([
      ...new Uint8Array(volume),
      ...new Uint8Array(20),
      ...new TextEncoder().encode(`mri_convert ${MAKER}`),
    ]).buffer;
  const extended = (warp: Uint8Array) => {
    const extension = new Uint8Array(48);
    const view = new DataView(extension.buffer);
    view.setInt32(0, extension.length, true);
    view.setInt32(4, 14, true);
    extension.set(new TextEncoder().encode(MAKER), 8);
    const out = new Uint8Array([...warp.subarray(0, 352), ...extension, ...warp.subarray(352)]);
    new DataView(out.buffer).setFloat32(108, 352 + extension.length, true);
    out[348] = 1;
    return out;
  };
  let warp: Uint8Array;
  const json = <T>(file: string) => JSON.parse(new TextDecoder().decode(files.get(file))) as T;
  /** What the stand-in workers answer at a vertex, world metres: higher up is more open, the right more than the left. */
  const opennessAt = (x: number, y: number) => Math.fround(0.4 + 5 * y + (x > 0 ? 0.2 : 0));
  let casts: ReturnType<typeof stubOcclusionWorkers>;
  const cast: Parameters<typeof stubOcclusionWorkers>[0] = ({ surfaces, first, stride }) => ({
    openness: surfaces.map(({ positions }) => {
      const openness: number[] = [];
      for (let v = first; v < positions.length / 3; v += stride)
        openness.push(opennessAt(positions[v * 3]!, positions[v * 3 + 1]!));
      return Float32Array.from(openness);
    }),
  });
  const listener = {
    onView: (update: ScanViewUpdate) => void views.push(update.kind),
    onProgress: ({ stage }: { stage: string }) => void stages.push(stage),
  };

  beforeAll(async () => {
    const scan = syntheticScan();
    codes = scan.codes;
    const { t1 } = scan;
    // White-matter hypointensities inside the left white matter, which the anatomy does not draw.
    codes[168 + GRID[0] * (128 + GRID[1] * 140)] = 77;
    norm = Uint8Array.from(t1, (value, n) => value && value + (n % 3));
    // aseg.mgz: the cortex without parcels, and a left thalamus 2 mm wider than aparc+aseg's.
    aseg = Uint16Array.from(codes, (code, at) => {
      const [i, j, k] = [
        at % GRID[0],
        ((at / GRID[0]) % GRID[1]) | 0,
        (at / GRID[0] / GRID[1]) | 0,
      ];
      if (Math.hypot(i - 168, j - 128, k - 128) <= 8) return 10;
      return code >= 2000 ? 42 : code >= 1000 ? 3 : code;
    });
    const manifest = await readManifest('cdmd');
    destrieux = {} as typeof destrieux;
    const hemisphere = (hemi: Hemisphere) => {
      const { white, pial } = shells(hemi);
      const cortex = manifest.regions.filter(
        (r) => r.atlas === 'destrieux' && r.hemisphere === SIDE[hemi] && r.kind === 'cortex',
      );
      // The folder's own Destrieux labels all its cortex as the central strip's two gyri.
      const gyrus = (name: string) => cortex.find((r) => r.source_name === name)!.source_label_id!;
      destrieux[hemi] = { front: gyrus('G_precentral'), back: gyrus('G_postcentral') };
      const wall = colourTable('destrieux', hemi).findIndex(({ name }) => name === 'Medial_wall');
      const annotation = (
        atlas: 'desikan' | 'destrieux',
        front: number,
        back: number,
        none: number,
      ) =>
        writeAnnotation(
          Int16Array.from(vertices, ([x, y]) => (medial(hemi, x!) ? none : y! > 0 ? front : back)),
          colourTable(atlas, hemi),
        ).slice().buffer;
      return {
        white: writeSurface(white, faces).slice().buffer,
        pial: writeSurface(pial, faces).slice().buffer,
        sphere: writeSurface(
          Float32Array.from(vertices.flat(), (x) => 100 * x!),
          faces,
        ).slice().buffer,
        // Not the 4.5 mm between the shells: the file's own values are published.
        thickness: writeVertexValues(folderThickness(hemi), faces.length / 3).slice().buffer,
        sulc: writeVertexValues(
          Float32Array.from(vertices, ([, , z]) => sulcAt(hemi, z!)),
          faces.length / 3,
        ).slice().buffer,
        desikan: annotation('desikan', 28, 11, -1),
        destrieux: annotation('destrieux', destrieux[hemi].front, destrieux[hemi].back, wall),
      };
    };
    warp = warpBytes(
      (m, out) => m.forEach((value, axis) => (out[axis] = value + CENTRE[axis]!)),
      CENTRE.map((value, axis) => value + VOXEL_TO_SURFACE[axis]![3]!),
    );
    buffers = {
      labels: mgh(codes),
      t1: tagged(mgh(t1)),
      hemispheres: { lh: hemisphere('lh'), rh: hemisphere('rh') },
      fastsurfer: false,
      desikanMapped: false,
      talairach: COMMENTED,
      stamp: STAMP_8_2,
      // FreeSurfer 8.2's SynthMorph warp: MNI is this brain's surface RAS.
      warp: gzipped(extended(warp)),
      aseg: mgh(aseg),
      cortex: {
        lh: writeLabel(cortexVertices('lh'), shells('lh').white).slice().buffer,
        rh: writeLabel(cortexVertices('rh'), shells('rh').white).slice().buffer,
      },
      // norm.mgz, the scan with some noise, and none of the surface files the other measures read.
      quality: { 'mri/norm.mgz': mgh(norm) },
    };
    const fitted = (atlas?: string) =>
      (FSAVERAGE_ATLASES as (string | undefined)[]).includes(atlas);
    given = {
      ...(await companions()),
      atlasRecords: {
        atlases: manifest.atlases
          .filter(({ id }) => fitted(id))
          .map(({ id, label, citation, annotation, license_file }) => ({
            id,
            label,
            citation,
            annotation,
            license_file,
          })),
        regions: manifest.regions.filter(({ atlas }) => fitted(atlas)),
        ...(({ networks, networks_17, language_network, body_map }) => ({
          networks,
          networks17: networks_17,
          languageNetwork: language_network,
          bodyMap: body_map,
        }))(
          await readJson<{
            networks: never;
            networks_17: never;
            language_network: never;
            body_map: never;
          }>('manifest.json'),
        ),
      },
    } as typeof given;
    const binary = async (name: string) =>
      (await readFile(new URL(`./fsaverage/${name}`, import.meta.url))).buffer as ArrayBuffer;
    fsaverage = {
      sphere: new Float32Array(await binary('sphere.bin')),
      labels: new Int16Array(await binary('labels.bin')),
      language: new Uint8Array(await binary('language.bin')),
      body: new Uint8Array(await binary('body.bin')),
    };
    casts = stubOcclusionWorkers(cast);
    const build = await buildSubjectFiles(NAME, buffers, given, fsaverage, listener);
    opening = build.files;
    measures = await build.measure();
    files = new Map([...opening, ...measures]);
  }, 120_000);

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
    expect(readme).not.toContain('The T1 method');
    expect(readAnnotation(entries.get('bert-planum/label/rh.HCPMMP1.annot')!).values).toHaveLength(
      vertices.length,
    );
    // The folder's own sphere.reg, to the bit.
    expect(readSurface(entries.get('bert-planum/surf/lh.sphere.reg')!).vertices).toEqual(
      readSurface(new Uint8Array(buffers.hemispheres!.lh.sphere!)).vertices,
    );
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

  describe('of a folder an earlier FreeSurfer wrote', () => {
    let older: Map<string, ArrayBuffer>;
    const statisticsOf = (built: ReadonlyMap<string, ArrayBuffer>) =>
      JSON.parse(new TextDecoder().decode(built.get(STATISTICS_FILE))) as ScanStatistics;
    // The measures FreeSurfer 8.2 gives otherwise on such a folder than its own FreeSurfer did.
    const CORTICAL = ['lhCortexVol', 'rhCortexVol', 'CortexVol', 'TotalGrayVol'];

    beforeAll(async () => {
      stubOcclusionWorkers(cast);
      older = await subjectFiles(NAME, { ...buffers, stamp: STAMP_5_2 }, given, fsaverage, {
        onView() {},
        onProgress() {},
      });
    }, 120_000);

    it('leaves out the cortical volumes and the curvature columns, gives the rest as of FreeSurfer 8.2’s, and says why', () => {
      const [current, earlier] = [files, older].map(statisticsOf);
      expect(earlier!.input).toEqual({ ...current!.input, freesurfer: '5.2.0' });
      expect(current!.input.freesurfer).toBe('8.2.0');
      expect(Object.keys(current!.volumes)).toEqual(expect.arrayContaining(CORTICAL));
      expect(earlier!.volumes).toEqual(
        Object.fromEntries(
          Object.entries(current!.volumes).filter(([measure]) => !CORTICAL.includes(measure)),
        ),
      );
      expect(Object.keys(earlier!.surface_measures!)).toEqual(
        Object.keys(current!.surface_measures!),
      );
      for (const [id, columns] of Object.entries(earlier!.surface_measures!)) {
        const { NumVert, SurfArea } = current!.surface_measures![id]!;
        expect(columns).toEqual({ NumVert, SurfArea });
      }
      // The CSV lacks their rows, every other row as it was.
      const { regions } = JSON.parse(new TextDecoder().decode(older.get('manifest.json'))) as {
        regions: Region[];
      };
      const left =
        /^[^,]*,([lr]hCortexVol|CortexVol|TotalGrayVol|MeanCurv|GausCurv|FoldInd|CurvInd),/;
      const rows = (statistics: ScanStatistics) => statisticsCsv(regions, statistics).split('\n');
      const kept = rows(current!).filter((row) => !left.test(row));
      expect(kept.length).toBeLessThan(rows(current!).length);
      expect(rows(earlier!)).toEqual(kept);
      const sheet = (statistics: ScanStatistics) =>
        statisticsSheet({ regions, statistics, atlas: 'desikan', lang: 'en' });
      expect(sheet(current!).cautions).toEqual([]);
      expect(sheet(earlier!).cautions).toEqual([
        expect.stringMatching(/^FreeSurfer 5\.2\.0 wrote this folder\. /),
      ]);
    });

    it('reads its archive back without them, the rest as the folder gave it', async () => {
      const { name, bytes } = await scanExport(older, new Date(2026, 11, 10));
      const subject = subjectFolder(await unpacked([new File([bytes as BlobPart], name)]))!;
      stubOcclusionWorkers(cast);
      const reopened = statisticsOf(
        await subjectFiles(subject.name, await readSubjectFiles(subject), given, fsaverage, {
          onView() {},
          onProgress() {},
        }),
      );
      const before = statisticsOf(older);
      expect(reopened.input.freesurfer).toBe('5.2.0');
      expect({ ...reopened, seconds: before.seconds }).toEqual(before);
      const { regions } = JSON.parse(new TextDecoder().decode(older.get('manifest.json'))) as {
        regions: Region[];
      };
      const cautions = (statistics: ScanStatistics) =>
        statisticsSheet({ regions, statistics, atlas: 'desikan', lang: 'en' }).cautions;
      expect(cautions(reopened)).toEqual(cautions(before));
    }, 120_000);

    it('reads back the archive of a folder that names no version and holds no cortex labels as such', async () => {
      stubOcclusionWorkers(cast);
      const listener = { onView() {}, onProgress() {} };
      const bare = await subjectFiles(
        NAME,
        { ...buffers, stamp: undefined, cortex: undefined },
        given,
        fsaverage,
        listener,
      );
      const { name, bytes } = await scanExport(bare, new Date(2026, 11, 10));
      expect(readZip(bytes).some(({ name }) => name.endsWith('.cortex.label'))).toBe(false);
      const subject = subjectFolder(await unpacked([new File([bytes as BlobPart], name)]))!;
      const reopened = statisticsOf(
        await subjectFiles(
          subject.name,
          await readSubjectFiles(subject),
          given,
          fsaverage,
          listener,
        ),
      );
      const before = statisticsOf(bare);
      expect(before.input.freesurfer).toBeNull();
      expect({ ...reopened, seconds: before.seconds }).toEqual(before);
    }, 120_000);
  });

  describe('of a folder FastSurfer wrote without --fsaparc', () => {
    let fast: Map<string, ArrayBuffer>;

    beforeAll(async () => {
      const without = (hemisphere: NonNullable<SubjectBuffers['hemispheres']>['lh']) => {
        const { destrieux: _, ...rest } = hemisphere;
        return rest;
      };
      stubOcclusionWorkers(cast);
      fast = await subjectFiles(
        NAME,
        {
          ...buffers,
          hemispheres: {
            lh: without(buffers.hemispheres!.lh),
            rh: without(buffers.hemispheres!.rh),
          },
          fastsurfer: true,
          desikanMapped: true,
          warp: undefined,
        },
        given,
        fsaverage,
        { onView() {}, onProgress() {} },
      );
    }, 120_000);

    it('opens with the scan’s own space alone, without FreeSurfer 8.2’s warp', () => {
      const read = <T>(file: string) => JSON.parse(new TextDecoder().decode(fast.get(file))) as T;
      const { coordinate_spaces: spaces } = read<{ coordinate_spaces: CoordinateSpaces }>(
        'manifest.json',
      );
      expect(spaces.spaces.map(({ id }) => id)).toEqual(['scanner']);
      expect(spaces).not.toHaveProperty('warp_refused');
      expect([...fast.keys()].some((file) => file.startsWith('coordinates-'))).toBe(false);
    });

    it('takes Destrieux from fsaverage through sphere.reg, and Desikan-Killiany from the folder', () => {
      const labels = (atlas: string) => [...new Int16Array(fast.get(vertexLabelsFile(atlas))!)];
      const sphere = Float32Array.from(vertices.flat(), (x) => 100 * x!);
      expect(labels('destrieux')).toEqual(
        HEMISPHERES.flatMap((hemi) => [...readLayers(fsaverage, hemi, sphere).labels.destrieux]),
      );
      expect(labels('desikan')).toEqual([
        ...new Int16Array(files.get(vertexLabelsFile('desikan'))!),
      ]);
    });

    it('says whose labels its Desikan-Killiany regions are, and which atlases the folder gave', () => {
      const read = <T>(file: string) => JSON.parse(new TextDecoder().decode(fast.get(file))) as T;
      const made = read<{ anatomy: { reconstruction: string } }>('manifest.json').anatomy
        .reconstruction;
      expect(made).toContain(
        'the Desikan-Killiany annotation, which FastSurfer mapped from its DKT labels',
      );
      expect(made).toContain('Destrieux and the other cortical atlases');
      expect(read<ScanStatistics>('statistics.json').folder_atlases).toEqual(['desikan']);
      // The folder's own reads otherwise.
      expect(json<ScanStatistics>(STATISTICS_FILE).input).not.toHaveProperty('fastsurfer');
      expect(
        json<{ anatomy: { reconstruction: string } }>('manifest.json').anatomy.reconstruction,
      ).toContain(
        'the Desikan-Killiany and Destrieux annotations as recon-all wrote them; the other cortical atlases',
      );
    });

    it('says its structure volumes are mri_segstats’ on its files, not its own aseg.stats’, which FastSurfer wrote', () => {
      const read = <T>(file: string) => JSON.parse(new TextDecoder().decode(fast.get(file))) as T;
      const statistics = read<ScanStatistics>(STATISTICS_FILE);
      expect(statistics.input.fastsurfer).toBe(true);
      expect(statistics.input.desikan_mapped).toBe(true);
      expect(read<{ cautions: string[] }>(PROVENANCE_FILE).cautions).toContain('desikan-mapped');
      const own = json<ScanStatistics>(STATISTICS_FILE);
      // The same figures.
      expect(statistics.partial_volumes).toEqual(own.partial_volumes);
      const { regions } = read<{ regions: Region[] }>('manifest.json');
      const rows = (of: ScanStatistics) =>
        statisticsCsv(regions, of)
          .split('\n')
          .filter((row) => row.includes('Volume_mm3'));
      expect(rows(statistics).length).toBeGreaterThan(0);
      expect(rows(statistics).every((row) => row.includes(',mri_segstats Volume_mm3,'))).toBe(true);
      expect(rows(own).some((row) => row.includes('mri_segstats'))).toBe(false);
      const note = (of: ScanStatistics) =>
        statisticsSheet({ regions, statistics: of, atlas: 'desikan', lang: 'en' }).structuresNote;
      expect(note(statistics)).toContain('FastSurfer’s segstats.py');
      expect(note(own)).not.toContain('FastSurfer');
    });

    it('exports Destrieux from fsaverage beside its own Desikan-Killiany', async () => {
      const { bytes } = await scanExport(fast, new Date(2026, 11, 8));
      const entries = new Map(readZip(bytes).map((entry) => [entry.name, entry.bytes]));
      expect(entries.has('bert-planum/label/lh.aparc.a2009s.annot')).toBe(true);
      expect(new TextDecoder().decode(entries.get('bert-planum/README.txt'))).toContain(
        'aparc is the folder’s own',
      );
      expect(new TextDecoder().decode(entries.get(`bert-planum/${PROVENANCE_FILE}`))).toContain(
        '"folder_atlases": [\n    "desikan"\n  ]',
      );
    });
  });

  describe('of a folder with CerebNet’s lobules', () => {
    let level: Map<string, ArrayBuffer>;
    const at = (i: number, j: number, k: number) => i + GRID[0] * (j + GRID[1] * k);
    /** A cube of `code`, 4 voxels a side, its lowest corner at (i, j, k). */
    const cube = (values: Uint16Array, code: number, [i, j, k]: readonly number[]) => {
      for (let z = k!; z < k! + 4; z++)
        for (let y = j!; y < j! + 4; y++)
          for (let x = i!; x < i! + 4; x++) values[at(x, y, z)] = code;
      return values;
    };
    let labels: Uint16Array;
    /**
     * Lobule V where aseg has the left cerebellar cortex, and vermis VI beyond the box aseg labels
     * (k up to 151), as CerebNet may label what the segmentation leaves out.
     */
    const lobules = () => {
      const values = new Uint16Array(labels.length);
      cube(values, 603, [130, 120, 120]);
      return cube(values, 606, [120, 130, 160]);
    };
    const build = async (cerebnet: ArrayBuffer) =>
      subjectFiles(NAME, { ...buffers, labels: mgh(labels), cerebnet }, given, fsaverage, {
        onView() {},
        onProgress() {},
      });
    const manifestOf = (files: Map<string, ArrayBuffer>) =>
      JSON.parse(new TextDecoder().decode(files.get('manifest.json'))) as {
        anatomy: { reconstruction: string };
        regions: Region[];
        detail_levels: { id: string; label: string; file: string; region_count: number }[];
        cut_atlases: { id: string; citation: string; surface: boolean }[];
      };
    const count = (code: number) => labels.filter((value) => value === code).length;

    beforeAll(async () => {
      // A brainstem the lobules do not refine, and a left cerebellar cortex they do.
      labels = cube(cube(syntheticScan().codes, 16, [120, 120, 110]), 8, [130, 120, 120]);
      stubOcclusionWorkers(cast);
      level = await build(await mghToNifti(mgh(lobules())));
    }, 120_000);

    it('draws each code of the file as a structure of its own, its voxels counted', () => {
      const regions = manifestOf(level).regions.filter(({ atlas }) => atlas === 'subregions');
      expect(
        regions.map(({ id, source_name, hemisphere, voxel_count, segmentation_volume_mm3 }) => [
          id,
          source_name,
          hemisphere,
          voxel_count,
          segmentation_volume_mm3,
        ]),
      ).toEqual([
        ['subregions:left:603', 'Cbm_Left_V', 'left', 64, 64],
        ['subregions:midline:606', 'Cbm_Vermis_VI', 'midline', 64, 64],
      ]);
      expect(regions.map(({ display_names }) => display_names!.fr)).toEqual([
        'Lobule V',
        'Vermis VI (déclive)',
      ]);
    });

    it('draws them on a level of their own with the aseg structures they do not refine', () => {
      const { regions, detail_levels, cut_atlases } = manifestOf(level);
      const borrowed = regions.filter(({ also_drawn_in }) => also_drawn_in?.includes('subregions'));
      expect(borrowed.map(({ id }) => id).sort()).toEqual([
        'aseg:left:10',
        'aseg:midline:16',
        'aseg:right:49',
      ]);
      expect(detail_levels.map(({ id, file, region_count }) => [id, file, region_count])).toEqual([
        ['aseg', 'structures.glb', 4],
        ['subregions', 'subregions.glb', 5],
      ]);
      expect(readGlb(level.get('subregions.glb')!).map(({ name }) => name)).toEqual([
        'subregions:left:603',
        'subregions:midline:606',
        ...borrowed.map(({ id }) => id),
      ]);
      expect(cut_atlases.at(-1)).toEqual({
        id: 'subregions',
        label: 'CerebNet lobules from the subject folder',
        citation: 'https://doi.org/10.1016/j.neuroimage.2022.119703',
        surface: false,
        procedure: 'subject-segmentation',
      });
      expect(manifestOf(level).anatomy.reconstruction).toMatch(
        /; FastSurfer CerebNet \(cerebellum\.CerebNet\.nii\.gz\)$/,
      );
      // A folder without the file has no such level.
      expect(manifestOf(files).detail_levels.map(({ id }) => id)).toEqual(['aseg']);
      expect(manifestOf(files).regions.some(({ also_drawn_in }) => also_drawn_in)).toBe(false);
    });

    it('cuts through the lobules where they lie, and the aseg elsewhere', async () => {
      const { atlases } = JSON.parse(new TextDecoder().decode(level.get('tissue-labels.json'))) as {
        atlases: Record<
          string,
          { labels: { source_label_id: number; region_id: string | null }[] }
        >;
      };
      const cut = new Uint16Array(
        await new Response(
          new Blob([level.get('tissues-subregions.volume')!])
            .stream()
            .pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer(),
      );
      const counted = atlases.subregions!.labels.map(
        ({ region_id }, value) => [region_id, cut.filter((v) => v === value).length] as const,
      );
      const ofRegion = (id: string) => counted.find(([region]) => region === id)![1];
      expect(ofRegion('subregions:left:603')).toBe(64);
      expect(ofRegion('subregions:midline:606')).toBe(64);
      expect(ofRegion('aseg:midline:16')).toBe(count(16));
      // The cerebellar cortex lobule V refines keeps no voxel of the cut.
      expect(ofRegion('aseg:left:8')).toBe(0);
    });

    it('measures them in Statistics and its CSV under their family', () => {
      const { regions } = manifestOf(level);
      const statistics = JSON.parse(
        new TextDecoder().decode(level.get('statistics.json')),
      ) as ScanStatistics;
      const sheet = statisticsSheet({
        regions,
        statistics,
        atlas: 'desikan',
        lang: 'en',
      });
      expect(
        sheet.subregions.map(({ title, structures, midline }) => [
          title,
          structures?.rows.map((row) => row.map(({ text }) => text.replace(/\s/gu, ' '))),
          midline?.rows.map((row) => row.map(({ text }) => text.replace(/\s/gu, ' '))),
        ]),
      ).toEqual([
        ['Cerebellum', [['Lobule V', '64 mm³', '']], [['Vermis VI (declive)', '64 mm³']]],
      ]);
      // The aseg level's structures keep their own tables.
      expect(sheet.structures.rows.map(([name]) => name!.text)).toEqual([
        'Cerebellar cortex',
        'Thalamus',
      ]);
      expect(sheet.midline!.rows.map(([name]) => name!.text)).toEqual(['Brainstem']);
      const csv = statisticsCsv(regions, statistics).split('\n');
      expect(csv.filter((row) => row.includes(',subregions,'))).toEqual([
        `${NAME},volume,subregions,left,Lobule V · left,Cbm_Left_V,603,64,mm3`,
        `${NAME},volume,subregions,midline,Vermis VI (declive),Cbm_Vermis_VI,606,64,mm3`,
      ]);
    });

    it('exports them as CerebNet’s file, and reads them back from the archive as the same level', async () => {
      const { name, bytes } = await scanExport(level, new Date(2026, 11, 9));
      const entries = new Map(readZip(bytes).map((entry) => [entry.name, entry.bytes]));
      const exported = await readNifti(entries.get(`bert-planum/${CEREBNET_FILE}`)!.slice().buffer);
      expect(exported.shape).toEqual(GRID);
      expect([...exported.volumes[0]!]).toEqual([...lobules()]);
      expect(new TextDecoder().decode(entries.get('bert-planum/README.txt'))).toContain(
        `${CEREBNET_FILE}\n  The cerebellar lobules of the subject folder’s file`,
      );
      const reopen = async (files: File[]) => {
        stubOcclusionWorkers(cast);
        const subject = subjectFolder(await unpacked(files))!;
        return subjectFiles(subject.name, await readSubjectFiles(subject), given, fsaverage, {
          onView() {},
          onProgress() {},
        });
      };
      const archive = [new File([bytes as BlobPart], name)];
      expectReadBack(level, await reopen(archive), 'bert-planum', 'subject');

      // An archive whose provenance says this browser labelled them names them so.
      const unzipped = await unpacked(archive);
      const provenance = unzipped.find((file) => pathOf(file).endsWith(PROVENANCE_FILE))!;
      const written = JSON.parse(await provenance.text()) as { steps: { step: string }[] };
      written.steps.push({ step: 'lobules' });
      const withoutLobules = unzipped
        .filter((file) => !pathOf(file).endsWith(CEREBNET_FILE))
        .map((file) =>
          file === provenance ? placed(pathOf(file), JSON.stringify(written)) : file,
        );
      await expect(readSubjectFiles(subjectFolder(withoutLobules)!)).rejects.toMatchObject({
        code: 'archiveFile',
        file: CEREBNET_FILE,
      });
      const browser = await reopen(
        unzipped.map((file) =>
          file === provenance ? placed(pathOf(file), JSON.stringify(written)) : file,
        ),
      );
      expect(manifestOf(browser).detail_levels.find(({ id }) => id === 'subregions')).toMatchObject(
        { label: 'CerebNet lobules run in this browser' },
      );
    }, 120_000);

    it('refuses a file it cannot read, off the subject’s grid, or with a label CerebNet does not write, naming it', async () => {
      const refused = (code: string) => ({ name: 'ScanError', code, file: CEREBNET_FILE });
      await expect(build(mgh(lobules()))).rejects.toMatchObject(refused('subregionFile'));
      await expect(build(await mghToNifti(mgh(lobules(), GRID, 0.8)))).rejects.toMatchObject(
        refused('subregionGrid'),
      );
      // Vermis crus I, which FreeSurfer's colour table names and CerebNet does not write.
      await expect(
        build(await mghToNifti(mgh(cube(lobules(), 609, [140, 120, 120])))),
      ).rejects.toMatchObject(refused('subregionLabels'));
    });
  });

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
    /** The scan as scan.ts builds it from MindSnap's labels and TopoFit's surfaces. */
    const fittedScan = async (registered: boolean) => {
      const { codes, t1 } = syntheticScan();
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
          },
          surfaces: surfaceAreas(surfaces),
          registration: registered
            ? {
                left: { distance_error_percent: 18, folds: 0 },
                right: { distance_error_percent: 17, folds: 1 },
              }
            : null,
          volumes: scanVolumes(codes, GRID, surfaces),
        }),
      });
      // The contrast read on the scan as acquired, which the archive holds at each vertex.
      const contrast = {
        left: Float32Array.from(vertices, ([, y]) => 20 + y!),
        right: Float32Array.from(vertices, ([, , z]) => 18 - z!),
      };
      return wholeFiles(build, {
        quality: {
          contrast: contrastByRegion(contrast, anatomy),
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

    it('reads back a scan whose cortex was meshed from the labels, without surfaces', async () => {
      const { codes, t1 } = syntheticScan();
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
      expect(new TextDecoder().decode(readZip(bytes)[0]!.bytes)).toContain(
        'Planum opens it again from Open your scan',
      );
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
