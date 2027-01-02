/**
 * Brainstem sections (scripts/build_brainstem_sections.py): Luxol fast blue sections of one
 * NextBrain donor's half brainstem, midbrain to medulla, with that donor's own labels as outlines.
 * The index lists the levels from rostral to caudal and the regions whose detail shows them.
 */
import type { Region } from '../../types/index.ts';
import { readHistologyAsset } from '../assets/histology-assets.ts';
import { donorCode } from './donor-sections.ts';

const DIRECTORY = 'nextbrain-brainstem';

export interface BrainstemIndex {
  levels: string[];
  /** The level each region opens on, by the region's id without its side. */
  regions: Record<string, string>;
}

export interface BrainstemStructure {
  id: string;
  /** The donor's label as an SVG path in picture pixels. */
  outline: string;
  /** Where its number stands, inside the structure. */
  at: [number, number];
}

export interface BrainstemLevel {
  donor: number;
  case: string;
  side: 'left' | 'right';
  block: number;
  section: number;
  pixels: number;
  field_mm: number;
  /** From the front of the brainstem to the back. */
  structures: BrainstemStructure[];
}

/** The smallest structure whose outline holds a picture point; a hole in an outline is outside it. */
export function structureAt(
  structures: readonly BrainstemStructure[],
  x: number,
  y: number,
): string | null {
  let found: string | null = null;
  let smallest = Infinity;
  for (const { id, outline } of structures) {
    let inside = false;
    let area = 0;
    for (const contour of outline.split('M').slice(1)) {
      const points = contour
        .replace('Z', '')
        .split('L')
        .map((point) => point.split(',').map(Number) as [number, number]);
      let [fromX, fromY] = points.at(-1)!;
      for (const [toX, toY] of points) {
        // A hole runs the other way around, so its area is taken off.
        area += (fromX * toY - toX * fromY) / 2;
        if (fromY > y !== toY > y && x < fromX + ((y - fromY) / (toY - fromY)) * (toX - fromX)) {
          inside = !inside;
        }
        [fromX, fromY] = [toX, toY];
      }
    }
    if (inside && Math.abs(area) < smallest) [found, smallest] = [id, Math.abs(area)];
  }
  return found;
}

/** A region as the index names it, without its side. */
export function brainstemKey(region: Region): string {
  const code = donorCode(region);
  return code == null ? region.id.replace(/:(left|right):/, ':') : `nextbrain:${code}`;
}

/** The level a region opens on, or null for a region that shows no brainstem section. */
export const brainstemLevelOf = (region: Region | null, index: BrainstemIndex): string | null =>
  (region && index.regions[brainstemKey(region)]) ?? null;

export function parseBrainstemIndex(value: unknown): BrainstemIndex {
  const index = value as BrainstemIndex | null;
  const valid =
    Array.isArray(index?.levels) &&
    index.levels.length > 0 &&
    index.levels.every((level) => typeof level === 'string') &&
    typeof index.regions === 'object' &&
    index.regions !== null &&
    Object.values(index.regions).every((level) => index.levels.includes(level));
  if (!valid) throw new Error('Brainstem section index is malformed');
  return index;
}

export function parseBrainstemLevel(value: unknown, id: string): BrainstemLevel {
  const level = value as BrainstemLevel | null;
  const valid =
    Number.isInteger(level?.donor) &&
    level!.donor >= 1 &&
    level!.donor <= 5 &&
    typeof level!.case === 'string' &&
    level!.case.length > 0 &&
    (level!.side === 'left' || level!.side === 'right') &&
    Number.isInteger(level!.block) &&
    Number.isInteger(level!.section) &&
    Number.isInteger(level!.pixels) &&
    level!.pixels > 0 &&
    level!.field_mm > 0 &&
    Array.isArray(level!.structures) &&
    level!.structures.length > 0 &&
    level!.structures.every(
      ({ id, outline, at }) =>
        typeof id === 'string' &&
        typeof outline === 'string' &&
        outline.startsWith('M') &&
        Array.isArray(at) &&
        at.length === 2 &&
        at.every((value) => value >= 0 && value <= level!.pixels),
    );
  if (!valid) throw new Error(`Brainstem section ${id} is malformed`);
  return level!;
}

async function json(file: string): Promise<unknown> {
  return JSON.parse(new TextDecoder().decode(await readHistologyAsset(`${DIRECTORY}/${file}`)));
}

let index: Promise<BrainstemIndex> | null = null;

/** Read once; a failed read is tried again by the next call. */
export function brainstemIndex(): Promise<BrainstemIndex> {
  index ??= json('index.json')
    .then(parseBrainstemIndex)
    .catch((error: unknown) => {
      index = null;
      throw error;
    });
  return index;
}

/** Whether a region shows the brainstem level, and the level outlines the structure. */
export async function publishesSection(
  region: Region,
  { level, structure }: { level: string; structure: string | null },
): Promise<boolean> {
  const published = await brainstemIndex();
  if (!brainstemLevelOf(region, published) || !published.levels.includes(level)) return false;
  if (structure === null) return true;
  const { structures } = parseBrainstemLevel(await json(`${level}.json`), level);
  return structures.some(({ id }) => id === structure);
}

/** A level's record and its picture, decoded from the verified bytes. */
export async function readBrainstemLevel(
  id: string,
): Promise<{ level: BrainstemLevel; picture: ImageBitmap }> {
  const [record, image] = await Promise.all([
    json(`${id}.json`),
    readHistologyAsset(`${DIRECTORY}/${id}.webp`),
  ]);
  const level = parseBrainstemLevel(record, id);
  return { level, picture: await createImageBitmap(new Blob([image], { type: 'image/webp' })) };
}
