import { encodeCsv } from '../csv.ts';
import type { JulichTable } from '../../types/index.ts';
import type { JulichField, VoxelSample } from './julich-probabilities.ts';
import { parseCoordinate, type Coordinate } from './parse.ts';

export const PEAK_LIMIT = 100;
export const PEAK_SPACE = 'mni152nlin2009casym';
export const PEAK_TEMPLATE = 'MNI152NLin2009cAsym';

export interface Peak {
  line: number;
  id: string;
  point: Coordinate;
}
export interface PeakResult extends Peak, VoxelSample {
  sameVoxel: number[];
}
export type PeakFilter = 'all' | 'multiple' | 'gap' | 'shared' | 'empty';

/** Delimited columns cannot shift left over an empty cell. An ID needs an explicit header
 * so a leading statistic or a fourth coordinate is never silently accepted as a label. */
function triple(text: string): Coordinate | null {
  if (text.includes('\t') || text.includes(';')) {
    const cells = text.split(text.includes('\t') ? '\t' : ';');
    if (cells.length !== 3 || cells.some((cell) => !cell.trim())) return null;
    return parseCoordinate(cells.join(';'));
  }
  if (text.includes(',')) {
    const cells = text.split(',');
    if (cells.length !== 3 || cells.some((cell) => !cell.trim())) return null;
  }
  return parseCoordinate(text);
}

export function parsePeaks(text: string) {
  const peaks: Peak[] = [];
  const invalid: number[] = [];
  let first = true;
  let delimiter: string | undefined;
  let count = 0;
  for (const [i, raw] of text.split(/\r\n?|\n/).entries()) {
    if (!raw.trim()) continue;
    if (first) {
      first = false;
      const header = raw.trim().toLowerCase();
      const match = /^id *([,;\t]) *x *\1 *y *\1 *z$/.exec(header);
      if (match) {
        delimiter = match[1];
        continue;
      }
      if (/^x[\s,;]+y[\s,;]+z$/.test(header)) continue;
    }
    count++;
    if (count > PEAK_LIMIT) return { peaks: [], invalid: [], tooMany: true };
    let id = '';
    let values = raw;
    if (delimiter) {
      const columns = raw.split(delimiter);
      id = columns.shift()!.trim();
      if (columns.length !== 3 || !/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._()/-]{0,63}$/u.test(id)) {
        invalid.push(i + 1);
        continue;
      }
      values = columns.join(delimiter);
    }
    const point = triple(values);
    if (!point || !point.every(Number.isFinite)) invalid.push(i + 1);
    else peaks.push({ line: i + 1, id, point });
  }
  return { peaks, invalid, tooMany: false };
}

/** The citation is the reader's attribution, never fetched or treated as verified. */
export function peakSource(text: string): string | null {
  const value = text
    .trim()
    .replace(/^https?:\/\/doi\.org\//i, '')
    .replace(/^doi:\s*/i, '');
  if (!text.trim()) return '';
  if (/^10\.\d{4,9}\/[^\s]+$/i.test(value)) return 'doi:' + value;
  const pmid = /^(?:pmid:?\s*)?([1-9]\d{0,8})$/i.exec(text.trim());
  return pmid ? 'pmid:' + pmid[1] : null;
}

/** Keep the paper's order. Distinct coordinates can hit the same voxel. Never sum these maps. */
export function samplePeaks(field: JulichField, peaks: readonly Peak[]): PeakResult[] {
  if (field.table.space !== PEAK_SPACE) throw new Error('Wrong template for peak table');
  const groups = new Map<string, number[]>();
  const results = peaks.map((peak) => {
    const sample = field.sample(peak.point);
    const key = sample.centre?.join(',');
    if (key) {
      const lines = groups.get(key) ?? [];
      lines.push(peak.line);
      groups.set(key, lines);
    }
    return { ...peak, ...sample };
  });
  return results.map((result) => ({
    ...result,
    sameVoxel: result.centre
      ? groups.get(result.centre.join(','))!.filter((n) => n !== result.line)
      : [],
  }));
}

export function filterPeaks(results: readonly PeakResult[], filter: PeakFilter) {
  return results.filter((row) => {
    switch (filter) {
      case 'all':
        return true;
      case 'multiple':
        return row.rows.length > 1;
      case 'gap':
        return row.rows.some((entry) => entry.area.kind === 'gap');
      case 'shared':
        return row.sameVoxel.length > 0;
      case 'empty':
        return !row.rows.length;
    }
  });
}

/** Every input row survives export, even with no value at the display threshold. */
export function peaksCsv(results: readonly PeakResult[], table: JulichTable, source: string) {
  if (!results.length) throw new RangeError('No peaks to export');
  return encodeCsv(
    results.flatMap(({ line, id, point, centre, status, rows, sameVoxel }) =>
      (rows.length ? rows : [null]).map((entry) => ({
        input_line: line,
        id,
        reader_source: source,
        template: PEAK_TEMPLATE,
        x_mm: point[0],
        y_mm: point[1],
        z_mm: point[2],
        voxel_x_mm: centre?.[0] ?? '',
        voxel_y_mm: centre?.[1] ?? '',
        voxel_z_mm: centre?.[2] ?? '',
        other_input_lines_at_voxel: sameVoxel.join(' '),
        status,
        map: entry?.area.name ?? '',
        hemisphere: entry?.area.hemisphere ?? '',
        kind: entry?.area.kind ?? '',
        probability: entry?.probability ?? '',
        stored_value: entry ? Math.round(entry.probability * table.steps) : '',
        denominator: table.steps,
        display_floor: table.display_floor,
        method:
          'Planum sparse maps rounded to 1/' +
          table.steps +
          '. Nearest voxel, half up. Map probabilities can overlap.',
        atlas: table.label + ' ' + table.version,
        credit: 'Amunts et al. (EBRAINS) and Amunts et al. (2020)',
        dataset: table.dataset,
        citation: table.citations.join(' '),
        license: table.license,
        terms: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
      })),
    ),
  );
}
