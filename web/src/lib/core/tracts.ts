import type { Language, TractBundle as LoadedBundle } from '../types/index.ts';
import { csvCell, planumBuild } from './csv.ts';
import { TRACT_CLASSES } from './diffusion/catalogs.ts';
import type { TractBundle, TractCatalog, TractClass } from './diffusion/catalogs.ts';
import { decimal, percent, withUnit } from './format.ts';
import { spellings } from './spellings.ts';

/** The length filter's range in millimetres. */
export const MINIMUM_LENGTH = { min: 1, max: 250, step: 1 } as const;

const SIDES: readonly string[] = ['left', 'right'];

export interface TractRow {
  key: string;
  sided: boolean;
  fibreClass: TractClass;
  members: { bundle: TractBundle; part: string }[];
}

/**
 * One row per tract: a bundle's left and right files pair up, numbered segments share a row, and a
 * bundle whose id names neither (`mcp`) is a tract of its own, named without a qualifier.
 */
export function tractRows(bundles: readonly TractBundle[]): TractRow[] {
  const rows = new Map<string, TractRow>();
  for (const bundle of bundles) {
    const match = bundle.id.match(/^(.+)-(left|right|\d+)$/);
    const [key, part] = match ? [match[1]!, match[2]!] : [bundle.id, ''];
    if (!part && Object.values(bundle.name).some((name) => name.includes(' · '))) {
      throw new Error(`Tract bundle ${bundle.id} names neither a side nor a segment.`);
    }
    if (!TRACT_CLASSES.includes(bundle.class)) {
      throw new Error(`Tract bundle ${bundle.id} has no known fibre class.`);
    }
    let row = rows.get(key);
    if (!row) {
      row = { key, sided: SIDES.includes(part), fibreClass: bundle.class, members: [] };
      rows.set(key, row);
    } else if (!part || !row.members[0]!.part) {
      throw new Error(`Tract ${key} is one bundle and shares its row.`);
    }
    if (row.sided !== SIDES.includes(part)) {
      throw new Error(`Tract ${key} mixes sides and segments.`);
    }
    if (row.fibreClass !== bundle.class) {
      throw new Error(`Tract ${key} mixes fibre classes.`);
    }
    row.members.push({ bundle, part });
  }
  for (const row of rows.values()) {
    if (row.sided) row.members.sort((a, b) => SIDES.indexOf(a.part) - SIDES.indexOf(b.part));
  }
  return [...rows.values()];
}

/** The rows of each fibre class, in list order; a class without rows is left out. */
export function tractGroups(rows: readonly TractRow[]) {
  return TRACT_CLASSES.map((fibreClass) => ({
    fibreClass,
    rows: rows.filter((row) => row.fibreClass === fibreClass),
  })).filter((group) => group.rows.length > 0);
}

/** A row of one numbered bundle is a whole tract: its key is "Whole", not its number. */
export const isWhole = (row: TractRow) => !row.sided && row.members.length === 1;

/**
 * What the members' names share: the tract before " · side" (or " · whole"), or before the
 * segment number; a tract of one bundle without a side or segment is that bundle's name.
 */
export function tractRowName(row: TractRow, lang: Language): string {
  const stems = row.members.map(({ bundle, part }) => {
    const name = bundle.name[lang];
    if (!part) return name;
    const cut = name.lastIndexOf(' · ');
    if (cut < 0) throw new Error(`Tract name "${name}" has no qualifier.`);
    return row.sided || isWhole(row) ? name.slice(0, cut) : name.replace(/\s*\d+$/, '');
  });
  if (new Set(stems).size !== 1) {
    throw new Error(`Tract ${row.key} members disagree on a name: ${stems.join(' / ')}`);
  }
  return stems[0]!;
}

/** A bundle's full name, with a segment's anatomical part: "… segment 7 · splenium". */
export function bundleName(bundle: TractBundle, lang: Language): string {
  return bundle.segment ? `${bundle.name[lang]} · ${bundle.segment[lang]}` : bundle.name[lang];
}

/** Usual abbreviations and other names of the tracts, by row key. */
const OTHER_NAMES: Readonly<Record<string, Readonly<Record<Language, readonly string[]>>>> = {
  af: { en: ['AF'], fr: ['AF'] },
  cst: { en: ['CST', 'Pyramidal tract'], fr: ['CST', 'Faisceau pyramidal', 'Voie pyramidale'] },
  uf: { en: ['UF'], fr: ['UF'] },
  ifof: { en: ['IFOF'], fr: ['FFOI', 'IFOF'] },
  ilf: { en: ['ILF'], fr: ['FLI', 'ILF'] },
  mdlf: { en: ['MdLF'], fr: ['FLM', 'MdLF'] },
  slf: { en: ['SLF'], fr: ['FLS', 'SLF'] },
  slf1: { en: ['SLF I'], fr: ['FLS I', 'SLF I'] },
  slf2: { en: ['SLF II'], fr: ['FLS II', 'SLF II'] },
  slf3: { en: ['SLF III'], fr: ['FLS III', 'SLF III'] },
  mcp: { en: ['MCP'], fr: ['PCM', 'MCP'] },
  icp: { en: ['ICP'], fr: ['PCI', 'ICP'] },
  atr: { en: ['ATR'], fr: ['ATR'] },
};

/** The abbreviation or other name that starts with the query. */
const otherName = (row: TractRow, needles: readonly string[], lang: Language) =>
  OTHER_NAMES[row.key]?.[lang].find((name) =>
    needles.some((needle) => foldForSearch(name, lang).startsWith(needle)),
  );

const needlesOf = (query: string, lang: Language) =>
  spellings(query.trim()).map((words) => foldForSearch(words, lang));

/** Explain a row found only by a side, a segment or another name of the tract. */
export function tractMemberMatches(row: TractRow, query: string, lang: Language) {
  const needles = needlesOf(query, lang);
  if (!needles[0]) return null;
  const name = tractRowName(row, lang);
  const includes = (text: string) =>
    needles.some((needle) => foldForSearch(text, lang).includes(needle));
  if (includes(name)) return null;
  const matches = row.members.filter(({ bundle }) => includes(bundleName(bundle, lang)));
  if (!matches.length) {
    const other = otherName(row, needles, lang);
    return other ? { parts: [], name, captions: [other] } : null;
  }
  const parts = matches.map(({ part }) => part);
  const labels = matches.map(({ bundle }) => bundleName(bundle, lang));
  const captions = labels.map((label) => label.slice(name.length).replace(/^\s*·?\s*/u, ''));
  // Keep a side in the name. Show the full label once when a query spans the
  // common name and the number, as in “segment 7”.
  if (matches.length === 1 && (row.sided || isWhole(row) || !includes(captions[0]!))) {
    return { parts, name: labels[0]!, captions: [] };
  }
  return { parts, name, captions };
}
/** Lower case with the accents and apostrophes folded, so "arque" finds "Arqué". */
export function foldForSearch(text: string, lang: Language): string {
  return text.toLocaleLowerCase(lang).normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'");
}

/** The text a query is matched against: the row's name and every member's name. */
export function tractSearchText(row: TractRow, lang: Language): string {
  return foldForSearch(
    [tractRowName(row, lang), ...row.members.map(({ bundle }) => bundleName(bundle, lang))].join(
      ' ',
    ),
    lang,
  );
}

/** The rows a search keeps: those whose names hold the query, or that it abbreviates. */
export function tractsMatching(
  rows: readonly TractRow[],
  query: string,
  lang: Language,
): TractRow[] {
  const needles = needlesOf(query, lang);
  return rows.filter((row) => {
    const text = tractSearchText(row, lang);
    return needles.some((needle) => text.includes(needle)) || otherName(row, needles, lang);
  });
}

/** Mean with its range, as a paper writes it, in the reader's notation (decimal comma in French). */
export function lengthSummary(
  { mean, min, max }: Pick<LoadedBundle, 'mean' | 'min' | 'max'>,
  text: { mean: string; range: string },
  lang: Language,
): string {
  const mm = (value: number | null) => decimal(value, 1, lang);
  return `${text.mean} ${withUnit(mm(mean), 'mm', lang)} (${text.range} ${mm(min)}–${mm(max)})`;
}

/** The closed settings disclosure still says what it holds: opacity, then the length filter. */
export function settingsReadout(opacity: number, minimum: number, lang: Language): string {
  return `${percent(opacity, lang)} · ≥${withUnit(decimal(minimum, 0, lang), 'mm', lang)}`;
}

/** Named by its catalog: each brain has tracts of its own. */
export const lengthsCsvFilename = ({ id }: TractCatalog): string =>
  `planum-streamline-lengths-${id}.csv`;
export const LENGTHS_CSV_TYPE = 'text/csv;charset=utf-8';

/**
 * The lengths of the bundles loaded so far, one CSV row each (the native viewer's `snapshot()`), in
 * English whatever the interface language. A hidden bundle counts as zero shown, with blank metrics.
 * Lengths are at the drawn size, `drawnScale` of the brain's own (0.9 on the MNI template).
 */
export function buildLengthsCsv(
  bundles: readonly LoadedBundle[],
  minimum: number,
  drawnScale: number,
  catalog: TractCatalog,
): string {
  const build = planumBuild();
  const rows = [
    `bundle,total_streamlines,enabled_streamlines,minimum_length_mm,mean_length_mm,min_length_mm,max_length_mm,drawn_scale,anatomy,catalog,source,source_licence,${Object.keys(build).join(',')}`,
  ];
  for (const bundle of bundles) {
    const shown = bundle.visible ? bundle.shown : 0;
    rows.push(
      [
        csvCell(bundle.name),
        bundle.total,
        shown,
        minimum,
        ...[bundle.mean, bundle.min, bundle.max].map((value) => (shown ? value : '')),
        drawnScale,
        ...[catalog.anatomy, catalog.id, catalog.source, catalog.license].map(csvCell),
        ...Object.values(build),
      ].join(','),
    );
  }
  return `${rows.join('\n')}\n`;
}
