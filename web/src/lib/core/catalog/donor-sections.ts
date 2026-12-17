/**
 * Donor sections (scripts/build_donor_sections.py): for a NextBrain label, one Luxol fast blue
 * section from one of NextBrain's five donor hemispheres, with that donor's own label as an
 * outline. The index lists the labels that have a plate; a plate is its record and its WebP.
 */
import type { Region } from '../../types/index.ts';
import { readHistologyAsset } from '../assets/histology-assets.ts';

const DIRECTORY = 'nextbrain-donors';
/** NextBrain's right-hemisphere labels repeat the left's code offset by this. */
const HEMISPHERE_OFFSET = 10000;
const ORIENTATIONS = ['coronal', 'axial', 'sagittal'] as const;

export interface DonorPlate {
  donor: number;
  case: string;
  side: 'left' | 'right';
  block: number;
  section: number;
  orientation: (typeof ORIENTATIONS)[number];
  /** The orientation letters at the picture's top and right edges. */
  up: 'S' | 'A';
  right: 'R' | 'A';
  pixels: number;
  field_mm: number;
  /** The donor's label as an SVG path in picture pixels. */
  outline: string;
  /** For a region Planum merges, the donor's labels the outline joins. */
  joins?: number[];
}

const SCALE_BARS_MM = [0.5, 1, 2, 5, 10, 20] as const;

/** The scale bar for a shown field this wide: the shortest at least 22% of it. */
export function scaleBarMm(fieldMm: number): number {
  return SCALE_BARS_MM.find((mm) => mm >= fieldMm * 0.22) ?? SCALE_BARS_MM.at(-1)!;
}

/** The middle of an outline's bounding box, in picture pixels. */
export function outlineCentre(outline: string): { x: number; y: number } {
  const values = outline.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  const xs = values.filter((_, index) => index % 2 === 0);
  const ys = values.filter((_, index) => index % 2 === 1);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
}

/** The NextBrain code a region's donor section is filed under, or null for any other atlas. */
export function donorCode(region: Region | null): number | null {
  if (region?.atlas !== 'nextbrain' || region.source_label_id == null) return null;
  return region.source_label_id % HEMISPHERE_OFFSET;
}

function json(buffer: ArrayBuffer): unknown {
  return JSON.parse(new TextDecoder().decode(buffer));
}

export function parseIndex(value: unknown): ReadonlySet<number> {
  const plates = (value as { plates?: unknown } | null)?.plates;
  if (!plates || typeof plates !== 'object') throw new Error('Donor section index has no plates');
  return new Set(
    Object.keys(plates).map((key) => {
      const code = Number(key);
      if (!Number.isInteger(code) || code <= 0) throw new Error(`Donor section index lists ${key}`);
      return code;
    }),
  );
}

export function parsePlate(value: unknown, code: number): DonorPlate {
  const plate = value as DonorPlate;
  const valid =
    Number.isInteger(plate?.donor) &&
    plate.donor >= 1 &&
    plate.donor <= 5 &&
    typeof plate.case === 'string' &&
    plate.case.length > 0 &&
    (plate.side === 'left' || plate.side === 'right') &&
    Number.isInteger(plate.block) &&
    Number.isInteger(plate.section) &&
    ORIENTATIONS.includes(plate.orientation) &&
    (plate.up === 'S' || plate.up === 'A') &&
    (plate.right === 'R' || plate.right === 'A') &&
    Number.isInteger(plate.pixels) &&
    plate.pixels > 0 &&
    plate.field_mm > 0 &&
    typeof plate.outline === 'string' &&
    plate.outline.startsWith('M') &&
    (plate.joins === undefined ||
      (Array.isArray(plate.joins) &&
        plate.joins.length >= 2 &&
        plate.joins.every((code) => Number.isInteger(code) && code > 0)));
  if (!valid) throw new Error(`Donor section ${code} is malformed`);
  return plate;
}

/** The same index also identifies each plate's donor for comparisons. */
export function parseDonors(value: unknown): ReadonlyMap<number, number> {
  const codes = parseIndex(value);
  const entries = (value as { plates: Record<string, number> }).plates;
  const map = new Map<number, number>();
  for (const code of codes) {
    const donor = entries[code]!;
    if (!Number.isInteger(donor) || donor < 1 || donor > 5)
      throw new Error(`Invalid donor for section ${code}`);
    map.set(code, donor);
  }
  return map;
}

let directory: Promise<ReadonlyMap<number, number>> | null = null;
/** Read once; a failed read is tried again by the next call. */
export function donorDirectory() {
  directory ??= readHistologyAsset(`${DIRECTORY}/index.json`)
    .then((buffer) => parseDonors(json(buffer)))
    .catch((error: unknown) => {
      directory = null;
      throw error;
    });
  return directory;
}
let index: Promise<ReadonlySet<number>> | null = null;

/** The codes with a plate; read the first time a NextBrain region is selected, and again after a failure. */
export function donorSectionCodes(): Promise<ReadonlySet<number>> {
  index ??= donorDirectory()
    .then((donors) => new Set(donors.keys()))
    .catch((error: unknown) => {
      index = null;
      throw error;
    });
  return index;
}

/** A plate's record and its picture, decoded from the verified bytes (no blob: URL, which the page's policy refuses). */
export async function readDonorPlate(
  code: number,
): Promise<{ plate: DonorPlate; picture: ImageBitmap }> {
  const [record, image] = await Promise.all([
    readHistologyAsset(`${DIRECTORY}/${code}.json`),
    readHistologyAsset(`${DIRECTORY}/${code}.webp`),
  ]);
  const plate = parsePlate(json(record), code);
  return {
    plate,
    picture: await createImageBitmap(new Blob([image], { type: 'image/webp' })),
  };
}
