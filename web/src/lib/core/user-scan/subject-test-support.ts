import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { expect, vi } from 'vitest';
import { readManifest } from '../../engine/model/test-support.ts';
import { GRID, VOXEL_TO_SURFACE } from './anatomy.ts';
import { colourTable, writeAnnotation, writeLabel, writeVertexValues } from './annotation.ts';
import { companions, icosphere, readJson, syntheticScan } from './files-test-support.ts';
import { FSAVERAGE_ATLASES, type Fsaverage } from './fsaverage/read.ts';
import { stubOcclusionWorkers } from './occlusion-test-support.ts';
import { freesurferFile } from './provenance.ts';
import { writeSurface } from './register/surface-file.ts';
import { gzipped, warpBytes } from './mni-test-support.ts';
import type { ScanCompanions } from './scan.ts';
import type { ScanStatistics } from './statistics.ts';
import { buildSubjectFiles, subjectFolders, type SubjectBuffers } from './subject.ts';
import type { Hemisphere } from './topofit/preprocess.ts';
import type { ScanViewUpdate } from './view.ts';
import type { CoordinateSpaces, Region } from '../../types/index.ts';

/** A subject's files of its first view and of its measures, as one. */
export async function subjectFiles(
  name: string,
  buffers: SubjectBuffers,
  companions: Parameters<typeof buildSubjectFiles>[2],
  fsaverage: Fsaverage,
  listener: Parameters<typeof buildSubjectFiles>[4],
  opens = true,
) {
  const { files, measure } = await buildSubjectFiles(
    name,
    buffers,
    companions,
    fsaverage,
    listener,
    opens,
  );
  return new Map([...files, ...(await measure())]);
}

export const SIDE = { lh: 'left', rh: 'right' } as const;
/** Where the synthetic scans' grid centre lies in scanner RAS (`mgh`). */
const CENTRE = [3, -4, 5];
export const HEMISPHERES = Object.keys(SIDE) as Hemisphere[];
/** The folder's sulcal depth at a vertex of height z on the unit sphere, 1 mm lower on the right. */
export const sulcAt = (hemi: Hemisphere, z: number) => 6 * z - (hemi === 'rh' ? 1 : 0);

/** The one subject among `files`, or none. */
export function subjectFolder(files: File[]) {
  const subjects = subjectFolders(files);
  expect(subjects.length).toBeLessThan(2);
  return subjects[0] ?? null;
}

/** A file as a chosen folder gives it: its path from the folder's parent. */
export function placed(path: string, bytes: BlobPart = ''): File {
  const file = new File([bytes], path.slice(path.lastIndexOf('/') + 1));
  Object.defineProperty(file, 'webkitRelativePath', { value: path });
  return file;
}

/** A file's path, as a chosen folder or an unpacked archive gives it. */
export const pathOf = (file: File) =>
  file.webkitRelativePath || (file as File & { _webkitRelativePath: string })._webkitRelativePath;

/** The files of the scan `saved` other than the two that record its reading, which differ. */
export function expectReadBack(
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
export const inflated = (bytes: ArrayBuffer | Uint8Array) => {
  const array = new Uint8Array(bytes);
  return array[0] === 0x1f && array[1] === 0x8b ? new Uint8Array(gunzipSync(array)) : array;
};

/** Who and where made the folder's files, as FreeSurfer writes it into them. */
export const MAKER = '/home/someone/subjects/bert on somehost';

/** That every carried file of `read` is the archive's file of the same path, byte for byte. */
export function expectCarried(
  read: ReadonlyMap<string, ArrayBuffer>,
  entries: Map<string, Uint8Array>,
) {
  const prefix = freesurferFile('');
  const carried = [...read.keys()].filter((name) => name.startsWith(prefix));
  expect(carried.length).toBeGreaterThan(0);
  for (const name of carried) {
    const entry = [...entries].find(([path]) => path.endsWith(`/${name.slice(prefix.length)}`));
    expect(Buffer.compare(entry![1], new Uint8Array(read.get(name)!)), name).toBe(0);
  }
}

/** An uncompressed MGH volume of `size` mm voxels in LIA order, its centre at (3, −4, 5) mm. */
export function mgh(values: Uint16Array | Uint8Array, shape: readonly number[] = GRID, size = 1) {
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
export const STAMP_8_2 = 'freesurfer-macOS-darwin_arm64-8.2.0-20260314-d932c45\n';
export const STAMP_5_2 = 'freesurfer-Linux-centos4_x86_64-stable-v5.2.0-20130111\n';

/** A label volume's header on FreeSurfer's conformed grid, then `marker`: all that is read of it before the worker. */
export const conformed = (marker = '') =>
  new Uint8Array([...new Uint8Array(mgh(new Uint8Array(0))), ...new TextEncoder().encode(marker)]);
/** A folder's file: a label volume's conformed header and its path, any other file its path. */
export const folderFile = (root: string, path: string) =>
  placed(`${root}/${path}`, /aseg[^/]*\.mgz$/.test(path) ? conformed(path) : path);
/** The path a file of `folderFile` holds. */
export const markerOf = (buffer: ArrayBuffer, label = false) =>
  new TextDecoder().decode(label ? buffer.slice(284) : buffer);

export const FILES = [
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

export const NAME = 'bert';
export let buffers: SubjectBuffers;
export let given: Omit<ScanCompanions, 'segmentation' | 'segmentationSeconds'>;
export let fsaverage: Fsaverage;
export let files: Map<string, ArrayBuffer>;
/** The files the folder opens on, and those its measures give after. */
export let opening: Map<string, ArrayBuffer>;
export let measures: Map<string, ArrayBuffer>;
export const views: ScanViewUpdate['kind'][] = [];
export const stages: string[] = [];
export const { vertices, faces } = icosphere(3);
export const medial = (hemi: Hemisphere, x: number) => (hemi === 'lh' ? x : -x) > 0.8;
// The folder's thickness: 0 on the medial wall and, as recon-all leaves a few, at one vertex of
// the right hemisphere's cortex.
export const inCortex = vertices.findIndex(([x, y]) => !medial('rh', x!) && y! > 0);
export const cortexVertices = (hemi: Hemisphere) =>
  vertices.flatMap(([x], v) => (medial(hemi, x!) ? [] : [v]));
export const folderThickness = (hemi: Hemisphere) =>
  Float32Array.from(vertices, ([x], v) =>
    medial(hemi, x!) || (hemi === 'rh' && v === inCortex) ? 0 : 4.25,
  );
export let destrieux: Record<Hemisphere, { front: number; back: number }>;
export let codes: Uint16Array;
export let aseg: Uint16Array;
export let norm: Uint8Array;
/** A hemisphere's shells: its white surface 18.5 mm and its pial one 23 mm in radius. */
export const shells = (hemi: Hemisphere) => {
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
export const TALAIRACH =
  'MNI Transform File\n\nTransform_Type = Linear;\nLinear_Transform =\n1.05 0 0 2\n0 1.05 0 0\n0 0 1.05 0;\n';
// As recon-all writes them: the transform with a comment, the scan with its scan parameters and
// tags, the warp with FreeSurfer's NIfTI extension, each naming where and by whom it was made.
export const COMMENTED = TALAIRACH.replace('\n', `\n%Generated by lta_convert src ${MAKER}\n`);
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
export let warp: Uint8Array;
export const json = <T>(file: string) => JSON.parse(new TextDecoder().decode(files.get(file))) as T;
/** What the stand-in workers answer at a vertex, world metres: higher up is more open, the right more than the left. */
export const opennessAt = (x: number, y: number) => Math.fround(0.4 + 5 * y + (x > 0 ? 0.2 : 0));
export let casts: ReturnType<typeof stubOcclusionWorkers>;
export const cast: Parameters<typeof stubOcclusionWorkers>[0] = ({ surfaces, first, stride }) => ({
  openness: surfaces.map(({ positions }) => {
    const openness: number[] = [];
    for (let v = first; v < positions.length / 3; v += stride)
      openness.push(opennessAt(positions[v * 3]!, positions[v * 3 + 1]!));
    return Float32Array.from(openness);
  }),
});
export const listener = {
  onView: (update: ScanViewUpdate) => void views.push(update.kind),
  onProgress: ({ stage }: { stage: string }) => void stages.push(stage),
};

/** Builds the synthetic subject's anatomy, and fills the values above that it gives. For a `beforeAll`: it returns the cleanup. */
export async function buildSubject() {
  views.length = stages.length = 0;
  const scan = syntheticScan();
  codes = scan.codes;
  const { t1 } = scan;
  // White-matter hypointensities inside the left white matter, which the anatomy does not draw.
  codes[168 + GRID[0] * (128 + GRID[1] * 140)] = 77;
  norm = Uint8Array.from(t1, (value, n) => value && value + (n % 3));
  // aseg.mgz: the cortex without parcels, and a left thalamus 2 mm wider than aparc+aseg's.
  aseg = Uint16Array.from(codes, (code, at) => {
    const [i, j, k] = [at % GRID[0], ((at / GRID[0]) % GRID[1]) | 0, (at / GRID[0] / GRID[1]) | 0];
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
  const fitted = (atlas?: string) => (FSAVERAGE_ATLASES as (string | undefined)[]).includes(atlas);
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
  const build = await buildSubjectFiles(NAME, buffers, given, fsaverage, listener, true);
  opening = build.files;
  measures = await build.measure();
  files = new Map([...opening, ...measures]);
  // The next file in this worker would otherwise start on the stand-in workers.
  return () => void vi.unstubAllGlobals();
}
