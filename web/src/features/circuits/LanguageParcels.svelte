<script module lang="ts">
  import type { Manifest, Vec3 } from '../../lib/types/index.ts';
  import type { LanguageGrids } from '../../lib/core/learning/language-parcels.ts';
  export interface LanguageTools {
    manifest: Manifest;
    initial: string;
    read: (atlas: string) => Promise<LanguageGrids>;
    prepare: () => Promise<void>;
    open: (point: Vec3, instant: boolean) => Promise<void>;
  }
</script>

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { ASSET_BASE } from '../../../build/site.ts';
  import type { Language } from '../../lib/types/index.ts';
  import {
    atlases,
    profile,
    overview,
    cutoff,
    rank,
    series,
    sources,
    csv,
    type Sort,
    type Side,
    type Profile,
    type Range,
  } from '../../lib/core/learning/language-parcels.ts';
  import { readoutOf } from '../../lib/core/coordinates/readout.ts';
  import { grouped, formatRas, withUnit } from '../../lib/core/format.ts';
  import { matchFigure } from '../../lib/core/comparison/match.ts';
  import { fetchReferenceLibrary } from '../../lib/core/panels/citations.ts';
  import { codeOf } from '../../lib/core/i18n/errors.ts';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import * as words from '../../lib/core/i18n/areas/language-parcels.ts';
  import { cutCopy, t } from '../../lib/core/i18n/index.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import { downloadText } from '../../lib/ui/download.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';

  let {
    tools,
    lang,
    open = $bindable(false),
    instant = $bindable(false),
  }: { tools: LanguageTools; lang: Language; open?: boolean; instant?: boolean } = $props();
  const uid = $props.id();
  const copy = $derived(lang === 'fr' ? words.fr : words.en);
  const manifest = $derived(tools.manifest);
  const readout = $derived(readoutOf(manifest.coordinate_spaces));
  const anatomy = $derived(manifest.anatomy.id);
  const base = $derived(ASSET_BASE + 'models/' + anatomy + '/');
  const names: Record<string, string> = $derived(t(lang, 'header').atlasShort);
  let atlas = $state<string>(
    untrack(() => atlases.find((a) => a === tools.initial) ?? 'destrieux'),
  );
  let side = $state<Side | 'both'>('both'),
    order = $state<Sort>('share');
  let query = $state(''),
    choice = $state(''),
    percent = $state(50);
  let loaded = $state.raw<{ data: Profile; credit: string } | null>(null);
  let failure = $state.raw<unknown>(null),
    attempt = $state(0);
  let opening = $state(false),
    mriError = $state(false);
  let request = 0;
  let table = $state<HTMLElement>(),
    detail = $state<HTMLElement>();
  const rows = $derived(
    loaded && loaded.data.atlas === atlas ? overview(loaded.data, side, percent, lang) : null,
  );
  const list = $derived(rows ? rank(rows.rows, query, order) : []);
  const selected = $derived(list.find((x) => x.p.id === choice) ?? list[0]);
  const sides = ['both', 'left', 'right'] as const;
  const sorts = ['share', 'count', 'peak'] as const;
  const pct = (v: number | string) => withUnit(v, '%', lang);
  // One figure each: the voxels certain to reach the threshold once the stored byte's rounding is
  // allowed for. The table file carries both bounds.
  const count = (v: Range) => grouped(v.low);
  const fraction = (v: Range) => pct(matchFigure(v.low, 'percent', lang));
  const peak = (q: number) => pct(matchFigure(q / 255, 'percent', lang));
  $effect(() => {
    void attempt;
    if (!open) return;
    void anatomy;
    const which = atlas;
    const { manifest: m, read } = untrack(() => tools);
    let current = true;
    failure = null;
    loaded = null;
    mriError = false;
    opening = false;
    void Promise.all([
      untrack(() => read(which)),
      which === 'hcp-mmp'
        ? fetchReferenceLibrary(ASSET_BASE).then((x) => x.hcpAcknowledgement)
        : Promise.resolve(''),
    ])
      .then(([grids, credit]) => {
        if (current) loaded = { data: profile(m, which, grids), credit };
      })
      .catch((error) => {
        if (current) failure = error;
      });
    return () => {
      current = false;
      request++;
      loaded = null;
    };
  });
  function resetSelection() {
    choice = '';
    mriError = false;
    if (table) table.scrollTop = 0;
  }
  async function select(id: string) {
    choice = id;
    mriError = false;
    await tick();
    if (
      detail &&
      (detail.getBoundingClientRect().top > window.innerHeight * 0.68 ||
        detail.getBoundingClientRect().top < 0)
    ) {
      detail.focus({ preventScroll: true });
      detail.scrollIntoView({ block: 'start' });
    }
  }
  function back() {
    const row = table?.querySelector<HTMLButtonElement>('button[aria-pressed=true]');
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'center' });
  }
  async function inspect(event: MouseEvent) {
    const row = selected?.p;
    if (!row?.position || opening) return;
    const current = ++request;
    const keyboard = isKeyboardActivation(event);
    opening = true;
    mriError = false;
    try {
      await tools.prepare();
      if (current !== request || !open || row !== selected?.p) return;
      const launch = tools.open;
      open = false;
      await tick();
      await launch(row.position, keyboard);
    } catch (error) {
      console.error(error);
      if (current === request) mriError = true;
    } finally {
      if (current === request) opening = false;
    }
  }
  function download() {
    if (loaded && loaded.data.atlas === atlas)
      downloadText(
        csv(manifest, loaded.data, side, percent, loaded.credit),
        'planum-lana-' + anatomy + '-' + atlas + '-' + side + '-' + percent + '.csv',
        'text/csv;charset=utf-8',
      );
  }
</script>

<div class="lana">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}<h2 {id}>{copy.title}</h2>{/snippet}
    {#if open}
      <p class="intro"><strong>{manifest.anatomy.display_name}</strong> · {copy.prompt}</p>
      <p class="note">LanA · Lipkin et al. 2022 · {copy.group}</p>
      <div class="options">
        <div>
          <label for={uid + '-atlas'}>{copy.atlas}</label><Select
            id={uid + '-atlas'}
            value={atlas}
            options={atlases.map((value) => ({ value, label: names[value] ?? value }))}
            onchange={(v) => {
              atlas = v;
              query = '';
              resetSelection();
            }}
          />
        </div>
        <div>
          <label for={uid + '-side'}>{copy.side}</label><Select
            id={uid + '-side'}
            value={side}
            options={sides.map((value) => ({ value, label: copy[value] }))}
            onchange={(v) => {
              side = v as Side | 'both';
              resetSelection();
            }}
          />
        </div>
        <div>
          <label for={uid + '-sort'}>{copy.sort}</label><Select
            id={uid + '-sort'}
            value={order}
            options={sorts.map((value) => ({ value, label: copy[value] }))}
            onchange={(v) => {
              order = v as Sort;
              if (table) table.scrollTop = 0;
            }}
          />
        </div>
        <div>
          <SearchField
            {query}
            label={copy.search}
            clearLabel={copy.clear}
            showShortcut={false}
            controls={uid + '-list'}
            onquery={(v) => {
              query = v;
              resetSelection();
            }}
          />
        </div>
      </div>
      {#if failure}
        {@const stale = codeOf(failure) === 'asset-updated'}
        <p role="alert">{stale ? t(lang, 'errors').updated : copy.error}</p>
        <button type="button" onclick={() => (stale ? reloadWithoutStoredModels() : attempt++)}>
          {stale ? t(lang, 'errors').reload : t(lang, 'viewport').retry}
        </button>
      {:else if rows && loaded}
        <div class="scale">
          <div>
            <label for={uid + '-threshold'}>{copy.people} · <strong>{pct(percent)}</strong></label>
            <input
              id={uid + '-threshold'}
              type="range"
              min="10"
              max="90"
              step="1"
              bind:value={percent}
              aria-valuetext={copy.minimum(cutoff(percent))}
            />
            <p class="note">{copy.minimum(cutoff(percent))}</p>
          </div>
          <div class="presets">
            {#each [10, 25, 50, 75] as v (v)}<button
                type="button"
                aria-pressed={v === percent}
                onclick={() => (percent = v)}
              >
                {pct(v)}
              </button>{/each}
          </div>
          <div aria-live="polite">
            <p>{copy.total} · <strong>{count(rows.total)}</strong></p>
            <p class="note">{copy.gap} · {count(rows.gap)}</p>
          </div>
        </div>
        <p class="note">{copy.rounding}</p>
        <div class="columns">
          <div>
            <div class="legend">
              <strong>{copy.regions} · {list.length}</strong><span>
                {copy.count} · {copy.share}
              </span>
            </div>
            <div class="results" id={uid + '-list'} bind:this={table}>
              {#each list as row (row.p.id)}
                <button
                  class="entry"
                  type="button"
                  aria-pressed={row === selected}
                  onclick={() => void select(row.p.id)}
                >
                  <span>{copy[row.p.side]} · {row.name}</span>
                  <span class="measure">
                    {#if row.share}{count(row.count)}<small>
                        {fraction(row.share)}
                      </small>{:else}—{/if}
                  </span>
                  {#if order === 'peak'}<small>
                      {copy.peak} · {row.p.max ? peak(row.p.max) : '—'}
                    </small>{/if}
                </button>
              {:else}<p role="status">{copy.none}</p>{/each}
            </div>
          </div>
          {#if selected}
            {@const p = selected.p}
            <section tabindex="-1" bind:this={detail}>
              <button class="back" type="button" onclick={back}>{copy.back}</button>
              <h3>{copy[p.side]} · {selected.name}</h3>
              <p class="note">{p.id} · {p.region?.source_name}</p>
              {#if selected.share}
                <p>{copy.label} · <strong>{grouped(p.voxels)}</strong></p>
                <p>
                  {pct(percent)} · <strong>{count(selected.count)} / {grouped(p.voxels)}</strong> · {fraction(
                    selected.share,
                  )}
                </p>
                <div class="maximum">
                  {#if p.position}
                    <p>{copy.peak} · <strong>{p.max} / 255</strong> ≈ {peak(p.max)}</p>
                    <p class="note">
                      {copy.atPeak} · ≈ {grouped(Math.round((p.max * 804) / 255))} / 804
                    </p>
                    <p class="note">{copy.ties} · {grouped(p.bins[p.max]!)}</p>
                    <p>
                      {copy.location} · {cutCopy(lang, readout.mni).at(
                        formatRas(readout.point(p.position), lang),
                      )}
                    </p>
                    {#if p.max / 255 >= 0.1}
                      <button type="button" disabled={opening} onclick={inspect}>
                        {copy.show}
                      </button>
                      <p class="note">{copy.stage(names[tools.initial] ?? tools.initial)}</p>
                      {#if mriError}<p role="alert">{copy.mriError}</p>{/if}
                    {:else}<p class="note">{copy.under}</p>{/if}
                  {:else}<p>{copy.blank}</p>{/if}
                </div>
                <strong>{copy.detail}</strong>
                <p class="note">{copy.bar}</p>
                {#each series(p) as level (level.floor)}
                  <button
                    class="bar"
                    type="button"
                    aria-pressed={level.floor === percent}
                    onclick={() => {
                      choice = p.id;
                      percent = level.floor;
                    }}
                  >
                    <span>{pct(level.floor)}</span><span class="track">
                      <i style:width={(level.low * 100) / p.voxels + '%'}></i>
                    </span><span>{count(level)}</span>
                  </button>
                {/each}
              {:else}<p>{copy.missing}</p>{/if}
            </section>
          {/if}
        </div>
        <div class="export">
          <button type="button" onclick={download}>{copy.export}</button>
          <p class="note">{copy.scope}</p>
        </div>
        <Disclosure summary={copy.notes}>
          <div class="refs note">
            <p>{copy.method}</p>
            <p>{copy.grid}</p>
            <p>{copy.formula}</p>
            <p>{copy.limits}</p>
            <p>LanA · Lipkin et al. 2022 · {manifest.language_network!.license}</p>
            {#each sources(manifest, atlas) as href (href)}
              <ExternalLink {href} {lang}>{href.replace('https://doi.org/', '')}</ExternalLink>
            {/each}
            <p>{manifest.language_network!.volume.file} · {loaded.data.file}</p>
            {#each ['manifest.json', 'tissue-labels.json'] as file (file)}
              <ExternalLink href={base + file} {lang}>{file}</ExternalLink>
            {/each}
            {#if loaded.credit}<p>{loaded.credit}</p>{/if}
          </div>
        </Disclosure>
      {:else}<p role="status">{copy.loading}</p>{/if}
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .lana :global(.dialog) {
      width: min(948px, calc(100vw - var(--space-8)));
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
      font-size: var(--text-headline);
      line-height: var(--lh-title);
    }
    h3,
    strong {
      font-weight: 600;
    }
    .intro {
      margin-block: var(--space-3) var(--space-1);
    }
    button {
      background: none;
      color: var(--accent);
      border: 0;
      cursor: pointer;
      padding: 0;
      text-align: start;
      font: inherit;
      min-height: var(--control-height);
    }
    button:disabled {
      cursor: wait;
    }
    .note,
    .options label,
    .legend,
    small {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .options,
    .columns,
    .scale {
      display: grid;
      gap: var(--space-3);
      margin-block: var(--space-3);
    }
    .options {
      grid-template-columns: 1fr 1fr 1.1fr 1.3fr;
      align-items: end;
    }
    .options > div {
      min-width: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-1);
    }
    .options :global(select) {
      width: 100%;
      min-width: 0;
    }
    .scale,
    .maximum {
      padding: var(--space-3);
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
    }
    .scale {
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
    }
    .scale input {
      display: block;
      width: 100%;
      accent-color: var(--accent);
      margin: 0;
      min-height: var(--control-height);
    }
    .presets {
      display: flex;
      gap: var(--space-1);
    }
    .presets button {
      padding-inline: var(--space-2);
      border-radius: var(--radius-control);
    }
    .presets button[aria-pressed='true'] {
      box-shadow: inset 0 0 0 1px var(--accent);
      background: var(--surface-base);
    }
    .columns {
      grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
      align-items: start;
      gap: var(--space-4);
    }
    .legend,
    .export {
      display: flex;
      justify-content: space-between;
      gap: var(--space-2);
      align-items: center;
      flex-wrap: wrap;
    }
    .legend {
      margin-bottom: var(--space-2);
    }
    .results {
      max-height: min(525px, 58dvh);
      overflow: auto;
    }
    .entry,
    .bar {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: var(--space-2);
      width: 100%;
      align-items: center;
      border-bottom: 1px solid var(--border-subtle);
      padding: var(--space-2);
      color: var(--text-primary);
    }
    .entry[aria-pressed='true'],
    .bar[aria-pressed='true'] {
      background: var(--surface-tonal);
      box-shadow: inset 3px 0 0 var(--accent);
      font-weight: 600;
    }
    .entry:focus-visible,
    .bar:focus-visible {
      outline-offset: -2px;
    }
    .measure {
      text-align: end;
    }
    .measure small {
      display: block;
    }
    .entry > small {
      grid-column: 1/-1;
    }
    .bar {
      grid-template-columns: 3rem 1fr 8em;
      color: var(--accent);
    }
    .bar span:last-child {
      color: var(--text-primary);
      text-align: end;
    }
    .track {
      display: block;
      height: 8px;
      background: var(--border-subtle);
      border-radius: var(--radius-mark);
      overflow: hidden;
    }
    .track i {
      display: block;
      height: 100%;
      background: var(--accent);
    }
    section {
      scroll-margin-top: calc(var(--header-height) + var(--space-4));
    }
    section > p,
    .maximum p + p {
      margin-top: var(--space-1);
    }
    .maximum {
      margin-block: var(--space-3);
    }
    .export {
      border-top: 1px solid var(--border-subtle);
      padding-block: var(--space-2);
      justify-content: start;
    }
    .refs {
      display: grid;
      gap: var(--space-2);
      line-height: var(--lh-prose);
    }
    .back {
      display: none;
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .options,
      .scale {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .scale > div:last-child {
        grid-column: 1/-1;
      }
      .presets {
        justify-content: space-between;
      }
      .columns {
        grid-template-columns: minmax(0, 1fr);
      }
      .results {
        max-height: 40dvh;
      }
      .back {
        display: block;
      }
    }
    @media (max-width: 540px) {
      .scale {
        grid-template-columns: minmax(0, 1fr);
      }
      .scale,
      .maximum {
        padding: var(--space-2);
      }
      .presets button {
        padding-inline: var(--space-1);
      }
      .bar {
        grid-template-columns: 2.8rem 1fr 7em;
        gap: var(--space-1);
      }
    }
    @media (max-width: 380px) {
      .options {
        grid-template-columns: minmax(0, 1fr);
      }
      .entry {
        grid-template-columns: minmax(0, 1fr);
      }
      .measure {
        display: flex;
        gap: var(--space-2);
        align-items: baseline;
      }
    }
  }
</style>
