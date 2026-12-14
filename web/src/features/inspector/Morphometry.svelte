<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { ASSET_BASE } from '../../../build/site.ts';
  import type { Language, Manifest, Region } from '../../lib/types/index.ts';
  import type { RegionThicknessStore } from '../../lib/state/cortical-thickness.svelte.ts';
  import { decimal } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as words from '../../lib/core/i18n/areas/morphometry.ts';
  import { fetchReferenceLibrary } from '../../lib/core/panels/citations.ts';
  import { codeOf } from '../../lib/core/i18n/errors.ts';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import { downloadText } from '../../lib/ui/download.ts';
  import ExternalLink from '../info/ExternalLink.svelte';
  import {
    sets,
    units,
    measures,
    compareSides,
    selectPairs,
    pairsCsv,
    morphometrySources,
    kong,
    bias,
    type Order,
    type Measure,
    type Pair,
  } from './morphometry.ts';

  let {
    manifest,
    region,
    lang,
    thickness,
    onregion,
    open = $bindable(false),
    instant = $bindable(false),
  }: {
    manifest: Manifest;
    region: Region & { atlas: string };
    lang: Language;
    thickness: RegionThicknessStore | null;
    onregion: (id: string) => void;
    open?: boolean;
    instant?: boolean;
  } = $props();
  const uid = $props.id();
  const copy = $derived(lang === 'fr' ? words.fr : words.en);
  const names: Record<string, string> = $derived(t(lang, 'header').atlasShort);
  const sides = $derived(t(lang, 'sides').words);
  const base = $derived(ASSET_BASE + 'models/' + manifest.anatomy.id + '/');
  const available = $derived(sets.filter((a) => manifest.regions.some((r) => r.atlas === a)));
  let atlas = $state(untrack(() => region.atlas));
  const metrics = $derived(measures(manifest, atlas).filter((m) => m !== 'thickness' || thickness));
  let preferred = $state<Measure>('area');
  const metric = $derived(metrics.includes(preferred) ? preferred : metrics[0]!);
  const unit = $derived(units[metric]);
  const initial = $derived(atlas === region.atlas);
  let order = $state<Order>('current');
  const orders = $derived<Order[]>([
    ...(initial ? ['current' as const] : []),
    'name',
    'magnitude',
    'difference',
    'left',
    'right',
  ]);
  let query = $state(''),
    ids = $state('');
  let expanded = $state<string | null | undefined>(undefined);
  let limit = $state(24);
  const readings = $derived(thickness?.state);
  const isThickness = $derived(metric === 'thickness');
  const result = $derived.by(() => {
    if (!open) return null;
    if (isThickness && readings?.status !== 'ready') return null;
    return compareSides(
      manifest,
      atlas,
      metric,
      lang,
      isThickness && readings?.status === 'ready' ? readings.data : undefined,
    );
  });
  const filtered = $derived(
    result ? selectPairs(result, query, ids, order, lang, region.id) : null,
  );
  const chosen = $derived(
    result?.pairs.find((row) => row.left.id === region.id || row.right.id === region.id),
  );
  const active = $derived(expanded === undefined ? chosen?.left.id : expanded);
  // The template is a group average: only the selected pair is shown, not the whole set.
  const whole = $derived(manifest.anatomy.individual);
  const rows = $derived(whole ? (filtered?.rows ?? []) : chosen ? [chosen] : []);
  const hcp = $derived(atlas === 'hcp-mmp');
  let credit = $state(''),
    failed = $state(false),
    attempt = $state(0);
  const places = $derived(metric === 'area' ? 2 : 3);
  const quantity = (x: number, signed = false) =>
    decimal(x, places, lang, { signed, trim: metric === 'volume' });
  const percentUnit = $derived(lang === 'fr' ? '\u202f%' : '%');
  const percentage = (x: number) => decimal(x, 2, lang, { signed: true }) + percentUnit;

  $effect(() => {
    if (open && isThickness) thickness?.load();
  });
  $effect(() => {
    void attempt;
    if (!open || !hcp || credit) return;
    let current = true;
    failed = false;
    void fetchReferenceLibrary(ASSET_BASE).then(
      (lib) => {
        if (current) credit = lib.hcpAcknowledgement;
      },
      () => {
        if (current) failed = true;
      },
    );
    return () => {
      current = false;
    };
  });
  function changeSet(value: string) {
    atlas = value;
    if (value !== region.atlas && order === 'current') order = 'name';
    expanded = undefined;
    limit = 24;
  }
  async function locate(id: string) {
    open = false;
    await tick();
    onregion(id);
  }
  function download() {
    if (!result || !filtered?.rows.length || (hcp && !credit)) return;
    downloadText(
      pairsCsv(manifest, result, filtered.rows, credit),
      'planum-' + manifest.anatomy.id + '-' + atlas + '-' + metric + '-pairs.csv',
      'text/csv;charset=utf-8',
    );
  }
  async function toggle(row: Pair, button: HTMLButtonElement) {
    expanded = active === row.left.id ? null : row.left.id;
    await tick();
    if (expanded) button.parentElement?.scrollIntoView({ block: 'nearest' });
  }
</script>

<div class="bilateral">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}
      <h2 {id}>{t(lang, 'inspector').compareSides}</h2>
    {/snippet}
    {#if open}
      <p class="intro">
        <strong>{manifest.anatomy.display_name}</strong> · {manifest.anatomy.individual
          ? copy.individual
          : copy.template}
      </p>
      <div class="settings">
        {#if whole}
          <div>
            <label for={uid + '-set'}>{copy.atlas}</label>
            <Select
              id={uid + '-set'}
              options={available.map((value) => ({ value, label: names[value]! }))}
              value={atlas}
              onchange={changeSet}
            />
          </div>
        {/if}
        <div>
          <label for={uid + '-measure'}>{copy.measure}</label>
          <Select
            id={uid + '-measure'}
            options={metrics.map((value) => ({ value, label: copy[value] }))}
            value={metric}
            disabled={metrics.length === 1}
            onchange={(value) => {
              preferred = value as Measure;
              expanded = undefined;
              limit = 24;
            }}
          />
        </div>
        {#if whole}
          <div>
            <label for={uid + '-order'}>{copy.sort}</label>
            <Select
              id={uid + '-order'}
              options={orders.map((value) => ({ value, label: copy[value] }))}
              value={order}
              onchange={(value) => {
                order = value as Order;
                limit = 24;
              }}
            />
          </div>
          <div class="search">
            <SearchField
              {query}
              label={copy.search}
              clearLabel={copy.clear}
              showShortcut={false}
              controls={uid + '-rows'}
              onquery={(value) => {
                query = value;
                limit = 24;
              }}
            />
          </div>
        {/if}
      </div>
      {#if whole}
        <div class="tools">
          <Disclosure
            summary={copy.paste}
            value={ids.trim() ? String(filtered?.requested ?? 0) : null}
          >
            <p class="note">{copy.guide}</p>
            <label for={uid + '-ids'}>{copy.input}</label>
            <textarea
              id={uid + '-ids'}
              value={ids}
              spellcheck={false}
              autocomplete="off"
              rows="3"
              oninput={(e) => {
                ids = e.currentTarget.value;
                limit = 24;
              }}></textarea>
          </Disclosure>
          {#if ids.trim() && filtered}
            <div class="toolbar">
              <span role="status" class="note">
                {copy.matched(filtered.requested - filtered.missing.length, filtered.requested)}
              </span>
              <button
                type="button"
                onclick={() => {
                  ids = '';
                  limit = 24;
                }}
              >
                {copy.reset}
              </button>
            </div>
            {#if filtered.missing.length}
              <p class="note missing">
                {copy.unmatched} · {filtered.missing.join(', ')}
              </p>
            {/if}
          {/if}
        </div>
      {/if}
      <p class="note">
        {#if metric === 'area'}<ExternalLink href={bias} {lang}>{copy.bias}</ExternalLink>{/if}
        {copy.formula}
        <ExternalLink href={kong} {lang}>Kong et al. (2018)</ExternalLink>
        {copy.precision}
      </p>
      <Disclosure summary={copy.methods}>
        <div class="sources note">
          <p>{copy.limits}</p>
          <p>{copy.join}</p>
          <p>{isThickness ? copy.vertices : metric === 'area' ? copy.mesh : copy.voxels}</p>
          <div class="links">
            <ExternalLink href={base + 'manifest.json'} {lang}>{copy.manifest}</ExternalLink>
            {#if isThickness}<ExternalLink href={base + manifest.cortical_thickness!.file} {lang}>
                {copy.file}
              </ExternalLink>{/if}
            {#each morphometrySources(manifest, atlas, metric) as href (href)}
              <ExternalLink {href} {lang}>{href.replace('https://doi.org/', '')}</ExternalLink>
            {/each}
          </div>
          {#if hcp && credit}<p>{credit}</p>{/if}
        </div>
      </Disclosure>
      <div id={uid + '-rows'}>
        {#if result && filtered}
          {#if whole && result.omitted.length}
            <Disclosure summary={copy.excluded} value={String(result.omitted.length)}>
              <ul class="excluded note">
                {#each result.omitted as item (item.region.id)}
                  <li>{item.region.id} · {item.region.source_name ?? '—'} · {copy[item.reason]}</li>
                {/each}
              </ul>
            </Disclosure>
          {/if}
          {#if initial && !chosen}<p class="note">{copy.absent}</p>{/if}
          <div class="toolbar" hidden={!whole}>
            <strong role="status">
              {copy.pairs} · {filtered.rows.length} / {result.pairs.length}
            </strong>
            <button
              type="button"
              disabled={!filtered.rows.length || (hcp && !credit)}
              onclick={download}
            >
              {copy.csv}
            </button>
          </div>
          {#if hcp && failed}
            <p role="alert">{copy.credit}</p>
            <button type="button" onclick={() => attempt++}>{t(lang, 'viewport').retry}</button>
          {/if}
          {#if rows.length}
            <p class="note">
              {copy.scale} ±{decimal(result.extent, 2, lang)}{percentUnit}. {copy.action}
            </p>
            <div class="rows" role="group" aria-label={copy[metric]}>
              <div class="columns top note" aria-hidden="true">
                <span>{copy.region} · {unit}</span>
                <span>{t(lang, 'sides').capitalized.left}</span><span>
                  {t(lang, 'sides').capitalized.right}
                </span><span>{copy.delta}</span><span>
                  {copy.index} %
                </span>
              </div>
              {#each rows.slice(0, limit) as row (row.left.id)}
                {@const detail = active === row.left.id}
                {@const width = result.extent ? (Math.abs(row.index) * 50) / result.extent : 0}
                <div class="entry" class:detail>
                  <button
                    type="button"
                    class="columns pair"
                    aria-expanded={detail}
                    onclick={(e) => void toggle(row, e.currentTarget)}
                    aria-label={row.name +
                      ', ' +
                      sides.left +
                      ' ' +
                      quantity(row.a) +
                      ' ' +
                      unit +
                      ', ' +
                      sides.right +
                      ' ' +
                      quantity(row.b) +
                      ' ' +
                      unit +
                      ', ' +
                      copy.delta +
                      ' ' +
                      quantity(row.delta, true) +
                      ' ' +
                      unit +
                      ', ' +
                      copy.index +
                      ' ' +
                      percentage(row.index)}
                  >
                    <span class="name">
                      <span aria-hidden="true">{detail ? '−' : '+'}</span>
                      {row.name}
                    </span>
                    <span>{quantity(row.a)}</span>
                    <span>{quantity(row.b)}</span>
                    <span>{quantity(row.delta, true)}</span>
                    <span class="relative">
                      <span class="track" aria-hidden="true">
                        <span
                          style:width={width + '%'}
                          style:left={(row.index > 0 ? 50 : 50 - width) + '%'}
                        ></span>
                      </span>
                      <strong>{percentage(row.index)}</strong>
                    </span>
                  </button>
                  {#if detail}
                    <div class="pair-detail">
                      {#each [row.left, row.right] as r, j (r.id)}
                        <div>
                          <button type="button" onclick={() => void locate(r.id)}>
                            {copy.open} · {sides[r.hemisphere]} ›
                          </button>
                          <p class="note">{r.id}</p>
                          <p class="note">{r.source_name}</p>
                          {#if r.source_atlas}<p class="note">
                              {copy.source} · {names[r.source_atlas]}
                            </p>{/if}
                          {#if row.sd}<p class="note">
                              {copy.sd} · {decimal(row.sd[j], 3, lang)} mm
                            </p>{/if}
                        </div>
                      {/each}
                    </div>
                  {/if}
                </div>
              {/each}
              {#if limit < rows.length}
                <button type="button" onclick={() => (limit += 40)}>
                  {copy.more} +{Math.min(40, rows.length - limit)} · {limit}/{rows.length}
                </button>
              {/if}
            </div>
          {:else if whole}
            <p role="status">{copy.noMatches}</p>
          {/if}
        {:else if readings?.status === 'error'}
          {@const changed = codeOf(readings.error) === 'asset-updated'}
          <p role="alert">
            {changed ? t(lang, 'errors').updated : t(lang, 'inspector').thicknessFailed}
          </p>
          <button
            type="button"
            onclick={() =>
              changed ? reloadWithoutStoredModels() : thickness?.load({ retry: true })}
          >
            {changed ? t(lang, 'errors').reload : t(lang, 'viewport').retry}
          </button>
        {:else}<p role="status">{t(lang, 'inspector').thicknessLoading}</p>{/if}
      </div>
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .bilateral :global(.dialog) {
      width: min(880px, calc(100vw - var(--space-8)));
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    h2,
    p,
    ul {
      margin: 0;
    }
    strong {
      font-weight: 600;
    }
    .intro {
      margin-block: var(--space-3);
    }
    .note,
    .settings label,
    .settings :global(.search-label),
    .tools label {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    p.note {
      margin-block: var(--space-1);
    }
    .settings,
    .pair-detail {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-2) var(--space-3);
    }
    .settings {
      grid-template-columns: 1fr 1fr 1.25fr 1.4fr;
      align-items: end;
    }
    .settings > div {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-1);
      min-width: 0;
    }
    .settings :global(select) {
      min-width: 0;
      width: 100%;
    }
    .settings :global(.search-label) {
      margin: 0;
    }
    .tools {
      margin-block: var(--space-2);
      border-block: 1px solid var(--border-subtle);
    }
    .tools label {
      display: block;
      margin-block: var(--space-2) var(--space-1);
    }
    textarea {
      width: 100%;
      resize: vertical;
      padding: var(--space-2);
      color: var(--text-primary);
      background: var(--surface-base);
      border: 1px solid var(--border-control);
      border-radius: var(--radius-control);
      font: inherit;
    }
    button {
      min-height: var(--control-height);
      font: inherit;
      background: none;
      cursor: pointer;
      color: var(--accent);
      border: 0;
      padding: 0;
      text-align: start;
    }
    button:disabled {
      color: var(--text-tertiary);
      cursor: default;
    }
    .toolbar,
    .links {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-1) var(--space-3);
      flex-wrap: wrap;
    }
    .links {
      justify-content: start;
    }
    .sources {
      display: grid;
      gap: var(--space-1);
      margin-bottom: var(--space-2);
    }
    .excluded {
      padding-left: var(--space-4);
      margin-block: var(--space-2);
    }
    .columns {
      display: grid;
      align-items: center;
      grid-template-columns: minmax(0, 1fr) repeat(2, 5.75em) 7.75em minmax(11em, 1fr);
      gap: var(--space-2);
      width: 100%;
      text-align: end;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      padding: var(--space-2);
    }
    .columns > span:first-child {
      text-align: start;
    }
    .pair {
      color: var(--text-primary);
      min-height: 40px;
    }
    .name {
      display: grid;
      grid-template-columns: 1em minmax(0, 1fr);
      gap: var(--space-1);
      color: var(--accent);
      font-weight: 500;
    }
    .name > span {
      text-align: center;
    }
    .top {
      position: sticky;
      top: calc(var(--header-height) - var(--dialog-top));
      background: var(--surface-base);
      z-index: 1;
      box-shadow: 0 1px var(--border-subtle);
    }
    .entry {
      border-top: 1px solid var(--border-subtle);
      scroll-margin-block-start: 62px;
    }
    .detail {
      background: var(--surface-tonal);
      border-radius: var(--radius-control);
    }
    .relative {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 5.4em;
      align-items: center;
      gap: var(--space-1);
    }
    .track {
      position: relative;
      height: 12px;
      display: block;
      background: var(--surface-navigation);
    }
    .track > span {
      position: absolute;
      top: 2px;
      bottom: 2px;
      background: var(--accent);
    }
    .track::after {
      position: absolute;
      content: '';
      top: 0;
      bottom: 0;
      left: 50%;
      border-left: 1px solid var(--text-tertiary);
    }
    .pair-detail {
      padding: 0 var(--space-3) var(--space-2);
    }
    .pair-detail button {
      font-weight: 500;
    }
    @media (hover: hover) and (pointer: fine) {
      button:not(:disabled):hover {
        text-decoration: underline;
      }
      .pair:hover {
        background: var(--surface-tonal);
      }
      .pair:hover .name {
        text-decoration: underline;
      }
      .pair:not(:disabled):hover {
        text-decoration: none;
      }
    }
    @media (max-width: 810px) {
      .bilateral :global(.dialog) {
        width: 100vw;
      }
      .settings {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      button,
      .pair {
        min-height: 44px;
      }
      .columns {
        grid-template-columns: minmax(0, 1fr) repeat(2, 5.5em) 6em 10em;
        gap: var(--space-1);
      }
    }
    @media (max-width: 625px) {
      .columns {
        grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(5em, 1.2fr);
        padding-inline: var(--space-1);
        text-align: start;
      }
      .columns > span:first-child {
        grid-column: 1/-1;
      }
      .relative {
        display: flex;
        flex-direction: column;
        align-items: end;
        gap: 0;
      }
      .track {
        width: 100%;
        height: 10px;
      }
      .top > span:last-child {
        text-align: end;
      }
      .pair-detail {
        padding-inline: var(--space-2);
      }
      .entry {
        scroll-margin-block-start: 80px;
      }
    }
    .missing {
      max-height: 7rem;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
  }
  @layer a11y {
    @media (forced-colors: active) {
      .track > span {
        background: Highlight;
        forced-color-adjust: none;
      }
    }
  }
</style>
