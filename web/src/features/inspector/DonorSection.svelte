<!--
  Donor tissue: for a NextBrain label, a Luxol fast blue section from one of NextBrain's five donor
  hemispheres, with that donor's own label outlined. A brainstem region without a plate of its own
  shows one donor's sections from midbrain to medulla instead (BrainstemSections.svelte). The caption
  says first that the section is another person's brain. RegionDetail imports this component only for
  a region that may have one (donor-region.ts), so it and its copy stay off the first visit; the
  indexes load then, a picture when the section opens. It stays mounted so its open state survives
  from one selection to the next.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Language, Region } from '../../lib/types/index.ts';
  import {
    brainstemIndex,
    brainstemLevelOf,
    type BrainstemIndex,
  } from '../../lib/core/catalog/brainstem-sections.ts';
  import {
    donorCode,
    donorSectionCodes,
    outlineCentre,
    readDonorPlate,
    type DonorPlate,
  } from '../../lib/core/catalog/donor-sections.ts';
  import { mayHaveDonorTissue } from '../../lib/core/catalog/donor-region.ts';
  import * as donorCopy from '../../lib/core/i18n/areas/donor.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import { FOCUS_TARGETS, rescueFocus } from '../../lib/ui/focus.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { stillShown } from '../../lib/ui/still-shown.ts';
  import ReportFailure from '../lesion/ReportFailure.svelte';
  import BrainstemSections from './BrainstemSections.svelte';
  import PlateFrame from './PlateFrame.svelte';
  import { sectionRequest } from '../../lib/state/section-request.svelte.ts';
  let {
    region,
    lang,
    regions,
    visible = true,
  }: {
    region: Region | null;
    lang: Language;
    regions?: readonly Region[];
    /** The row that holds this section is open. */
    visible?: boolean;
  } = $props();
  let Pair = $state<typeof import('./DonorPair.svelte').default>();
  let comparing = $state(false);
  let instant = $state(false);
  async function compare(event: MouseEvent) {
    instant = isKeyboardActivation(event);
    const shown = stillShown(event);
    const wanted = code;
    Pair ??= (await import('./DonorPair.svelte')).default;
    // The reader may have gone back, or selected another region, while the dialog downloaded.
    if (shown() && code === wanted) comparing = true;
  }

  const copy = $derived(lang === 'fr' ? donorCopy.fr : donorCopy.en);
  const code = $derived(donorCode(region));

  let codes = $state<ReadonlySet<number> | null>(null);
  let brainstem = $state.raw<BrainstemIndex | null>(null);
  let open = $state(false);
  let shown = $state<{ code: number; plate: DonorPlate } | null>(null);
  let failed = $state.raw<{ code: number; error: unknown } | null>(null);
  /** The region whose index could not be read, and why; no error while Retry reads it again. */
  let failedIndex = $state.raw<{ region: string; error?: unknown } | null>(null);
  let picture = $state.raw<ImageBitmap | null>(null);
  /** False once the section unmounts; a plate read after that is closed. */
  let live = true;

  const ownPlate = $derived(code != null && codes?.has(code) === true);
  const level = $derived(brainstem && brainstemLevelOf(region, brainstem));

  /** A structure the search found on a section: the section opens on it. */
  const asked = $derived(sectionRequest.for(region?.id));
  $effect(() => {
    const request = asked;
    if (!request) return;
    open = true;
    return () => sectionRequest.done(request);
  });

  const unlisted = $derived(failedIndex && failedIndex.region === region?.id ? failedIndex : null);

  /** The indexes that say whether a region has a section, each downloaded once unless its read failed. */
  async function readIndexes(of: Region) {
    const own = donorCode(of);
    try {
      if (own != null) codes = await donorSectionCodes();
      if (own == null || !codes!.has(own)) brainstem = await brainstemIndex();
      if (failedIndex?.region === of.id) failedIndex = null;
    } catch (error) {
      if (of.id === region?.id) failedIndex = { region: of.id, error };
      console.error(error);
    }
  }
  const donorRegion = $derived(mayHaveDonorTissue(region) ? region : null);
  $effect(() => {
    if (donorRegion) void readIndexes(donorRegion);
  });

  async function retryIndexes() {
    failedIndex = { region: region!.id };
    await readIndexes(region!);
    await tick();
    // The region may turn out to have no section, which takes the focused heading with it.
    if (!ownPlate && !level && !unlisted) rescueFocus(FOCUS_TARGETS.regionTitle);
  }

  $effect(() => {
    const wanted = code;
    if (!open || wanted == null || !codes?.has(wanted)) return;
    if (shown?.code === wanted || failed?.code === wanted) return;
    readDonorPlate(wanted).then(
      (result) => {
        // A later selection may have asked for another plate meanwhile, or the section unmounted.
        if (!live || wanted !== code) return result.picture.close();
        picture?.close();
        picture = result.picture;
        shown = { code: wanted, plate: result.plate };
      },
      (error: unknown) => {
        failed = { code: wanted, error };
        console.error(error);
      },
    );
  });

  $effect(() => () => {
    live = false;
    picture?.close();
  });

  // Closing the section forgets a failed read, so opening it again retries.
  $effect(() => {
    if (!open) failed = null;
  });

  const plate = $derived(shown && shown.code === code ? shown.plate : null);
</script>

{#if ownPlate || level || unlisted}
  <div class="evidence-section donor-section">
    <Disclosure variant="section" summary={copy.heading} bind:open>
      {#if unlisted?.error}
        <ReportFailure
          error={unlisted.error}
          message={copy.indexFailed}
          {lang}
          retry={() => void retryIndexes()}
        />
      {:else if level && brainstem}
        <BrainstemSections
          {lang}
          region={region!.id}
          open={open && visible}
          start={level}
          {asked}
          levels={brainstem.levels}
        />
      {:else if plate && picture}
        {#if regions}
          <button type="button" class="compare" aria-haspopup="dialog" onclick={compare}>
            {copy.compare}
          </button>
          {#if Pair}
            {#key code}
              <Pair
                {lang}
                {regions}
                code={code!}
                {plate}
                {picture}
                bind:open={comparing}
                bind:instant
              />
            {/key}
          {/if}
        {/if}
        <figure class="donor-plate">
          <PlateFrame
            {lang}
            label={copy.picture(plate.donor, plate.orientation)}
            {picture}
            {plate}
            target={outlineCentre(plate.outline)}
          >
            {#snippet outlines()}
              <path class="outline-halo" d={plate.outline} />
              <path class="outline" d={plate.outline} />
            {/snippet}
          </PlateFrame>
          <figcaption>
            <p>
              <strong>{copy.notThisBrain}</strong>
              {copy.donor(plate.donor, plate.side)}
              {plate.joins ? copy.outlineJoined : copy.outline}
            </p>
            <p class="plate-meta">{copy.stain} · {copy.plane[plate.orientation]}</p>
          </figcaption>
        </figure>
        <p class="detail-note">
          {copy.source(plate.case.replace('-', '‑'), plate.block, plate.section)}
        </p>
      {:else if failed && failed.code === code}
        <ReportFailure
          error={failed.error}
          message={copy.failed}
          {lang}
          retry={() => (failed = null)}
        />
      {:else}
        <div class="plate-wait" aria-hidden="true"></div>
      {/if}
    </Disclosure>
  </div>
{/if}

<style>
  @layer features {
    .compare {
      background: none;
      padding: 0;
      border: 0;
      min-height: var(--control-height);
      cursor: pointer;
      font: inherit;
      color: var(--accent);
      text-align: left;
    }
    @media (hover: hover) and (pointer: fine) {
      .compare:hover {
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    .donor-plate {
      margin: var(--space-1) 0 0;
    }
    .plate-wait {
      aspect-ratio: 1;
      border-radius: var(--radius-control);
      background: var(--mpr-canvas);
    }
    .outline,
    .outline-halo {
      fill: none;
      stroke-linejoin: round;
      vector-effect: non-scaling-stroke;
    }
    .outline {
      stroke: var(--scene-outline);
      stroke-width: 1.25px;
    }
    .outline-halo {
      stroke: color-mix(in srgb, var(--overlay-halo-core) 55%, transparent);
      stroke-width: 3px;
    }
    figcaption {
      margin-top: var(--space-2);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    figcaption strong {
      color: var(--text-primary);
      font-weight: 600;
    }
    .plate-meta {
      margin-top: var(--space-1);
    }
  }
</style>
