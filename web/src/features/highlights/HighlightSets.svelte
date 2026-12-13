<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { ASSET_BASE } from '../../../build/site.ts';
  import { networkCss } from '../../lib/core/catalog/networks.ts';
  import { visibilityOf, type VisibilitySettings } from '../../lib/core/catalog/visibility.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as words from '../../lib/core/i18n/areas/highlight-sets.ts';
  import { fetchReferenceLibrary } from '../../lib/core/panels/citations.ts';
  import { reasonText } from '../../lib/core/panels/navigator.ts';
  import { HIGHLIGHT_RGB } from '../../lib/core/state/paint.ts';
  import type { HighlightsStore } from '../../lib/state/highlights.svelte.ts';
  import { HIGHLIGHT_COLORS, MAX_HIGHLIGHTS } from '../../lib/types/constants.ts';
  import type { HighlightColor, Language, Manifest, Region } from '../../lib/types/index.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import { downloadText } from '../../lib/ui/download.ts';
  import ExternalLink from '../info/ExternalLink.svelte';
  import {
    appendMark,
    comparisonFor,
    type Draft,
    findLabels,
    indexLabels,
    MAX_NAME,
    MAX_SETS,
    parseSet,
    readSets,
    setText,
    validTitle,
    writeSets,
    type Marks,
    type NamedSet,
  } from './sets.ts';

  let {
    manifest,
    lang,
    settings,
    highlights,
    selected,
    open = $bindable(false),
    instant = $bindable(false),
  }: {
    manifest: Manifest;
    lang: Language;
    settings: VisibilitySettings;
    highlights: HighlightsStore;
    selected?: string;
    open?: boolean;
    instant?: boolean;
  } = $props();

  const uid = $props.id();
  const copy = $derived(lang === 'fr' ? words.fr : words.en),
    inspector = $derived(t(lang, 'inspector')),
    sides = $derived(t(lang, 'sides'));
  const index = untrack(() => indexLabels(manifest));
  const data = readSets(index);
  let stored = $state(data !== null),
    library = $state.raw<NamedSet[]>(data ?? []);
  let working = $state.raw<Draft>({ marks: [] }),
    history = $state.raw<Draft[]>([]),
    previous = $state.raw<Marks | null>(null);
  const draft = $derived(working.marks);
  let tab = $state<'find' | 'paste' | 'saved'>('find'),
    query = $state(''),
    side = $state<'all' | Region['hemisphere']>('all'),
    activeOnly = $state(false),
    limit = $state(20);
  let input = $state(''),
    replace = $state(false),
    title = $state(''),
    notice = $state(''),
    chosen = $state(''),
    deleting = $state(false);
  let roster = $state<HTMLElement>(),
    choices = $state<HTMLElement>(),
    results = $state<HTMLElement>();
  let credit = $state(''),
    failed = $state(false),
    request = $state(0);
  const ink = $derived(
    HIGHLIGHT_COLORS.map((value) => ({ value, label: inspector.highlightColors[value] })),
  );
  const full = $derived(draft.length >= MAX_HIGHLIGHTS);
  const source = $derived(
    manifest.anatomy.individual
      ? manifest.anatomy.source_url!
      : 'https://doi.org/10.1016/S1053-8119(09)70884-5',
  );
  const current = $derived(selected && index.ids.has(selected) ? selected : null);
  const hits = $derived(
    open && tab === 'find'
      ? findLabels(index, query, side).filter(
          (e) => !activeOnly || visibilityOf(e.r, settings).visible,
        )
      : [],
  );
  const preview = $derived(parseSet(index, input, replace ? [] : draft));
  const saveName = $derived(title.trim());
  const saved = $derived(library.find((s) => s.name === chosen) ?? library[0]);
  const diff = $derived(saved ? comparisonFor(working, saved) : null);
  const changed = $derived(
    setText(index.anatomy, draft) !== setText(index.anatomy, highlights.list),
  );
  const has = (id: string) => draft.some((m) => m.region === id);
  const name = (id: string) => {
    const e = index.ids.get(id)!;
    return e[lang] + ' · ' + sides.capitalized[e.r.hemisphere];
  };
  function hidden(id: string) {
    const r = index.ids.get(id)!.r;
    const reason = visibilityOf(r, settings).reason;
    if (!reason) return '';
    return reason === 'other-atlas'
      ? inspector.highlightStrip.elsewhere.atlas
      : reasonText(reason, r, lang);
  }

  $effect(() => {
    if (!open) return;
    working = { marks: untrack(() => highlights.list) };
    tab = 'find';
    query = '';
    side = 'all';
    activeOnly = false;
    limit = 20;
    history = [];
    input = '';
    title = '';
    notice = '';
    deleting = false;
    replace = false;
  });
  $effect(() => {
    void request;
    if (!open || credit) return;
    let live = true;
    failed = false;
    void fetchReferenceLibrary(ASSET_BASE)
      .then((l) => {
        if (live) credit = l.hcpAcknowledgement;
      })
      .catch(() => {
        if (live) failed = true;
      });
    return () => {
      live = false;
    };
  });
  function resetResults() {
    limit = 20;
    if (results) results.scrollTop = 0;
  }
  function jump(target?: HTMLElement) {
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  }
  function edit(next: Marks, origin?: Draft['origin']) {
    history = [...history.slice(-29), working];
    working = { marks: next, origin };
    notice = '';
    deleting = false;
  }
  function toggle(id: string) {
    if (has(id)) edit(draft.filter((m) => m.region !== id));
    else if (!full) edit(appendMark(draft, id));
  }
  async function remove(id: string, i: number) {
    toggle(id);
    await tick();
    const buttons = roster?.querySelectorAll<HTMLButtonElement>('.remove');
    (buttons?.[Math.min(i, buttons.length - 1)] ?? roster)?.focus();
  }
  function update(next: NamedSet[]) {
    library = next;
    if (stored) stored = writeSets(index, next);
  }
  function save() {
    if (!draft.length || library.length >= MAX_SETS || !validTitle(saveName, library)) return;
    chosen = saveName;
    update([...library, { name: chosen, marks: draft }]);
    notice = copy.savedAs + ' · ' + chosen;
    title = '';
    deleting = false;
  }
  function apply() {
    previous = highlights.list;
    highlights.replace(draft);
    if (draft.length && highlights.status === 'lifted') highlights.show();
    open = false;
  }
  function download() {
    downloadText(
      setText(index.anatomy, draft) + '\n',
      'planum-' + index.anatomy + '-highlights.txt',
      'text/plain;charset=utf-8',
    );
  }
</script>

{#snippet label(id: string)}
  <span class="identity">{name(id)}<small>{id}</small></span>
{/snippet}
{#snippet choice(id: string)}
  <button
    type="button"
    class="choice"
    disabled={full && !has(id)}
    aria-pressed={has(id)}
    onclick={() => toggle(id)}
  >
    <strong aria-hidden="true">{has(id) ? '✓' : '+'}</strong>
    {@render label(id)}
  </button>
{/snippet}

<div class="sets">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}<h2 {id}>{t(lang, 'display').sets}</h2>{/snippet}
    {#if open}
      <p class="intro"><strong>{manifest.anatomy.display_name}</strong> · {copy.intro}</p>
      <div class="panes">
        <section bind:this={choices} tabindex="-1" aria-label={t(lang, 'display').sets}>
          <div class="row modes">
            {#each ['find', 'paste', 'saved'] as const as key (key)}
              <button
                type="button"
                aria-pressed={tab === key}
                onclick={() => {
                  tab = key;
                  deleting = false;
                  notice = '';
                }}
              >
                {copy[key]}{key === 'saved' ? ' (' + library.length + ')' : ''}
              </button>
            {/each}
          </div>
          <button class="jump" type="button" onclick={() => jump(roster)}>
            {copy.jump} · {draft.length}/{MAX_HIGHLIGHTS} ↓
          </button>
          {#if tab === 'find'}
            <div class="filters">
              <div>
                <SearchField
                  {query}
                  label={copy.search}
                  clearLabel={copy.clearSearch}
                  showShortcut={false}
                  controls={uid + '-list'}
                  onquery={(q) => {
                    query = q;
                    resetResults();
                  }}
                />
              </div>
              <div>
                <label for={uid + '-side'}>{copy.side}</label>
                <Select
                  id={uid + '-side'}
                  value={side}
                  options={(['all', 'left', 'right', 'midline'] as const).map((value) => ({
                    value,
                    label: value === 'all' ? copy.all : sides.capitalized[value],
                  }))}
                  onchange={(v) => {
                    side = v as typeof side;
                    resetResults();
                  }}
                />
              </div>
            </div>
            <label class="row check">
              <input
                type="checkbox"
                bind:checked={activeOnly}
                onchange={resetResults}
              />{copy.available}
            </label>
            <small role="status">{copy.matches} · {hits.length}</small>
            {#if full}<p role="status">{copy.full}</p>{/if}
            {#if current && !query && side === 'all' && (!activeOnly || !hidden(current))}
              <small>{copy.current}</small>{@render choice(current)}
            {/if}
            <div class="results" id={uid + '-list'} bind:this={results}>
              {#each hits.slice(0, limit) as e (e.r.id)}
                {@render choice(e.r.id)}
              {:else}
                <p>{copy.none}</p>
              {/each}
              {#if hits.length > limit}<button type="button" onclick={() => (limit += 20)}>
                  {copy.more}
                </button>{/if}
            </div>
          {:else if tab === 'paste'}
            <p>{copy.example}</p>
            <label for={uid + '-paste'}>{copy.input}</label>
            <textarea
              id={uid + '-paste'}
              rows="4"
              spellcheck="false"
              placeholder={'destrieux:left:1\ndestrieux:right:1'}
              bind:value={input}></textarea>
            <label class="row check">
              <input type="checkbox" bind:checked={replace} />{copy.replace}
            </label>
            {#if 'issue' in preview}
              <p role="status">
                {copy.issue[preview.issue]}{preview.item ? ' · ' + preview.item : ''}
              </p>
            {:else}
              {@const next = preview.marks}
              <p role="status">{copy.preview} · {next.length}/{MAX_HIGHLIGHTS}</p>
              <div class="prelist">
                {#each next as mark (mark.region)}
                  <div class="row">
                    <span class="dot" style:background={networkCss(HIGHLIGHT_RGB[mark.color])}
                    ></span>{name(mark.region)}<small>{mark.region}</small>
                  </div>
                {/each}
              </div>
              <button
                type="button"
                class="primary"
                onclick={() => {
                  edit(next);
                  input = '';
                  jump(roster);
                }}
              >
                {replace ? copy.replace : copy.add}
              </button>
            {/if}
          {:else}
            {#if saved && diff}
              {@const target = saved}
              <label for={uid + '-saved'}>{copy.choose}</label>
              <Select
                id={uid + '-saved'}
                value={target.name}
                options={library.map((s) => ({
                  value: s.name,
                  label: s.name + ' · ' + s.marks.length,
                }))}
                onchange={(s) => {
                  chosen = s;
                  deleting = false;
                  notice = '';
                }}
              />
              <div class="row">
                <button
                  type="button"
                  onclick={() => {
                    edit(target.marks);
                    jump(roster);
                  }}
                >
                  {copy.load}
                </button>
                {#if deleting}
                  <button
                    type="button"
                    onclick={() => {
                      update(library.filter((s) => s !== target));
                      chosen = '';
                      deleting = false;
                      notice = '';
                      jump(choices);
                    }}
                  >
                    {copy.yes} · {target.name}
                  </button>
                  <button type="button" onclick={() => (deleting = false)}>{copy.no}</button>
                {:else}
                  <button type="button" onclick={() => (deleting = true)}>{copy.del}</button>
                {/if}
              </div>
              <p class="note">{copy.compare}</p>
              {#if diff.pinned}
                <p role="status">{copy.pinned}</p>
                <button type="button" onclick={() => (working = { marks: draft })}>
                  {copy.refresh}
                </button>
              {/if}
              <div class="groups">
                {#each ['onlyA', 'both', 'onlyB'] as const as group (group)}
                  {@const list = diff[group]}
                  <div class="group">
                    <div class="row">
                      {#if list[0]}<span
                          class="dot"
                          style:background={networkCss(HIGHLIGHT_RGB[list[0].color])}
                        ></span>{/if}
                      <strong>{copy[group]} · {list.length}</strong>
                      {#if list.length}<button
                          type="button"
                          aria-label={copy.use + ' · ' + copy[group]}
                          onclick={() => {
                            edit(list, diff!.origin);
                            jump(roster);
                          }}
                        >
                          {copy.use}
                        </button>{/if}
                    </div>
                    {#each list as mark (mark.region)}{@render label(mark.region)}{/each}
                  </div>
                {/each}
              </div>
              {#if diff.combined}
                {@const union = diff.combined}
                <button
                  type="button"
                  class="primary"
                  onclick={() => {
                    edit(union, diff!.origin);
                    jump(roster);
                  }}
                >
                  {copy.combine} · {union.length}
                </button>
              {:else}<p>{copy.over}</p>{/if}
            {:else}<p>{copy.empty}</p>{/if}
            {#if previous}<button type="button" onclick={() => edit(previous!)}>
                {copy.prev} · {previous.length}
              </button>{/if}
          {/if}
        </section>

        <section bind:this={roster} tabindex="-1" aria-label={copy.draft}>
          <div class="row modes">
            <strong role="status">{copy.draft} · {draft.length}/{MAX_HIGHLIGHTS}</strong>
            <button
              type="button"
              disabled={!history.length}
              onclick={() => {
                working = history.at(-1)!;
                history = history.slice(0, -1);
                notice = '';
              }}
            >
              {copy.undo}
            </button>
            <button type="button" disabled={!draft.length} onclick={() => edit([])}>
              {copy.clear}
            </button>
          </div>
          <button type="button" class="jump" onclick={() => jump(choices)}>↑ {copy.back}</button>
          <div class="roster">
            {#each draft as mark, i (mark.region)}
              {@const why = hidden(mark.region)}
              <div class="member">
                <div>
                  {@render label(mark.region)}{#if why}<small class="why">{why}</small>{/if}
                </div>
                <div class="row actions">
                  <span class="dot" style:background={networkCss(HIGHLIGHT_RGB[mark.color])}></span>
                  <Select
                    label={inspector.highlightStrip.colorOf(
                      name(mark.region),
                      inspector.highlightColors[mark.color],
                    )}
                    options={ink}
                    value={mark.color}
                    onchange={(color) =>
                      edit(
                        draft.map((m) =>
                          m === mark ? { ...m, color: color as HighlightColor } : m,
                        ),
                      )}
                  />
                  <button
                    class="remove"
                    type="button"
                    aria-label={inspector.highlightStrip.remove(name(mark.region))}
                    onclick={() => void remove(mark.region, i)}
                  >
                    ×
                  </button>
                </div>
              </div>
            {:else}
              <p>{copy.unused}</p>
            {/each}
          </div>
          {#if highlights.status === 'aside'}<p class="note">
              {inspector.highlightStrip.aside}
            </p>{/if}
          <div class="row">
            <button
              type="button"
              class="primary"
              disabled={!changed && (!draft.length || highlights.status !== 'lifted')}
              onclick={apply}
            >
              {draft.length ? copy.apply : copy.clearAll}
            </button>
            {#if changed && highlights.list.length}<button
                type="button"
                onclick={() => edit(highlights.list)}
              >
                {copy.restore}
              </button>{/if}
          </div>
          <div class="save">
            <label for={uid + '-title'}>{copy.title} · {library.length}/{MAX_SETS}</label>
            <div class="name">
              <input
                type="text"
                id={uid + '-title'}
                maxlength={MAX_NAME}
                autocomplete="off"
                bind:value={title}
                oninput={() => (notice = '')}
              />
              <button
                type="button"
                disabled={!draft.length ||
                  library.length >= MAX_SETS ||
                  !validTitle(saveName, library)}
                onclick={save}
              >
                {copy.save}
              </button>
            </div>
            <p role="status">
              {notice ||
                (library.length >= MAX_SETS
                  ? copy.limit
                  : saveName && !validTitle(saveName, library)
                    ? copy.duplicate
                    : '')}
            </p>
            <p class="note">{stored ? copy.stored : copy.memory}</p>
            <button type="button" disabled={!draft.length} onclick={download}>{copy.file}</button>
          </div>
        </section>
      </div>
      <Disclosure summary={copy.sources}>
        <p>{copy.how}</p>
        <div class="row">
          <ExternalLink href={ASSET_BASE + 'models/' + index.anatomy + '/manifest.json'} {lang}>
            {copy.manifest}
          </ExternalLink>
          <ExternalLink href={source} {lang}>{source.replace('https://doi.org/', '')}</ExternalLink>
        </div>
        {#each [...index.sources] as [atlas, refs] (atlas)}
          <div class="row">
            <strong>{atlas}</strong>
            {#each refs as href (href)}<ExternalLink {href} {lang}>
                {href.replace('https://doi.org/', '')}
              </ExternalLink>{/each}
          </div>
        {/each}
        {#if credit}<p class="note"><strong>{copy.credit}</strong> · {credit}</p>
        {:else if failed}<p>
            {copy.error} <button type="button" onclick={() => request++}>{copy.retry}</button>
          </p>{/if}
      </Disclosure>
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .sets :global(.dialog) {
      width: min(930px, calc(100vw - var(--space-8)));
      overflow-wrap: anywhere;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-variant-numeric: tabular-nums;
    }
    h2,
    p {
      margin: 0;
    }
    p:not(:empty) {
      margin-block: var(--space-2);
    }
    .intro {
      padding-block: var(--space-1);
    }
    strong {
      font-weight: 600;
    }
    .panes,
    .filters,
    .member,
    .name {
      display: grid;
      align-items: start;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
      gap: var(--space-5);
    }
    .panes {
      margin-bottom: var(--space-3);
    }
    .filters,
    .name {
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: end;
      gap: var(--space-2);
    }
    .filters {
      margin-top: var(--space-3);
    }
    .row,
    .choice {
      display: flex;
      align-items: center;
      gap: var(--space-1) var(--space-3);
      flex-wrap: wrap;
    }
    .modes {
      border-block: 1px solid var(--border-subtle);
      margin-bottom: var(--space-2);
    }
    .modes strong {
      margin-inline-end: auto;
    }
    .check {
      cursor: pointer;
      min-height: var(--control-height);
      margin-block: var(--space-1);
    }
    .identity,
    small,
    label {
      display: block;
    }
    .identity {
      color: var(--text-primary);
      min-width: 0;
    }
    .note,
    small,
    label {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .why {
      color: var(--text-primary);
      margin-top: var(--space-1);
    }
    button {
      font: inherit;
      color: var(--accent);
      text-align: start;
      background: none;
      padding: 0;
      min-height: var(--control-height);
      border: 0;
      cursor: pointer;
    }
    button:disabled {
      color: var(--text-tertiary);
      cursor: default;
    }
    .modes button[aria-pressed='true'] {
      color: var(--text-primary);
      box-shadow: inset 0 -2px var(--accent);
      font-weight: 600;
    }
    .primary {
      padding: var(--space-1) var(--space-3);
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
      font-weight: 500;
      margin-block: var(--space-2);
    }
    .results,
    .groups,
    .roster,
    .prelist {
      overflow: auto;
      max-height: min(46dvh, 350px);
    }
    .roster {
      max-height: min(34dvh, 260px);
    }
    .prelist {
      max-height: 26dvh;
    }
    .prelist .row {
      margin-block: var(--space-2);
    }
    .choice,
    .member,
    .group {
      padding: var(--space-2) var(--space-1);
      border-bottom: 1px solid var(--border-subtle);
    }
    .choice {
      width: 100%;
      flex-wrap: nowrap;
    }
    .choice strong {
      min-width: 1.1em;
      font-size: 1.12em;
    }
    .choice:disabled .identity {
      color: var(--text-tertiary);
    }
    .choice[aria-pressed='true'] {
      background: var(--surface-tonal);
    }
    .member {
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--space-2);
    }
    .actions {
      display: grid;
      grid-template-columns: auto minmax(0, 8.9em) auto;
      gap: var(--space-2);
    }
    .remove {
      font-size: 1.4em;
      width: var(--control-height);
      text-align: center;
    }
    .dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      flex: none;
      box-shadow: inset 0 0 0 1px rgb(0 0 0 / 15%);
    }
    .save {
      padding-top: var(--space-3);
      border-top: 1px solid var(--border-subtle);
    }
    .name,
    textarea {
      margin-top: var(--space-1);
    }
    input[type='text'],
    textarea {
      min-width: 0;
      width: 100%;
      border: 1px solid var(--border-control);
      border-radius: var(--radius-control);
      color: var(--text-primary);
      background: var(--surface-base);
      font: inherit;
      padding: var(--space-1) var(--space-2);
      min-height: var(--control-height);
    }
    textarea {
      resize: vertical;
    }
    .group .identity {
      padding-block: var(--space-1);
    }
    .jump {
      display: none;
    }
    @media (hover: hover) and (pointer: fine) {
      button:enabled:hover {
        text-decoration: underline;
      }
      .choice:enabled:hover {
        background: var(--surface-hover);
        text-decoration: none;
      }
    }
    @media (max-width: 760px) {
      .panes {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-3);
      }
      .jump {
        display: block;
      }
      .results,
      .groups {
        max-height: 36dvh;
      }
      .modes {
        margin-bottom: 0;
      }
    }
    @media (max-width: 430px) {
      .sets :global(.dialog) {
        width: 100vw;
        --dialog-inset: var(--space-3);
      }
      .member {
        grid-template-columns: minmax(0, 1fr);
      }
      .actions {
        grid-template-columns: auto minmax(0, 1fr) auto;
      }
      .filters {
        grid-template-columns: minmax(0, 1fr);
      }
      .modes {
        gap: 0 var(--space-2);
      }
    }
  }
</style>
