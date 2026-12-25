<!--
  Cell densities by cortical layer in BigBrain, where the region is a Julich-Brain area with cell
  counts: the cells per (0.1 mm)³ in each layer and the number of patches. The file is downloaded when
  a Julich-Brain area is first shown; an area without counts has no section.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { Language, Region } from '../../lib/types/index.ts';
  import { cellsOf, LAYERS } from '../../lib/core/catalog/cortical-layers.ts';
  import { decimal } from '../../lib/core/format.ts';
  import * as words from '../../lib/core/i18n/areas/layers.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { CorticalLayersStore } from '../../lib/state/cortical-layers.svelte.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';

  let {
    region,
    lang,
    layers,
  }: {
    region: Region | null;
    lang: Language;
    /** The anatomy's published densities; null where it publishes none. */
    layers: CorticalLayersStore | null;
  } = $props();

  let open = $state(false);

  const copy = $derived(lang === 'fr' ? words.fr : words.en);
  const area = $derived(region?.kind === 'cortex' && region.atlas === 'julich');
  // Read nothing of the store here: the download's own state must not run this again.
  $effect(() => {
    const store = layers;
    if (area && store) untrack(() => store.load());
  });
  const cells = $derived(region ? cellsOf(layers?.data ?? null, region.id) : null);
  const failed = $derived(area && layers?.state.status === 'error');
</script>

{#if cells || failed}
  <div class="evidence-section">
    <Disclosure variant="section" summary={copy.heading} bind:open>
      {#if cells}
        <table class="layers-table" data-cortical-layers>
          <caption class="visually-hidden">{copy.tableCaption}</caption>
          <thead>
            <tr>
              <th scope="col">{copy.columns.layer}</th>
              <th scope="col">{copy.columns.cells}</th>
            </tr>
          </thead>
          <tbody>
            {#each LAYERS as layer, index (layer)}
              <tr>
                <th scope="row">{layer}</th>
                <td>
                  {decimal(cells.mean[index], 1, lang)} ± {decimal(cells.sd[index], 1, lang)}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
        <p class="detail-note">{copy.patches(cells.patches, cells.area)}</p>
        <p class="detail-note">{copy.note}</p>
        <div class="stimulation-sources">
          <a href={cells.doi} target="_blank" rel="noopener noreferrer">
            {copy.cellData}<span class="visually-hidden">
              {` ${t(lang, 'link').newTab}`}
            </span>{@render iconGraphic('external-link')}
          </a>
        </div>
      {:else}
        <p class="detail-note">{copy.failed}</p>
        <button type="button" class="layers-retry" onclick={() => layers!.retry()}>
          {copy.retry}
        </button>
      {/if}
    </Disclosure>
  </div>
{/if}

<style>
  @layer features {
    .layers-table {
      width: 100%;
      margin-top: var(--space-2);
      border-collapse: collapse;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
    }
    .layers-table th,
    .layers-table td {
      padding: 0 0 0 var(--space-3);
      border-bottom: 1px solid var(--border-subtle);
      color: var(--text-primary);
      font-weight: 400;
      text-align: right;
    }
    .layers-table th:first-child {
      padding-left: 0;
      text-align: left;
    }
    .layers-table thead th {
      color: var(--text-secondary);
      font-weight: 600;
      vertical-align: bottom;
    }
    /* The tonal command of the sheet, as connectivity's Paint. */
    .layers-retry {
      min-height: var(--control-height);
      margin-top: var(--space-3);
      padding: var(--space-1) var(--space-3);
      border: 1px solid transparent;
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
      color: var(--accent);
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
      cursor: pointer;
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        transform var(--press-transition) var(--ease-ui);
    }
    .layers-retry:active:not(:focus-visible) {
      transform: scale(var(--press-scale));
    }
    @media (hover: hover) and (pointer: fine) {
      .layers-retry:hover {
        background: var(--surface-tonal-hover);
        color: var(--accent-hover);
      }
    }
    @media (pointer: coarse) {
      .layers-retry {
        min-height: 44px;
      }
    }
  }
</style>
