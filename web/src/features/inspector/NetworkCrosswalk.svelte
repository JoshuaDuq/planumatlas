<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { ASSET_BASE } from '../../../build/site.ts';
  import type { Language, Manifest, Rgb } from '../../lib/types/index.ts';
  import { type CabNpPartition, networkCss } from '../../lib/core/catalog/networks.ts';
  import type { Networks17Shares } from '../../lib/core/catalog/networks-17.ts';
  import {
    networkIndex,
    networkLabel,
    networkCsv,
    networkSources,
    partitions,
    maps,
    pairFiles,
    outside,
    rankedRow,
    crosswalk,
    type NetworkIndex,
    type Partition,
    type Part,
    type Side,
  } from '../../lib/core/comparison/network-crosswalk.ts';
  import { matchFigure } from '../../lib/core/comparison/match.ts';
  import { overlapArea } from '../../lib/core/comparison-format.ts';
  import { readComparison } from '../../lib/core/assets/comparison-assets.ts';
  import { fetchReferenceLibrary } from '../../lib/core/panels/citations.ts';
  import { codeOf } from '../../lib/core/i18n/errors.ts';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import * as words from '../../lib/core/i18n/areas/network-crosswalk.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import { downloadText } from '../../lib/ui/download.ts';

  let {
    manifest,
    painted,
    lang,
    cab,
    shares,
    colors,
    onregion,
    open = $bindable(false),
    instant = $bindable(false),
  }: {
    manifest: Manifest;
    /** The map the stage is coloured by: map A when the dialog opens. */
    painted: Partition;
    lang: Language;
    cab: CabNpPartition;
    shares: Networks17Shares;
    colors: Readonly<Record<string, Rgb>>;
    onregion: (id: string) => void;
    open?: boolean;
    instant?: boolean;
  } = $props();
  const uid = $props.id(),
    copy = $derived(lang === 'fr' ? words.fr : words.en);
  const base = $derived(ASSET_BASE + 'models/' + manifest.anatomy.id + '/');
  const sources = $derived(networkSources(manifest));
  let loaded = $state.raw<{ input: NetworkIndex; credit: string } | null>(null),
    failure = $state.raw<unknown>(null),
    attempt = $state(0);
  // The partner is the independently derived map: CAB-NP and Yeo's networks were built apart.
  let from = $state<Partition>(untrack(() => painted));
  let to = $state<Partition>(untrack(() => (painted === 'cab' ? 'yeo7' : 'cab')));
  let side = $state<Side>('both'),
    order = $state<'area' | 'dice'>('area');
  let chosenA = $state(''),
    chosenB = $state(''),
    limit = $state(6);
  const input = $derived(loaded?.input);
  const matrix = $derived(input && open ? crosswalk(input, from, to, side) : null);
  const mapOptions = partitions.map((value) => ({ value, label: maps[value] }));
  const a = $derived(chosenA || matrix?.rows[0] || '');
  const ranked = $derived(matrix ? rankedRow(matrix, a, order) : []);
  const current = $derived(ranked.find((x) => x.b === chosenB) ?? ranked[0]);
  const same = $derived(from !== 'cab' && to !== 'cab');
  const fmt = (v: number | null) => (v === null ? '—' : matchFigure(v, 'percent', lang));
  const area = (v: number) => overlapArea(v, lang) + '\u202fmm²';
  const score = (v: number | null) => (v === null ? '—' : matchFigure(v, 'dice', lang));
  const name = (m: Partition, k: string) => networkLabel(m, k, lang);
  function colour(m: Partition, k: string) {
    const rgb = (m === 'cab' ? cab.colors : m === 'yeo7' ? colors : manifest.networks_17!.colors)[
      k
    ];
    return rgb ? networkCss(rgb) : 'var(--text-tertiary)';
  }
  $effect(() => {
    void attempt;
    if (!open || loaded) return;
    const m = manifest,
      record = pairFiles(m)!,
      url = base + record.file,
      assignments = shares,
      partition = cab;
    let live = true;
    failure = null;
    void Promise.all([readComparison(url, record.sha256), fetchReferenceLibrary(ASSET_BASE)])
      .then(([data, library]) => {
        if (live)
          loaded = {
            input: networkIndex(m, data, partition, assignments),
            credit: library.hcpAcknowledgement,
          };
      })
      .catch((e) => {
        if (live) failure = e;
      });
    return () => {
      live = false;
    };
  });

  function changeMap(which: 'from' | 'to', value: string) {
    const next = value as Partition;
    if (which === 'from') {
      if (next === to) to = from;
      from = next;
      chosenA = '';
    } else {
      if (next === from) {
        from = to;
        chosenA = '';
      }
      to = next;
    }
    chosenB = '';
    limit = 6;
  }
  function swap() {
    if (!current) return;
    const previousA = a,
      previousB = current.b;
    [from, to] = [to, from];
    chosenA = previousB;
    chosenB = previousA;
    limit = 6;
  }
  function download() {
    if (matrix && loaded)
      downloadText(
        networkCsv(manifest, matrix, loaded.credit),
        'planum-' + manifest.anatomy.id + '-' + from + '-' + to + '-' + side + '.csv',
        'text/csv;charset=utf-8',
      );
  }
  async function visit(id: string) {
    open = false;
    await tick();
    onregion(id);
  }
  let selectedDetails = $state<HTMLElement>();
  let table = $state<HTMLElement>();
  function backToRows() {
    const row = table?.querySelector<HTMLButtonElement>('button[aria-pressed=true]');
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'center' });
  }
  async function selectB(value: string) {
    chosenB = value;
    limit = 6;
    await tick();
    if (
      selectedDetails &&
      selectedDetails.getBoundingClientRect().top > window.innerHeight * 0.72
    ) {
      selectedDetails.focus({ preventScroll: true });
      selectedDetails.scrollIntoView({ block: 'start' });
    }
  }
  function sourceName(part: Part, map: Partition) {
    if (part.key === outside) return name(map, part.key);
    return map === 'yeo17' ? part.region.source_17_network_name : part.region.source_name;
  }
</script>

{#snippet identity(part: Part, map: Partition)}
  {#if part.key === outside}
    <span>{name(map, part.key)}</span>
  {:else}
    <button type="button" onclick={() => void visit(part.region.id)}>
      <span class="visually-hidden">{copy.open} · </span>{sourceName(part, map)}
    </button>
  {/if}
{/snippet}

<div class="network-compare">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}<h2 {id}>{copy.title}</h2>{/snippet}
    {#if open}
      <p class="cw-intro"><strong>{manifest.anatomy.display_name}</strong> · {copy.intro}</p>
      {#if failure}
        {@const stale = codeOf(failure) === 'asset-updated'}
        <p role="alert">{stale ? t(lang, 'errors').updated : copy.error}</p>
        <button type="button" onclick={() => (stale ? reloadWithoutStoredModels() : attempt++)}>
          {stale ? t(lang, 'errors').reload : t(lang, 'viewport').retry}
        </button>
      {:else if input && matrix && current}
        <div class="cw-options">
          <div>
            <label for={uid + '-from'}>{copy.a}</label>
            <Select
              id={uid + '-from'}
              options={mapOptions}
              value={from}
              onchange={(v) => changeMap('from', v)}
            />
          </div>
          <div>
            <label for={uid + '-to'}>{copy.b}</label>
            <Select
              id={uid + '-to'}
              options={mapOptions}
              value={to}
              onchange={(v) => changeMap('to', v)}
            />
          </div>
          <div>
            <label for={uid + '-side'}>{copy.side}</label>
            <Select
              id={uid + '-side'}
              options={(['both', 'left', 'right'] as const).map((value) => ({
                value,
                label: copy[value],
              }))}
              value={side}
              onchange={(v) => {
                side = v as Side;
                limit = 6;
              }}
            />
          </div>
          <div>
            <label for={uid + '-order'}>{copy.order}</label>
            <Select
              id={uid + '-order'}
              options={(['area', 'dice'] as const).map((value) => ({ value, label: copy[value] }))}
              value={order}
              onchange={(v) => {
                order = v as 'area' | 'dice';
                limit = 6;
              }}
            />
          </div>
          <div class="cw-source">
            <label for={uid + '-network'}>{copy.network} · {maps[from]}</label>
            <Select
              id={uid + '-network'}
              options={matrix.rows.map((value) => ({ value, label: name(from, value) }))}
              value={a}
              onchange={(v) => {
                chosenA = v;
                chosenB = '';
                limit = 6;
              }}
            />
          </div>
          <div class="cw-total">
            <p>{copy.total} A · <strong>{area(current.totalA)}</strong></p>
            <div class="cw-strip" aria-hidden="true">
              {#each ranked as c (c.b)}
                {#if c.shareA}<span
                    style:width={c.shareA * 100 + '%'}
                    style:background={colour(to, c.b)}
                  ></span>{/if}
              {/each}
            </div>
          </div>
        </div>
        <div class="cw-grid">
          <div>
            <p class="cw-note">{copy.choose}</p>
            <div
              class="cw-list"
              bind:this={table}
              role="group"
              aria-label={copy.row + ' · ' + maps[to]}
            >
              <div class="cw-row cw-head">
                <span>{copy.row} · {maps[to]}</span><span>{copy.shareA}</span><span>
                  {copy.shareB}
                </span><span>Dice</span>
              </div>
              {#each ranked as cell (cell.b)}
                <button
                  type="button"
                  class="cw-row"
                  aria-pressed={cell.b === current.b}
                  onclick={() => void selectB(cell.b)}
                >
                  <span class="cw-name">
                    <i style:background={colour(to, cell.b)}></i>{name(to, cell.b)}
                  </span>
                  <span class="cw-fraction">
                    <span class="visually-hidden">{copy.shareA} </span>{fmt(cell.shareA)}
                    <i style:width={(cell.shareA ?? 0) * 100 + '%'}></i>
                  </span>
                  <span class="cw-fraction">
                    <span class="visually-hidden">{copy.shareB} </span>{fmt(cell.shareB)}
                    <i style:width={(cell.shareB ?? 0) * 100 + '%'}></i>
                  </span>
                  <span><span class="visually-hidden">Dice </span>{score(cell.dice)}</span>
                </button>
              {/each}
            </div>
          </div>
          <div class="cw-detail" bind:this={selectedDetails} tabindex="-1">
            <div role="status" class="cw-results">
              <p class="cw-name">
                <i style:background={colour(from, a)}></i><strong>A · {name(from, a)}</strong>
              </p>
              <p class="cw-note">{area(current.totalA)} · {maps[from]}</p>
              <p class="cw-name">
                <i style:background={colour(to, current.b)}></i><strong>
                  B · {name(to, current.b)}
                </strong>
              </p>
              <p class="cw-note">{area(current.totalB)} · {maps[to]}</p>
              <p class="cw-shared">{copy.shared} · <strong>{area(current.area)}</strong></p>
              <p class="cw-stats">
                <span>{copy.shareA} · {fmt(current.shareA)}</span>
                <span>{copy.shareB} · {fmt(current.shareB)}</span>
                <span>Dice · {score(current.dice)}</span>
              </p>
              {#if a === outside || current.b === outside}<p class="cw-note">{copy.noDice}</p>{/if}
            </div>
            <div class="cw-stats">
              <button type="button" class="cw-swap" onclick={swap}>⇄ {copy.reverse}</button>
              <button type="button" class="cw-back" onclick={backToRows}>{copy.back}</button>
            </div>
            {#if current.patches.length}
              <Disclosure
                summary={same ? copy.contributors : copy.intersections}
                value={String(current.patches.length)}
              >
                {#if same}<p class="cw-note">{copy.names}</p>{/if}
                <p class="cw-note">{copy.stage}</p>
                {#each current.patches.slice(0, limit) as p (p.a.region.id + '-' + p.b.region.id)}
                  <div class="cw-piece">
                    <p class="cw-note">
                      {t(lang, 'sides').capitalized[p.a.region.hemisphere]} · {area(p.area)}
                    </p>
                    {#if same && p.a.key !== outside}
                      <button type="button" onclick={() => void visit(p.a.region.id)}>
                        <span class="visually-hidden">{copy.open} · </span>{sourceName(
                          p.a,
                          from,
                        )}<br />{sourceName(p.b, to)}
                      </button>
                    {:else}
                      <div>{@render identity(p.a, from)}</div>
                      <div>{@render identity(p.b, to)}</div>
                    {/if}
                  </div>
                {/each}
                {#if current.patches.length > limit}
                  <button class="cw-more" type="button" onclick={() => (limit += 12)}>
                    {copy.more} · {limit} / {current.patches.length}
                  </button>
                {/if}
              </Disclosure>
            {:else}
              <p class="cw-note">{copy.other}</p>
            {/if}
          </div>
        </div>
        <div class="cw-export">
          <button type="button" onclick={download}>{copy.export}</button>
          <p class="cw-note">{copy.scope}</p>
        </div>
        <Disclosure summary={copy.notes}>
          <div class="cw-notes cw-note">
            <p>{copy.method}</p>
            <p>{copy.ratios}</p>
            <p>{copy.caveat}</p>
            <div>
              <ExternalLink href={base + 'manifest.json'} {lang}>{copy.manifest}</ExternalLink>
              <ExternalLink href={base + input.file.file} {lang}>{copy.cells}</ExternalLink>
              <ExternalLink href={base + manifest.networks_17!.file} {lang}>Yeo 17</ExternalLink>
              <ExternalLink href={base + manifest.cab_np!.file} {lang}>CAB-NP</ExternalLink>
              <ExternalLink href={base + manifest.cab_np!.license_file} {lang}>
                {copy.license}
              </ExternalLink>
            </div>
            <div>
              <strong>{copy.citations}</strong>
              {#each sources as href (href)}
                <ExternalLink {href} {lang}>{href.replace('https://doi.org/', '')}</ExternalLink>
              {/each}
            </div>
            <p>{loaded?.credit}</p>
          </div>
        </Disclosure>
      {:else}<p role="status">{copy.loading}</p>{/if}
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .network-compare :global(.dialog) {
      width: min(930px, calc(100vw - var(--space-8)));
      overflow-wrap: anywhere;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-variant-numeric: tabular-nums;
    }
    p,
    h2 {
      margin: 0;
    }
    strong {
      font-weight: 600;
    }
    button {
      min-height: var(--control-height);
      font: inherit;
      cursor: pointer;
      padding: 0;
      border: 0;
      background: none;
      color: var(--accent);
      text-align: start;
    }
    .cw-intro {
      margin-block: var(--space-3);
    }
    .cw-note,
    .cw-options label,
    .cw-head {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .cw-options {
      display: grid;
      grid-template-columns: 1fr 1fr 1.1fr 1.35fr;
      gap: var(--space-2) var(--space-3);
      align-items: end;
      border-bottom: 1px solid var(--border-subtle);
      padding-bottom: var(--space-3);
    }
    .cw-options > div {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-1);
      min-width: 0;
    }
    .cw-options :global(select) {
      width: 100%;
      min-width: 0;
    }
    .cw-source,
    .cw-total {
      grid-column: span 2;
    }
    .cw-total {
      align-self: center;
    }
    .cw-strip {
      display: flex;
      border-radius: var(--radius-mark);
      overflow: hidden;
      height: 10px;
      background: var(--surface-tonal);
    }
    .cw-grid {
      margin-block: var(--space-3);
      display: grid;
      grid-template-columns: minmax(0, 1.24fr) minmax(0, 1fr);
      gap: var(--space-4);
      align-items: start;
    }
    .cw-list {
      margin-top: var(--space-1);
      max-height: min(432px, 60dvh);
      overflow: auto;
    }
    .cw-row {
      display: grid;
      width: 100%;
      align-items: center;
      grid-template-columns: minmax(0, 1fr) repeat(2, 4.2em) 3.9em;
      border-bottom: 1px solid var(--border-subtle);
      gap: var(--space-2);
      padding: var(--space-2);
      text-align: end;
    }
    button.cw-row {
      color: var(--text-primary);
    }
    .cw-head {
      position: sticky;
      top: 0;
      background: var(--surface-base);
      z-index: 1;
    }
    .cw-head span:first-child {
      text-align: start;
    }
    .cw-name {
      display: grid;
      grid-template-columns: 10px minmax(0, 1fr);
      gap: var(--space-2);
      text-align: start;
    }
    .cw-name i {
      width: 10px;
      height: 10px;
      border-radius: var(--radius-mark);
      margin-top: 5px;
      box-shadow: inset 0 0 0 1px var(--border-control);
    }
    .cw-row[aria-pressed='true'] {
      background: var(--surface-tonal);
      box-shadow: inset 3px 0 0 var(--accent);
      font-weight: 600;
    }
    .cw-row:focus-visible {
      outline-offset: -2px;
    }
    .cw-fraction {
      position: relative;
    }
    .cw-fraction i {
      position: absolute;
      height: 2px;
      bottom: -3px;
      right: 0;
      background: var(--accent);
    }
    .cw-detail {
      scroll-margin-top: calc(var(--header-height) + var(--space-3));
    }
    .cw-results {
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
      padding: var(--space-3);
      display: grid;
      gap: var(--space-1);
    }
    .cw-shared {
      border-top: 1px solid var(--border-control);
      padding-top: var(--space-2);
      margin-top: var(--space-1);
    }
    .cw-stats {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
    }
    .cw-back {
      display: none;
    }
    .cw-swap,
    .cw-more {
      margin-block: var(--space-1);
    }
    .cw-piece {
      padding-block: var(--space-2);
      border-top: 1px solid var(--border-subtle);
      margin-top: var(--space-1);
    }
    .cw-piece button {
      overflow-wrap: anywhere;
      min-height: 26px;
    }
    .cw-export {
      display: flex;
      gap: var(--space-1) var(--space-3);
      align-items: center;
      flex-wrap: wrap;
      border-block: 1px solid var(--border-subtle);
      padding-block: var(--space-2);
    }
    .cw-notes {
      display: grid;
      gap: var(--space-2);
      padding-block: var(--space-2);
    }
    .cw-notes > div {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
    }
    @media (hover: hover) and (pointer: fine) {
      button.cw-row:hover {
        background: var(--surface-tonal);
      }
      button:not(.cw-row):hover {
        text-decoration: underline;
      }
    }
    @media (max-width: 760px) {
      .network-compare :global(.dialog) {
        width: 100vw;
      }
      .cw-grid {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-3);
      }
      .cw-options {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--space-2);
      }
      .cw-list {
        max-height: min(335px, 46dvh);
      }
      .cw-back {
        display: inline-block;
      }
      button,
      .cw-piece button {
        min-height: 44px;
      }
    }
    @media (max-width: 470px) {
      .cw-row {
        font-size: var(--text-caption);
        line-height: var(--lh-caption);
        grid-template-columns: minmax(0, 1fr) repeat(2, 3.65em) 3.8em;
        gap: var(--space-1);
        padding: var(--space-2) var(--space-1);
      }
      .cw-name {
        gap: var(--space-1);
      }
      .cw-results {
        padding: var(--space-2);
      }
    }
  }
  @layer a11y {
    @media (forced-colors: active) {
      .cw-row[aria-pressed='true'] {
        outline: 2px solid Highlight;
        outline-offset: -2px;
      }
    }
  }
</style>
