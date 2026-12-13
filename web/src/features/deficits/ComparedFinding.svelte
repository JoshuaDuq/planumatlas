<script lang="ts">
  import type { ClinicalCatalog } from '../../lib/core/clinical/catalog.ts';
  import type { FindingUse } from '../../lib/core/clinical/compare.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { Language } from '../../lib/types/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import FindingEvidence from './FindingEvidence.svelte';

  let { use, clinical, lang }: { use: FindingUse; clinical: ClinicalCatalog; lang: Language } =
    $props();
  const text = $derived(t(lang, 'clinical'));
  const context = $derived(
    use.citation
      ? text[use.citation.role]
      : use.finding.mappings.length
        ? text.laterality[use.finding.laterality]
        : null,
  );
  let open = $state(false);
</script>

<Disclosure summary={use.finding.title[lang]} value={context ? '· ' + context : null} bind:open>
  {#if open}
    <div class="detail">
      <FindingEvidence association={use.finding} {clinical} {lang} />
    </div>
  {/if}
</Disclosure>

<style>
  @layer features {
    .detail {
      margin-block: var(--space-2) var(--space-4);
      padding-inline-start: var(--space-3);
      border-inline-start: 2px solid var(--border-control);
    }
  }
</style>
