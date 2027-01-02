<!--
  The brainstem in one NextBrain donor: Luxol fast blue sections from midbrain to medulla, with the
  donor's own labels outlined and numbered as in the list under the picture. It opens on the level
  that suits the region (`start`), or on the one a search found (`asked`); pointing at a row, or
  pressing it or the outline, marks that structure and names it on the picture. The last picture
  stays until the next one is read.
-->
<script lang="ts">
  import type { Language } from '../../lib/types/index.ts';
  import {
    readBrainstemLevel,
    structureAt,
    type BrainstemLevel,
  } from '../../lib/core/catalog/brainstem-sections.ts';
  import * as sectionCopy from '../../lib/core/i18n/areas/brainstem-sections.ts';
  import * as donorCopy from '../../lib/core/i18n/areas/donor.ts';
  import IconButton from '../../lib/ui/IconButton.svelte';
  import ReportFailure from '../lesion/ReportFailure.svelte';
  import PlateFrame from './PlateFrame.svelte';
  import { sectionRequest, type SectionRequest } from '../../lib/state/section-request.svelte.ts';

  let {
    lang,
    region,
    open,
    start,
    asked = null,
    levels,
  }: {
    lang: Language;
    region: string;
    open: boolean;
    start: string;
    /** The structure a search found: its level is shown, with it marked. */
    asked?: SectionRequest | null;
    levels: readonly string[];
  } = $props();

  const copy = $derived(lang === 'fr' ? sectionCopy.fr : sectionCopy.en);
  const donor = $derived(lang === 'fr' ? donorCopy.fr : donorCopy.en);

  // The reader's level, until a region that opens on another one is selected.
  let wanted = $derived(asked?.level ?? start);
  let shown = $state.raw<{ id: string; level: BrainstemLevel; picture: ImageBitmap } | null>(null);
  let failed = $state.raw<{ id: string; error: unknown } | null>(null);
  let pressed = $derived(shown && asked?.level === shown.id ? asked.structure : null);
  let pointed = $state<string | null>(null);
  let live = true;

  const position = $derived(levels.indexOf(wanted));
  const level = $derived(shown?.level);
  const marked = $derived(pointed ?? pressed);
  /** Where a structure's number stands, if it is one of the section's. */
  const placeOf = (structure: string | null) => {
    const at = level?.structures.find(({ id }) => id === structure)?.at;
    return at ? { x: at[0], y: at[1] } : null;
  };
  /** Where the zoom goes. */
  const target = $derived(placeOf(pressed));
  const name = $derived.by(() => {
    const place = placeOf(marked);
    return place && { ...place, text: copy.structures[marked!]! };
  });

  $effect(() => {
    const id = wanted;
    if (!open || shown?.id === id || failed?.id === id) return;
    readBrainstemLevel(id).then(
      (result) => {
        // The reader may have stepped on, or the section unmounted, meanwhile.
        if (!live || id !== wanted) return result.picture.close();
        shown?.picture.close();
        shown = { id, ...result };
        pointed = null;
      },
      (error: unknown) => {
        failed = { id, error };
        console.error(error);
      },
    );
  });

  $effect(() => () => {
    live = false;
    shown?.picture.close();
  });

  $effect(() => {
    if (!open) return;
    sectionRequest.show({ region, level: wanted, structure: pressed });
    return () => sectionRequest.show(null);
  });

  let figure = $state<HTMLElement>();
  $effect(() => {
    if (asked && shown?.id === asked.level) figure?.scrollIntoView({ block: 'nearest' });
  });

  // Closing the section forgets a failed read, so opening it again retries.
  $effect(() => {
    if (!open) failed = null;
  });

  const press = (id: string) => (pressed = pressed === id ? null : id);

  function step(by: number) {
    const next = levels[position + by];
    if (!next) return;
    failed = null;
    wanted = next;
  }
</script>

<div class="level" role="group" aria-label={copy.level}>
  <IconButton
    icon="previous"
    label={copy.previous}
    data-tooltip={copy.previous}
    aria-disabled={position === 0 ? 'true' : undefined}
    onclick={() => step(-1)}
  />
  <p aria-live="polite">
    <strong>{copy.levels[wanted]}</strong>
    <span>{copy.progress(position + 1, levels.length)}</span>
  </p>
  <IconButton
    icon="next"
    label={copy.next}
    data-tooltip={copy.next}
    aria-disabled={position === levels.length - 1 ? 'true' : undefined}
    onclick={() => step(1)}
  />
</div>
{#if failed?.id === wanted}
  <ReportFailure error={failed.error} message={donor.failed} {lang} retry={() => (failed = null)} />
{:else if shown && level}
  <figure bind:this={figure} aria-busy={shown.id !== wanted}>
    {#key shown}
      <PlateFrame
        {lang}
        label={copy.picture(copy.levels[shown.id]!, level.donor)}
        picture={shown.picture}
        plate={{ pixels: level.pixels, field_mm: level.field_mm, up: 'A', right: 'R' }}
        {target}
        {name}
        onpress={(x, y) => {
          const id = structureAt(level.structures, x, y);
          if (id) press(id);
        }}
      >
        {#snippet outlines(unit)}
          {#each level.structures as { id, outline } (id)}
            <g class={[marked && marked !== id && 'faint']}>
              <path class="outline-halo" d={outline} />
              <path class="outline" d={outline} />
            </g>
          {/each}
          {#each level.structures.filter(({ id }) => id === marked) as { id, outline } (id)}
            <path class="outline marked" d={outline} />
          {/each}
          {#each level.structures as { id, at }, index (id)}
            <text
              class={[marked && marked !== id && 'faint']}
              x={at[0]}
              y={at[1]}
              font-size={12 * unit}
              stroke-width={3 * unit}
            >
              {index + 1}
            </text>
          {/each}
        {/snippet}
      </PlateFrame>
    {/key}
    <figcaption>
      <p>
        <strong>{donor.notThisBrain}</strong>
        {donor.donor(level.donor, level.side)}
        {copy.outlines}
      </p>
      <p class="plate-meta">{donor.stain} · {donor.plane.axial}</p>
    </figcaption>
    <ol aria-label={copy.outlined}>
      {#each level.structures as { id }, index (id)}
        <li>
          <button
            type="button"
            aria-pressed={pressed === id}
            onclick={() => press(id)}
            onpointerenter={(event) => event.pointerType === 'mouse' && (pointed = id)}
            onpointerleave={() => (pointed = null)}
          >
            <span class="number">{index + 1}</span>
            {copy.structures[id]}
          </button>
        </li>
      {/each}
    </ol>
  </figure>
  <p class="detail-note">
    {donor.source(level.case.replace('-', '‑'), level.block, level.section)}
  </p>
{:else}
  <div class="plate-wait" aria-hidden="true"></div>
{/if}

<style>
  @layer features {
    .level {
      display: grid;
      grid-template-columns: var(--control-height) 1fr var(--control-height);
      align-items: center;
      margin-top: var(--space-1);
    }
    .level p {
      margin: 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      text-align: center;
      color: var(--text-secondary);
    }
    .level strong {
      display: block;
      color: var(--text-primary);
      font-weight: 600;
    }
    .level span {
      font-variant-numeric: tabular-nums;
    }
    .level :global(.icon-button) {
      height: var(--control-height);
    }
    /* A step past either end turns away without leaving the Tab order (CircuitStepper.svelte). */
    .level :global(.icon-button[aria-disabled='true']) {
      background: none;
      color: color-mix(in srgb, var(--text-tertiary) 55%, transparent);
      cursor: default;
    }
    figure {
      margin: var(--space-1) 0 0;
    }
    .plate-wait {
      aspect-ratio: 1;
      margin-top: var(--space-1);
      border-radius: var(--radius-control);
      background: var(--mpr-canvas);
    }
    .outline,
    .outline-halo {
      fill: none;
      stroke-linejoin: round;
      vector-effect: non-scaling-stroke;
    }
    .outline {
      stroke: var(--scene-outline);
      stroke-width: 1px;
    }
    .outline-halo {
      stroke: color-mix(in srgb, var(--overlay-halo-core) 55%, transparent);
      stroke-width: 2.5px;
    }
    .outline.marked {
      fill: color-mix(in srgb, var(--overlay-accent) 30%, transparent);
      stroke-width: 2px;
    }
    .faint {
      opacity: 0.45;
    }
    text {
      fill: var(--overlay-ink);
      stroke: var(--overlay-halo-core);
      paint-order: stroke fill;
      stroke-linejoin: round;
      font-weight: 600;
      text-anchor: middle;
      dominant-baseline: central;
      user-select: none;
    }
    ol {
      margin: var(--space-2) 0 0;
      padding: 0;
      list-style: none;
    }
    li button {
      display: flex;
      gap: var(--space-2);
      width: 100%;
      min-height: 28px;
      padding: var(--space-1) var(--space-2);
      border: 0;
      border-radius: var(--radius-control);
      background: none;
      color: var(--text-primary);
      font: inherit;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      text-align: left;
      cursor: pointer;
    }
    li button[aria-pressed='true'] {
      background: var(--surface-tonal);
      color: var(--accent);
      font-weight: 600;
    }
    .number {
      flex: none;
      min-width: 1.25em;
      color: var(--text-secondary);
      font-variant-numeric: tabular-nums;
    }
    @media (hover: hover) and (pointer: fine) {
      li button:hover:not([aria-pressed='true']) {
        background: var(--surface-hover);
      }
    }
    @media (pointer: coarse) {
      li button {
        align-items: center;
        min-height: 44px;
      }
    }
    figcaption {
      margin-top: var(--space-2);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    figcaption strong {
      color: var(--text-primary);
      font-weight: 600;
    }
    .plate-meta {
      margin-top: var(--space-1);
    }
  }

  @layer a11y {
    @media (forced-colors: active) {
      .level :global(.icon-button[aria-disabled='true']) {
        color: GrayText;
      }
    }
  }
</style>
