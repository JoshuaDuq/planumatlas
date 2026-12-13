<!-- Preserve the spelling, accents and punctuation of the original label. -->
<script lang="ts">
  import { matchSegments } from '../core/panels/navigator.ts';

  let { text, query }: { text: string; query: string } = $props();
</script>

{#each matchSegments(text, query) as segment}
  {#if segment.match}<mark class="query-match">{segment.text}</mark>{:else}{segment.text}{/if}
{/each}

<style>
  @layer components {
    .query-match {
      background: transparent;
      color: var(--accent);
      font-weight: 600;
    }
  }
  @layer a11y {
    /* Forced colours drop the accent and the weight is barely visible: underline the match. */
    @media (forced-colors: active) {
      .query-match {
        color: inherit;
        text-decoration: underline;
        text-underline-offset: 2px;
      }
    }
  }
</style>
