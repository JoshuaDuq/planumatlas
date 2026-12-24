<!--
  A link in a profile or a region's detail: a primary-ink row on the text
  column whose name underlines on hover, with an optional colour mark and a second line. Figures
  stand in columns at its end, under the heads `linkHeads` draws from the same labels.
-->
<script module lang="ts">
  export { linkHeads };
</script>

<script lang="ts">
  import Swatch from './Swatch.svelte';

  let {
    name,
    nameLang,
    secondary,
    colour,
    figures = [],
    unavailable = false,
    onclick,
  }: {
    name: string;
    /** The name's language where it differs from the page's. */
    nameLang?: string;
    secondary?: string;
    colour?: string;
    /** Each figure under its column's head, which holds the unit. */
    figures?: { label: string; value: string }[];
    /** Says so and keeps focus; the caller ignores the press. */
    unavailable?: boolean;
    onclick: (event: MouseEvent & { currentTarget: HTMLButtonElement }) => void;
  } = $props();
</script>

{#snippet linkHeads(labels: string[])}
  <p class="heads" aria-hidden="true">
    {#each labels as label (label)}<span class="figure">{label}</span>{/each}
  </p>
{/snippet}

<button
  type="button"
  class="link-row"
  class:single={!secondary}
  aria-disabled={unavailable ? 'true' : undefined}
  {onclick}
>
  {#if colour}<span class="mark"><Swatch {colour} /></span>{/if}
  <span class="text">
    <span class="name" lang={nameLang}>{name}</span>
    {#if secondary}<span class="secondary">{secondary}</span>{/if}
  </span>
  {#each figures as { label, value } (label)}
    <!-- The head's words, out of sight, name the figure. -->
    <span class="figure"><span class="visually-hidden">{` ${label} `}</span>{value}</span>
  {/each}
  <span class="chevron" aria-hidden="true"></span>
</button>

<style>
  @layer features {
    .link-row {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      height: auto;
      --link-row-height: var(--row-height);
      min-height: var(--link-row-height);
      margin: 0;
      padding: var(--space-1) 0;
      border: 0;
      border-radius: 0;
      background: none;
      color: var(--text-primary);
      text-align: left;
      font-weight: 400;
      cursor: pointer;
    }
    /* Figures stand on the name's first line, so a row of one line is centred by its padding. */
    .link-row.single {
      padding-block: max(var(--space-1), (var(--link-row-height) - var(--lh-ui)) / 2);
    }
    .link-row[aria-disabled='true'] {
      color: var(--text-tertiary);
      cursor: default;
    }
    .link-row:focus-visible {
      outline-offset: 0;
    }
    .mark {
      flex: none;
      align-self: flex-start;
      margin: calc((var(--lh-ui) - 10px) / 2) 1px 0;
    }
    .mark :global(.network-swatch) {
      margin-top: 0;
    }
    .text {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-width: 0;
    }
    .name {
      font-weight: 500;
      line-height: var(--lh-ui);
      overflow-wrap: anywhere;
    }
    .secondary {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    .heads {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
      margin: 0;
      /* The rows' chevron and its gap. */
      padding: var(--space-1) calc(12px + var(--space-2)) var(--space-1) 0;
      border-bottom: 1px solid var(--border-subtle);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    /* One width in the heads and the rows, so a column keeps its right edge; a longer head reaches left. */
    .figure {
      flex: none;
      align-self: flex-start;
      min-width: 2.5rem;
      line-height: var(--lh-ui);
      font-variant-numeric: tabular-nums;
      text-align: right;
      white-space: nowrap;
    }
    /* The chevron always shows, as on the circuit rows, so the row reads as a link. */
    @media (hover: hover) and (pointer: fine) {
      .link-row:hover:not([aria-disabled='true']) .name {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (pointer: coarse) {
      .link-row {
        --link-row-height: 44px;
      }
    }
  }
</style>
