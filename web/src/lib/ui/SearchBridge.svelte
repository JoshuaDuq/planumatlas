<!--
  A quiet way on from a list or a profile: another atlas or tab with matches, or a corrected
  spelling (clinical.js:23-30). Ruled off from what precedes it.
-->
<script lang="ts">
  let { text, description, onclick }: { text: string; description?: string; onclick: () => void } =
    $props();
</script>

<button type="button" class="search-bridge" class:detailed={!!description} {onclick}>
  <span class="copy">
    <span class="label">{text}</span>
    {#if description}<span class="description measure">{description}</span>{/if}
  </span>
  <span class="chevron" aria-hidden="true"></span>
</button>

<style>
  @layer components {
    /* clinical.css:68-90,114: a link styled as a row, so no hover ground behind its underline. */
    .search-bridge {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      height: auto;
      min-height: var(--row-height);
      margin: 0;
      padding: var(--space-1) var(--panel-inset);
      border: 0;
      border-top: 1px solid var(--border-subtle);
      border-radius: 0;
      background: none;
      color: var(--accent);
      text-align: left;
      font-weight: 400;
      line-height: var(--lh-ui);
    }
    .copy {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .search-bridge.detailed {
      padding-block: var(--space-2);
    }
    .detailed .copy {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      flex-wrap: wrap;
      column-gap: var(--space-2);
    }
    .detailed .label {
      font-weight: 600;
    }
    .description {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .chevron {
      color: inherit;
    }
    .search-bridge:focus-visible {
      outline-offset: -2px;
    }
    @media (hover: hover) and (pointer: fine) {
      .search-bridge:hover:not(:disabled) {
        background: none;
      }
      .search-bridge:hover .label {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
  }
</style>
