<!-- Offer a correction first, then matching tabs. Keep general tips and dataset limits below. -->
<script lang="ts">
  import { bridgeText, type Elsewhere } from '../core/elsewhere.ts';
  import { t } from '../core/i18n/index.ts';
  import type { Explorer, Language } from '../types/index.ts';
  import EmptyState from './EmptyState.svelte';
  import SearchBridge from './SearchBridge.svelte';

  let {
    lang,
    query,
    others,
    onElsewhere,
    noResults,
    suggestion,
    onsuggest,
  }: {
    lang: Language;
    query: string;
    others: Elsewhere[];
    onElsewhere: (mode: Explorer, query: string) => void | Promise<void>;
    /** The hint to show when the current list has no matches. */
    noResults?: string;
    suggestion?: string | null;
    onsuggest?: (name: string) => void;
  } = $props();
</script>

{#snippet actions()}
  {#if suggestion && onsuggest}
    {@const name = suggestion}
    <SearchBridge text={t(lang, 'functions').suggest(name)} onclick={() => onsuggest?.(name)} />
  {/if}
  {#each others as other (other.mode)}
    <SearchBridge
      text={bridgeText(lang, other, query.trim())}
      onclick={() => onElsewhere(other.mode, query)}
    />
  {/each}
{/snippet}

{#if noResults}
  <EmptyState
    title={t(lang, 'navigator').noMatch(query.trim())}
    message={noResults}
    actions={(suggestion && onsuggest) || others.length ? actions : undefined}
  />
{:else}
  {@render actions()}
{/if}
