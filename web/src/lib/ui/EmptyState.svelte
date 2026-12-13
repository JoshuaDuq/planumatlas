<!--
  An empty list (clinical.js:506, functions.js:447, navigator.js:415-430): a title that names the
  query, a sentence that says where the other matches are, and an optional link-styled action.
-->
<script lang="ts">
  import SearchBridge from './SearchBridge.svelte';

  let {
    title,
    message,
    actionLabel,
    onaction,
  }: { title?: string; message: string; actionLabel?: string; onaction?: () => void } = $props();
</script>

{#if title}<p class="empty-title" class:with-action={!!actionLabel && !!onaction}>{title}</p>{/if}
{#if actionLabel && onaction}
  <SearchBridge text={actionLabel} description={message} onclick={onaction} />
{:else}
  <div class="empty">
    <p>{message}</p>
  </div>
{/if}

<style>
  @layer components {
    .empty {
      padding: var(--panel-inset);
      color: var(--text-secondary);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .empty-title + .empty {
      padding-top: var(--space-1);
    }
    .empty-title {
      padding: var(--space-5) var(--panel-inset) 0;
      font-size: var(--text-title);
      font-weight: 600;
      line-height: var(--lh-title);
      overflow-wrap: anywhere;
    }
    .empty-title.with-action {
      padding-block: var(--space-2) var(--space-3);
      text-wrap: balance;
    }
  }
</style>
