<!--
  Donor tissue: for a NextBrain label, a Luxol fast blue section from one of NextBrain's five donor
  hemispheres, with that donor's own label outlined. The caption says first that the section is
  another person's brain. RegionDetail imports this component only for a NextBrain region, so it and
  its copy stay off the first visit (BUILD-15); the index loads then, the plate when the section opens.
  It stays mounted so its open state survives from one selection to the next. A plate opens on its
  whole field, the label among its neighbours; the buttons or a pinch zoom up to 4×, and a drag moves
  the zoomed view. The buttons zoom on the label until the reader has moved the view. The picture is
  an image and takes no focus: from a zoom button, the arrow keys move the zoomed view, so a button
  at its limit is `aria-disabled` and keeps its place in the Tab order.
-->
<script lang="ts">
  import type { Language, Region } from '../../lib/types/index.ts';
  import {
    donorCode,
    donorSectionCodes,
    outlineCentre,
    readDonorPlate,
    scaleBarMm,
    type DonorPlate,
  } from '../../lib/core/catalog/donor-sections.ts';
  import { decimal, withUnit } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as donorCopy from '../../lib/core/i18n/areas/donor.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import IconButton from '../../lib/ui/IconButton.svelte';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { stillShown } from '../../lib/ui/still-shown.ts';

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

  const OPPOSITE = { R: 'L', A: 'P' } as const;
  const MAX_ZOOM = 4;
  /** The share of the shown field an arrow key moves the view by, right and down. */
  const PAN_KEYS: Record<string, readonly [number, number]> = {
    ArrowLeft: [-0.25, 0],
    ArrowRight: [0.25, 0],
    ArrowUp: [0, -0.25],
    ArrowDown: [0, 0.25],
  };
  const copy = $derived(lang === 'fr' ? donorCopy.fr : donorCopy.en);
  const marks = $derived(t(lang, 'orientation'));
  const code = $derived(donorCode(region));

  let codes = $state<ReadonlySet<number> | null>(null);
  let open = $state(false);
  let shown = $state<{ code: number; plate: DonorPlate } | null>(null);
  let failed = $state<number | null>(null);
  let canvas = $state<HTMLCanvasElement>();
  let frame = $state<HTMLDivElement>();
  let canvasPixels = $state(1);
  let picture = $state.raw<ImageBitmap | null>(null);
  /** False once the section unmounts; a plate read after that is closed. */
  let live = true;
  // The view: a zoom from 1 (the whole plate) and the plate pixel at the frame's centre.
  let zoom = $state(1);
  let centre = $state({ x: 0, y: 0 });
  /** Whether a drag, a pinch or an arrow key has moved the view since it last showed the whole plate. */
  let moved = false;
  const pointers = new Map<number, { x: number; y: number }>();

  // Read on the first NextBrain region, and again on the next one after a failed read.
  $effect(() => {
    if (code == null || codes) return;
    donorSectionCodes().then(
      (value) => (codes = value),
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
        moved = false;
        zoom = 1;
        centre = { x: result.plate.pixels / 2, y: result.plate.pixels / 2 };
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
  const label = $derived(plate && outlineCentre(plate.outline));
  /** The square of plate pixels in view. */
  const view = $derived(
    plate && {
      x: centre.x - plate.pixels / zoom / 2,
      y: centre.y - plate.pixels / zoom / 2,
      width: plate.pixels / zoom,
    },
  );
  const shownMm = $derived(plate ? plate.field_mm / zoom : 0);
  const barMm = $derived(scaleBarMm(shownMm));

  // The canvas matches the frame's device pixels, so the browser never resamples the drawn view.
  $effect(() => {
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => {
      canvasPixels = Math.max(1, Math.round(entry!.contentRect.width * devicePixelRatio));
    });
    observer.observe(frame);
    return () => observer.disconnect();
  });

  $effect(() => {
    if (!canvas || !picture || !view) return;
    const context = canvas.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      picture,
      view.x,
      view.y,
      view.width,
      view.width,
      0,
      0,
      canvasPixels,
      canvasPixels,
    );
  });

  /** Set the view, keeping its zoom between 1 and 4× and its window on the plate. */
  function setView(next: number, x: number, y: number) {
    if (!plate) return;
    zoom = Math.min(Math.max(next, 1), MAX_ZOOM);
    if (zoom === 1) moved = false;
    const half = plate.pixels / zoom / 2;
    const within = (value: number) => Math.min(Math.max(value, half), plate.pixels - half);
    centre = { x: within(x), y: within(y) };
  }

  /** Zoom by `factor` about plate pixel (x, y), which stays where it is on screen. */
  function zoomBy(factor: number, x = centre.x, y = centre.y) {
    const next = Math.min(Math.max(zoom * factor, 1), MAX_ZOOM);
    const kept = zoom / next;
    setView(next, x + (centre.x - x) * kept, y + (centre.y - y) * kept);
  }

  /** A zoom button's step: on the label, or on the view's centre once the reader has moved the view. */
  function zoomStep(factor: number) {
    if (moved || !label) zoomBy(factor);
    else setView(zoom * factor, label.x, label.y);
  }

  function onkeydown(event: KeyboardEvent) {
    const step = PAN_KEYS[event.key];
    if (!step || !view || zoom <= 1) return;
    event.preventDefault();
    moved = true;
    setView(zoom, centre.x + step[0] * view.width, centre.y + step[1] * view.width);
  }

  function platePoint(clientX: number, clientY: number) {
    const box = frame!.getBoundingClientRect();
    return {
      x: view!.x + ((clientX - box.left) / box.width) * view!.width,
      y: view!.y + ((clientY - box.top) / box.height) * view!.width,
    };
  }

  function onpointerdown(event: PointerEvent) {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    frame!.setPointerCapture(event.pointerId);
  }

  // One pointer drags the view; two pinch it about their midpoint.
  function onpointermove(event: PointerEvent) {
    const last = pointers.get(event.pointerId);
    if (!last || !view) return;
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    moved = zoom > 1;
    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      const middle = platePoint((event.clientX + other.x) / 2, (event.clientY + other.y) / 2);
      if (before > 0) zoomBy(after / before, middle.x, middle.y);
    } else {
      const perPixel = view.width / frame!.getBoundingClientRect().width;
      const x = centre.x - (event.clientX - last.x) * perPixel;
      const y = centre.y - (event.clientY - last.y) * perPixel;
      setView(zoom, x, y);
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function onpointerend(event: PointerEvent) {
    pointers.delete(event.pointerId);
  }

  // A trackpad pinch arrives as a wheel event with ctrlKey; a plain wheel scrolls the panel.
  $effect(() => {
    const element = frame;
    if (!element) return;
    const onwheel = (event: WheelEvent) => {
      if (!event.ctrlKey || !view) return;
      event.preventDefault();
      const point = platePoint(event.clientX, event.clientY);
      moved = true;
      zoomBy(Math.exp(-event.deltaY / 100), point.x, point.y);
    };
    element.addEventListener('wheel', onwheel, { passive: false });
    return () => element.removeEventListener('wheel', onwheel);
  });
</script>

{#if code != null && codes?.has(code)}
  <div class="evidence-section donor-section">
    <Disclosure variant="section" summary={copy.heading} bind:open>
      {#if plate && view}
        {#if regions && picture}
          <button type="button" class="compare" aria-haspopup="dialog" onclick={compare}>
            {copy.compare}
          </button>
          {#if Pair}
            {#key code}
              <Pair {lang} {regions} {code} {plate} {picture} bind:open={comparing} bind:instant />
            {/key}
          {/if}
        {/if}
        <figure class="donor-plate">
          <div class="plate-stage">
            <div
              bind:this={frame}
              class={['plate-frame', zoom > 1 && 'zoomed']}
              role="img"
              aria-label={copy.picture(plate.donor, plate.orientation)}
              {onpointerdown}
              {onpointermove}
              onpointerup={onpointerend}
              onpointercancel={onpointerend}
            >
              <canvas
                bind:this={canvas}
                width={canvasPixels}
                height={canvasPixels}
                aria-hidden="true"
              ></canvas>
              <svg viewBox="{view.x} {view.y} {view.width} {view.width}" aria-hidden="true">
                <path class="outline-halo" d={plate.outline} />
                <path class="outline" d={plate.outline} />
              </svg>
              <div class="plate-marks" aria-hidden="true">
                <span class="measure">
                  {withUnit(decimal(barMm, barMm < 1 ? 1 : 0, lang), 'mm', lang)}
                </span>
                <span class="rule" style:width="{(barMm / shownMm) * 100}%"></span>
                <span class="edge" data-edge="top">{marks[plate.up]}</span>
                <span class="edge" data-edge="right">{marks[plate.right]}</span>
                <span class="edge" data-edge="left">{marks[OPPOSITE[plate.right]]}</span>
              </div>
            </div>
            <div class="plate-zoom">
              <IconButton
                icon="minus"
                label={copy.zoomOut}
                aria-disabled={zoom <= 1 ? 'true' : undefined}
                data-tooltip={copy.panHint}
                onclick={() => zoom > 1 && zoomStep(0.5)}
                {onkeydown}
              />
              <IconButton
                icon="plus"
                label={copy.zoomIn}
                aria-disabled={zoom >= MAX_ZOOM ? 'true' : undefined}
                data-tooltip={copy.panHint}
                onclick={() => zoom < MAX_ZOOM && zoomStep(2)}
                {onkeydown}
              />
            </div>
          </div>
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
        <div class="plate-frame" aria-hidden="true"></div>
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
    .plate-stage {
      position: relative;
    }
    /* The section keeps its black slide in both themes, as the Linked MRI's planes do. */
    .plate-frame {
      position: relative;
      aspect-ratio: 1;
      overflow: hidden;
      border-radius: var(--radius-control);
      background: var(--mpr-canvas);
      /* A finger still scrolls the panel over the whole plate; once zoomed, it moves the view. */
      touch-action: pan-y;
    }
    .plate-frame.zoomed {
      touch-action: none;
      cursor: grab;
    }
    .plate-frame.zoomed:active {
      cursor: grabbing;
    }
    .plate-frame > canvas,
    .plate-frame > svg,
    .plate-marks {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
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
    /* Haloed type, as the planes and the stage mark their pictures (Orientation.svelte). */
    .plate-marks {
      pointer-events: none;
      color: var(--overlay-ink);
      -webkit-text-stroke: 3px var(--overlay-halo-core);
      paint-order: stroke fill;
      text-shadow:
        0 0 1px var(--overlay-halo-core),
        0 0 2px var(--overlay-halo-core),
        0 0 4px var(--overlay-halo-core);
      font-size: var(--text-caption);
      font-weight: 600;
      line-height: var(--lh-caption);
      letter-spacing: 0.04em;
    }
    .plate-marks > span {
      position: absolute;
    }
    [data-edge='top'] {
      top: 2px;
      left: 50%;
      translate: -50% 0;
    }
    [data-edge='left'],
    [data-edge='right'] {
      top: 50%;
      translate: 0 -50%;
    }
    [data-edge='left'] {
      left: var(--space-2);
    }
    [data-edge='right'] {
      right: var(--space-2);
    }
    /* The scale bar: the stage's bracket (ScaleBar.svelte), its length over it. */
    .rule {
      left: var(--space-2);
      bottom: var(--space-2);
      height: 6px;
      border: 1px solid var(--overlay-ink);
      border-top: 0;
      filter: drop-shadow(0 0 1px var(--overlay-halo-core))
        drop-shadow(0 0 1px var(--overlay-halo-core));
    }
    .measure {
      left: var(--space-2);
      bottom: calc(var(--space-2) + 6px);
      font-variant-numeric: tabular-nums;
      letter-spacing: 0;
    }
    /* The plate is dark in both themes, so its controls take the overlay's ink and plate. */
    .plate-zoom {
      --text-primary: var(--overlay-ink);
      --text-secondary: var(--overlay-ink-muted);
      --text-tertiary: var(--overlay-ink-faint);
      --surface-hover: var(--overlay-plate-hover);
      --accent: var(--overlay-accent);
      position: absolute;
      right: var(--space-2);
      bottom: var(--space-2);
      display: flex;
      border: 1px solid var(--overlay-border);
      border-radius: var(--radius-control);
      background: var(--overlay-plate);
    }
    /* A button at its limit turns away without leaving the Tab order (CircuitStepper.svelte). */
    .plate-zoom :global(.icon-button[aria-disabled='true']) {
      background: none;
      color: color-mix(in srgb, var(--text-tertiary) 55%, transparent);
      cursor: default;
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

  @layer a11y {
    /* Forced colours repaint the ink: the outline and the marks keep theirs over the stained slide. */
    @media (forced-colors: active) {
      .plate-frame > svg,
      .plate-marks {
        forced-color-adjust: none;
      }
      .plate-zoom :global(.icon-button[aria-disabled='true']) {
        color: GrayText;
      }
    }
  }
</style>
