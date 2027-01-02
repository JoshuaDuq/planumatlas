// The reader's scan as a FreeSurfer subject folder other software reads and Planum opens again: the
// scan and its labels on the conformed grid, and where the cortex has surfaces (TopoFit's, or a
// subject folder's own) the white and pial surfaces, sphere.reg once registered, the thickness, the
// sulcal depth, each atlas as an annotation and the cortex as a label, with FreeSurfer's files the
// measures were read from and provenance.json, in one ZIP archive; a subject folder's adds the
// Statistics sheet's measurements, which of a T1 are estimates shown on screen alone. Made from the
// anatomy's own files when asked for.
import { sha256Hex } from '../assets/asset-cache.ts';
import { SCAN_TRACT_CATALOG, SCAN_TRACT_FILES } from '../diffusion/scan-catalog.ts';
import { en as statisticsEn } from '../i18n/areas/statistics.ts';
import { isoDay } from '../iso-day.ts';
import type { Region } from '../../types/index.ts';
import {
  annotationName,
  colourTable,
  writeAnnotation,
  writeLabel,
  writeVertexValues,
} from './annotation.ts';
import type { AtlasId } from './fsaverage/read.ts';
import { readGlb } from './glb.ts';
import { UNMEASURED_MM } from './lesion/cortex.ts';
import { isMgh, mghWithoutTags, NIFTI_HEADER_BYTES, writeNiftiHeader } from './mgh.ts';
import { LESION_CODES } from './mindsnap.ts';
import {
  freesurferFile,
  PROVENANCE_FILE,
  vertexSurfaceFile,
  type ScanProvenance,
} from './provenance.ts';
import { readSurface, writeSurface, type SurfaceGrid } from './register/surface-file.ts';
import { CEREBNET_FILE, SUBREGION_LEVEL } from './subregions.ts';
import type { CutLabel } from './anatomy.ts';
import {
  scanStem,
  STATISTICS_FILE,
  statisticsCsv,
  VERTEX_SULC_FILE,
  VERTEX_THICKNESS_FILE,
  vertexLabelsFile,
  type ScanStatistics,
} from './statistics.ts';
import { zip, type ZipEntry } from './zip.ts';
import { version } from '../../../../package.json';

/** A scan's labels in its archive, as FreeSurfer lays a subject out. */
export const EXPORT_LABELS = 'mri/aparc+aseg.mindsnap.nii.gz';
/** A FreeSurfer subject's labels in its archive: its own aparc+aseg. */
const SUBJECT_LABELS = 'mri/aparc+aseg.mgz';
/** The scan on the conformed grid, as the anatomy shows it; a subject's own orig.mgz. */
export const EXPORT_T1 = 'mri/orig.mgz';
/** The Statistics sheet's measurements in a subject folder's archive. */
export const EXPORT_STATISTICS = 'stats/planum-statistics.csv';
export const EXPORT_README = 'README.txt';
const HEMI = { left: 'lh', right: 'rh' } as const;
const SIDES = ['left', 'right'] as const;
// NIfTI-1 DT_INT16: FreeSurfer's codes reach 2035.
const INT16 = { nifti: 4, bytes: 2 };

type Triple = [number, number, number];

interface Volumes {
  /** The conformed grid's voxels to scanner RAS, mm. */
  grid_to_scanner_ras_mm: number[][];
  segmentation: { shape: Triple; crop_corner_voxel: Triple; source_shape: Triple };
}

const through = (bytes: Uint8Array, stream: CompressionStream | DecompressionStream) =>
  new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer();

/** The labels on the whole conformed grid: a gzipped NIfTI-1 of 16-bit integers, its sform the scanner's. */
async function labelsNifti(cropped: Uint16Array, volumes: Volumes): Promise<Uint8Array> {
  const { shape, crop_corner_voxel: corner, source_shape: grid } = volumes.segmentation;
  const out = new Uint8Array(NIFTI_HEADER_BYTES + INT16.bytes * grid[0] * grid[1] * grid[2]);
  writeNiftiHeader(out, grid, [1, 1, 1], INT16, volumes.grid_to_scanner_ras_mm);
  // NIFTI_INTENT_LABEL. A detached segmentation must not be read back as a T1.
  new DataView(out.buffer).setInt16(68, 1002, true);
  const values = new Int16Array(out.buffer, NIFTI_HEADER_BYTES);
  let at = 0;
  for (let k = 0; k < shape[2]; k++)
    for (let j = 0; j < shape[1]; j++) {
      const row = corner[0] + grid[0] * (corner[1] + j + grid[1] * (corner[2] + k));
      values.set(cropped.subarray(at, (at += shape[0])), row);
    }
  return new Uint8Array(await through(out, new CompressionStream('gzip')));
}

// FreeSurfer's MGH layout: a 284-byte big-endian header, the values with x fastest, then the scan
// parameters (TR, flip angle, TE, TI, field of view).
const MGH_HEADER_BYTES = 284;
const MGH_UCHAR = 0;

/**
 * The scan's bytes on the conformed grid as a gzipped MGH volume of unsigned bytes. Its header
 * states the grid as FreeSurfer does: each axis's voxel size and direction cosines, and where the
 * centre voxel (`shape / 2`) lies in scanner RAS (c_ras).
 */
async function origMgz(t1: Uint8Array, volumes: Volumes): Promise<Uint8Array> {
  const shape = volumes.segmentation.source_shape;
  const matrix = volumes.grid_to_scanner_ras_mm;
  if (t1.length !== shape[0] * shape[1] * shape[2]) throw new Error('The scan is not on its grid');
  const out = new Uint8Array(MGH_HEADER_BYTES + t1.length + 5 * 4);
  const view = new DataView(out.buffer);
  [1, ...shape, 1, MGH_UCHAR, 0].forEach((value, i) => view.setInt32(4 * i, value));
  view.setInt16(28, 1);
  const sizes = [0, 1, 2].map((axis) => Math.hypot(...[0, 1, 2].map((r) => matrix[r]![axis]!)));
  sizes.forEach((size, axis) => view.setFloat32(30 + 4 * axis, size));
  [0, 1, 2].forEach((axis) =>
    [0, 1, 2].forEach((r) =>
      view.setFloat32(42 + 12 * axis + 4 * r, matrix[r]![axis]! / sizes[axis]!),
    ),
  );
  matrix
    .slice(0, 3)
    .forEach((row, r) =>
      view.setFloat32(
        78 + 4 * r,
        row[0]! * (shape[0] / 2) + row[1]! * (shape[1] / 2) + row[2]! * (shape[2] / 2) + row[3]!,
      ),
    );
  out.set(t1, MGH_HEADER_BYTES);
  // TR, flip angle, TE and TI are not known; the field of view is the grid's.
  view.setFloat32(out.length - 4, shape[0] * sizes[0]!);
  return new Uint8Array(await through(out, new CompressionStream('gzip')));
}

/**
 * A gzipped NIfTI-1 volume without its header extensions: FreeSurfer's, in a SynthMorph warp, holds
 * the paths of the volumes it was made from. The header but its extension flag and offset, and the
 * values, are kept byte for byte, a slice at a time.
 */
async function niftiWithoutExtensions(gzipped: Uint8Array): Promise<Uint8Array> {
  const header = new Uint8Array(NIFTI_HEADER_BYTES);
  let at = 0;
  let offset = Infinity;
  const strip = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(chunk, out) {
      let rest = chunk;
      if (at < NIFTI_HEADER_BYTES) {
        const part = chunk.subarray(0, NIFTI_HEADER_BYTES - at);
        header.set(part, at);
        at += part.length;
        rest = chunk.subarray(part.length);
        if (at < NIFTI_HEADER_BYTES) return;
        const view = new DataView(header.buffer);
        const little = view.getInt32(0, true) === 348;
        if (!little && view.getInt32(0) !== 348) throw new Error('The warp is not a NIfTI-1 file');
        offset = view.getFloat32(108, little);
        view.setFloat32(108, NIFTI_HEADER_BYTES, little);
        header.fill(0, 348);
        out.enqueue(header);
      }
      const skip = Math.min(rest.length, Math.max(0, offset - at));
      at += rest.length;
      if (skip < rest.length) out.enqueue(rest.subarray(skip));
    },
  });
  return new Uint8Array(
    await new Response(
      new Blob([gzipped as BlobPart])
        .stream()
        .pipeThrough(new DecompressionStream('gzip'))
        .pipeThrough(strip)
        .pipeThrough(new CompressionStream('gzip')),
    ).arrayBuffer(),
  );
}

/**
 * A subject folder's file as its archive holds it, without the text FreeSurfer and FastSurfer write
 * of how, where and by whom it was made: an MGH volume's tags, a transform's comment lines, a
 * surface's creation line and tags (written again on the archive's grid), a NIfTI's extensions. Its
 * grid and values are kept byte for byte. Label files, curvature files and annotations hold no such
 * text, and are kept whole.
 */
async function withoutMaker(
  name: string,
  bytes: Uint8Array,
  grid: SurfaceGrid,
): Promise<Uint8Array> {
  if (isMgh(name)) return mghWithoutTags(bytes.slice().buffer);
  if (name.endsWith('.xfm'))
    return new TextEncoder().encode(
      new TextDecoder()
        .decode(bytes)
        .split('\n')
        .filter((line) => !line.startsWith('%'))
        .join('\n'),
    );
  if (name.endsWith('.nii.gz')) return niftiWithoutExtensions(bytes);
  if (name.endsWith('.orig.nofix')) {
    const { vertices, faces } = readSurface(bytes);
    return writeSurface(vertices, faces, grid);
  }
  return bytes;
}

/** The grid's centre in scanner RAS, which a surface file states as its c_ras. */
const centreOf = ({ grid_to_scanner_ras_mm: matrix, segmentation }: Volumes) =>
  matrix
    .slice(0, 3)
    .map(
      (row) =>
        row[0]! * (segmentation.source_shape[0] / 2) +
        row[1]! * (segmentation.source_shape[1] / 2) +
        row[2]! * (segmentation.source_shape[2] / 2) +
        row[3]!,
    ) as Triple;

interface Surfaces {
  white: ZipEntry[];
  pial: ZipEntry[];
  sphere: ZipEntry[];
  thickness: ZipEntry[];
  sulc: ZipEntry[];
  annotations: ZipEntry[];
  cortex: ZipEntry[];
  vertices: number;
}

/**
 * Per hemisphere, each surface as a FreeSurfer triangle file, in the surface RAS millimetres the
 * anatomy was built from, the thickness as a curvature file, each atlas as an annotation, and the
 * cortex as a label: the vertices whose Desikan-Killiany region is cortical. A cortex `registered`
 * to fsaverage, by the scan's registration or the subject's recon-all, adds its sphere.reg and its
 * sulcal depth. The scan's per-vertex files hold the left hemisphere's vertices, then the right's.
 */
function surfaceFiles(
  file: (name: string) => ArrayBuffer,
  atlases: readonly AtlasId[],
  regions: readonly Region[],
  grid: SurfaceGrid,
  registered: boolean,
): Surfaces {
  const envelopes = readGlb(file('tissue-envelopes.glb'));
  const sides = SIDES.map((side) => {
    const pial = envelopes.find(({ name }) => name === `${side}:pial`);
    if (!pial) throw new Error(`The scan has no ${side} pial surface`);
    return { side, hemi: HEMI[side], vertices: pial.positions.length / 3, faces: pial.index };
  });
  const [left, right] = sides as [(typeof sides)[number], (typeof sides)[number]];
  const halves = <T extends Float32Array | Int16Array>(values: T, name: string, per = 1) => {
    if (values.length !== per * (left.vertices + right.vertices))
      throw new Error(`${name} does not hold a value per vertex`);
    return [values.subarray(0, per * left.vertices), values.subarray(per * left.vertices)] as [
      T,
      T,
    ];
  };
  const positions = (surface: 'white' | 'pial' | 'sphere') =>
    halves(new Float32Array(file(vertexSurfaceFile(surface))), vertexSurfaceFile(surface), 3);
  const surface = (surface: 'white' | 'pial' | 'sphere', name: string) => {
    const vertices = positions(surface);
    return sides.map(({ hemi, faces }, s) => ({
      name: `surf/${hemi}.${name}`,
      bytes: writeSurface(vertices[s]!, faces, grid),
    }));
  };
  const curvature = (name: string, source: string) => {
    const values = halves(new Float32Array(file(source)), source);
    return sides.map(({ hemi, faces }, s) => ({
      name: `surf/${hemi}.${name}`,
      bytes: writeVertexValues(values[s]!, faces.length / 3),
    }));
  };
  const labels = (atlas: AtlasId) => halves(new Int16Array(file(vertexLabelsFile(atlas))), atlas);
  const white = positions('white');
  const desikan = labels('desikan');
  // Both sides' Desikan-Killiany regions share their codes.
  const cortical = new Set(
    regions
      .filter((r) => r.atlas === 'desikan' && r.kind === 'cortex')
      .map((r) => r.source_label_id),
  );
  return {
    white: surface('white', 'white'),
    pial: surface('pial', 'pial'),
    sphere: registered ? surface('sphere', 'sphere.reg') : [],
    thickness: curvature('thickness', VERTEX_THICKNESS_FILE),
    sulc: registered ? curvature('sulc', VERTEX_SULC_FILE) : [],
    annotations: atlases.flatMap((atlas) => {
      const values = labels(atlas);
      return sides.map(({ hemi }, s) => ({
        name: `label/${hemi}.${annotationName(atlas)}.annot`,
        bytes: writeAnnotation(values[s]!, colourTable(atlas, hemi)),
      }));
    }),
    cortex: sides.map(({ hemi }, s) => {
      const vertices = [...desikan[s]!.keys()].filter((v) => cortical.has(desikan[s]![v]!));
      return { name: `label/${hemi}.cortex.label`, bytes: writeLabel(vertices, white[s]!) };
    }),
    vertices: left.vertices,
  };
}

const names = (entries: readonly ZipEntry[]) => entries.map(({ name }) => name).join(', ');

/** `text` in lines of at most 100 characters, broken at ordinary spaces. */
const wrapped = (text: string) => text.match(/.{1,100}(?: |$)/g)!.map((line) => line.trimEnd());

/** The outlined lesion in the labels and the surfaces. */
const lesionNote = ({ from, file, filled }: NonNullable<ScanStatistics['lesion']>) => [
  `  The lesion is ${LESION_CODES.left} (Left-Lesion) and ${LESION_CODES.right} (Right-Lesion). ${from === 'file' ? `Its outline is the mask file ${file}.` : 'SynthStroke suggested its outline, which was accepted.'}`,
  ...(filled
    ? [
        '  The labels around it, and any surfaces, were made on the scan with the lesion filled with the',
        `  other hemisphere’s mirrored tissue. ${EXPORT_T1} shows the scan unfilled.`,
      ]
    : ['  It was not filled: its mirror image lies partly in the lesion.']),
];

/** What each file of the archive is. */
function readme(
  statistics: ScanStatistics,
  made: string,
  at: Date,
  labels: string,
  surfaces: Surfaces | null,
  folderAtlases: readonly AtlasId[],
  lobules: boolean,
  carried: readonly ZipEntry[],
  tracts: boolean,
) {
  const subject = statistics.cortex === 'subject';
  const registered = subject || statistics.registration !== null;
  const maskFile =
    statistics.lesion?.from === 'file'
      ? 'the lesion’s mask file, here and in provenance.json; '
      : '';
  const tractSegFolder = tracts
    ? `the TractSeg folder, in ${SCAN_TRACT_FILES}provenance.json; `
    : '';
  const lines = [
    subject ? 'Planum, your FreeSurfer subject' : 'Planum, your scan',
    '',
    `${subject ? 'Subject' : 'Source file'}: ${statistics.input.file}`,
    `Made by: ${made}`,
    `Exported: ${isoDay(at)}`,
    '',
    surfaces
      ? 'The folder is laid out as a FreeSurfer subject: in SUBJECTS_DIR, FreeSurfer’s tools read it as one.'
      : 'The cortex was meshed from the labels, and the archive holds no surfaces.',
    'Planum opens it again from Open your scan, as this ZIP archive or as the folder.',
    '',
    PROVENANCE_FILE,
    '  How the scan was made, for a program to read: the Planum and the commit that built it, each step',
    '  with its tool, version and the SHA-256 of its weights, the grid and how the scan was resampled',
    '  onto it, where each atlas’s labels come from, the time each stage took, the registration’s',
    '  checks, the Statistics sheet’s cautions and the browser.',
    `  exported.sha256 lists the SHA-256 checksums of the files in mri, surf and label${tracts ? ', and of the tracts' : ''}.`,
    '',
    EXPORT_T1,
    ...(subject
      ? ['  The subject’s orig.mgz: its grid and voxels as the folder holds them.']
      : [
          '  The scan on FreeSurfer’s conformed grid, 256 x 256 x 256 voxels of 1 mm in LIA order, as Planum',
          '  shows it: bytes in proportion to the signal, the median of the cerebral white matter at 144 and',
          '  brighter voxels at 255. The header places the grid on the scan, in scanner RAS.',
        ]),
    '',
    labels,
    ...(subject
      ? ['  The subject’s aparc+aseg: its grid and labels as the folder holds them.']
      : [
          "  MindSnap's labels in FreeSurfer's codes (FreeSurferColorLUT.txt): the aseg structures and the",
          '  Desikan-Killiany cortical parcels, on the same grid. The sform places it on the scan.',
          ...(statistics.lesion ? lesionNote(statistics.lesion) : []),
        ]),
  ];
  if (lobules)
    lines.push(
      '',
      CEREBNET_FILE,
      subject
        ? '  The cerebellar lobules of the subject folder’s file of the same name, as FastSurfer’s CerebNet'
        : "  The cerebellar lobules FastSurfer's CerebNet labelled on this scan, run in the browser after",
      subject
        ? '  wrote them: FreeSurfer’s codes (FreeSurferColorLUT.txt) on the same grid.'
        : "  MindSnap: FreeSurfer's codes (FreeSurferColorLUT.txt) on the same grid, as FastSurfer writes them.",
    );
  if (surfaces) {
    lines.push(
      '',
      names([...surfaces.white, ...surfaces.pial]),
      subject
        ? '  The subject’s white and pial surfaces as its folder holds them, in the surface RAS (tkregister)'
        : `  TopoFit's white and pial surfaces as FreeSurfer triangle files, ${surfaces.vertices} vertices each, in the`,
      subject
        ? '  of that grid. Each file states where the grid lies in scanner RAS (c_ras).'
        : '  surface RAS (tkregister) of that grid. Each file states where the grid lies in scanner RAS (c_ras).',
    );
    if (surfaces.sphere.length)
      lines.push(
        '',
        names(surfaces.sphere),
        subject
          ? '  The subject’s sphere.reg: each white-surface vertex on the sphere recon-all registered to'
          : '  Each white-surface vertex on the sphere FreeSurfer 8.2’s mris_register aligned with its',
        subject
          ? '  fsaverage. mri_surf2surf and mris_apply_reg map values between the subject and fsaverage.'
          : '  folding atlas, as recon-all registers a subject to fsaverage. mri_surf2surf and mris_apply_reg',
        ...(subject ? [] : ['  map values between this scan and fsaverage through it.']),
      );
    lines.push(
      '',
      names(surfaces.thickness),
      subject
        ? '  The cortical thickness at each vertex, mm, as recon-all measured it.'
        : '  The cortical thickness at each vertex, mm, as FreeSurfer curvature files: the mean of the distance',
      ...(subject
        ? []
        : [
            '  from the white surface to the pial surface and of the distance back. 0 where no parcel was found.',
            ...(statistics.lesion
              ? [`  0 also in the lesion and within ${UNMEASURED_MM} mm of it.`]
              : []),
          ]),
    );
    if (surfaces.sulc.length)
      lines.push(
        '',
        names(surfaces.sulc),
        ...(subject
          ? ['  The sulcal depth at each vertex, mm, as recon-all measured it.']
          : [
              "  FreeSurfer's sulcal depth at each vertex, mm, as FreeSurfer curvature files: how far the point",
              '  moved as mris_inflate inflated the white surface, positive in sulci, around a mean of 0 over',
              '  the vertices of the mesh that was inflated (the white surface remeshed to 0.75 mm edges).',
            ]),
      );
    lines.push(
      '',
      names(surfaces.annotations),
      ...(subject
        ? [
            '  Each atlas at each vertex, as FreeSurfer annotations.',
            `  ${folderAtlases.map((atlas) => annotationName(atlas)).join(' and ')} ${folderAtlases.length > 1 ? 'are' : 'is'} the folder’s own, as it holds ${folderAtlases.length > 1 ? 'them' : 'it'}. The others were`,
            '  read from fsaverage, a vertex taking the label of its nearest fsaverage vertex on sphere.reg,',
            "  with fsaverage's colour tables.",
          ]
        : registered
          ? [
              "  Each atlas at each vertex, as FreeSurfer annotations with fsaverage's colour tables. The atlases",
              "  were carried from fsaverage by FreeSurfer's registration of the surfaces.",
            ]
          : [
              "  MindSnap's Desikan-Killiany label at each vertex, as FreeSurfer annotations with aparc's colour",
              '  table. The archive holds the other atlases once the scan shows them.',
            ]),
    );
    if (surfaces.cortex.length)
      lines.push(
        '',
        names(surfaces.cortex),
        ...(subject
          ? ['  The subject’s cortex labels, as the folder holds them.']
          : [
              '  The cortex as FreeSurfer label files: the vertices whose Desikan-Killiany label is a cortical',
              `  region, at their white-surface position. The medial wall${statistics.lesion ? ' and the lesion are' : ' is'} left out.`,
            ]),
      );
  }
  if (carried.length)
    lines.push(
      '',
      names(carried),
      ...(subject
        ? [
            '  The subject folder’s own files: Planum reads the intracranial volume, the structure volumes',
            '  corrected for partial volume, the quality measures and MNI152NLin2009cAsym from them.',
          ]
        : [
            '  The grey–white contrast at each vertex, percent, as FreeSurfer’s pctsurfcon defines it, read on',
            '  the scan as given: the Statistics sheet gives each Desikan-Killiany region’s mean and SD.',
          ]),
    );
  if (subject)
    lines.push(
      '',
      EXPORT_STATISTICS,
      '  The measurements of the Statistics sheet, one per row, with the name and the code each',
      "  region has in its atlas's own files.",
    );
  if (tracts)
    lines.push(
      '',
      `${SCAN_TRACT_FILES}*.trk`,
      '  The tracts of the TractSeg folder added to the scan, one TrackVis file per bundle, in the',
      `  scanner millimetres of ${EXPORT_T1}: moved by one rigid fit of the folder's bundle masks to the`,
      "  scan's white-matter labels, trimmed where they left the brain and resampled to 0.5 mm steps.",
      `${SCAN_TRACT_FILES}provenance.json and ${SCAN_TRACT_FILES}surface-space.json`,
      "  The fit's matrix and mean distance, each bundle's source file, SHA-256, streamline count and",
      '  share in white matter, and the scanner-to-surface transform. The first names the TractSeg folder.',
      '  Planum does not read the tracts back from an archive: add the TractSeg folder to the scan again.',
    );
  lines.push(
    '',
    ...wrapped(
      subject
        ? 'Of the folder’s files, the archive leaves out what FreeSurfer writes of how, where and by whom each was made: a volume’s command lines and paths, a transform’s comments, a surface’s creation line and the FreeSurfer extension of the SynthMorph warp. Their grids and values are the folder’s. ' +
            `What still names something: the subject, here, in provenance.json and in each row of the CSV; ${tractSegFolder}the browser and its GPU adapter, in provenance.json; an annotation’s colour table, the file FreeSurfer read it from; and a label file’s first line, the subject where FreeSurfer wrote one.`
        : `What names something: the source file, here and in provenance.json; ${maskFile}${tractSegFolder}and the browser and its GPU adapter, in provenance.json.`,
    ),
    '',
    `${subject ? 'Read' : 'Estimated'} in a browser by a research method. Not for diagnosis, treatment or any clinical decision.`,
    ...(subject ? [] : [...wrapped(statisticsEn.unoutlined), ...wrapped(statisticsEn.asymmetry)]),
    'https://planumatlas.com/docs/features/your-scan.html',
    '',
  );
  return new TextEncoder().encode(lines.join('\n'));
}

/**
 * The archive of the open scan, from the anatomy's `files` (files.ts). Its entries lie in one folder
 * named after the scan, so that several scans' archives unpack side by side.
 */
export async function scanExport(
  files: ReadonlyMap<string, ArrayBuffer>,
  at: Date,
): Promise<{ name: string; bytes: Uint8Array }> {
  const file = (name: string) => {
    const bytes = files.get(name);
    if (!bytes) throw new Error(`The scan has no file ${name}`);
    return bytes;
  };
  const json = <T>(name: string) => JSON.parse(new TextDecoder().decode(file(name))) as T;
  const gunzip = (name: string) =>
    through(new Uint8Array(file(name)), new DecompressionStream('gzip'));
  const volumes = json<Volumes>('volumes.json');
  const statistics = json<ScanStatistics>(STATISTICS_FILE);
  const provenance = json<ScanProvenance>(PROVENANCE_FILE);
  const { anatomy, atlases, regions } = json<{
    anatomy: { reconstruction: string };
    atlases: { id: AtlasId }[];
    regions: Region[];
  }>('manifest.json');
  const subject = statistics.cortex === 'subject';
  const labels = subject ? SUBJECT_LABELS : EXPORT_LABELS;
  const grid = { volume: `../${EXPORT_T1}`, centre: centreOf(volumes) };
  // FreeSurfer's files the measures were read from, by their paths; a subject's scan, labels,
  // cortex labels and own annotations among them.
  const prefix = freesurferFile('');
  const freesurfer = await Promise.all(
    [...files.keys()]
      .filter((name) => name.startsWith(prefix))
      .map((name) => name.slice(prefix.length))
      .sort()
      .map(async (name) => ({
        name,
        bytes: await withoutMaker(name, new Uint8Array(file(freesurferFile(name))), grid),
      })),
  );
  const own = (name: string) => freesurfer.find((entry) => entry.name === name);
  // A cortex meshed from the labels follows the voxels and is no surface to hand on.
  const built =
    statistics.cortex === 'fitted' || subject
      ? surfaceFiles(
          file,
          atlases.map(({ id }) => id),
          regions,
          grid,
          subject || statistics.registration !== null,
        )
      : null;
  // A subject's cortex labels and own annotations are the folder's files, where it holds them: its
  // MeanThickness is read over the labels and the Desikan-Killiany annotation (subject.ts).
  const surfaces =
    built && subject
      ? {
          ...built,
          annotations: built.annotations.map((entry) => own(entry.name) ?? entry),
          cortex: built.cortex.flatMap(({ name }) => own(name) ?? []),
        }
      : built;
  const scan = async () => {
    const [cropped, t1] = await Promise.all([gunzip('aseg.volume'), gunzip('mri.volume')]);
    return [
      { name: EXPORT_T1, bytes: await origMgz(new Uint8Array(t1), volumes) },
      { name: EXPORT_LABELS, bytes: await labelsNifti(new Uint16Array(cropped), volumes) },
    ];
  };
  const volumeEntries = subject
    ? [EXPORT_T1, SUBJECT_LABELS].map((name) => {
        const entry = own(name);
        if (!entry) throw new Error(`The scan has no file ${freesurferFile(name)}`);
        return entry;
      })
    : await scan();
  const carried = freesurfer.filter(
    (entry) =>
      !volumeEntries.includes(entry) &&
      !surfaces?.cortex.includes(entry) &&
      !surfaces?.annotations.includes(entry),
  );
  // The lobules' cut holds their labels where they lie, on the segmentation's crop (files.ts).
  const lobules = json<{ atlases: Record<string, { file: string; labels: CutLabel[] }> }>(
    'tissue-labels.json',
  ).atlases[SUBREGION_LEVEL];
  const lobuleCodes =
    lobules &&
    Uint16Array.from(new Uint16Array(await gunzip(lobules.file)), (index) =>
      lobules.labels[index]!.region_id?.startsWith(`${SUBREGION_LEVEL}:`)
        ? lobules.labels[index]!.source_label_id
        : 0,
    );
  // The tracts placed from a TractSeg folder, as the scan holds them, with how they were placed.
  const tracts: ZipEntry[] = [...files.keys()]
    .filter((name) => name.startsWith(SCAN_TRACT_FILES) && name !== SCAN_TRACT_CATALOG)
    .sort()
    .map((name) => ({ name, bytes: new Uint8Array(file(name)) }));
  const folder = `${scanStem(statistics.input.file)}-planum`;
  const inputs: ZipEntry[] = [
    ...volumeEntries,
    ...(lobuleCodes
      ? [{ name: CEREBNET_FILE, bytes: await labelsNifti(lobuleCodes, volumes) }]
      : []),
    ...(surfaces
      ? [
          ...surfaces.white,
          ...surfaces.pial,
          ...surfaces.sphere,
          ...surfaces.thickness,
          ...surfaces.sulc,
          ...surfaces.annotations,
          ...surfaces.cortex,
        ]
      : []),
    ...carried,
    ...tracts,
  ];
  // Hash the actual exported bytes, after stripping identifying headers and before ZIP compression.
  const sha256: Record<string, string> = {};
  for (const { name, bytes } of inputs)
    sha256[name] = await sha256Hex(bytes as Uint8Array<ArrayBuffer>);
  const entries: ZipEntry[] = [
    {
      name: EXPORT_README,
      bytes: readme(
        statistics,
        anatomy.reconstruction,
        at,
        labels,
        surfaces,
        (statistics.folder_atlases ?? []) as AtlasId[],
        Boolean(lobules),
        carried,
        tracts.length > 0,
      ),
    },
    {
      name: PROVENANCE_FILE,
      bytes: new TextEncoder().encode(
        `${JSON.stringify({ ...provenance, exported: { date: isoDay(at), planum: version, sha256 } }, null, 2)}\n`,
      ),
    },
    ...inputs,
    // A T1's figures are estimates, and its archive holds no table of them.
    ...(subject
      ? [
          {
            name: EXPORT_STATISTICS,
            bytes: new TextEncoder().encode(statisticsCsv(regions, statistics)),
          },
        ]
      : []),
  ];
  return {
    name: `${folder}.zip`,
    bytes: await zip(
      entries.map(({ name, bytes }) => ({ name: `${folder}/${name}`, bytes })),
      at,
    ),
  };
}
