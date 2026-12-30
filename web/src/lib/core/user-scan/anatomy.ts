// The reader's brain as an anatomy's meshes and regions, from mindsnap's labels on FreeSurfer's conformed grid.
import type { BodyMap, LanguageNetwork, ManifestAtlas, Region } from '../../types/index.ts';
import {
  bodyCodes,
  bodySummary,
  centralStrip,
  languageSummary,
  midThicknessAreas,
  network17Of,
  networkCounts,
  type BodyEntry,
  type LanguageEntry,
  type Networks17Entry,
} from './group-maps.ts';
import { boxOf, crop, labelBoxes, march, meshLabels, smoothDisplay, type Dims } from './mesh.ts';
import {
  IN_LESION,
  labelsTouching,
  lesionDistance,
  lesionSystems,
  takeCutOff,
  UNMEASURED_MM,
  withoutHindbrainLesion,
} from './lesion/cortex.ts';
import { castSurfaces, checkCast, type Occlusion } from './occlusion.ts';
import {
  ASEG_LABELS,
  DESIKAN_LABELS,
  LESION_CODES,
  UNKNOWN_COLOR,
  asegLabel,
  describeRegion,
  isCortex,
  isLesion,
  regionId,
  unknownRegion,
} from './mindsnap.ts';
import {
  FSAVERAGE_ATLASES,
  nearestPoints,
  BODY_STRIP,
  type AtlasId,
  type AtlasLabels,
} from './fsaverage/read.ts';
import {
  givenSurface,
  regionSurface,
  surfaceCurvature,
  vertexAreas,
  type SurfaceColumn,
} from './curvature.ts';
import {
  displayRange,
  meanThickness,
  regionThickness,
  thicknessByte,
  vertexThickness,
} from './thickness.ts';
import type { Hemisphere } from './topofit/preprocess.ts';
import type { HemisphereSurfaces, TopoFitSurfaces } from './topofit/surfaces.ts';
import { vertexGrayVolume } from './volumes.ts';

type Rgb = readonly [number, number, number];
type Side = 'left' | 'right';

/** FreeSurfer's conformed grid: 256³ voxels of 1 mm, LIA. */
export const GRID: Dims = [256, 256, 256];

/** Its voxel indices to surface RAS (tkregister) millimetres, the frame every anatomy is drawn in. */
export const VOXEL_TO_SURFACE = [
  [-1, 0, 0, 128],
  [0, 0, 1, -128],
  [0, -1, 0, 128],
  [0, 0, 0, 1],
] as const;

/** How far inside the pial surface a cortical vertex reads the scan: half a typical 2.5 mm cortex. */
export const MID_THICKNESS_MM = 1.25;

/**
 * Shading values the cortex material reads as neutral: below the fold range, fully open, and the
 * middle of the intensity range. A cortex is fully open until an openness cast on its pial surfaces
 * is written (`shadeCortex`), and carries a sulcal depth only where its surfaces carry one.
 */
export const NEUTRAL_SHADING = { sulc: -1, openness: 1 } as const;

/** The aseg structures each hemisphere's surfaces enclose with its cortex; cerebellum and brainstem stay out. */
const ENCLOSED: Record<Side, readonly number[]> = {
  left: [2, 4, 5, 10, 11, 12, 13, 17, 18, LESION_CODES.left, 26, 28],
  right: [41, 43, 44, 49, 50, 51, 52, 53, 54, LESION_CODES.right, 58, 60],
};
const CORTEX_OFFSET: Record<Side, number> = { left: 1000, right: 2000 };
const SIDES: readonly Side[] = ['left', 'right'];

/**
 * The structures the aseg level draws: every aseg code mindsnap labels but white matter and CSF, and
 * an outlined lesion.
 */
export const STRUCTURE_CODES: readonly number[] = [
  ...[...ASEG_LABELS.keys()].filter(regionId),
  ...Object.values(LESION_CODES),
];

export interface ScanMesh {
  region: Region;
  color: Rgb;
  /** World metres: x right, y superior, z posterior, wound outward. */
  positions: Float32Array;
  normals: Float32Array;
  index: Uint32Array;
  /** Named per-vertex fields, as glTF custom attributes. */
  attributes?: Record<string, Float32Array>;
  /**
   * On a fitted cortex: a thickness byte per vertex, and a cortical region's mean and SD in mm and its
   * grey-matter volume in mm³ (GrayVol), where its thickness is measured; a cortical region's vertices
   * of its hemisphere's surfaces, which `surfaceMeasures` measures.
   */
  thickness?: {
    bytes: Uint8Array;
    region: [mean: number, sd: number] | null;
    volume: number | null;
    vertices: Uint32Array | null;
  };
  /** A cortex mesh: each vertex's vertex of its hemisphere's pial surface, and of a fitted white one. */
  native?: Uint32Array;
  /**
   * Where fsaverage's group maps are carried: a byte per vertex of each, and the region's assigned
   * vertices by Yeo 17-network (group-maps.ts).
   */
  maps?: {
    networks17: Uint8Array;
    language: Uint8Array;
    body: Uint8Array;
    counts17: [network: string, vertices: number][];
  };
}

export interface Envelope {
  hemisphere: Side;
  boundary: 'pial' | 'white';
  positions: Float32Array;
  normals: Float32Array;
  index: Uint32Array;
}

/** A surface atlas's manifest entry, without the file and count each build fills in. */
export type AtlasEntry = Pick<
  ManifestAtlas,
  'id' | 'label' | 'citation' | 'annotation' | 'license_file'
>;

/** The manifest's Yeo network entry: `_NETWORK` numbers its networks from 1, 0 being none. */
export type NetworksEntry = Record<string, unknown> & { networks: readonly string[] };

export const DESIKAN: AtlasEntry = {
  id: 'desikan',
  label: 'Desikan-Killiany anatomical atlas',
  citation: 'https://doi.org/10.1016/j.neuroimage.2006.01.021',
  annotation: 'aparc',
};

/** fsaverage's atlases and group maps on a scan's surfaces, and the default anatomy's entries for them. */
export interface AtlasLayers {
  /** Per hemisphere, each atlas's source_label_id at every vertex (fsaverage/read.ts). */
  labels: Record<Hemisphere, AtlasLabels>;
  /** Per hemisphere, the language atlas's byte at every vertex's nearest fsaverage vertex. */
  language: Record<Hemisphere, Uint8Array>;
  /** Per hemisphere, the body map's byte at every vertex's nearest fsaverage vertex. */
  body: Record<Hemisphere, Uint8Array>;
  atlases: readonly AtlasEntry[];
  regions: readonly Region[];
  networks: NetworksEntry;
  networks17: Networks17Entry;
  languageNetwork: LanguageEntry;
  bodyMap: BodyEntry;
  /**
   * Of a subject folder: the atlases its own annotations give. Their regions' thickness counts every
   * vertex, 0 included, as aparc.stats does; a carried atlas's leaves out the medial wall's zeros.
   */
  ownAnnotations?: readonly string[];
}

/** What of the layers the default anatomy records, whatever the scan. */
export type AtlasRecords = Omit<AtlasLayers, 'labels' | 'language' | 'body' | 'ownAnnotations'>;

/** fsaverage's group maps on a scan's cortex, beside the bytes its meshes carry. */
export interface ScanMaps {
  networks17: { entry: Networks17Entry; assigned: Record<Side, number> };
  language: Pick<LanguageNetwork, 'hemispheres' | 'left_share'> & {
    entry: LanguageEntry;
    /** Each cortical voxel of the grid, and its nearest pial or white vertex's byte. */
    ribbon: { voxels: Int32Array; values: Uint8Array };
  };
  body: Pick<BodyMap, 'hemispheres'> & { entry: BodyEntry };
}

/** One entry of a cut's label table (`tissue-labels.json`). */
export interface CutLabel {
  source_label_id: number;
  name: string;
  color: Rgb;
  hemisphere: string;
  kind: 'tissue' | 'cortex';
  region_id: string | null;
}

export interface ScanAtlas {
  entry: AtlasEntry;
  meshes: ScanMesh[];
  /**
   * A fitted atlas's cut: each cortical voxel of the grid takes its nearest pial or white vertex's
   * label, an entry of `labels`.
   */
  ribbon?: { voxels: Int32Array; values: Uint16Array; labels: CutLabel[] };
  /**
   * On a fitted cortex: the atlas's source_label_id at every vertex of TopoFit's surfaces, -1 for none
   * and IN_LESION where the lesion takes it.
   */
  vertexLabels?: Record<Side, Int16Array>;
}

export interface ScanAnatomy {
  atlases: ScanAtlas[];
  /** Present when the atlases carry `_NETWORK`. */
  networks?: NetworksEntry;
  /** Present when the atlases are fsaverage's. */
  maps?: ScanMaps;
  structures: ScanMesh[];
  envelopes: Envelope[];
  /**
   * On surfaces: the share of each hemisphere's pial area whose triangles took no cortical label of
   * the volume, whichever atlases the surfaces then carry.
   */
  unparcelled?: Record<Side, number>;
  /** On a fitted cortex: the thickness key's range, and each hemisphere's mean over its measured vertices. */
  thickness?: {
    display_range_mm: [number, number];
    hemispheres: Record<Side, { mean_mm: number | null; vertices: number }>;
    /** The thickness at every vertex of TopoFit's surfaces, mm; 0 where none was measured. */
    fields: Record<Side, Float32Array>;
  };
  /** Where the surfaces carry FreeSurfer's sulcal depth: its lowest and highest value, and every vertex's, mm. */
  sulc?: { range_mm: [number, number]; fields: Record<Side, Float32Array> };
  /** Where the labels hold an outlined lesion: 1 at each cortex vertex it takes, in no atlas's region. */
  inLesion?: Record<Side, Uint8Array>;
}

const linear = (x: number, y: number, z: number, row: readonly number[]) =>
  row[0]! * x + row[1]! * y + row[2]! * z + row[3]!;

/** Surface RAS millimetres of a voxel position. */
export function surfaceRas(x: number, y: number, z: number): [number, number, number] {
  const [r, a, s] = VOXEL_TO_SURFACE;
  return [linear(x, y, z, r), linear(x, y, z, a), linear(x, y, z, s)];
}

/** Voxel positions in world metres, and the triangles wound outward there. */
export function toWorld(voxels: Float32Array, index: Uint32Array) {
  const positions = new Float32Array(voxels.length);
  for (let v = 0; v < voxels.length; v += 3) {
    const [r, a, s] = surfaceRas(voxels[v]!, voxels[v + 1]!, voxels[v + 2]!);
    positions[v] = r / 1000;
    positions[v + 1] = s / 1000;
    positions[v + 2] = -a / 1000;
  }
  // The grid to world map reverses handedness (LIA to right, superior, posterior), so the winding turns.
  const wound = index.slice();
  for (let f = 0; f < wound.length; f += 3) {
    wound[f + 1] = index[f + 2]!;
    wound[f + 2] = index[f + 1]!;
  }
  return { positions, index: wound };
}

/** Area-weighted vertex normals, outward for an outward-wound surface. */
export function vertexNormals(positions: Float32Array, index: Uint32Array): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let f = 0; f < index.length; f += 3) {
    const a = index[f]! * 3,
      b = index[f + 1]! * 3,
      c = index[f + 2]! * 3;
    const ux = positions[b]! - positions[a]!,
      uy = positions[b + 1]! - positions[a + 1]!,
      uz = positions[b + 2]! - positions[a + 2]!;
    const vx = positions[c]! - positions[a]!,
      vy = positions[c + 1]! - positions[a + 1]!,
      vz = positions[c + 2]! - positions[a + 2]!;
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    for (const corner of [a, b, c]) {
      normals[corner]! += nx;
      normals[corner + 1]! += ny;
      normals[corner + 2]! += nz;
    }
  }
  for (let v = 0; v < normals.length; v += 3) {
    const length = Math.hypot(normals[v]!, normals[v + 1]!, normals[v + 2]!) || 1;
    normals[v]! /= length;
    normals[v + 1]! /= length;
    normals[v + 2]! /= length;
  }
  return normals;
}

/** Surface area in mm² of a mesh in world metres. */
export function areaMm2(positions: Float32Array, index: Uint32Array): number {
  return meshArea(positions, index) * 1e6;
}

/** Surface area of a mesh, in its own units squared. */
export function meshArea(positions: Float32Array, index: Uint32Array): number {
  let twice = 0;
  for (let f = 0; f < index.length; f += 3) {
    const a = index[f]! * 3,
      b = index[f + 1]! * 3,
      c = index[f + 2]! * 3;
    const ux = positions[b]! - positions[a]!,
      uy = positions[b + 1]! - positions[a + 1]!,
      uz = positions[b + 2]! - positions[a + 2]!;
    const vx = positions[c]! - positions[a]!,
      vy = positions[c + 1]! - positions[a + 1]!,
      vz = positions[c + 2]! - positions[a + 2]!;
    twice += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  return twice / 2;
}

/** A trilinear read of a grid volume at a voxel position; outside the grid reads 0. */
export function trilinear(
  volume: ArrayLike<number>,
  [nx, ny, nz]: Dims,
  x: number,
  y: number,
  z: number,
) {
  const x0 = Math.floor(x),
    y0 = Math.floor(y),
    z0 = Math.floor(z);
  const fx = x - x0,
    fy = y - y0,
    fz = z - z0;
  let value = 0;
  for (let k = 0; k < 2; k++)
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        const xi = x0 + i,
          yj = y0 + j,
          zk = z0 + k;
        if (xi < 0 || yj < 0 || zk < 0 || xi >= nx || yj >= ny || zk >= nz) continue;
        const weight = (i ? fx : 1 - fx) * (j ? fy : 1 - fy) * (k ? fz : 1 - fz);
        value += volume[xi + nx * (yj + ny * zk)]! * weight;
      }
  return value;
}

/**
 * Each code's voxel count, centroid (the mean of its voxel centres) and anchor (its own voxel
 * nearest that centroid), in surface RAS (`toSurface`, the conformed grid's unless given), as
 * brain_model/build.py places regions.
 */
export function placements(
  codes: ArrayLike<number>,
  [nx, ny, nz]: Dims,
  toSurface: (x: number, y: number, z: number) => [number, number, number] = surfaceRas,
) {
  const sums = new Map<number, [number, number, number, number]>();
  let i = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++, i++) {
        const code = codes[i]!;
        if (!code) continue;
        const sum = sums.get(code);
        if (sum) {
          sum[0] += x;
          sum[1] += y;
          sum[2] += z;
          sum[3]++;
        } else sums.set(code, [x, y, z, 1]);
      }
  const centres = new Map([...sums].map(([code, [x, y, z, n]]) => [code, [x / n, y / n, z / n]]));
  const nearest = new Map<number, { distance: number; voxel: [number, number, number] }>();
  i = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++, i++) {
        const code = codes[i]!;
        if (!code) continue;
        const [cx, cy, cz] = centres.get(code)!;
        const distance = (x - cx!) ** 2 + (y - cy!) ** 2 + (z - cz!) ** 2;
        const best = nearest.get(code);
        if (!best || distance < best.distance) nearest.set(code, { distance, voxel: [x, y, z] });
      }
  return new Map(
    [...sums].map(([code, [, , , count]]) => {
      const [cx, cy, cz] = centres.get(code)!;
      return [
        code,
        {
          voxel_count: count,
          centroid_ras_mm: toSurface(cx!, cy!, cz!),
          anchor_ras_mm: toSurface(...nearest.get(code)!.voxel),
        },
      ];
    }),
  );
}

type Placed = ReturnType<typeof placements>;

/** The aseg level's structures, as build_structure_layer meshes and describes them. */
function structureMeshes(codes: Uint16Array, placed: Placed): ScanMesh[] {
  const systems = lesionSystems(codes, GRID);
  return meshLabels(codes, GRID, STRUCTURE_CODES).map(
    ({ label, positions: voxels, index: voxelIndex }) => {
      const { positions, index } = toWorld(voxels, voxelIndex);
      const { voxel_count, centroid_ras_mm, anchor_ras_mm } = placed.get(label)!;
      const system = systems.get(label);
      return {
        region: {
          ...describeRegion(label),
          ...(system && { system }),
          voxel_count,
          voxel_size_mm: [1, 1, 1],
          vertex_count: positions.length / 3,
          triangle_count: index.length / 3,
          surface_area_mm2: areaMm2(positions, index),
          segmentation_volume_mm3: voxel_count,
          centroid_ras_mm,
          anchor_ras_mm,
        },
        color: asegLabel(label)!.color,
        positions,
        normals: vertexNormals(positions, index),
        index,
      };
    },
  );
}

/** The smoothed closed surface around every voxel whose code `inside` holds, and that crop's raw surface. */
function enclosingSurface(
  codes: Uint16Array,
  boxes: ReturnType<typeof labelBoxes>,
  members: number[],
) {
  const set = new Set(members);
  const box = boxOf(members.map((code) => boxes.get(code)));
  if (!box) throw new Error('The segmentation labels no hemisphere');
  const { mask, origin, size } = crop(codes, GRID, (code) => set.has(code), box);
  const raw = march(mask, size);
  const smoothed = smoothDisplay(raw.positions, raw.index, mask, size);
  for (let q = 0; q < smoothed.length; q++) smoothed[q]! += origin[q % 3]!;
  return { raw, mask, origin, size, smoothed };
}

/**
 * The code of the labelled voxel a marching-cubes vertex sits beside: each vertex is the midpoint of
 * a grid edge from a voxel inside the mask to one outside.
 */
function insideCodes(
  raw: Float32Array,
  mask: Uint8Array,
  origin: readonly number[],
  [sx, sy]: Dims,
  codes: Uint16Array,
) {
  const out = new Uint16Array(raw.length / 3);
  const [nx, ny] = GRID;
  for (let v = 0; v < out.length; v++) {
    const p = [raw[v * 3]!, raw[v * 3 + 1]!, raw[v * 3 + 2]!];
    const axis = p.findIndex((value) => value % 1 !== 0);
    const voxel = p.map((value) => Math.floor(value));
    if (!mask[voxel[0]! + sx * (voxel[1]! + sy * voxel[2]!)]) voxel[axis]!++;
    const [x, y, z] = voxel.map((value, a) => value + origin[a]!);
    out[v] = codes[x! + nx * (y! + ny * z!)]!;
  }
  return out;
}

/** One hemisphere's cortex before it is split: its pial surface in world metres, read per vertex. */
export interface HemisphereCortex {
  pial: { positions: Float32Array; index: Uint32Array };
  white: { positions: Float32Array; index: Uint32Array };
  /**
   * Each pial vertex's cortical code, its side's lesion code where a lesion takes it, or 0 where no
   * cortical voxel is beside it (the medial wall).
   */
  parcels: Uint16Array;
  /** The scan at each pial vertex's mid-thickness. */
  t1: Float32Array;
  /** A fitted cortex's thickness at each vertex, mm; 0 on the medial wall. */
  thickness?: Float32Array;
  /** 1 at each vertex too near a lesion for a thickness; unset without one. */
  nearLesion?: Uint8Array;
  /** Its grey-matter volume at each vertex, mm³ (volumes.ts `vertexGrayVolume`). */
  grayVolume?: Float64Array;
  /** Its sulcal depth at each vertex, as a share of the scan's range (`appearance.field_ranges._SULC`). */
  sulc?: Float32Array;
}

/**
 * One hemisphere's cortex meshed from mindsnap's labels: a pial vertex takes the code of the voxel
 * inside it, and reads the scan inward along its normal.
 */
function marchedCortex(
  codes: Uint16Array,
  t1: Uint8Array,
  boxes: ReturnType<typeof labelBoxes>,
  side: Side,
): HemisphereCortex {
  const offset = CORTEX_OFFSET[side];
  const cortexCodes = [...DESIKAN_LABELS.keys()].map((index) => offset + index);
  const pial = enclosingSurface(codes, boxes, [...ENCLOSED[side], ...cortexCodes]);
  const white = enclosingSurface(codes, boxes, [...ENCLOSED[side]]);
  const beside = insideCodes(pial.raw.positions, pial.mask, pial.origin, pial.size, codes);
  const parcels = beside.map((code) => (isCortex(code) || isLesion(code) ? code : 0));

  // The scan at mid-thickness: inward along the voxel-space normal, outward for this winding.
  const voxelNormals = vertexNormals(pial.smoothed, pial.raw.index);
  const t1Field = new Float32Array(beside.length);
  for (let v = 0; v < beside.length; v++) {
    const at = (a: number) =>
      pial.smoothed[v * 3 + a]! - MID_THICKNESS_MM * voxelNormals[v * 3 + a]!;
    t1Field[v] = trilinear(t1, GRID, at(0), at(1), at(2));
  }
  return {
    pial: toWorld(pial.smoothed, pial.raw.index),
    white: toWorld(white.smoothed, white.raw.index),
    parcels,
    t1: t1Field,
  };
}

/** Where along each vertex's white-to-pial segment a parcel is looked for, in order. */
export const PARCEL_DEPTHS = [0.5, 0.25, 0.75, 0, 1] as const;

/** Surface RAS millimetres to world metres (x right, y superior, z posterior): a rotation. */
function rasToWorld(ras: Float32Array): Float32Array {
  const out = new Float32Array(ras.length);
  for (let v = 0; v < ras.length; v += 3) {
    out[v] = ras[v]! / 1000;
    out[v + 1] = ras[v + 2]! / 1000;
    out[v + 2] = -ras[v + 1]! / 1000;
  }
  return out;
}

/**
 * One hemisphere's cortex from TopoFit's surfaces: a vertex takes the first of its side's cortical
 * codes found along its white-to-pial segment (PARCEL_DEPTHS, nearest voxel), and reads the scan at
 * mid-thickness. Where the scan has a lesion, `fromLesion` is each voxel's distance from it
 * (lesion/cortex.ts): a vertex whose mid-thickness lies in the lesion, or on a small piece of cortex
 * the lesion cuts off, is the lesion's, and one within UNMEASURED_MM of it has no thickness.
 */
export function fittedCortex(
  codes: Uint16Array,
  t1: Uint8Array,
  surfaces: HemisphereSurfaces,
  side: Side,
  fromLesion = lesionDistance(codes, GRID),
): HemisphereCortex {
  const { white, pial, faces } = surfaces;
  const count = pial.length / 3;
  if (white.length !== pial.length)
    throw new Error('TopoFit’s white and pial surfaces differ in size');
  const thousands = CORTEX_OFFSET[side] / 1000;
  const [nx, ny, nz] = GRID;
  // Surface RAS to voxel, the inverse of VOXEL_TO_SURFACE.
  const voxel = (r: number, a: number, s: number): [number, number, number] => [
    128 - r,
    128 - s,
    a + 128,
  ];
  const parcels = new Uint16Array(count);
  const t1Field = new Float32Array(count);
  const distance = new Float32Array(fromLesion ? count : 0);
  for (let v = 0; v < count; v++) {
    const at = (depth: number) =>
      voxel(
        ...([0, 1, 2].map(
          (k) => white[v * 3 + k]! + depth * (pial[v * 3 + k]! - white[v * 3 + k]!),
        ) as [number, number, number]),
      );
    for (const depth of PARCEL_DEPTHS) {
      const [x, y, z] = at(depth).map(Math.round) as [number, number, number];
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
      const code = codes[x + nx * (y + ny * z)]!;
      if (isCortex(code) && Math.floor(code / 1000) === thousands) {
        parcels[v] = code;
        break;
      }
    }
    t1Field[v] = trilinear(t1, GRID, ...at(0.5));
    if (fromLesion) {
      const [x, y, z] = at(0.5).map((value) => Math.min(Math.max(Math.round(value), 0), nx - 1));
      distance[v] = fromLesion[x! + nx * (y! + ny * z!)]!;
    }
  }
  if (fromLesion) {
    const inLesion = Uint8Array.from(distance, (mm) => +!mm);
    takeCutOff(faces, inLesion);
    inLesion.forEach((taken, v) => {
      if (taken) parcels[v] = LESION_CODES[side];
    });
  }
  const measured = (v: number) =>
    isCortex(parcels[v]!) && (!fromLesion || distance[v]! >= UNMEASURED_MM);
  const thickness = (surfaces.thickness ?? vertexThickness(white, pial, faces)).map((mm, v) =>
    (surfaces.thickness && !fromLesion) || measured(v) ? mm : 0,
  );
  return {
    pial: { positions: rasToWorld(pial), index: faces },
    white: { positions: rasToWorld(white), index: faces },
    parcels,
    t1: t1Field,
    thickness,
    ...(fromLesion && { nearLesion: Uint8Array.from(distance, (mm) => +(mm < UNMEASURED_MM)) }),
    grayVolume: vertexGrayVolume(surfaces, thickness),
  };
}

/** Each pial vertex's index in aparc (its code less 1000 or 2000), -1 on the medial wall, IN_LESION in a lesion. */
const labelsOf = ({ parcels }: HemisphereCortex) =>
  Int16Array.from(parcels, (code) => (isLesion(code) ? IN_LESION : code ? code % 1000 : -1));

/** Where a lesion leaves each region of an atlas, by its label and its vertices. */
function lesionReach({ pial, nearLesion }: HemisphereCortex, labels: ArrayLike<number>) {
  const touching = labelsTouching(pial.index, labels);
  return (label: number, own: readonly number[]): Pick<Region, 'lesion'> =>
    touching.has(label)
      ? { lesion: 'touches' }
      : nearLesion && own.some((vertex) => nearLesion[vertex])
        ? { lesion: 'near' }
        : {};
}

/** One label's share of a hemisphere's cortex. */
interface Parcel {
  label: number;
  /** Triangles over `vertices`. */
  index: Uint32Array;
  /** The hemisphere vertex each of the parcel's vertices is. */
  vertices: Uint32Array;
}

/**
 * A hemisphere's triangles split by vertex label: a triangle belongs to the label holding most of
 * its corners, or its first corner's. Parcels share their border vertices, so the border blend
 * joins them.
 */
export function splitCortex(
  index: Uint32Array,
  labelOf: ArrayLike<number>,
  alone?: Uint8Array,
): Parcel[] {
  const labels = new Int32Array(index.length / 3);
  for (let t = 0; t < labels.length; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => labelOf[index[t * 3 + k]!]!);
    labels[t] = a === b || a === c ? a! : b === c ? b! : a!;
  }
  limitJunctions(index, labels, labelOf.length, alone);
  const triangles = new Map<number, number[]>();
  labels.forEach((label, t) => {
    const list = triangles.get(label);
    if (list) list.push(t * 3);
    else triangles.set(label, [t * 3]);
  });
  return [...triangles]
    .sort(([a], [b]) => a - b)
    .map(([label, faces]) => {
      const local = new Map<number, number>();
      const parcelIndex = new Uint32Array(faces.length * 3);
      faces.forEach((f, t) => {
        for (let k = 0; k < 3; k++) {
          const vertex = index[f + k]!;
          let at = local.get(vertex);
          if (at === undefined) local.set(vertex, (at = local.size));
          parcelIndex[t * 3 + k] = at;
        }
      });
      return { label, index: parcelIndex, vertices: Uint32Array.from(local.keys()) };
    });
}

/** Each label's vertices, in ascending order. */
function verticesByLabel(labels: ArrayLike<number>): Map<number, number[]> {
  const byLabel = new Map<number, number[]>();
  for (let vertex = 0; vertex < labels.length; vertex++) {
    const list = byLabel.get(labels[vertex]!);
    if (list) list.push(vertex);
    else byLabel.set(labels[vertex]!, [vertex]);
  }
  return byLabel;
}

/**
 * A parcel's mesh, its shading fields and `fields` taken from the hemisphere's vertices; `bytes`
 * taken there too, beside the mesh.
 */
function parcelMesh<Bytes extends string = never>(
  cortex: HemisphereCortex,
  normals: Float32Array,
  { index, vertices }: Parcel,
  fields: Record<string, ArrayLike<number>> = {},
  bytes = {} as Record<Bytes, Uint8Array>,
) {
  const count = vertices.length;
  const positions = new Float32Array(count * 3);
  const parcelNormals = new Float32Array(count * 3);
  const attributes: Record<string, Float32Array> = {
    _SULC: new Float32Array(count).fill(NEUTRAL_SHADING.sulc),
    _OPENNESS: new Float32Array(count).fill(NEUTRAL_SHADING.openness),
    _T1: new Float32Array(count),
    ...Object.fromEntries(Object.keys(fields).map((name) => [name, new Float32Array(count)])),
  };
  vertices.forEach((vertex, at) => {
    positions.set(cortex.pial.positions.subarray(vertex * 3, vertex * 3 + 3), at * 3);
    parcelNormals.set(normals.subarray(vertex * 3, vertex * 3 + 3), at * 3);
    attributes['_T1']![at] = cortex.t1[vertex]!;
    if (cortex.sulc) attributes['_SULC']![at] = cortex.sulc[vertex]!;
    for (const [name, field] of Object.entries(fields)) attributes[name]![at] = field[vertex]!;
  });
  return {
    mesh: {
      positions,
      normals: parcelNormals,
      index,
      attributes,
      native: vertices,
    },
    thickness:
      cortex.thickness && Uint8Array.from(vertices, (v) => thicknessByte(cortex.thickness![v]!)),
    bytes: Object.fromEntries(
      Object.entries<Uint8Array>(bytes).map(([name, field]) => [
        name,
        Uint8Array.from(vertices, (v) => field[v]!),
      ]),
    ) as Record<Bytes, Uint8Array>,
    surface: {
      vertex_count: count,
      triangle_count: index.length / 3,
      surface_area_mm2: areaMm2(positions, index),
    },
  };
}

/**
 * The share of a hemisphere's pial area on the triangles `splitCortex` gives no label of the volume;
 * the lesion's triangles are left out of both.
 */
function unparcelledShare(cortex: HemisphereCortex): number {
  const { positions, index } = cortex.pial;
  const parcels = splitCortex(index, labelsOf(cortex));
  const area = (of: number) => {
    const parcel = parcels.find(({ label }) => label === of);
    if (!parcel) return 0;
    return meshArea(
      positions,
      Uint32Array.from(parcel.index, (local) => parcel.vertices[local]!),
    );
  };
  return area(-1) / (meshArea(positions, index) - area(IN_LESION));
}

/**
 * A cortical region's thickness bytes, mean and SD, and its grey-matter volume where its thickness is
 * measured; its vertices where it has any.
 */
function regionMeasures(
  cortex: HemisphereCortex,
  bytes: Uint8Array,
  own: readonly number[],
  zeros: boolean,
): NonNullable<ScanMesh['thickness']> {
  const region = regionThickness(cortex.thickness!, own, zeros);
  return {
    bytes,
    region,
    volume: region && own.reduce((sum, vertex) => sum + cortex.grayVolume![vertex]!, 0),
    vertices: own.length ? Uint32Array.from(own) : null,
  };
}

/**
 * One hemisphere's cortex split into Desikan parcels by its labels; surface beside no cortical voxel
 * is the medial wall ("Unknown").
 */
function desikanMeshes(
  cortex: HemisphereCortex,
  normals: Float32Array,
  placed: Placed,
  side: Side,
  alone?: Uint8Array,
): ScanMesh[] {
  const offset = CORTEX_OFFSET[side];
  const owned = verticesByLabel(cortex.parcels);
  // The lesion's share is no parcel: the cortex is open there.
  const labels = labelsOf(cortex);
  const parcels = splitCortex(cortex.pial.index, labels, alone);
  const reach = lesionReach(cortex, labels);
  return parcels
    .filter(({ label }) => label !== IN_LESION)
    .map((parcel) => {
      const { mesh, surface, thickness } = parcelMesh(cortex, normals, parcel);
      const code = parcel.label < 0 ? 0 : offset + parcel.label;
      const own = code ? (owned.get(code) ?? []) : [];
      const region: Region = code
        ? (() => {
            const { centroid_ras_mm, anchor_ras_mm } = placed.get(code)!;
            return {
              ...describeRegion(code),
              ...surface,
              centroid_ras_mm,
              anchor_ras_mm,
              ...reach(parcel.label, own),
            };
          })()
        : { ...unknownRegion(side), ...surface };
      return {
        region,
        color: code ? DESIKAN_LABELS.get(code - offset)!.color : UNKNOWN_COLOR,
        ...mesh,
        ...(thickness && {
          thickness: regionMeasures(cortex, thickness, own, false),
        }),
      };
    });
}

function hemisphereEnvelopes(
  cortex: HemisphereCortex,
  normals: Float32Array,
  side: Side,
): Envelope[] {
  const { pial, white } = cortex;
  return [
    { hemisphere: side, boundary: 'pial', ...pial, normals },
    {
      hemisphere: side,
      boundary: 'white',
      ...white,
      normals: vertexNormals(white.positions, white.index),
    },
  ];
}

const HEMI: Record<Side, Hemisphere> = { left: 'lh', right: 'rh' };

/** The record fields that describe an atlas's region on any brain. */
const ATLAS_FIELDS = [
  'id',
  'label',
  'source_name',
  'atlas',
  'hemisphere',
  'source_label_id',
  'kind',
  'source_annotation_value',
  'source_17_network_name',
] as const;

/** A FreeSurfer annotation value's colour: red, green and blue in its low bytes. */
const annotationColor = (value: number): Rgb => [
  value & 255,
  (value >> 8) & 255,
  (value >> 16) & 255,
];

/**
 * Each cortical voxel of the grid and the nearest pial or white vertex of its hemisphere, as
 * brain_model projects a surface atlas into the cut (validate_volumes.py). A vertex the lesion takes
 * is passed over.
 */
function ribbonOf(
  codes: Uint16Array,
  surfaces: TopoFitSurfaces,
  inLesion: ScanAnatomy['inLesion'],
) {
  const voxels: number[] = [];
  const sides: number[] = [];
  const vertices: number[] = [];
  const [nx, ny] = GRID;
  SIDES.forEach((side, s) => {
    const thousands = CORTEX_OFFSET[side] / 1000;
    const own: number[] = [];
    for (let i = 0; i < codes.length; i++) {
      const code = codes[i]!;
      if (isCortex(code) && Math.floor(code / 1000) === thousands) own.push(i);
    }
    const points = new Float32Array(own.length * 3);
    own.forEach((i, n) =>
      points.set(surfaceRas(i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny))), n * 3),
    );
    const { pial, white } = surfaces[HEMI[side]];
    const targets = new Float32Array(pial.length * 2);
    targets.set(pial);
    targets.set(white, pial.length);
    const count = pial.length / 3;
    const taken = inLesion?.[side];
    const nearest = taken
      ? nearestPoints(points, targets, 2, (_, vertex) => !taken[vertex % count])
      : nearestPoints(points, targets, 2);
    nearest.forEach((vertex, n) => {
      voxels.push(own[n]!);
      sides.push(s);
      vertices.push(vertex % count);
    });
  });
  return {
    voxels: Int32Array.from(voxels),
    sides: Uint8Array.from(sides),
    vertices: Int32Array.from(vertices),
  };
}

/**
 * fsaverage's atlases on the fitted cortex, in the default anatomy's order. A region is the default
 * anatomy's record with this brain's counts: its vertices, its Yeo network shares (from Schaefer's
 * parcel names, as brain_model/layers/networks.py), its mesh, and its place: the mean of its ribbon
 * voxels and its own voxel nearest that, or its mid-ribbon points where no voxel takes it
 * (brain_model/build.py). With them, fsaverage's group maps: each vertex's Yeo 17-network from its
 * Schaefer parcel, its language byte where Desikan-Killiany labels it cortex, and its body-map code
 * on the central strip, that cortex under Destrieux's strip labels.
 */
function fittedAtlases(
  codes: Uint16Array,
  surfaces: TopoFitSurfaces,
  cortices: readonly HemisphereCortex[],
  normals: readonly Float32Array[],
  given: AtlasLayers,
  inLesion: ScanAnatomy['inLesion'],
): { atlases: ScanAtlas[]; maps: ScanMaps } {
  // No atlas labels a vertex the lesion takes.
  const labels = (side: Side) => {
    const own = given.labels[HEMI[side]];
    const taken = inLesion?.[side];
    if (!taken) return own;
    return Object.fromEntries(
      Object.entries(own).map(([atlas, values]) => [
        atlas,
        values.map((label, vertex) => (taken[vertex] ? IN_LESION : label)),
      ]),
    ) as AtlasLabels;
  };
  const layers = { ...given, labels: { lh: labels('left'), rh: labels('right') } };
  const records = new Map(layers.regions.map((region) => [region.id, region]));
  const record = (atlas: string, side: Side, label: number) => {
    const found = records.get(`${atlas}:${side}:${label}`);
    if (!found)
      throw new Error(`The default anatomy has no ${atlas} region ${label} on the ${side}`);
    return found;
  };
  const { networks } = layers.networks;
  // `7Networks_LH_Default_pCunPCC_11` names its network third; other names (the medial wall) none.
  const networkOf = (name: string) => {
    const fields = name.split('_');
    if (fields[0] !== '7Networks') return 0;
    const n = networks.indexOf(fields[2]!);
    if (n < 0) throw new Error(`${name}: unknown Yeo network`);
    return n + 1;
  };
  const networkFields = SIDES.map((side) =>
    Uint8Array.from(layers.labels[HEMI[side]].schaefer, (label) =>
      label === IN_LESION ? 0 : networkOf(record('schaefer', side, label).source_name!),
    ),
  );
  const networks17 = layers.networks17.networks;
  const fields17 = SIDES.map((side) =>
    Uint8Array.from(layers.labels[HEMI[side]].schaefer, (label) =>
      label === IN_LESION ? 0 : network17Of(record('schaefer', side, label), networks17),
    ),
  );
  // The medial wall, which Desikan-Killiany labels as no region, and the lesion take no value.
  const cortical = SIDES.map((side) =>
    Uint8Array.from(
      layers.labels[HEMI[side]].desikan,
      (label) => +(label !== IN_LESION && record('desikan', side, label).kind === 'cortex'),
    ),
  );
  const language = SIDES.map((side, s) => {
    const bytes = layers.language[HEMI[side]];
    if (bytes.length !== cortical[s]!.length)
      throw new Error(`The ${side} language map does not describe this surface’s vertices`);
    return bytes.map((byte, vertex) => (cortical[s]![vertex] ? byte : 0));
  });
  const strip = SIDES.map((side, s) =>
    centralStrip(
      layers.regions,
      side,
      BODY_STRIP,
      layers.labels[HEMI[side]].destrieux,
      cortical[s]!,
    ),
  );
  const body = SIDES.map((side, s) => bodyCodes(layers.body[HEMI[side]], strip[s]!));
  const entries = layers.atlases.filter(({ id }) => (FSAVERAGE_ATLASES as string[]).includes(id));
  if (entries.length !== FSAVERAGE_ATLASES.length) {
    throw new Error('The default anatomy lacks one of fsaverage’s atlases');
  }
  const ribbon = ribbonOf(codes, surfaces, inLesion);
  const [nx, ny] = GRID;
  const voxelRas = (i: number) =>
    surfaceRas(i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny)));
  const atlases = entries.map((entry): ScanAtlas => {
    const atlas = entry.id as AtlasId;
    const ribbonLabels = Int16Array.from(
      ribbon.vertices,
      (vertex, n) => layers.labels[HEMI[SIDES[ribbon.sides[n]!]!]][atlas][vertex]!,
    );
    const voxelsOf = new Map<string, number[]>();
    ribbonLabels.forEach((label, n) => {
      const key = `${ribbon.sides[n]}:${label}`;
      const list = voxelsOf.get(key);
      if (list) list.push(ribbon.voxels[n]!);
      else voxelsOf.set(key, [ribbon.voxels[n]!]);
    });
    const meshes = SIDES.flatMap((side, s) => {
      const labels = layers.labels[HEMI[side]][atlas];
      const { pial, white } = surfaces[HEMI[side]];
      const owned = verticesByLabel(labels);
      const parcels = splitCortex(cortices[s]!.pial.index, labels);
      const reach = lesionReach(cortices[s]!, labels);
      return parcels
        .filter(({ label }) => label !== IN_LESION)
        .map((parcel): ScanMesh => {
          const source = record(atlas, side, parcel.label);
          const { mesh, surface, thickness, bytes } = parcelMesh(
            cortices[s]!,
            normals[s]!,
            parcel,
            { _NETWORK: networkFields[s]! },
            { networks17: fields17[s]!, language: language[s]!, body: body[s]! },
          );
          const own = owned.get(parcel.label) ?? [];
          const counts = new Uint32Array(networks.length + 1);
          for (const vertex of own) counts[networkFields[s]![vertex]!]!++;
          const assigned = own.length - counts[0]!;
          const shares = networks
            .map((network, n) => ({ network, fraction: counts[n + 1]! / assigned }))
            .filter(({ fraction }) => fraction > 0)
            .sort((a, b) => b.fraction - a.fraction);
          const voxels = voxelsOf.get(`${s}:${parcel.label}`);
          const points = voxels
            ? voxels.map(voxelRas)
            : own.map((v) => [0, 1, 2].map((k) => (pial[v * 3 + k]! + white[v * 3 + k]!) / 2));
          const centroid = [0, 1, 2].map(
            (k) => points.reduce((sum, point) => sum + point[k]!, 0) / points.length,
          ) as [number, number, number];
          const anchor = points.reduce((best, point) =>
            distance2(point, centroid) < distance2(best, centroid) ? point : best,
          ) as [number, number, number];
          return {
            region: {
              ...(Object.fromEntries(
                ATLAS_FIELDS.filter((field) => field in source).map((field) => [
                  field,
                  source[field],
                ]),
              ) as unknown as Region),
              source_vertex_count: own.length,
              networks: assigned ? shares : [],
              ...surface,
              ...(source.kind === 'cortex' && {
                centroid_ras_mm: centroid,
                anchor_ras_mm: anchor,
                ...reach(parcel.label, own),
              }),
            },
            color: labelColor(source),
            ...mesh,
            thickness:
              source.kind === 'cortex'
                ? regionMeasures(
                    cortices[s]!,
                    thickness!,
                    own,
                    layers.ownAnnotations?.includes(atlas) === true,
                  )
                : { bytes: thickness!, region: null, volume: null, vertices: null },
            maps: { ...bytes, counts17: networkCounts(fields17[s]!, own, networks17) },
          };
        });
    });
    const drawn = new Set(meshes.map(({ region }) => region.id));
    const cutLabels: CutLabel[] = SIDES.flatMap((side) =>
      layers.regions
        .filter((region) => region.atlas === atlas && region.hemisphere === side)
        .map((region) => ({
          source_label_id: region.source_label_id!,
          name: region.source_name!,
          color: labelColor(region),
          hemisphere: side,
          kind: 'cortex' as const,
          region_id: region.kind === 'cortex' && drawn.has(region.id) ? region.id : null,
        })),
    );
    const valueOf = new Map(
      cutLabels.map(({ hemisphere, source_label_id }, value) => [
        `${SIDES.indexOf(hemisphere as Side)}:${source_label_id}`,
        value,
      ]),
    );
    return {
      entry,
      meshes,
      ribbon: {
        voxels: ribbon.voxels,
        values: Uint16Array.from(ribbonLabels, (label, n) =>
          valueOf.get(`${ribbon.sides[n]}:${label}`)!,
        ),
        labels: cutLabels,
      },
      vertexLabels: { left: layers.labels.lh[atlas], right: layers.labels.rh[atlas] },
    };
  });
  const areas = SIDES.map((side) => {
    const { white, pial, faces } = surfaces[HEMI[side]];
    return midThicknessAreas(white, pial, faces);
  });
  const hemisphere = (s: number) => ({
    bytes: language[s]!,
    area: areas[s]!,
    cortex: cortical[s]!,
  });
  const bodyHemisphere = (s: number, moves: Side) => ({
    moves,
    ...bodySummary(
      {
        bytes: layers.body[HEMI[SIDES[s]!]],
        area: areas[s]!,
        cortex: cortical[s]!,
        strip: strip[s]!,
      },
      layers.bodyMap.parts,
      Boolean(inLesion),
    ),
  });
  return {
    atlases,
    maps: {
      networks17: {
        entry: layers.networks17,
        assigned: {
          left: fields17[0]!.filter(Boolean).length,
          right: fields17[1]!.filter(Boolean).length,
        },
      },
      language: {
        entry: layers.languageNetwork,
        ...languageSummary(
          { left: hemisphere(0), right: hemisphere(1) },
          layers.languageNetwork.levels,
          Boolean(inLesion),
        ),
        ribbon: {
          voxels: ribbon.voxels,
          values: Uint8Array.from(
            ribbon.vertices,
            (vertex, n) => language[ribbon.sides[n]!]![vertex]!,
          ),
        },
      },
      body: {
        entry: layers.bodyMap,
        hemispheres: { left: bodyHemisphere(0, 'right'), right: bodyHemisphere(1, 'left') },
      },
    },
  };
}

/** A record's colour: its annotation value's, grey for the unlabelled surface (-1). */
const labelColor = (region: Region): Rgb =>
  region.source_label_id === -1 ? UNKNOWN_COLOR : annotationColor(region.source_annotation_value!);

const distance2 = (a: readonly number[], b: readonly number[]) =>
  (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2 + (a[2]! - b[2]!) ** 2;

/** The most parcels the border blend lets meet at one surface point (border-feather.ts). */
const MOST_MEETING = 3;

/** The passes in which a vertex's most common parcel takes the triangles of its least common ones. */
const COMMON_PASSES = 8;

/**
 * Each surface's vertices that sit on a vertex of the other, by equal float bits as the border blend
 * compares them. Two surfaces meshed from one grid hold the same points where one side's labels lie
 * against the other's.
 */
function facingVertices(left: Float32Array, right: Float32Array): [Uint8Array, Uint8Array] {
  const points = (positions: Float32Array) => {
    const words = new Uint16Array(positions.buffer, positions.byteOffset, positions.length * 2);
    return Array.from({ length: positions.length / 3 }, (_, v) =>
      String.fromCharCode(...words.subarray(v * 6, v * 6 + 6)),
    );
  };
  const [ofLeft, ofRight] = [points(left), points(right)];
  const [inLeft, inRight] = [new Set(ofLeft), new Set(ofRight)];
  return [
    Uint8Array.from(ofLeft, (point) => +inRight.has(point)),
    Uint8Array.from(ofRight, (point) => +inLeft.has(point)),
  ];
}

/**
 * Relabel triangles until no vertex has more than MOST_MEETING parcels around it: at such a vertex,
 * the triangles of its least common parcels take its most common one (ties to the lower code).
 * A vertex marked in `alone` keeps one parcel: the other hemisphere's surface holds its point too,
 * and the blend counts the parcels of both.
 *
 * The most common parcel at one vertex can be among the least common at the next, and the two then
 * hand the triangle between them back and forth without end. Past COMMON_PASSES the vertex's lowest
 * code is kept and takes the triangles instead: a triangle's code then only falls, so the passes end.
 */
export function limitJunctions(
  index: Uint32Array,
  labels: Int32Array,
  vertexCount: number,
  alone?: Uint8Array,
): void {
  const starts = new Int32Array(vertexCount + 1);
  for (const vertex of index) starts[vertex + 1]!++;
  for (let v = 0; v < vertexCount; v++) starts[v + 1]! += starts[v]!;
  const around = new Int32Array(index.length);
  const next = starts.slice(0, vertexCount);
  for (let corner = 0; corner < index.length; corner++)
    around[next[index[corner]!]!++] = (corner / 3) | 0;
  let pending = new Set<number>(Array.from({ length: vertexCount }, (_, v) => v));
  for (let pass = 0; pending.size; pass++) {
    const touched = new Set<number>();
    for (const v of pending) {
      const counts = new Map<number, number>();
      for (let i = starts[v]!; i < starts[v + 1]!; i++) {
        const label = labels[around[i]!]!;
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
      const most = alone?.[v] ? 1 : MOST_MEETING;
      if (counts.size <= most) continue;
      const ranked = [...counts].sort(([a, m], [b, n]) => n - m || a - b).map(([label]) => label);
      if (pass >= COMMON_PASSES) {
        const lowest = Math.min(...ranked);
        ranked.splice(ranked.indexOf(lowest), 1);
        ranked.unshift(lowest);
      }
      const kept = new Set(ranked.slice(0, most));
      for (let i = starts[v]!; i < starts[v + 1]!; i++) {
        const t = around[i]!;
        if (kept.has(labels[t]!)) continue;
        labels[t] = ranked[0]!;
        for (let k = 0; k < 3; k++) touched.add(index[t * 3 + k]!);
      }
    }
    pending = touched;
  }
}

/** Both hemispheres' sulcal depth and its span, where the surfaces carry it. */
function sulcalDepth(surfaces: TopoFitSurfaces | undefined): ScanAnatomy['sulc'] {
  if (!surfaces?.lh.sulc && !surfaces?.rh.sulc) return undefined;
  let low = Infinity;
  let high = -Infinity;
  const [left, right] = (['lh', 'rh'] as const).map((hemi) => {
    const { sulc, white } = surfaces[hemi];
    if (sulc?.length !== white.length / 3)
      throw new Error(`${hemi}: the sulcal depth does not hold a value per vertex`);
    for (const mm of sulc) {
      if (!Number.isFinite(mm)) throw new Error(`${hemi}: the sulcal depth is not finite`);
      low = Math.min(low, mm);
      high = Math.max(high, mm);
    }
    return sulc;
  });
  if (!(low < high)) throw new Error('The sulcal depth does not vary');
  return { range_mm: [low, high], fields: { left: left!, right: right! } };
}

/** Each hemisphere's cortex, left then right: on the surfaces given, or meshed from the labels. */
export function scanCortices(
  codes: Uint16Array,
  t1: Uint8Array,
  surfaces?: TopoFitSurfaces,
): HemisphereCortex[] {
  const voxels = GRID[0] * GRID[1] * GRID[2];
  if (codes.length !== voxels || t1.length !== voxels) throw new Error('Expected 256³ volumes');
  if (surfaces) {
    const fromLesion = lesionDistance(codes, GRID);
    return SIDES.map((side) => fittedCortex(codes, t1, surfaces[HEMI[side]], side, fromLesion));
  }
  const enclosed = withoutHindbrainLesion(codes, GRID);
  const boxes = labelBoxes(enclosed, GRID);
  return SIDES.map((side) => marchedCortex(enclosed, t1, boxes, side));
}

/**
 * Every mesh and region of the reader's brain: FreeSurfer codes and the scan's bytes on the grid.
 * The cortex is TopoFit's surfaces when given, otherwise meshed from the labels; with fsaverage's
 * atlases read through its registration it carries those, otherwise Desikan from the labels.
 * `cortices` are `scanCortices` of the same volumes and surfaces.
 */
export function buildAnatomy(
  codes: Uint16Array,
  t1: Uint8Array,
  surfaces?: TopoFitSurfaces,
  layers?: AtlasLayers,
  cortices = scanCortices(codes, t1, surfaces),
): ScanAnatomy {
  if (layers && !surfaces) throw new Error('fsaverage’s atlases are read on TopoFit’s surfaces');
  const sulc = sulcalDepth(surfaces);
  const placed = placements(codes, GRID);
  if (sulc) {
    const [low, high] = sulc.range_mm;
    SIDES.forEach((side, s) => {
      cortices[s]!.sulc = sulc.fields[side].map((mm) => (mm - low) / (high - low));
    });
  }
  const normals = cortices.map(({ pial }) => vertexNormals(pial.positions, pial.index));
  const inLesion = cortices.some(({ parcels }) => parcels.some(isLesion))
    ? {
        left: Uint8Array.from(cortices[0]!.parcels, (code) => +isLesion(code)),
        right: Uint8Array.from(cortices[1]!.parcels, (code) => +isLesion(code)),
      }
    : undefined;
  const facing = surfaces
    ? []
    : facingVertices(cortices[0]!.pial.positions, cortices[1]!.pial.positions);
  const measured = cortices.flatMap(({ thickness }) => (thickness ? [thickness] : []));
  const hemisphere = (thickness: Float32Array) => {
    const vertices = thickness.keys();
    return {
      mean_mm: meanThickness(thickness, vertices)?.[0] ?? null,
      vertices: thickness.filter(Boolean).length,
    };
  };
  return {
    ...(surfaces && layers
      ? {
          ...fittedAtlases(codes, surfaces, cortices, normals, layers, inLesion),
          networks: layers.networks,
        }
      : {
          atlases: [
            {
              entry: DESIKAN,
              meshes: SIDES.flatMap((side, s) =>
                desikanMeshes(cortices[s]!, normals[s]!, placed, side, facing[s]),
              ),
              ...(surfaces && {
                vertexLabels: {
                  left: labelsOf(cortices[0]!),
                  right: labelsOf(cortices[1]!),
                },
              }),
            },
          ],
        }),
    ...(surfaces && {
      unparcelled: {
        left: unparcelledShare(cortices[0]!),
        right: unparcelledShare(cortices[1]!),
      },
    }),
    structures: structureMeshes(codes, placed),
    envelopes: SIDES.flatMap((side, s) => hemisphereEnvelopes(cortices[s]!, normals[s]!, side)),
    ...(measured.length && {
      thickness: {
        display_range_mm: displayRange(measured),
        hemispheres: { left: hemisphere(measured[0]!), right: hemisphere(measured[1]!) },
        fields: { left: measured[0]!, right: measured[1]! },
      },
    }),
    ...(sulc && { sulc }),
    ...(inLesion && { inLesion }),
  };
}

/**
 * Each cortical region's `given` columns of aparc.stats on the white surface `surfaces` built the
 * cortex on, by region id (curvature.ts). The curvature is computed only where a curvature column is
 * given; NumVert and SurfArea need the vertex areas alone.
 */
export function surfaceMeasures(
  anatomy: ScanAnatomy,
  surfaces: TopoFitSurfaces,
  given: readonly SurfaceColumn[],
): Record<string, Partial<Record<SurfaceColumn, number>>> {
  const curved = given.includes('MeanCurv');
  const white = Object.fromEntries(
    SIDES.map((side) => {
      const { white, faces } = surfaces[HEMI[side]];
      return [side, curved ? surfaceCurvature(white, faces) : { area: vertexAreas(white, faces) }];
    }),
  );
  return Object.fromEntries(
    anatomy.atlases.flatMap(({ meshes }) =>
      meshes.flatMap(({ region, thickness }) =>
        thickness?.vertices
          ? [
              [
                region.id,
                givenSurface(regionSurface(white[region.hemisphere]!, thickness.vertices), given),
              ],
            ]
          : [],
      ),
    ),
  );
}

/**
 * Writes the openness cast on each hemisphere's pial surface, left then right, into the cortex
 * meshes of every atlas (occlusion.ts).
 */
export function shadeCortex(anatomy: ScanAnatomy, openness: readonly Float32Array[]): void {
  SIDES.forEach((side, s) => {
    const pial = anatomy.envelopes.find(
      ({ hemisphere, boundary }) => hemisphere === side && boundary === 'pial',
    )!;
    if (openness[s]?.length !== pial.positions.length / 3)
      throw new Error(`${side}: the openness does not hold a value per vertex`);
    if (!openness[s].every((share) => share >= 0 && share <= 1))
      throw new Error(`${side}: the openness is not a share`);
  });
  for (const { meshes } of anatomy.atlases) {
    for (const { region, native, attributes } of meshes) {
      const side = SIDES.indexOf(region.hemisphere as Side);
      const shares = attributes?.['_OPENNESS'];
      if (side < 0 || !native || !shares) throw new Error(`${region.id} is not a cortex mesh`);
      native.forEach((vertex, at) => (shares[at] = openness[side]![vertex]!));
    }
  }
}

/**
 * The anatomy with its cortex shaded. This thread builds it once the workers have started on the
 * openness of its pial surfaces, so the two run side by side.
 */
export async function shadedAnatomy(
  codes: Uint16Array,
  t1: Uint8Array,
  occlusion: Occlusion,
  surfaces?: TopoFitSurfaces,
  layers?: AtlasLayers,
  cortices = scanCortices(codes, t1, surfaces),
): Promise<ScanAnatomy> {
  const { started, openness } = castSurfaces(
    cortices.map(({ pial }) => pial),
    occlusion,
  );
  const [anatomy, shares] = await Promise.all([
    started.then(() => buildAnatomy(codes, t1, surfaces, layers, cortices)),
    openness,
  ]);
  shadeCortex(anatomy, shares);
  return anatomy;
}

/** The anatomy unshaded, to be measured and not drawn. A surface the cast refuses is refused here too. */
export function measuredAnatomy(
  codes: Uint16Array,
  t1: Uint8Array,
  occlusion: Occlusion,
  surfaces?: TopoFitSurfaces,
  layers?: AtlasLayers,
): ScanAnatomy {
  const cortices = scanCortices(codes, t1, surfaces);
  const anatomy = buildAnatomy(codes, t1, surfaces, layers, cortices);
  checkCast(
    cortices.map(({ pial }) => pial),
    occlusion,
  );
  return anatomy;
}
