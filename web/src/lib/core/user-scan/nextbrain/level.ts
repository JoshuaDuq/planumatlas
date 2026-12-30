import { isLesion } from '../mindsnap.ts';
import type { ManifestCutAtlas, ManifestDetailLevel, Region } from '../../../types/index.ts';
import {
  localFiles,
  NEXTBRAIN_LEVEL,
  stagedFiles,
  SUBREGION_LEVEL,
} from '../../assets/local-anatomy.ts';
import type { CutLabel } from '../anatomy.ts';
import { readGlb, writeGlb } from '../glb.ts';

const LEVEL_FILE = `${NEXTBRAIN_LEVEL}.glb`;
export const CUT_FILE = `tissues-${NEXTBRAIN_LEVEL}.volume`;

/**
 * The scan's own structures the level draws beside NextBrain's, by aseg code, as the published level
 * draws the teaching set's: the ventricles and the corpus callosum, and the cerebellar cortex, which
 * CerebNet's lobules replace where the scan has them.
 */
const VENTRICLES_AND_CALLOSUM = new Set([4, 5, 14, 15, 43, 44, 251, 252, 253, 254, 255]);
const CEREBELLAR_CORTEX = new Set([8, 47]);
const CEREBELLAR_WHITE_MATTER = new Set([7, 46]);

/** What a NextBrain folder adds to a scan, whichever build of the scan it is added to. */
export interface NextbrainLevel {
  regions: Region[];
  /** NextBrain's own structures alone. */
  glb: ArrayBuffer;
  /** The manifest's entries, the level's without the count and file the scan gives it. */
  level: Omit<ManifestDetailLevel, 'file' | 'region_count'>;
  cutAtlas: ManifestCutAtlas;
  /** Its record in tissue-labels.json, and that volume's file. */
  tissues: Record<string, unknown> & { labels: CutLabel[] };
  volume: ArrayBuffer;
}

type Files = ReadonlyMap<string, ArrayBuffer>;

interface ScanManifest {
  regions: Region[];
  detail_levels: ManifestDetailLevel[];
  cut_atlases: ManifestCutAtlas[];
}

interface TissueLabels {
  atlases: Record<string, NextbrainLevel['tissues']>;
}

const read = <T>(files: Files, name: string): T => {
  const bytes = files.get(name);
  if (!bytes) throw new Error(`The scan has no ${name}`);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
};
const json = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer;

/** Whether the level draws a region of the scan beside NextBrain's own. */
function borrows({ atlas, source_label_id: code }: Region, lobules: boolean): boolean {
  if (atlas === SUBREGION_LEVEL) return !CEREBELLAR_WHITE_MATTER.has(code!);
  if (atlas !== 'aseg') return false;
  return (
    VENTRICLES_AND_CALLOSUM.has(code!) ||
    isLesion(code!) ||
    (!lobules && CEREBELLAR_CORTEX.has(code!))
  );
}

/** `files`, a build of the scan without the level, with it. */
export function withNextbrain(files: Files, added: NextbrainLevel): Map<string, ArrayBuffer> {
  const manifest = read<ScanManifest>(files, 'manifest.json');
  const tissues = read<TissueLabels>(files, 'tissue-labels.json');
  if (manifest.detail_levels.some(({ id }) => id === NEXTBRAIN_LEVEL))
    throw new Error('The scan has a NextBrain level already');
  const lobules = files.has(`${SUBREGION_LEVEL}.glb`);
  const borrowed = new Set(
    manifest.regions.filter((region) => borrows(region, lobules)).map(({ id }) => id),
  );
  const own = ['structures.glb', ...(lobules ? [`${SUBREGION_LEVEL}.glb`] : [])];
  // The lobules' file holds aseg structures of its own: each is taken once.
  const borrowedMeshes = new Map(
    own
      .flatMap((file) => readGlb(files.get(file)!))
      .filter(({ name }) => borrowed.has(name))
      .map((mesh) => [mesh.name, mesh]),
  );
  if (borrowedMeshes.size !== borrowed.size)
    throw new Error('A structure the NextBrain level borrows has no mesh');
  const meshes = [...readGlb(added.glb), ...borrowedMeshes.values()];
  return new Map([
    ...files,
    [LEVEL_FILE, writeGlb(meshes)],
    [CUT_FILE, added.volume],
    [
      'manifest.json',
      json({
        ...manifest,
        detail_levels: [
          ...manifest.detail_levels,
          { ...added.level, file: LEVEL_FILE, region_count: meshes.length },
        ],
        regions: [
          ...manifest.regions.map((region) =>
            borrowed.has(region.id)
              ? { ...region, also_drawn_in: [...(region.also_drawn_in ?? []), NEXTBRAIN_LEVEL] }
              : region,
          ),
          ...added.regions,
        ],
        cut_atlases: [...manifest.cut_atlases, added.cutAtlas],
      }),
    ],
    [
      'tissue-labels.json',
      json({ ...tissues, atlases: { ...tissues.atlases, [NEXTBRAIN_LEVEL]: added.tissues } }),
    ],
  ]);
}

/** The level a scan's files hold, or null. */
function nextbrainOf(files: Files): NextbrainLevel | null {
  const volume = files.get(CUT_FILE);
  if (!volume) return null;
  const { regions, detail_levels, cut_atlases } = read<ScanManifest>(files, 'manifest.json');
  const {
    file: _file,
    region_count: _count,
    ...level
  } = detail_levels.find(({ id }) => id === NEXTBRAIN_LEVEL)!;
  const own = regions.filter(({ atlas }) => atlas === NEXTBRAIN_LEVEL);
  const ids = new Set(own.map(({ id }) => id));
  return {
    regions: own,
    glb: writeGlb(readGlb(files.get(LEVEL_FILE)!).filter(({ name }) => ids.has(name))),
    level,
    cutAtlas: cut_atlases.find(({ id }) => id === NEXTBRAIN_LEVEL)!,
    tissues: read<TissueLabels>(files, 'tissue-labels.json').atlases[NEXTBRAIN_LEVEL]!,
    volume,
  };
}

/** `files`, a later build of the open scan, with the level the scan holds: no build makes it. */
export function withScanNextbrain(files: Files): Files {
  const held = nextbrainOf(stagedFiles() ?? localFiles() ?? new Map());
  return held ? withNextbrain(files, held) : files;
}

/** `files` without the level, as a folder added again replaces it. */
export function withoutNextbrain(files: Files): Files {
  if (!files.has(CUT_FILE)) return files;
  const manifest = read<ScanManifest>(files, 'manifest.json');
  const tissues = read<TissueLabels>(files, 'tissue-labels.json');
  const { [NEXTBRAIN_LEVEL]: _nextbrain, ...atlases } = tissues.atlases;
  const kept = new Map(files);
  kept.delete(LEVEL_FILE);
  kept.delete(CUT_FILE);
  kept.set(
    'manifest.json',
    json({
      ...manifest,
      detail_levels: manifest.detail_levels.filter(({ id }) => id !== NEXTBRAIN_LEVEL),
      regions: manifest.regions
        .filter(({ atlas }) => atlas !== NEXTBRAIN_LEVEL)
        .map(({ also_drawn_in: levels, ...region }) => {
          const others = levels?.filter((id) => id !== NEXTBRAIN_LEVEL) ?? [];
          return others.length ? { ...region, also_drawn_in: others } : region;
        }),
      cut_atlases: manifest.cut_atlases.filter(({ id }) => id !== NEXTBRAIN_LEVEL),
    }),
  );
  kept.set('tissue-labels.json', json({ ...tissues, atlases }));
  return kept;
}
