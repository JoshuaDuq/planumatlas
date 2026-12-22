<!--
  The region inspector's linked deficits (clinical.js:332-350): the deficits mapped on the selected
  region or on anatomy it shares (`involved`), those with the most supporting studies first, under one
  disclosure whose value names two and counts them. The cortical findings are mapped on one atlas: a region of another
  has instead the mapped regions it overlaps, each opening that region. Their deficits are never
  listed as its own.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { RegionOverlaps } from '../../lib/core/catalog/region-overlaps.ts';
  import { percent } from '../../lib/core/format.ts';
  import { atlasSwitchLabel, t } from '../../lib/core/i18n/index.ts';
  import {
    deficitsByStudies,
    overlappingEvidence,
    relatedRegionVisible,
  } from '../../lib/core/panels/clinical.ts';
  import { namesValue } from '../../lib/core/panels/inspector.ts';
  import type { View } from '../../lib/state/view.svelte.ts';
  import type { DeficitsExplorer } from './explorer.svelte.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import { FOCUS_TARGETS, requestFocus } from '../../lib/ui/focus.ts';
  import LinkRow, { linkHeads } from '../../lib/ui/LinkRow.svelte';

  let {
    explorer,
    view,
    overlaps = null,
    label,
    onregion,
  }: {
    explorer: DeficitsExplorer;
    view: View;
    /** What the region reaches through another atlas; null until it is in, and where none is published. */
    overlaps?: RegionOverlaps | null;
    /** A region's name in the reader's language. */
    label: (id: string) => string;
    /** Opens a region, on its own atlas. */
    onregion: (id: string) => Promise<unknown>;
  } = $props();

  const lang = $derived(view.lang);
  const copy = $derived(t(lang, 'clinical'));
  const inspector = $derived(t(lang, 'inspector'));
  const regionId = $derived(view.selectedRegion?.id ?? null);
  const linked = $derived(regionId ? deficitsByStudies(explorer, regionId, lang) : []);
  const evidence = $derived(
    regionId && !linked.length ? overlappingEvidence(explorer, overlaps, regionId) : [],
  );
  const visible = $derived(
    relatedRegionVisible(view.selectedRegion, linked.length || evidence.length),
  );
  const atlas = $derived(atlasSwitchLabel('destrieux', lang));

  /**
   * Focus goes to the region opened. Its atlas replaces the one on screen, which clears the selection
   * on the way and leaves focus on the tab, so it is not stranded for `rescueFocus` to find.
   */
  async function openRegion(id: string) {
    await onregion(id);
    if (view.selectedRegion?.id !== id) return;
    await tick();
    requestFocus(FOCUS_TARGETS.regionTitle);
  }
</script>

<section class="related evidence-section" hidden={!visible}>
  {#if visible}
    <Disclosure
      variant="section"
      summary={inspector.lead.deficits}
      value={linked.length
        ? namesValue(linked.map(({ deficit }) => deficit.name[lang]))
        : copy.mappedOn(atlas)}
    >
      {#if evidence.length}<p class="mapped-note">{copy.mappedOnNote(atlas)}</p>{/if}
      {#if linked.length}{@render linkHeads([inspector.heads.studies])}{/if}
      <ul role="list">
        {#each linked as { deficit, studies } (deficit.id)}
          <li>
            <LinkRow
              name={deficit.name[lang]}
              secondary={deficit.domain[lang]}
              figures={[{ label: inspector.heads.studies, value: String(studies) }]}
              onclick={() => explorer.openDeficit(deficit.id)}
            />
          </li>
        {/each}
        {#each evidence as { region, share, deficits } (region)}
          <li>
            <LinkRow
              name={label(region)}
              secondary={`${copy.holdsShare(percent(share, lang))} · ${copy.results(deficits)}`}
              onclick={() => void openRegion(region)}
            />
          </li>
        {/each}
      </ul>
    </Disclosure>
  {/if}
</section>

<style>
  @layer features {
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .mapped-note {
      margin: 0 0 var(--space-1);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      text-wrap: pretty;
    }
  }
</style>
