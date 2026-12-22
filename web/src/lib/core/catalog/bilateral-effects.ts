import definition from '../../../../../config/disorder-effects.yaml';
import archived from '../../../../../data/disorder-effects.json' with { type: 'json' };
import notice from '../../../../../public/models/licenses/ENIGMA-Toolbox-BSD-3-Clause.txt?raw';
import type { Language, Manifest, Region } from '../../types/index.ts';
import { encodeCsv } from '../csv.ts';
import { labelOf } from './labels.ts';
import type {
  Disorder,
  DisorderEffects,
  DisorderMeasure,
  DisorderStudy,
} from './disorder-effects.ts';

export const SIDES = ['left', 'right'] as const;
type Side = (typeof SIDES)[number];
type Pair = { key: string; name: string } & Record<Side, Region>;
/** `inPaper`: whether it passes the paper's own correction, null where that is not the stricter one. */
export type Estimate = { d: number; significant: boolean; inPaper: boolean | null };
interface RawMeasure {
  file: string;
  route: string;
  p_moved: string[];
  groups_swapped: boolean;
  pooled: boolean;
  patients: number | null;
  controls: number | null;
  rows: { region: string[]; d: number; significant: boolean; significant_in_paper?: boolean }[];
}
type Specification = {
  source: { commit: string; pmid: number };
  false_discovery_rate: number;
  structures: Record<string, Record<Side, number>>;
  disorders: ({ id: string } & Record<
    DisorderMeasure,
    { file: [string, string]; pmid: number } | { withheld: Record<Language, string> }
  >)[];
};
const spec = definition as Specification;
const BH_ROUTE = 'Benjamini–Hochberg over the published p';
export const BH = 'https://doi.org/10.1111/j.2517-6161.1995.tb02031.x';
export const INTERACTION = 'https://doi.org/10.1038/nn.2886';
export const LICENCE = notice.trim();

// Publication notices listed in docs/features/disorder-effects.md. The pinned
// toolbox files do not indicate whether they incorporate these corrections.
const corrections: Record<number, string[]> = {
  26033243: ['10.1038/mp.2015.118'],
  27609241: ['10.1176/appi.ajp.2016.17310correction', '10.1176/appi.ajp.2017.1742correction'],
  28219628: ['10.1016/S2215-0366(17)30213-4'],
};

export interface Study {
  disorder: Disorder;
  measure: DisorderMeasure;
  meta: DisorderStudy;
  file: string;
  sha256: string;
  bh: boolean;
  corrections: string[];
  /** Rows whose p the source table prints on another row (config/disorder-effects.yaml, p_from_row). */
  moved: string[];
  /** The table's patient and control counts are exchanged in the source file. */
  swapped: boolean;
  values: Map<string, Estimate>;
}

export interface BilateralRow {
  pair: Pair;
  study: Study;
}

/** Invert the same cortical names and aseg label lookup used in
 * brain_model/layers/disorder_effects.py. No left/right id arithmetic. */
function pairsFor(
  manifest: Pick<Manifest, 'regions'>,
  data: DisorderEffects,
  measure: DisorderMeasure,
  lang: Language,
) {
  const pairs = new Map<string, Partial<Record<Side, Region>>>();
  const listed = new Set(data.regions);
  for (const region of manifest.regions) {
    const side = region.hemisphere;
    if (
      !listed.has(region.id) ||
      side === 'midline' ||
      region.atlas !== (measure === 'volume' ? 'aseg' : 'desikan')
    )
      continue;
    const key =
      measure === 'volume'
        ? Object.keys(spec.structures).find(
            (code) => spec.structures[code]![side] === region.source_label_id,
          )
        : region.source_name;
    if (!key || pairs.get(key)?.[side]) return [];
    pairs.set(key, { ...pairs.get(key), [side]: region });
  }
  const result: Pair[] = [];
  for (const [key, { left, right }] of pairs) {
    if (!left || !right) return [];
    const name = labelOf(left, lang)?.name;
    if (!name || name !== labelOf(right, lang)?.name) return [];
    result.push({ key, name, left, right });
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, lang));
}

function verifyStudy(
  disorder: Disorder,
  measure: DisorderMeasure,
  raw: RawMeasure | undefined,
  pairs: Pair[],
): Study | null {
  const pin = spec.disorders.find((d) => d.id === disorder.id)?.[measure];
  const meta = disorder.measures[measure];
  if (
    !pin ||
    'withheld' in pin ||
    !meta ||
    !raw ||
    pin.pmid !== meta.pmid ||
    pin.file[0] !== raw.file ||
    raw.rows.length !== meta.tested ||
    raw.patients !== meta.patients ||
    raw.controls !== meta.controls ||
    raw.pooled !== !!meta.pooled ||
    (raw.route !== BH_ROUTE && raw.route !== 'published FDR')
  )
    return null;
  const values = new Map<string, Estimate>();
  for (const row of raw.rows) {
    const [side, key] = row.region;
    if (
      (side !== 'left' && side !== 'right') ||
      !Number.isFinite(row.d) ||
      typeof row.significant !== 'boolean'
    )
      return null;
    const id = pairs.find((p) => p.key === key)?.[side].id;
    if (!id || values.has(id)) return null;
    if (row.significant ? disorder.effects[id] !== row.d : disorder.effects[id] !== undefined)
      return null;
    const inPaper = row.significant_in_paper ?? null;
    if (!!disorder.beyond_paper?.includes(id) !== (row.significant && inPaper === false))
      return null;
    values.set(id, { d: row.d, significant: row.significant, inPaper });
  }
  for (const pair of pairs) {
    const left = values.has(pair.left.id),
      right = values.has(pair.right.id);
    // The only unreported pair in the pinned study tables.
    const absent = measure === 'volume' && disorder.id === 'adhd' && pair.key === 'LatVent';
    if (left !== right || left === absent) return null;
  }
  const prefix = measure === 'volume' ? 'aseg:' : 'desikan:';
  if (Object.keys(disorder.effects).some((id) => id.startsWith(prefix) && !values.has(id)))
    return null;
  return {
    disorder,
    measure,
    meta,
    file: raw.file,
    sha256: pin.file[1],
    bh: raw.route === BH_ROUTE,
    corrections: corrections[meta.pmid] ?? [],
    moved: raw.p_moved,
    swapped: raw.groups_swapped,
    values,
  };
}

/** The complete, pre-existing local tables are loaded with the dialog only.
 * Withhold a whole study on a mismatch. Never fill a gap with a zero. */
export function studyGrid(
  manifest: Pick<Manifest, 'regions'>,
  data: DisorderEffects,
  measure: DisorderMeasure,
  lang: Language,
  records = archived,
) {
  const pairs = pairsFor(manifest, data, measure, lang);
  const studies: Study[] = [];
  const ok =
    records.derivation.commit === data.source.commit &&
    data.source.commit === spec.source.commit &&
    data.source.pmid === spec.source.pmid &&
    records.derivation.false_discovery_rate === data.false_discovery_rate &&
    data.false_discovery_rate === spec.false_discovery_rate &&
    records.validation.length > 0 &&
    records.validation.every((v) => v.passed);
  if (ok)
    for (const disorder of data.disorders) {
      const candidates = records.disorders.filter((d) => d.id === disorder.id);
      if (candidates.length !== 1) continue;
      const raw = (candidates[0]!.measures as Partial<Record<DisorderMeasure, RawMeasure>>)[
        measure
      ];
      const study = verifyStudy(disorder, measure, raw, pairs);
      if (study) studies.push(study);
    }
  // One symmetric scale for all studies of this measure, even after a pivot.
  const max = Math.max(...studies.flatMap((s) => [...s.values.values()].map((v) => Math.abs(v.d))));
  const limit = Math.max(0.5, Math.ceil(max * 2) / 2);
  const withheld = data.disorders.flatMap((d) => d.withheld?.[measure]?.[lang] ?? []);
  const omitted = data.disorders.length - withheld.length - studies.length;
  return { pairs, studies, limit, withheld, omitted };
}
export type StudyGrid = ReturnType<typeof studyGrid>;

export function rowsFor(grid: StudyGrid, by: 'pair' | 'study', key: string): BilateralRow[] {
  if (by === 'pair') {
    const pair = grid.pairs.find((p) => p.key === key);
    return pair ? grid.studies.map((study) => ({ pair, study })) : [];
  }
  const study = grid.studies.find((s) => s.disorder.id === key);
  return study ? grid.pairs.map((pair) => ({ pair, study })) : [];
}

export const axisPosition = (d: number, limit: number) => 50 + (50 * d) / limit;
export const paper = (pmid: number) => 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/';

export function studyCsv(data: DisorderEffects, rows: BilateralRow[]) {
  return encodeCsv(
    rows.flatMap(({ pair, study }, i) =>
      SIDES.map((side) => {
        const r = pair[side],
          value = study.values.get(r.id);
        const { meta } = study;
        return {
          disorder: study.disorder.name.en,
          subgroup: meta.population?.en ?? '',
          measure: study.measure,
          region_id: r.id,
          source_name: r.source_name,
          hemisphere: side,
          patients_minus_controls_d: value?.d ?? '',
          table_status: value
            ? value.significant
              ? 'passed_fdr'
              : 'did_not_pass_fdr'
            : 'not_reported',
          fdr_threshold: data.false_discovery_rate,
          fdr_method: study.bh ? BH_ROUTE : 'published FDR',
          passes_stricter_correction_of_the_paper: value?.inPaper ?? '',
          one_value_for_both_hemispheres: !!meta.pooled,
          study_note: meta.note?.en ?? '',
          p_moved_from_another_row: study.moved.join(' '),
          median_patients: meta.patients ?? '',
          median_controls: meta.controls ?? '',
          group_counts_exchanged_in_the_file: study.swapped,
          tested_regions: meta.tested,
          paper: paper(meta.pmid),
          correction_notices_application_unknown: study.corrections
            .map((x) => 'https://doi.org/' + x)
            .join(' '),
          source: data.source.short,
          revision: data.source.commit,
          file: study.file,
          sha256: study.sha256,
          toolbox_paper: paper(data.source.pmid),
          interpretation:
            'Separate group contrasts. No test of hemisphere or disorder differences.',
          licence: 'BSD-3-Clause',
          licence_text: i === 0 && side === 'left' ? LICENCE : '',
        };
      }),
    ),
  );
}
