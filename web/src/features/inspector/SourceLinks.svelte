<!--
  The papers behind a section, as its last line: each opens its DOI in a new tab.
-->
<script lang="ts">
  import { t } from '../../lib/core/i18n/index.ts';
  import type { Language } from '../../lib/types/index.ts';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';

  let {
    lang,
    sources,
  }: {
    lang: Language;
    /** A paper without a published link is left out. */
    sources: readonly { label: string; href: string | undefined }[];
  } = $props();

  const linked = $derived(sources.filter(({ href }) => href));
</script>

{#if linked.length}
  <div class="stimulation-sources">
    {#each linked as { label, href } (href)}
      <a {href} target="_blank" rel="noopener noreferrer">
        {label}<span class="visually-hidden">
          {` ${t(lang, 'link').newTab}`}
        </span>{@render iconGraphic('external-link')}
      </a>
    {/each}
  </div>
{/if}
