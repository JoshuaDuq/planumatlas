// A finished FreeSurfer subject folder as the reader's anatomy: recon-all's own labels, surfaces,
// thickness and annotations, read as they are, and fsaverage's other atlases through the subject's
// sphere.reg. Nothing is segmented, fitted or registered here, so no FreeSurfer code runs. An
// archive Planum saved (export.ts) is such a folder, and is read back as the scan it was saved from.
import { readNifti, type NiftiImage } from '../user-map/nifti.ts';
import type { Region } from '../../types/index.ts';
import { GRID, shadedAnatomy, type AtlasLayers } from './anatomy.ts';
import { occlusionOf } from './occlusion.ts';
import {
  archiveQuality,
  QUALITY_PATHS,
  readVertexMgh,
  subjectQuality,
  type QualityFiles,
} from './quality.ts';
import { colourTable, OWN_ANNOTATIONS, readAnnotation, readVertexValues } from './annotation.ts';
import { sameGrid, toBytes } from './conform.ts';
import { EXPORT_LABELS, EXPORT_README, EXPORT_STATISTICS } from './export.ts';
import { scanFiles } from './files.ts';
import { readLayers, type AtlasId, type Fsaverage } from './fsaverage/read.ts';
import { mghGrid, mghToNifti } from './mgh.ts';
import { ASEG_LABELS, DESIKAN_LABELS, isCortex } from './mindsnap.ts';
import { templateSpace, WARP_FILE } from './mni.ts';
import {
  BACKGROUND_HIDDEN,
  LABELS_AT_EDGE,
  PROVENANCE_FILE,
  readProvenance,
  type ScanProvenance,
} from './provenance.ts';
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
import { cortexMeanThickness, olderFolder } from './statistics.ts';
import { BROWSER_LOBULES, CEREBNET_FILE, subregionLevel } from './subregions.ts';
import type { Hemisphere } from './topofit/preprocess.ts';
import type { TopoFitSurfaces } from './topofit/surfaces.ts';
import { brainCentre, labelPlanes, surfaceOutlines } from './view.ts';
import {
  brainVolumes,
  estimatedTiv,
  mniX,
  readTalairach,
  scanVolumes,
  structureVolumes,
  type BrainVolume,
} from './volumes.ts';
import { unzip } from './zip.ts';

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
const ASEG = 'mri/aseg.mgz';
const cortexLabel = (hemi: Hemisphere) => `label/${hemi}.cortex.label`;
const T1 = 'mri/orig.mgz';
const TALAIRACH = 'mri/transforms/talairach.xfm';
// What FastSurfer, run without --fsaparc, links aparc+aseg.mgz and ?h.aparc.annot to: its DKT labels
// under Desikan-Killiany's names and codes.
const MAPPED_LABELS = 'mri/aparc.DKTatlas+aseg.mapped.mgz';
const mappedAnnotation = (hemi: Hemisphere) => `label/${hemi}.aparc.DKTatlas.mapped.annot`;
/** The build of FreeSurfer that last ran recon-all on the folder. FastSurfer writes its FreeSurfer's. */
const BUILD_STAMP = 'scripts/build-stamp.txt';

/**
 * The FreeSurfer version a build stamp names, as `freesurfer-…-stable-pub-v6.0.0-2beb96c` or
 * `freesurfer-…-7.4.1-20230614-7eb8460` do; null where it names none, as a development build's.
 */
export const stampedVersion = (stamp: string | undefined): string | null =>
  /-v?(\d+\.\d+\.\d+)(?:-|$)/.exec(stamp?.trim() ?? '')?.[1] ?? null;

/** One subject's folder among the files a reader gave: its name, and its files by their path in it. */
export interface Subject {
  name: string;
  files: Map<string, File>;
  /** The folder is an archive Planum saved. */
  archive?: boolean;
}

/** A file's path under the folder chosen or dropped, or its name where it was given alone. */
export const pathOf = (file: File): string =>
  file.webkitRelativePath ||
  (file as File & { _webkitRelativePath?: string })._webkitRelativePath ||
  file.name;

/** FreeSurfer's average subjects, which a SUBJECTS_DIR and fMRIPrep's output hold beside the subject. */
const AVERAGE = /^fsaverage(\d|_sym)?$/;
const named = (root: string): string => root.split('/').at(-2) ?? '';

/**
 * The files given, a lone ZIP archive's files in its place: each named by its path in the archive,
 * under a folder named as the archive, as a chosen folder's files are.
 */
export async function unpacked(files: File[]): Promise<File[]> {
  const zip = (file: File) => /\.zip$/i.test(file.name);
  if (files.length > 1) {
    // A ZIP file chosen or dropped beside other files is refused; one within a chosen folder is
    // not read, as other files the folder holds are not.
    if (files.some((file) => zip(file) && !pathOf(file).includes('/'))) {
      throw new ScanError('archiveAlone');
    }
    return files;
  }
  const [only] = files;
  if (!zip(only!)) return files;
  const entries = await unzip(new Uint8Array(await only!.arrayBuffer()));
  return entries.map(({ name, bytes }) => {
    const file = new File([bytes as BlobPart], name.split('/').at(-1)!);
    Object.defineProperty(file, '_webkitRelativePath', { value: `${only!.name}/${name}` });
    return file;
  });
}

/**
 * The folder among `paths` that holds an archive Planum saved: its note at the top, beside its
 * provenance or, as every archive of an earlier Planum, its measurements. Null where none does. One
 * written before an archive held what reopening needs is refused (`archiveOld`).
 */
function archiveRoot(paths: readonly string[]): string | null {
  const roots = paths
    .filter((path) => path === EXPORT_README || path.endsWith(`/${EXPORT_README}`))
    .map((path) => path.slice(0, -EXPORT_README.length))
    .filter(
      (root) => paths.includes(root + PROVENANCE_FILE) || paths.includes(root + EXPORT_STATISTICS),
    );
  if (!roots.length) return null;
  if (roots.length > 1) throw new ScanError('archiveAlone');
  const root = roots[0]!;
  if (!paths.includes(root + PROVENANCE_FILE)) throw new ScanError('archiveOld');
  return root;
}

/**
 * The FreeSurfer subjects among `files`, each the folder that holds `surf/lh.white`, as a
 * SUBJECTS_DIR holds them; none where no folder does. A folder within a subject's, as xhemireg's
 * xhemi, is part of it. Average subjects beside others are left out.
 * An archive Planum saved is found first, and is the one subject: beside another subject, or
 * another archive, it is refused (`archiveAlone`).
 */
export function subjectFolders(files: readonly File[]): Subject[] {
  const paths = files.map(pathOf);
  const archive = archiveRoot(paths);
  const take = (root: string) =>
    new Map(
      files.flatMap((file, n) =>
        paths[n]!.startsWith(root) ? [[paths[n]!.slice(root.length), file] as const] : [],
      ),
    );
  const marked = paths
    .filter((path) => path === MARK || path.endsWith(`/${MARK}`))
    .map((path) => path.slice(0, -MARK.length));
  const all = marked.filter(
    (root) => !marked.some((other) => other !== root && root.startsWith(other)),
  );
  const own = all.filter((root) => !AVERAGE.test(named(root)));
  const roots = own.length ? own : all;
  if (archive !== null) {
    if (roots.some((root) => root !== archive)) throw new ScanError('archiveAlone');
    return [{ name: named(archive), files: take(archive), archive: true }];
  }
  return roots.map((root) => ({ name: named(root), files: take(root) }));
}

type HemisphereBuffers = Record<'white' | 'pial' | 'thickness', ArrayBuffer> &
  Partial<Record<'sphere' | 'sulc' | 'desikan', ArrayBuffer>> & {
    /** Absent from a folder FastSurfer wrote without --fsaparc: Destrieux is then fsaverage's. */
    destrieux?: ArrayBuffer;
  };

/** What is read of a subject, as its files' bytes. */
export interface SubjectBuffers {
  labels: ArrayBuffer;
  t1: ArrayBuffer;
  /** None in the archive of a cortex meshed from the labels. */
  hemispheres: Record<Hemisphere, HemisphereBuffers> | null;
  /**
   * FastSurfer wrote the folder: it holds the annotations FastSurfer alone maps from its DKT labels.
   * Its stats files are then FastSurfer's (segstats.py), not FreeSurfer's.
   */
  fastsurfer: boolean;
  /** The Desikan-Killiany annotation is the one FastSurfer mapped from its DKT labels. */
  desikanMapped: boolean;
  /** recon-all's affine to MNI305 (mri/transforms/talairach.xfm), where the folder holds it. */
  talairach?: string;
  /** The folder's scripts/build-stamp.txt, where it holds one. */
  stamp?: string;
  /** FreeSurfer 8.2's SynthMorph warp to MNI152NLin2009cAsym (mni.ts `WARP_FILE`), where the folder holds it. */
  warp?: ArrayBuffer;
  /** recon-all's mri/aseg.mgz, whose structures aseg.stats corrects for partial volume, where the folder holds it. */
  aseg?: ArrayBuffer;
  /** recon-all's ?h.cortex.label, over which aparc.stats gives MeanThickness, where the folder holds both. */
  cortex?: Record<Hemisphere, ArrayBuffer>;
  /**
   * The files of the quality measures the folder holds, by their path in it (quality.ts); of a fitted
   * scan's archive, its ?h.w-g.pct.mgh.
   */
  quality: Record<string, ArrayBuffer>;
  /** Of an archive Planum saved: how the scan was made. */
  archive?: ScanProvenance;
  /**
   * FastSurfer's CerebNet lobules, where the folder holds them (subregions.ts), or those an archive
   * holds (export.ts).
   */
  cerebnet?: ArrayBuffer;
}

const sameBytes = (a: ArrayBuffer, b: ArrayBuffer) => {
  if (a.byteLength !== b.byteLength) return false;
  const [x, y] = [new Uint8Array(a), new Uint8Array(b)];
  return x.every((byte, n) => byte === y[n]);
};

/**
 * The bytes of every file the anatomy is read from. A folder without one is refused, the file named
 * (`subjectFile`): recon-all writes them all by the time it ends. FastSurfer writes the Destrieux
 * annotations only with --fsaparc, so a folder may hold neither. Labels off the conformed grid are
 * refused from their header (`subjectGrid`), the other files unread. An archive holds what its
 * provenance says the scan had (`archiveFile`): sphere.reg and the sulcal depth once registered,
 * and as annotations only a subject folder's own; the other atlases are read through sphere.reg. A
 * subject's archive holds the folder's own files, read as the folder's are; a fitted scan's, its
 * contrast; a cortex meshed from the labels, no surfaces.
 */
export async function readSubjectFiles({ files, archive }: Subject): Promise<SubjectBuffers> {
  const read = (path: string, linked: readonly string[] = []) => {
    const file = [path, ...linked].map((at) => files.get(at)).find(Boolean);
    if (!file) throw new ScanError(archive ? 'archiveFile' : 'subjectFile', { file: path });
    return file.arrayBuffer();
  };
  const provenance = archive ? readProvenance(await read(PROVENANCE_FILE)) : undefined;
  const folder = !provenance || provenance.cortex === 'subject';
  const fitted = provenance?.cortex === 'fitted';
  const withDestrieux = HEMISPHERES.some((hemi) => files.has(hemisphereFiles(hemi).destrieux));
  const holds = (key: HemisphereFile): boolean => {
    if (!provenance) return key !== 'destrieux' || withDestrieux;
    if (key === 'desikan' || key === 'destrieux')
      return provenance.folder_atlases?.includes(key) ?? false;
    if (key === 'sphere' || key === 'sulc')
      return provenance.cortex === 'subject' || provenance.registration !== null;
    return true;
  };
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
        .filter(holds)
        .map(async (key) => [key, await read(paths[key], linked(hemi)[key])] as const),
    );
    const mapped = await files.get(mappedAnnotation(hemi))?.arrayBuffer();
    return { read: Object.fromEntries(entries) as HemisphereBuffers, mapped };
  };
  const contrast = async () =>
    Object.fromEntries(
      await Promise.all(
        HEMISPHERES.map(async (hemi) => {
          const path = QUALITY_PATHS.contrast(hemi);
          return [path, await read(path)] as const;
        }),
      ),
    );
  const labels = await (folder ? read(LABELS, [MAPPED_LABELS]) : read(EXPORT_LABELS));
  // A subject run with -hires is refused before its other files are read.
  if (!provenance && !isConformed(await mghGrid(labels))) throw new ScanError('subjectGrid');
  const surfaces = folder || fitted;
  const [t1, lh, rh, talairach, stamp, warp, aseg, cortex, quality, cerebnet] = await Promise.all([
    read(T1),
    surfaces ? hemisphere('lh') : null,
    surfaces ? hemisphere('rh') : null,
    folder ? readTalairachFile(files) : undefined,
    // A subject's archive gives the version its provenance states (`buildSubjectFiles`).
    provenance ? undefined : files.get(BUILD_STAMP)?.text(),
    folder ? files.get(WARP_FILE)?.arrayBuffer() : undefined,
    folder ? files.get(ASEG)?.arrayBuffer() : undefined,
    folder ? readCortexLabels(files) : undefined,
    folder ? readQualityFiles(files) : fitted ? contrast() : {},
    files.get(CEREBNET_FILE)?.arrayBuffer(),
  ]);
  const fastsurfer = !provenance && [lh!, rh!].every(({ mapped }) => mapped !== undefined);
  return {
    labels,
    t1,
    hemispheres: lh && rh && { lh: lh.read, rh: rh.read },
    fastsurfer,
    desikanMapped:
      fastsurfer && [lh!, rh!].every(({ read, mapped }) => sameBytes(read.desikan!, mapped!)),
    ...(talairach !== undefined && { talairach }),
    ...(stamp !== undefined && { stamp }),
    ...(warp !== undefined && { warp }),
    ...(aseg !== undefined && { aseg }),
    ...(cortex && { cortex }),
    quality,
    ...(provenance && { archive: provenance }),
    ...(cerebnet && { cerebnet }),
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

/** Both hemispheres' ?h.cortex.label, where the folder holds the two. */
async function readCortexLabels(
  files: Subject['files'],
): Promise<Record<Hemisphere, ArrayBuffer> | undefined> {
  const [lh, rh] = await Promise.all(
    HEMISPHERES.map((hemi) => files.get(cortexLabel(hemi))?.arrayBuffer()),
  );
  return lh && rh && { lh, rh };
}

/** The text of the folder's talairach.xfm, which sides its hypointensities and gives its eTIV. */
const readTalairachFile = (files: Subject['files']): Promise<string> | undefined =>
  files.get(TALAIRACH)?.text();

export const subjectBuffers = ({
  labels,
  t1,
  hemispheres,
  warp,
  aseg,
  cortex,
  quality,
  cerebnet,
}: SubjectBuffers): ArrayBuffer[] => [
  labels,
  t1,
  ...(hemispheres ? HEMISPHERES.flatMap((hemi) => Object.values(hemispheres[hemi])) : []),
  ...(warp ? [warp] : []),
  ...(aseg ? [aseg] : []),
  ...(cortex ? [cortex.lh, cortex.rh] : []),
  ...Object.values(quality),
  ...(cerebnet ? [cerebnet] : []),
];

/**
 * The folder's own files that its measures and MNI152 space are read from, by their path in it, as
 * it holds them, and its own annotations: its archive holds them too (export.ts), and is read back
 * as the folder.
 */
const folderFiles = ({
  labels,
  t1,
  hemispheres,
  talairach,
  warp,
  aseg,
  cortex,
  quality,
}: SubjectBuffers) =>
  new Map<string, ArrayBuffer>([
    [T1, t1],
    [LABELS, labels],
    ...HEMISPHERES.flatMap((hemi) =>
      (['desikan', 'destrieux'] as const).flatMap((atlas) => {
        const bytes = hemispheres?.[hemi][atlas];
        return bytes ? [[hemisphereFiles(hemi)[atlas], bytes] as const] : [];
      }),
    ),
    ...(talairach === undefined
      ? []
      : [[TALAIRACH, new TextEncoder().encode(talairach).buffer] as const]),
    ...(warp ? [[WARP_FILE, warp] as const] : []),
    ...(aseg ? [[ASEG, aseg] as const] : []),
    ...(cortex ? HEMISPHERES.map((hemi) => [cortexLabel(hemi), cortex[hemi]] as const) : []),
    ...Object.entries(quality),
  ]);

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
    (atlas) => hemispheres?.lh[atlas] !== undefined,
  );

/**
 * Both hemispheres' surfaces with FreeSurfer's thickness, and where sphere.reg is given, each
 * atlas's labels and the bytes of fsaverage's maps. An archive of a scan not yet registered has
 * none: its Desikan-Killiany is then its labels'.
 */
function readHemispheres(
  buffers: SubjectBuffers,
  fsaverage: Fsaverage,
  regions: readonly Region[],
): {
  surfaces: TopoFitSurfaces;
  layers?: Pick<AtlasLayers, 'labels' | 'language' | 'body'>;
} {
  const read = (hemi: Hemisphere) => {
    const files = buffers.hemispheres![hemi];
    const bytes = (key: HemisphereFile) => new Uint8Array(files[key]!);
    const [white, pial] = (['white', 'pial'] as const).map((key) => readSurface(bytes(key))) as [
      ReturnType<typeof readSurface>,
      ReturnType<typeof readSurface>,
    ];
    const sphere = files.sphere && readSurface(bytes('sphere'));
    const thickness = readVertexValues(bytes('thickness'));
    const sulc = files.sulc && readVertexValues(bytes('sulc'));
    const own = Object.fromEntries(
      folderAtlases(buffers).map((atlas) => [
        atlas,
        annotationLabels(bytes(atlas), atlas, hemi, regions),
      ]),
    ) as Partial<Record<keyof typeof OWN_ANNOTATIONS, Int16Array>>;
    const count = white.vertices.length / 3;
    // Every file describes the same vertices, and both surfaces the same triangles.
    if (
      [
        pial.vertices.length / 3,
        thickness.length,
        ...(sphere ? [sphere.vertices.length / 3] : []),
        ...(sulc ? [sulc.length] : []),
      ].some((other) => other !== count) ||
      Object.values(own).some((labels) => labels.length !== count) ||
      pial.faces.length !== white.faces.length ||
      pial.faces.some((vertex, n) => vertex !== white.faces[n])
    ) {
      throw new Error(`${hemi}: the surfaces, thickness and annotations differ in their vertices`);
    }
    const carried = sphere && readLayers(fsaverage, hemi, sphere.vertices);
    return {
      surfaces: {
        white: white.vertices,
        pial: pial.vertices,
        faces: white.faces,
        thickness,
        ...(sulc && { sulc }),
        ...(sphere && { sphere: sphere.vertices }),
      },
      layers: carried && {
        labels: { ...carried.labels, ...own },
        language: carried.language,
        body: carried.body,
      },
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
    ...(lh.layers &&
      rh.layers && {
        layers: {
          labels: { lh: lh.layers.labels, rh: rh.layers.labels },
          language: { lh: lh.layers.language, rh: rh.layers.language },
          body: { lh: lh.layers.body, rh: rh.layers.body },
        },
      }),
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

/**
 * The global volumes a subject folder of an earlier FreeSurfer gives (statistics.ts `olderFolder`).
 * FreeSurfer 8.2 measures CortexVol, and the TotalGrayVol it adds to, between the white and pial
 * surfaces, which it takes to meet off the cortex label (utils/cma.cpp ComputeBrainVolumeStats2).
 * Off the label they lie 0.002 mm apart on average on 8.2's bert, 1.0 to 1.1 mm on 5.2's.
 */
const OLDER_FOLDER_VOLUMES: readonly BrainVolume[] = [
  'BrainSegVol',
  'BrainSegVolNotVent',
  'lhCerebralWhiteMatterVol',
  'rhCerebralWhiteMatterVol',
  'CerebralWhiteMatterVol',
  'SubCortGrayVol',
  'SupraTentorialVol',
  'EstimatedTotalIntraCranialVol',
];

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
 * The files of the anatomy of the subject named `name`: those its first view opens on, and `measure`,
 * which gives the rest once they are written (files.ts `ScanBuild`): the quality measures, the
 * surface columns, the checked ribbon labels and the folder's MNI152 space. Its label volume must lie
 * on FreeSurfer's conformed grid, as recon-all leaves it without -hires (`subjectGrid`). An archive is
 * built again as the scan it was saved from: on the grid, bytes and statistics its provenance and
 * files state; a subject's from the folder's own files, as the folder was.
 */
export async function buildSubjectFiles(
  name: string,
  buffers: SubjectBuffers,
  { atlasRecords, ...companions }: Omit<ScanCompanions, 'segmentation' | 'segmentationSeconds'>,
  fsaverage: Fsaverage,
  { onProgress, onView }: Pick<BuildListener, 'onProgress' | 'onView'>,
): Promise<{ files: Map<string, ArrayBuffer>; measure: () => Promise<Map<string, ArrayBuffer>> }> {
  const started = performance.now();
  const { archive } = buffers;
  // A scan's archive, not a subject's: its labels are a NIfTI volume and its T1 the bytes the scan
  // was shown in (export.ts).
  const scan = archive?.cortex === 'subject' ? undefined : archive;
  const [labels, orig] = await Promise.all([
    scan ? readNifti(buffers.labels) : mghToNifti(buffers.labels).then(readNifti),
    mghToNifti(buffers.t1).then(readNifti),
  ]);
  if (!isConformed(labels) || !sameGrid(labels, orig)) throw new ScanError('subjectGrid');
  // The header holds the grid in single precision; the provenance, as it was built.
  if (archive && !sameGrid(labels, { ...labels, voxelToWorld: archive.grid.vox2ras }))
    throw new Error('The archive’s provenance and volumes place the grid apart');
  const qualityRead = await qualityFiles(buffers.quality, labels);
  const aseg = buffers.aseg && (await readNifti(await mghToNifti(buffers.aseg)));
  if (aseg && !sameGrid(aseg, labels)) throw new ScanError('subjectGrid');
  const codes = subjectCodes(labels.volumes[0]!);
  const t1 = scan
    ? Uint8Array.from(orig.volumes[0]!)
    : toBytes(orig.volumes[0]!, (voxel) => codes[voxel] === 2 || codes[voxel] === 41);
  const centre = brainCentre(codes);
  onView(labelPlanes(t1, codes, centre));
  const read = buffers.hemispheres && readHemispheres(buffers, fsaverage, atlasRecords.regions);
  if (read)
    for (const hemi of HEMISPHERES)
      onView(surfaceOutlines(SIDE[hemi], read.surfaces[hemi], centre));
  onProgress({ stage: 'building', fraction: null });
  // Read before the anatomy is built, so a file that cannot be read is refused at once.
  // An archive's lobules were labelled in the browser where its provenance says so.
  const subregions = await subregionLevel(
    buffers.cerebnet,
    labels,
    archive?.steps.some(({ step }) => step === 'lobules') ? BROWSER_LOBULES : undefined,
  );
  const talairach = buffers.talairach === undefined ? null : readTalairach(buffers.talairach);
  const anatomy = await shadedAnatomy(
    codes,
    t1,
    occlusionOf(companions.appearance),
    read?.surfaces,
    read?.layers && { ...atlasRecords, ...read.layers, ownAnnotations: folderAtlases(buffers) },
  );
  const building = () => (performance.now() - started) / 1000;
  const common = {
    codes,
    t1,
    anatomy,
    ...(read && { surfaces: read.surfaces }),
    ...companions,
    ...(subregions && { subregions }),
    ...(archive && { archive: { name, provenance: archive } }),
  };
  if (scan) {
    const build = await scanFiles({
      ...common,
      voxelToWorld: scan.grid.vox2ras,
      segmentation: `${scan.made_by}; read back from the archive ${name}`,
      statistics: () => ({
        schema_version: 1,
        input: scan.input,
        white_to_cortex: whiteToCortex(codes, t1),
        labels_at_edge: scan.cautions.includes(LABELS_AT_EDGE),
        ...(scan.cautions.includes(BACKGROUND_HIDDEN) && { background_hidden: true }),
        cortex: scan.cortex,
        seconds: { ...scan.seconds, building: building() },
        surfaces: read ? surfaceAreas(read.surfaces) : null,
        registration: scan.registration,
        volumes: scanVolumes(codes, GRID, read?.surfaces ?? null),
      }),
    });
    return {
      files: build.files,
      measure: async () =>
        build.measure({
          quality: archiveQuality(scan.cortex, qualityRead.contrast, anatomy),
          freesurfer: new Map(Object.entries(buffers.quality)),
        }),
    };
  }
  const { surfaces } = read!;
  const build = await scanFiles({
    ...common,
    voxelToWorld: labels.voxelToWorld,
    segmentation: archive
      ? `${archive.made_by}; read back from the archive ${name}`
      : `FreeSurfer subject folder: aparc+aseg, the white and pial surfaces, the thickness, the sulcal depth and ${annotations(buffers)}, Yeo’s 17 networks, the language network and the body map read from fsaverage through the subject’s sphere.reg${subregions ? `; ${subregions.source}` : ''}`,
    statistics: () => {
      // A subject's archive gives the folder's input, its FreeSurfer version among it.
      const input = archive?.input ?? {
        ...scanInput(name, orig),
        freesurfer: stampedVersion(buffers.stamp),
        ...(buffers.fastsurfer && { fastsurfer: true }),
      };
      const volumes = {
        ...brainVolumes(
          labels.volumes[0]!,
          GRID,
          surfaces,
          talairach && mniX(talairach, labels.voxelToWorld),
        ),
        ...(talairach && { EstimatedTotalIntraCranialVol: estimatedTiv(talairach) }),
      };
      const older = olderFolder({ cortex: 'subject', input });
      return {
        schema_version: 1,
        input,
        white_to_cortex: whiteToCortex(codes, t1),
        cortex: 'subject',
        seconds: {
          segmentation: null,
          surfaces: null,
          registration: null,
          building: building(),
        },
        surfaces: surfaceAreas(surfaces),
        registration: null,
        folder_atlases: folderAtlases(buffers),
        volumes: Object.fromEntries(
          Object.entries(volumes).filter(
            ([measure]) => !older || OLDER_FOLDER_VOLUMES.includes(measure as BrainVolume),
          ),
        ),
      };
    },
  });
  return {
    files: build.files,
    measure: async () => {
      const template =
        buffers.warp &&
        (await templateSpace(buffers.warp, labels.volumes[0]!, labels.voxelToWorld));
      const quality = subjectQuality({
        files: qualityRead,
        dims: GRID,
        codes: labels.volumes[0]!,
        orig: orig.volumes[0]!,
        surfaces,
        anatomy,
      });
      const { norm } = qualityRead;
      const partial =
        aseg &&
        norm &&
        structureVolumes(
          aseg.volumes[0]!,
          norm,
          GRID,
          anatomy.structures.map(({ region }) => region),
        );
      const { cortex } = buffers;
      const meanThickness =
        cortex &&
        (Object.fromEntries(
          HEMISPHERES.map((hemi) => [
            SIDE[hemi],
            cortexMeanThickness(
              new TextDecoder().decode(cortex[hemi]),
              readAnnotation(new Uint8Array(buffers.hemispheres![hemi].desikan!)).values,
              surfaces[hemi].thickness!,
            ),
          ]),
        ) as Record<'left' | 'right', number>);
      return build.measure({
        quality,
        ...(template && { template }),
        ...(partial && { partial_volumes: partial }),
        ...(meanThickness && { mean_thickness: meanThickness }),
        freesurfer: folderFiles(buffers),
      });
    },
  };
}
