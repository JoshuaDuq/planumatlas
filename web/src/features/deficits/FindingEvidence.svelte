<script lang="ts">
  import type { ClinicalCatalog } from '../../lib/core/clinical/catalog.ts';
  import type { ClinicalAssociation } from '../../lib/core/clinical/types.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { ClinicalProseStore } from '../../lib/state/clinical-prose.svelte.ts';
  import type { Language } from '../../lib/types/index.ts';
  import EvidenceProse from './EvidenceProse.svelte';
  import Publication from './Publication.svelte';

  let {
    association,
    clinical,
    prose,
    lang,
  }: {
    association: ClinicalAssociation;
    clinical: ClinicalCatalog;
    prose: ClinicalProseStore;
    lang: Language;
  } = $props();
  const text = $derived(t(lang, 'clinical'));
</script>

<p class="note">{association.network[lang]}</p>
<EvidenceProse {prose} {lang}>
  {#snippet children({ associations, references })}
    {@const finding = associations[association.id]}
    <h5>{text.studyFinding}</h5>
    <p>{finding.finding[lang]}</p>
    <h5>{text.limits}</h5>
    <p>{finding.limitation[lang]}</p>
    <h5>{text.mapping}</h5>
    <p class="note">{finding.mapping_note[lang]}</p>
    <h5>{text.evidence}</h5>
    {#each association.evidence as { reference, role } (reference)}
      <Publication
        reference={clinical.reference(reference)}
        prose={references[reference]}
        {role}
        {lang}
      />
    {/each}
  {/snippet}
</EvidenceProse>

<style>
  @layer features {
    p {
      margin: 0;
    }
    .note {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    h5 {
      margin: var(--space-4) 0 var(--space-1);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      font-weight: 600;
      line-height: var(--lh-caption);
    }
    h5 + :global(.publication) {
      margin-top: var(--space-2);
    }
  }
</style>
