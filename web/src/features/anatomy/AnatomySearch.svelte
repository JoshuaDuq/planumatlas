<!--
  Find a region: SearchCombobox over the catalog's ranked matches, with the sentences that say what
  else there is, after the list. The tree's groups the words name come first, and choosing one opens
  it there. One option stands for a structure's sides, as one tree row does, and the matches another
  structure set holds follow under its name (2026-11-20 review). Matches that another atlas draws are
  counted after the list, with a button that switches to it. Where this atlas has none, the list is
  the first few of each other atlas, under its name: choosing one shows that atlas and the region.
  Before them come the brainstem structures outlined on a donor's sections, which open there, and the
  regions whose definition names the words, each with the sentence that does. A structure outlined
  there under exactly these words comes after the regions this atlas has for them. The other tabs
  that find the same words are on the line under the field. Names a misspelling away come last, under
  “Did you mean”, and are not armed for Enter. A region the colour or the internal anatomy keeps off
  the cut is listed, and revealed by changing that. Selection clears the originating query once the
  region is available.
-->
<script lang="ts">
  import {
    regionQuery,
    withoutNetwork,
    type CatalogGroup,
    type CatalogRow,
  } from '../../lib/core/catalog/catalog.ts';
  import { isSurfaceRas, parseCoordinate } from '../../lib/core/coordinates/parse.ts';
  import type { HiddenReason } from '../../lib/core/catalog/visibility.ts';
  import type { Elsewhere } from '../../lib/core/elsewhere.ts';
  import { count } from '../../lib/core/format.ts';
  import { atlasSwitchLabel, t } from '../../lib/core/i18n/index.ts';
  import {
    groupDisplayName,
    groupsMatching,
    matchesElsewhere,
    searchSections,
    searchStructures,
    sharedGroupNames,
    UNREVEALABLE,
  } from '../../lib/core/panels/navigator.ts';
  import type { Explorer, Language } from '../../lib/types/index.ts';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import OtherTabs from '../../lib/ui/OtherTabs.svelte';
  import SearchCombobox, { type SearchGroup } from '../../lib/ui/SearchCombobox.svelte';
  import QueryMatch from '../../lib/ui/QueryMatch.svelte';
  import { sectionRequest } from '../../lib/state/section-request.svelte.ts';
  import {
    definitionSearch,
    loadDefinitionSearch,
    loadSectionSearch,
    sectionSearch,
  } from './definition-search.svelte.ts';
  import GroupResult from './GroupResult.svelte';
  import SearchResults from './SearchResults.svelte';

  interface Surface {
    id: string;
    label: string;
  }

  interface Props {
    lang: Language;
    query: string;
    /** The catalog's ranked matches for a query under the current display, up to `limit`, with the real total. */
    search: (
      query: string,
      limit?: number,
    ) => { rows: CatalogRow[]; total: number; guess: boolean };
    /** The tree's groups, which a search finds by name; one two vocabularies share says which it is. */
    groups: readonly CatalogGroup[];
    selectedId: string | null;
    atlases: readonly Surface[];
    atlas: string;
    /** A region that is on screen was chosen. */
    onSelect: (id: string) => void;
    /** A region that is not on screen was chosen: undo what hides it, then select it. */
    onReveal: (reason: HiddenReason, id: string) => void;
    /** A group of the tree was chosen, by its key. */
    onGroup: (key: string) => void;
    /** A rejection is the caller's to report: it is not caught here. */
    onAtlas: (id: string) => void | Promise<void>;
    /** The other tabs that find the same words. */
    elsewhere: (query: string) => Elsewhere[];
    /** Carries the query to another tab. A rejection is the caller's to report. */
    onElsewhere: (mode: Explorer) => void | Promise<void>;
    /** Three numbers were typed: open Add › Coordinate with them. Absent where none can be placed. */
    onCoordinate?: ((entry: string) => void) | undefined;
  }

  let {
    lang,
    query = $bindable(),
    search,
    groups,
    selectedId,
    atlases,
    atlas,
    onSelect,
    onReveal,
    onGroup,
    onAtlas,
    elsewhere,
    onElsewhere,
    onCoordinate,
  }: Props = $props();

  interface Note {
    /** What found nothing: the heading of the first sentence, when nothing is listed. */
    title?: string;
    text: string;
    action?: { label: string; run: () => void | Promise<void> };
  }

  /** How many results the list shows: past it, a sentence says how many there are. */
  const RESULT_CAP = 50;
  /** How many of each other atlas's structures the list shows, where the shown atlas has none. */
  const OTHER_ATLAS_CAP = 4;
  /** How many regions the list shows for a term only their definitions hold. */
  const NAMED_CAP = 4;

  const copy = $derived(t(lang, 'navigator'));
  const trimmed = $derived(query.trim());
  const term = $derived(withoutNetwork(regionQuery(trimmed).name));
  // Every match: the list is capped by structure, after the sides are put together.
  const found = $derived(
    trimmed ? search(trimmed, Infinity) : { rows: [], total: 0, guess: false },
  );
  // A row hidden by an atlas mismatch is elsewhere, not absent: it is no match of this atlas's.
  const everySection = $derived(
    searchSections(found.rows.filter((row) => row.reason !== 'other-atlas')),
  );
  const structureCount = $derived(
    everySection.reduce((sum, section) => sum + section.structures.length, 0),
  );
  /** The tree's groups the words name, each by its option's value. */
  const groupsHere = $derived(
    new Map(
      groupsMatching(groups, trimmed, lang, found.total > 0).map(
        (match): [string, typeof match] => [`group:${match.group.key}`, match],
      ),
    ),
  );
  const total = $derived(groupsHere.size + structureCount);
  /** Whether anything here has the words as typed: a guess does not. */
  const answered = $derived(found.guess ? groupsHere.size > 0 : total > 0);
  /** Whether one of them can be chosen: a structure too small for the cut is listed, and cannot. */
  const openable = $derived(
    answered &&
      (groupsHere.size > 0 ||
        everySection.some(({ structures }) =>
          structures.some((sides) => sides.some((row) => !UNREVEALABLE.has(row.reason))),
        )),
  );
  /** The sections as listed: the first RESULT_CAP structures, in their order. */
  const sections = $derived.by(() => {
    let room = RESULT_CAP;
    return everySection
      .map((section) => {
        const structures = section.structures.slice(0, room);
        room -= structures.length;
        return { ...section, structures };
      })
      .filter((section) => section.structures.length);
  });
  const inOtherAtlases = $derived(
    matchesElsewhere(
      found.rows.filter((row) => row.reason === 'other-atlas'),
      atlases,
      atlas,
    ).map(({ atlas: other, rows }) => {
      const structures = searchStructures(rows);
      return {
        atlas: other,
        total: structures.length,
        set: other.id,
        structures: total === 0 ? structures.slice(0, OTHER_ATLAS_CAP) : [],
      };
    }),
  );
  /** The structures so named on the donor sections. */
  const onSections = $derived(
    trimmed
      ? sectionSearch.component?.(
          groups.flatMap((group) => group.rows),
          term,
          lang,
        )
      : undefined,
  );
  /** Beside a region that can be chosen, only the one whose label is exactly the words typed. */
  const sectionResults = $derived(
    new Map(
      onSections?.results
        .filter(({ exact }) => exact || !openable)
        .map((result) => [`section:${result.structure ?? result.level}`, result]),
    ),
  );
  /** And the structures of the tree whose definition has them. */
  const named = $derived(
    trimmed && !answered
      ? (definitionSearch
          .component?.(searchStructures(groups.flatMap((group) => group.rows)), trimmed, lang)
          .slice(0, NAMED_CAP) ?? [])
      : [],
  );
  const sentenceOf = $derived(
    new Map(named.map(({ sides, sentence }) => [sides[0]!.region.id, sentence])),
  );
  $effect(() => {
    if (trimmed) void (openable ? loadSectionSearch() : loadDefinitionSearch());
  });
  /** The names a misspelt search comes close to, in one list, each row saying where it is. */
  const guesses = $derived(
    found.guess
      ? [...sections, ...inOtherAtlases]
          .flatMap(({ structures }) => structures)
          .filter((sides) => !sentenceOf.has(sides[0]!.region.id))
      : [],
  );
  /** Each listed structure by its option's value, its first side's region. */
  const here = $derived(
    new Map(
      [
        ...sections,
        ...inOtherAtlases,
        { set: null, structures: [...guesses, ...named.map(({ sides }) => sides)] },
      ].flatMap(({ set, structures }) =>
        structures.map((sides) => [sides[0]!.region.id, { set, sides }] as const),
      ),
    ),
  );
  const listed = $derived(
    groupsHere.size + sections.reduce((sum, section) => sum + section.structures.length, 0),
  );
  const matches = $derived(count(total, 'match', lang));
  /** The value of the option that places what was typed as a coordinate. */
  const COORDINATE = 'coordinate';
  const coordinate = $derived(
    Boolean(onCoordinate) && !answered && parseCoordinate(trimmed) !== null,
  );
  const others = $derived(trimmed ? elsewhere(trimmed) : []);
  const shared = $derived(sharedGroupNames(groups));
  const place = (row: CatalogRow) => groupDisplayName(row.label.group, row.region, shared, lang);
  /** The selected region's side, which a structure's own press keeps, as the tree's row does. */
  const selectedSide = $derived(
    groups.flatMap((group) => group.rows).find((row) => row.region.id === selectedId)?.region
      .hemisphere,
  );
  const heading = (set: string | null) =>
    set === null
      ? undefined
      : set === ''
        ? t(lang, 'reasons')['other-detail']
        : copy.alsoIn(atlasSwitchLabel(set, lang));

  const atlasCount = ({ atlas: { id, label }, total }: (typeof inOtherAtlases)[number]) =>
    copy.matchesInOther(
      count(total, 'match', lang),
      (t(lang, 'atlases') as Record<string, string | undefined>)[id] ?? label,
    );
  /** Only another atlas or tab has the words: said above what they found, or after the empty list. */
  const noneHere = $derived.by(() => {
    if (!trimmed || answered) return null;
    if (
      sectionResults.size ||
      named.length ||
      others.length ||
      (inOtherAtlases.length && !found.guess)
    ) {
      return copy.noMatchHere(trimmed, atlasSwitchLabel(atlas, lang));
    }
    return found.guess ? copy.noMatch(trimmed) : null;
  });

  const listedElsewhere = $derived(
    noneHere && (sectionResults.size || named.length || inOtherAtlases.length || found.guess),
  );

  const sentences = $derived.by((): Note[] => {
    // Nothing is being searched for: the notes are not shown.
    if (!trimmed) return [];
    const result: Note[] = [];
    if (total > listed) {
      result.push({ text: copy.showingCapped(listed, matches) });
    }
    for (const other of found.guess ? [] : inOtherAtlases) {
      if (other.total === other.structures.length) continue;
      result.push({
        text: atlasCount(other),
        action: {
          label: copy.switchToAtlas(atlasSwitchLabel(other.atlas.id, lang)),
          run: () => onAtlas(other.atlas.id),
        },
      });
    }
    if (!answered && !sectionResults.size && !named.length && !found.total && !coordinate) {
      if (isSurfaceRas(trimmed)) {
        result.push({ title: t(lang, 'coordinate').surfaceRas, text: '' });
      } else if (noneHere) result.push({ title: noneHere, text: '' });
      else result.push({ title: copy.noMatch(trimmed), text: copy.noMatchHint });
    }
    return result;
  });

  const sentence = (title: string) => (title.endsWith('.') ? title : `${title}.`);

  // Said once typing pauses: the count, or what was not found and where to look instead.
  const status = $derived(
    [
      total > 0 && total === listed && !found.guess ? `${matches}.` : '',
      coordinate ? `${copy.placeCoordinate(trimmed)}.` : '',
      listedElsewhere ? `${noneHere}.` : '',
      sectionResults.size
        ? `${onSections!.heading}. ${[...sectionResults.values()].map(({ label }) => label).join(', ')}.`
        : '',
      named.length
        ? `${copy.namedInDefinition} ${named.map(({ sides }) => sides[0]!.label.name).join(', ')}.`
        : '',
      guesses.length
        ? `${copy.didYouMean} ${guesses
            .slice(0, NAMED_CAP)
            .map((sides) => sides[0]!.label.name)
            .join(', ')}.`
        : '',
      ...sentences
        .filter((note) => !note.action)
        .flatMap((note) => [note.title ? sentence(note.title) : '', note.text.trim()]),
      ...(found.guess ? [] : inOtherAtlases).map((other) => atlasCount(other).trim()),
      ...others.map(({ mode, count: found }) =>
        copy.matchesInTab(count(found, 'match', lang), t(lang, 'workspace').modes[mode]).trim(),
      ),
    ]
      .filter(Boolean)
      .join(' '),
  );

  interface Listed {
    heading: string | undefined;
    structures: readonly (readonly CatalogRow[])[];
    guess?: boolean;
  }
  const optionsOf = ({ heading, structures, guess = false }: Listed): SearchGroup => ({
    heading,
    options: structures.map((sides) => ({
      value: sides[0]!.region.id,
      disabled: sides.every((row) => UNREVEALABLE.has(row.reason)),
      guess,
      current: sides.some((row) => row.region.id === selectedId),
    })),
  });
  const sectionOptions = $derived<SearchGroup[]>(
    sectionResults.size
      ? [
          {
            heading: onSections!.heading,
            options: [...sectionResults.keys()].map((value) => ({ value })),
          },
        ]
      : [],
  );
  const groupsOfOptions = $derived<SearchGroup[]>([
    { options: coordinate ? [{ value: COORDINATE }] : [] },
    { options: [...groupsHere.keys()].map((value) => ({ value })) },
    ...(openable ? [] : sectionOptions),
    ...[
      ...(found.guess ? [] : sections).map((section) => ({
        ...section,
        heading: heading(section.set),
      })),
      ...(named.length
        ? [{ heading: copy.namedInDefinition, structures: named.map(({ sides }) => sides) }]
        : []),
      ...(found.guess ? [] : inOtherAtlases)
        .filter((other) => other.structures.length)
        .map((other) => ({ ...other, heading: copy.inAtlas(atlasSwitchLabel(other.set, lang)) })),
      ...(guesses.length ? [{ heading: copy.didYouMean, structures: guesses, guess: true }] : []),
    ].map(optionsOf),
    // Below what can be chosen, so that Enter still opens the region.
    ...(openable ? sectionOptions : []),
  ]);

  let root: HTMLElement;
  const field = () => root.querySelector<HTMLInputElement>('input[role="combobox"]')!;

  /** Moves focus to the field, and selects its text for a new search (the `/` key). */
  export function focusSearch({ select = true }: { select?: boolean } = {}) {
    field().focus();
    if (select) field().select();
  }

  /**
   * The side a structure's press chooses: the selected region's side, then left, right and midline,
   * one on screen first, as the tree's row does. A side that cannot be revealed is never chosen.
   */
  function sideToChoose(sides: readonly CatalogRow[]): CatalogRow {
    const order = [selectedSide, 'left', 'right', 'midline'];
    const ranked = sides
      .filter((row) => !UNREVEALABLE.has(row.reason))
      .toSorted((a, b) => order.indexOf(a.region.hemisphere) - order.indexOf(b.region.hemisphere));
    return ranked.find((row) => row.visible) ?? ranked[0]!;
  }

  /** The combobox never offers a disabled option, so a structure that cannot be revealed is not chosen here. */
  function choose(value: string, from?: Element) {
    if (value === COORDINATE) {
      onCoordinate!(trimmed);
      return;
    }
    const chosen = groupsHere.get(value);
    if (chosen) {
      onGroup(chosen.group.key);
      return;
    }
    const section = sectionResults.get(value);
    if (section) {
      const { level, structure, row } = section;
      sectionRequest.ask({ region: row.region.id, level, structure });
      take(row);
      return;
    }
    const { sides } = here.get(value)!;
    const key = from?.closest<HTMLElement>('.side-key');
    const row = key
      ? sides.find((side) => side.region.id === key.dataset.pick)
      : sideToChoose(sides);
    if (row) take(row);
  }

  function take(row: CatalogRow) {
    if (row.visible && !row.region.supplemental) query = '';
    if (row.visible) onSelect(row.region.id);
    else onReveal(row.reason, row.region.id);
  }

  /** A button here goes when the list is rebuilt, so focus goes back to the field first. */
  function run(action: () => void | Promise<void>) {
    focusSearch({ select: false });
    return action();
  }
</script>

<div class="anatomy-search" bind:this={root}>
  <SearchCombobox
    bind:query
    groups={groupsOfOptions}
    label={copy.searchLabel}
    listLabel={copy.searchResults}
    clearLabel={copy.clearSearch}
    {status}
    showShortcut
    onselect={choose}
  >
    {#snippet option({ value })}
      {@const match = groupsHere.get(value)}
      {@const section = sectionResults.get(value)}
      {#if value === COORDINATE}
        <span class="place-coordinate">{copy.placeCoordinate(trimmed)}</span>
        <span class="place-note">{copy.placeCoordinateNote}</span>
      {:else if match}
        <GroupResult {lang} group={match.group} label={match.label} query={match.words} />
      {:else if section}
        <span class="place-coordinate"><QueryMatch text={section.label} query={term} /></span>
        <span class="place-note">{section.place}</span>
      {:else}
        {@const { set, sides } = here.get(value)!}
        <SearchResults
          {sides}
          query={term}
          {lang}
          place={place(sides[0]!)}
          {selectedId}
          underSet={set !== null}
          sentence={sentenceOf.get(value)}
        />
      {/if}
    {/snippet}
    {#snippet under()}
      <OtherTabs {lang} {others} onchoose={(mode) => run(() => onElsewhere(mode))} />
      {#if listedElsewhere}<p class="none-here">{noneHere}</p>{/if}
    {/snippet}
    {#snippet notes()}
      {#each sentences as note (note.text)}
        <EmptyState
          title={note.title}
          message={note.text.trim()}
          actionLabel={note.action?.label}
          onaction={note.action && (() => run(note.action!.run))}
        />
      {/each}
    {/snippet}
  </SearchCombobox>
</div>

<style>
  @layer features {
    /* The field, list and notes are the explorer's own flow, so the field can stay pinned above them. */
    .anatomy-search,
    .anatomy-search > :global(.search) {
      display: contents;
    }
    .place-coordinate {
      display: block;
      line-height: var(--lh-ui);
    }
    .place-note {
      display: block;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .none-here {
      margin: var(--space-2) 0 0;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
  }
</style>
