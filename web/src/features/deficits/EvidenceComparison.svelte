<script lang="ts">
  import { tick } from 'svelte';
  import {
    compareProfiles,
    comparisonChoices,
    comparisonCsv,
    type ComparisonRow,
  } from '../../lib/core/clinical/compare.ts';
  import type { ClinicalDeficit, ClinicalProse } from '../../lib/core/clinical/types.ts';
  import * as words from '../../lib/core/i18n/areas/deficit-comparison.ts';
  import { atlasSwitchLabel, findingsNote, t } from '../../lib/core/i18n/index.ts';
  import type { Language } from '../../lib/types/index.ts';
  import ChoiceGroup from '../../lib/ui/ChoiceGroup.svelte';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import { downloadText } from '../../lib/ui/download.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import EvidenceProse from './EvidenceProse.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import ComparedFinding from './ComparedFinding.svelte';
  import type { DeficitsExplorer } from './explorer.svelte.ts';

  let {
    explorer,
    deficit,
    lang,
    trigger,
  }: {
    explorer: DeficitsExplorer;
    deficit: ClinicalDeficit;
    lang: Language;
    /** The profile's Compare deficits button, which takes focus back from an opened region. */
    trigger: HTMLButtonElement;
  } = $props();

  const uid = $props.id();
  const clinical = $derived(explorer.deps.clinical);
  const text = $derived(t(lang, 'clinical'));
  const copy = $derived(lang === 'fr' ? words.fr : words.en);
  let dialogHeading: HTMLHeadingElement;
  let input = $state<HTMLInputElement | null>(null);
  let open = $state(false);
  let instant = $state(false);
  let query = $state('');
  let picking = $state(false);
  let selected = $state<string | null>(null);
  let lens = $state<'labels' | 'papers'>('labels');

  const other = $derived(
    selected && !clinical.unavailable.some((p) => p.id === selected)
      ? clinical.get(selected)
      : null,
  );
  const choices = $derived(comparisonChoices(clinical, deficit.id, query, lang));
  const comparison = $derived(other ? compareProfiles(clinical, deficit.id, other.id) : null);

  export function launch(event: MouseEvent) {
    instant = isKeyboardActivation(event);
    query = '';
    picking = !other;
    open = true;
  }

  async function choose(choice: (typeof choices)[number] | null) {
    if (choice) {
      selected = choice.profile.id;
      if (choice.paper !== choice.label) lens = choice.paper ? 'papers' : 'labels';
      picking = false;
    } else {
      picking = true;
      query = '';
    }
    await tick();
    dialogHeading?.focus();
    if (picking) input?.focus();
  }

  function inspect(event: MouseEvent & { currentTarget: HTMLButtonElement }, id: string) {
    if (explorer.opening) return;
    // Let Dialog restore focus first. Back to finding returns to the same comparison launcher.
    event.currentTarget.closest('dialog')!.addEventListener(
      'close',
      () => {
        if (trigger?.isConnected && !open) void explorer.openRegion(id, trigger);
      },
      { once: true },
    );
    instant = isKeyboardActivation(event);
    open = false;
  }

  function save(prose: ClinicalProse) {
    if (!other) return;
    downloadText(
      comparisonCsv(clinical, prose, deficit.id, other.id, lang),
      'planum-' + deficit.id + '-' + other.id + '-' + lang + '.csv',
      'text/csv;charset=utf-8',
    );
  }
</script>

{#snippet entries(row: Omit<ComparisonRow, 'key'>, names: boolean)}
  <div class="columns" class:paired={row.first.length > 0 && row.second.length > 0}>
    {#each ['first', 'second'] as side}
      {@const uses = side === 'first' ? row.first : row.second}
      {#if uses.length}
        <div>
          {#if names}<p class="profile">
              {side === 'first' ? deficit.name[lang] : other!.name[lang]}
            </p>{/if}
          {#each uses as use}
            <ComparedFinding {use} {clinical} prose={explorer.deps.prose} {lang} />
          {/each}
        </div>
      {/if}
    {/each}
  </div>
{/snippet}

{#snippet group(
  title: string,
  rows: ComparisonRow[],
  shared: boolean,
  references: ClinicalProse['references'],
)}
  {#if shared || rows.length}
    <section>
      <h3>{title} · {rows.length}</h3>
      {#each rows as row (row.key)}
        <article>
          {#if lens === 'labels'}
            {@const entry = explorer.deps.anatomy.get(row.key)!}
            {@const name =
              entry.label.name + ' · ' + t(lang, 'sides').capitalized[entry.region.hemisphere]}
            <div class="row">
              <h4>
                {name}
                {#if entry.region.atlas}
                  <span class="meta">· {atlasSwitchLabel(entry.region.atlas, lang)}</span>
                {/if}
              </h4>
              <button
                type="button"
                aria-disabled={explorer.opening || undefined}
                aria-label={text.openRegion + ' · ' + name}
                onclick={(event) => inspect(event, row.key)}
              >
                {text.openRegion}
              </button>
            </div>
          {:else}
            {@const paper = (row.first[0] ?? row.second[0]).citation!.paper}
            <h4 lang="en">{references[paper.id].title}</h4>
            <p class="meta">
              <span lang="en">{references[paper.id].journal} · {paper.year}</span> ·
              <ExternalLink href="https://pubmed.ncbi.nlm.nih.gov/{row.key}/" {lang}>
                PMID {row.key}
              </ExternalLink>
            </p>
          {/if}
          {@render entries(row, shared)}
        </article>
      {:else}
        <p class="note">{lens === 'labels' ? copy.noLabels : copy.noPapers}</p>
      {/each}
    </section>
  {/if}
{/snippet}

<div class="comparison">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}
      <h2 {id} bind:this={dialogHeading} tabindex="-1">{text.compare}</h2>
    {/snippet}
    {#if open}
      <div class="content">
        {#if picking || !other || !comparison}
          <SearchField
            bind:input
            {query}
            label={copy.pick(deficit.name[lang])}
            clearLabel={t(lang, 'navigator').clearSearch}
            showShortcut={false}
            controls={uid + '-choices'}
            onquery={(value) => (query = value)}
          />
          <p class="note" role="status">{text.results(choices.length)}</p>
          <ul id={uid + '-choices'}>
            {#each choices as choice (choice.profile.id)}
              {@const { profile, label, paper } = choice}
              <li>
                <button type="button" class="choice" onclick={() => choose(choice)}>
                  <span>{profile.name[lang]}</span>
                  {#if label || paper}
                    <span class="meta">
                      {[label && copy.commonLabel, paper && copy.commonPaper]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  {/if}
                </button>
              </li>
            {:else}
              <li>{text.noResults}</li>
            {/each}
          </ul>
        {:else}
          {@const results = comparison[lens]}
          <div class="row">
            <p class="pair">{deficit.name[lang]} <span> / </span> {other.name[lang]}</p>
            <button type="button" onclick={() => choose(null)}>{copy.change}</button>
          </div>
          <EvidenceProse prose={explorer.deps.prose} {lang}>
            {#snippet children(prose)}
              <div class="row controls">
                <ChoiceGroup
                  label={text.compare}
                  bind:value={lens}
                  options={[
                    { value: 'labels', label: copy.labels },
                    { value: 'papers', label: copy.papers },
                  ]}
                />
                <button type="button" onclick={() => save(prose)}>{copy.csv}</button>
              </div>
              <p class="note">{lens === 'labels' ? copy.labelNote : copy.paperNote}</p>
              <p class="note">{copy.scope}</p>
              {#key lens}
                {@render group(copy.both, results.both, true, prose.references)}
                {#if lens === 'labels' && (comparison.unmapped.first.length || comparison.unmapped.second.length)}
                  <section>
                    <h3>{copy.unmapped}</h3>
                    {@render entries(comparison.unmapped, true)}
                  </section>
                {/if}
                {@render group(
                  copy.only(deficit.name[lang]),
                  results.firstOnly,
                  false,
                  prose.references,
                )}
                {@render group(
                  copy.only(other.name[lang]),
                  results.secondOnly,
                  false,
                  prose.references,
                )}
              {/key}
              <p class="note">{text.sources} · {text.revised} · {clinical.revised}</p>
              <p class="note">{findingsNote(lang, text.referenceOnly)}</p>
            {/snippet}
          </EvidenceProse>
        {/if}
      </div>
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .content {
      padding-block-start: var(--space-4);
      overflow-wrap: anywhere;
    }
    p,
    h2,
    h3,
    h4,
    ul {
      margin: 0;
    }
    button {
      min-height: var(--control-height);
      padding: var(--space-1) 0;
      background: none;
      border: 0;
      color: var(--accent);
      cursor: pointer;
      text-align: left;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    button[aria-disabled='true'] {
      cursor: default;
      color: var(--text-tertiary);
    }
    .note,
    .meta,
    .profile {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
      font-weight: 400;
    }
    .note,
    .profile,
    ul {
      margin-top: var(--space-2);
    }
    .profile {
      font-weight: 600;
    }
    ul {
      padding: 0;
      list-style: none;
    }
    li,
    article + article {
      border-top: 1px solid var(--border-subtle);
    }
    .choice,
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-3);
      justify-content: space-between;
    }
    .choice {
      width: 100%;
      padding-block: var(--space-2);
      color: var(--text-primary);
    }
    .choice span:first-child {
      flex: 1 1 13rem;
    }
    .row > :first-child {
      flex: 1 1 14rem;
    }
    .pair {
      font-weight: 600;
    }
    .pair span {
      color: var(--text-tertiary);
      font-weight: 400;
    }
    .controls {
      margin-block: var(--space-2) var(--space-3);
    }
    .controls :global(.choice-group) {
      min-width: 0;
      max-width: max-content;
    }
    .controls :global(.choice-group [role='radio']) {
      height: auto;
      min-height: calc(var(--control-height) - 4px);
      white-space: normal;
      padding-inline: var(--space-2);
      overflow-wrap: anywhere;
    }
    section {
      margin-block: var(--space-5);
    }
    h3,
    h4 {
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-weight: 600;
    }
    h3 {
      padding-bottom: var(--space-2);
      border-bottom: 1px solid var(--border-control);
    }
    article {
      padding-block: var(--space-3);
    }
    .columns {
      display: grid;
      gap: var(--space-2) var(--space-6);
    }
    .columns > div {
      min-width: 0;
    }
    .columns :global(summary) {
      color: var(--accent);
    }
    @media (min-width: 801px) and (min-height: 481px) {
      .comparison :global(.dialog) {
        width: min(800px, calc(100vw - var(--space-8)));
      }
    }
    @media (min-width: 680px) {
      .columns.paired {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (hover: hover) and (pointer: fine) {
      button:hover:not([aria-disabled='true']) {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
      .choice:hover {
        background: var(--surface-hover);
      }
    }
    @media (pointer: coarse) {
      button,
      .columns :global(summary),
      .controls :global(.choice-group [role='radio']) {
        min-height: 44px;
      }
    }
  }
</style>
