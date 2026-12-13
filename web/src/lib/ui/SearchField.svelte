<!--
  A native search input with a visible label
  (WCAG 3.3.2), a `/` hint, and one clear control (the browser's own is hidden).
  Not a combobox: the list under it is plain buttons. Escape with text clears it and keeps
  focus; with none it is left to the page's Escape cascade.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    query,
    label,
    action,
    clearLabel,
    showShortcut,
    controls,
    onquery,
    input = $bindable(null),
  }: {
    query: string;
    label: string;
    /** Optional action alongside the field label, before the input in tab order. */
    action?: Snippet;
    clearLabel: string;
    showShortcut: boolean;
    /** The id of the list the field filters. */
    controls: string;
    onquery: (value: string) => void;
    input?: HTMLInputElement | null;
  } = $props();

  const uid = $props.id();

  function onkeydown(event: KeyboardEvent) {
    if (event.isComposing || event.key !== 'Escape' || query === '') return;
    // Marked handled: the page's own Escape would otherwise go on to clear the selection.
    event.preventDefault();
    onquery('');
  }

  function clear() {
    onquery('');
    input?.focus();
  }
</script>

<div class="label-row">
  <label class="search-label" for="{uid}-field">{label}</label>
  {@render action?.()}
</div>
<div class="search-box">
  <svg
    class="affordance"
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
  <input
    bind:this={input}
    id="{uid}-field"
    type="search"
    autocomplete="off"
    spellcheck="false"
    aria-controls={controls}
    value={query}
    oninput={(event) => onquery(event.currentTarget.value)}
    {onkeydown}
  />
  {#if query.trim() !== ''}
    <button type="button" class="search-clear" aria-label={clearLabel} onclick={clear}>
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  {:else if showShortcut}
    <kbd class="shortcut" aria-hidden="true">/</kbd>
  {/if}
</div>

<style>
  @layer features {
    .label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      column-gap: var(--space-2);
      overflow-wrap: anywhere;
    }
    .search-box {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
    }
    .affordance {
      position: absolute;
      left: 10px;
      color: var(--text-tertiary);
      pointer-events: none;
    }
    .search-clear {
      position: absolute;
      inset-block: 0;
      right: var(--space-1);
      margin-block: auto;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--text-tertiary);
      cursor: pointer;
    }
    .shortcut {
      position: absolute;
      right: 6px;
      padding: 0 6px;
      pointer-events: none;
    }
    :global(:root[data-single-keys='off']) .shortcut {
      display: none;
    }
    @media (hover: hover) and (pointer: fine) {
      .search-clear:hover {
        color: var(--text-primary);
        background: var(--surface-hover);
      }
    }
    @media (pointer: coarse), (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .search-clear {
        width: 44px;
        height: 44px;
        right: 0;
      }
      input {
        padding-right: 44px;
      }
      .shortcut {
        display: none;
      }
    }
  }
  @layer a11y {
    @media (forced-colors: active) {
      input:focus-visible {
        outline-color: Highlight;
        border-color: Highlight;
      }
    }
  }
</style>
