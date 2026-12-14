import type { Region, Language } from '../../types/index.ts';
import { labelOf } from './labels.ts';
import { foldForSearch } from '../tracts.ts';
import { donorCode, type DonorPlate } from './donor-sections.ts';
import { decimal, withUnit } from '../format.ts';

export type Point = { x: number; y: number };
export interface PlateChoice {
  code: number;
  donor: number;
  name: string;
  group: string;
  search: string;
}

/** Each label has one plate shared across sides. The plate record specifies the donor side. */
export function plateChoices(
  regions: readonly Region[],
  donors: ReadonlyMap<number, number>,
  lang: Language,
) {
  const choices = new Map<number, PlateChoice>();
  for (const r of regions) {
    const code = donorCode(r);
    if (code === null || choices.has(code)) continue;
    const donor = donors.get(code);
    if (!donor) continue;
    const label = labelOf(r, lang);
    if (!label) continue;
    choices.set(code, {
      code,
      donor,
      name: label.name,
      group: label.group,
      search: foldForSearch(
        [code, label.name, label.group, r.source_name, ...label.aliases].join(' '),
        lang,
      ),
    });
  }
  return [...choices.values()].sort((a, b) => a.name.localeCompare(b.name, lang));
}
export function matchingPlates(
  choices: PlateChoice[],
  first: number,
  query: string,
  sameDonor: boolean,
  lang: Language,
) {
  const donor = choices.find((c) => c.code === first)?.donor;
  const words = foldForSearch(query.trim(), lang).split(/\s+/);
  return choices.filter(
    (c) =>
      c.code !== first &&
      (!sameDonor || c.donor === donor) &&
      words.every((w) => c.search.includes(w)),
  );
}

/** A common field width for equal-sized square windows. Even the wider plate stays within
 * the single viewer's 4× zoom. A plate smaller than a window is centred with margins. */
export const LAST_STEP = 4;
export function commonField(a: DonorPlate, b: DonorPlate, step: number) {
  return Math.max(a.field_mm, b.field_mm) / 2 ** (Math.min(LAST_STEP, Math.max(0, step)) / 2);
}

export function plateWindow(plate: DonorPlate, field: number, centre: Point) {
  const width = (field * plate.pixels) / plate.field_mm;
  const edge = (v: number) =>
    width >= plate.pixels
      ? (plate.pixels - width) / 2
      : Math.max(0, Math.min(v - width / 2, plate.pixels - width));
  return { x: edge(centre.x), y: edge(centre.y), width };
}

export type PlateWindow = ReturnType<typeof plateWindow>;

/** View fractions to native plate pixels. Hatched space has no tissue coordinates. */
export function pickPoint(view: PlateWindow, pixels: number, u: number, v: number): Point | null {
  const x = view.x + u * view.width;
  const y = view.y + v * view.width;
  if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1 && x >= 0 && x <= pixels && y >= 0 && y <= pixels))
    return null;
  return { x, y };
}

export function panCentre(view: PlateWindow, dx: number, dy: number) {
  return { x: view.x + view.width * (0.5 + dx), y: view.y + view.width * (0.5 + dy) };
}

export function mark(points: Point[], point: Point | null) {
  if (!point) return points;
  return points.length === 1 ? [points[0]!, point] : [point];
}

/** Distances live in native section coordinates. Neither panning nor changing the
 * common field changes a measurement. They are lengths on the section only. */
export function spanMm(plate: DonorPlate, a: Point, b: Point) {
  return (Math.hypot(a.x - b.x, a.y - b.y) * plate.field_mm) / plate.pixels;
}
export function sectionLength(mm: number, lang: Language) {
  return withUnit(
    (mm > 0 && mm < 0.1 ? '<' : '') + decimal(mm > 0 && mm < 0.1 ? 0.1 : mm, 1, lang),
    'mm',
    lang,
  );
}
