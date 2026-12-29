import type { Language, Manifest, Region } from '../../types/index.ts';
import { cutAtlasesOf } from './cut-labels.ts';
import { labelOf, type RegionLabel } from './labels.ts';
import { editDistance } from './nearest.ts';
import { cabNpName, network17Name, networkName, type CabNpPartition } from './networks.ts';
import { schaeferNetwork17 } from './schaefer-labels.ts';
import { spellings } from '../spellings.ts';
import {
  belongsToDetail,
  visibilityOf,
  type Visibility,
  type VisibilitySettings,
} from './visibility.ts';

const EXACT = 0,
  PREFIX = 1,
  WORD = 2,
  SUBSTRING = 3,
  // Every query word starts a name word, in any order; then one misspelt word (5), then two (6).
  WORDS = 4,
  NO_MATCH = 7;

const normalise = (value: string) => value.trim().toLowerCase();
const stripDiacritics = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’]/g, "'");

/** True when `query` starts at a word boundary inside `text`. */
export function startsAWord(text: string, query: string): boolean {
  let from = text.indexOf(query);
  while (from > 0) {
    if (!/[\p{L}\p{N}]/u.test(text[from - 1])) return true;
    from = text.indexOf(query, from + 1);
  }
  return from === 0;
}

/** How well one searchable string matches, lower being better. */
function tierOf(text: string, query: string): number {
  if (!text) return NO_MATCH;
  if (text === query) return EXACT;
  if (text.startsWith(query)) return PREFIX;
  if (!text.includes(query)) return NO_MATCH;
  if (startsAWord(text, query)) return WORD;
  // Three letters fall inside many words (SMA, suprachiasmatic); inside a numbered code they are its own.
  return query.length > 3 || /\d/.test(text) ? SUBSTRING : NO_MATCH;
}

/** The edits a query word of this length may be from a name's word: none under five letters. */
const typosAllowed = (length: number) => (length >= 8 ? 2 : length >= 5 ? 1 : 0);

const wordsOf = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** A query's words without “the”, which names leave out: “splenium of the corpus callosum”. */
const askedWords = (text: string) => wordsOf(text).filter((word) => word !== 'the');

/** A side can precede or follow a name. Leave single letters alone: they occur in atlas codes. */
export function regionQuery(raw: string): { name: string; side: 'left' | 'right' | null } {
  const text = raw.trim();
  const prefix = /^(left|right|gauche|droite?)[\s,-]+/i.exec(text);
  // In the French name of the gyrus rectus, “droit” belongs to the name on both sides.
  const suffix = /\bgyrus\s+droit$/i.test(text)
    ? null
    : /[\s,]+(left|right|gauche|droite?)$/i.exec(text);
  const qualifier = prefix ?? suffix;
  if (!qualifier) return { name: text, side: null };
  const name = prefix ? text.slice(prefix[0].length) : text.slice(0, qualifier.index);
  const side = /^(left|gauche)$/i.test(qualifier[1]!) ? 'left' : 'right';
  return { name, side };
}

/** Yeo's seven networks in both languages, each name's words set apart by single spaces. */
const NETWORK_WORDS = ['Vis', 'SomMot', 'DorsAttn', 'SalVentAttn', 'Limbic', 'Cont', 'Default']
  .flatMap((key) => [networkName(key, 'en'), networkName(key, 'fr')])
  .map((name) => ` ${wordsOf(stripDiacritics(normalise(name))).join(' ')} `);

/**
 * A parcel is named “Default mode A, …”, never “network”, so that word is let go beside the name of
 * one of Yeo's networks: “default mode network”, « réseau du mode par défaut ». Any other words stay.
 */
export function withoutNetwork(name: string): string {
  const text = name.trim().normalize('NFC');
  const bare = (/^r[eé]seau\s+(?:du\s+|de\s+la\s+|de\s+l['’]\s*|des\s+|de\s+|d['’]\s*)?(.+)$/i.exec(
    text,
  ) ?? /^(.+?)\s+networks?$/i.exec(text))?.[1];
  if (!bare) return name;
  const words = ` ${wordsOf(stripDiacritics(normalise(bare))).join(' ')} `;
  return words.trim() && NETWORK_WORDS.some((network) => network.includes(words)) ? bare : name;
}

/** WORDS when every query word starts one of the name's words, NO_MATCH otherwise. */
const wordsTier = (query: readonly string[]) => (words: readonly string[]) =>
  query.length && query.every((typed) => words.some((word) => word.startsWith(typed)))
    ? WORDS
    : NO_MATCH;

/** The same where a word may be typed in the plural: “cerebellar peduncles”. */
const pluralTier = (query: readonly string[]) => (words: readonly string[]) =>
  query.length &&
  query.every((typed) => words.some((word) => word.startsWith(typed) || typed === `${word}s`))
    ? WORDS
    : NO_MATCH;

/**
 * Scores a misspelt query against a name: each query word must start one of the name's words or be
 * within its allowance of one, and the name ranks by the most edits a word needed; NO_MATCH otherwise.
 * Each distinct name word is measured once per query, so a scan of every region stays cheap.
 */
function typoTier(query: readonly string[]): (words: readonly string[]) => number {
  const measured = query.map(() => new Map<string, number>());
  const edits = (index: number, word: string) => {
    const typed = query[index]!;
    let found = measured[index]!.get(word);
    if (found === undefined) {
      const over = typosAllowed(typed.length) + 1;
      found = word.startsWith(typed)
        ? 0
        : Math.abs(word.length - typed.length) >= over
          ? over
          : Math.min(editDistance(typed, word), over);
      measured[index]!.set(word, found);
    }
    return found;
  };
  return (words) => {
    let worst = 0;
    for (let index = 0; index < query.length; index += 1) {
      const best = Math.min(...words.map((word) => edits(index, word)));
      if (best > typosAllowed(query[index]!.length)) return NO_MATCH;
      worst = Math.max(worst, best);
    }
    return worst ? WORDS + worst : NO_MATCH; // all spelt as typed: the WORDS pass found it
  };
}

/** The display settings a catalog reads, plus the language the caller wants the labels in. */
export type CatalogSettings = VisibilitySettings & { lang?: Language };

interface Entry {
  region: Region;
  label: RegionLabel;
  searchable: string[];
  /** Each searchable string's words, for a misspelt query. */
  words: string[][];
}

export type CatalogRow = { region: Region; label: RegionLabel } & Visibility & {
    /** A search's matched region this one is drawn within here, when it was found through it. */
    via?: RegionLabel;
  };

export interface CatalogGroup {
  name: string;
  kind: 'cortex' | 'structure' | 'tissue';
  key: string;
  rows: CatalogRow[];
}

/**
 * A searchable, groupable index over the manifest's regions.
 *
 * Built once per manifest: the normalised search strings are precomputed, so
 * a keystroke costs a scan rather than a rebuild. Pure — it knows nothing of
 * Three.js or the DOM, and derives everything from a settings snapshot rather
 * than holding state of its own.
 */
export function createCatalog(
  manifest: Pick<Manifest, 'regions'>,
  defaultLang: Language = 'en',
  cabNp: CabNpPartition | null = null,
  /** The teaching units, each standing in for the FreeSurfer structure it names (domains `units`). */
  units: Readonly<Record<string, string>> = {},
) {
  let activeLang: Language = defaultLang;
  // Numbered names in number order: "Area Op5" before "Area Op10".
  let byName: Intl.Collator;
  let entries: Entry[] = [];
  const byId = new Map<string, Entry>();
  let selectable: Entry[] = [];

  // The regions each region is drawn within on another layer: a teaching unit holding a NextBrain
  // constituent, or standing in for a FreeSurfer structure.
  const holders = new Map<string, string[]>();
  const hold = (part: string, whole: string) =>
    holders.set(part, [...(holders.get(part) ?? []), whole]);
  for (const region of manifest.regions) {
    for (const part of region.constituent_regions ?? []) hold(part, region.id);
  }
  for (const [unit, structure] of Object.entries(units)) hold(structure, unit);

  function build(lang: Language) {
    activeLang = lang;
    byName = new Intl.Collator(lang, { numeric: true });
    entries = [];
    byId.clear();
    for (const region of manifest.regions) {
      const label = labelOf(region, lang);
      if (!label) throw new Error(`Region has no label: ${region.id}`);
      const baseName = normalise(label.name);
      const strippedName = stripDiacritics(baseName);
      const aliasTerms = (label.aliases ?? []).flatMap((a) => {
        const norm = normalise(a);
        const strip = stripDiacritics(norm);
        return norm === strip ? [norm] : [norm, strip];
      });
      const searchable =
        region.kind === 'non-region'
          ? []
          : [
              baseName,
              ...(strippedName !== baseName ? [strippedName] : []),
              label.code ? normalise(label.code) : '',
              ...aliasTerms,
            ].filter(Boolean);

      const entry: Entry = { region, label, searchable, words: searchable.map(wordsOf) };
      entries.push(entry);
      byId.set(region.id, entry);
    }
    selectable = entries.filter((entry) => entry.searchable.length > 0);
  }

  build(defaultLang);

  function ensureLang(lang: Language | undefined) {
    if (lang && lang !== activeLang) build(lang);
  }

  const compare = (a: Entry, b: Entry) =>
    (a.region.family_order ?? 0) - (b.region.family_order ?? 0) ||
    byName.compare(a.label.name, b.label.name) ||
    a.region.hemisphere.localeCompare(b.region.hemisphere);

  // While CAB-NP colours its atlas's areas, they are listed under the network their colour shows;
  // so are Schaefer's parcels, each whole in one network, while Yeo's 17 networks colour them.
  const labelIn = (entry: Entry, settings?: CatalogSettings): RegionLabel => {
    const network = settings?.surfaceColor === 'cab-np' ? cabNp?.regions[entry.region.id] : null;
    if (network) return { ...entry.label, group: cabNpName(network, activeLang) };
    const seventeen =
      settings?.surfaceColor === 'network-17' ? schaeferNetwork17(entry.region) : null;
    const group = seventeen && network17Name(seventeen, activeLang);
    return group ? { ...entry.label, group } : entry.label;
  };

  const row = (entry: Entry, settings: CatalogSettings): CatalogRow => ({
    region: entry.region,
    label: labelIn(entry, settings),
    ...visibilityOf(entry.region, settings),
  });

  return {
    get: (id: string) => byId.get(id) ?? null,

    label(id: string, settings?: CatalogSettings) {
      if (settings?.lang) ensureLang(settings.lang);
      return labelIn(byId.get(id)!, settings);
    },

    setLanguage(lang: Language) {
      ensureLang(lang);
    },

    /**
     * Ranked matches, capped, plus how many there really were. The caller
     * needs the total: showing the first fifty without saying so is the
     * silent absence this index exists to avoid. What is on screen comes
     * first, so the first result never changes the anatomy unasked; a match
     * that is not brings the on-screen region it is drawn within, at its rank.
     * A query that matches nothing as typed finds its singular, or the names it misspells: a `guess`.
     */
    search(rawQuery: string, settings: CatalogSettings, limit = 50) {
      if (settings?.lang) ensureLang(settings.lang);
      const { name, side } = regionQuery(rawQuery);
      const query = normalise(withoutNetwork(name));
      if (!query) return { rows: [], total: 0, guess: false };
      const candidates = side
        ? selectable.filter((entry) => entry.region.hemisphere === side)
        : selectable;
      // An abbreviation nobody typed would match inside a name: « LCS » in “CalcS”.
      const typedOrLong = spellings(query).filter((text, index) => !index || text.length > 3);
      const written = typedOrLong.map((text) => {
        const stripped = stripDiacritics(text);
        return { text, stripped, inAnyOrder: wordsTier(askedWords(stripped)) };
      });
      const matched = new Map<Entry, { row: CatalogRow; tier: number }>();
      for (const entry of candidates) {
        const tier = Math.min(
          ...written.flatMap(({ text, stripped, inAnyOrder }) => [
            ...entry.searchable.map((name) => Math.min(tierOf(name, text), tierOf(name, stripped))),
            ...entry.words.map(inAnyOrder),
          ]),
        );
        if (tier !== NO_MATCH) matched.set(entry, { row: row(entry, settings), tier });
      }
      const asked = askedWords(stripDiacritics(query));
      const matchWords = (tierOf: (words: readonly string[]) => number) => {
        for (const entry of candidates) {
          const tier = Math.min(...entry.words.map(tierOf));
          if (tier !== NO_MATCH) matched.set(entry, { row: row(entry, settings), tier });
        }
      };
      if (!matched.size) matchWords(pluralTier(asked));
      const guess = !matched.size;
      if (guess) matchWords(typoTier(asked));
      // A holder added on the way is on screen, so the loop passes over it.
      for (const [entry, { row: found, tier }] of matched) {
        if (found.visible) continue;
        for (const id of holders.get(entry.region.id) ?? []) {
          const whole = byId.get(id)!;
          if (side && whole.region.hemisphere !== side) continue;
          const known = matched.get(whole);
          if (known && known.tier <= tier) continue;
          const shown = row(whole, settings);
          if (shown.visible) matched.set(whole, { row: { ...shown, via: entry.label }, tier });
        }
      }
      const ranked = [...matched].sort(
        ([a, x], [b, y]) =>
          Number(y.row.visible) - Number(x.row.visible) || x.tier - y.tier || compare(a, b),
      );
      return {
        rows: ranked.slice(0, limit).map(([, { row: found }]) => found),
        total: ranked.length,
        guess: guess && ranked.length > 0,
      };
    },

    /**
     * Cortical groups of the active atlas, the structures of the active detail
     * level, then the cut-only regions of the cut atlas.
     *
     * Each family is filtered by the control that actually selects it: surfaces
     * by the surface atlas, structures by the detail level, tissue regions by
     * the cut atlas those and the colouring call for.
     */
    groups(settings: CatalogSettings): CatalogGroup[] {
      if (settings?.lang) ensureLang(settings.lang);
      const cortical = new Map<string, Entry[]>();
      const structural = new Map<string, Entry[]>();
      const volumetric = new Map<string, Entry[]>();
      for (const entry of selectable) {
        const { kind, atlas } = entry.region;
        const into =
          kind === 'structure' ? structural : kind === 'tissue-region' ? volumetric : cortical;
        const shown =
          into === volumetric
            ? cutAtlasesOf(entry.region).includes(settings.cutAtlas)
            : into === structural
              ? belongsToDetail(entry.region, settings.detail)
              : atlas === settings.atlas;
        if (!shown) continue;
        if (
          into === structural &&
          settings.internalSystem &&
          labelOf(entry.region, 'en')!.group !== settings.internalSystem
        )
          continue;
        const { group } = labelIn(entry, settings);
        if (!into.has(group)) into.set(group, []);
        into.get(group)!.push(entry);
      }
      // A lobe and a system can share a name — Destrieux has a Limbic lobe and
      // aseg a Limbic system — so the key, not the name, identifies a group.
      const inFamilyOrder = (a: Entry, b: Entry) =>
        (a.region.family_order ?? -1) - (b.region.family_order ?? -1) || compare(a, b);
      const buildGroup = (map: Map<string, Entry[]>, kind: CatalogGroup['kind']): CatalogGroup[] =>
        [...map.entries()]
          .sort(([a], [b]) => a.localeCompare(b, activeLang))
          .map(([name, group]) => ({
            name,
            kind,
            key: `${kind}:${name}`,
            rows: group.sort(inFamilyOrder).map((entry) => row(entry, settings)),
          }));
      const cortex = buildGroup(cortical, 'cortex');
      const structures = buildGroup(structural, 'structure');
      return [
        ...(settings.cortexVisible ? [...cortex, ...structures] : [...structures, ...cortex]),
        ...buildGroup(volumetric, 'tissue'),
      ];
    },
  };
}
