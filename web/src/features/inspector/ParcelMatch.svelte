<script lang="ts">
  import type { Language } from '../../lib/types/index.ts';
  import type { Comparison, ComparisonData } from '../../lib/core/comparison/catalog.ts';
  import {
    bestParcels,
    matchFigure,
    measureMatch,
    parcelChoices,
    type MatchPart,
  } from '../../lib/core/comparison/match.ts';
  import { overlapArea } from '../../lib/core/comparison-format.ts';
  import { withUnit } from '../../lib/core/format.ts';
  import * as words from '../../lib/core/i18n/areas/parcel-match.ts';
  import { atlasSwitchLabel } from '../../lib/core/i18n/index.ts';
  import Swatch from '../../lib/ui/Swatch.svelte';

  let {
    comparison,
    data,
    lang,
    side,
    rowName,
    rowSection,
    outlineAvailable,
    active,
    busy,
    ontoggle,
    onclear,
    ondownload,
  }: {
    comparison: Comparison;
    data: ComparisonData;
    lang: Language;
    side: string;
    rowName: (id: string) => string;
    rowSection: (id: string) => string | null;
    outlineAvailable: boolean;
    active: string | null;
    busy: string | null;
    ontoggle: (key: string, meshes: readonly string[]) => void;
    onclear: () => void;
    ondownload: (ids: readonly string[]) => void;
  } = $props();

  const copy = $derived(lang === 'fr' ? words.fr : words.en);
  const choices = $derived(parcelChoices(comparison, data.totals));
  const best = $derived(bestParcels(comparison.totalAreaMm2, choices));
  // The parent keys this panel by source and partner. Keep edits across language changes.
  let custom = $state.raw<string[] | null>(null);
  const selected = $derived(custom ?? best.set);
  const result = $derived(measureMatch(comparison, data.pairs, selected));
  const parts: MatchPart[] = ['shared', 'missed', 'extra'];
  const percent = (fraction: number) => matchFigure(fraction, 'percent', lang);
  const share = (fraction: number) => withUnit(percent(fraction), '%', lang);
  const area = (value: number) => withUnit(overlapArea(value, lang), 'mm²', lang);

  function choose(ids: string[]) {
    const preview = parts.find((key) => key === (busy ?? active));
    custom = ids;
    if (!preview) return;
    onclear();
    const meshes = result.parts[preview].meshes;
    if (meshes.length) ontoggle(preview, meshes);
  }
</script>

<div class="match">
  <div class="line">
    <strong>{rowName(comparison.sourceRegionId)} · {side}</strong>
    <span class="measure">{area(comparison.totalAreaMm2)}</span>
  </div>
  {#if choices.length}
    <p>{copy.intro(atlasSwitchLabel(comparison.targetAtlas, lang))}</p>
    <div class="presets">
      <button type="button" onclick={() => choose(best.set)}>{copy.best}</button>
      <button type="button" onclick={() => choose(best.single)}>{copy.single}</button>
      <button type="button" onclick={() => choose(choices.map((row) => row.regionId))}>
        {copy.all}
      </button>
      <button type="button" onclick={() => choose([])}>{copy.clear}</button>
    </div>

    <div class="stats measure" role="status" aria-atomic="true">
      <div class="line">
        <strong>{copy.selected(selected.length)}</strong>
        <strong>Dice {matchFigure(result.dice, 'dice', lang)}</strong>
      </div>
      {#each [copy.covered, copy.inside] as title, index (title)}
        {@const fraction = index === 0 ? result.coverage : result.inside}
        <div class="line">
          <span>{title}</span><span>{fraction === null ? '—' : share(fraction)}</span>
        </div>
        <Swatch kind="bar" share={fraction ?? 0} />
      {/each}
    </div>

    {#if outlineAvailable}<p class="hint">{copy.outline}</p>{/if}
    {#each parts as key (key)}
      {@const part = result.parts[key]}
      <button
        class="line part measure"
        type="button"
        disabled={!outlineAvailable || !part.meshes.length}
        aria-pressed={active === key}
        aria-busy={busy === key}
        onclick={() => ontoggle(key, part.meshes)}
      >
        <span>{copy[key]}</span>
        <span>{area(part.areaMm2)}</span>
      </button>
    {/each}
    {#if comparison.unassignedAreaMm2 > 0}
      <p>{copy.unassigned(share(comparison.unassignedFraction))}</p>
    {/if}

    <div class="parcel columns" aria-hidden="true">
      <span>{copy.column}</span>
      <span>{copy.regionShare}</span>
      <span>{copy.parcelShare}</span>
    </div>
    {#each choices as row (row.regionId)}
      {@const included = selected.includes(row.regionId)}
      {@const section = rowSection(row.regionId)}
      <label class="parcel measure">
        <span class="name">
          <input
            type="checkbox"
            checked={included}
            onchange={() =>
              choose(
                included
                  ? selected.filter((id) => id !== row.regionId)
                  : [...selected, row.regionId],
              )}
          />
          <span>
            {rowName(row.regionId)}{#if section}<span class="section-name">{section}</span>{/if}
          </span>
        </span>
        <span>
          {percent(row.fraction)}<span class="visually-hidden">{copy.regionShare}</span>
        </span>
        <span>
          {percent(row.inside)}<span class="visually-hidden">{copy.parcelShare}</span>
        </span>
      </label>
    {/each}
    <button
      type="button"
      class="export"
      disabled={!selected.length}
      onclick={() => ondownload(selected)}
    >
      {copy.export}
    </button>
  {:else}
    <p>{copy.none}</p>
  {/if}
  <p>{copy.limits}</p>
</div>

<style>
  @layer features {
    .match {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      overflow-wrap: anywhere;
      padding-block: var(--space-2);
      color: var(--text-primary);
    }
    .line,
    .presets {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0 var(--space-2);
    }
    .line strong,
    .name {
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-weight: 600;
    }
    .match p,
    .columns,
    .section-name {
      color: var(--text-secondary);
    }
    .match p {
      margin: var(--space-1) 0;
    }
    .presets {
      margin: var(--space-2) 0;
      gap: var(--space-1);
    }
    button,
    label {
      min-height: var(--control-height);
      cursor: pointer;
    }
    button {
      font: inherit;
      border: 0;
      padding: 0;
      color: var(--accent);
      background: transparent;
      border-radius: var(--radius-control);
    }
    button:disabled {
      cursor: default;
      color: var(--text-secondary);
    }
    .presets button {
      flex: 1 0 auto;
      padding-inline: var(--space-2);
      max-width: 100%;
      background: var(--surface-tonal);
      font-weight: 500;
    }
    .stats {
      padding-block: var(--space-2);
      border-block: 1px solid var(--border-subtle);
    }
    .stats .line:not(:first-child),
    .match .hint {
      margin-top: var(--space-2);
    }
    .stats :global(.network-bar) {
      margin-top: var(--space-1);
    }
    .stats :global(.network-bar > span) {
      background: var(--accent);
    }
    .part {
      align-items: center;
      width: 100%;
      text-align: start;
      padding-inline: var(--space-1);
    }
    .part[aria-pressed='true'] {
      background: var(--accent-wash);
      box-shadow: inset 3px 0 currentColor;
      padding-inline-start: var(--space-2);
      font-weight: 600;
    }
    .parcel {
      display: grid;
      grid-template-columns: minmax(0, 1fr) repeat(2, minmax(0, 24%));
      align-items: baseline;
      gap: var(--space-1);
      text-align: end;
      padding-block: var(--space-1);
    }
    .parcel > :first-child {
      text-align: start;
    }
    label.parcel {
      align-content: center;
    }
    .columns {
      align-items: end;
      margin-top: var(--space-2);
      border-block: 1px solid var(--border-subtle);
    }
    .name {
      display: flex;
      align-items: start;
      gap: var(--space-2);
      font-weight: 400;
    }
    input {
      flex: none;
      margin: 3px 0 0;
      accent-color: var(--accent);
      cursor: pointer;
    }
    .section-name {
      display: block;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .export {
      margin-top: var(--space-1);
    }
    @media (hover: hover) and (pointer: fine) {
      button:enabled:hover,
      label:hover {
        background: var(--surface-hover);
      }
    }
    @media (pointer: coarse) {
      button,
      label {
        min-height: 44px;
      }
    }
  }
  @layer a11y {
    @media (forced-colors: active) {
      .part[aria-pressed='true'] {
        border-inline-start: 3px solid Highlight;
      }
    }
  }
</style>
