<script lang="ts">
  import { en, fr } from '../../lib/core/i18n/areas/disordersPanel.ts';
  import { tick } from 'svelte';
  import type { Language, Manifest } from '../../lib/types/index.ts';
  import type {
    DisorderEffects,
    DisorderMeasure,
  } from '../../lib/core/catalog/disorder-effects.ts';
  import {
    axisPosition,
    BH,
    INTERACTION,
    LICENCE,
    paper,
    rowsFor,
    SIDES,
    studyCsv,
    studyGrid,
    type Study,
  } from '../../lib/core/catalog/bilateral-effects.ts';
  import { decimal, grouped, percent } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as words from '../../lib/core/i18n/areas/bilateral-effects.ts';
  import ChoiceGroup from '../../lib/ui/ChoiceGroup.svelte';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import { downloadText } from '../../lib/ui/download.ts';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';

  let {
    open = $bindable(false),
    instant = $bindable(false),
    manifest,
    data,
    reported,
    lang,
    onpaint,
    painted,
    onregion,
  }: {
    open?: boolean;
    instant?: boolean;
    manifest: Manifest;
    data: DisorderEffects;
    reported: string;
    lang: Language;
    onpaint: ((id: string) => void) | null;
    painted: string | null;
    onregion: (id: string) => void;
  } = $props();

  const uid = $props.id();
  const copy = $derived(lang === 'fr' ? words.fr : words.en);
  const labels = $derived({ en, fr }[lang]);
  const sides = $derived(t(lang, 'sides').capitalized);
  const rate = $derived(percent(data.false_discovery_rate, lang));
  let title: HTMLHeadingElement;
  let chosenMeasure = $state<DisorderMeasure>();
  const measure = $derived(
    chosenMeasure ?? (reported.startsWith('aseg:') ? 'volume' : 'thickness'),
  );
  let mode = $state<'pair' | 'study'>('pair');
  const measures = $derived([
    { value: 'volume', label: copy.volume },
    { value: 'thickness', label: copy.thickness },
  ]);
  const modes = $derived([
    { value: 'pair' as const, label: copy.pair },
    { value: 'study' as const, label: copy.study },
  ]);
  const grid = $derived(studyGrid(manifest, data, measure, lang));
  let selectedStudy = $state('');
  let keys = $state({ volume: '', thickness: '' });
  const pairs = $derived(grid.pairs.map((p) => ({ value: p.key, label: p.name })));
  const studyName = (s: Study) =>
    [s.disorder.name[lang], s.meta.population?.[lang]].filter(Boolean).join(' · ');
  const studies = $derived(
    grid.studies.map((s) => ({ value: s.disorder.id, label: studyName(s) })),
  );
  const study = $derived(
    grid.studies.find((s) => s.disorder.id === (selectedStudy || painted)) ?? grid.studies[0],
  );
  const pair = $derived(
    grid.pairs.find((p) => p.key === keys[measure]) ??
      grid.pairs.find((p) => SIDES.some((side) => p[side].id === reported)) ??
      grid.pairs[0],
  );
  const rows = $derived(
    rowsFor(grid, mode, mode === 'pair' ? (pair?.key ?? '') : (study?.disorder.id ?? '')),
  );
  const source = $derived(
    measure === 'thickness'
      ? manifest.atlases.find((a) => a.id === 'desikan')?.citation
      : 'https://doi.org/10.1016/S0896-6273(02)00569-X',
  );

  async function pivot(key: string, id: string) {
    keys[measure] = key;
    selectedStudy = id;
    mode = mode === 'pair' ? 'study' : 'pair';
    await tick();
    title.focus();
  }
  function download() {
    downloadText(
      studyCsv(data, rows),
      'planum-enigma-' +
        measure +
        '-' +
        (mode === 'pair' ? pair!.key : study!.disorder.id) +
        '.csv',
      'text/csv;charset=utf-8',
    );
  }
</script>

{#snippet studyDetails(s: Study)}
  <Disclosure summary={copy.sourceDetails}>
    <div class="study-details">
      <div class="links">
        <ExternalLink href={paper(s.meta.pmid)} {lang}>PMID {s.meta.pmid}</ExternalLink>
        {#each s.corrections as doi, i (doi)}
          <ExternalLink href={'https://doi.org/' + doi} {lang}>
            {copy.correction}
            {i + 1}
          </ExternalLink>
        {/each}
      </div>
      {#if s.corrections.length}<p>{copy.corrected}</p>{/if}
      {#if s.moved.length}<p>{copy.moved}</p>{/if}
      {#if s.swapped}<p>{copy.swapped}</p>{/if}
      {#if s.meta.note}<p>{s.meta.note[lang]}</p>{/if}
      <p>{copy.tested(s.meta.tested)} · {s.bh ? copy.calculated : copy.published}</p>
      <p>{copy.patients} · {s.meta.patients === null ? copy.missing : grouped(s.meta.patients)}</p>
      <p>{copy.controls} · {s.meta.controls === null ? copy.missing : grouped(s.meta.controls)}</p>
      <p>{data.source.short} · <code>{s.file}</code></p>
    </div>
  </Disclosure>
{/snippet}

<div class="bilateral">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}
      <h2 {id} tabindex="-1" bind:this={title}>ENIGMA · {copy.title}</h2>
    {/snippet}
    {#if open}
      <div class="controls">
        <div>
          <label for={uid + '-measure'}>{copy.measure}</label>
          <Select
            id={uid + '-measure'}
            options={measures}
            value={measure}
            onchange={(v) => (chosenMeasure = v as DisorderMeasure)}
          />
        </div>
        <div>
          <span class="label">{copy.pivot}</span>
          <ChoiceGroup label={copy.pivot} options={modes} bind:value={mode} />
        </div>
        {#if pair && study}
          <div class="current">
            {#if mode === 'pair'}
              <label for={uid + '-region'}>{copy.region}</label>
              <Select
                id={uid + '-region'}
                value={pair.key}
                options={pairs}
                onchange={(v) => (keys[measure] = v)}
              />
            {:else}
              <label for={uid + '-study'}>{copy.group}</label>
              <Select
                id={uid + '-study'}
                value={study.disorder.id}
                options={studies}
                onchange={(v) => (selectedStudy = v)}
              />
            {/if}
          </div>
        {/if}
      </div>
      {#if grid.omitted}<p role="alert">{copy.omitted}</p>{/if}
      {#each grid.withheld as reason (reason)}<p class="note">{reason}</p>{/each}
      {#if rows.length && pair && study}
        <div class="summary">
          <h3>{mode === 'pair' ? pair.name : studyName(study)}</h3>
          {#if mode === 'pair'}
            <div class="links">
              {#each SIDES as side (side)}
                <button
                  type="button"
                  aria-label={copy.open(pair.name, sides[side])}
                  onclick={() => {
                    open = false;
                    onregion(pair[side].id);
                  }}
                >
                  {sides[side]} ›
                </button>
              {/each}
            </div>
          {:else if onpaint && painted !== study.disorder.id}
            <button
              type="button"
              onclick={() => {
                open = false;
                onpaint?.(study!.disorder.id);
              }}
            >
              {copy.paint}
            </button>
          {/if}
        </div>
        {#if mode === 'study'}
          {#key study.file}{@render studyDetails(study)}{/key}
        {/if}
        <p class="measure">{labels.measure[measure]}</p>
        <div class="legend">
          <span><i class="dot filled" aria-hidden="true"></i>{copy.passed(rate)}</span>
          <span><i class="dot" aria-hidden="true"></i>{copy.missed}</span>
        </div>
        <p class="note">{copy.warning}</p>
        <div class="method actions">
          <Disclosure summary={copy.method}>
            <p>{mode === 'pair' ? copy.pickStudy : copy.pickPair}</p>
            <p>{copy.meaning}</p>
            <p>{copy.dots(rate)}</p>
            <p>{copy.source}</p>
            <p>{copy.revision} · <code>{data.source.commit}</code></p>
            <div class="links">
              <ExternalLink href={paper(data.source.pmid)} {lang}>{data.source.short}</ExternalLink>
              {#if source}<ExternalLink href={source} {lang}>
                  {measure === 'thickness' ? 'Desikan–Killiany' : 'FreeSurfer aseg'}
                </ExternalLink>{/if}
              <ExternalLink href={BH} {lang}>Benjamini &amp; Hochberg (1995)</ExternalLink>
              <ExternalLink href={INTERACTION} {lang}>{copy.contrast}</ExternalLink>
              <MethodsLink page="disorders" {lang} />
            </div>
            <Disclosure summary={copy.licence}><pre>{LICENCE}</pre></Disclosure>
          </Disclosure>
          <button type="button" title={copy.csv} aria-label={copy.csv} onclick={download}>
            CSV ↓
          </button>
        </div>
        <div class="rows">
          {#each rows as row (row.study.file + row.pair.key)}
            {@const heading = mode === 'pair' ? studyName(row.study) : row.pair.name}
            <section class:marked={mode === 'study' && row.pair.key === pair.key}>
              <div class="identity">
                <button
                  type="button"
                  class="name"
                  aria-label={mode === 'pair' ? copy.across(heading) : copy.within(heading)}
                  onclick={() => void pivot(row.pair.key, row.study.disorder.id)}
                >
                  {heading}&nbsp;›
                </button>
                {#if mode === 'pair'}
                  <div class="citation">
                    <ExternalLink href={paper(row.study.meta.pmid)} {lang}>
                      PMID {row.study.meta.pmid}
                    </ExternalLink>
                    {#if row.study.corrections.length}<span> · {copy.correction}</span>{/if}
                  </div>
                  {@render studyDetails(row.study)}
                {/if}
              </div>
              <div class="chart">
                {#each row.study.meta.pooled ? SIDES.slice(0, 1) : SIDES as side (side)}
                  {@const value = row.study.values.get(row.pair[side].id)}
                  <div class="track">
                    <span>{row.study.meta.pooled ? copy.pooled : sides[side]}</span>
                    {#if value}
                      <div class="scale" aria-hidden="true">
                        <i
                          class="dot"
                          class:filled={value.significant}
                          style:left={axisPosition(value.d, grid.limit) + '%'}
                        ></i>
                      </div>
                      <span class="reading">
                        {decimal(value.d, 3, lang, { signed: true })}<span class="visually-hidden">
                          · {value.significant ? copy.passed(rate) : copy.missed}
                        </span>
                      </span>
                    {:else}
                      <span class="missing">{copy.missing}</span>
                    {/if}
                  </div>
                {/each}
                {#if row.study.meta.pooled}<p class="pooled">{copy.pooledNote}</p>{/if}
                {#if row.study.values.has(row.pair.left.id)}
                  <div class="track axis" aria-hidden="true">
                    <span></span>
                    <div>
                      <span>{decimal(-grid.limit, 1, lang, { trim: true })}</span><span>
                        0
                      </span><span>
                        {decimal(grid.limit, 1, lang, { signed: true, trim: true })}
                      </span>
                    </div>
                  </div>
                {/if}
              </div>
            </section>
          {/each}
        </div>
      {:else}
        <p role="status">{copy.absent}</p>
      {/if}
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .bilateral :global(.dialog) {
      width: min(880px, calc(100vw - var(--space-8)));
      overflow-wrap: anywhere;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-variant-numeric: tabular-nums;
    }
    h2,
    h3,
    p {
      margin: 0;
    }
    h3,
    .measure {
      font-size: var(--text-ui);
      font-weight: 600;
    }
    .controls {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1.55fr);
      gap: var(--space-2) var(--space-3);
      align-items: end;
      margin-top: var(--space-3);
    }
    label,
    .label {
      display: block;
      margin-bottom: var(--space-1);
      color: var(--text-secondary);
      font-weight: 500;
    }
    .controls :global(select) {
      min-width: 0;
      width: 100%;
    }
    .controls :global([role='radio']) {
      flex: 1;
    }
    .summary,
    .legend,
    .links,
    .actions {
      display: flex;
      align-items: center;
      gap: var(--space-1) var(--space-3);
      flex-wrap: wrap;
    }
    .summary,
    .actions {
      justify-content: space-between;
    }
    .summary {
      margin-top: var(--space-3);
      padding-top: var(--space-2);
      border-top: 1px solid var(--border-subtle);
    }
    .legend {
      gap: var(--space-1) var(--space-4);
      margin-block: var(--space-2);
    }
    .legend span {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }
    .dot {
      display: inline-block;
      width: 11px;
      height: 11px;
      border-radius: 50%;
      border: 2px solid var(--accent);
      background: var(--surface-base);
      box-shadow: 0 0 0 1px var(--surface-base);
    }
    .filled {
      background: var(--accent);
    }
    .note,
    .study-details,
    .citation,
    .axis,
    .legend,
    .method {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .study-details {
      padding: var(--space-2);
      background: var(--surface-tonal);
    }
    .measure,
    .method p,
    .method .links {
      margin-top: var(--space-2);
    }
    .actions :global(details[open]) {
      flex-basis: 100%;
    }
    .citation {
      margin-bottom: var(--space-1);
    }
    .bilateral :global(a) {
      color: var(--accent);
    }
    pre {
      white-space: pre-wrap;
    }
    button {
      padding: 0;
      min-height: var(--control-height);
      background: none;
      border: none;
      color: var(--accent);
      text-align: left;
      font: inherit;
      cursor: pointer;
      overflow-wrap: anywhere;
    }
    .name {
      font-weight: 500;
    }
    section {
      display: grid;
      grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
      align-items: start;
      gap: var(--space-2) var(--space-5);
      padding: var(--space-2) 0;
      border-top: 1px solid var(--border-subtle);
    }
    .marked .name {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .track {
      display: grid;
      grid-template-columns: 4.2em minmax(0, 1fr) 4.2em;
      gap: var(--space-3);
      align-items: center;
      min-height: 25px;
    }
    .chart {
      align-self: center;
    }
    .track > span:first-child {
      color: var(--text-secondary);
    }
    .reading {
      text-align: right;
    }
    .pooled {
      margin: 0;
      color: var(--text-secondary);
      font-size: var(--text-caption);
    }
    .missing {
      grid-column: span 2;
      text-align: right;
      color: var(--text-secondary);
    }
    .scale {
      position: relative;
      height: 1px;
      background: var(--border-control);
    }
    .scale::before {
      position: absolute;
      left: 50%;
      top: -9px;
      width: 1px;
      height: 19px;
      background: var(--text-tertiary);
      content: '';
    }
    .scale .dot {
      position: absolute;
      top: 50%;
      transform: translate(-50%, -50%);
    }
    .axis {
      font-size: inherit;
      min-height: 0;
    }
    .axis > div {
      display: flex;
      justify-content: space-between;
      font-size: var(--text-caption);
    }
    .axis > div span {
      width: 33.33%;
    }
    .axis > div span:nth-child(2) {
      text-align: center;
    }
    .axis > div span:last-child {
      text-align: right;
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .bilateral :global(.dialog) {
        width: 100vw;
      }
      .controls {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      .current {
        grid-column: 1/-1;
      }
    }
    @media (max-width: 630px) {
      .controls,
      section {
        grid-template-columns: minmax(0, 1fr);
      }
      .track {
        gap: var(--space-2);
      }
      .label {
        display: none;
      }
      .summary {
        margin-top: var(--space-2);
        padding-top: 0;
      }
      .identity {
        display: contents;
      }
      .chart {
        grid-row: 2;
      }
      .citation {
        margin-bottom: 0;
      }
      section {
        gap: var(--space-1);
      }
      .actions button {
        min-width: 44px;
        text-align: right;
      }
    }
    @media (hover: hover) and (pointer: fine) {
      button:hover {
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (pointer: coarse) {
      button {
        min-height: 44px;
      }
    }
  }
  @layer a11y {
    @media (forced-colors: active) {
      .dot,
      .scale,
      .scale::before {
        forced-color-adjust: none;
      }
      .dot {
        border-color: CanvasText;
        background: Canvas;
        box-shadow: none;
      }
      .filled,
      .scale,
      .scale::before {
        background: CanvasText;
      }
    }
  }
</style>
