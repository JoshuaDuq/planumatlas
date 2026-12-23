<!--
  Constituent regions: trace a learning unit to its original atlas
  regions. Each is a button that opens it, but one too small for any cut, which is text. A part another
  part gathers (CA1's layers, in the hippocampus) is listed under that part alone. When the parts span
  both hemispheres each row names its side, because a midline union holds a left and a right part
  of one name (deviations/r1-constituent-side.md). A part the catalog lacks throws. It stays mounted
  so its open state survives from one selection to the next.
-->
<script lang="ts">
  import type { Language, Region } from '../../lib/types/index.ts';
  import type { RegionLabel } from '../../lib/core/catalog/labels.ts';
  import { cutAtlasesOf } from '../../lib/core/catalog/cut-labels.ts';
  import { atlasSwitchLabel, t } from '../../lib/core/i18n/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';

  let {
    region,
    lang,
    get,
    label,
    note,
    onregion,
  }: {
    region: Region | null;
    lang: Language;
    /** The catalog's entry for a region id, or null. */
    get: (id: string) => { region: Region } | null;
    /** The region's label in `lang`: it reads `lang`, so a language switch renames the parts. */
    label: (id: string) => RegionLabel;
    /** What the unit gathers, where the region's definition takes its place under the name. */
    note?: string;
    onregion: (id: string) => void;
  } = $props();

  let open = $state(false);

  const copy = $derived(t(lang, 'inspector'));
  const sides = $derived(t(lang, 'sides'));
  const entries = $derived.by(() => {
    const parts = (region?.constituent_regions ?? []).map((id) => {
      const entry = get(id);
      if (!entry) throw new Error(`Missing learning constituent: ${id}`);
      return { id, region: entry.region, label: label(id) };
    });
    const gathered = new Set(parts.flatMap((part) => part.region.constituent_regions ?? []));
    return parts.filter((part) => !gathered.has(part.id));
  });
  const opens = (part: Region) => part.kind === 'structure' || cutAtlasesOf(part).length > 0;
  const sided = $derived(new Set(entries.map((entry) => entry.region.hemisphere)).size > 1);
</script>

{#if region?.constituent_regions}
  <div class="evidence-section">
    <Disclosure
      variant="section"
      summary={copy.constituentsHeading}
      value={String(entries.length)}
      bind:open
    >
      {#if note}<p class="detail-note">{note}</p>{/if}
      <ul class="constituents-list">
        {#each entries as { id, region: part, label } (id)}
          <li>
            {#if opens(part)}
              <button type="button" onclick={() => onregion(id)}>
                {label.name}{#if sided}<span class="visually-hidden">
                    , {sides.words[part.hemisphere]}
                  </span>{/if}
              </button>
            {:else}
              <span>
                {label.name}{#if sided}<span class="visually-hidden">
                    , {sides.words[part.hemisphere]}
                  </span>{/if}
              </span>
            {/if}
            <!-- Opening a constituent switches Internal anatomy to the set that holds it. -->
            <span class="constituent-set">
              {part.kind === 'structure'
                ? atlasSwitchLabel(part.atlas!, lang)
                : copy.constituentCutOnly}
            </span>
            {#if sided}<span class="constituent-side" aria-hidden="true">
                {sides.glyphs[part.hemisphere]}
              </span>{/if}
          </li>
        {/each}
      </ul>
      <p class="detail-note">{copy.constituentsNote}</p>
    </Disclosure>
  </div>
{/if}
