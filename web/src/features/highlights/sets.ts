import type { CatalogRow } from '../../lib/core/catalog/catalog.ts';
import { labelOf } from '../../lib/core/catalog/labels.ts';
import { visibilityOf, type VisibilitySettings } from '../../lib/core/catalog/visibility.ts';
import { decodeState, encodeState } from '../../lib/core/state/url-state.ts';
import { HIGHLIGHT_COLORS, MAX_HIGHLIGHTS } from '../../lib/types/constants.ts';
import type { HighlightedRegion, HighlightColor, Manifest, Region } from '../../lib/types/index.ts';
import { labelSources } from '../../lib/core/catalog/label-sources.ts';

export type Marks = readonly HighlightedRegion[];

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
      return { r, en: en.name, fr: fr.name, source };
    });
  const ids = new Map(entries.map((e) => [e.r.id, e]));
  const names = new Map<string, string | null>();
  for (const { r } of entries) {
    if (r.source_name) names.set(r.source_name, names.has(r.source_name) ? null : r.id);
  }
  return { anatomy: manifest.anatomy.id, entries, ids, names, sources };
}
type Index = ReturnType<typeof indexLabels>;

/**
 * The regions a query names, as the Anatomy search ranks them: those drawn now first, then any whose ID
 * or source name it is, then the others. One found through a part it holds comes with the part's name
 * (`via`). With no query, every region, those drawn now first.
 */
export function findLabels(
  index: Index,
  input: string,
  side: Region['hemisphere'] | 'all',
  search: (query: string) => { rows: CatalogRow[] },
  settings: VisibilitySettings,
): (Index['entries'][number] & { via?: string })[] {
  const key = input.trim();
  const onSide = index.entries.filter((e) => side === 'all' || e.r.hemisphere === side);
  if (!key) {
    const drawn = (e: (typeof onSide)[number]) => Number(visibilityOf(e.r, settings).visible);
    return onSide.toSorted((a, b) => drawn(b) - drawn(a));
  }
  const rows = search(key).rows.filter(
    ({ region }) => side === 'all' || region.hemisphere === side,
  );
  const entryOf = ({ region, via }: CatalogRow) => {
    const entry = index.ids.get(region.id)!;
    return via ? { ...entry, via: via.name } : entry;
  };
  const ranked = [
    ...rows.filter((row) => row.visible).map(entryOf),
    ...onSide.filter(({ r }) => r.id === key || r.source_name === key),
    ...rows.filter((row) => !row.visible).map(entryOf),
  ];
  return ranked.filter(({ r }, at) => ranked.findIndex((other) => other.r.id === r.id) === at);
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
