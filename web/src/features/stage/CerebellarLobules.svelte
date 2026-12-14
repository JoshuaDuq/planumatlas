<script lang="ts">
  import { tick } from 'svelte';
  import type { Language, Manifest, Region } from '../../lib/types/index.ts';
  import { ASSET_BASE } from '../../../build/site.ts';
  import { networkCss } from '../../lib/core/catalog/networks.ts';
  import { grouped, withUnit } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as labels from '../../lib/core/i18n/areas/cerebellar-lobules.ts';
  import { downloadText } from '../../lib/ui/download.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import Swatch from '../../lib/ui/Swatch.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';
  import { anatomySource } from './territory-regions.ts';
  import { labelSources } from '../../lib/core/catalog/label-sources.ts';
  import {
    compareLobules,
    displayBounds,
    lobulesCsv,
    sampleLobules,
    selection,
    startingMap,
    type Metric,
    type Bounds,
    type MapSide,
  } from './cerebellar-lobules.ts';

  let {
    open = $bindable(false),
    instant = $bindable(false),
    manifest,
    region,
    lang,
    onregion,
  }: {
    open?: boolean;
    instant?: boolean;
    manifest: Manifest;
    region?: Region;
    lang: Language;
    onregion: (id: string) => void;
  } = $props();
  const uid = $props.id();
  const copy = $derived(lang === 'fr' ? labels.fr : labels.en);
  const sides = $derived(t(lang, 'sides').capitalized);
  const data = $derived(manifest.cerebellar_functions!);
  const name = (entry: { name: string; name_fr: string }) =>
    lang === 'fr' ? entry.name_fr : entry.name;
  const domains = $derived(Object.entries(data.domains));
  const groups = $derived([
    {
      label: copy.group,
      options: domains.map(([id, domain]) => ({ value: 'domain:' + id, label: name(domain) })),
    },
    ...domains.map(([id, domain]) => ({
      label: name(domain),
      options: data.regions
        .filter((r) => r.domain === id)
        .map((r) => ({ value: r.id, label: name(r) })),
    })),
  ]);
  const start = $derived(startingMap(region));
  let value = $derived(start.value);
  let side = $derived(start.side);
  let order = $state<Metric>('ofSample');
  let expanded = $state('');
  const sample = $derived(sampleLobules(manifest));
  const target = $derived(selection(data, value, side));
  const selected = $derived(
    data.regions.filter((r) => r.id === value || 'domain:' + r.domain === value),
  );
  const single = $derived(selected.length === 1 ? selected[0] : null);
  const result = $derived(sample && target.size ? compareLobules(sample, target, order) : null);
  const confirmed = $derived(result?.rows.filter((r) => r.matches[0] > 0) ?? []);
  const other = $derived(result?.rows.filter((r) => !r.matches[0]) ?? []);
  const swatch = $derived(single ? networkCss(single.color) : 'var(--accent)');
  const counts = ([a, b]: Bounds) => (a === b ? grouped(a) : grouped(a) + '–' + grouped(b));

  async function show(id: string) {
    open = false;
    await tick();
    onregion(id);
  }
  function download() {
    if (result)
      downloadText(
        lobulesCsv(manifest, result),
        'planum-' + manifest.anatomy.id + '-cerebellar-lobules.csv',
        'text/csv;charset=utf-8',
      );
  }
</script>

{#snippet score(metric: Metric, range: Bounds | null)}
  <span class="score">
    <span class="reading">
      <span>{copy[metric]}</span><strong>{displayBounds(range, lang)}</strong>
    </span>
    {#if range}
      <span class="track" aria-hidden="true">
        <span class="fill" style:width={range[0] * 100 + '%'}></span>
        {#if range[1] > range[0]}<span class="hatch" style:width={(range[1] - range[0]) * 100 + '%'}
          ></span>{/if}
      </span>
    {/if}
  </span>
{/snippet}

{#snippet entry(row: ReturnType<typeof compareLobules>['rows'][number])}
  {@const unit = row.region}
  {@const selectedHere = unit.id === region?.id}
  <section class:current={selectedHere}>
    <button
      type="button"
      class="row"
      aria-expanded={expanded === unit.id}
      onclick={() => (expanded = expanded === unit.id ? '' : unit.id)}
    >
      <span class="lobule">
        <strong>{unit.display_names?.[lang] ?? unit.label}</strong>
        <span>{sides[unit.hemisphere]}{selectedHere ? ' · ' + copy.chosen : ''}</span>
      </span>
      {@render score('ofSample', row.ofSample)}
      {@render score('ofLobule', row.ofLobule)}
    </button>
    {#if expanded === unit.id}
      <div class="stats">
        <dl>
          <div>
            <dt>{copy.matches}</dt>
            <dd>{counts(row.matches)}</dd>
          </div>
          <div>
            <dt>{copy.total}</dt>
            <dd>{grouped(row.n)}</dd>
          </div>
          <div>
            <dt>{copy.unassigned}</dt>
            <dd>{grouped(row.unassigned)}</dd>
          </div>
          <div>
            <dt>{copy.omitted}</dt>
            <dd>{grouped(row.omitted)}</dd>
          </div>
        </dl>
        <button type="button" onclick={() => void show(unit.id)}>{copy.open}</button>
      </div>
    {/if}
  </section>
{/snippet}

<div class="lobules">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}
      <h2 {id} tabindex="-1">{t(lang, 'cerebellarFunctions').browser}</h2>
    {/snippet}
    {#if open}
      <div class="context">
        <strong>{manifest.anatomy.display_name}</strong>
        <ExternalLink href={data.citation} {lang}>
          Nettekoven et al. (2024) · {data.license}
        </ExternalLink>
      </div>
      {#if sample && result}
        <div class="filters">
          <div>
            <label for={uid + '-target'}>{copy.target}</label>
            <Select id={uid + '-target'} {groups} bind:value />
          </div>
          <div>
            <label for={uid + '-side'}>{copy.side}</label>
            <Select
              id={uid + '-side'}
              value={side}
              options={[
                { value: 'both', label: copy.both },
                { value: 'left', label: sides.left },
                { value: 'right', label: sides.right },
              ]}
              onchange={(s) => (side = s as MapSide)}
            />
          </div>
          <div>
            <label for={uid + '-order'}>{copy.sort}</label>
            <Select
              id={uid + '-order'}
              value={order}
              options={[
                { value: 'ofSample', label: copy.orderSample },
                { value: 'ofLobule', label: copy.orderLobule },
              ]}
              onchange={(s) => (order = s as Metric)}
            />
          </div>
        </div>
        <div class="map">
          {#if single}
            <Swatch colour={swatch} />
            <span>
              {name(data.domains[single.domain]!)} · {lang === 'fr'
                ? single.description_fr
                : single.description}
            </span>
          {:else}
            {#each selected as r (r.id)}
              <span class="member" title={name(r)}>
                <Swatch colour={networkCss(r.color)} />{r.id.toUpperCase()}
              </span>
            {/each}
          {/if}
        </div>
        <div class="note">
          <p>
            {copy.scope}
            {#if manifest.anatomy.id === 'mni152'}{copy.mni}{/if}
          </p>
          <p>{copy.explanation}</p>
          <p>{copy.ranges(withUnit(1, '%', lang))}</p>
          {#if !result.total[0]}<p>{copy.undefined}</p>{/if}
        </div>
        <Disclosure summary={copy.method}>
          <div class="note">
            <p>{copy.details}</p>
            <p>{copy.bounds}</p>
            <div class="links">
              <ExternalLink href={labelSources(manifest, sample[0]!.region)[0]!} {lang}>
                CerebNet · Faber et al. (2022)
              </ExternalLink>
              <ExternalLink href={anatomySource(manifest)} {lang}>
                {manifest.anatomy.display_name}
              </ExternalLink>
              <ExternalLink
                href={ASSET_BASE + 'models/' + manifest.anatomy.id + '/manifest.json'}
                {lang}
              >
                {copy.file}
              </ExternalLink>
              <MethodsLink page="cerebellar" {lang} />
            </div>
          </div>
        </Disclosure>
        <div class="summary">
          <span role="status">{copy.sample} · <strong>{counts(result.total)}</strong></span>
          <button type="button" onclick={download}>{copy.csv}</button>
        </div>
        <div style:--map-hue={swatch}>
          {#each confirmed as row (row.region.id)}{@render entry(row)}{/each}
          {#if other.length}
            <Disclosure summary={copy.possible} value={String(other.length)}>
              {#each other as row (row.region.id)}{@render entry(row)}{/each}
            </Disclosure>
          {/if}
        </div>
      {:else}
        <p role="status">{copy.unavailable}</p>
      {/if}
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .lobules :global(.dialog) {
      width: min(850px, calc(100vw - var(--space-8)));
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      overflow-wrap: anywhere;
    }
    h2,
    p,
    dl,
    dd {
      margin: 0;
    }
    .context,
    .map,
    .summary,
    .links,
    .reading,
    .member {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
    }
    .reading,
    .summary,
    .context {
      justify-content: space-between;
    }
    .context,
    .summary {
      margin-top: var(--space-3);
    }
    .map,
    .member {
      column-gap: var(--space-2);
    }
    .member {
      flex-wrap: nowrap;
    }
    .map > span:not(.member) {
      flex: 1;
    }
    .filters {
      display: grid;
      grid-template-columns: minmax(0, 1.6fr) minmax(0, 0.9fr) minmax(0, 1fr);
      gap: var(--space-2) var(--space-3);
      margin-block: var(--space-3);
    }
    .filters > div {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-1);
    }
    .lobules :global(select) {
      min-width: 0;
      text-overflow: ellipsis;
    }
    label,
    strong {
      font-weight: 600;
    }
    .note,
    .reading,
    .lobule span,
    dl,
    .map {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .note {
      margin-block: var(--space-2);
      display: grid;
      gap: var(--space-1);
    }
    .reading strong,
    dd,
    .summary strong {
      color: var(--text-primary);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-variant-numeric: tabular-nums;
    }
    .reading strong {
      white-space: nowrap;
    }
    button {
      min-height: var(--control-height);
      padding: var(--space-1) 0;
      color: var(--accent);
      font: inherit;
      background: none;
      border: 0;
      text-align: start;
      cursor: pointer;
    }
    section {
      border-top: 1px solid var(--border-subtle);
    }
    .current {
      background: var(--surface-tonal);
    }
    .row {
      display: grid;
      position: relative;
      width: 100%;
      grid-template-columns: minmax(0, 0.78fr) repeat(2, minmax(0, 1fr));
      gap: var(--space-2) var(--space-5);
      align-items: center;
      color: var(--text-primary);
      padding: var(--space-2) var(--space-2) var(--space-2) var(--space-5);
    }
    .row::before {
      content: '';
      position: absolute;
      left: 4px;
      top: calc(50% - 3px);
      width: 6px;
      height: 6px;
      border: solid var(--text-secondary);
      border-width: 0 1.5px 1.5px 0;
      transform: rotate(-45deg);
    }
    .row[aria-expanded='true']::before {
      transform: rotate(45deg);
    }
    .score,
    .lobule {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-1);
    }
    .track {
      display: flex;
      background: var(--border-subtle);
      height: 7px;
      overflow: hidden;
      border-radius: 2px;
    }
    .fill {
      background: var(--map-hue);
    }
    .hatch {
      min-width: 1px;
      background: repeating-linear-gradient(
        135deg,
        var(--text-secondary) 0 1px,
        transparent 1px 3px
      );
    }
    .stats {
      padding: 0 var(--space-2) var(--space-1) var(--space-5);
    }
    dl {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: var(--space-2);
      align-items: end;
    }
    @media (hover: hover) and (pointer: fine) {
      .row:hover {
        background: var(--surface-tonal-hover);
      }
      button:not(.row):hover {
        text-decoration: underline;
      }
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .lobules :global(.dialog) {
        width: 100vw;
      }
      button {
        min-height: 44px;
      }
    }
    @media (max-width: 700px) {
      .filters {
        grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
      }
      .filters > div:first-child {
        grid-column: 1/-1;
      }
      .row,
      dl {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .row {
        column-gap: var(--space-3);
      }
      .lobule {
        grid-column: 1/-1;
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        column-gap: var(--space-2);
      }
      .score {
        align-self: stretch;
        grid-template-rows: 1fr auto;
      }
      .reading {
        align-content: end;
      }
      .summary {
        gap: 0 var(--space-2);
      }
    }
    @media (max-width: 470px) {
      .reading {
        display: grid;
        gap: 0;
      }
      .filters {
        column-gap: var(--space-2);
      }
      .lobules :global(select) {
        font-size: var(--text-caption);
      }
    }
  }
  @layer a11y {
    @media (forced-colors: active) {
      .track {
        outline: 1px solid CanvasText;
      }
      .fill,
      .hatch {
        forced-color-adjust: none;
      }
      .fill {
        background: CanvasText;
      }
      .hatch {
        background: repeating-linear-gradient(135deg, CanvasText 0 1px, transparent 1px 3px);
      }
    }
  }
</style>
