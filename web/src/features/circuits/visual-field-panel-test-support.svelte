<!-- Fixture for the visual field map's first opening: the panel as the detail view mounts it, once its chunk has loaded. Not shipped. -->
<script lang="ts">
  import type { VisualFieldExplorer } from './visual-field-explorer.svelte.ts';
  import { visualFieldPanel } from './visual-field-panel.svelte.ts';

  let { model }: { model: VisualFieldExplorer } = $props();
  const Panel = $derived(visualFieldPanel.component);
</script>

{#if Panel}
  <Panel {model} />
{/if}
