import sections from '../dist/sections.json' with { type: 'json' };
import { type Plane, PLANES, type Section } from './section.ts';

type Triple = [number, number, number];

/** The amount of a part on every whole-millimetre plane from the first that crosses it. */
type Profile = Record<Plane, { from: number; each: number[] }>;

/** What build/scene.ts measures on the closed solids, in the scan's R, A, S millimetres. */
export interface Measures {
  /** Rows that turn the scan's millimetres level, with 0 at the brain's midline. */
  level: number[][];
  /** The scan's first voxel centre and its size in voxels of 1 mm. */
  scan: { from: Triple; size: Triple };
  /** Each mesh's centre, volume, and area in mm² on every whole-millimetre plane it crosses. */
  meshes: Record<string, { center: Triple; volume: number; areas: Profile }>;
  /** How many drawn streamlines of each tract cross every such plane. */
  tracts: Record<string, Profile>;
}

/** Reads a file of dist/assets, on disk or in a Worker. */
export type Read = (path: string) => Promise<string>;

const measures = sections as unknown as Measures;

const measured = <T>(found: T | undefined, id: string) => {
  if (!found) throw new Error(`${id} was not measured.`);
  return found;
};
const measure = (id: string) => measured(measures.meshes[id], id);
const profiles = new Map([
  ...Object.entries(measures.meshes).map(([id, { areas }]) => [id, areas] as const),
  ...Object.entries(measures.tracts),
]);
const profileOf = (id: string) => measured(profiles.get(id), id);

/** Every mesh's area on each plane: how much brain a section shows. */
const brain = Object.fromEntries(
  Object.keys(PLANES).map((plane) => {
    const sum = new Map<number, number>();
    for (const [id, { areas }] of Object.entries(measures.meshes)) {
      // The others lie over these.
      if (!/^(desikan|learning):/.test(id)) continue;
      const { from, each } = areas[plane as Plane];
      each.forEach((area, step) => sum.set(from + step, (sum.get(from + step) ?? 0) + area));
    }
    const widest = Math.max(...sum.values());
    return [plane, (at: number) => (sum.get(at) ?? 0) / widest];
  }),
) as Record<Plane, (at: number) => number>;
/** Under this share of its widest section, too little brain shows to tell where the section is. */
const ORIENTING = 0.5;

/** Under this share of its widest section on a plane, a structure is a speck there. */
const SEEN = 0.2;

/** The amount of these meshes together on every plane that crosses them. */
function amounts(ids: string[], plane: Plane) {
  const sum = new Map<number, number>();
  for (const id of ids) {
    const { from, each } = profileOf(id)[plane];
    each.forEach((area, step) => sum.set(from + step, (sum.get(from + step) ?? 0) + area));
  }
  return { sum, widest: Math.max(...sum.values()) };
}

/**
 * The plane that shows the most of these structures, then the most of their sides, then the most
 * of each with enough brain around. A structure is its meshes on each side drawn.
 */
export function bestPlane(structures: string[][][], except: Plane | null) {
  let best = { plane: 'coronal' as Plane, at: 0, score: -1 };
  const measured = structures.map((sides) =>
    sides.map((ids) => ({
      sagittal: amounts(ids, 'sagittal'),
      coronal: amounts(ids, 'coronal'),
      axial: amounts(ids, 'axial'),
    })),
  );
  const most = structures.flat().length + 1;
  for (const plane of Object.keys(PLANES) as Plane[]) {
    if (plane === except) continue;
    const planes = measured.flat().flatMap((side) => [...side[plane].sum.keys()]);
    for (const at of new Set(planes)) {
      const shares = measured.map((sides) =>
        sides.map((side) => {
          const area = side[plane].sum.get(at) ?? 0;
          const widest = Math.max(...Object.values(side).map((each) => each.widest));
          return { seen: area >= SEEN * side[plane].widest, of: area / widest };
        }),
      );
      const orienting = Math.min(1, brain[plane](at) / ORIENTING);
      // Two counts, then a mean below one that only settles ties.
      const score =
        most * shares.filter((sides) => sides.some(({ seen }) => seen)).length +
        shares.flat().filter(({ seen }) => seen).length +
        (orienting * shares.flat().reduce((total, { of }) => total + of, 0)) / most;
      if (score > best.score) best = { plane, at, score };
    }
  }
  return best;
}

/** How much of these parts is on the plane, as a share of the most that any such plane has. */
export function shareOn(ids: string[], plane: Plane, at: number) {
  const { sum, widest } = amounts(ids, plane);
  return (sum.get(at) ?? 0) / widest;
}

/** The first and last planes that cross any of these meshes. */
export function reachOf(ids: string[], plane: Plane): [number, number] {
  const crossed = [...amounts(ids, plane).sum].filter(([, area]) => area > 0).map(([at]) => at);
  return [Math.min(...crossed), Math.max(...crossed)];
}

/** The section, with the cuts of those of these meshes that are cortical. */
export async function sectionAt(
  read: Read,
  plane: Plane,
  at: number,
  ids: string[],
): Promise<Section> {
  const meshes = [...new Set(ids)];
  meshes.forEach(profileOf);
  const { from, size } = measures.scan;
  const { normal } = PLANES[plane];
  if (at < from[normal]! || at >= from[normal]! + size[normal]!) {
    throw new Error(`The scan has no ${plane} plane at ${at} mm.`);
  }
  const section: Section = JSON.parse(await read(`planes/${plane}/${at}.json`));
  const cuts = meshes.flatMap((id) => {
    const cut = section.cuts[id];
    return cut === undefined ? [] : [[id, cut] as const];
  });
  return { ...section, cuts: Object.fromEntries(cuts) };
}

/** The centre of a structure's volume. */
export function centerOf(ids: string[]): Triple {
  const parts = ids.map(measure);
  const total = parts.reduce((sum, { volume }) => sum + volume, 0);
  return [0, 1, 2].map(
    (axis) => parts.reduce((sum, { center, volume }) => sum + center[axis]! * volume, 0) / total,
  ) as Triple;
}

/** The same centre with the head turned level, so that up, forward and the midline are the brain's. */
export function levelCenterOf(ids: string[]) {
  const center = [...centerOf(ids), 1];
  return measures.level.map((row) =>
    row.reduce((sum, value, column) => sum + value * center[column]!, 0),
  );
}

/** How far the head lay tipped back in the scanner, in degrees. The pictures keep that tilt. */
export const NOSE_UP = Math.round(
  (Math.atan2(-measures.level[2]![1]!, measures.level[2]![2]!) * 180) / Math.PI,
);
