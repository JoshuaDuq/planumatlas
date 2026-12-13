import { labelOf } from '../../lib/core/catalog/labels.ts';
import { decodeState, encodeState } from '../../lib/core/state/url-state.ts';
import { HIGHLIGHT_COLORS, MAX_HIGHLIGHTS } from '../../lib/types/constants.ts';
import type { HighlightedRegion, HighlightColor, Manifest, Region } from '../../lib/types/index.ts';
import { labelSources } from '../stage/practice.ts';

export type Marks = readonly HighlightedRegion[];
export interface NamedSet {
  name: string;
  marks: Marks;
}
export const MAX_SETS = 24;
export const MAX_NAME = 60;
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

// Additional label sources from docs/reference/references.md, outside the surface and cut menus.
const extra = {
  wmparc: ['10.1016/S0896-6273(02)00569-X', '10.1016/j.neuroimage.2006.01.021'],
  pam50: ['10.1016/j.neuroimage.2017.10.041', '10.1016/j.neuroimage.2015.06.040'],
  aan: ['10.1002/hbm.70357', '10.1126/scitranslmed.adj4303'],
} as const;
function references(m: Manifest, r: Region) {
  if (r.atlas === 'wmparc' || r.atlas === 'pam50' || r.atlas === 'aan')
    return extra[r.atlas].map((doi) => 'https://doi.org/' + doi);
  if (r.kind === 'tissue-region')
    return (
      m.cut_atlases
        ?.find((a) => a.id === r.atlas)
        ?.citation?.split(/[,;]\s+/)
        .filter((s) => s.startsWith('https://doi.org/')) ?? []
    );
  return labelSources(m, r);
}

export function indexLabels(manifest: Manifest) {
  const sources = new Map<string, string[]>();
  const entries = manifest.regions
    .filter((r) => r.kind !== 'non-region')
    .map((r) => {
      const en = labelOf(r, 'en')!,
        fr = labelOf(r, 'fr')!;
      const source = r.atlas === 'learning' ? r.source_atlas! : r.atlas!;
      if (!sources.has(source)) sources.set(source, references(manifest, r));
      const terms = fold(
        [
          r.id,
          r.source_name,
          en.name,
          en.code,
          ...en.aliases,
          fr.name,
          fr.code,
          ...fr.aliases,
        ].join(' '),
      );
      return { r, en: en.name, fr: fr.name, terms, source };
    });
  const ids = new Map(entries.map((e) => [e.r.id, e]));
  const names = new Map<string, string | null>();
  for (const { r } of entries) {
    if (r.source_name) names.set(r.source_name, names.has(r.source_name) ? null : r.id);
  }
  return { anatomy: manifest.anatomy.id, entries, ids, names, sources };
}
type Index = ReturnType<typeof indexLabels>;

export function findLabels(index: Index, input: string, side: Region['hemisphere'] | 'all') {
  const q = fold(input);
  const words = q.split(/\s+/);
  const exact = index.ids.get(input.trim());
  const hits = index.entries.filter(
    (e) => (side === 'all' || e.r.hemisphere === side) && words.every((w) => e.terms.includes(w)),
  );
  if (exact && hits.includes(exact)) return [exact, ...hits.filter((e) => e !== exact)];
  return hits;
}

export function appendMark(list: Marks, region: string, color?: HighlightColor): Marks {
  if (list.length >= MAX_HIGHLIGHTS || list.some((m) => m.region === region))
    throw new RangeError('Invalid highlight selection');
  const counts = HIGHLIGHT_COLORS.map((c) => list.filter((m) => m.color === c).length);
  return [
    ...list,
    { region, color: color ?? HIGHLIGHT_COLORS[counts.indexOf(Math.min(...counts))]! },
  ];
}

export function setText(anatomy: string, list: Marks) {
  return '#' + encodeState({ anatomy, highlights: [...list] });
}

type Issue = 'anatomy' | 'link' | 'unknown' | 'ambiguous' | 'duplicate' | 'full' | 'empty' | 'long';
type Result = { marks: Marks } | { issue: Issue; item?: string };
/** Resolve a whole selection before changing anything. A pasted URL is data, never a navigation. */
export function parseSet(index: Index, input: string, base: Marks): Result {
  if (input.length > 16384) return { issue: 'long' };
  const text = input.trim();
  let marks = base;
  const hash = text.indexOf('#');
  const isLink = hash >= 0 || /^(?:anatomy|mark)=/.test(text);
  let items: { key: string; color?: HighlightColor }[];
  if (isLink) {
    if (
      /\s/.test(text) ||
      hash !== text.lastIndexOf('#') ||
      (hash > 0 && !/^https?:\/\/[^,\s#]+$/i.test(text.slice(0, hash)))
    )
      return { issue: 'link' };
    const { state, rejected } = decodeState(text.slice(hash + 1));
    if (rejected.includes('anatomy') || state.anatomy !== index.anatomy)
      return { issue: 'anatomy' };
    if (!state.highlights?.length) return { issue: 'link' };
    items = state.highlights.map(({ region, color }) => ({ key: region, color }));
  } else {
    items = text
      .split(/[,\n\t]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((token) => {
        if (index.ids.has(token) || index.names.has(token)) return { key: token };
        const at = token.lastIndexOf(':');
        const color = HIGHLIGHT_COLORS.find((c) => at > 0 && c === token.slice(at + 1));
        return color ? { key: token.slice(0, at), color } : { key: token };
      });
  }
  if (!items.length) return { issue: 'empty' };
  for (const { key, color } of items) {
    const id = index.ids.has(key) ? key : isLink ? undefined : index.names.get(key);
    if (id === null) return { issue: 'ambiguous', item: key };
    if (!id) return { issue: 'unknown', item: key };
    if (marks.some((m) => m.region === id)) return { issue: 'duplicate', item: key };
    if (marks.length === MAX_HIGHLIGHTS) return { issue: 'full' };
    marks = appendMark(marks, id, color);
  }
  return { marks };
}

/** Compare exact membership. Keep the draft order first and append new IDs in saved order. */
export function compareSets(a: Marks, b: Marks) {
  const hasA = new Set(a.map((m) => m.region)),
    hasB = new Set(b.map((m) => m.region));
  const group = (list: Marks, color: HighlightColor) =>
    list.map(({ region }) => ({ region, color }));
  const onlyA = group(
    a.filter((m) => !hasB.has(m.region)),
    'blue',
  );
  const both = group(
    a.filter((m) => hasB.has(m.region)),
    'green',
  );
  const onlyB = group(
    b.filter((m) => !hasA.has(m.region)),
    'raspberry',
  );
  const combined = [
    ...a.map(({ region }) => ({
      region,
      color: hasB.has(region) ? ('green' as const) : ('blue' as const),
    })),
    ...onlyB,
  ];
  return { onlyA, both, onlyB, combined: combined.length <= MAX_HIGHLIGHTS ? combined : null };
}

export interface Draft {
  marks: Marks;
  origin?: { marks: Marks; target: NamedSet };
}

// Applying a union to the working list must not turn the saved-only group green.
export function comparisonFor(draft: Draft, target: NamedSet) {
  const pinned = draft.origin?.target === target;
  const marks = pinned ? draft.origin!.marks : draft.marks;
  return { ...compareSets(marks, target.marks), pinned, origin: { marks, target } };
}

function validMarks(index: Index, list: unknown): list is Marks {
  return (
    Array.isArray(list) &&
    list.length > 0 &&
    list.length <= MAX_HIGHLIGHTS &&
    list.every((m) => index.ids.has(m?.region) && HIGHLIGHT_COLORS.includes(m.color)) &&
    new Set(list.map((m) => m.region)).size === list.length
  );
}
export function validTitle(name: string, sets: readonly NamedSet[]) {
  return (
    !!name &&
    name.trim() === name &&
    name.length <= MAX_NAME &&
    !/[\r\n\t]/.test(name) &&
    !sets.some((s) => s.name.toLowerCase() === name.toLowerCase())
  );
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const storageKey = (index: Index) => 'planum.highlightSets.v1.' + index.anatomy;
export function readSets(
  index: Index,
  storage: () => Store = () => sessionStorage,
): NamedSet[] | null {
  try {
    const raw = storage().getItem(storageKey(index));
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length > MAX_SETS) return null;
    const result: NamedSet[] = [];
    for (const s of parsed) {
      if (typeof s?.name !== 'string' || !validTitle(s.name, result) || !validMarks(index, s.marks))
        return null;
      result.push({
        name: s.name,
        marks: s.marks.map(({ region, color }: HighlightedRegion) => ({ region, color })),
      });
    }
    return result;
  } catch {
    return null;
  }
}
export function writeSets(
  index: Index,
  sets: NamedSet[],
  storage: () => Store = () => sessionStorage,
) {
  try {
    storage().setItem(storageKey(index), JSON.stringify(sets));
    return true;
  } catch {
    return false;
  }
}
