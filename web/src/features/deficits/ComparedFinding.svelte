<script lang="ts">
  import type { ClinicalCatalog } from '../../lib/core/clinical/catalog.ts';
  import type { FindingUse } from '../../lib/core/clinical/compare.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import { findingSide } from '../../lib/core/panels/clinical.ts';
  import type { ClinicalProseStore } from '../../lib/state/clinical-prose.svelte.ts';
  import type { Language } from '../../lib/types/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import { evidenceBasis } from './evidence-basis.ts';
  import FindingEvidence from './FindingEvidence.svelte';

  let {
    use,
    clinical,
    prose,
    lang,
  }: {
    use: FindingUse;
    clinical: ClinicalCatalog;
    prose: ClinicalProseStore;
    lang: Language;
  } = $props();
  const text = $derived(t(lang, 'clinical'));
  /** What the paper does for the finding; under a region or alone, its side and what it rests on. */
  const context = $derived(
    use.citation
      ? text[use.citation.role]
      : [
          use.finding.mappings.length && text.laterality[findingSide(use.finding)],
          evidenceBasis(use.finding, clinical.reference, lang),
        ]
          .filter(Boolean)
          .join(' · '),
  );
  let open = $state(false);
</script>

<Disclosure summary={use.finding.title[lang]} value={'· ' + context} bind:open>
  {#if open}
    <div class="detail">
      <FindingEvidence association={use.finding} {clinical} {prose} {lang} />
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
