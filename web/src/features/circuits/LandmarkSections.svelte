<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type { Coordinate } from '../../lib/core/coordinates/parse.ts';
  import type { Circuit } from '../../lib/core/learning/catalog.ts';
  import { ASSET_BASE } from '../../../build/site.ts';
  import { fetchReferenceLibrary } from '../../lib/core/panels/citations.ts';
  import { codeOf } from '../../lib/core/i18n/errors.ts';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import { labelOf } from '../../lib/core/catalog/labels.ts';
  import { readoutOf } from '../../lib/core/coordinates/readout.ts';
  import { formatRas, decimal, withUnit } from '../../lib/core/format.ts';
  import { cutCopy, t, templateCopy } from '../../lib/core/i18n/index.ts';
  import * as words from '../../lib/core/i18n/areas/landmark-sections.ts';
  import { edgeLetter } from '../sections/mpr-draw.ts';
  import { planeName } from '../sections/mpr-words.ts';
  import type { CircuitExplorer } from './circuits-explorer.svelte.ts';
  import {
    landmarks,
    plate,
    markAt,
    moveMark,
    reading,
    results,
    views,
    type Plate,
    type StudyTools,
    type Mark,
    type Series,
    type View,
  } from './landmark-sections.ts';
  import { canvasRestores } from '../../lib/ui/canvas-restores.svelte.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';

  let {
    model,
    circuit,
    tools,
    open = $bindable(false),
    instant = $bindable(false),
  }: {
    model: CircuitExplorer;
    circuit: Circuit;
    tools: StudyTools;
    open?: boolean;
    instant?: boolean;
  } = $props();
  const uid = $props.id(),
    lang = $derived(model.lang),
    copy = $derived(lang === 'fr' ? words.fr : words.en);
  const base = $derived(ASSET_BASE + 'models/' + tools.manifest.anatomy.id + '/');
  let study = $state.raw<{ series: Series; credit: string } | null>(null),
    failure = $state.raw<unknown>(null),
    retry = $state(0);
  let view = $state<View>('tour'),
    zoom = $state(false);
  type Mode = 'browse' | 'attempt' | 'review';
  let mode = $state<Mode>('browse');
  let choices = $state<Record<string, Mark>>({});
  let top = $state<HTMLElement>();
  const series = $derived(study?.series);
  const placing = $derived(mode === 'attempt'),
    show = $derived(mode !== 'attempt'),
    detail = $derived(mode === 'browse' && zoom);
  const panels = $derived(
    series && open
      ? series.items.map((item) =>
          plate(item, view, detail, series!.field, tools.sections.mprFrame),
        )
      : [],
  );
  const tally = $derived(results(panels, choices));
  const readout = $derived(readoutOf(tools.manifest.coordinate_spaces));
  const place = (point: Readonly<Coordinate>) =>
    cutCopy(lang, readout.mni).at(formatRas(readout.point(point), lang));
  const mm = (x: number) =>
    withUnit(
      x > 0 && x < 0.1 ? '<' + decimal(0.1, 1, lang) : decimal(x, 1, lang, { trim: true }),
      'mm',
      lang,
    );
  const size = 257;
  const atlases: Record<string, string> = $derived(t(lang, 'header').atlasShort);

  $effect(() => {
    void retry;
    if (!open) return;
    const { sections, manifest } = untrack(() => tools),
      route = untrack(() => circuit);
    let current = true;
    study = null;
    failure = null;
    mode = 'browse';
    choices = {};
    void untrack(() => sections.load())
      .then(async () => {
        if (!current) return;
        const series = landmarks(route, manifest, sections.display!.fieldOfView);
        const credit = series.hcp
          ? (await fetchReferenceLibrary(ASSET_BASE)).hcpAcknowledgement
          : '';
        if (current) study = { series, credit };
      })
      .catch((e) => {
        if (current) failure = e;
      });
    return () => {
      current = false;
    };
  });

  // Repaint only on a plane or scale change. The markers are separate from the T1 pixels.
  function paint(canvas: HTMLCanvasElement, panel: Plate) {
    try {
      const pixels = tools.sections.t1Preview(panel.frame, panel.width, size);
      const ctx = canvas.getContext('2d')!;
      const buffer = ctx.createImageData(size, size);
      buffer.data.set(pixels);
      ctx.putImageData(buffer, 0, 0);
    } catch (error) {
      failure = error;
    }
  }
  const draw = (panel: Plate) => (canvas: HTMLCanvasElement) => {
    void canvasRestores(canvas);
    untrack(() => paint(canvas, panel));
  };
  function point(event: MouseEvent, id: string) {
    if (!placing) return;
    if (event.detail === 0) {
      choices[id] ??= [0.5, 0.5];
      return;
    }
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    choices[id] = markAt(
      (event.clientX - box.left) / box.width,
      (event.clientY - box.top) / box.height,
    );
  }
  function move(event: KeyboardEvent, panel: Plate) {
    if (!placing || event.ctrlKey || event.altKey || event.metaKey) return;
    const next = moveMark(choices[panel.step.id], event.key, event.shiftKey, panel.width);
    if (next) {
      event.preventDefault();
      choices[panel.step.id] = next;
    }
  }
  async function change(next: Mode) {
    if (next !== 'review') choices = {};
    mode = next;
    await tick();
    top?.focus({ preventScroll: true });
    top?.scrollIntoView({ block: 'start' });
  }
  async function visit(index: number) {
    if (model.busy) return;
    open = false;
    await tick();
    if (model.circuit?.id === circuit.id) await model.openStep(index);
  }
</script>

{#snippet controls()}
  <div class="practice-controls">
    {#if mode === 'browse'}
      <button type="button" class="act" onclick={() => void change('attempt')}>
        {copy.practice}
      </button>
    {:else}
      {#if placing}
        <button
          type="button"
          class="act"
          disabled={!tally.placed}
          onclick={() => void change('review')}
        >
          {copy.reveal} · {tally.placed} / {panels.length}
        </button>
      {:else}
        <button type="button" class="act" onclick={() => void change('attempt')}>
          {copy.again}
        </button>
      {/if}
      <button type="button" onclick={() => void change('browse')}>{copy.back}</button>
    {/if}
  </div>
{/snippet}

{#snippet picture(p: Plate, guess: Mark | undefined)}
  <canvas width={size} height={size} {@attach draw(p)} aria-hidden="true"></canvas>
  {#each p.frame.edges as edge, i (edge)}
    <span class={'edge at' + i} aria-hidden="true">{edgeLetter(edge, lang)}</span>
  {/each}
  {#if guess}
    <span
      class="guess"
      aria-hidden="true"
      style:left={guess[0] * 100 + '%'}
      style:top={guess[1] * 100 + '%'}
    ></span>
  {/if}
  {#if show}
    <span
      class="target"
      aria-hidden="true"
      style:left={p.marker[0] * 100 + '%'}
      style:top={p.marker[1] * 100 + '%'}
    ></span>
  {/if}
{/snippet}

<div class="tour-sections">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}<h2 {id}>{t(lang, 'circuits').landmarkSections}</h2>{/snippet}
    {#if open}
      <div class="sheet">
        <p class="study-heading" tabindex="-1" bind:this={top}>
          <strong>{circuit.name[lang]}</strong> · {tools.manifest.anatomy.display_name}
        </p>
        {#if failure}
          {@const stale = codeOf(failure) === 'asset-updated'}
          <p role="alert">{stale ? t(lang, 'errors').updated : copy.error}</p>
          <button type="button" onclick={() => (stale ? reloadWithoutStoredModels() : retry++)}>
            {stale ? t(lang, 'errors').reload : t(lang, 'viewport').retry}
          </button>
        {:else if study && series}
          <div class="tools">
            <div class="pick">
              <label for={uid + '-plane'}>{copy.view}</label>
              <Select
                id={uid + '-plane'}
                value={view}
                disabled={mode !== 'browse'}
                options={views.map((v) => ({
                  value: v,
                  label: v === 'tour' ? copy.tour : planeName(v, lang),
                }))}
                onchange={(v) => (view = v as View)}
              />
            </div>
            <div>
              <p class="fine">{copy.field} · {mm(panels[0]!.width)}</p>
              {#if readout.mni}<p class="fine">{templateCopy(lang).lengths}</p>{/if}
              {#if mode === 'browse'}<button type="button" onclick={() => (zoom = !zoom)}>
                  {detail ? copy.overview : copy.detail}
                </button>{/if}
            </div>
            {@render controls()}
          </div>
          <p>{mode === 'browse' ? copy.introduction : placing ? copy.task : copy.reviewed}</p>
          {#if series.omitted}<p class="fine">{copy.missing}</p>{/if}
          {#if mode === 'review' && tally.mean !== null}
            <p class="summary" role="status">
              {copy.placed} · {tally.placed} / {panels.length}　{copy.mean} ·
              <strong>{mm(tally.mean)}</strong>
            </p>
          {/if}
          <ol
            role="list"
            class="frames"
            class:pair={panels.length === 2 || panels.length === 4}
            class:single={panels.length === 1}
          >
            {#each panels as p (p.step.id)}
              {@const key = p.step.id}
              {@const answer = choices[key]}
              {@const value = reading(p, answer)}
              {@const title = p.index + 1 + ' · ' + p.step.name[lang]}
              {@const label = labelOf(p.region, lang)?.name ?? p.region.source_name}
              {@const orientation = p.frame.edges.map((e) => edgeLetter(e, lang)).join(' ')}
              <li value={p.index + 1}>
                <div>
                  <h3>{title}</h3>
                  <p class="fine">
                    {atlases[p.region.atlas!] ?? p.region.atlas} · {label} · {t(lang, 'sides')
                      .words[p.region.hemisphere]} · {planeName(p.plane, lang)}
                  </p>
                </div>
                {#if placing}
                  <button
                    type="button"
                    class="frame"
                    aria-label={copy.mark +
                      ' · ' +
                      title +
                      ' · ' +
                      planeName(p.plane, lang) +
                      ' · ' +
                      orientation}
                    onclick={(e) => point(e, key)}
                    onkeydown={(e) => move(e, p)}
                  >
                    {@render picture(p, answer)}
                  </button>
                {:else}
                  <div
                    class="frame"
                    role="img"
                    aria-label={'T1 · ' +
                      title +
                      ' · ' +
                      planeName(p.plane, lang) +
                      ' · ' +
                      orientation +
                      ' · ' +
                      place(p.point)}
                  >
                    {@render picture(p, answer)}
                  </div>
                {/if}
                <div class="reading">
                  {#if show}
                    <p class="fine">{copy.anchor} · {place(p.point)}</p>
                    {#if mode === 'review'}<p>
                        {value ? copy.distance + ' · ' + mm(value.distance) : copy.skipped}
                      </p>{/if}
                    <button
                      type="button"
                      class="visit"
                      disabled={model.busy}
                      onclick={() => void visit(p.index)}
                    >
                      {copy.open}<span class="visually-hidden"> · {title}</span>
                    </button>
                  {:else}
                    <p class="fine" role="status">
                      {value ? copy.your + ' · ' + place(value.point) : copy.mark}
                    </p>
                  {/if}
                </div>
              </li>
            {/each}
          </ol>
          {#if mode !== 'browse' && panels.length > 1}<div class="end">
              {@render controls()}
            </div>{/if}
          <Disclosure summary={copy.notes}>
            <div class="fine notes">
              <p>{copy.positions}</p>
              <p>{copy.limits}</p>
              <div class="links">
                <ExternalLink href={base + 'manifest.json'} {lang}>{copy.source}</ExternalLink>
                <ExternalLink href={base + tools.manifest.volumes!.file} {lang}>
                  {copy.volume}
                </ExternalLink>
                {#each series.urls as href (href)}<ExternalLink {href} {lang}>
                    {href.replace('https://doi.org/', '')}
                  </ExternalLink>{/each}
              </div>
              {#each series.items as stop (stop.step.id)}
                <p>{stop.index + 1} · {stop.region.id} · {stop.region.source_name}</p>
              {/each}
              <p><strong>{copy.tourSources}</strong> · {model.revised}</p>
              <div class="links">
                {#each circuit.references.filter((id) => !circuit.clinical_references.includes(id)) as id (id)}
                  {@const ref = model.reference(id)}
                  <ExternalLink href={ref.url} {lang}>{ref.citation}</ExternalLink>
                {/each}
              </div>
              {#if study.credit}<p>{study.credit}</p>{/if}
            </div>
          </Disclosure>
        {:else}<p role="status">{copy.loaded}</p>{/if}
      </div>
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .tour-sections :global(.dialog) {
      width: min(974px, calc(100vw - var(--space-8)));
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      overflow-wrap: anywhere;
      font-variant-numeric: tabular-nums;
    }
    h2,
    h3,
    p,
    ol {
      margin: 0;
    }
    strong,
    h3 {
      font-weight: 600;
    }
    h3 {
      font-size: inherit;
      line-height: var(--lh-ui);
    }
    .sheet,
    .notes {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-2);
      padding-block: var(--space-3);
      scroll-margin-top: var(--header-height);
    }
    .study-heading {
      scroll-margin-top: calc(var(--header-height) + var(--space-3));
    }
    .study-heading:focus {
      outline: none;
    }
    .tools,
    .practice-controls,
    .links {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
      align-items: center;
    }
    .tools {
      justify-content: space-between;
      border-block: 1px solid var(--border-subtle);
      padding-block: var(--space-2);
    }
    .fine,
    .pick label {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .pick {
      display: grid;
      gap: var(--space-1);
    }
    button {
      font: inherit;
      min-height: var(--control-height);
      border: 0;
      background: none;
      color: var(--accent);
      cursor: pointer;
      text-align: start;
      padding: 0;
    }
    .act {
      background: var(--surface-tonal);
      border-radius: var(--radius-control);
      padding: var(--space-1) var(--space-3);
      font-weight: 600;
    }
    button:disabled {
      color: var(--text-tertiary);
      cursor: default;
    }
    .frames {
      list-style: none;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--space-3);
      margin-top: var(--space-1);
    }
    .frames.single {
      grid-template-columns: minmax(0, 1fr);
      width: min(100%, 440px);
      justify-self: center;
    }
    .frames.pair {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      width: min(100%, 760px);
      justify-self: center;
    }
    li {
      display: grid;
      grid-row: span 3;
      grid-template-rows: subgrid;
      gap: var(--space-1);
      border-top: 1px solid var(--border-subtle);
      padding-top: var(--space-2);
    }
    li > div:first-child {
      align-self: end;
    }
    .frame {
      display: block;
      position: relative;
      width: 100%;
      aspect-ratio: 1;
      overflow: hidden;
      align-self: start;
      border-radius: var(--radius-control);
      background: #000;
      color: white;
      isolation: isolate;
    }
    button.frame {
      cursor: crosshair;
      touch-action: manipulation;
    }
    canvas {
      width: 100%;
      height: 100%;
      display: block;
      position: absolute;
      inset: 0;
    }
    .target,
    .guess {
      position: absolute;
      display: block;
      transform: translate(-50%, -50%);
      width: 14px;
      height: 14px;
      pointer-events: none;
    }
    .target {
      border-radius: 50%;
      border: 2px solid white;
      box-shadow:
        0 0 0 1px #111,
        inset 0 0 0 1px #111;
    }
    .guess::before,
    .guess::after {
      content: '';
      position: absolute;
      left: 50%;
      top: 50%;
      width: 18px;
      height: 2px;
      background: #ffcd56;
      box-shadow: 0 0 0 1px #201200;
      transform: translate(-50%, -50%);
    }
    .guess::after {
      transform: translate(-50%, -50%) rotate(90deg);
    }
    .edge {
      position: absolute;
      text-align: center;
      background: #0009;
      border-radius: var(--radius-mark);
      width: 1.45em;
      font-size: var(--text-caption);
      font-weight: 600;
      pointer-events: none;
    }
    .at0,
    .at2 {
      left: 50%;
      transform: translateX(-50%);
    }
    .at0 {
      top: 3px;
    }
    .at2 {
      bottom: 3px;
    }
    .at1,
    .at3 {
      top: 50%;
      transform: translateY(-50%);
    }
    .at1 {
      right: 3px;
    }
    .at3 {
      left: 3px;
    }
    .reading {
      display: flex;
      flex-direction: column;
      align-items: start;
      gap: var(--space-1);
    }
    .visit {
      margin-top: auto;
    }
    .summary {
      background: var(--surface-tonal);
      border-radius: var(--radius-control);
      padding: var(--space-2);
    }
    .end {
      border-top: 1px solid var(--border-subtle);
      padding-top: var(--space-2);
    }
    @media (hover: hover) and (pointer: fine) {
      button:not(.frame):enabled:hover {
        text-decoration: underline;
      }
    }
    @media (max-width: 790px) {
      .tour-sections :global(.dialog) {
        width: 100vw;
      }
      .frames {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      button:not(.frame) {
        min-height: 44px;
      }
    }
    @media (max-width: 540px) {
      .frames,
      .frames.pair {
        grid-template-columns: minmax(0, 1fr);
      }
      .tools {
        gap: var(--space-1) var(--space-3);
      }
      .pick {
        grid-template-columns: auto minmax(0, 1fr);
        align-items: center;
        gap: var(--space-2);
      }
      .tools > div:nth-child(2) {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1) var(--space-3);
      }
    }
  }
  @layer a11y {
    @media (forced-colors: active) {
      .frame {
        forced-color-adjust: none;
      }
    }
  }
</style>
