<!--
  Show the query first. A single action can carry its own description, or several
  alternatives can precede the general advice. A title alone says all there is when the way on is
  elsewhere, as on the line under the search field.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import SearchBridge from './SearchBridge.svelte';

  let {
    title,
    message,
    actionLabel,
    onaction,
    actions,
  }: {
    title?: string;
    message?: string;
    actionLabel?: string;
    onaction?: () => void;
    actions?: Snippet;
  } = $props();
</script>

{#if title}
  <p
    class="empty-title"
    class:with-action={!!actions || (!!actionLabel && !!onaction)}
    class:before-actions={!!actions}
    class:alone={!message}
  >
    {title}
  </p>
{/if}
{#if actionLabel && onaction}
  <SearchBridge text={actionLabel} description={message} onclick={onaction} />
{:else}
  {@render actions?.()}
  {#if message}
    <div class="empty">
      <p>{message}</p>
    </div>
  {/if}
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
    .empty-title.alone {
      padding-bottom: var(--space-5);
    }
    .empty-title.with-action {
      padding-block: var(--space-2) var(--space-3);
      text-wrap: balance;
    }
    /* A short list needs room for its first action alongside the search field. */
    @container (max-height: 12rem) {
      .empty-title.with-action {
        padding-block: var(--space-1);
        font-size: var(--text-ui);
        line-height: var(--lh-ui);
      }
      /* The field shows the words, so the correction says enough: the title is left to be read out. */
      .empty-title.before-actions {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        overflow: hidden;
        clip-path: inset(50%);
      }
    }
  }
</style>
