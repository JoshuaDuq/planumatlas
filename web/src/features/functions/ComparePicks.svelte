<!-- A checked row may be filtered out of the current results. Keep it removable here. -->
<script lang="ts">
  import { t } from '../../lib/core/i18n/index.ts';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import type { FunctionExplorer } from './functions-explorer.svelte.ts';

  let { model, picks }: { model: FunctionExplorer; picks: { id: string; name: string }[] } =
    $props();
  const copy = $derived(t(model.lang, 'functions'));

  // Keyboard users can replace a pick immediately. A touch must not summon the phone keyboard.
  function removePick(id: string, event: MouseEvent) {
    model.togglePick(id);
    if (isKeyboardActivation(event)) model.focusSearch();
  }
</script>

<span class="compare-choices">
  {#each picks as { id, name } (id)}
    <button
      type="button"
      class="compare-remove"
      aria-label={copy.compareRemove(name)}
      data-tooltip={copy.compareRemove(name)}
      onclick={(event) => removePick(id, event)}
    >
      {@render iconGraphic('close')}
      <span>{name}</span>
    </button>
  {/each}
</span>

<style>
  @layer features {
    .compare-choices {
      display: block;
    }
    .compare-remove {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      min-height: var(--control-height);
      padding: var(--space-1) 0;
      border: 0;
      border-radius: var(--radius-control);
      background: none;
      color: var(--text-primary);
      font: inherit;
      text-align: left;
    }
    .compare-remove :global(svg) {
      flex: none;
      width: 14px;
      height: 14px;
      color: var(--accent);
    }
    .compare-remove:focus-visible {
      outline-offset: -2px;
    }
    @media (hover: hover) and (pointer: fine) {
      .compare-remove:hover {
        background: var(--surface-hover);
      }
    }
    .compare-remove:active {
      background: var(--surface-pressed);
    }
  }
</style>
