<script lang="ts">
  import { tick } from 'svelte';
  import type { Language, Manifest } from '../../lib/types/index.ts';
  import type { TractCatalog } from '../../lib/core/diffusion/catalogs.ts';
  import type { TractEnds } from '../../lib/core/diffusion/ends.ts';
  import { readDiffusionAsset } from '../../lib/core/assets/diffusion-assets.ts';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import {
    endpointIndex,
    findRegions,
    opposite,
    endpointRows,
    endpointShare,
    endpointsCsv,
    toggleDrawn,
    ENDPOINT_METHODS,
    MAX_COLUMNS,
    MAX_DRAWN,
    type Scope,
    type TractRun,
  } from '../../lib/core/diffusion/endpoint-search.ts';
  import { ASSET_BASE } from '../../../build/site.ts';
  import { decimal, grouped, percent, withUnit } from '../../lib/core/format.ts';
  import { MINIMUM_LENGTH } from '../../lib/core/tracts.ts';
  import { codeOf } from '../../lib/core/i18n/errors.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as labels from '../../lib/core/i18n/areas/endpoint-search.ts';
  import { downloadText } from '../../lib/ui/download.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';

  let {
    open = $bindable(false),
    instant = $bindable(false),
    catalog,
    manifest,
    ends,
    lang,
    draw,
    minimum,
  }: {
    open?: boolean;
    instant?: boolean;
    catalog: TractCatalog;
    manifest: Manifest;
    ends: TractEnds;
    lang: Language;
    draw: (ids: string[]) => Promise<void>;
    minimum: number;
  } = $props();

  const uid = $props.id();
  const copy = $derived(lang === 'fr' ? labels.fr : labels.en);
  const sides = $derived(t(lang, 'sides').capitalized);
  const title = $derived(t(lang, 'diffusion').findByRegion);
  // The tracking run's record gives each bundle's method and streamline count; read when opened.
  let runs = $state.raw<readonly TractRun[] | null>(null);
  let failure = $state<unknown>(null),
    retry = $state(0);
  $effect(() => {
    void retry;
    if (!open || runs) return;
    let current = true;
    failure = null;
    void readDiffusionAsset(catalog.provenance).then(
      ({ buffer }) => {
        if (current)
          runs = (JSON.parse(new TextDecoder().decode(buffer)) as { files: TractRun[] }).files;
      },
      (error: unknown) => {
        console.error(error);
        if (current) failure = error;
      },
    );
    return () => {
      current = false;
    };
  });
  const data = $derived(runs ? endpointIndex(manifest, catalog, ends, runs, lang) : null);
  const floor = $derived(percent(ends.minimum_share, lang));
  const mm = (n: number) => withUnit(decimal(n, 0, lang), 'mm', lang);
  const page = 18;
  const letters = ['A', 'B', 'C'];
  let limit = $state(page);
  let titleNode = $state<HTMLElement>();
  let titleHeight = $state(0);
  let query = $state('');
  let side = $state('');
  let regionIds = $state<string[]>([]);
  let picker = $state(true);
  let scope = $state<Scope>('any');
  let sorted = $state(0);
  let chosen = $state<string[]>([]);
  let input = $state<HTMLInputElement | null>(null);

  const candidates = $derived(data ? findRegions(data.regions, query, side, regionIds, lang) : []);
  const regions = $derived(
    data ? regionIds.map((id) => data!.regions.find((r) => r.id === id)!) : [],
  );
  const rows = $derived(data && !picker ? endpointRows(data.bundles, regions, scope, sorted) : []);
  const scopes = $derived(
    (regions.length > 1 ? (['any', 'each', 'all'] as const) : (['any', 'all'] as const)).map(
      (value) => ({ value, label: copy[value] }),
    ),
  );

  async function switchPane(choose: boolean) {
    picker = choose;
    query = '';
    side = '';
    limit = page;
    await tick();
    if (choose) input?.focus();
    else titleNode?.focus();
  }
  function edit(id: string) {
    regionIds = regionIds.includes(id) ? regionIds.filter((key) => key !== id) : [...regionIds, id];
    sorted = 0;
    chosen = [];
    if (regionIds.length < 2) scope = 'any';
    void switchPane(!regionIds.length);
  }
  function save() {
    if (data)
      downloadText(
        endpointsCsv(data, regions),
        'planum-tract-endpoints.csv',
        'text/csv;charset=utf-8',
      );
  }
</script>

<div class="finder">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}<h2
        {id}
        tabindex="-1"
        bind:this={titleNode}
        bind:offsetHeight={titleHeight}
      >
        {title}
      </h2>{/snippet}
    {#if open && data}
      <div class="content" style:--title-height={titleHeight + 'px'}>
        {#if picker}<p>{copy.intro(mm(data.radius), floor)}</p>{/if}
        <div class="line sources">
          {#if !picker}<span>{copy.measure(mm(data.radius))}</span>{/if}
          <ExternalLink {lang} href={ASSET_BASE + 'diffusion/' + data.catalog + '/tract-ends.json'}>
            {copy.data}
          </ExternalLink>
        </div>
        <Disclosure summary={copy.details}>
          <div class="notes">
            <p>{copy.notes}</p>
            <p>{copy.limits}</p>
            <div class="line">
              <ExternalLink {lang} href={data.source}>
                {catalog.name[lang]} · {data.licence}
              </ExternalLink>
              <ExternalLink {lang} href={data.atlas}>Destrieux et al. (2010)</ExternalLink>
              <ExternalLink {lang} href={ENDPOINT_METHODS.RecoBundles}>RecoBundles</ExternalLink>
              <ExternalLink {lang} href={ENDPOINT_METHODS.TractSeg}>TractSeg</ExternalLink>
              <ExternalLink {lang} href="https://doi.org/10.1038/s41467-017-01285-x">
                Maier-Hein et al. (2017)
              </ExternalLink>
              <ExternalLink {lang} href={ASSET_BASE + 'diffusion/' + data.provenance}>
                {copy.run}
              </ExternalLink>
              <MethodsLink page="tracts" {lang} />
            </div>
          </div>
        </Disclosure>
        {#if picker}
          {#if regions.length}
            <button type="button" onclick={() => void switchPane(false)}>‹ {copy.back}</button>
          {/if}
          <div class="search">
            <div>
              <SearchField
                bind:input
                label={copy.search}
                {query}
                controls={uid + '-list'}
                showShortcut={false}
                clearLabel={t(lang, 'navigator').clearSearch}
                onquery={(value) => {
                  query = value;
                  limit = page;
                }}
              />
            </div>
            <div>
              <label for={uid + '-side'}>{copy.side}</label>
              <Select
                id={uid + '-side'}
                value={side}
                options={[
                  { value: '', label: copy.either },
                  { value: 'left', label: sides.left },
                  { value: 'right', label: sides.right },
                ]}
                onchange={(v) => {
                  side = v;
                  limit = page;
                }}
              />
            </div>
          </div>
          <div id={uid + '-list'}>
            <div class="region header">
              <span role="status">{copy.count(candidates.length)}</span><span>
                {copy.bundles} ≥ {floor}
              </span>
            </div>
            {#each candidates.slice(0, limit) as r (r.id)}
              <button type="button" class="region" onclick={() => edit(r.id)}>
                <span>{r.name}</span><span>
                  {r.count}<span class="visually-hidden"> {copy.bundles} ≥ {floor}</span>
                </span>
              </button>
            {:else}<p class="hint">{copy.none}</p>{/each}
            {#if limit < candidates.length}<button type="button" onclick={() => (limit += page)}>
                {copy.more}
              </button>{/if}
          </div>
        {:else}
          <div role="group" aria-label={copy.chosen}>
            {#each regions as region, i (region.id)}
              {@const other = opposite(data.regions, region)}
              <div
                class="selected"
                class:compact={!other ||
                  regions.length === MAX_COLUMNS ||
                  regionIds.includes(other.id)}
              >
                <strong>{letters[i]} · {region.name}</strong>
                <div class="line">
                  {#if other && regions.length < MAX_COLUMNS && !regionIds.includes(other.id)}
                    <button
                      type="button"
                      aria-label={copy.other + ' · ' + other.name}
                      onclick={() => edit(other.id)}
                    >
                      {copy.other}
                    </button>
                  {/if}
                  <button
                    type="button"
                    aria-label={copy.remove + ' · ' + region.name}
                    onclick={() => edit(region.id)}
                  >
                    {copy.remove}
                  </button>
                </div>
              </div>
            {/each}
          </div>
          <div class="line tools">
            {#if regions.length < MAX_COLUMNS}<button
                type="button"
                onclick={() => void switchPane(true)}
              >
                + {copy.add}
              </button>{/if}
            <button type="button" onclick={save}>{copy.export}</button>
          </div>
          <p>{copy.warning}</p>
          <p class="hint">
            {copy.sort(floor)}
            {copy.maximum(MAX_DRAWN)}
            {minimum > MINIMUM_LENGTH.min ? copy.minimum(mm(minimum)) : ''}
          </p>
          <div class="line filters">
            <label for={uid + '-scope'}>{copy.scope}</label>
            <Select
              id={uid + '-scope'}
              options={scopes}
              value={scope}
              onchange={(v) => {
                scope = v as Scope;
                chosen = [];
              }}
            />
            <span role="status">{copy.bundles} · {rows.length} / {data.bundles.length}</span>
          </div>
          <table aria-label={copy.table}>
            <thead>
              <tr>
                <th scope="col">{copy.bundles}</th>
                {#each regions as region, i (region.id)}
                  <th scope="col" aria-sort={i === sorted ? 'descending' : 'none'}>
                    <button
                      type="button"
                      aria-label={copy.column + ' ' + letters[i] + ' · ' + region.name}
                      title={region.name}
                      onclick={() => (sorted = i)}
                    >
                      {letters[i]}{i === sorted ? ' ↓' : ''}
                    </button>
                  </th>
                {/each}
              </tr>
            </thead>
            <tbody>
              {#each rows as row (row.bundle.id)}
                {@const checked = chosen.includes(row.bundle.id)}
                <tr class:checked>
                  <th scope="row">
                    <label class="bundle">
                      <input
                        type="checkbox"
                        {checked}
                        disabled={!checked && chosen.length >= MAX_DRAWN}
                        onchange={() => (chosen = toggleDrawn(chosen, row.bundle.id))}
                      />
                      <span>
                        {row.bundle.name}
                        <span class="meta">
                          {row.bundle.method} · {copy.ends(grouped(row.bundle.ends))}
                        </span>
                      </span>
                    </label>
                  </th>
                  {#each row.values as value, i (i)}
                    <td class:omitted={value === null}>
                      {endpointShare(value, data.floor, lang)}
                      <span class="track" aria-hidden="true">
                        {#if value !== null}<span style:width={value * 100 + '%'}></span>{/if}
                      </span>
                    </td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
          {#if !rows.length}<p>{copy.empty}</p>{/if}
          {#if rows.length}
            <div class="line draw">
              <span role="status">{chosen.length} / {MAX_DRAWN}</span>
              <button type="button" disabled={!chosen.length} onclick={() => (chosen = [])}>
                {copy.clear}
              </button>
              <button
                type="button"
                class="primary"
                disabled={!chosen.length}
                onclick={() => void draw([...chosen])}
              >
                {copy.draw}
              </button>
            </div>
          {/if}
        {/if}
      </div>
    {:else if open && runs}<p role="alert">{copy.unavailable}</p>
    {:else if open && failure}
      {@const stale = codeOf(failure) === 'asset-updated'}
      <p role="alert">{stale ? t(lang, 'errors').updated : t(lang, 'errors').download}</p>
      <button type="button" onclick={() => (stale ? reloadWithoutStoredModels() : retry++)}>
        {stale ? t(lang, 'errors').reload : t(lang, 'viewport').retry}
      </button>
    {:else if open}<p role="status">{t(lang, 'diffusion').loading}</p>{/if}
  </Dialog>
</div>

<style>
  @layer features {
    .finder :global(.dialog) {
      width: min(755px, calc(100vw - var(--space-8)));
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      overflow-wrap: anywhere;
      scroll-padding-bottom: calc(var(--control-height) * 2);
    }
    h2,
    p {
      margin: 0;
    }
    .content,
    .notes {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-2);
      margin-top: var(--space-3);
      font-variant-numeric: tabular-nums;
    }
    .notes {
      margin-block: var(--space-2);
    }
    .line,
    .selected {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
    }
    .sources,
    .notes,
    .hint,
    .header,
    .meta,
    .selected button,
    .search label,
    .filters label,
    .filters span {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    button:not(.primary) {
      color: var(--accent);
      cursor: pointer;
      min-height: var(--control-height);
      border: 0;
      background: none;
      padding: 0;
      text-align: left;
      font: inherit;
    }
    button:disabled {
      opacity: 0.56;
      cursor: default;
    }
    .search {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: var(--space-3);
      align-items: end;
    }
    .search label {
      display: block;
      margin-bottom: var(--space-1);
    }
    .region,
    button.region {
      display: grid;
      align-items: center;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: var(--space-2);
      width: 100%;
      text-align: left;
      border-bottom: 1px solid var(--border-subtle);
      padding: var(--space-2) var(--space-1);
    }
    button.region {
      color: var(--text-primary);
    }
    .header {
      border-color: var(--border-control);
    }
    .selected {
      justify-content: space-between;
      border-bottom: 1px solid var(--border-subtle);
    }
    .selected strong {
      font-weight: 600;
    }
    .selected .line {
      font-size: var(--text-caption);
    }
    .tools {
      justify-content: space-between;
    }
    .filters span {
      margin-left: auto;
    }
    .filters :global(select) {
      max-width: 100%;
      width: auto;
    }
    table {
      border-collapse: collapse;
      text-align: right;
      width: 100%;
    }
    th,
    td {
      border-bottom: 1px solid var(--border-subtle);
      padding: var(--space-1) var(--space-2);
      font-weight: 400;
    }
    thead {
      position: sticky;
      top: calc(
        max(var(--header-height), var(--title-height) + var(--space-2) + 1px) +
          env(safe-area-inset-top) - var(--dialog-top)
      );
      background: var(--surface-base);
      z-index: 1;
      box-shadow: 0 1px var(--border-control);
    }
    thead th {
      border-color: var(--border-control);
      font-weight: 600;
    }
    thead button:not(.primary) {
      min-width: 36px;
      text-align: right;
    }
    th:first-child {
      text-align: left;
      padding-left: 0;
    }
    .bundle {
      cursor: pointer;
      display: flex;
      gap: var(--space-2);
      padding-block: var(--space-1);
      align-items: center;
    }
    .bundle input {
      margin: 0;
      flex-shrink: 0;
      accent-color: var(--accent);
      width: 17px;
      height: 17px;
    }
    .meta {
      display: block;
      margin-top: 2px;
    }
    td {
      width: 16%;
      white-space: nowrap;
    }
    td.omitted {
      color: var(--text-secondary);
    }
    .track,
    .track span {
      display: block;
      height: 4px;
      border-radius: var(--radius-mark);
    }
    .track {
      background: var(--border-subtle);
      margin-top: 3px;
    }
    .omitted .track {
      background: transparent;
    }
    .track span {
      background: var(--accent);
    }
    .checked {
      background: var(--accent-wash);
    }
    .draw {
      position: sticky;
      bottom: calc(-1 * var(--dialog-inset));
      z-index: 2; /* over the sticky column heads */
      background: var(--surface-base);
      padding-block: var(--space-2);
      border-top: 1px solid var(--border-control);
    }
    .draw .primary {
      margin-left: auto;
      color: var(--primary-ink);
      background: var(--primary-fill);
      padding: var(--space-1) var(--space-3);
      cursor: pointer;
      border-radius: var(--radius-control);
      border: 0;
      font: inherit;
      min-height: var(--control-height);
    }
    .draw .primary:disabled {
      cursor: default;
    }
    @media (hover: hover) and (pointer: fine) {
      .draw .primary:hover:enabled {
        background: var(--primary-fill-hover);
      }
      button:not(.primary, .region):hover:enabled {
        text-decoration: underline;
        text-underline-offset: 3px;
      }
      button.region:hover,
      tbody tr:not(.checked):hover {
        background: var(--surface-tonal);
      }
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .finder :global(.dialog) {
        width: 100vw;
      }
    }
    @media (max-width: 520px) {
      .search {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-2);
      }
      .search > div:last-child {
        display: flex;
        align-items: center;
        gap: var(--space-2);
      }
      .search label {
        margin: 0;
        flex-shrink: 0;
      }
      .search :global(select) {
        min-width: 0;
      }
      .selected.compact {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        padding-top: 0;
      }
      .selected {
        display: block;
        padding-top: var(--space-1);
      }
      th,
      td {
        padding-inline: 3px;
      }
      td {
        font-size: var(--text-caption);
      }
      .bundle {
        gap: var(--space-1);
        align-items: start;
      }
      .bundle input {
        margin-top: 2px;
      }
      .bundle .meta {
        font-size: var(--text-caption);
      }
      .draw {
        gap: var(--space-1) var(--space-2);
      }
      .filters label {
        width: 100%;
      }
    }
  }
</style>
