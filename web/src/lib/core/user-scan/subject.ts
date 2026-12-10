// A finished FreeSurfer subject folder as the reader's anatomy: recon-all's own labels, surfaces,
// thickness and annotations, read as they are, and fsaverage's other atlases through the subject's
// sphere.reg. Nothing is segmented, fitted or registered here, so no FreeSurfer code runs.
import { readNifti, type NiftiImage } from '../user-map/nifti.ts';
import type { Region } from '../../types/index.ts';
import { GRID, shadedAnatomy, type AtlasLayers } from './anatomy.ts';
import { occlusionOf } from './occlusion.ts';
import { QUALITY_PATHS, readVertexMgh, subjectQuality, type QualityFiles } from './quality.ts';
import { colourTable, OWN_ANNOTATIONS, readAnnotation, readVertexValues } from './annotation.ts';
import { toBytes } from './conform.ts';
import { scanFiles } from './files.ts';
import { readLayers, type AtlasId, type Fsaverage } from './fsaverage/read.ts';
import { mghToNifti } from './mgh.ts';
import { ASEG_LABELS, DESIKAN_LABELS, isCortex } from './mindsnap.ts';
import { templateSpace, WARP_FILE } from './mni.ts';
import { readSurface } from './register/surface-file.ts';
import {
  isConformed,
  scanInput,
  surfaceAreas,
  whiteToCortex,
  type BuildListener,
  type ScanCompanions,
} from './scan.ts';
import { ScanError } from './scan-error.ts';
import type { Hemisphere } from './topofit/preprocess.ts';
import type { TopoFitSurfaces } from './topofit/surfaces.ts';
import { brainCentre, labelPlanes, surfaceOutlines } from './view.ts';
import { brainVolumes, estimatedTiv, mniX, readTalairach } from './volumes.ts';

const HEMISPHERES: readonly Hemisphere[] = ['lh', 'rh'];
const SIDE = { lh: 'left', rh: 'right' } as const;

/** The file that marks a subject's folder. */
const MARK = 'surf/lh.white';

type HemisphereFile =
  'white' | 'pial' | 'sphere' | 'thickness' | 'sulc' | keyof typeof OWN_ANNOTATIONS;

/** Where recon-all writes what is read of one hemisphere. */
const hemisphereFiles = (hemi: Hemisphere): Record<HemisphereFile, string> => ({
  white: `surf/${hemi}.white`,
  pial: `surf/${hemi}.pial`,
  sphere: `surf/${hemi}.sphere.reg`,
  thickness: `surf/${hemi}.thickness`,
  sulc: `surf/${hemi}.sulc`,
  desikan: `label/${hemi}.${OWN_ANNOTATIONS.desikan}.annot`,
  destrieux: `label/${hemi}.${OWN_ANNOTATIONS.destrieux}.annot`,
});
const LABELS = 'mri/aparc+aseg.mgz';
const T1 = 'mri/orig.mgz';
// What FastSurfer, run without --fsaparc, links aparc+aseg.mgz and ?h.aparc.annot to: its DKT labels
// under Desikan-Killiany's names and codes.
const MAPPED_LABELS = 'mri/aparc.DKTatlas+aseg.mapped.mgz';
const mappedAnnotation = (hemi: Hemisphere) => `label/${hemi}.aparc.DKTatlas.mapped.annot`;

/** One subject's folder among the files a reader gave: its name, and its files by their path in it. */
export interface Subject {
  name: string;
  files: Map<string, File>;
}

const pathOf = (file: File): string =>
  file.webkitRelativePath ||
  (file as File & { _webkitRelativePath?: string })._webkitRelativePath ||
  file.name;

/** FreeSurfer's average subjects, which a SUBJECTS_DIR and fMRIPrep's output hold beside the subject. */
const AVERAGE = /^fsaverage(\d|_sym)?$/;
const named = (root: string): string => root.split('/').at(-2) ?? '';

/**
 * The FreeSurfer subject among `files`, the folder that holds `surf/lh.white`; null where none does.
 * An average subject beside others is left out. A folder of several subjects is refused
 * (`subjects`): one is opened at a time.
 */
export function subjectFolder(files: readonly File[]): Subject | null {
  const paths = files.map(pathOf);
  const all = paths
    .filter((path) => path === MARK || path.endsWith(`/${MARK}`))
    .map((path) => path.slice(0, -MARK.length));
  if (!all.length) return null;
  const own = all.filter((root) => !AVERAGE.test(named(root)));
  const roots = own.length ? own : all;
  if (roots.length > 1) throw new ScanError('subjects');
  const root = roots[0]!;
  return {
    name: named(root),
    files: new Map(
      files.flatMap((file, n) =>
        paths[n]!.startsWith(root) ? [[paths[n]!.slice(root.length), file] as const] : [],
      ),
    ),
  };
}

type HemisphereBuffers = Record<Exclude<HemisphereFile, 'destrieux'>, ArrayBuffer> & {
  /** Absent from a folder FastSurfer wrote without --fsaparc: Destrieux is then fsaverage's. */
  destrieux?: ArrayBuffer;
};

/** What is read of a subject, as its files' bytes. */
export interface SubjectBuffers {
  labels: ArrayBuffer;
  t1: ArrayBuffer;
  hemispheres: Record<Hemisphere, HemisphereBuffers>;
  /** The Desikan-Killiany annotation is the one FastSurfer mapped from its DKT labels. */
  desikanMapped: boolean;
  /** recon-all's affine to MNI305 (mri/transforms/talairach.xfm), where the folder holds it. */
  talairach?: string;
  /** FreeSurfer 8.2's SynthMorph warp to MNI152NLin2009cAsym (mni.ts `WARP_FILE`), where the folder holds it. */
  warp?: ArrayBuffer;
  /** The files of the quality measures the folder holds, by their path in it (quality.ts). */
  quality: Record<string, ArrayBuffer>;
}

const sameBytes = (a: ArrayBuffer, b: ArrayBuffer) => {
  if (a.byteLength !== b.byteLength) return false;
  const [x, y] = [new Uint8Array(a), new Uint8Array(b)];
  return x.every((byte, n) => byte === y[n]);
};

/**
 * The bytes of every file the anatomy is read from. A folder without one is refused, the file named
 * (`subjectFile`): recon-all writes them all by the time it ends. FastSurfer writes the Destrieux
 * annotations only with --fsaparc, so a folder may hold neither.
 */
export async function readSubjectFiles({ files }: Subject): Promise<SubjectBuffers> {
  const read = (path: string, linked: readonly string[] = []) => {
    const file = [path, ...linked].map((at) => files.get(at)).find(Boolean);
    if (!file) throw new ScanError('subjectFile', { file: path });
    return file.arrayBuffer();
  };
  const withDestrieux = HEMISPHERES.some((hemi) => files.has(hemisphereFiles(hemi).destrieux));
  // What a file is read from where a link to it was not followed.
  const linked = (hemi: Hemisphere): Partial<Record<HemisphereFile, string[]>> => ({
    // FreeSurfer 7 and later link the pial surface to the one a T2 or FLAIR refined (-T2pial,
    // -FLAIRpial), and otherwise to the one placed on the T1.
    pial: ['T2', 'FLAIR', 'T1'].map((image) => `${hemisphereFiles(hemi).pial}.${image}`),
    desikan: [mappedAnnotation(hemi)],
  });
  const hemisphere = async (hemi: Hemisphere) => {
    const paths = hemisphereFiles(hemi);
    const entries = await Promise.all(
      (Object.keys(paths) as HemisphereFile[])
        .filter((key) => key !== 'destrieux' || withDestrieux)
        .map(async (key) => [key, await read(paths[key], linked(hemi)[key])] as const),
    );
    const mapped = await files.get(mappedAnnotation(hemi))?.arrayBuffer();
    return { read: Object.fromEntries(entries) as HemisphereBuffers, mapped };
  };
  const [labels, t1, lh, rh, talairach, warp, quality] = await Promise.all([
    read(LABELS, [MAPPED_LABELS]),
    read(T1),
    hemisphere('lh'),
    hemisphere('rh'),
    readTalairachFile(files),
    files.get(WARP_FILE)?.arrayBuffer(),
    readQualityFiles(files),
  ]);
  return {
    labels,
    t1,
    hemispheres: { lh: lh.read, rh: rh.read },
    desikanMapped: [lh, rh].every(
      ({ read, mapped }) => mapped !== undefined && sameBytes(read.desikan, mapped),
    ),
    ...(talairach !== undefined && { talairach }),
    ...(warp !== undefined && { warp }),
    quality,
  };
}

const QUALITY_FILES = [
  ...HEMISPHERES.flatMap((hemi) =>
    [QUALITY_PATHS.contrast, QUALITY_PATHS.nofix, QUALITY_PATHS.defects].map((path) => path(hemi)),
  ),
  QUALITY_PATHS.norm,
];

/** The bytes of each file of the quality measures that the folder holds. */
const readQualityFiles = async (files: Subject['files']): Promise<Record<string, ArrayBuffer>> =>
  Object.fromEntries(
    (
      await Promise.all(
        QUALITY_FILES.map(async (path) => [path, await files.get(path)?.arrayBuffer()] as const),
      )
    ).filter((entry): entry is readonly [string, ArrayBuffer] => entry[1] !== undefined),
  );

/** The text of the folder's talairach.xfm, which sides its hypointensities and gives its eTIV. */
const readTalairachFile = (files: Subject['files']): Promise<string> | undefined =>
  files.get('mri/transforms/talairach.xfm')?.text();

export const subjectBuffers = ({
  labels,
  t1,
  hemispheres,
  warp,
  quality,
}: SubjectBuffers): ArrayBuffer[] => [
  labels,
  t1,
  ...HEMISPHERES.flatMap((hemi) => Object.values(hemispheres[hemi])),
  ...(warp ? [warp] : []),
  ...Object.values(quality),
];

/**
 * aparc+aseg's codes the anatomy draws or reads (the aseg structures, white matter, CSF and the
 * Desikan-Killiany cortex); every other code, such as white-matter hypointensities, reads 0.
 */
export function subjectCodes(values: Float32Array): Uint16Array {
  return Uint16Array.from(values, (code) =>
    ASEG_LABELS.has(code) || (isCortex(code) && DESIKAN_LABELS.has(code % 1000)) ? code : 0,
  );
}

/**
 * An annotation's label at each vertex as the default anatomy's `source_label_id`. A vertex without
 * a value, or named as fsaverage's table names a part that is no region (the medial wall), reads -1.
 */
export function annotationLabels(
  bytes: Uint8Array,
  atlas: AtlasId,
  hemi: Hemisphere,
  regions: readonly Region[],
): Int16Array {
  const { values, names } = readAnnotation(bytes);
  const ids = new Map(
    regions
      .filter((region) => region.atlas === atlas && region.hemisphere === SIDE[hemi])
      .map((region) => [region.source_name!, region.source_label_id!]),
  );
  const known = new Set(colourTable(atlas, hemi).map(({ name }) => name));
  const labelOf = new Map<number, number>([[0, -1]]);
  return Int16Array.from(values, (value) => {
    let label = labelOf.get(value);
    if (label === undefined) {
      const name = names.get(value);
      if (name === undefined) throw new Error(`A vertex is coloured ${value}, which no entry is`);
      if (!known.has(name)) throw new Error(`${name} is no entry of fsaverage’s ${atlas} table`);
      labelOf.set(value, (label = ids.get(name) ?? -1));
    }
    return label;
  });
}

/** The atlases a subject's folder gives as its own annotations. */
const folderAtlases = ({ hemispheres }: SubjectBuffers) =>
  (Object.keys(OWN_ANNOTATIONS) as (keyof typeof OWN_ANNOTATIONS)[]).filter(
    (atlas) => hemispheres.lh[atlas] !== undefined,
  );

/** Both hemispheres' surfaces with FreeSurfer's thickness, each atlas's labels and the bytes of fsaverage's maps. */
function readHemispheres(
  buffers: SubjectBuffers,
  fsaverage: Fsaverage,
  regions: readonly Region[],
): { surfaces: TopoFitSurfaces } & Pick<AtlasLayers, 'labels' | 'language' | 'body'> {
  const read = (hemi: Hemisphere) => {
    const files = buffers.hemispheres[hemi];
    const bytes = (key: HemisphereFile) => new Uint8Array(files[key]!);
    const [white, pial, sphere] = (['white', 'pial', 'sphere'] as const).map((key) =>
      readSurface(bytes(key)),
    ) as [
      ReturnType<typeof readSurface>,
      ReturnType<typeof readSurface>,
      ReturnType<typeof readSurface>,
    ];
    const thickness = readVertexValues(bytes('thickness'));
    const sulc = readVertexValues(bytes('sulc'));
    const own = Object.fromEntries(
      folderAtlases(buffers).map((atlas) => [
        atlas,
        annotationLabels(bytes(atlas), atlas, hemi, regions),
      ]),
    ) as Partial<Record<keyof typeof OWN_ANNOTATIONS, Int16Array>>;
    const count = white.vertices.length / 3;
    // Every file describes the same vertices, and both surfaces the same triangles.
    if (
      [pial.vertices.length / 3, sphere.vertices.length / 3, thickness.length, sulc.length].some(
        (other) => other !== count,
      ) ||
      Object.values(own).some((labels) => labels.length !== count) ||
      pial.faces.length !== white.faces.length ||
      pial.faces.some((vertex, n) => vertex !== white.faces[n])
    ) {
      throw new Error(`${hemi}: the surfaces, thickness and annotations differ in their vertices`);
    }
    const carried = readLayers(fsaverage, hemi, sphere.vertices);
    return {
      surfaces: { white: white.vertices, pial: pial.vertices, faces: white.faces, thickness, sulc },
      labels: { ...carried.labels, ...own },
      language: carried.language,
      body: carried.body,
    };
  };
  const [lh, rh] = HEMISPHERES.map((hemi) => {
    try {
      return read(hemi);
    } catch (cause) {
      throw new ScanError('subject', { cause });
    }
  }) as [ReturnType<typeof read>, ReturnType<typeof read>];
  return {
    surfaces: { lh: lh.surfaces, rh: rh.surfaces },
    labels: { lh: lh.labels, rh: rh.labels },
    language: { lh: lh.language, rh: rh.language },
    body: { lh: lh.body, rh: rh.body },
  };
}

/** The folder's own annotations, then the atlases read from fsaverage, as the anatomy's source names them. */
function annotations(buffers: SubjectBuffers): string {
  const destrieux = folderAtlases(buffers).includes('destrieux');
  if (destrieux && !buffers.desikanMapped)
    return 'the Desikan-Killiany and Destrieux annotations as recon-all wrote them; the other cortical atlases';
  const desikan = buffers.desikanMapped
    ? 'the Desikan-Killiany annotation, which FastSurfer mapped from its DKT labels'
    : 'the Desikan-Killiany annotation as recon-all wrote it';
  return destrieux
    ? `${desikan}, and the Destrieux annotation as recon-all wrote it; the other cortical atlases`
    : `${desikan}; Destrieux and the other cortical atlases`;
}

const sameGrid = (a: NiftiImage, b: NiftiImage) =>
  a.shape.join() === b.shape.join() &&
  a.voxelToWorld.every((row, r) =>
    row.every((value, c) => Math.abs(value - b.voxelToWorld[r]![c]!) < 1e-4),
  );

/** The quality measures' files the folder holds, read; norm.mgz must lie on the labels' grid. */
async function qualityFiles(
  quality: SubjectBuffers['quality'],
  labels: NiftiImage,
): Promise<QualityFiles> {
  const perHemisphere = <T>(path: (hemi: Hemisphere) => string, read: (bytes: Uint8Array) => T) => {
    const of = (hemi: Hemisphere) => {
      const buffer = quality[path(hemi)];
      return buffer && read(new Uint8Array(buffer));
    };
    return { lh: of('lh'), rh: of('rh') };
  };
  const buffer = quality[QUALITY_PATHS.norm];
  const norm = buffer && (await readNifti(await mghToNifti(buffer)));
  if (norm && !sameGrid(norm, labels)) throw new ScanError('subjectGrid');
  return {
    contrast: perHemisphere(QUALITY_PATHS.contrast, readVertexMgh),
    nofix: perHemisphere(QUALITY_PATHS.nofix, readSurface),
    defects: perHemisphere(QUALITY_PATHS.defects, readVertexValues),
    norm: norm?.volumes[0],
  };
}

/**
 * Every file of the anatomy of the subject named `name`. Its label volume must lie on FreeSurfer's
 * conformed grid, as recon-all leaves it without -hires (`subjectGrid`).
 */
export async function buildSubjectFiles(
  name: string,
  buffers: SubjectBuffers,
  { atlasRecords, ...companions }: Omit<ScanCompanions, 'segmentation' | 'segmentationSeconds'>,
  fsaverage: Fsaverage,
  { onProgress, onView }: Pick<BuildListener, 'onProgress' | 'onView'>,
): Promise<Map<string, ArrayBuffer>> {
  const started = performance.now();
  const [labels, orig] = (await Promise.all(
    [buffers.labels, buffers.t1].map(async (file) => readNifti(await mghToNifti(file))),
  )) as [NiftiImage, NiftiImage];
  if (!isConformed(labels) || !sameGrid(labels, orig)) throw new ScanError('subjectGrid');
  const qualityRead = await qualityFiles(buffers.quality, labels);
  const codes = subjectCodes(labels.volumes[0]!);
  const t1 = toBytes(orig.volumes[0]!, (voxel) => codes[voxel] === 2 || codes[voxel] === 41);
  const centre = brainCentre(codes);
  onView(labelPlanes(t1, codes, centre));
  const read = readHemispheres(buffers, fsaverage, atlasRecords.regions);
  for (const hemi of HEMISPHERES) onView(surfaceOutlines(SIDE[hemi], read.surfaces[hemi], centre));
  onProgress({ stage: 'building', fraction: null });
  const talairach = buffers.talairach === undefined ? null : readTalairach(buffers.talairach);
  const layers: AtlasLayers = {
    ...atlasRecords,
    labels: read.labels,
    language: read.language,
    body: read.body,
    ownAnnotations: folderAtlases(buffers),
  };
  const [anatomy, template] = await Promise.all([
    shadedAnatomy(codes, t1, occlusionOf(companions.appearance), read.surfaces, layers),
    buffers.warp && templateSpace(buffers.warp, labels.volumes[0]!, labels.voxelToWorld),
  ]);
  const quality = subjectQuality({
    files: qualityRead,
    dims: GRID,
    codes: labels.volumes[0]!,
    orig: orig.volumes[0]!,
    surfaces: read.surfaces,
    anatomy,
  });
  return scanFiles({
    codes,
    t1,
    voxelToWorld: labels.voxelToWorld,
    anatomy,
    ...(template && { template }),
    ...companions,
    segmentation: `FreeSurfer subject folder: aparc+aseg, the white and pial surfaces, the thickness, the sulcal depth and ${annotations(buffers)}, Yeo’s 17 networks, the language network and the body map read from fsaverage through the subject’s sphere.reg`,
    statistics: () => ({
      schema_version: 1,
      input: scanInput(name, orig),
      white_to_cortex: whiteToCortex(codes, t1),
      cortex: 'subject',
      seconds: {
        segmentation: null,
        surfaces: null,
        registration: null,
        building: (performance.now() - started) / 1000,
      },
      surfaces: surfaceAreas(read.surfaces),
      registration: null,
      folder_atlases: folderAtlases(buffers),
      volumes: {
        ...brainVolumes(
          labels.volumes[0]!,
          GRID,
          read.surfaces,
          talairach && mniX(talairach, labels.voxelToWorld),
        ),
        ...(talairach && { EstimatedTotalIntraCranialVol: estimatedTiv(talairach) }),
      },
      quality,
    }),
  });
}
