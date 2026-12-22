<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import type { Language } from '../../lib/types/index.ts';
  import {
    receptorText,
    transmitterName,
    type Fingerprint,
    type ReceptorFingerprints,
    type SymbolPart,
  } from '../../lib/core/catalog/receptor-fingerprints.ts';
  import {
    RECEPTOR_LICENCE,
    receptorSeries,
    receptorPairs,
    sampleInfo,
    profileCsv,
    seriesCsv,
    type Reading,
  } from '../../lib/core/catalog/receptor-comparison.ts';
  import { decimal, grouped } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as words from '../../lib/core/i18n/areas/receptor-comparison.ts';
  import * as receptorWords from '../../lib/core/i18n/areas/receptors.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import { downloadText } from '../../lib/ui/download.ts';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';

  let {
    open = $bindable(false),
    instant = $bindable(false),
    lang,
    data,
    sample,
    partner,
    symbol,
  }: {
    open?: boolean;
    instant?: boolean;
    lang: Language;
    data: ReceptorFingerprints;
    sample: Fingerprint;
    partner?: Fingerprint;
    symbol: Snippet<[SymbolPart[]]>;
  } = $props();

  const uid = $props.id();
  const copy = $derived(lang === 'fr' ? words.fr : words.en);
  const labels = $derived(lang === 'fr' ? receptorWords.fr : receptorWords.en);
  let title: HTMLHeadingElement;
  let key = $state<string | null>(null);
  let view = $state('');
  const chosen = $derived(key ?? partner?.key ?? '');
  const second = $derived(data.datasets.find((dataset) => dataset.key === chosen));
  const options = $derived([
    { value: '', label: copy.none },
    ...data.datasets
      .filter((d) => d.key !== sample.key)
      .map((d) => ({ value: d.key, label: d.measured_in })),
  ]);
  const groups = $derived([
    { options: [{ value: '', label: copy.all }] },
    ...data.transmitters.map((t) => ({
      label: transmitterName(t, lang),
      options: t.receptors.map((r) => ({ value: r.id, label: receptorText(r) })),
    })),
  ]);
  const series = $derived(receptorSeries(data));
  const selected = $derived(series.find((s) => s.receptor.id === view));
  const pairs = $derived(receptorPairs(series, sample, second));
  const shared = $derived(pairs.filter((p) => p.difference !== null).length);
  const withheld = $derived(
    selected
      ? selected.readings.some((r) => r.status === 'withheld')
      : pairs.some((p) => p.a.status === 'withheld' || p.b?.status === 'withheld'),
  );

  async function switchView(id: string, area?: Fingerprint) {
    if (area) key = area.key;
    view = id;
    await tick();
    title.focus();
  }
  function download() {
    downloadText(
      selected ? seriesCsv(data, selected) : profileCsv(data, pairs),
      selected
        ? 'planum-receptor-' + selected.receptor.id.replaceAll('/', '-') + '.csv'
        : 'planum-receptor-profiles.csv',
      'text/csv;charset=utf-8',
    );
  }
</script>

{#snippet sampleDetails(area: Fingerprint)}
  {@const info = sampleInfo(area)}
  <div class="metadata">
    <span>{copy.donor(info.donors, info.ages)}</span>
    <span>{copy.hemispheres(info.left, info.right)}</span>
    <div class="links">
      <ExternalLink href={area.doi} {lang}>{labels.dataset} · {area.key}</ExternalLink>
      {#each area.documented_by as code (code)}
        {@const source = data.sources[code]}
        <ExternalLink href={source.doi} {lang}>{source.short}</ExternalLink>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet reading(r: Reading, role: string)}
  <div class="measure" class:other={role === 'B'}>
    {#if role}<span class="tag">{role}</span>{/if}
    {#if r.mean === null}
      <span class="muted">{copy.unmeasured}</span>
    {:else}
      <span>{grouped(r.mean)}{r.sd !== null ? ' ± ' + grouped(r.sd) : ''}</span>
      <span class="track" aria-hidden="true"><span style:width={r.share! * 100 + '%'}></span></span>
      {#if r.status === 'withheld' || r.status === 'unpublished'}
        <span class="missing">{copy[r.status]}</span>
      {/if}
    {/if}
  </div>
{/snippet}

<div class="comparison">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}
      <h2 {id} tabindex="-1" bind:this={title}>
        {labels.compare}{selected ? ' · ' + receptorText(selected.receptor) : ''}
      </h2>
      <p class="muted">A = {sample.key}{second ? ' · B = ' + second.key : ''} · {data.unit}</p>
    {/snippet}
    {#if open}
      <div class="top">
        <div class="scope">
          <div>
            <label for={uid + '-view'}>{copy.view}</label>
            <Select id={uid + '-view'} {groups} bind:value={view} />
          </div>
          {#if selected}
            <button type="button" onclick={() => void switchView('')}>{copy.back}</button>
          {:else}
            <div>
              <label for={uid + '-area'}>{copy.partner}</label>
              <Select
                id={uid + '-area'}
                value={chosen}
                {options}
                onchange={(next) => (key = next)}
              />
            </div>
          {/if}
        </div>
        {#if !selected}
          <div class="samples">
            <div>
              <h3>A · {sample.measured_in}</h3>
              {@render sampleDetails(sample)}
            </div>
            {#if second}
              <div>
                <h3>B · {second.measured_in}</h3>
                {@render sampleDetails(second)}
              </div>
            {/if}
          </div>
        {:else}
          <p class="muted">
            A · {sample.measured_in}{second ? ' · B · ' + second.measured_in : ''}
          </p>
        {/if}
        <p class="muted">{copy.context}</p>
        <Disclosure summary={copy.notes}>
          <div class="notes">
            <p>{copy.caveat}</p>
            {#if withheld}<p>{copy.suppressed}</p>{/if}
            <div class="links">
              <span>{copy.author}</span>
              <ExternalLink href="https://creativecommons.org/licenses/by-nc-sa/4.0/" {lang}>
                {RECEPTOR_LICENCE}
              </ExternalLink>
              <MethodsLink page="receptors" {lang} />
            </div>
          </div>
        </Disclosure>
      </div>
      <div class="actions">
        <h3>{copy.title(data.unit)}</h3>
        <button type="button" onclick={download}>{selected ? copy.seriesCsv : copy.csv}</button>
      </div>
      {#if selected}
        <p role="status">
          {transmitterName(selected.transmitter, lang)} · {copy.measured(
            selected.measured,
            selected.readings.length,
          )}
        </p>
        <p class="help">{copy.choose}</p>
        {#each selected.readings as r (r.sample.key)}
          {@const area = r.sample}
          {@const role = area.key === sample.key ? 'A' : area.key === chosen ? 'B' : ''}
          {@const info = sampleInfo(area)}
          <div class="sample-row" class:chosen={role}>
            <div>
              {#if role === 'A'}<strong>A · {area.measured_in}</strong>
              {:else}
                <button
                  type="button"
                  aria-label={copy.compare(area.measured_in)}
                  onclick={() => void switchView('', area)}
                >
                  {role ? role + ' · ' : ''}{area.measured_in}
                </button>
              {/if}
              <p class="muted">
                {copy.donor(info.donors, info.ages)} · {copy.hemispheres(info.left, info.right)}
              </p>
            </div>
            {@render reading(r, '')}
            <ExternalLink href={area.doi} {lang}>{copy.source} · {area.key}</ExternalLink>
          </div>
        {/each}
      {:else}
        {#if second}<p role="status">{copy.shared(shared, pairs.length)}</p>{/if}
        <p class="help">{copy.scale} {copy.explore}</p>
        {#each pairs as pair, i (pair.series.receptor.id)}
          {@const s = pair.series}
          {#if s.transmitter.id !== pairs[i - 1]?.series.transmitter.id}
            <h3 class="transmitter">{transmitterName(s.transmitter, lang)}</h3>
          {/if}
          <div class="profile">
            <button
              class="target"
              type="button"
              aria-label={receptorText(s.receptor) + ' · ' + copy.across}
              onclick={() => void switchView(s.receptor.id)}
            >
              {@render symbol(s.receptor.display)}
            </button>
            {@render reading(pair.a, 'A')}
            {#if pair.b}
              {@render reading(pair.b, 'B')}
              <span class="difference">
                {#if pair.difference !== null}
                  <span class="muted">B − A =</span>
                  {decimal(pair.difference, 0, lang, { signed: true })}
                {:else}
                  <span aria-hidden="true">—</span>
                  <span class="visually-hidden">{copy.noDifference}</span>
                {/if}
              </span>
            {:else}
              <span class="coverage">{copy.measured(s.measured, s.readings.length)}</span>
            {/if}
          </div>
        {/each}
      {/if}
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .comparison :global(.dialog) {
      width: min(840px, calc(100vw - var(--space-8)));
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      overflow-wrap: anywhere;
    }
    p,
    h2,
    h3 {
      margin: 0;
    }
    button {
      min-height: var(--control-height);
      text-align: start;
      cursor: pointer;
      color: var(--accent);
      font: inherit;
      padding: 0;
      border: 0;
      background: none;
    }
    label,
    h3,
    strong,
    .tag {
      font-weight: 600;
      font-size: var(--text-ui);
    }
    label {
      display: block;
      margin-bottom: var(--space-1);
    }
    .scope,
    .samples {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-3) var(--space-5);
    }
    .scope {
      align-items: end;
    }
    .scope :global(select) {
      width: 100%;
      min-width: 0;
    }
    .top,
    .notes {
      display: grid;
      gap: var(--space-2);
      grid-template-columns: minmax(0, 1fr);
      margin-top: var(--space-3);
    }
    .actions,
    .links {
      display: flex;
      align-items: center;
      gap: var(--space-1) var(--space-3);
      flex-wrap: wrap;
    }
    .actions {
      justify-content: space-between;
      margin-block: var(--space-1);
    }
    .help,
    .muted,
    .notes,
    .metadata,
    .missing,
    .coverage,
    .sample-row :global(a) {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .metadata {
      display: grid;
      gap: 2px;
      margin-top: var(--space-1);
    }
    .help {
      margin-block: var(--space-1) var(--space-3);
    }
    .transmitter {
      margin-top: var(--space-3);
      padding: var(--space-2);
      background: var(--surface-tonal);
    }
    .sample-row,
    .profile {
      display: grid;
      gap: var(--space-1) var(--space-4);
      padding: var(--space-2);
      border-top: 1px solid var(--border-subtle);
      align-items: center;
    }
    .sample-row {
      grid-template-columns: minmax(0, 1fr) minmax(10em, 0.48fr) 9em;
    }
    .sample-row :global(a) {
      color: var(--accent);
      justify-self: end;
    }
    .sample-row.chosen {
      background: var(--surface-tonal);
    }
    .profile {
      grid-template-columns: minmax(6em, 0.65fr) minmax(0, 1fr) minmax(0, 1fr) 8em;
    }
    .target {
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .coverage {
      grid-column: 3 / -1;
    }
    .difference,
    .measure {
      font-variant-numeric: tabular-nums;
    }
    .difference {
      text-align: end;
      white-space: nowrap;
    }
    .measure {
      display: flex;
      gap: var(--space-1) var(--space-2);
      align-items: baseline;
      flex-wrap: wrap;
    }
    .measure > span:not(.muted, .missing) {
      white-space: nowrap;
    }
    .profile .measure {
      align-self: start;
      padding-top: calc((var(--control-height) - var(--lh-ui) - 8px) / 2);
    }
    .missing,
    .track {
      flex-basis: 100%;
    }
    .track {
      display: block;
      height: 4px;
      overflow: hidden;
      border-radius: var(--radius-mark);
      background: var(--border-subtle);
    }
    .track > span {
      height: 100%;
      display: block;
      background: var(--accent);
    }
    .other .track > span {
      background: var(--text-secondary);
    }
    @media (hover: hover) and (pointer: fine) {
      button:hover {
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .comparison :global(.dialog) {
        width: 100vw;
      }
    }
    @media (max-width: 620px) {
      .scope,
      .samples {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-2);
      }
      .sample-row,
      .profile {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--space-1) var(--space-2);
        padding: var(--space-2) 0;
      }
      .sample-row > div:first-child {
        grid-column: 1/-1;
      }
      .sample-row.chosen {
        padding-inline: var(--space-2);
      }
      .profile .measure {
        grid-row: 2;
        align-self: start;
      }
      .difference,
      .coverage {
        grid-row: 1;
        grid-column: 2;
        text-align: end;
      }
      .measure {
        font-size: var(--text-caption);
        column-gap: var(--space-1);
      }
      .actions {
        gap: 0;
      }
    }
  }
</style>
