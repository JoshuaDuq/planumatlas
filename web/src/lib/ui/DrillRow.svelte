<!--
  A list row that opens a detail (clinical.js:31-47): the name and, under it, a secondary line,
  with the one chevron trailing. A real button, so Enter and Space open it.
-->
<script lang="ts">
  import QueryMatch from './QueryMatch.svelte';

  let {
    name,
    secondary,
    source,
    query = '',
    current = false,
    onclick,
  }: {
    name: string;
    secondary?: string;
    /** A caption prefix that was not part of the searched text. */
    source?: string;
    query?: string;
    current?: boolean;
    onclick: () => void;
  } = $props();
</script>

{#snippet label(text: string)}
  {#if query}<QueryMatch {text} {query} />{:else}{text}{/if}
{/snippet}

<button
  type="button"
  class="row"
  aria-current={current ? 'true' : undefined}
  data-selected={current ? 'true' : undefined}
  {onclick}
>
  <span class="text">
    <span class="row-name">{@render label(name)}</span>
    {#if secondary}
      <span class="secondary">
        {source ? `${source} · ` : ''}{@render label(secondary)}
      </span>
    {/if}
  </span>
  <span class="chevron" aria-hidden="true"></span>
</button>

<style>
  @layer components {
    .row {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      height: auto;
      min-height: var(--row-height);
      padding: var(--space-1) var(--panel-inset);
      border: 0;
      border-radius: 0;
      background: none;
      color: var(--text-primary);
      text-align: left;
      transition: background-color var(--ui-transition) var(--ease-ui);
    }
    .text {
      display: grid;
      flex: 1;
      min-width: 0;
    }
    .row-name {
      overflow-wrap: anywhere;
    }
    .secondary {
      overflow-wrap: anywhere;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .row[aria-current='true'] .chevron {
      color: inherit;
    }
    .row:focus-visible {
      outline-offset: -2px;
    }
    /* A mouse sees the chevron on hover, focus or selection (clinical.css:7-12); touch always. */
    @media (hover: hover) and (pointer: fine) {
      .chevron {
        opacity: 0;
      }
      .row:hover .chevron {
        opacity: 1;
        transition: opacity var(--ui-transition) var(--ease-ui);
      }
      .row:focus-visible .chevron,
      .row[aria-current='true'] .chevron {
        opacity: 1;
      }
      .row:hover:not(:disabled) {
        background: var(--surface-hover);
      }
    }
    /* A pointer press tints the row at once and lets go over the colour feedback. */
    .row:active:not(:disabled, [data-selected='true'], :focus-visible) {
      background: var(--surface-pressed);
      transition-duration: 0s;
    }
  }
</style>
