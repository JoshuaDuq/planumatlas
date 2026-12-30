<!--
  Three planes of the reader's own scan side by side on black, each with its orientation letters: what
  is drawn on each (`layers`), what stands under it (`controls`), and one key for the three.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { VIEW_EDGES, VIEW_PLANES, type ViewPlane } from '../../lib/core/user-scan/view.ts';

  let {
    label,
    names,
    edges,
    layers,
    controls,
    alone = null,
    key,
  }: {
    label: string;
    names: Record<ViewPlane, string>;
    /** Whether the orientation letters show: once a scan is drawn. */
    edges: boolean;
    layers: Snippet<[ViewPlane]>;
    controls?: Snippet<[ViewPlane]>;
    /** The one plane a narrow sheet has room for, where the reader moves them. */
    alone?: ViewPlane | null;
    key: Snippet;
  } = $props();
</script>

<div class="scan-view" class:scan-view-alone={alone} role="group" aria-label={label}>
  {#each VIEW_PLANES as plane (plane)}
    {@const [top, right, bottom, left] = VIEW_EDGES[plane]}
    <figure class="scan-plane" data-alone={plane === alone || undefined}>
      <div class="scan-plane-frame">
        {@render layers(plane)}
        {#if edges}
          <span class="scan-edge" data-edge="top" aria-hidden="true">{top}</span>
          <span class="scan-edge" data-edge="right" aria-hidden="true">{right}</span>
          <span class="scan-edge" data-edge="bottom" aria-hidden="true">{bottom}</span>
          <span class="scan-edge" data-edge="left" aria-hidden="true">{left}</span>
        {/if}
      </div>
      {@render controls?.(plane)}
      <figcaption>{names[plane]}</figcaption>
    </figure>
  {/each}
  <p class="scan-key">{@render key()}</p>
</div>

<style>
  @layer features {
    /* The planes sit on true black, as a workstation shows slices, in both themes. */
    .scan-view {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      /* Apart, so that one plane's edge letter is not read with its neighbour's. */
      column-gap: var(--space-4);
      padding: var(--space-1) var(--space-2) var(--space-2);
      border-radius: var(--radius-panel);
      background: var(--scene-background);
      color: var(--overlay-ink-muted);
      --scan-white: var(--overlay-ink);
      --scan-pial: var(--overlay-accent);
    }
    .scan-plane {
      margin: 0;
      min-width: 0;
    }
    .scan-plane figcaption {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      text-align: center;
    }
    /* The orientation letters stand in a margin around each slice, never over the anatomy. */
    .scan-plane-frame {
      --scan-margin: 0.875rem;
      position: relative;
      aspect-ratio: 1;
    }
    .scan-edge {
      position: absolute;
      display: grid;
      place-items: center;
      font-size: 0.75rem;
      line-height: var(--lh-caption);
      font-weight: 500;
    }
    .scan-edge[data-edge='top'],
    .scan-edge[data-edge='bottom'] {
      inset-inline: 0;
      height: var(--scan-margin);
    }
    .scan-edge[data-edge='left'],
    .scan-edge[data-edge='right'] {
      inset-block: 0;
      width: var(--scan-margin);
    }
    .scan-edge[data-edge='top'] {
      top: 0;
    }
    .scan-edge[data-edge='bottom'] {
      bottom: 0;
    }
    .scan-edge[data-edge='left'] {
      left: 0;
    }
    .scan-edge[data-edge='right'] {
      right: 0;
    }
    /* The key belongs to the planes: under them, on their black, ruled off from the slices. */
    .scan-key {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-1) var(--space-4);
      min-height: var(--lh-caption);
      margin: var(--space-2) 0 0;
      padding-top: var(--space-2);
      border-top: 1px solid var(--overlay-border);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .scan-key :global(span) {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }
    @media (max-width: 520px) {
      /* A narrow sheet gives the width to the slices. */
      .scan-view {
        column-gap: var(--space-2);
        padding-inline: var(--space-1);
      }
      /* Planes the reader moves are read closely: one at a time, as wide as the sheet. */
      .scan-view-alone {
        grid-template-columns: minmax(0, 1fr);
      }
      .scan-view-alone .scan-plane:not([data-alone]),
      .scan-view-alone figcaption {
        display: none;
      }
    }
  }
</style>
