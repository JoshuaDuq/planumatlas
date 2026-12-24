<!--
  The region inspector's linked deficits: the deficits mapped on the selected
  region or on anatomy it shares (`involved`), those with the most supporting studies first, under one
  disclosure whose value names two and counts them. The cortical findings are mapped on one atlas: a region of another
  has instead the mapped regions it overlaps, each with the share it holds and its own deficits under it;
  its value then names that atlas.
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
  import ShowAll from '../../lib/ui/ShowAll.svelte';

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
    regionId && !linked.length ? overlappingEvidence(explorer, overlaps, regionId, lang) : [],
  );
  /** Each deficit under the overlapped regions once, in the order they list them. */
  const mapped = $derived([
    ...new Set(evidence.flatMap(({ linked: on }) => on.map(({ deficit }) => deficit.name[lang]))),
  ]);
  /** Deficits first listed under each region a region of another atlas overlaps. */
  const OVERLAP_ROWS = 3;
  let unfolded = $state.raw<ReadonlySet<string>>(new Set());
  $effect.pre(() => {
    void regionId;
    unfolded = new Set();
  });
  let list = $state<HTMLElement>();
  /** "Show all" leaves as it adds the rest: the first row it added takes focus in its place. */
  async function showAll(region: string) {
    unfolded = new Set([...unfolded, region]);
    await tick();
    list
      ?.querySelector(`[data-overlap="${CSS.escape(region)}"]`)
      ?.querySelectorAll<HTMLElement>('.link-row')
      [OVERLAP_ROWS]?.focus();
  }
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

{#snippet deficits(rows: ReturnType<typeof deficitsByStudies>)}
  <ul role="list">
    {#each rows as { deficit, studies, group } (deficit.id)}
      <li>
        <LinkRow
          name={deficit.name[lang]}
          secondary={deficit.domain[lang]}
          figures={[
            { label: inspector.heads.group, value: String(group) },
            { label: inspector.heads.cases, value: String(studies - group) },
          ]}
          onclick={() => explorer.openDeficit(deficit.id)}
        />
      </li>
    {/each}
  </ul>
{/snippet}

<section class="related evidence-section" hidden={!visible}>
  {#if visible}
    <Disclosure
      variant="section"
      summary={inspector.lead.deficits}
      value={linked.length
        ? namesValue(linked.map(({ deficit }) => deficit.name[lang]))
        : `${namesValue(mapped)} ${copy.viaAtlas(atlas)}`}
    >
      {#if evidence.length}<p class="mapped-note">{copy.mappedOnNote(atlas)}</p>{/if}
      {@render linkHeads([inspector.heads.group, inspector.heads.cases])}
      {#if linked.length}{@render deficits(linked)}{/if}
      <div bind:this={list}>
        {#each evidence as { region, share, linked: found } (region)}
          <div class="overlap" data-overlap={region}>
            <p class="overlap-head">
              <button type="button" onclick={() => void openRegion(region)}>{label(region)}</button>
              <span>{copy.holdsShare(percent(share, lang))}</span>
            </p>
            {@render deficits(unfolded.has(region) ? found : found.slice(0, OVERLAP_ROWS))}
            {#if found.length > OVERLAP_ROWS && !unfolded.has(region)}
              <ShowAll
                label={t(lang, 'navigator').showAll(found.length)}
                inset={false}
                onclick={() => void showAll(region)}
              />
            {/if}
          </div>
        {/each}
      </div>
      <p class="detail-note">{copy.studyDesigns}</p>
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
    /* A region of the findings' atlas, over its deficits. */
    .overlap-head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0 var(--space-2);
      margin: var(--space-3) 0 0;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
    }
    .overlap-head button {
      height: auto;
      min-height: 24px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--accent);
      font: inherit;
      font-weight: 600;
      text-align: start;
      cursor: pointer;
    }
    @media (hover: hover) and (pointer: fine) {
      .overlap-head button:hover {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (pointer: coarse) {
      .overlap-head button {
        min-height: 44px;
      }
    }
  }
</style>
