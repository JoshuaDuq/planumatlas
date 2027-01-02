import type { Language, Manifest, Region, RegionHemisphere, Rgb, Vec3 } from '../../types/index.ts';
import { labelOf } from '../catalog/labels.ts';
import { readoutOf } from '../coordinates/readout.ts';
import { encodeCsv } from '../csv.ts';
import { foldForSearch } from '../tracts.ts';

interface GridLabel {
  source_label_id: number;
  region_id: string | null;
  name?: string;
  color: Rgb;
  hemisphere: RegionHemisphere;
}

export const atlases = ['destrieux', 'desikan', 'hcp-mmp', 'julich', 'schaefer'] as const;
export type Side = 'left' | 'right';
export type Sort = 'count' | 'share' | 'peak';
export type Range = { low: number; high: number };
interface Grid {
  data: Uint8Array | Uint16Array;
  shape: Vec3;
  affine: readonly (readonly number[])[];
  file: string;
}
export interface LanguageGrids {
  labels: readonly (GridLabel & { kind: string })[];
  anatomy: Grid;
  language: Grid;
}
export interface Parcel {
  id: string;
  side: Side;
  region: Region | null;
  voxels: number;
  bins: Uint32Array;
  max: number;
  position: Vec3 | null;
}
export interface Profile {
  parcels: Parcel[];
  atlas: string;
  file: string;
}
const group = 804;
const levels = 255;

/** The source gate accepts at most 0.01 participant of floating error.
 * Keep both half-byte endpoints, even where rounding to even would rule one out. */
export function peopleAt(code: number): Range {
  if (!Number.isInteger(code) || code < 1 || code > levels)
    throw new RangeError('Expected a positive LanA byte.');
  return {
    low: Math.max(0, Math.ceil(((code - 0.5) * group) / levels - 0.01)),
    high: Math.min(group, Math.floor(((code + 0.5) * group) / levels + 0.01)),
  };
}
const bounds = Array.from({ length: levels + 1 }, (_, q) =>
  q ? peopleAt(q) : { low: 0, high: 0 },
);
export function cutoff(percent: number) {
  if (!Number.isInteger(percent) || percent < 10 || percent > 90)
    throw new RangeError('Expected an integer threshold from 10 to 90.');
  return Math.ceil((percent * group) / 100);
}

function origin(grid: Grid): Vec3 {
  const { shape, affine: m, data } = grid;
  const expected = [
    [-1, 0, 0],
    [0, 0, 1],
    [0, -1, 0],
    [0, 0, 0],
  ];
  if (
    shape.length !== 3 ||
    !shape.every((n) => Number.isInteger(n) && n > 0) ||
    data.length !== shape[0] * shape[1] * shape[2] ||
    m.length !== 4 ||
    m.some(
      (r, i) =>
        r.length !== 4 || !Number.isInteger(r[3]) || expected[i]!.some((x, j) => x !== r[j]),
    ) ||
    m[3]![3] !== 1
  )
    throw new Error('Expected the native 1 mm FreeSurfer orientation and an integer crop.');
  return [m[0]![3]!, m[1]![3]!, m[2]![3]!];
}

/** Join voxel centres by the integer translation between the two published
 * crops. No interpolation, and no assumption that the crops are identical. */
export function profile(manifest: Manifest, atlas: string, grids: LanguageGrids): Profile {
  const { anatomy, language, labels } = grids;
  const lana = manifest.language_network;
  if (
    !['cdmd', 'mni152'].includes(manifest.anatomy.id) ||
    !atlases.some((a) => a === atlas) ||
    lana?.people !== group ||
    lana.levels !== levels ||
    lana.volume.file !== language.file ||
    !(language.data instanceof Uint8Array)
  )
    throw new Error('Unsupported language map.');
  const [r, a, s] = origin(language),
    [rr, aa, ss] = origin(anatomy);
  const [nx, ny, nz] = language.shape,
    [sx, sy, sz] = anatomy.shape;
  const dx = rr - r,
    dy = ss - s,
    dz = a - aa;
  const byId = new Map<string, Parcel>();
  function add(id: string, side: Side, region: Region | null) {
    if (byId.has(id)) throw new Error('Duplicate language parcel.');
    byId.set(id, {
      id,
      side,
      region,
      voxels: 0,
      bins: new Uint32Array(levels + 1),
      max: 0,
      position: null,
    });
  }
  for (const region of manifest.regions) {
    if (region.atlas !== atlas || region.kind !== 'cortex') continue;
    if (region.hemisphere === 'midline') throw new Error('Unsupported cortical hemisphere.');
    add(region.id, region.hemisphere, region);
  }
  for (const side of ['left', 'right'] as const) add('unassigned:' + side, side, null);
  const totals = new Uint32Array(labels.length);
  for (let i = 0; i < anatomy.data.length; i++) {
    const q = anatomy.data[i]!;
    if (q >= totals.length) throw new Error('Unknown label index.');
    totals[q] = totals[q]! + 1;
  }
  const seen = new Set<string>();
  const byCode = labels.map((row, code) => {
    if (row.kind !== 'cortex') return null;
    const parcel = byId.get(row.region_id ?? 'unassigned:' + row.hemisphere);
    // Other atlases retain unused dictionary entries for the original Destrieux cortex.
    if (!parcel) {
      if (totals[code]) throw new Error('Unexpected cortical label.');
      return null;
    }
    if (row.hemisphere !== parcel.side || (parcel.region && seen.has(parcel.id)))
      throw new Error('Ambiguous cortical label.');
    seen.add(parcel.id);
    parcel.voxels += totals[code]!;
    return parcel;
  });
  const parcels = [...byId.values()];
  if (parcels.some((p) => p.region && !seen.has(p.id))) throw new Error('Missing cortical label.');
  let offset = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++) {
      const base = dx + sx * (y + dy + sy * (z + dz));
      for (let x = 0; x < nx; x++, offset++) {
        const code = language.data[offset]!;
        if (!code) continue;
        if (x + dx < 0 || x + dx >= sx || y + dy < 0 || y + dy >= sy || z + dz < 0 || z + dz >= sz)
          throw new Error('Language voxel outside the label crop.');
        const row = byCode[anatomy.data[base + x]!];
        if (!row) throw new Error('Language voxel without a cortical assignment or explicit gap.');
        row.bins[code] = row.bins[code]! + 1;
        if (code > row.max) {
          row.max = code;
          row.position = [r - x, a + z, s - y];
        }
      }
    }
  return { parcels, atlas, file: anatomy.file };
}

/** Byte zero can also mean outside the grey ribbon. No permitted floor can
 * count it. The denominator remains every voxel with that cortical label. */
export function coverage(row: Parcel, percent: number): Range {
  const required = cutoff(percent);
  let low = 0,
    high = 0;
  for (let b = row.max; b >= 1; b--) {
    if (bounds[b]!.high < required) break;
    const n = row.bins[b]!;
    high += n;
    if (bounds[b]!.low >= required) low += n;
  }
  return { low, high };
}
export function series(row: Parcel) {
  return Array.from({ length: 9 }, (_, i) => {
    const floor = (i + 1) * 10;
    return { floor, ...coverage(row, floor) };
  });
}
export function overview(data: Profile, side: Side | 'both', percent: number, lang: Language) {
  const total = { low: 0, high: 0 },
    gap = { low: 0, high: 0 };
  const rows = data.parcels
    .filter((row) => side === 'both' || side === row.side)
    .map((p) => {
      const count = coverage(p, percent);
      total.low += count.low;
      total.high += count.high;
      if (!p.region) {
        gap.low += count.low;
        gap.high += count.high;
      }
      const share =
        p.voxels && p.region ? { low: count.low / p.voxels, high: count.high / p.voxels } : null;
      const name = p.region ? (labelOf(p.region, lang)?.name ?? p.id) : '';
      return { p, count, share, name };
    });
  return { total, gap, rows };
}
export type Row = ReturnType<typeof overview>['rows'][number];
const fold = (s: string) => foldForSearch(s, 'en');
export function rank(rows: readonly Row[], query: string, order: Sort) {
  const text = fold(query).trim();
  const exact = text.includes(':') && rows.find((row) => row.p.region && fold(row.p.id) === text);
  if (exact) return [exact];
  const terms = text.split(/\s+/);
  function metric(row: Row) {
    return order === 'count'
      ? row.count.low
      : order === 'share'
        ? (row.share?.low ?? -1)
        : row.p.max;
  }
  return rows
    .filter(
      (row) =>
        row.p.region &&
        terms.every((t) =>
          fold([row.name, row.p.id, row.p.region?.source_name].join(' ')).includes(t),
        ),
    )
    .sort(
      (x, y) =>
        metric(y) - metric(x) ||
        y.count.low - x.count.low ||
        y.count.high - x.count.high ||
        x.p.id.localeCompare(y.p.id, 'en'),
    );
}
export function sources(m: Manifest, atlas: string) {
  return [
    ...new Set([
      m.language_network!.dataset,
      ...m.language_network!.citations,
      m.anatomy.individual
        ? m.anatomy.source_url!
        : 'https://doi.org/10.1016/S1053-8119(09)70884-5',
      'https://doi.org/10.1006/nimg.1998.0395',
      ...m.atlases.filter((a) => a.id === atlas || a.id === 'destrieux').map((a) => a.citation),
    ]),
  ];
}

export function csv(
  m: Manifest,
  data: Profile,
  side: Side | 'both',
  percent: number,
  credit: string,
) {
  const lana = m.language_network!;
  if (data.atlas === 'hcp-mmp' && !credit.trim()) throw new Error('Missing HCP acknowledgement.');
  const refs = sources(m, data.atlas).join(' ');
  const { rows } = overview(data, side, percent, 'en');
  const readout = readoutOf(m.coordinate_spaces);
  return encodeCsv(
    rows.map(({ p, count, share }) => {
      const peak = p.max ? peopleAt(p.max) : null;
      const mni = p.position && readout.point(p.position);
      return {
        anatomy: m.anatomy.id,
        atlas: data.atlas,
        hemisphere: p.side,
        id: p.id,
        source_label: p.region?.source_name ?? '',
        people: lana.people,
        threshold_percent: percent,
        minimum_people: cutoff(percent),
        cortical_label_voxels: p.region ? p.voxels : '',
        above_min_voxels: count.low,
        above_max_voxels: count.high,
        fraction_min: share?.low ?? '',
        fraction_max: share?.high ?? '',
        max_positive_byte: p.max || '',
        peak_people_min: peak?.low ?? '',
        peak_people_max: peak?.high ?? '',
        voxels_at_max: p.max ? p.bins[p.max] : '',
        ...(readout.mni && {
          first_max_mni152nlin2009casym_x_mm: mni?.[0] ?? '',
          first_max_mni152nlin2009casym_y_mm: mni?.[1] ?? '',
          first_max_mni152nlin2009casym_z_mm: mni?.[2] ?? '',
        }),
        first_max_surface_r_mm: p.position?.[0] ?? '',
        first_max_surface_a_mm: p.position?.[1] ?? '',
        first_max_surface_s_mm: p.position?.[2] ?? '',
        voxel_mm3: 1,
        labels: data.file,
        map: lana.volume.file,
        method:
          'Matched native voxel centres. Conservative bounds from 8-bit rounded group shares. First maximum in F order.',
        sources: refs,
        map_credit: 'Lipkin et al. 2022 · LanA via Planum · ' + lana.license,
        hcp_acknowledgement: data.atlas === 'hcp-mmp' ? credit : '',
        drawn_scale: readout.scale,
      };
    }),
  );
}
