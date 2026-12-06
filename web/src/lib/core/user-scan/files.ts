// The reader's anatomy as the files a published anatomy is served as, built in memory.
import type { Region } from '../../types/index.ts';
import { SCAN_ANATOMY } from '../assets/local-anatomy.ts';
import {
  GRID,
  STRUCTURE_CODES,
  VOXEL_TO_SURFACE,
  surfaceRas,
  type CutLabel,
  type ScanAnatomy,
  type ScanAtlas,
  type ScanMesh,
} from './anatomy.ts';
import { writeGlb } from './glb.ts';
import { boxOf, labelBoxes, SMOOTHING } from './mesh.ts';
import { ASEG_LABELS, DESIKAN_LABELS, asegSide, isCortex, regionId } from './mindsnap.ts';
import { fitOutsideTested, STATISTICS_FILE, type ScanStatistics } from './statistics.ts';

/** CDMD's MRI window, which the scan's bytes are scaled to (`WHITE_MATTER_BYTE`). */
const MRI_DISPLAY = {
  field_of_view_mm: 256,
  texture_size: 512,
  window_center: 94,
  window_width: 188,
};

type Json = Record<string, unknown>;

/** A published companion: its manifest entry and its file's contents. */
export interface Companion<T = Json> {
  entry: Json;
  data: T;
}

interface Domains extends Json {
  regions: Record<string, unknown>;
  region_atlases: string[];
  atlas_regions: Record<string, Record<string, unknown>>;
  share_atlases: string[];
  share_regions: Record<string, Record<string, unknown>>;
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
  anatomy: ScanAnatomy;
  /** The open anatomy's appearance; its field ranges are dropped, the scan's fields being raw. */
  appearance: Json;
  domains: Companion<Domains>;
  disorders: Companion<Disorders>;
  /** What segmented it, for the provenance panel. */
  segmentation: string;
  /** The Statistics sheet's record, asked for once every file but the manifest is written. */
  statistics: () => ScanStatistics;
}

const pick = (object: object, keys: Iterable<string>) => {
  const kept = new Set(keys);
  return Object.fromEntries(Object.entries(object).filter(([key]) => kept.has(key)));
};

/**
 * The domain partition on the scan's regions and atlases: scores and shares of the regions it draws.
 * Teaching units have no region here.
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
  return {
    ...published,
    units: {},
    regions: pick(published.regions, regions),
    region_atlases: regionAtlases,
    atlas_regions: narrowed(published.atlas_regions, regionAtlases),
    share_atlases: shareAtlases,
    share_regions: narrowed(published.share_regions, shareAtlases),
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

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function gzip(bytes: Uint8Array): Promise<ArrayBuffer> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

/** A volume file and its record, as `volumes.json` and `tissue-labels.json` publish one. */
async function volumeFile(
  file: string,
  data: Uint8Array | Uint16Array,
  shape: readonly number[],
  corner: readonly number[],
) {
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const compressed = await gzip(bytes);
  const [x, y, z] = corner as [number, number, number];
  const translation = surfaceRas(x, y, z);
  return {
    compressed,
    record: {
      file,
      shape,
      dtype: data instanceof Uint8Array ? '|u1' : '<u2',
      order: 'F',
      compression: 'gzip',
      byte_length: bytes.byteLength,
      sha256: await sha256(compressed),
      decoded_sha256: await sha256(bytes.slice().buffer),
      voxel_to_surface_ras_mm: VOXEL_TO_SURFACE.map((row, r) =>
        r < 3 ? [row[0], row[1], row[2], translation[r]] : [...row],
      ),
      voxel_spacing_mm: [1, 1, 1],
    },
  };
}

/** The labelled box of the grid, and a volume's voxels inside it. */
function cropTo(codes: Uint16Array) {
  const box = boxOf(labelBoxes(codes, GRID).values());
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

/** The cut tables' first entries: background, then every aseg tissue mindsnap labels. */
function tissueLabels(drawn: ReadonlySet<string>): CutLabel[] {
  return [
    {
      source_label_id: 0,
      name: 'Unknown',
      color: [0, 0, 0],
      hemisphere: 'midline',
      kind: 'tissue',
      region_id: null,
    },
    ...[...ASEG_LABELS].map(([code, { name, color }]) => {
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
  const tissueValue = new Map(
    tissues.map(({ source_label_id }, value) => [source_label_id, value]),
  );
  if (atlas.ribbon) {
    const { voxels, values, labels } = atlas.ribbon;
    const cut = Uint16Array.from(codes, (code) => (isCortex(code) ? 0 : tissueValue.get(code)!));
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
  const cortexValue = new Map(
    labels.map(({ hemisphere, source_label_id }, value) => [
      (hemisphere === 'left' ? 1000 : 2000) + source_label_id,
      tissues.length + value,
    ]),
  );
  const cut = Uint16Array.from(codes, (code) =>
    isCortex(code) ? cortexValue.get(code)! : tissueValue.get(code)!,
  );
  return { labels, cut };
}

const glbRegion = (region: Region) => ({
  ...pick(region, ['id', 'label', 'source_name', 'atlas', 'hemisphere', 'source_label_id', 'kind']),
  region_id: region.id,
});

/** Every file of the reader's anatomy by name, its manifest among them. */
export async function scanFiles(sources: ScanSources): Promise<Map<string, ArrayBuffer>> {
  const { codes, t1, anatomy } = sources;
  const files = new Map<string, ArrayBuffer>();
  const regions = [...anatomy.atlases.flatMap(({ meshes }) => meshes), ...anatomy.structures].map(
    ({ region }) => region,
  );
  const drawn = new Set(regions.map(({ id }) => id));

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

  const cropped = cropTo(codes);
  const tissues = tissueLabels(drawn);
  const [mri, segmentation, ...cuts] = await Promise.all([
    volumeFile('mri.volume', t1, GRID, [0, 0, 0]),
    volumeFile('aseg.volume', cropped.take(codes), cropped.shape, cropped.corner),
    ...anatomy.atlases.map(async (atlas) => {
      const { labels, cut } = atlasCut(atlas, codes, tissues, drawn);
      const file = `tissues-${atlas.entry.id}.volume`;
      const volume = await volumeFile(file, cropped.take(cut), cropped.shape, cropped.corner);
      return { id: atlas.entry.id, file, ...volume, labels: [...tissues, ...labels] };
    }),
  ]);
  files.set('mri.volume', mri.compressed);
  files.set('aseg.volume', segmentation.compressed);
  for (const { file, compressed } of cuts) files.set(file, compressed);
  const present = new Set(codes);
  const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).buffer;
  files.set(
    'volumes.json',
    json({
      schema_version: 1,
      coordinate_system: 'FreeSurfer surface RAS (tkregister), millimeters',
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
            return [code, ASEG_LABELS.get(code)!];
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
  const atlasIds = anatomy.atlases.map(({ entry }) => entry.id);
  files.set('neuropsych-domains.json', json(scanDomains(sources.domains.data, drawn, atlasIds)));
  files.set('disorder-effects.json', json(scanDisorders(sources.disorders.data, drawn)));

  const { field_ranges: _ranges, ...appearance } = sources.appearance;
  const structures = anatomy.structures.length;
  const statistics = sources.statistics();
  files.set(
    'manifest.json',
    json({
      schema_version: 1,
      anatomy: {
        id: SCAN_ANATOMY,
        subject: 'your-scan',
        display_name: 'Your scan',
        label: 'Your scan, segmented in this browser',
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
      appearance,
      atlases: anatomy.atlases.map(({ entry, meshes }) => ({
        ...entry,
        file: `cortex-${entry.id}.glb`,
        region_count: meshes.filter(({ region }) => region.kind === 'cortex').length,
      })),
      detail_levels: [
        {
          id: 'aseg',
          label: 'Subcortical segmentation',
          file: 'structures.glb',
          region_count: structures,
          voxel_to_surface_ras_mm: VOXEL_TO_SURFACE,
          voxel_size_mm: [1, 1, 1],
          display_geometry: {
            method:
              'Marching cubes, then bounded Taubin smoothing that moves no voxel centre across the surface',
            iterations: SMOOTHING.iterations,
            maximum_displacement_mm: SMOOTHING.maximumDisplacement,
            source_volumes_unchanged: true,
          },
        },
      ],
      regions,
      solid_envelopes: {
        file: 'tissue-envelopes.glb',
        source: statistics.surfaces
          ? 'TopoFit’s pial and white surfaces of each hemisphere'
          : 'Marching cubes of each hemisphere’s labels with and without its cortex, smoothed as the structures are',
      },
      volumes: { file: 'volumes.json' },
      tissues: { file: 'tissue-labels.json' },
      cut_atlases: anatomy.atlases.map(({ entry: { id, label, citation } }) => ({
        id,
        label,
        citation,
        surface: true,
      })),
      ...(anatomy.networks && { networks: anatomy.networks }),
      neuropsych_domains: { ...sources.domains.entry, file: 'neuropsych-domains.json' },
      disorder_effects: { ...sources.disorders.entry, file: 'disorder-effects.json' },
      scan_statistics: {
        file: STATISTICS_FILE,
        outside_tested:
          statistics.registration !== null && fitOutsideTested(statistics.registration),
        cortex: statistics.cortex,
        input_file: statistics.input.file,
      },
    }),
  );
  if (structures !== new Set(STRUCTURE_CODES.filter((code) => present.has(code))).size) {
    throw new Error('A labelled structure has no mesh');
  }
  files.set(STATISTICS_FILE, json(statistics));
  return files;
}
