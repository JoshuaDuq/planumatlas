// The reader's anatomy as the files a published anatomy is served as, built in memory.
import type { CoordinateSpaces } from '../../types/index.ts';
import { SCAN_ANATOMY } from '../assets/local-anatomy.ts';
import {
  GRID,
  STRUCTURE_CODES,
  VOXEL_TO_SURFACE,
  surfaceMeasures,
  surfaceRas,
  type CutLabel,
  type ScanAnatomy,
  type ScanAtlas,
  type ScanMesh,
} from './anatomy.ts';
import {
  OLDER_FOLDER_COLUMNS,
  SCAN_SURFACE_COLUMNS,
  SUBJECT_SURFACE_COLUMNS,
} from './curvature.ts';
import { BODY_STRIP } from './fsaverage/read.ts';
import { glbRegion, writeGlb } from './glb.ts';
import {
  LANGUAGE_VOLUME,
  NETWORKS_17_FILE,
  bodyField,
  languageField,
  networks17Field,
} from './group-maps.ts';
import { boxOf, DISPLAY_GEOMETRY, labelBoxes } from './mesh.ts';
import { IN_LESION, UNMEASURED_MM, voxelsTouching } from './lesion/cortex.ts';
import {
  ASEG_LABELS,
  asegLabel,
  asegSide,
  DESIKAN_LABELS,
  isCortex,
  LESION_CODES,
  regionId,
} from './mindsnap.ts';
import type { TemplateSpace } from './mni.ts';
import { checkRibbonCut, ribbonLabelsFile, scanRibbonLabels } from './ribbon-labels.ts';
import {
  fitOutsideTested,
  olderFolder,
  STATISTICS_FILE,
  unparcelledShare,
  VERTEX_SULC_FILE,
  VERTEX_THICKNESS_FILE,
  vertexLabelsFile,
  type ScanStatistics,
} from './statistics.ts';
import { scanTables, type Companion, type GroupTables } from './tables.ts';
import { THICKNESS_ENCODING } from './thickness.ts';
import {
  browserRuntime,
  freesurferFile,
  PROVENANCE_FILE,
  scanCautions,
  scanProvenance,
  vertexSurfaceFile,
  type ScanProvenance,
} from './provenance.ts';
import { SUBREGION_LEVEL, type SubregionLevel } from './subregions.ts';
import type { TopoFitSurfaces } from './topofit/surfaces.ts';
import { volumeFile } from './volume-file.ts';

/** The scan's own space: scanner RAS millimetres of the file or folder the brain was made from. */
export const SCANNER_SPACE = 'scanner';

/** Each parcel vertex's vertex of its hemisphere's surfaces: little-endian uint32, mesh by mesh. */
export const nativeVerticesFile = (atlas: string): string => `cortex-${atlas}.vertices`;

/** A coordinate's sphere, as on the published anatomies. */
const COORDINATE_RADIUS_MM = 5;

/** How far past the labelled voxels a map is read for the cut faces, as a published field's margin. */
const SPACE_MARGIN_MM = 4;

/** CDMD's MRI window, which the scan's bytes are scaled to (`WHITE_MATTER_BYTE`). */
const MRI_DISPLAY = {
  field_of_view_mm: 256,
  texture_size: 512,
  window_center: 94,
  window_width: 188,
};

type Json = Record<string, unknown>;

interface Domains extends Json {
  regions: Record<string, unknown>;
  region_atlases: string[];
  atlas_regions: Record<string, Record<string, unknown>>;
  share_atlases: string[];
  share_regions: Record<string, Record<string, unknown>>;
  lesion_checks: Record<string, (Json & { mappings: { region: string }[] })[]>;
}

interface Disorders extends Json {
  regions: string[];
  disorders: (Json & { effects: Record<string, number> })[];
}

export interface ScanSources {
  /** FreeSurfer codes on the conformed grid. */
  codes: Uint16Array;
  /** The scan's bytes on the same grid. */
  t1: Uint8Array;
  /** That grid's voxels to scanner RAS, mm: the matrix of the labels' file. */
  voxelToWorld: readonly (readonly number[])[];
  anatomy: ScanAnatomy;
  /** The open anatomy's appearance; its field ranges are dropped, the scan's fields being raw but for its own sulcal depth. */
  appearance: Json;
  domains: Companion<Domains>;
  disorders: Companion<Disorders>;
  /** The default anatomy's other group tables (tables.ts). */
  tables: GroupTables;
  /** What segmented it, for the provenance panel. */
  segmentation: string;
  /**
   * The Statistics sheet's record without what the anatomy and the measures (`ScanMeasures`) give;
   * asked for once every file but the manifest is written.
   */
  statistics: () => Omit<
    ScanStatistics,
    'thickness' | 'unparcelled' | 'gray_volumes' | 'surface_measures' | 'quality' | 'csf_caudate'
  >;
  /** Of mindsnap's labels: the caudates that lie mostly in CSF (scan.ts `csfCaudates`). */
  csfCaudates?: readonly number[];
  /** The surfaces the cortex was built on, kept vertex for vertex for the export (export.ts). */
  surfaces?: TopoFitSurfaces;
  /** Of an archive read back: its folder's name, and the provenance it states, kept as it is. */
  archive?: { name: string; provenance: ScanProvenance };
  /** A subject folder's CerebNet lobules, as a level of their own. */
  subregions?: SubregionLevel;
  /** `scanVolume` of the same `t1`, for a scan written more than once. */
  mri?: ReturnType<typeof scanVolume>;
  /** Nothing is drawn, as of a batch's subject: no mesh, scan or cut volume is written. */
  measuredOnly?: boolean;
}

const pick = (object: object, keys: Iterable<string>) => {
  const kept = new Set(keys);
  return Object.fromEntries(Object.entries(object).filter(([key]) => kept.has(key)));
};

/**
 * The domain partition on the scan's regions and atlases: scores and shares of the regions it draws.
 * Teaching units have no region here. A lesion check that names a region the scan lacks is left
 * out, as its deficit association is (clinical/catalog.ts), and counted in
 * `lesion_checks_elsewhere`.
 */
export function scanDomains(
  published: Domains,
  regions: ReadonlySet<string>,
  atlases: readonly string[],
): Domains {
  const regionAtlases = published.region_atlases.filter((atlas) => atlases.includes(atlas));
  const shareAtlases = published.share_atlases.filter((atlas) => atlases.includes(atlas));
  const narrowed = (tables: Domains['atlas_regions'], ids: string[]) =>
    Object.fromEntries(ids.map((atlas) => [atlas, pick(tables[atlas] ?? {}, regions)]));
  const checks = Object.entries(published.lesion_checks).map(
    ([domain, all]) =>
      [
        domain,
        all,
        all.filter(({ mappings }) => mappings.every(({ region }) => regions.has(region))),
      ] as const,
  );
  return {
    ...published,
    units: {},
    regions: pick(published.regions, regions),
    region_atlases: regionAtlases,
    atlas_regions: narrowed(published.atlas_regions, regionAtlases),
    share_atlases: shareAtlases,
    share_regions: narrowed(published.share_regions, shareAtlases),
    lesion_checks: Object.fromEntries(checks.map(([domain, , kept]) => [domain, kept])),
    lesion_checks_elsewhere: Object.fromEntries(
      checks
        .map(([domain, all, kept]) => [domain, all.length - kept.length] as const)
        .filter(([, count]) => count > 0),
    ),
  };
}

/** The disorder tables on the scan's regions: a region the segmentation lacks is dropped. */
export function scanDisorders(published: Disorders, regions: ReadonlySet<string>): Disorders {
  return {
    ...published,
    regions: published.regions.filter((id) => regions.has(id)),
    disorders: published.disorders.map((disorder) => ({
      ...disorder,
      effects: pick(disorder.effects, regions) as Record<string, number>,
    })),
  };
}

/** The box the labels and any lobules label on the grid, and a volume's voxels inside it. */
function cropTo(codes: Uint16Array, lobules?: Uint16Array) {
  const box = boxOf([
    ...labelBoxes(codes, GRID).values(),
    ...(lobules ? labelBoxes(lobules, GRID).values() : []),
  ]);
  if (!box) throw new Error('The segmentation labels no voxel');
  const shape = box.upper.map((upper, a) => upper - box.lower[a]! + 1) as [number, number, number];
  const [nx, ny] = GRID;
  return {
    corner: box.lower,
    shape,
    take<T extends Uint8Array | Uint16Array>(
      volume: T,
      map: (value: number) => number = (v) => v,
    ): T {
      const out = new (volume.constructor as new (length: number) => T)(
        shape[0] * shape[1] * shape[2],
      );
      let at = 0;
      for (let k = 0; k < shape[2]; k++)
        for (let j = 0; j < shape[1]; j++) {
          const row = box.lower[0] + nx * (box.lower[1] + j + ny * (box.lower[2] + k));
          for (let i = 0; i < shape[0]; i++) out[at++] = map(volume[row + i]!);
        }
      return out;
    },
  };
}

/** The cut tables' first entries: background, every aseg tissue mindsnap labels, then a lesion drawn. */
function tissueLabels(drawn: ReadonlySet<string>): CutLabel[] {
  const lesions = Object.values(LESION_CODES).filter((code) => drawn.has(regionId(code)!));
  return [
    {
      source_label_id: 0,
      name: 'Unknown',
      color: [0, 0, 0],
      hemisphere: 'midline',
      kind: 'tissue',
      region_id: null,
    },
    ...[...ASEG_LABELS.keys(), ...lesions].map((code) => {
      const { name, color } = asegLabel(code)!;
      const id = regionId(code);
      return {
        source_label_id: code,
        name,
        color,
        hemisphere: asegSide(code),
        kind: 'tissue' as const,
        region_id: id && drawn.has(id) ? id : null,
      };
    }),
  ];
}

/**
 * An atlas's cut labels after the tissues, and each voxel's value: a fitted atlas's ribbon labels, or
 * the segmentation's own Desikan parcels.
 */
function atlasCut(
  atlas: ScanAtlas,
  codes: Uint16Array,
  tissues: readonly CutLabel[],
  drawn: ReadonlySet<string>,
) {
  // Each aseg code's value in the cut: 0 for a code without one, and for cortex unless Desikan's.
  const valueOf = new Uint16Array(0x10000);
  tissues.forEach(({ source_label_id }, value) => {
    if (!isCortex(source_label_id)) valueOf[source_label_id] = value;
  });
  const cutOf = () => codes.map((code) => valueOf[code]!);
  if (atlas.ribbon) {
    const { voxels, values, labels } = atlas.ribbon;
    const cut = cutOf();
    voxels.forEach((voxel, n) => (cut[voxel] = tissues.length + values[n]!));
    return { labels, cut };
  }
  const labels = (['left', 'right'] as const).flatMap((hemisphere) =>
    [...DESIKAN_LABELS].map(([index, { name, color }]): CutLabel => {
      const id = regionId((hemisphere === 'left' ? 1000 : 2000) + index);
      return {
        source_label_id: index,
        name,
        color,
        hemisphere,
        kind: 'cortex',
        region_id: id && drawn.has(id) ? id : null,
      };
    }),
  );
  labels.forEach(({ hemisphere, source_label_id }, value) => {
    valueOf[(hemisphere === 'left' ? 1000 : 2000) + source_label_id] = tissues.length + value;
  });
  return { labels, cut: cutOf() };
}

/** A byte per vertex of an atlas's cortex, its meshes' bytes in their order, as the published fields are. */
const vertexCount = (meshes: readonly ScanMesh[]) =>
  meshes.reduce((sum, mesh) => sum + mesh.positions.length / 3, 0);

function vertexField(
  meshes: readonly ScanMesh[],
  bytesOf: (mesh: ScanMesh) => Uint8Array | undefined,
  what: string,
): ArrayBuffer {
  const field = new Uint8Array(vertexCount(meshes));
  let at = 0;
  for (const mesh of meshes) {
    const bytes = bytesOf(mesh);
    if (bytes?.length !== mesh.positions.length / 3)
      throw new Error(`${mesh.region.id} has no ${what} at each vertex`);
    field.set(bytes, at);
    at += bytes.length;
  }
  return field.buffer;
}

/**
 * The scan's own space, which Overlay and Coordinate read with no registration. The conformed grid
 * keeps the scanner's axes, so scanner RAS is surface RAS moved by the grid centre's place on the
 * scan (FreeSurfer's c_ras).
 */
function scannerSpaces(
  voxelToWorld: ScanSources['voxelToWorld'],
  { corner, shape }: Pick<ReturnType<typeof cropTo>, 'corner' | 'shape'>,
  template: TemplateSpace | undefined,
): CoordinateSpaces {
  const axes = [0, 1, 2] as const;
  if (
    !axes.every((r) =>
      axes.every((c) => Math.abs(voxelToWorld[r]![c]! - VOXEL_TO_SURFACE[r][c]!) <= 1e-4),
    )
  ) {
    throw new Error('The scan’s grid does not keep the scanner’s axes');
  }
  const centre = axes.map((r) => voxelToWorld[r]![3]! - VOXEL_TO_SURFACE[r][3]);
  const ends = [corner, corner.map((low, a) => low + shape[a]! - 1)].map(([i, j, k]) =>
    surfaceRas(i!, j!, k!),
  );
  const bound = (edge: (...values: number[]) => number, margin: number) =>
    axes.map((a) => edge(ends[0]![a]!, ends[1]![a]!) + margin) as [number, number, number];
  return {
    label: 'Coordinates on this scan',
    radius_mm: COORDINATE_RADIUS_MM,
    spaces: [
      {
        id: SCANNER_SPACE,
        label: 'This scan’s space',
        description: 'Scanner RAS millimetres of the file or folder this brain was made from',
        citation: '',
        doi: '',
        license: '',
        copyright: '',
        native: {
          scale: 1,
          template_to_surface_ras_mm: [
            [1, 0, 0, -centre[0]!],
            [0, 1, 0, -centre[1]!],
            [0, 0, 1, -centre[2]!],
            [0, 0, 0, 1],
          ],
          bounds_ras_mm: [bound(Math.min, -SPACE_MARGIN_MM), bound(Math.max, SPACE_MARGIN_MM)],
          scanner: true,
        },
      },
      ...(template?.space ? [template.space] : []),
    ],
    unstated: { reads_as: SCANNER_SPACE, alternatives: [] },
    method: [
      'A file’s header places each voxel in scanner RAS millimetres. The conformed grid of this scan keeps the scanner’s axes, so a scanner point is moved by the grid centre’s place on the scan (c_ras) onto surface RAS, with no registration. A map is read trilinearly: each cortex vertex takes the mean of 10 samples from its pial to its white position, and cut faces read the map resampled at 1 mm',
      ...(template?.space
        ? [
            'MNI152NLin2009cAsym comes from the folder’s own SynthMorph registration (FreeSurfer 8.2’s recon-all), which Planum reads and does not run. Its warp is sampled trilinearly at 1.5 mm nodes inside FreeSurfer’s crop box and kept where a node lands within 4 mm of a voxel aparc+aseg labels; a coordinate needing another node is not placed. A map in the template is read through the field inverted by Newton’s method, with the step halved where the full one cycles',
          ]
        : []),
    ].join('. '),
    ...(template?.refused && { warp_refused: template.refused }),
  };
}

/** What the anatomy is measured with once its first files are written (`ScanBuild`). */
export interface ScanMeasures {
  quality: ScanStatistics['quality'];
  /** MNI152NLin2009cAsym from a FreeSurfer folder's own warp, or why the warp was refused. */
  template?: TemplateSpace;
  /** A FreeSurfer folder's structure volumes corrected for partial volume (volumes.ts `structureVolumes`). */
  partial_volumes?: Record<string, number>;
  /** A FreeSurfer folder's MeanThickness of each hemisphere (statistics.ts `cortexMeanThickness`). */
  mean_thickness?: Record<'left' | 'right', number>;
  /** FreeSurfer's files the measures were read from, by their path in a subject, for the archive. */
  freesurfer?: ReadonlyMap<string, ArrayBuffer>;
}

/**
 * The files of the reader's anatomy by name: those its first view opens on, then those its measures
 * give. A folder opens on the first (subject.ts); a scan is built with both at once.
 */
export interface ScanBuild {
  /** Every file but `measure`'s, the manifest among them. */
  files: Map<string, ArrayBuffer>;
  /**
   * The Statistics sheet's record, with the surface columns measured here; each atlas's ribbon labels
   * once they are checked; and, with a template, its field and the manifest again with its space.
   */
  measure(measures: ScanMeasures): Map<string, ArrayBuffer>;
}

/** Both of a build's sets of files, as one. */
export const wholeFiles = (build: ScanBuild, measures: ScanMeasures): Map<string, ArrayBuffer> =>
  new Map([...build.files, ...build.measure(measures)]);

/** The scan's bytes on the conformed grid, as the reader's anatomy publishes them. */
export const scanVolume = (t1: Uint8Array) => volumeFile('mri.volume', t1, GRID, [0, 0, 0]);

/** Every file of the reader's anatomy by name, its manifest among them. */
export async function scanFiles(sources: ScanSources): Promise<ScanBuild> {
  const { codes, t1, anatomy, subregions: level } = sources;
  const files = new Map<string, ArrayBuffer>();
  // The aseg structures the lobules do not refine are drawn on their level too.
  const borrowed = level
    ? anatomy.structures.filter(({ region }) => !level.refines.has(region.source_label_id!))
    : [];
  const borrows = new Set(borrowed.map(({ region }) => region.id));
  const inCsf = new Set(sources.csfCaudates?.map((code) => regionId(code)));
  // The cortex's regions are told by their surfaces (anatomy.ts), these by their voxels.
  const touching = new Set([
    ...[...voxelsTouching(codes, codes, GRID)].filter((code) => !isCortex(code)).map(regionId),
    ...(level
      ? [...voxelsTouching(codes, level.cut, GRID)].map((at) => level.labels[at - 1]?.region_id)
      : []),
  ]);
  const regions = [
    ...anatomy.atlases.flatMap(({ meshes }) => meshes),
    ...anatomy.structures,
    ...(level?.meshes ?? []),
  ].map(({ region }) => ({
    ...region,
    ...(borrows.has(region.id) && { also_drawn_in: [SUBREGION_LEVEL] }),
    ...(inCsf.has(region.id) && { mostly_csf: true as const }),
    ...(touching.has(region.id) && { lesion: 'touches' as const }),
  }));
  const drawn = new Set(regions.map(({ id }) => id));

  // CerebNet may label a voxel the segmentation leaves out, so the box holds the lobules too.
  const cropped = cropTo(codes, level?.cut);
  const present = new Set(codes);
  const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).buffer;
  if (!sources.measuredOnly) {
    const layer = (meshes: readonly ScanMesh[]) =>
      writeGlb(
        meshes.map(({ region, color, positions, normals, index, attributes }) => ({
          name: region.id,
          extras: glbRegion(region),
          color,
          positions,
          normals,
          index,
          ...(attributes && { attributes }),
        })),
      );
    for (const { entry, meshes } of anatomy.atlases)
      files.set(`cortex-${entry.id}.glb`, layer(meshes));
    files.set('structures.glb', layer(anatomy.structures));
    if (level) files.set(`${SUBREGION_LEVEL}.glb`, layer([...level.meshes, ...borrowed]));
    files.set(
      'tissue-envelopes.glb',
      writeGlb(
        anatomy.envelopes.map(({ hemisphere, boundary, positions, normals, index }) => ({
          name: `${hemisphere}:${boundary}`,
          extras: { hemisphere, boundary },
          nodeExtras: false,
          positions,
          normals,
          index,
        })),
      ),
    );

    const tissues = tissueLabels(drawn);
    const [mri, segmentation, ...cuts] = await Promise.all([
      sources.mri ?? scanVolume(t1),
      volumeFile('aseg.volume', cropped.take(codes), cropped.shape, cropped.corner),
      ...anatomy.atlases.map(async (atlas) => {
        const { labels, cut } = atlasCut(atlas, codes, tissues, drawn);
        const file = `tissues-${atlas.entry.id}.volume`;
        const volume = await volumeFile(file, cropped.take(cut), cropped.shape, cropped.corner);
        return { id: atlas.entry.id, file, ...volume, labels: [...tissues, ...labels] };
      }),
    ]);
    // A copy: the files are handed over, and the scan may be written again.
    files.set('mri.volume', mri.compressed.slice(0));
    files.set('aseg.volume', segmentation.compressed);
    if (level) {
      // The Desikan-Killiany cut, and the lobules' labels where they lie.
      const desikan = anatomy.atlases.find(({ entry }) => entry.id === 'desikan');
      if (!desikan) throw new Error('The anatomy has no Desikan-Killiany atlas');
      const { labels, cut } = atlasCut(desikan, codes, tissues, drawn);
      const offset = tissues.length + labels.length - 1;
      for (let voxel = 0; voxel < cut.length; voxel++)
        if (level.cut[voxel]) cut[voxel] = offset + level.cut[voxel]!;
      const file = `tissues-${SUBREGION_LEVEL}.volume`;
      const volume = await volumeFile(file, cropped.take(cut), cropped.shape, cropped.corner);
      cuts.push({
        id: SUBREGION_LEVEL,
        file,
        ...volume,
        labels: [...tissues, ...labels, ...level.labels],
      });
    }
    for (const { file, compressed } of cuts) files.set(file, compressed);
    files.set(
      'volumes.json',
      json({
        schema_version: 1,
        coordinate_system: 'FreeSurfer surface RAS (tkregister), millimeters',
        // Where the conformed grid lies on the reader's scan: what the export places its files by.
        grid_to_scanner_ras_mm: sources.voxelToWorld,
        mri: mri.record,
        segmentation: segmentation.record,
        labels: Object.fromEntries(
          [...present]
            .sort((a, b) => a - b)
            .map((code) => {
              if (!code) return [0, { name: 'Unknown', color: [0, 0, 0] }];
              if (isCortex(code)) {
                const { name, color } = DESIKAN_LABELS.get(code % 1000)!;
                return [code, { name: `ctx-${code < 2000 ? 'lh' : 'rh'}-${name}`, color }];
              }
              return [code, asegLabel(code)!];
            }),
        ),
        display: MRI_DISPLAY,
      }),
    );
    files.set(
      'tissue-labels.json',
      json({
        schema_version: 1,
        atlases: Object.fromEntries(
          cuts.map(({ id, record, labels }) => [id, { ...record, labels }]),
        ),
      }),
    );
  }
  const atlasIds = anatomy.atlases.map(({ entry }) => entry.id);
  const domains = scanDomains(sources.domains.data, drawn, atlasIds);
  files.set('neuropsych-domains.json', json(domains));
  const tables = scanTables(
    sources.tables,
    new Map(regions.map((region) => [region.id, region])),
    domains,
    Boolean(anatomy.networks),
  );
  for (const { entry, data } of Object.values(tables)) files.set(entry.file, json(data));
  files.set('disorder-effects.json', json(scanDisorders(sources.disorders.data, drawn)));

  const { field_ranges: _ranges, ...appearance } = sources.appearance;
  const structures = anatomy.structures.length;
  const millimetres = (value: number) => +value.toFixed(3);
  const mean = (side: 'left' | 'right') => {
    const value = anatomy.thickness!.hemispheres[side].mean_mm;
    return value === null ? null : millimetres(value);
  };
  const measured = sources.statistics();
  const subject = measured.cortex === 'subject';
  const lesioned = Boolean(measured.lesion);
  // A lesion of the deep structures or the cerebellum leaves the maps of the cortex whole.
  const opened = Boolean(anatomy.inLesion);
  const onFilled = measured.lesion?.filled ? ', fitted to it with its lesion filled' : '';
  const statistics = {
    ...measured,
    ...(inCsf.size > 0 && { csf_caudate: true as const }),
    // A subject's Desikan-Killiany is its own annotation; a scan's is fsaverage's once registered.
    unparcelled:
      subject && measured.surfaces
        ? unparcelledShare(regions, measured.surfaces)
        : (anatomy.unparcelled ?? null),
    thickness: anatomy.thickness
      ? {
          hemispheres: {
            left: mean('left'),
            right: mean('right'),
          },
          regions: Object.fromEntries<[number, number]>(
            anatomy.atlases.flatMap(({ meshes }) =>
              meshes.flatMap(({ region, thickness }) =>
                thickness?.region
                  ? [
                      [
                        region.id,
                        [millimetres(thickness.region[0]), millimetres(thickness.region[1])],
                      ],
                    ]
                  : [],
              ),
            ),
          ),
        }
      : null,
    // A scan's regional volumes were too far from FreeSurfer's on the test heads to be given.
    gray_volumes:
      subject && anatomy.thickness
        ? Object.fromEntries<number>(
            anatomy.atlases.flatMap(({ meshes }) =>
              meshes.flatMap(({ region, thickness }) =>
                thickness && thickness.volume !== null
                  ? [[region.id, millimetres(thickness.volume)]]
                  : [],
              ),
            ),
          )
        : null,
  };
  if (anatomy.sulc) {
    // Per vertex of the surfaces, for the export (export.ts).
    const { left, right } = anatomy.sulc.fields;
    const sulc = new Float32Array(left.length + right.length);
    sulc.set(left);
    sulc.set(right, left.length);
    files.set(VERTEX_SULC_FILE, sulc.buffer);
  }
  if (sources.surfaces) {
    // Per vertex of the surfaces as given, in millimetres, for the export (export.ts).
    const { lh, rh } = sources.surfaces;
    for (const surface of ['white', 'pial', 'sphere'] as const) {
      const [left, right] = [lh[surface], rh[surface]];
      if (!left && !right) continue;
      if (!left || !right) throw new Error(`One hemisphere has no ${surface} surface`);
      const both = new Float32Array(left.length + right.length);
      both.set(left);
      both.set(right, left.length);
      files.set(vertexSurfaceFile(surface), both.buffer);
    }
  }
  const provenance =
    sources.archive?.provenance ??
    scanProvenance(
      statistics,
      sources.segmentation,
      sources.voxelToWorld,
      anatomy.atlases.map(({ entry }) => entry),
      await browserRuntime(),
    );
  files.set(PROVENANCE_FILE, json(provenance));
  const review = scanCautions(statistics).some((code) => code !== 'registration-outside-tested');
  // Each atlas's label at every surface vertex, from which the viewer cuts its parcel solids: the
  // labels are given with the measures, once checked against the parcels drawn.
  const ribbons = new Map<string, Record<string, unknown>>();
  const ribbonLabels = new Map<string, { atlas: ScanAtlas; labels: ArrayBuffer }>();
  if (anatomy.thickness) {
    files.set('cortical-thickness.json', json({ regions: statistics.thickness!.regions }));
    for (const { entry, meshes } of anatomy.atlases) {
      files.set(
        `thickness-${entry.id}.field`,
        vertexField(meshes, ({ thickness }) => thickness?.bytes, 'thickness'),
      );
    }
    // Per vertex of the fitted surfaces, for the export (export.ts).
    const { left, right } = anatomy.thickness.fields;
    const thickness = new Float32Array(left.length + right.length);
    thickness.set(left);
    thickness.set(right, left.length);
    files.set(VERTEX_THICKNESS_FILE, thickness.buffer);
    for (const { entry, vertexLabels } of anatomy.atlases) {
      if (!vertexLabels) throw new Error(`${entry.id} has no vertex labels on a fitted cortex`);
      const both = new Int16Array(vertexLabels.left.length + vertexLabels.right.length);
      both.set(vertexLabels.left);
      both.set(vertexLabels.right, vertexLabels.left.length);
      // An annotation has no name for a vertex the lesion takes: it is unlabelled there.
      const labels = both.map((label) => (label === IN_LESION ? -1 : label));
      files.set(vertexLabelsFile(entry.id), labels.buffer);
    }
    for (const atlas of anatomy.atlases) {
      const { labels, ...record } = scanRibbonLabels(atlas, anatomy.envelopes);
      const file = ribbonLabelsFile(atlas.entry.id);
      ribbonLabels.set(file, { atlas, labels: labels.buffer });
      ribbons.set(atlas.entry.id, {
        file,
        ...record,
        source:
          'The atlas’s label at each vertex of the pial and white surfaces; a triangle belongs to the parcel holding most of its vertices',
      });
    }
    for (const { entry, meshes } of anatomy.atlases) {
      const vertices = new Uint32Array(vertexCount(meshes));
      let at = 0;
      for (const { region, native, positions } of meshes) {
        if (native?.length !== positions.length / 3)
          throw new Error(`${region.id} has no surface vertex at each vertex`);
        vertices.set(native, at);
        at += native.length;
      }
      files.set(nativeVerticesFile(entry.id), vertices.buffer);
    }
  }
  const fieldFiles = (name: (atlas: string) => string) =>
    Object.fromEntries(
      anatomy.atlases.map(({ entry, meshes }) => [
        entry.id,
        { file: name(entry.id), vertex_count: vertexCount(meshes) },
      ]),
    );
  let languageVolume;
  if (anatomy.maps) {
    for (const { entry, meshes } of anatomy.atlases) {
      files.set(
        networks17Field(entry.id),
        vertexField(meshes, ({ maps }) => maps?.networks17, 'Yeo 17-network'),
      );
      files.set(
        languageField(entry.id),
        vertexField(meshes, ({ maps }) => maps?.language, 'language value'),
      );
      files.set(
        bodyField(entry.id),
        vertexField(meshes, ({ maps }) => maps?.body, 'body-map code'),
      );
    }
    files.set(
      NETWORKS_17_FILE,
      json({
        regions: Object.fromEntries(
          anatomy.atlases.flatMap(({ meshes }) =>
            meshes.flatMap(({ region, maps }) =>
              maps?.counts17.length ? [[region.id, maps.counts17]] : [],
            ),
          ),
        ),
      }),
    );
    const { voxels, values } = anatomy.maps.language.ribbon;
    const grid = new Uint8Array(codes.length);
    voxels.forEach((voxel, n) => (grid[voxel] = values[n]!));
    languageVolume = await volumeFile(
      LANGUAGE_VOLUME,
      cropped.take(grid),
      cropped.shape,
      cropped.corner,
    );
    files.set(LANGUAGE_VOLUME, languageVolume.compressed);
  }
  const manifest = (template?: TemplateSpace) =>
    json({
      schema_version: 1,
      anatomy: {
        id: SCAN_ANATOMY,
        subject: 'your-scan',
        display_name: 'Your scan',
        label: 'Your scan, processed in this browser',
        individual: true,
        reconstruction: sources.segmentation,
      },
      coordinate_system: {
        units: 'meters',
        x: 'right',
        y: 'superior',
        z: 'posterior',
        source: 'surface RAS (tkregister)',
        from_surface_ras_mm: [
          [0.001, 0, 0, 0],
          [0, 0, 0.001, 0],
          [0, -0.001, 0, 0],
          [0, 0, 0, 1],
        ],
      },
      appearance: anatomy.sulc
        ? { ...appearance, field_ranges: { _SULC: anatomy.sulc.range_mm } }
        : appearance,
      atlases: anatomy.atlases.map(({ entry, meshes }) => ({
        ...entry,
        file: `cortex-${entry.id}.glb`,
        region_count: meshes.filter(({ region }) => region.kind === 'cortex').length,
        ...(anatomy.thickness && {
          native_vertices: {
            file: nativeVerticesFile(entry.id),
            vertex_count: vertexCount(meshes),
          },
          ribbon_labels: ribbons.get(entry.id),
        }),
      })),
      detail_levels: [
        {
          id: 'aseg',
          label: 'Subcortical segmentation',
          file: 'structures.glb',
          region_count: structures,
          voxel_to_surface_ras_mm: VOXEL_TO_SURFACE,
          voxel_size_mm: [1, 1, 1],
          display_geometry: DISPLAY_GEOMETRY,
        },
        ...(level
          ? [
              {
                id: SUBREGION_LEVEL,
                label: level.label,
                file: `${SUBREGION_LEVEL}.glb`,
                region_count: level.meshes.length + borrowed.length,
                voxel_to_surface_ras_mm: VOXEL_TO_SURFACE,
                voxel_size_mm: [1, 1, 1],
                display_geometry: DISPLAY_GEOMETRY,
              },
            ]
          : []),
      ],
      regions,
      solid_envelopes: {
        file: 'tissue-envelopes.glb',
        source: subject
          ? 'FreeSurfer’s pial and white surfaces of each hemisphere, read from the subject’s folder'
          : statistics.surfaces
            ? `TopoFit’s pial and white surfaces of each hemisphere${onFilled}`
            : 'Marching cubes of each hemisphere’s labels with and without its cortex, smoothed as the structures are',
      },
      volumes: { file: 'volumes.json' },
      tissues: { file: 'tissue-labels.json' },
      cut_atlases: [
        ...anatomy.atlases.map(({ entry: { id, label, citation } }) => ({
          id,
          label,
          citation,
          surface: true,
        })),
        ...(level
          ? [
              {
                id: SUBREGION_LEVEL,
                label: level.label,
                citation: level.citation,
                surface: false,
                procedure: 'subject-segmentation',
              },
            ]
          : []),
      ],
      ...(anatomy.networks && { networks: anatomy.networks }),
      ...(anatomy.maps && {
        networks_17: {
          ...anatomy.maps.networks17.entry,
          method:
            'Each vertex takes the Yeo 17-network of the Schaefer2018 parcel it carries, read through the pairing of the parcellation’s 7- and 17-network orders on fsaverage; never interpolated',
          composition:
            'Counts of a cortical parcel’s assigned vertices per network. Unassigned vertices are left out; these are not surface areas.',
          file: NETWORKS_17_FILE,
          files: fieldFiles(networks17Field),
          encoding: { unassigned: 0 },
          assigned_vertices: anatomy.maps.networks17.assigned,
        },
        language_network: {
          ...anatomy.maps.language.entry,
          method: `Each cortex vertex takes the LanA value of its nearest fsaverage vertex on its registered sphere; the medial wall, which Desikan-Killiany leaves unlabelled, is 0. On the linked MRI each cortex voxel takes the value of its nearest pial or white vertex. Areas are on the mid-thickness surface, and ${opened ? `the cortex a lesion takes is left out, so no left share is given` : `the left share is the left hemisphere’s part of the value summed over cortex area`}. The checks a published anatomy’s map must pass are not run on a scan`,
          files: fieldFiles(languageField),
          hemispheres: anatomy.maps.language.hemispheres,
          left_share: anatomy.maps.language.left_share,
          ...(opened && { lesion: true }),
          validation: {},
          volume: languageVolume!.record,
        },
        body_map: {
          ...anatomy.maps.body.entry,
          method: `Each group map is read at every fsaverage vertex’s MNI152 coordinate from registration fusion (RF-ANTs), linearly interpolated, and each vertex of this scan takes its nearest fsaverage vertex on its registered sphere. On the central strip, the cortex vertices Destrieux labels ${BODY_STRIP.slice(0, -1).join(', ')} or ${BODY_STRIP.at(-1)}, a vertex takes the movement whose z is largest among the opposite foot, the opposite hand and the tongue, where that z reaches ${anatomy.maps.body.entry.floor.z} (Cohen’s d ${anatomy.maps.body.entry.floor.d} over ${anatomy.maps.body.entry.people} people); every other vertex is 0. Areas are on the mid-thickness surface${opened ? ', without the cortex a lesion takes' : ''}. The criteria a published anatomy’s map must pass are not run on a scan`,
          files: fieldFiles(bodyField),
          hemispheres: anatomy.maps.body.hemispheres,
          ...(opened && { lesion: true }),
          validation: {},
        },
      }),
      neuropsych_domains: { ...sources.domains.entry, file: 'neuropsych-domains.json' },
      disorder_effects: { ...sources.disorders.entry, file: 'disorder-effects.json' },
      ...Object.fromEntries(Object.entries(tables).map(([key, { entry }]) => [key, entry])),
      ...(anatomy.thickness && {
        cortical_thickness: {
          label: 'Cortical thickness',
          ...(subject
            ? {
                source: 'FreeSurfer’s thickness of this subject (surf/?h.thickness)',
                method:
                  'FreeSurfer’s thickness at each vertex, as recon-all wrote it; a vertex it gives none is unmeasured. Each region’s mean and standard deviation are over its measured vertices',
              }
            : {
                source: `TopoFit’s white and pial surfaces of this scan${onFilled}`,
                method: `At each vertex, the mean of the distance from its white position to the nearest pial vertex and from its pial position to the nearest white vertex, FreeSurfer’s measure taken between vertices; a vertex with no cortical label between the surfaces${lesioned ? `, in the lesion or within ${UNMEASURED_MM} mm of it` : ''} is unmeasured. Each region’s mean and standard deviation are over its measured vertices`,
              }),
          file: 'cortical-thickness.json',
          files: fieldFiles((atlas) => `thickness-${atlas}.field`),
          encoding: THICKNESS_ENCODING,
          display_range_mm: anatomy.thickness.display_range_mm,
          measured_vertices: {
            left: anatomy.thickness.hemispheres.left.vertices,
            right: anatomy.thickness.hemispheres.right.vertices,
          },
          validation: {},
        },
      }),
      // Read between the pial and white surfaces, which only a fitted cortex has vertex for vertex.
      ...(anatomy.thickness && {
        coordinate_spaces: scannerSpaces(sources.voxelToWorld, cropped, template),
      }),
      scan_statistics: {
        file: STATISTICS_FILE,
        ...(review && { review }),
        outside_tested:
          statistics.registration !== null && fitOutsideTested(statistics.registration),
        cortex: statistics.cortex,
        input_file: statistics.input.file,
        ...(statistics.lesion && { lesion: statistics.lesion.from }),
        ...(sources.archive && { archive: sources.archive.name }),
      },
    });
  files.set('manifest.json', manifest());
  if (structures !== new Set(STRUCTURE_CODES.filter((code) => present.has(code))).size) {
    throw new Error('A labelled structure has no mesh');
  }
  return {
    files,
    measure({ quality, template, partial_volumes, mean_thickness, freesurfer }) {
      const given = new Map<string, ArrayBuffer>();
      for (const [path, bytes] of freesurfer ?? []) given.set(freesurferFile(path), bytes);
      for (const [file, { atlas, labels }] of ribbonLabels) {
        checkRibbonCut(atlas, anatomy.envelopes);
        given.set(file, labels);
      }
      if (template?.space) given.set(template.space.field.file, template.file);
      if (template) given.set('manifest.json', manifest(template));
      const { unparcelled, thickness, gray_volumes, ...rest } = statistics;
      given.set(
        STATISTICS_FILE,
        json({
          ...rest,
          ...(partial_volumes && { partial_volumes }),
          quality,
          unparcelled,
          thickness:
            thickness && mean_thickness ? { ...thickness, hemispheres: mean_thickness } : thickness,
          gray_volumes,
          surface_measures: anatomy.thickness
            ? surfaceMeasures(
                anatomy,
                sources.surfaces!,
                olderFolder(measured)
                  ? OLDER_FOLDER_COLUMNS
                  : subject
                    ? SUBJECT_SURFACE_COLUMNS
                    : SCAN_SURFACE_COLUMNS,
              )
            : null,
        } satisfies ScanStatistics),
      );
      return given;
    },
  };
}
