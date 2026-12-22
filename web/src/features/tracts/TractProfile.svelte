<!--
  A tract's profile, the Tracts tab's detail: its name, how many streamlines
  this tracking run has on each side or segment and, once drawn, their lengths; the cortical regions
  its ends reach; MRI with tracts; how the ends were counted, last. Data first, method after.
  Under the counts, the streamlines another tract also holds and what this bundle leaves out.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { TractEnds } from '../../lib/core/diffusion/ends.ts';
  import { grouped, percent, withUnit, decimal } from '../../lib/core/format.ts';
  import { en, fr } from '../../lib/core/i18n/areas/tract-profile.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import { regionWithSide } from '../../lib/core/lesion/report.ts';
  import { bundleName, isWhole, lengthSummary, tractRowName } from '../../lib/core/tracts.ts';
  import type { TractRow } from '../../lib/core/tracts.ts';
  import type { Engine, TractBundle as LoadedBundle } from '../../lib/engine/api.ts';
  import type { Language } from '../../lib/types/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';

  let {
    row,
    ends,
    lang,
    tracts,
    label,
    onOpenMri,
  }: {
    row: TractRow;
    ends: TractEnds;
    lang: Language;
    tracts: Pick<Engine['tracts'], 'snapshot'>;
    label: (id: string) => { name: string };
    /** Absent where the tracts are another subject's, which this brain's MRI cannot draw. */
    onOpenMri?: (event: MouseEvent) => void;
  } = $props();

  const text = $derived(t(lang, 'diffusion'));
  const sides = $derived(t(lang, 'sides'));
  const name = $derived(tractRowName(row, lang));
  const segmented = $derived(!row.sided && !isWhole(row));
  type Member = TractRow['members'][number];
  // The part each member is: its side, its segment's name, or the whole callosum.
  const part = (member: Member) =>
    row.sided
      ? sides.capitalized[member.part as 'left' | 'right']
      : isWhole(row)
        ? text.whole
        : bundleName(member.bundle, lang).slice(name.length).trim();
  let snapshot = $state.raw<LoadedBundle[]>(untrack(() => tracts.snapshot()));
  /** The engine is not reactive: the owner calls this when what is drawn changes. */
  export function refresh() {
    snapshot = tracts.snapshot();
  }
  const drawn = $derived(new Map(snapshot.filter((b) => b.visible).map((b) => [b.catalogId, b])));
  const floor = $derived(percent(ends.minimum_share, lang));
  const words = $derived(lang === 'fr' ? fr : en);
  const note = $derived(
    row.key in words.notes ? words.notes[row.key as keyof typeof words.notes] : null,
  );
  /** Another tract that holds streamlines of this one, with the count on each side. */
  const shared = $derived.by(() => {
    const [left, right] = row.members.map(({ bundle }) => ends.bundles[bundle.id]!.shared[0]);
    if (!left || !right) return null;
    const tract = left[0].replace(/-left$/, '') as keyof typeof words.tracts;
    return words.shared(words.tracts[tract], grouped(left[1]), grouped(right[1]));
  });
  const filtered = $derived(
    row.members.some(({ bundle }) => {
      const metrics = drawn.get(bundle.id);
      return metrics && metrics.shown < metrics.total;
    }),
  );

  // A shared count describes each segment only if the length filter also leaves the same number.
  function segmentCount(member: Member) {
    const total = ends.bundles[member.bundle.id]!.ends / 2;
    const metrics = drawn.get(member.bundle.id);
    return text.streamlines(
      metrics && metrics.shown < metrics.total ? metrics.shown : total,
      total,
    );
  }
  const sharedCount = $derived.by(() => {
    if (!segmented) return null;
    const counts = row.members.map(segmentCount);
    return new Set(counts).size === 1 ? counts[0] : null;
  });
  function lengths(member: Member) {
    const metrics = drawn.get(member.bundle.id);
    if (!metrics) return null;
    return metrics.shown ? lengthSummary(metrics, text, lang) : text.noShown;
  }

  let heading = $state<HTMLElement>();
  export function focusHeading() {
    heading?.focus();
  }
</script>

{#snippet runs()}
  <ul class="runs">
    {#each row.members as member (member.bundle.id)}
      {@const count = ends.bundles[member.bundle.id]!.ends / 2}
      {@const metrics = drawn.get(member.bundle.id)}
      <li>
        {text.profileRun(
          part(member),
          text.streamlines(metrics && metrics.shown < metrics.total ? metrics.shown : count, count),
        )}{#if metrics}{' · '}{metrics.shown
            ? lengthSummary(metrics, text, lang)
            : text.noShown}{/if}
      </li>
    {/each}
  </ul>
{/snippet}

<div class="tract-profile" data-tract={row.key}>
  <h2 class="tract-name" tabindex="-1" bind:this={heading}>{name}</h2>
  {#if sharedCount}
    <p class="runs">{text.profileRun(text.perSegment, sharedCount)}</p>
  {:else if !segmented}
    {@render runs()}
  {/if}
  {#if shared}<p class="runs">{shared}</p>{/if}
  {#if note}<p class="runs">{note}</p>{/if}
  <section class="ends">
    <h3>{text.endsHeading}</h3>
    {#if filtered}<p class="note scope">{text.endsUnfiltered}</p>{/if}
    {#snippet endpoints(member: Member)}
      {@const regions = ends.bundles[member.bundle.id]!.regions}
      {#if regions.length}
        <ul class="end-list">
          {#each regions as [region, share] (region)}
            <li>
              <span class="end-name">{regionWithSide(region, label(region).name, lang)}</span>
              <span class="end-share">{percent(share, lang)}</span>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="note">{text.endsNone(floor)}</p>
      {/if}
    {/snippet}
    {#if segmented}
      <div class="segments">
        {#each row.members as member (member.bundle.id)}
          <Disclosure
            variant="section"
            summary={sharedCount
              ? part(member)
              : text.profileRun(part(member), segmentCount(member))}
            value={lengths(member)}
          >
            {@render endpoints(member)}
          </Disclosure>
        {/each}
      </div>
    {:else}
      {#each row.members as member (member.bundle.id)}
        {#if row.members.length > 1}<h4>{part(member)}</h4>{/if}
        {@render endpoints(member)}
      {/each}
    {/if}
  </section>
  {#if onOpenMri}
    <button type="button" class="primary" onclick={onOpenMri}>{text.mriOpen}</button>
  {/if}
  <p class="note method">
    {text.endsNote(withUnit(decimal(ends.radius_mm, 0, lang), 'mm', lang), floor)}
  </p>
</div>

<style>
  @layer features {
    .tract-profile {
      padding: var(--panel-inset);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .tract-name {
      font-size: var(--text-headline);
      font-weight: 600;
      letter-spacing: -0.02em;
      line-height: var(--lh-title);
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }
    .runs,
    .end-list {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .runs {
      margin-top: var(--space-2);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
    }
    .ends {
      margin-top: var(--space-6);
    }
    .ends h3 {
      margin-bottom: var(--space-2);
      font-size: var(--text-ui);
      font-weight: 600;
    }
    .ends h4 {
      margin: var(--space-3) 0 var(--space-1);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      font-weight: 600;
      line-height: var(--lh-caption);
    }
    .scope {
      margin-bottom: var(--space-3);
    }
    .segments > :global(details) {
      margin: 0;
      border-top: 1px solid var(--border-subtle);
      scroll-margin-block: var(--space-1);
    }
    .segments :global(summary) {
      min-height: var(--control-height);
      padding-block: var(--space-2);
      overflow-wrap: anywhere;
      font-weight: 500;
    }
    .segments :global(.summary-value) {
      display: block;
      line-height: var(--lh-caption);
    }
    .segments .end-list li:last-child {
      border-bottom: 0;
    }
    .end-list {
      border-top: 1px solid var(--border-subtle);
    }
    .end-list li {
      display: flex;
      align-items: baseline;
      gap: var(--space-3);
      min-height: var(--row-height);
      padding: var(--space-1) 0;
      border-bottom: 1px solid var(--border-subtle);
    }
    .end-name {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .end-share {
      flex: none;
      font-size: var(--text-caption);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }
    .primary {
      margin-top: var(--space-6);
      min-height: var(--control-height);
      padding: 0 var(--space-3);
      border-radius: var(--radius-control);
      background: var(--primary-fill);
      color: var(--primary-ink);
      font-weight: 500;
    }
    @media (hover: hover) and (pointer: fine) {
      .primary:hover {
        background: var(--primary-fill-hover);
      }
    }
    .note {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .method {
      margin-top: var(--space-4);
    }
  }
</style>
