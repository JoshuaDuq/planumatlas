<!--
  The open deficit's profile, for the workspace's detail slot. The heading and
  the meta line stay mounted while no deficit is open, so the status region exists before its text
  changes and the change is announced. What follows them is
  mounted once per deficit (ProfileBody).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { visibilityOf } from '../../lib/core/catalog/visibility.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import { findingSide, sharedSide, stageMessage } from '../../lib/core/panels/clinical.ts';
  import { paintKind } from '../../lib/core/state/paint.ts';
  import type { View } from '../../lib/state/view.svelte.ts';
  import StatusLine from '../../lib/ui/StatusLine.svelte';
  import type { CircuitLinks } from './DeficitCircuits.svelte';
  import type { DeficitsExplorer } from './explorer.svelte.ts';
  import { loadProfileBody, profileBodyPanel } from './profile-body.svelte.ts';
  import { stageCounts } from './profile-meta.ts';

  let {
    explorer,
    circuits,
    view,
    hidden = false,
  }: {
    explorer: DeficitsExplorer;
    circuits: CircuitLinks;
    view: View;
    hidden?: boolean;
  } = $props();

  const ProfileBody = $derived(profileBodyPanel.component);
  // Ready before a deficit is chosen, and for a link that opens on one.
  const shown = $derived(view.explorer === 'deficits');
  $effect(() => {
    if (!shown) return;
    void loadProfileBody();
    // The download's own state must not run this again.
    untrack(() => explorer.deps.prose.load());
  });

  const clinical = $derived(explorer.deps.clinical);
  const anatomy = $derived(explorer.deps.anatomy);
  const lang = $derived(view.lang);
  const text = $derived(t(lang, 'clinical'));
  const deficit = $derived(
    view.explorer === 'deficits' && view.selectedDeficit
      ? clinical.get(view.selectedDeficit)
      : null,
  );
  const found = $derived(deficit ? clinical.forDeficit(deficit.id) : []);
  /** Empty while the brain does not wear the deficit's colours: a masthead choice or a stroke case replaced them. */
  const colours = $derived(
    new Map(
      deficit && paintKind(view.paint) === 'deficit'
        ? clinical.paint(deficit.id).findings.map((f) => [f.association.id, f.color])
        : [],
    ),
  );
  /** The findings with no region drawn now, hatched as in the stage key. */
  const absent = $derived(
    new Set(
      found
        .filter(
          ({ mappings }) =>
            !mappings
              .flatMap(({ region }) => [region, ...clinical.standIns(region)])
              .some((id) => visibilityOf(anatomy.get(id)!.region, view).visible),
        )
        .map(({ id }) => id),
    ),
  );
  const side = $derived(sharedSide(found.map(findingSide)));

  /** Counted from what is drawn now, so the meta line stays true as the reader hides, cuts or isolates. */
  const meta = $derived.by(() => {
    if (!deficit) return '';
    const mapped = clinical.mappedRegions(deficit.id);
    const ids = view.paint ? mapped.filter((id) => view.paint!.colors.has(id)) : mapped;
    const counts = stageCounts(
      ids,
      (id) =>
        clinical.drawnAs(id, view.detail).map((drawn) => {
          const entry = anatomy.get(drawn);
          if (!entry) throw new Error(`Unknown region: ${drawn}`);
          return entry.region;
        }),
      view,
      Boolean(view.paint),
    );
    const shown = text.regionsMarked(counts.shown, counts.total, counts.coloured);
    return stageMessage(text, {
      opening: explorer.opening,
      busy: explorer.busy,
      error: explorer.actionError,
      failure: explorer.failure,
      operation: explorer.operation,
      lang,
      status: side ? `${text.laterality[side]} · ${shown}` : shown,
    });
  });
</script>

<div class="clinical-profile" hidden={hidden || !deficit}>
  <div class="clinical-content">
    <h2
      class="clinical-profile-name"
      tabindex="-1"
      data-deficit={deficit?.id}
      bind:this={explorer.refs.heading}
    >
      {deficit?.name[lang]}
    </h2>
    <StatusLine class={explorer.actionError ? 'meta error' : 'meta'} text={meta} />
    {#if deficit && ProfileBody}
      {#key deficit.id}
        <ProfileBody
          {explorer}
          {circuits}
          {deficit}
          {lang}
          {side}
          {colours}
          {absent}
          selectedFinding={view.selectedFinding}
        />
      {/key}
    {/if}
  </div>
</div>

<style>
  @layer features {
    .clinical-content {
      padding: var(--panel-inset);
      font-size: var(--text-ui);
      line-height: var(--lh-prose);
      overflow-wrap: normal;
    }
    /* Headline, a close meta line, then the definition and its attached caveat. */
    .clinical-profile-name {
      margin: 0;
      scroll-margin-block: var(--space-1);
      font-size: var(--text-headline);
      font-weight: 600;
      letter-spacing: -0.02em;
      line-height: var(--lh-title);
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }
    .clinical-content :global(.meta) {
      margin: var(--space-2) 0 0;
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
    }
    .clinical-content :global(.meta.error) {
      color: var(--danger);
    }
  }
</style>
