<!-- Fixture for the Circuits tests: the pieces as I1 composes them in the panel's `<aside>` (own keys, decision 7), with the live region the panel announces through. Not shipped. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { RegionOverlaps } from '../../lib/core/catalog/region-overlaps.ts';
  import { attachAnnouncer } from '../../lib/ui/announcer.svelte.ts';
  import CircuitList from './CircuitList.svelte';
  import CircuitNotes from './CircuitNotes.svelte';
  import CircuitProfile from './CircuitProfile.svelte';
  import CircuitStatus from './CircuitStatus.svelte';
  import CircuitStepper from './CircuitStepper.svelte';
  import RelatedCircuits from './RelatedCircuits.svelte';
  import VisualFieldMap from './VisualFieldMap.svelte';
  import type { World } from './circuits-test-world.ts';
  import type { StudyTools } from './landmark-sections.ts';

  let {
    world,
    study,
    overlaps,
  }: { world: World; study?: StudyTools; overlaps?: RegionOverlaps | null } = $props();

  let announcer: HTMLElement;
  onMount(() => attachAnnouncer(announcer));
  const model = $derived(world.explorer);
</script>

<div
  bind:this={announcer}
  role="status"
  aria-live="polite"
  class="visually-hidden"
  id="announcer"
></div>
<aside aria-label="Panels" data-own-keys>
  <div class="bar"><CircuitStepper {model} /></div>
  <CircuitList {model} showShortcut={true} elsewhere={() => []} onElsewhere={() => {}} />
  <div class="detail">
    <CircuitProfile {model} {study} />
    <VisualFieldMap model={model.map} />
    <CircuitStatus {model} />
    <!-- Stands for RegionDetail, which reads the same flag. -->
    <div class="region" data-landmark-selected={model.landmarkSelected}>
      <h2 tabindex="-1">{model.selectedRegion?.id ?? 'No region'}</h2>
    </div>
    <CircuitNotes {model} deficitName={(id) => world.clinical.get(id).name[model.lang]} />
    <RelatedCircuits {model} {overlaps} />
  </div>
</aside>

<style>
  @layer features {
    .bar {
      display: flex;
      height: var(--tab-height);
    }
  }
</style>
