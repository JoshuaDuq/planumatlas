<!--
  A coordinate's Julich-Brain probabilities, the last part of its report: each area's probability at
  the entered point, from Julich-Brain's maps in their own template. They belong to the coordinate, so
  they follow the sphere's shares on this brain under a heading of their own.
-->
<script module lang="ts">
  import type { Probability } from '../../lib/core/coordinates/julich-probabilities.ts';
  import type { JulichTable } from '../../lib/types/index.ts';

  /** Where the report's reading stands; `other-space` names the template the coordinate was given in. */
  export type JulichReading =
    | { status: 'other-space'; space: string }
    | { status: 'loading' }
    | { status: 'error'; error: unknown }
    | { status: 'ready'; table: JulichTable; rows: Probability[] };
</script>

<script lang="ts">
  import { julichName } from '../../lib/core/catalog/julich-labels.ts';
  import * as words from '../../lib/core/i18n/areas/julichProbabilities.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import { sharePercent } from '../../lib/core/lesion/report.ts';
  import type { Language } from '../../lib/types/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import Swatch from '../../lib/ui/Swatch.svelte';
  import ReportFailure from './ReportFailure.svelte';

  let { reading, lang, retry }: { reading: JulichReading; lang: Language; retry: () => void } =
    $props();

  const copy = $derived(lang === 'fr' ? words.fr : words.en);
  const sides = $derived(t(lang, 'sides').words);
  let open = $state(true);
</script>

<h3 class="lesion-heading">{copy.heading}</h3>
<div class="evidence-section lesion-first-section">
  <Disclosure variant="section" summary={copy.section} bind:open>
    {#if reading.status === 'other-space'}
      <p class="detail-note">{copy.otherSpace(reading.space)}</p>
    {:else if reading.status === 'loading'}
      <p class="detail-note" role="status">{copy.loading}</p>
    {:else if reading.status === 'error'}
      <ReportFailure error={reading.error} message={copy.failed} {lang} {retry} />
    {:else}
      <p class="detail-note">{copy.note}</p>
      {#if reading.rows.length}
        <ul class="network-list">
          {#each reading.rows as { area, probability } (`${area.name}:${area.hemisphere}`)}
            <li class="network-row lesion-row">
              <span class="network-row-name">
                {julichName(area.name, lang)}
                <span class="lesion-row-volume">
                  {sides[area.hemisphere]}{area.kind === 'gap' ? ` · ${copy.gap}` : ''}
                </span>
              </span>
              <Swatch kind="bar" share={probability} />
              <span class="network-share measure">{sharePercent(probability, lang)}</span>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="detail-note">{copy.none(sharePercent(reading.table.display_floor, lang))}</p>
      {/if}
      <p class="detail-note">{copy.differs}</p>
      <p class="detail-note">{copy.source(reading.table.version)}</p>
    {/if}
  </Disclosure>
</div>
