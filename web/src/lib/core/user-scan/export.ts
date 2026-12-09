// The reader's scan as files other software opens: MindSnap's labels as a NIfTI volume and, where
// TopoFit fitted them, the white and pial surfaces, the thickness and each atlas as FreeSurfer files,
// in one ZIP archive with the Statistics sheet's measurements. Made from the anatomy's own files when
// asked for. A FreeSurfer subject's archive holds only what its folder lacks: the atlases read from
// fsaverage, as annotations, and the measurements.
import type { Region } from '../../types/index.ts';
import { annotationName, colourTable, writeAnnotation, writeVertexValues } from './annotation.ts';
import type { AtlasId } from './fsaverage/read.ts';
import { readGlb } from './glb.ts';
import { NIFTI_HEADER_BYTES, writeNiftiHeader } from './mgh.ts';
import { writeSurface, type SurfaceGrid } from './register/surface-file.ts';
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

/** The labels' path in the archive, as FreeSurfer lays a subject out. */
export const EXPORT_LABELS = 'mri/aparc+aseg.mindsnap.nii.gz';
/** The Statistics sheet's measurements in the archive. */
export const EXPORT_STATISTICS = 'stats/planum-statistics.csv';
const HEMI = { left: 'lh', right: 'rh' } as const;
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
  const values = new Int16Array(out.buffer, NIFTI_HEADER_BYTES);
  let at = 0;
  for (let k = 0; k < shape[2]; k++)
    for (let j = 0; j < shape[1]; j++) {
      const row = corner[0] + grid[0] * (corner[1] + j + grid[1] * (corner[2] + k));
      values.set(cropped.subarray(at, (at += shape[0])), row);
    }
  return new Uint8Array(await through(out, new CompressionStream('gzip')));
}

/** Each fitted surface as a FreeSurfer triangle file: the envelopes' world metres back in surface RAS mm. */
function surfaceFiles(envelopes: ReturnType<typeof readGlb>, grid: SurfaceGrid): ZipEntry[] {
  return envelopes.map(({ name, positions, index }) => {
    const [hemisphere, boundary] = name.split(':') as [keyof typeof HEMI, string];
    const vertices = new Float32Array(positions.length);
    // World is right, superior, posterior (manifest `from_surface_ras_mm`).
    for (let v = 0; v < positions.length; v += 3) {
      vertices[v] = positions[v]! * 1000;
      vertices[v + 1] = -positions[v + 2]! * 1000;
      vertices[v + 2] = positions[v + 1]! * 1000;
    }
    return {
      name: `surf/${HEMI[hemisphere]}.${boundary}`,
      bytes: writeSurface(vertices, index, grid),
    };
  });
}

/**
 * Per hemisphere, the thickness and, `withSulc`, the sulcal depth as FreeSurfer curvature files, and
 * each atlas as an annotation. The scan's per-vertex files hold the left hemisphere's vertices, then
 * the right's.
 */
function vertexFiles(
  envelopes: ReturnType<typeof readGlb>,
  atlases: readonly AtlasId[],
  file: (name: string) => ArrayBuffer,
  withSulc: boolean,
): { thickness: ZipEntry[]; sulc: ZipEntry[]; annotations: ZipEntry[] } {
  const sides = (['left', 'right'] as const).map((side) => {
    const pial = envelopes.find(({ name }) => name === `${side}:pial`);
    if (!pial) throw new Error(`The scan has no ${side} pial surface`);
    return { hemi: HEMI[side], vertices: pial.positions.length / 3, faces: pial.index.length / 3 };
  });
  const [left, right] = sides as [(typeof sides)[number], (typeof sides)[number]];
  const halves = <T extends Float32Array | Int16Array>(values: T, name: string) => {
    if (values.length !== left.vertices + right.vertices)
      throw new Error(`${name} does not hold a value per vertex`);
    return [values.subarray(0, left.vertices), values.subarray(left.vertices)] as [T, T];
  };
  const curvature = (name: string, source: string) => {
    const values = halves(new Float32Array(file(source)), source);
    return sides.map(({ hemi, faces }, s) => ({
      name: `surf/${hemi}.${name}`,
      bytes: writeVertexValues(values[s]!, faces),
    }));
  };
  return {
    thickness: curvature('thickness', VERTEX_THICKNESS_FILE),
    sulc: withSulc ? curvature('sulc', VERTEX_SULC_FILE) : [],
    annotations: atlases.flatMap((atlas) => {
      const name = vertexLabelsFile(atlas);
      const labels = halves(new Int16Array(file(name)), name);
      return sides.map(({ hemi }, s) => ({
        name: `label/${hemi}.${annotationName(atlas)}.annot`,
        bytes: writeAnnotation(labels[s]!, colourTable(atlas, hemi)),
      }));
    }),
  };
}

interface Contents {
  surfaces: readonly ZipEntry[];
  vertices: number;
  thickness: readonly ZipEntry[];
  /** The sulcal depth, measured with the registration. */
  sulc: readonly ZipEntry[];
  annotations: readonly ZipEntry[];
  /** Whether the atlases were carried from fsaverage; otherwise Desikan-Killiany is MindSnap's. */
  registered: boolean;
}

const names = (entries: readonly ZipEntry[]) => entries.map(({ name }) => name).join(', ');

/** The local day of an export, as ISO 8601 writes it. */
const day = (at: Date) =>
  [at.getFullYear(), at.getMonth() + 1, at.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

const MEASUREMENTS = [
  EXPORT_STATISTICS,
  '  The measurements of the Statistics sheet, one per row, with the name and the code each',
  "  region has in its atlas's own files.",
];

function readme(
  file: string,
  made: string,
  at: Date,
  { surfaces, vertices, thickness, sulc, annotations, registered }: Contents,
) {
  const lines = [
    'Planum, your scan',
    '',
    `Source file: ${file}`,
    `Made by: ${made}`,
    `Exported: ${day(at)}`,
    '',
    EXPORT_LABELS,
    "  MindSnap's labels in FreeSurfer's codes (FreeSurferColorLUT.txt): the aseg structures and the",
    "  Desikan-Killiany cortical parcels. FreeSurfer's conformed grid, 256 x 256 x 256 voxels of 1 mm",
    '  in LIA order. The sform places it on the scan, in scanner RAS.',
  ];
  if (surfaces.length) {
    lines.push(
      '',
      names(surfaces),
      `  TopoFit's white and pial surfaces as FreeSurfer triangle files, ${vertices} vertices each, in the`,
      '  surface RAS (tkregister) of that grid. Each file states where the grid lies in scanner RAS (c_ras).',
      '',
      names(thickness),
      '  The cortical thickness at each vertex, mm, as FreeSurfer curvature files: the mean of the distance',
      '  from the white surface to the pial surface and of the distance back. 0 where no parcel was found.',
      '',
      ...(sulc.length
        ? [
            names(sulc),
            "  FreeSurfer's sulcal depth at each vertex, mm, as FreeSurfer curvature files: how far the point",
            '  moved as mris_inflate inflated the white surface, positive in sulci, around a mean of 0 over',
            '  the vertices of the mesh that was inflated (the white surface remeshed to 0.75 mm edges).',
            '',
          ]
        : []),
      names(annotations),
      ...(registered
        ? [
            "  Each atlas at each vertex, as FreeSurfer annotations with fsaverage's colour tables. The atlases",
            "  were carried from fsaverage by FreeSurfer's registration of the surfaces.",
          ]
        : [
            "  MindSnap's Desikan-Killiany label at each vertex, as FreeSurfer annotations with aparc's colour",
            '  table. The archive holds the other atlases once the scan shows them.',
          ]),
    );
  }
  lines.push(
    '',
    ...MEASUREMENTS,
    '',
    'Measured in a browser by a research method. Not for diagnosis, treatment or any clinical decision.',
    'https://planumatlas.com/docs/features/your-scan.html',
    '',
  );
  return new TextEncoder().encode(lines.join('\n'));
}

/** What a FreeSurfer subject's archive holds, and where its files go. */
function subjectReadme(subject: string, made: string, at: Date, annotations: readonly ZipEntry[]) {
  return new TextEncoder().encode(
    [
      'Planum, your FreeSurfer subject',
      '',
      `Subject: ${subject}`,
      `Made by: ${made}`,
      `Exported: ${day(at)}`,
      '',
      names(annotations),
      "  Each atlas at each vertex of the subject's own surfaces, as FreeSurfer annotations with",
      "  fsaverage's colour tables. A vertex takes the label of its nearest fsaverage vertex on the",
      "  subject's sphere.reg. Copy the files into the subject's label folder to use them with",
      "  FreeSurfer. The subject's own files are not copied here.",
      '',
      ...MEASUREMENTS,
      '',
      'Read in a browser by a research method. Not for diagnosis, treatment or any clinical decision.',
      'https://planumatlas.com/docs/features/your-scan.html',
      '',
    ].join('\n'),
  );
}

/**
 * The archive of the open scan, from the anatomy's `files` (files.ts): the labels, where the cortex
 * was fitted its four surfaces, thickness and atlases, and a note of what each file is. Its entries lie in one folder named
 * after the scan, so that several scans' archives unpack side by side.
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
  const volumes = json<Volumes>('volumes.json');
  const statistics = json<ScanStatistics>(STATISTICS_FILE);
  const { anatomy, atlases, regions } = json<{
    anatomy: { reconstruction: string };
    atlases: { id: AtlasId }[];
    regions: Region[];
  }>('manifest.json');
  const measurements = {
    name: EXPORT_STATISTICS,
    bytes: new TextEncoder().encode(statisticsCsv(regions, statistics)),
  };
  const { reconstruction } = anatomy;
  const folder = `${scanStem(statistics.input.file)}-planum`;
  const archive = async (entries: readonly ZipEntry[]) => ({
    name: `${folder}.zip`,
    bytes: await zip(
      entries.map(({ name, bytes }) => ({ name: `${folder}/${name}`, bytes })),
      at,
    ),
  });
  if (statistics.cortex === 'subject') {
    const own = statistics.folder_atlases;
    if (!own) throw new Error('The subject does not record its folder’s annotations');
    const { annotations } = vertexFiles(
      readGlb(file('tissue-envelopes.glb')),
      atlases.map(({ id }) => id).filter((id) => !own.includes(id)),
      file,
      false,
    );
    return archive([
      {
        name: 'README.txt',
        bytes: subjectReadme(statistics.input.file, reconstruction, at, annotations),
      },
      ...annotations,
      measurements,
    ]);
  }

  const cropped = new Uint16Array(
    await through(new Uint8Array(file('aseg.volume')), new DecompressionStream('gzip')),
  );
  const half = volumes.segmentation.source_shape.map((n) => n / 2);
  const centre = volumes.grid_to_scanner_ras_mm
    .slice(0, 3)
    .map((row) => row[0]! * half[0]! + row[1]! * half[1]! + row[2]! * half[2]! + row[3]!) as Triple;
  // A cortex meshed from the labels follows the voxels and is no surface to hand on.
  const envelopes = statistics.cortex === 'fitted' ? readGlb(file('tissue-envelopes.glb')) : [];
  const surfaces = surfaceFiles(envelopes, { volume: `../${EXPORT_LABELS}`, centre });
  const vertices = (envelopes[0]?.positions.length ?? 0) / 3;
  const { thickness, sulc, annotations } = envelopes.length
    ? vertexFiles(
        envelopes,
        atlases.map(({ id }) => id),
        file,
        statistics.registration !== null,
      )
    : { thickness: [], sulc: [], annotations: [] };
  return archive([
    {
      name: 'README.txt',
      bytes: readme(statistics.input.file, reconstruction, at, {
        surfaces,
        vertices,
        thickness,
        sulc,
        annotations,
        registered: statistics.registration !== null,
      }),
    },
    { name: EXPORT_LABELS, bytes: await labelsNifti(cropped, volumes) },
    ...surfaces,
    ...thickness,
    ...sulc,
    ...annotations,
    measurements,
  ]);
}
