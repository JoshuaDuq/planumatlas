<!--
  Several subject folders measured into one table, in the scan dialog: the queue's figure, each
  folder with its state (the step running, how its cortex was made, or why it was not measured),
  Cancel while it runs, then the table to download and each measured folder to open as the subject. A
  chunk of its own.
-->
<script lang="ts">
  import * as batchWords from '../../lib/core/i18n/areas/scanBatch.ts';
  import * as scanWords from '../../lib/core/i18n/areas/scan.ts';
  import { percent } from '../../lib/core/format.ts';
  import { statisticsCopy } from '../../lib/core/panels/statistics.ts';
  import {
    batchCsv,
    batchCsvName,
    type BatchEntry,
    type BatchState,
  } from '../../lib/core/user-scan/batch.ts';
  import type { Language } from '../../lib/types/index.ts';
  import { announce } from '../../lib/ui/announcer.svelte.ts';
  import { downloadText } from '../../lib/ui/download.ts';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';

  interface Props {
    lang: Language;
    batch: BatchState;
    /** Why a scan was not measured, in `language`: the table's reasons are in English, as its measures are. */
    reason: (error: unknown, language: Language) => string;
    onCancel: () => void;
    /** Processes a measured scan again and opens it as the subject. */
    onOpen: (scan: BatchEntry) => void;
    /** Puts the table away for other files. */
    onBack: () => void;
  }

  let { lang, batch, reason, onCancel, onOpen, onBack }: Props = $props();

  const copy = $derived(lang === 'fr' ? batchWords.fr : batchWords.en);
  const words = $derived(lang === 'fr' ? scanWords.fr : scanWords.en);
  const sheet = $derived(statisticsCopy(lang));
  const total = $derived(batch.scans.length);
  const ended = $derived(
    batch.scans.filter(({ status }) => status === 'measured' || status === 'failed').length,
  );
  const measured = $derived(batch.scans.filter(({ status }) => status === 'measured').length);
  const at = $derived(batch.scans.findIndex(({ status }) => status === 'working'));
  // Said as each scan begins and once the queue ends; the figures, which tick every second, are not.
  const said = $derived(
    batch.running
      ? at < 0
        ? ''
        : copy.begun(at + 1, total, batch.scans[at]!.name)
      : copy.done(measured, total),
  );
  const clock = (value: number) =>
    `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;

  function save() {
    const csv = batchCsv(batch.scans, (error) => reason(error, 'en'));
    if (csv === null) throw new Error('No scan of the batch was measured.');
    downloadText(csv, batchCsvName(total), 'text/csv;charset=utf-8');
    announce(sheet.csvDownloaded);
  }
</script>

<div class="batch-summary" class:complete={!batch.running}>
  <p class:visually-hidden={batch.running} role="status">{said}</p>
  {#if batch.running}
    <p class="batch-lead">{copy.lead}</p>
    <progress aria-label={copy.progress} value={batch.share} max="1"></progress>
    <p class="batch-figure">
      <span class="batch-percent">{percent(batch.share, lang)}</span>
      <span>{copy.ended(ended, total)} · {words.dialog.elapsed(clock(batch.elapsed))}</span>
    </p>
  {:else}
    <span class="batch-note">{words.dialog.elapsed(clock(batch.elapsed))}</span>
  {/if}
</div>
{#if !batch.running && measured}
  <p class="batch-lead">{copy.report}</p>
{/if}

<div class="batch-actions">
  {#if batch.running}
    <p class="batch-note">{copy.continues}</p>
    <button type="button" class="batch-button" onclick={onCancel}>{words.cancel}</button>
  {:else}
    <button type="button" class="batch-button" onclick={onBack}>{words.dialog.dicom.back}</button>
    {#if measured}
      <button type="button" class="batch-button batch-button-primary" onclick={save}>
        {sheet.downloadCsv}
      </button>
    {/if}
  {/if}
</div>

<ol class="batch-list" aria-label={copy.scans}>
  {#each batch.scans as scan, index (index)}
    <li
      class="batch-row"
      data-status={scan.status}
      aria-current={scan.status === 'working' ? 'step' : undefined}
    >
      <span class="batch-mark" data-mark={scan.status} aria-hidden="true">
        {#if scan.status === 'measured'}{@render iconGraphic('check')}{/if}
      </span>
      <span class="batch-text">
        <span class="batch-name">{scan.name}</span>
        <span class="batch-state">
          {#if scan.status === 'working'}
            {words.stages[scan.progress.stage]}
            {percent(scan.share, lang)}
          {:else if scan.status === 'measured'}
            {[copy.measured, scan.software, scan.review && copy.review].filter(Boolean).join(' · ')}
          {:else if scan.status === 'failed'}
            <strong>{copy.failed}.</strong>
            {reason(scan.error, lang)}
          {:else}
            {copy[scan.status]}
          {/if}
        </span>
      </span>
      {#if !batch.running && scan.status === 'measured'}
        <button type="button" class="batch-button batch-open" onclick={() => onOpen(scan)}>
          {copy.open}<span class="visually-hidden"> {scan.name}</span>
        </button>
      {/if}
    </li>
  {/each}
</ol>
{#if !batch.running && measured}<p class="batch-note">{copy.openNote}</p>{/if}

<style>
  @layer features {
    .batch-lead,
    .batch-note {
      margin: 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .batch-lead {
      margin-block: var(--space-2) var(--space-4);
    }
    progress {
      appearance: none;
      display: block;
      width: 100%;
      height: 4px;
      border: 0;
      border-radius: 2px;
      overflow: hidden;
      background: var(--border-subtle);
      color: var(--text-primary);
    }
    progress::-webkit-progress-bar {
      background: var(--border-subtle);
    }
    progress::-webkit-progress-value {
      border-radius: 2px;
      background: var(--text-primary);
      transition: width 1s linear;
    }
    progress::-moz-progress-bar {
      border-radius: 2px;
      background: var(--text-primary);
    }
    .batch-figure {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-4);
      margin: var(--space-2) 0 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      color: var(--text-secondary);
    }
    .batch-summary.complete {
      display: flex;
      padding-top: var(--space-3);
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-2);
      font-variant-numeric: tabular-nums;
    }
    .batch-summary.complete p,
    .batch-percent {
      margin: 0;
      font-size: var(--text-ui);
      font-weight: 600;
      line-height: var(--lh-ui);
      color: var(--text-primary);
    }

    .batch-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: var(--space-2) var(--space-4);
      margin-block: var(--space-4) var(--space-3);
    }
    .batch-actions .batch-note {
      flex: 1 1 16rem;
    }
    .batch-button {
      min-height: var(--control-height);
      padding: var(--space-1) var(--space-3);
      border: 1px solid transparent;
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
      white-space: nowrap;
      cursor: pointer;
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        transform var(--press-transition) var(--ease-ui);
    }
    .batch-button-primary {
      padding-inline: var(--space-4);
      background: var(--primary-fill);
      color: var(--primary-ink);
    }
    .batch-button:active {
      transform: scale(var(--press-scale, 0.97));
    }

    /* One ruled row per scan: its mark, its name with its state under it, and Open once measured. */
    .batch-list {
      margin: 0 0 var(--space-3);
      padding: 0;
      list-style: none;
      border-top: 1px solid var(--border-subtle);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .batch-row {
      display: grid;
      grid-template-columns: 16px minmax(0, 1fr) auto;
      align-items: center;
      column-gap: var(--space-2);
      padding: var(--space-2) 0;
      border-bottom: 1px solid var(--border-subtle);
    }
    .batch-row[data-status='waiting'],
    .batch-row[data-status='cancelled'] {
      color: var(--text-tertiary);
    }
    .batch-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .batch-name {
      overflow-wrap: anywhere;
      font-variant-numeric: tabular-nums;
    }
    .batch-row[data-status='working'] .batch-name {
      font-weight: 600;
    }
    .batch-state {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
      font-variant-numeric: tabular-nums;
    }
    .batch-row[data-status='waiting'] .batch-state,
    .batch-row[data-status='cancelled'] .batch-state {
      color: var(--text-tertiary);
    }
    .batch-state strong {
      font-weight: 600;
      color: var(--danger);
    }
    /* A check for a scan measured, a ring for one to come, a dot for the one running, a bar for one not measured. */
    .batch-mark {
      display: grid;
      place-items: center;
      align-self: start;
      width: 16px;
      height: var(--lh-ui);
    }
    .batch-mark:not([data-mark='measured'])::before {
      content: '';
      width: 6px;
      height: 6px;
      border: 1px solid currentColor;
      border-radius: 50%;
    }
    .batch-mark[data-mark='working']::before {
      background: currentColor;
    }
    .batch-mark[data-mark='failed']::before,
    .batch-mark[data-mark='cancelled']::before {
      width: 8px;
      height: 0;
      border-width: 1px 0 0;
      border-radius: 0;
    }
    .batch-mark[data-mark='failed'] {
      color: var(--danger);
    }
    @media (hover: hover) and (pointer: fine) {
      .batch-button:hover {
        background: var(--surface-tonal-hover);
      }
      .batch-button-primary:hover {
        background: var(--primary-fill-hover);
      }
    }
    @media (pointer: coarse) {
      .batch-button {
        min-height: 44px;
      }
    }
  }
  @layer a11y {
    @media (prefers-contrast: more) {
      .batch-button {
        border-color: var(--border-control);
      }
    }
    @media (forced-colors: active) {
      progress {
        forced-color-adjust: none;
        background: Canvas;
        outline: 1px solid CanvasText;
        color: Highlight;
      }
      progress::-webkit-progress-bar {
        background: Canvas;
      }
      progress::-webkit-progress-value {
        forced-color-adjust: none;
        background: Highlight;
      }
      progress::-moz-progress-bar {
        forced-color-adjust: none;
        background: Highlight;
      }
    }
  }
</style>
