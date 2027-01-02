<!--
  The Statistics sheet of the reader's scan, opened from the Subject list while it is the subject:
  how the fit ran, then the measurements, FreeSurfer's global volumes first and its quality measures
  last (with the labels and surfaces as files, and a subject folder's CSV of every one: a T1's are
  estimates). A registration past the test scans' checks is said first.
  Native modal Dialog, as the provenance sheet.
-->
<script lang="ts">
  import type { Language, Region } from '../../lib/types/index.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import {
    statisticsCopy,
    statisticsSheet,
    type StatisticsTable,
  } from '../../lib/core/panels/statistics.ts';
  import {
    statisticsCsv,
    statisticsCsvName,
    type ScanStatistics,
  } from '../../lib/core/user-scan/statistics.ts';
  import { announce } from '../../lib/ui/announcer.svelte.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';
  import { localFiles } from '../../lib/core/assets/local-anatomy.ts';
  import { writeArchive } from '../../lib/core/user-scan/write-archive.ts';
  import { downloadBytes, downloadText } from '../../lib/ui/download.ts';

  interface Props {
    open?: boolean;
    instant?: boolean;
    lang: Language;
    regions: readonly Region[];
    statistics: ScanStatistics;
    /** The archive the scan was read back from, if it was. */
    archive?: string | null;
    /** The atlas on screen, whose regions the sheet lists. */
    atlas: string;
    /** Takes focus on close when the opener is hidden: the data summary that shows it again. */
    fallbackFocus: () => HTMLElement | null;
  }

  let {
    open = $bindable(false),
    instant = $bindable(false),
    lang,
    regions,
    statistics,
    archive = null,
    atlas,
    fallbackFocus,
  }: Props = $props();

  const copy = $derived(statisticsCopy(lang));
  const sheet = $derived(statisticsSheet({ regions, statistics, atlas, lang }));
  const uid = $props.id();
  // A FreeSurfer term under a name (EstimatedTotalIntraCranialVol) wraps between its words.
  const words = (term: string) => term.split(/(?<=[a-z])(?=[A-Z])/);

  function save() {
    downloadText(
      statisticsCsv(regions, statistics),
      statisticsCsvName(statistics.input.file),
      'text/csv;charset=utf-8',
    );
    announce(copy.csvDownloaded);
  }

  // A subject folder's figures are measured from its files; a T1's are estimates.
  const subject = $derived(statistics.cortex === 'subject');
  // A cortex with surfaces: fitted, or a subject folder's own.
  const surfaces = $derived(statistics.cortex === 'fitted' || subject);
  let exporting = $state(false);
  let failedExport = $state.raw<ScanStatistics | null>(null);

  async function saveFiles() {
    const source = statistics;
    failedExport = null;
    exporting = true;
    try {
      const files = localFiles();
      if (!files) throw new Error('No scan is open.');
      const { name, bytes } = await writeArchive(files, new Date());
      downloadBytes(bytes, name, 'application/zip');
      announce(copy.filesDownloaded);
    } catch (error) {
      console.error(error);
      failedExport = source;
    } finally {
      exporting = false;
    }
  }
</script>

{#snippet table(shown: StatisticsTable, caption: string)}
  <table class="statistics-table">
    <caption class="visually-hidden">{caption}</caption>
    <thead>
      <tr>
        {#each shown.columns as column}<th scope="col">{column}</th>{/each}
      </tr>
    </thead>
    <tbody>
      {#each shown.rows as row}
        <tr>
          {#each row as cell, index}
            {#if index === 0}
              <th scope="row">
                {cell.text}
                {#if cell.note}<span class="statistics-range">
                    {#each words(cell.note) as word, n}{#if n}<wbr />{/if}{word}{/each}
                  </span>{/if}
              </th>
            {:else}
              <td>
                {cell.text}
                {#if cell.note}<span class="statistics-range">{cell.note}</span>{/if}
              </td>
            {/if}
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
{/snippet}

<Dialog
  bind:open
  bind:instant
  {fallbackFocus}
  isolateKeys
  variant="wide"
  closeLabel={t(lang, 'footer').close}
>
  {#snippet heading(id)}
    <!-- svelte-ignore a11y_autofocus -->
    <h2 {id} class="statistics-title" tabindex="-1" autofocus>{copy.title}</h2>
  {/snippet}
  <div class="statistics-intro">
    <p class="statistics-lead">{copy.lead(subject)}</p>
    <MethodsLink page="scan" {lang} />
  </div>
  {#if archive}
    <p class="statistics-note">{copy.readBack(archive)}</p>
  {/if}
  {#if sheet.outsideTested}
    <p class="statistics-warning">{copy.outsideTested}</p>
  {/if}
  {#each sheet.cautions as caution}
    <p class="statistics-warning">{caution}</p>
  {/each}

  <section aria-labelledby="{uid}-fit">
    <h3 id="{uid}-fit" class="statistics-heading">{subject ? copy.source : copy.processing}</h3>
    <dl class="statistics-facts">
      <dt>{copy.file}</dt>
      <dd class="statistics-file">{sheet.file}</dd>
      {#if sheet.software}
        <dt>{copy.software}</dt>
        <dd>{sheet.software}</dd>
      {/if}
      <dt>{copy.input}</dt>
      <dd>{sheet.input}</dd>
      <dt>{copy.cortex}</dt>
      <dd>{sheet.cortex.text}</dd>
      {#if sheet.lesion}
        <dt>{copy.lesion}</dt>
        <dd class="statistics-file">{sheet.lesion}</dd>
      {/if}
      {#each sheet.times as { label, value }}
        <dt>{label}</dt>
        <dd>{value}</dd>
      {/each}
    </dl>
    {#if sheet.registration}
      <h4 class="statistics-subheading">{copy.registration}</h4>
      {@render table(sheet.registration, copy.registration)}
    {/if}
  </section>

  <section aria-labelledby="{uid}-measurements">
    <h3 id="{uid}-measurements" class="statistics-heading">{copy.measurements}</h3>
    {#if sheet.volumes}
      <h4 class="statistics-subheading">{copy.volumes}</h4>
      {@render table(sheet.volumes, copy.volumes)}
      <p class="statistics-note statistics-after">
        {copy.volumesNote(
          statistics.cortex === 'subject' ||
            // Around a lesion the volumes are counted on the labels alone (scan.ts).
            (statistics.cortex === 'fitted' && !statistics.lesion)
            ? statistics.cortex
            : 'labels',
        )}
      </p>
    {/if}
    {#if sheet.surfaces}
      <h4 class="statistics-subheading">{copy.surfaces}</h4>
      {@render table(sheet.surfaces, copy.surfaces)}
    {/if}
    <h4 class="statistics-subheading">{copy.structures}</h4>
    {@render table(sheet.structures, copy.structures)}
    {#if sheet.midline}
      <h4 class="statistics-subheading">{copy.midline}</h4>
      {@render table(sheet.midline, copy.midline)}
    {/if}
    <p class="statistics-note statistics-after">{sheet.structuresNote}</p>
    {#each sheet.subregions as family}
      <h4 class="statistics-subheading">{family.title}</h4>
      {#if family.structures}{@render table(family.structures, family.title)}{/if}
      {#if family.midline}{@render table(family.midline, family.title)}{/if}
    {/each}
    {#if sheet.regions}
      <details class="statistics-regions">
        <summary>{sheet.regions.title}</summary>
        <div class="statistics-scroll">
          {@render table(sheet.regions.table, sheet.regions.title)}
        </div>
      </details>
    {/if}
    <h4 class="statistics-subheading">{copy.quality}</h4>
    {#if sheet.quality.table}
      {@render table(sheet.quality.table, copy.quality)}
    {/if}
    {#if sheet.quality.snr}
      <dl class="statistics-facts statistics-after">
        <dt>
          {copy.qualityNames.snr}<span class="statistics-range">wm-anat-snr</span>
        </dt>
        <dd>{sheet.quality.snr}</dd>
      </dl>
    {/if}
    {#each sheet.quality.absent as reason}
      <p class="statistics-note statistics-after">{reason}</p>
    {/each}
    {#if sheet.quality.note}
      <p class="statistics-note statistics-after">{sheet.quality.note}</p>
    {/if}
    <div class="statistics-actions">
      {#if subject}
        <button type="button" onclick={save}>{copy.downloadCsv}</button>
      {/if}
      <button type="button" disabled={exporting} aria-busy={exporting} onclick={saveFiles}>
        {exporting ? copy.preparingFiles : copy.downloadFiles(surfaces)}
      </button>
    </div>
    {#if failedExport === statistics}
      <p class="statistics-warning statistics-after" role="alert">{copy.filesFailed}</p>
    {/if}
    <p class="statistics-note">{copy.filesNote(surfaces)}</p>
  </section>
</Dialog>

<style>
  @layer features {
    .statistics-title {
      margin: 0;
    }
    .statistics-intro {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: var(--space-1) var(--space-3);
      padding: var(--space-3) 0;
      border-bottom: 1px solid var(--border-subtle);
      margin-bottom: var(--space-3);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .statistics-lead {
      margin: 0;
    }
    .statistics-note {
      margin: 0 0 var(--space-2);
      overflow-wrap: anywhere;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .statistics-warning {
      margin: 0 0 var(--space-2);
      padding-inline-start: var(--space-2);
      border-inline-start: 2px solid currentColor;
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
    }
    .statistics-heading {
      margin: var(--space-4) 0 var(--space-2);
      font-size: var(--text-title);
      font-weight: 600;
      line-height: var(--lh-ui);
    }
    .statistics-subheading {
      margin: var(--space-3) 0 var(--space-1);
      font-size: var(--text-ui);
      font-weight: 600;
      line-height: var(--lh-ui);
    }
    .statistics-table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-variant-numeric: tabular-nums;
    }
    .statistics-table th,
    .statistics-table td {
      padding: var(--space-1) var(--space-2) var(--space-1) 0;
      border-bottom: 1px solid var(--border-subtle);
      text-align: left;
      vertical-align: top;
    }
    .statistics-table thead th {
      color: var(--text-secondary);
      font-weight: 500;
    }
    .statistics-table tbody th {
      font-weight: 400;
      overflow-wrap: anywhere;
    }
    .statistics-table td {
      text-align: right;
      white-space: nowrap;
    }
    .statistics-table thead th:not(:first-child) {
      text-align: right;
    }
    .statistics-range {
      display: block;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-tertiary);
      /* A note under a value wraps before it crowds the row's name. */
      white-space: normal;
    }
    .statistics-regions {
      margin-top: var(--space-3);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .statistics-regions summary {
      cursor: pointer;
    }
    /* A table wider than the sheet scrolls on its own, each row's name kept in view. */
    .statistics-scroll {
      overflow-x: auto;
    }
    .statistics-scroll th:first-child {
      position: sticky;
      left: 0;
      min-width: 8em;
      background: var(--surface-base);
    }
    .statistics-facts {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      gap: var(--space-1) var(--space-4);
      margin: 0;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-variant-numeric: tabular-nums;
    }
    .statistics-facts dt {
      color: var(--text-secondary);
    }
    .statistics-facts dd {
      margin: 0;
    }
    @media (max-width: 480px) {
      .statistics-facts {
        grid-template-columns: minmax(0, 1fr);
        row-gap: 0;
      }
      .statistics-facts dt:not(:first-child) {
        margin-top: var(--space-2);
      }
    }
    .statistics-file {
      overflow-wrap: anywhere;
    }
    .statistics-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-top: var(--space-3);
    }
    .statistics-actions + .statistics-note,
    .statistics-after {
      margin-top: var(--space-2);
    }
    .statistics-actions button {
      min-height: var(--control-height);
      padding: var(--space-1) var(--space-3);
      border: 1px solid transparent;
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
      cursor: pointer;
    }
    .statistics-actions button:disabled {
      cursor: progress;
      color: var(--text-secondary);
    }
    @media (hover: hover) and (pointer: fine) {
      .statistics-actions button:enabled:hover {
        background: var(--surface-tonal-hover);
      }
    }
    @media (pointer: coarse) {
      .statistics-actions button {
        min-height: 44px;
      }
    }
  }
</style>
