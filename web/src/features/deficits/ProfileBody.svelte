<!--
  What a profile says under its heading and meta line. Mounted once per open
  deficit, so the evidence the reader opened survives a language change and does not carry over to
  another deficit.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { ClinicalAssociation, ClinicalDeficit } from '../../lib/core/clinical/types.ts';
  import { count } from '../../lib/core/format.ts';
  import { findingsNote, t } from '../../lib/core/i18n/index.ts';
  import { namesValue } from '../../lib/core/panels/inspector.ts';
  import type { Language, Rgb } from '../../lib/types/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import LinkRow from '../../lib/ui/LinkRow.svelte';
  import { stillShown } from '../../lib/ui/still-shown.ts';
  import MethodsLink from '../info/MethodsLink.svelte';
  import DeepToggle from '../sections/DeepToggle.svelte';
  import LinkedMriButton from '../sections/LinkedMriButton.svelte';
  import Association from './Association.svelte';
  import DeficitCircuits, { type CircuitLinks } from './DeficitCircuits.svelte';
  import type { DeficitsExplorer } from './explorer.svelte.ts';

  let {
    explorer,
    circuits,
    deficit,
    lang,
    side,
    colours,
    absent,
    selectedFinding,
  }: {
    explorer: DeficitsExplorer;
    circuits: CircuitLinks;
    deficit: ClinicalDeficit;
    lang: Language;
    /** The one side every finding shares, said under the heading; null when they differ. */
    side: string | null;
    /** Each finding's colour on the brain; empty while the deficit is not painted. */
    colours: ReadonlyMap<string, Rgb>;
    /** The findings with no region drawn in this view. */
    absent: ReadonlySet<string>;
    selectedFinding: string | null;
  } = $props();

  const clinical = $derived(explorer.deps.clinical);
  const anatomy = $derived(explorer.deps.anatomy);
  const text = $derived(t(lang, 'clinical'));
  const found = $derived(clinical.forDeficit(deficit.id));
  const maps = $derived(explorer.checkedMaps(deficit.id, lang));
  /**
   * The one deficit the stroke cohort scores, and the region its profile opens them on: two of its
   * findings map it, and people with each main type of aphasia have it damaged.
   */
  const STROKE_CASES = { deficit: 'aphasia', region: 'destrieux:left:34' };
  /** That region, named with its side; null for any other deficit and without a cohort. */
  const casesRegion = $derived.by(() => {
    // The catalog rebuilds its labels when the language changes.
    void lang;
    if (deficit.id !== STROKE_CASES.deficit || !explorer.deps.strokeCases.available) return null;
    const entry = anatomy.get(STROKE_CASES.region);
    if (!entry) throw new Error(`Unknown region: ${STROKE_CASES.region}`);
    return `${entry.label.name} · ${t(lang, 'sides').capitalized[entry.region.hemisphere]}`;
  });

  async function openStrokeCases(trigger: HTMLButtonElement) {
    if (await explorer.openRegion(STROKE_CASES.region, trigger)) explorer.deps.strokeCases.reveal();
  }

  let Comparison = $state<typeof import('./EvidenceComparison.svelte').default>();
  let comparison = $state<{ launch: (event: MouseEvent) => void }>();
  let compareButton = $state<HTMLButtonElement>();

  async function compare(event: MouseEvent) {
    const shown = stillShown(event);
    Comparison ??= (await import('./EvidenceComparison.svelte')).default;
    await tick();
    // The reader may have left this profile during the download.
    if (shown()) comparison?.launch(event);
  }
  let findings: HTMLElement;
  const rowOf = (id: string) =>
    findings.querySelector<HTMLElement>(`[data-association="${CSS.escape(id)}"] summary`)!;

  /** The open finding: the one shown alone on the brain, or one with nothing to show alone there. */
  let reading = $derived(selectedFinding);

  /** One finding is open at a time. The one before it closes above, so the pressed row is held in place. */
  async function setOpen({ id, mappings }: ClinicalAssociation, open: boolean) {
    if (open === (reading === id)) return;
    const top = rowOf(id).getBoundingClientRect().top;
    const alone = open && found.length > 1 && mappings.length ? id : null;
    if (alone !== selectedFinding) explorer.deps.excursions.pickPaint(alone);
    reading = open ? id : null;
    await tick();
    const { scroller } = explorer.refs;
    if (scroller) scroller.scrollTop += rowOf(id).getBoundingClientRect().top - top;
  }

  // Chosen in the stage key, a finding opens here too, and its row is brought into view.
  $effect(() => {
    if (selectedFinding) rowOf(selectedFinding).scrollIntoView({ block: 'nearest' });
  });
</script>

<p class="note caveat">{findingsNote(lang, text.referenceOnly)}</p>
<div class="actions">
  <LinkedMriButton {lang} onopen={explorer.openMri} />
  <button
    type="button"
    class="compare"
    bind:this={compareButton}
    aria-haspopup="dialog"
    onclick={compare}
  >
    {text.compare}
  </button>
  {#if explorer.deps.excursions.beneath}
    <DeepToggle
      {lang}
      beneath={explorer.deps.excursions.beneath}
      ontoggle={explorer.deps.excursions.showBeneathCortex}
    />
  {/if}
</div>
{#if Comparison && compareButton}
  <Comparison bind:this={comparison} {explorer} {deficit} {lang} trigger={compareButton} />
{/if}
<p class="summary">{deficit.summary[lang]}</p>
<section bind:this={findings}>
  <div class="findings-heading">
    <h3>{text.evidenceKind}</h3>
    <span class="tally">{count(found.length, 'finding', lang)}</span>
  </div>
  {#each found as association (association.id)}
    <Association
      {association}
      {lang}
      color={colours.get(association.id) ?? null}
      absent={absent.has(association.id)}
      sideOnRow={!side}
      bind:open={() => reading === association.id, (open) => void setOpen(association, open)}
      opening={explorer.opening}
      {clinical}
      prose={explorer.deps.prose}
      {anatomy}
      onregion={(id, trigger) => void explorer.openRegion(id, trigger)}
    />
  {/each}
</section>
<div class="index">
  <DeficitCircuits model={circuits} deficit={deficit.id} {lang} />
  {#if maps.length}
    <Disclosure
      variant="section"
      summary={text.checkedMaps}
      value={namesValue(maps.map(({ name }) => name))}
    >
      <ul>
        {#each maps as map (map.id)}
          <li><LinkRow name={map.name} onclick={() => explorer.openFunction(map.id)} /></li>
        {/each}
      </ul>
    </Disclosure>
  {/if}
  {#if casesRegion}
    <div class="cases" data-stroke-cases>
      <LinkRow
        name={t(lang, 'strokeCases').heading}
        secondary={casesRegion}
        unavailable={explorer.opening}
        onclick={(event) => void openStrokeCases(event.currentTarget)}
      />
    </div>
  {/if}
</div>
<div class="profile-notes">
  <p class="note sources">
    {text.sources} · {text.revised}{lang === 'fr' ? '\u202f:' : ':'}
    {clinical.revised}
  </p>
  <p class="note methods"><MethodsLink page="deficits" {lang} /></p>
</div>

<style>
  @layer features {
    p,
    ul,
    h3 {
      margin: 0;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-top: var(--space-3);
    }
    .actions > :global(button) {
      margin: 0;
    }
    /* Quiet beside the tonal commands, as More is on a region. */
    .compare {
      min-height: var(--control-height);
      padding: var(--space-1) var(--space-3);
      border: 0;
      border-radius: var(--radius-control);
      background: none;
      color: var(--text-secondary);
      cursor: pointer;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    @media (hover: hover) and (pointer: fine) {
      .compare:hover {
        background: var(--surface-hover);
        color: var(--text-primary);
      }
    }
    @media (pointer: coarse) {
      .compare {
        min-height: 44px;
      }
    }
    .summary {
      margin-top: var(--space-4);
      text-wrap: pretty;
    }
    .findings-heading {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-3);
      margin-top: var(--space-5);
      padding-bottom: var(--space-2);
      border-bottom: 1px solid var(--border-subtle);
    }
    h3 {
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 600;
      line-height: var(--lh-ui);
    }
    .tally {
      flex: none;
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
    }
    /* Where the evidence leads: closed rows, ruled as a region's sections are. */
    .index:has(:global(details)) {
      margin-top: var(--space-4);
    }
    .index :global(details) {
      margin-top: 0;
      border-bottom: 1px solid var(--border-subtle);
    }
    .index :global(details[open]) {
      padding-bottom: var(--space-3);
    }
    .index :global(summary) {
      min-height: var(--row-height);
      padding-block: var(--space-2);
      font-weight: 500;
    }
    .cases {
      border-bottom: 1px solid var(--border-subtle);
    }
    .note {
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .caveat {
      margin-top: var(--space-2);
      text-wrap: pretty;
    }
    .profile-notes {
      margin-top: var(--space-5);
    }
    .profile-notes > .note + .note {
      margin-top: var(--space-2);
    }
    .sources {
      color: var(--text-tertiary);
    }
    ul {
      padding: 0;
      list-style: none;
    }
  }
</style>
