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
  import * as donorCopy from '../../lib/core/i18n/areas/donor.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { stillShown } from '../../lib/ui/still-shown.ts';
  import BrainstemSections from './BrainstemSections.svelte';
  import PlateFrame from './PlateFrame.svelte';
  let {
    region,
    lang,
    regions,
  }: { region: Region | null; lang: Language; regions?: readonly Region[] } = $props();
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
  let failed = $state<number | null>(null);
  let picture = $state.raw<ImageBitmap | null>(null);
  /** False once the section unmounts; a plate read after that is closed. */
  let live = true;

  const ownPlate = $derived(code != null && codes?.has(code) === true);
  const level = $derived(brainstem && brainstemLevelOf(region, brainstem));

  // Read on the first NextBrain region, and again on the next one after a failed read.
  $effect(() => {
    if (code == null || codes) return;
    donorSectionCodes().then(
      (value) => (codes = value),
      (error: unknown) => console.error(error),
    );
  });

  // Read for the first region without a plate of its own, and again for the next after a failed read.
  $effect(() => {
    if (!region || brainstem || (code != null && (!codes || ownPlate))) return;
    brainstemIndex().then(
      (value) => (brainstem = value),
      (error: unknown) => console.error(error),
    );
  });

  $effect(() => {
    const wanted = code;
    if (!open || wanted == null || !codes?.has(wanted)) return;
    if (shown?.code === wanted || failed === wanted) return;
    readDonorPlate(wanted).then(
      (result) => {
        // A later selection may have asked for another plate meanwhile, or the section unmounted.
        if (!live || wanted !== code) return result.picture.close();
        picture?.close();
        picture = result.picture;
        shown = { code: wanted, plate: result.plate };
      },
      (error: unknown) => {
        failed = wanted;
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

{#if ownPlate || level}
  <div class="evidence-section donor-section">
    <Disclosure variant="section" summary={copy.heading} bind:open>
      {#if level && brainstem}
        <BrainstemSections {lang} {open} start={level} levels={brainstem.levels} />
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
      {:else if failed === code}
        <p class="detail-note" role="alert">{copy.failed}</p>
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
