<script lang="ts">
  import { tick } from 'svelte';
  import type { Language, Manifest, Region } from '../../lib/types/index.ts';
  import { LAYERS, type CorticalLayers } from '../../lib/core/catalog/cortical-layers.ts';
  import {
    BIGBRAIN_TERMS,
    PROFILE_LIMIT,
    atDepth,
    differencePoints,
    filterProfiles,
    initialContrast,
    layerProfiles,
    patchSamples,
    profilesCsv,
    toggleProfile,
  } from '../../lib/core/catalog/layer-profiles.ts';
  import { decimal, withUnit } from '../../lib/core/format.ts';
  import { t, atlasSwitchLabel } from '../../lib/core/i18n/index.ts';
  import * as words from '../../lib/core/i18n/areas/layer-profiles.ts';
  import ChoiceGroup from '../../lib/ui/ChoiceGroup.svelte';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import RangeField from '../../lib/ui/RangeField.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import { downloadText } from '../../lib/ui/download.ts';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';

  let {
    open = $bindable(false),
    instant = $bindable(false),
    manifest,
    region,
    data,
    lang,
    onregion,
  }: {
    open?: boolean;
    instant?: boolean;
    manifest: Manifest;
    region: Region;
    data: CorticalLayers;
    lang: Language;
    onregion: (id: string) => void;
  } = $props();

  const uid = $props.id();
  const copy = $derived(lang === 'fr' ? words.fr : words.en);
  const labels = $derived(t(lang, 'layers'));
  const sides = $derived(t(lang, 'sides'));
  const atlas = $derived(manifest.atlases.find((a) => a.id === region.atlas)!);
  const atlasName = $derived(atlasSwitchLabel(atlas.id, lang));
  const choices = LAYERS.map((layer) => ({ label: layer, value: layer }));
  let layer = $state<(typeof LAYERS)[number]>('IV');
  const index = $derived(LAYERS.indexOf(layer));
  const profiles = $derived(layerProfiles(data, manifest, atlas.id, lang));
  const byId = $derived(new Map(profiles.map((p) => [p.id, p])));
  const reference = $derived(byId.get(region.id)!);
  const initial = $derived(initialContrast(profiles, reference));
  let picked = $state.raw<readonly string[] | null>(null);
  const ids = $derived(picked ?? (initial ? [reference.id, initial.id] : [reference.id]));
  const selection = $derived(ids.map((id) => byId.get(id)!));
  const samples = $derived(patchSamples(selection));
  let depth = $state(500);
  let picking = $state(false);
  let title: HTMLHeadingElement;
  let query = $state('');
  let side = $state('');
  let order = $state('down');
  let cellsOnly = $state(false);
  const available = $derived(profiles.some((p) => p.cells));
  const matches = $derived(
    filterProfiles(profiles, lang, index, query, side, cellsOnly, order === 'up'),
  );
  const pageSize = 8;
  // A fresh result set, including a change in sort direction, starts on its first page.
  let offset = $state(0);
  function resetPage<T>(next: T) {
    offset = 0;
    return next;
  }
  const percent = (n: number) => withUnit(decimal(n / 10, 1, lang), '%', lang);
  const position = $derived(percent(depth));
  const pointLabel = $derived(
    selection.map((p) => p.name + ' · ' + atDepth(p.bands, depth).layer).join(' / '),
  );

  async function showPicker(value: boolean) {
    picking = value;
    await tick();
    title.focus();
  }
  async function remove(id: string) {
    picked = toggleProfile(ids, id);
    await tick();
    title.focus();
  }
  function inspect(id: string) {
    open = false;
    onregion(id);
  }
  function download() {
    downloadText(
      profilesCsv(data, atlas.citation, selection, depth),
      'planum-bigbrain-' + atlas.id + '.csv',
      'text/csv;charset=utf-8',
    );
  }
</script>

<div class="profiles">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}
      <h2 {id} tabindex="-1" bind:this={title}>
        {picking ? copy.choose : labels.compare} · {atlasName}
      </h2>
    {/snippet}
    {#if open}
      <div class="toolbar">
        <button type="button" class="tonal" onclick={() => void showPicker(!picking)}>
          {picking ? copy.plot : copy.choose} · {copy.number(ids.length, PROFILE_LIMIT)}
        </button>
        {#if !picking}<button type="button" onclick={download}>{copy.csv}</button>{/if}
      </div>
      <p class="note">{copy.context}</p>
      <div class="layer">
        <span>{copy.layer}</span>
        <ChoiceGroup
          label={copy.layer}
          options={choices}
          bind:value={() => layer, (v) => (layer = resetPage(v))}
        />
      </div>
      {#if picking}
        <div class="filters">
          <div>
            <SearchField
              {query}
              label={copy.search}
              clearLabel={copy.clear}
              showShortcut={false}
              controls={uid + '-list'}
              onquery={(v) => (query = resetPage(v))}
            />
          </div>
          <div>
            <label for={uid + '-side'}>{copy.side}</label>
            <Select
              id={uid + '-side'}
              bind:value={() => side, (v) => (side = resetPage(v))}
              options={[
                { value: '', label: copy.both },
                { value: 'left', label: sides.capitalized.left },
                { value: 'right', label: sides.capitalized.right },
              ]}
            />
          </div>
          <div>
            <label for={uid + '-order'}>{copy.order}</label>
            <Select
              id={uid + '-order'}
              bind:value={() => order, (v) => (order = resetPage(v))}
              options={[
                { value: 'down', label: copy.high },
                { value: 'up', label: copy.low },
              ]}
            />
          </div>
        </div>
        {#if available}
          <label class="check">
            <input
              type="checkbox"
              bind:checked={() => cellsOnly, (v) => (cellsOnly = resetPage(v))}
            />{copy.patchesOnly}
          </label>
        {/if}
        <div class="selection">
          <span>{copy.selected} · {reference.name}</span>
          {#each selection.slice(1) as p (p.id)}
            <button
              type="button"
              class="remove"
              aria-label={copy.remove(p.name)}
              onclick={() => void remove(p.id)}
            >
              {p.name} ×
            </button>
          {/each}
        </div>
        <div role="status">
          <p class="note">
            {copy.matched(matches.length, profiles.length)}{ids.length === PROFILE_LIMIT
              ? ' · ' + copy.limit
              : ''}
          </p>
        </div>
        <div id={uid + '-list'} class="list">
          {#each matches.slice(offset, offset + pageSize) as p (p.id)}
            {@const active = ids.includes(p.id)}
            <button
              type="button"
              class="result"
              aria-pressed={active}
              disabled={p.id === reference.id || (!active && ids.length === PROFILE_LIMIT)}
              onclick={() => (picked = toggleProfile(ids, p.id))}
            >
              <span>{p.name}</span>
              <span>{layer} · {percent(p.bands[index]!.width)}</span>
              <span>
                {p.id === reference.id
                  ? copy.reference
                  : active
                    ? '✓ ' + copy.selected
                    : '+ ' + copy.add}
              </span>
            </button>
          {:else}
            <p class="note">{copy.empty}</p>
          {/each}
        </div>
        {#if matches.length > pageSize}
          <div class="toolbar">
            <button type="button" disabled={offset === 0} onclick={() => (offset -= pageSize)}>
              ‹ {copy.previous}
            </button>
            <span>{offset + 1}–{Math.min(offset + pageSize, matches.length)}</span>
            <button
              type="button"
              disabled={offset + pageSize >= matches.length}
              onclick={() => (offset += pageSize)}
            >
              {copy.next} ›
            </button>
          </div>
        {/if}
      {:else}
        <div class="cursor">
          <RangeField
            label={copy.depth}
            value={depth}
            min={0}
            max={1000}
            format={percent}
            oninput={(n) => (depth = n)}
          />
          <span class="visually-hidden" role="status">{position} · {pointLabel}</span>
        </div>
        <p class="note">{copy.key}</p>
        <div class="axis">
          <span>{copy.pia} · {withUnit(0, '%', lang)}</span><span>
            {withUnit(100, '%', lang)} · {copy.white}
          </span>
        </div>
        {#each selection as p, i (p.id)}
          {@const band = p.bands[index]!}
          {@const here = atDepth(p.bands, depth)}
          <section>
            <div class="row">
              <button
                class="name"
                type="button"
                aria-label={copy.open(p.name)}
                onclick={() => inspect(p.id)}
              >
                {p.name} ›
              </button>
              <strong>{layer} · {percent(band.width)}</strong>
              {#if i === 0}
                <span class="note">{copy.reference}</span>
              {:else}
                <span class="delta" title={copy.difference}>
                  {decimal(differencePoints(p, reference, index), 1, lang, { signed: true })}
                  {lang === 'fr' ? 'pt' : 'pp'}
                </span>
                <button
                  class="cross"
                  type="button"
                  aria-label={copy.remove(p.name)}
                  onclick={() => void remove(p.id)}
                >
                  ×
                </button>
              {/if}
            </div>
            <div class="bar" aria-hidden="true">
              {#each p.bands as b (b.layer)}
                <span class:chosen={b.layer === layer} style:width={b.width / 10 + '%'}>
                  {b.layer}
                </span>
              {/each}
              <i style:left={depth / 10 + '%'}></i>
            </div>
            <div class="readings">
              <span>{copy.depthRange(layer, percent(band.start), percent(band.end))}</span>
              <strong>{copy.cursor(position, here.layer)}</strong>
            </div>
          </section>
        {/each}
        {#if selection.length > 1}<p class="note">{copy.difference}.</p>{/if}
        {#if picked === null && initial}<p class="note">{copy.suggestion}</p>{/if}
        {#if samples.length}
          <h3>{copy.cells} · {labels.columns.layer} {layer}</h3>
          <p class="note">{copy.cellNote}</p>
          {#each samples as { dataset, names } (dataset.key)}
            <div class="sample">
              <div>
                <span>{names.join(' / ')}</span>
                <div class="links">
                  <ExternalLink href={dataset.doi} {lang}>{dataset.key}</ExternalLink>
                  <span>{copy.patches(dataset.patches)}</span>
                </div>
              </div>
              <strong>
                {decimal(dataset.mean[index], 1, lang)} ± {decimal(dataset.sd[index], 1, lang)}
              </strong>
            </div>
          {/each}
          {#if selection.some((p) => !p.cells)}<p class="note">{copy.missing}</p>{/if}
        {/if}
      {/if}
      <div class="sources">
        <div class="links">
          <ExternalLink href={data.source.paper} {lang}>{labels.paper}</ExternalLink>
          <ExternalLink href={data.source.collection} {lang}>{labels.collection}</ExternalLink>
          <ExternalLink href={atlas.citation} {lang}>{atlasName}</ExternalLink>
        </div>
        <Disclosure summary={copy.sources}>
          <p>{copy.method}</p>
          <p>{copy.basis}</p>
          {#if samples.length}<p>{copy.counts}</p>{/if}
          <div class="links">
            <MethodsLink page="layers" {lang} />
            <ExternalLink href={BIGBRAIN_TERMS} {lang}>{copy.licence}</ExternalLink>
          </div>
        </Disclosure>
      </div>
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .profiles :global(.dialog) {
      width: min(780px, calc(100vw - var(--space-8)));
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      overflow-wrap: anywhere;
      font-variant-numeric: tabular-nums;
    }
    p,
    h2,
    h3 {
      margin: 0;
    }
    h3 {
      margin-top: var(--space-4);
      font-size: var(--text-ui);
      font-weight: 600;
    }
    .note,
    .links,
    .readings,
    .selection,
    .axis,
    .sources {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .toolbar {
      margin-top: var(--space-3);
    }
    p + p,
    .sources p,
    .note,
    .cursor,
    .layer {
      margin-top: var(--space-2);
    }
    .note:is(span) {
      margin-top: 0;
    }
    .toolbar,
    .row,
    .links,
    .axis,
    .readings,
    .selection,
    .layer,
    .sample {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
      align-items: center;
      justify-content: space-between;
    }
    .links,
    .selection {
      justify-content: flex-start;
    }
    button {
      min-height: var(--control-height);
      padding: 0;
      border: 0;
      background: none;
      color: var(--accent);
      font: inherit;
      cursor: pointer;
      text-align: left;
      overflow-wrap: anywhere;
    }
    button:disabled {
      color: var(--text-secondary);
      cursor: default;
    }
    .tonal,
    .remove {
      padding: var(--space-1) var(--space-2);
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
    }
    .check {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: var(--control-height);
    }
    .check input {
      accent-color: var(--accent);
    }
    .filters {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 0.6fr) minmax(0, 0.8fr);
      gap: var(--space-2) var(--space-3);
      align-items: end;
      margin-block: var(--space-3);
    }
    .filters label,
    .layer > span {
      display: block;
      font-size: var(--text-ui);
      color: var(--text-secondary);
      font-weight: 500;
    }
    .filters label {
      margin-bottom: var(--space-2);
    }
    .filters :global(select) {
      width: 100%;
      min-width: 0;
    }
    .selection {
      margin-block: var(--space-2);
    }
    .list {
      margin-block: var(--space-2);
    }
    .result {
      display: grid;
      gap: var(--space-2);
      grid-template-columns: minmax(0, 1fr) auto 6.5em;
      width: 100%;
      align-items: center;
      min-height: 40px;
      border-top: 1px solid var(--border-subtle);
    }
    .result span:last-child {
      text-align: right;
      font-size: var(--text-caption);
    }
    .result span:nth-child(2) {
      color: var(--text-secondary);
    }
    .result[aria-pressed='true'] {
      background: var(--surface-tonal);
    }
    .layer :global([role='radio']) {
      flex: 1;
      padding-inline: var(--space-2);
    }
    .axis {
      margin-top: var(--space-3);
    }
    .row {
      justify-content: flex-start;
    }
    .name {
      flex: 1;
      font-weight: 500;
    }
    .cross {
      font-size: 1.2em;
      min-width: var(--control-height);
      text-align: center;
    }
    .delta {
      min-width: 4.5em;
      text-align: right;
    }
    .bar {
      height: 26px;
      display: flex;
      position: relative;
    }
    .bar span {
      display: grid;
      place-items: center;
      overflow: hidden;
      color: var(--text-primary);
      background: var(--surface-pressed);
      font-size: var(--text-caption);
    }
    .bar span:nth-child(even) {
      background: var(--surface-tonal);
    }
    .bar span + span {
      box-shadow: inset 1px 0 var(--border-control);
    }
    .bar .chosen:nth-child(n) {
      background: var(--accent);
      color: var(--surface-base);
      font-weight: 600;
    }
    .bar i {
      position: absolute;
      top: -2px;
      bottom: -2px;
      width: 2px;
      background: var(--text-primary);
      box-shadow: 0 0 0 1px var(--surface-base);
      transform: translateX(-50%);
    }
    .readings {
      margin-top: var(--space-1);
    }
    .readings strong {
      color: var(--text-primary);
    }
    .sample,
    section {
      padding-block: var(--space-1) var(--space-2);
      border-bottom: 1px solid var(--border-subtle);
    }
    .sample {
      margin-top: var(--space-2);
    }
    .sample strong {
      white-space: nowrap;
    }
    .sample > div {
      flex: 1 1 15em;
    }
    .sources,
    .sources .links {
      margin-top: var(--space-3);
    }
    .links :global(a) {
      color: var(--accent);
    }
    @media (hover: hover) and (pointer: fine) {
      button:not(:disabled):hover {
        text-decoration: underline;
        text-underline-offset: 3px;
      }
      .result:not(:disabled):hover,
      .tonal:hover,
      .remove:hover {
        background: var(--surface-tonal-hover);
      }
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .profiles :global(.dialog) {
        width: 100vw;
      }
    }
    @media (max-width: 570px) {
      .layer :global([role='radiogroup']) {
        width: 100%;
      }
      .filters {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
      }
      .filters > div:first-child {
        grid-column: 1 / -1;
      }
      .row {
        gap: var(--space-1) var(--space-2);
      }
      .result {
        grid-template-columns: minmax(0, 1fr) auto;
        padding-block: var(--space-1);
      }
      .result span:first-child {
        grid-row: span 2;
      }
      .result span:nth-child(2) {
        text-align: right;
      }
      .readings {
        gap: 0 var(--space-1);
      }
    }
    @media (pointer: coarse) {
      button,
      .check {
        min-height: 44px;
      }
    }
  }
  @layer a11y {
    @media (forced-colors: active) {
      .bar span {
        outline: 1px solid CanvasText;
      }
      .bar .chosen:nth-child(n) {
        forced-color-adjust: none;
        background: Highlight;
        color: HighlightText;
      }
      .bar i {
        forced-color-adjust: none;
        background: CanvasText;
        box-shadow: 0 0 0 1px Canvas;
      }
      .result[aria-pressed='true'] {
        outline: 1px solid Highlight;
      }
    }
  }
</style>
