<!--
  What stands after a list's results: a correction for a misspelt search, and the hint for one that
  finds nothing. The tabs that do find the words are on the line under the field (OtherTabs), so an
  empty list then speaks for its own tab only.
-->
<script lang="ts">
  import { noMatchText, type Elsewhere } from '../core/elsewhere.ts';
  import { t } from '../core/i18n/index.ts';
  import type { Explorer, Language } from '../types/index.ts';
  import EmptyState from './EmptyState.svelte';
  import SearchBridge from './SearchBridge.svelte';

  let {
    lang,
    mode,
    query,
    others,
    noResults,
    suggestion,
    onsuggest,
  }: {
    lang: Language;
    /** The tab the list is in. */
    mode: Explorer;
    query: string;
    others: readonly Elsewhere[];
    /** The hint to show when the current list has no matches. */
    noResults?: string;
    suggestion?: string | null;
    onsuggest?: (name: string) => void;
  } = $props();
</script>

{#snippet correction()}
  {#if suggestion && onsuggest}
    {@const name = suggestion}
    <SearchBridge text={t(lang, 'functions').suggest(name)} onclick={() => onsuggest?.(name)} />
  {/if}
{/snippet}

{#if noResults}
  <EmptyState
    title={noMatchText(lang, mode, others, query.trim())}
    message={noResults}
    actions={suggestion && onsuggest ? correction : undefined}
  />
{:else}
  {@render correction()}
{/if}
