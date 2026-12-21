<!--
  The guided circuits that pass through the selected region (viewer/ui/panels/circuits.js:229-257,
  index.html:423), for `RegionDetail`'s `relatedCircuits` slot: one row per landmark, outside the
  Circuits tab only. A row opens that lesson at that landmark, in the Circuits tab. The landmarks the
  region is, holds or lies in come first; then those of another atlas it overlaps, each row saying by
  how much. Not a landmark region (deviations/x3-no-landmarks.md). The visible words "Name 2 of 5" are
  the start of the row's name, which a hidden "Landmark" completes (WCAG 2.5.3,
  deviations/x3-label-in-name.md).
-->
<script lang="ts">
  import type { RegionOverlaps } from '../../lib/core/catalog/region-overlaps.ts';
  import { decimal, percent } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import type { CircuitExplorer } from './circuits-explorer.svelte.ts';
  import { relatedCircuits, type OverlappedLandmark } from './circuits-view.ts';

  let {
    model,
    overlaps = null,
  }: {
    model: CircuitExplorer;
    /** What the region reaches through another atlas; null until it is in, and where none is published. */
    overlaps?: RegionOverlaps | null;
  } = $props();

  const copy = $derived(t(model.lang, 'circuits'));
  const grouped = $derived(relatedCircuits(model.related, model.relatedByOverlap(overlaps)));

  /** The larger of the two shares: a small area inside a large landmark holds little of it. */
  function relation({ circuit, index, held, within }: OverlappedLandmark) {
    const { code, name } = model.regionLabel(circuit.steps[index]!.region);
    const say = held >= within ? copy.landmarkHeld : copy.withinLandmark;
    return say(percent(Math.max(held, within), model.lang), code ? copy.area(code) : name);
  }
</script>

{#snippet row(
  circuit: OverlappedLandmark['circuit'],
  index: number,
  overlap: OverlappedLandmark | null,
  sub: boolean,
)}
  <button
    type="button"
    class={['circuit-link', { 'circuit-sublink': sub }]}
    data-landmark-circuit={circuit.id}
    data-landmark-step={index}
    aria-disabled={model.busy ? 'true' : undefined}
    onclick={() => model.openLandmark(circuit.id, index)}
  >
    <span class="link-text">
      <span class="link-name">{(sub ? circuit.steps[index]! : circuit).name[model.lang]}</span>
      {#if overlap}<span class="link-relation">{relation(overlap)}</span>{/if}
    </span>
    <span class="link-step">{copy.stepShort(index, circuit.steps.length)}</span>
    <span class="visually-hidden">
      {`, ${sub ? `${circuit.name[model.lang]}, ` : ''}${copy.landmark}`}
    </span>
    <span class="chevron" aria-hidden="true"></span>
  </button>
{/snippet}

{#if grouped.length}
  <div class="related evidence-section">
    <Disclosure
      variant="section"
      summary={copy.inCircuits}
      value={decimal(grouped.length, 0, model.lang)}
    >
      <ul class="links" role="list">
        {#each grouped as { circuit, landmarks } (circuit.id)}
          {#if landmarks.length === 1}
            {@const { index, overlap } = landmarks[0]!}
            <li>{@render row(circuit, index, overlap, false)}</li>
          {:else}
            <li class="circuit-group">
              <p class="circuit-group-name">{circuit.name[model.lang]}</p>
              <ul class="circuit-substeps" role="list">
                {#each landmarks as { index, overlap } (index)}
                  <li>{@render row(circuit, index, overlap, true)}</li>
                {/each}
              </ul>
            </li>
          {/if}
        {/each}
      </ul>
    </Disclosure>
  </div>
{/if}

<style>
  @layer features {
    .links,
    .circuit-substeps {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .circuit-group {
      padding-block: var(--space-2) var(--space-1);
    }
    .circuit-group-name {
      margin: 0 0 var(--space-1);
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
      overflow-wrap: anywhere;
    }
    .circuit-substeps {
      padding-left: var(--space-3);
      border-left: 1px solid var(--border-subtle);
    }
    .circuit-sublink {
      min-height: 28px;
      padding-block: var(--space-1);
      color: var(--text-secondary);
    }
    .circuit-sublink .link-name {
      font-weight: 400;
    }
    .circuit-link {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      min-height: var(--row-height);
      height: auto;
      margin: 0;
      padding: var(--space-2) 0;
      border: 0;
      border-radius: 0;
      background: none;
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 400;
      line-height: var(--lh-ui);
      text-align: left;
    }
    .circuit-link:focus-visible {
      outline-offset: -2px;
    }
    .circuit-link[aria-disabled='true'] {
      color: var(--text-tertiary);
      cursor: default;
    }
    .link-text {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-width: 0;
    }
    .link-name {
      font-weight: 500;
      overflow-wrap: anywhere;
    }
    .link-relation {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    .link-step {
      flex: none;
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    @media (hover: hover) and (pointer: fine) {
      .circuit-link:hover:not([aria-disabled='true']) {
        color: var(--accent-hover);
      }
      .circuit-link:hover:not([aria-disabled='true']) .link-name {
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (pointer: coarse) {
      .circuit-link {
        min-height: 44px;
      }
    }
  }
</style>
