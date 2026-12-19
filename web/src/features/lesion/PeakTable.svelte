<script lang="ts">
  import { tick } from 'svelte';
  import type { Language, JulichProbabilities, JulichTable } from '../../lib/types/index.ts';
  import { loadJulichField } from '../../lib/core/coordinates/julich-probabilities.ts';
  import {
    PEAK_LIMIT,
    PEAK_SPACE,
    PEAK_TEMPLATE,
    parsePeaks,
    peakSource,
    samplePeaks,
    filterPeaks,
    peaksCsv,
    type PeakFilter,
    type PeakResult,
  } from '../../lib/core/coordinates/peaks.ts';
  import type { Coordinate } from '../../lib/core/coordinates/parse.ts';
  import { julichName } from '../../lib/core/catalog/julich-labels.ts';
  import { withUnit, decimal } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as labels from '../../lib/core/i18n/areas/peaks.ts';
  import { downloadText } from '../../lib/ui/download.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import Swatch from '../../lib/ui/Swatch.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';
  import ReportFailure from './ReportFailure.svelte';

  let {
    open = $bindable(false),
    instant = $bindable(false),
    lang,
    record,
    manifestUrl,
    place,
  }: {
    open?: boolean;
    instant?: boolean;
    lang: Language;
    record: JulichProbabilities;
    manifestUrl: string;
    place: (point: Coordinate, space: string) => Promise<boolean>;
  } = $props();
  const copy = $derived(lang === 'fr' ? labels.fr : labels.en);
  const uid = $props.id();
  let text = $state('');
  let citation = $state('');
  let confirmed = $state(false);
  let attempted = $state(false);
  let busy = $state(false);
  let failure = $state<unknown>(null);
  let opening = $state<number | null>(null);
  let last = $state<number | null>(null);
  let problem = $state<{ line: number; reason: 'failed' | 'outside' } | null>(null);
  let title = $state<HTMLHeadingElement>();
  let input = $state<HTMLTextAreaElement>();
  let sourceInput = $state<HTMLInputElement>();
  let template = $state<HTMLInputElement>();
  let results = $state.raw<PeakResult[]>([]);
  let table = $state.raw<JulichTable | null>(null);
  let filter = $state<PeakFilter>('all');

  const data = $derived(parsePeaks(text));
  const source = $derived(peakSource(citation));
  const invalid = $derived(
    data.tooMany
      ? copy.limit(PEAK_LIMIT)
      : data.invalid.length
        ? copy.invalid + ' · ' + data.invalid.join(', ')
        : !data.peaks.length
          ? copy.empty
          : '',
  );
  const options = $derived(
    (Object.keys(copy.filters) as PeakFilter[]).map((value) => ({
      value,
      label: copy.filters[value] + ' (' + filterPeaks(results, value).length + ')',
    })),
  );
  const visible = $derived(filterPeaks(results, filter));
  const percent = (p: number, digits = 1) => withUnit(decimal(p * 100, digits, lang), '%', lang);
  const mm = (point: Coordinate) =>
    point
      .map((n) =>
        String(n)
          .replace('-', '−')
          .replace('.', lang === 'fr' ? ',' : '.'),
      )
      .join(lang === 'fr' ? '\u202f; ' : ', ') + '\u202fmm';

  async function lookup(event: SubmitEvent) {
    event.preventDefault();
    await run();
  }
  async function run() {
    attempted = true;
    failure = null;
    if (invalid) {
      input?.focus();
      return;
    }
    if (source === null) {
      sourceInput?.focus();
      return;
    }
    if (!confirmed) {
      template?.focus();
      return;
    }
    busy = true;
    try {
      const field = await loadJulichField(record, manifestUrl);
      results = samplePeaks(field, data.peaks);
      table = field.table;
      filter = 'all';
      last = null;
      problem = null;
      await tick();
      if (open) title!.focus();
    } catch (error) {
      console.error(error);
      failure = error;
    } finally {
      busy = false;
    }
  }
  function clear() {
    text = '';
    citation = '';
    confirmed = false;
    attempted = false;
    failure = null;
    input?.focus();
  }
  async function edit() {
    table = null;
    results = [];
    attempted = false;
    await tick();
    input?.focus();
  }
  async function inspect(row: PeakResult) {
    problem = null;
    opening = row.line;
    try {
      if (await place(row.point, PEAK_SPACE)) {
        last = row.line;
        open = false;
      } else problem = { line: row.line, reason: 'outside' };
    } catch (error) {
      console.error(error);
      problem = { line: row.line, reason: 'failed' };
    } finally {
      opening = null;
    }
  }
  function download() {
    if (table && source !== null) {
      downloadText(
        peaksCsv(results, table, source),
        'planum-julich-peaks.csv',
        'text/csv;charset=utf-8',
      );
    }
  }
</script>

<div class="peaks">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}
      <h2 {id} tabindex="-1" bind:this={title}>
        {copy.title} · Julich-Brain{table ? ' ' + table.version : ''}
      </h2>
    {/snippet}
    {#if open}
      {#if !table}
        <form novalidate onsubmit={lookup}>
          <p>{copy.intro}</p>
          <label for={uid + '-rows'}>{copy.label}</label>
          <textarea
            id={uid + '-rows'}
            spellcheck="false"
            autocomplete="off"
            rows="5"
            placeholder="x, y, z"
            disabled={busy}
            aria-invalid={attempted && !!invalid}
            aria-describedby={uid + '-format'}
            oninput={() => {
              confirmed = false;
              failure = null;
            }}
            bind:this={input}
            bind:value={text}></textarea>
          <p class="muted" id={uid + '-format'}>{copy.format(PEAK_LIMIT)}</p>
          {#if attempted && invalid}<p role="alert">{invalid}</p>{/if}
          <label for={uid + '-source'}>{copy.source}</label>
          <input
            type="text"
            id={uid + '-source'}
            spellcheck="false"
            autocomplete="off"
            maxlength="240"
            disabled={busy}
            aria-invalid={attempted && source === null}
            bind:this={sourceInput}
            bind:value={citation}
          />
          {#if attempted && source === null}<p role="alert">{copy.badSource}</p>{/if}
          <label class="check">
            <input type="checkbox" disabled={busy} bind:this={template} bind:checked={confirmed} />
            <span>{copy.confirm} <strong>{PEAK_TEMPLATE}</strong></span>
          </label>
          {#if attempted && !confirmed}<p role="alert">{copy.check}</p>{/if}
          <p class="muted">{copy.privacy}</p>
          {#if failure}
            <ReportFailure
              error={failure}
              message={copy.failed}
              {lang}
              retry={() => void run()}
              returnFocusId={title?.id}
            />
          {/if}
          <div class="line actions">
            <button type="submit" class="action" disabled={busy}>
              {busy ? copy.reading : copy.run}
            </button>
            {#if text || citation}
              <button type="button" class="link" disabled={busy} onclick={clear}>
                {copy.clear}
              </button>
            {/if}
          </div>
        </form>
      {:else}
        <div class="line actions">
          <button type="button" class="link" onclick={edit} disabled={opening !== null}>
            {copy.back}
          </button>
          <button type="button" class="action" onclick={download}>{copy.csv}</button>
        </div>
        <p><strong>{PEAK_TEMPLATE}</strong> · {copy.floor(percent(table.display_floor, 0))}</p>
        {#if source}<p class="muted">{copy.reader} · {source}</p>{/if}
        <p class="muted">{copy.note}</p>
        <div class="credit">
          <ExternalLink href={table.dataset} {lang}>
            Julich-Brain {table.version} · EBRAINS
          </ExternalLink>
          {#each table.citations as href (href)}
            <ExternalLink {href} {lang}>Amunts et al. (2020)</ExternalLink>
          {/each}
          <ExternalLink href="https://creativecommons.org/licenses/by-nc-sa/4.0/" {lang}>
            {table.license}
          </ExternalLink>
        </div>
        <Disclosure summary={copy.methods}>
          <p class="muted">{copy.how(table.steps)}</p>
          <MethodsLink page="coordinate" {lang} />
        </Disclosure>
        <div class="line filters">
          <label for={uid + '-filter'}>{copy.filter}</label>
          <Select
            id={uid + '-filter'}
            {options}
            value={filter}
            disabled={opening !== null}
            onchange={(value) => (filter = value as PeakFilter)}
          />
          <span class="muted" role="status">{copy.count(visible.length, results.length)}</span>
        </div>
        {#each visible as row (row.line)}
          <section class="row" aria-label={copy.line(row.line)}>
            <div>
              <h3>{copy.line(row.line)}{row.id ? ' · ' + row.id : ''}</h3>
              <p class="measure">{mm(row.point)}</p>
              {#if row.centre && row.centre.some((value, i) => value !== row.point[i])}
                <p class="measure muted">{copy.centre} {mm(row.centre)}</p>
              {/if}
              {#if row.sameVoxel.length}
                <p class="muted">{copy.shared} · {row.sameVoxel.join(', ')}</p>
              {/if}
            </div>
            <div class="readings">
              {#if row.rows.length}
                <ul>
                  {#each row.rows as { area, probability } (area)}
                    <li>
                      <span>
                        {julichName(area.name, lang)}
                        <span class="muted">
                          · {t(lang, 'sides').words[area.hemisphere]}{area.kind === 'gap'
                            ? ' · ' + copy.gap
                            : ''}
                        </span>
                      </span>
                      <Swatch kind="bar" share={probability} />
                      <span class="measure">{percent(probability)}</span>
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="muted">{copy.status[row.status]}</p>
              {/if}
            </div>
            {#if row.centre}
              <div class="inspect">
                <button
                  class="link"
                  type="button"
                  disabled={opening !== null}
                  onclick={() => inspect(row)}
                  aria-label={copy.show + ' · ' + copy.line(row.line)}
                >
                  {opening === row.line ? copy.placing : copy.show}
                </button>
                {#if row.line === last}<span class="muted">{copy.current}</span>{/if}
              </div>
            {/if}
            {#if problem?.line === row.line}<p role="alert">
                {t(lang, 'coordinate')[problem.reason]}
              </p>{/if}
          </section>
        {/each}
      {/if}
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .peaks :global(.dialog) {
      width: min(820px, calc(100vw - var(--space-8)));
      overflow-wrap: anywhere;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    p,
    h2,
    h3,
    ul {
      margin: 0;
    }
    form {
      display: grid;
      gap: var(--space-2);
      padding-top: var(--space-4);
    }
    label,
    h3,
    strong {
      font-weight: 600;
      font-size: var(--text-ui);
    }
    form label {
      margin-top: var(--space-2);
    }
    input[type='text'],
    textarea {
      min-height: var(--control-height);
      width: 100%;
      min-width: 0;
      padding: var(--space-2);
      font: var(--text-ui)/var(--lh-ui) var(--font-mono);
      background: var(--surface-base);
      color: var(--text-primary);
      border: 1px solid var(--border-control);
      border-radius: var(--radius-control);
    }
    textarea {
      resize: vertical;
    }
    input[aria-invalid='true'],
    textarea[aria-invalid='true'] {
      border-color: var(--danger);
    }
    [role='alert'] {
      color: var(--danger);
      grid-column: 1 / -1;
    }
    .check,
    .line,
    .credit {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    .check {
      cursor: pointer;
      font-weight: 400;
      min-height: var(--control-height);
    }
    .check input {
      width: 1rem;
      height: 1rem;
      accent-color: var(--accent);
      flex: none;
    }
    .muted,
    .credit {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .credit {
      flex-wrap: wrap;
      column-gap: var(--space-3);
      margin-block: var(--space-2);
    }
    p + p {
      margin-top: var(--space-1);
    }
    .actions {
      flex-wrap: wrap;
      justify-content: space-between;
      margin-block: var(--space-3);
    }
    form .actions {
      margin-block: var(--space-1) 0;
    }
    .action,
    .link {
      min-height: var(--control-height);
      background: none;
      color: var(--accent);
      padding: var(--space-1) 0;
      cursor: pointer;
      font: inherit;
      text-align: left;
      border: 0;
    }
    .action {
      background: var(--surface-tonal);
      color: var(--text-primary);
      padding-inline: var(--space-3);
      font-weight: 600;
      border-radius: var(--radius-control);
    }
    button:disabled {
      opacity: 0.5;
      cursor: default;
    }
    .filters {
      flex-wrap: wrap;
      padding-block: var(--space-3);
      border-top: 1px solid var(--border-subtle);
      margin-top: var(--space-2);
    }
    .filters :global(select) {
      width: auto;
      max-width: 100%;
    }
    .filters span {
      margin-left: auto;
    }
    .measure {
      font-variant-numeric: tabular-nums;
    }
    .row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.8fr) auto;
      align-items: start;
      gap: var(--space-4);
      padding-block: var(--space-3);
      border-top: 1px solid var(--border-subtle);
    }
    .inspect {
      display: grid;
      justify-items: end;
    }
    ul {
      list-style: none;
      padding: 0;
    }
    li {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 15% 5em;
      gap: var(--space-2);
    }
    li + li {
      margin-top: var(--space-2);
    }
    li .measure {
      text-align: right;
    }
    @media (hover: hover) and (pointer: fine) {
      .action:enabled:hover {
        background: var(--surface-tonal-hover);
      }
      .link:enabled:hover {
        text-decoration: underline;
        text-underline-offset: 0.2em;
      }
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .peaks :global(.dialog) {
        width: 100vw;
      }
      .row {
        grid-template-columns: minmax(0, 1fr) auto;
        gap: var(--space-2);
      }
      .readings {
        grid-row: 2;
        grid-column: 1/-1;
      }
      .inspect {
        grid-column: 2;
        grid-row: 1;
      }
      .link,
      .action,
      .check {
        min-height: 44px;
      }
      input[type='text'],
      textarea {
        font-size: 1rem;
      }
    }
    @media (max-width: 430px) {
      .filters :global(select) {
        order: 1;
        width: 100%;
      }
      .inspect {
        max-width: 7em;
      }
      li {
        grid-template-columns: minmax(0, 1fr) 12% 4.5em;
      }
    }
  }
</style>
