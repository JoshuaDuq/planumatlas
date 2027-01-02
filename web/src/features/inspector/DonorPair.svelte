<script lang="ts">
  import { tick } from 'svelte';
  import type { Language, Region } from '../../lib/types/index.ts';
  import {
    donorDirectory,
    readDonorPlate,
    type DonorPlate,
  } from '../../lib/core/catalog/donor-sections.ts';
  import {
    plateChoices,
    matchingPlates,
    commonField,
    LAST_STEP,
    sectionLength,
    type PlateChoice,
  } from '../../lib/core/catalog/donor-pair.ts';
  import { ASSET_BASE } from '../../../build/site.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as labels from '../../lib/core/i18n/areas/donor-pair.ts';
  import * as text from '../../lib/core/i18n/areas/donor.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import Switch from '../../lib/ui/Switch.svelte';
  import IconButton from '../../lib/ui/IconButton.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import ReportFailure from '../lesion/ReportFailure.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';
  import DonorWindow from './DonorWindow.svelte';

  let {
    open = $bindable(false),
    instant = $bindable(false),
    lang,
    regions,
    code,
    plate,
    picture,
  }: {
    open?: boolean;
    instant?: boolean;
    lang: Language;
    regions: readonly Region[];
    code: number;
    plate: DonorPlate;
    picture: ImageBitmap;
  } = $props();
  const uid = $props.id();
  const copy = $derived(lang === 'fr' ? labels.fr : labels.en);
  const donor = $derived(lang === 'fr' ? text.fr : text.en);
  let directory = $state.raw<ReadonlyMap<number, number>>();
  let title = $state<HTMLElement>();
  let search = $state<HTMLInputElement | null>(null);
  let left = $state<DonorWindow>();
  let right = $state<DonorWindow>();
  let query = $state('');
  // Sections of two donors differ in cutting plane and level.
  let same = $state(true);
  let step = $state(2);
  let outlines = $state(true);
  let ruler = $state(false);
  let pending = $state.raw<PlateChoice | null>(null);
  let failed = $state.raw<{ error: unknown } | null>(null);
  let pair = $state.raw<{ plate: DonorPlate; picture: ImageBitmap; code: number } | null>(null);
  let generation = 0;
  const choices = $derived(directory ? plateChoices(regions, directory, lang) : []);
  const first = $derived(choices.find((item) => item.code === code));
  const second = $derived(choices.find((item) => item.code === pair?.code));
  const options = $derived(matchingPlates(choices, code, query, same, lang));
  const field = $derived(pair ? commonField(plate, pair.plate, step) : plate.field_mm);

  function readIndex() {
    const token = generation;
    failed = null;
    void donorDirectory().then(
      (d) => (directory = d),
      (error: unknown) => {
        if (token !== generation) return;
        failed = { error };
        console.error(error);
      },
    );
  }
  $effect(() => {
    if (!open) return;
    readIndex();
    // Closing the dialog forgets a failed read, so opening it again retries.
    return () => {
      generation++;
      pair?.picture.close();
      pair = null;
      pending = null;
      failed = null;
    };
  });

  async function pick(item: PlateChoice) {
    const token = ++generation;
    pending = item;
    failed = null;
    try {
      const result = await readDonorPlate(item.code);
      if (token !== generation || !open) {
        result.picture.close();
        return;
      }
      if (
        result.plate.donor !== item.donor ||
        result.picture.width !== result.plate.pixels ||
        result.picture.height !== result.plate.pixels
      ) {
        result.picture.close();
        throw new Error('The donor plate and index disagree');
      }
      pair = { code: item.code, ...result };
      pending = null;
      step = 2;
      outlines = true;
      ruler = false;
    } catch (error) {
      if (token !== generation) return;
      failed = { error };
      console.error(error);
    }
    await tick();
    if (open && token === generation) title?.focus();
  }
  async function change() {
    generation++;
    pair?.picture.close();
    pair = null;
    pending = null;
    failed = null;
    query = '';
    await tick();
    search?.focus();
  }
  function recenter() {
    left?.recenter();
    right?.recenter();
  }
</script>

{#snippet failure(error: unknown, retry: () => void)}
  <ReportFailure {error} message={donor.failed} {lang} {retry} returnFocusId={title?.id} />
{/snippet}

<div class="pair">
  <Dialog bind:open bind:instant isolateKeys closeLabel={t(lang, 'footer').close}>
    {#snippet heading(id)}<h2 {id} tabindex="-1" bind:this={title}>{donor.compare}</h2>{/snippet}
    {#if open}
      <div class="content">
        {#if !directory && failed}
          {@render failure(failed.error, readIndex)}
        {:else if !directory}<p role="status">{copy.waiting}</p>
        {:else if !first || first.donor !== plate.donor || picture.width !== plate.pixels || picture.height !== plate.pixels}
          <p role="alert">{donor.failed}</p>
        {:else if pair && second}
          <div class="line">
            <strong>{donor.stain}</strong>
            <button type="button" onclick={() => void change()}>{copy.change}</button>
          </div>
          <p class="note">{copy.distinct}</p>
          <div class="toolbar">
            <div class="controls" role="group" aria-label={copy.zoom}>
              <IconButton
                icon="minus"
                label={donor.zoomOut}
                aria-disabled={step === 0 ? 'true' : undefined}
                onclick={() => {
                  if (step > 0) step--;
                }}
              />
              <span role="status">{copy.width(sectionLength(field, lang))}</span>
              <IconButton
                icon="plus"
                label={donor.zoomIn}
                aria-disabled={step === LAST_STEP ? 'true' : undefined}
                onclick={() => {
                  if (step < LAST_STEP) step++;
                }}
              />
            </div>
            <div class="controls">
              <button
                type="button"
                onclick={() => {
                  step = 0;
                  recenter();
                }}
              >
                {copy.fit}
              </button>
              <button type="button" onclick={recenter}>{copy.reset}</button>
            </div>
            <div class="controls">
              <Switch label={copy.outlines} bind:checked={outlines} />
              <Switch label={copy.ruler} bind:checked={ruler} />
            </div>
          </div>
          <p class="note">{ruler ? copy.measure : copy.pan}</p>
          {#if ruler}<p class="note">{copy.limits}</p>{/if}
          <div class="slides">
            <DonorWindow
              bind:this={left}
              {lang}
              {plate}
              {picture}
              {code}
              name={first.name}
              {field}
              {outlines}
              {ruler}
            />
            <DonorWindow
              bind:this={right}
              {lang}
              plate={pair.plate}
              picture={pair.picture}
              code={pair.code}
              name={second.name}
              {field}
              {outlines}
              {ruler}
            />
          </div>
          <div class="line note">
            <ExternalLink {lang} href="https://doi.org/10.1038/s41586-025-09708-2">
              NextBrain · Casamitjana et al. (2025)
            </ExternalLink>
            <ExternalLink {lang} href="https://doi.org/10.5522/04/24243835">
              {copy.source} · CC0
            </ExternalLink>
            <MethodsLink page="donor" {lang} />
          </div>
          <Disclosure summary={copy.method}>
            <div class="note">
              <p>{copy.methodText}</p>
              <p>{copy.limits}</p>
            </div>
          </Disclosure>
        {:else}
          <p>{copy.origin}</p>
          <div class="line note">
            <ExternalLink {lang} href="https://doi.org/10.1038/s41586-025-09708-2">
              Casamitjana et al. (2025)
            </ExternalLink>
            <ExternalLink {lang} href={ASSET_BASE + 'histology/nextbrain-donors/index.json'}>
              NextBrain · index.json
            </ExternalLink>
          </div>
          <p>
            <strong>{first.name}</strong> · {copy.donor(plate.donor)} · {donor.plane[
              plate.orientation
            ]}
          </p>
          {#if pending}
            <p>{pending.name}</p>
            {#if failed}
              {@render failure(failed.error, () => void pick(pending!))}
            {:else}
              <p role="status">{copy.waiting}</p>
            {/if}
            <button type="button" onclick={() => void change()}>{copy.back}</button>
          {:else}
            <div class="search">
              <div>
                <SearchField
                  {query}
                  bind:input={search}
                  label={copy.find}
                  controls={uid + '-list'}
                  showShortcut={false}
                  clearLabel={t(lang, 'navigator').clearSearch}
                  onquery={(v) => (query = v)}
                />
              </div>
              <Switch label={copy.same} bind:checked={same} />
            </div>
            <div class="line">
              <strong>{copy.other}</strong><span class="note" role="status">
                {copy.n(options.length)}
              </span>
            </div>
            <div id={uid + '-list'}>
              {#each options as item (item.code)}
                <button type="button" class="choice" onclick={() => void pick(item)}>
                  <span>{item.name}<span class="note">{item.group} · {item.code}</span></span>
                  <span>{copy.donor(item.donor)}</span>
                </button>
              {:else}<p class="note">{copy.noMatch}</p>{/each}
            </div>
          {/if}
        {/if}
      </div>
    {/if}
  </Dialog>
</div>

<style>
  @layer features {
    .pair :global(.dialog) {
      width: min(970px, calc(100vw - var(--space-8)));
      overflow-wrap: anywhere;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-variant-numeric: tabular-nums;
    }
    .content {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-2);
      margin-block: var(--space-3);
    }
    h2,
    p {
      margin: 0;
    }
    strong {
      font-weight: 600;
    }
    .note {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .note p {
      margin-top: var(--space-2);
    }
    .line,
    .controls,
    .toolbar,
    .search {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-3);
    }
    .line,
    .toolbar {
      justify-content: space-between;
    }
    .line.note {
      justify-content: flex-start;
    }
    button {
      min-height: var(--control-height);
      color: var(--accent);
      cursor: pointer;
      text-align: left;
      padding: 0;
      font: inherit;
      background: none;
      border: none;
    }
    .toolbar {
      border-block: 1px solid var(--border-subtle);
      padding-block: var(--space-1);
    }
    .toolbar :global(button[aria-disabled='true']) {
      opacity: 0.5;
      cursor: default;
    }
    .slides {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-4);
      align-items: start;
    }
    .search {
      align-items: end;
      gap: var(--space-2) var(--space-4);
    }
    .search > div {
      flex: 1;
      min-width: min(300px, 100%);
    }
    .search :global(.switch-field) {
      min-height: var(--control-height);
    }
    .choice {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: var(--space-2);
      align-items: center;
      width: 100%;
      border-top: 1px solid var(--border-subtle);
      padding: var(--space-2) var(--space-1);
      color: var(--text-primary);
    }
    .choice > span:last-child {
      color: var(--accent);
    }
    .choice .note {
      display: block;
    }
    @media (hover: hover) and (pointer: fine) {
      .choice:hover {
        background: var(--surface-tonal);
      }
      button:not(.choice):hover {
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .pair :global(.dialog) {
        width: 100vw;
      }
    }
    @media (max-width: 620px) {
      .controls {
        gap: var(--space-1) var(--space-2);
      }
      .toolbar {
        gap: var(--space-1) var(--space-2);
      }
      .slides {
        gap: var(--space-2);
      }
    }
    @media (max-width: 510px) {
      .controls:first-child {
        width: 100%;
        justify-content: space-between;
      }
      .slides {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-4);
      }
    }
  }
</style>
