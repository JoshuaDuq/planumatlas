<!--
  The guided circuits whose record names the open deficit, one row each. As from a region's detail
  (RelatedCircuits), a row opens the circuit's first landmark in the Circuits tab; its Previous leads
  to the whole route.
-->
<script module lang="ts">
  import type { Circuit } from '../../lib/core/learning/catalog.ts';

  /** What the Circuits tab gives a deficit's profile. */
  export interface CircuitLinks {
    circuits: readonly Circuit[];
    openLandmark: (circuitId: string, index: number) => Promise<unknown>;
  }
</script>

<script lang="ts">
  import { t } from '../../lib/core/i18n/index.ts';
  import type { Language } from '../../lib/types/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import LinkRow from '../../lib/ui/LinkRow.svelte';

  let {
    model,
    deficit,
    lang,
  }: {
    model: CircuitLinks;
    deficit: string;
    lang: Language;
  } = $props();

  const named = $derived(model.circuits.filter((circuit) => circuit.deficit === deficit));
</script>

{#if named.length}
  <section data-deficit-circuits>
    <Disclosure
      variant="section"
      summary={t(lang, 'circuits').ofDeficit}
      value={String(named.length)}
    >
      <ul>
        {#each named as circuit (circuit.id)}
          <li>
            <LinkRow
              name={circuit.name[lang]}
              onclick={() => void model.openLandmark(circuit.id, 0)}
            />
          </li>
        {/each}
      </ul>
    </Disclosure>
  </section>
{/if}

<style>
  @layer features {
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
  }
</style>
