<!--
  A donor section on its black slide: the picture, the outlines the caller draws over it, the
  orientation letters, a scale bar and the zoom. It opens on the whole field; the buttons or a pinch
  zoom up to 4×, and a drag moves the zoomed view. The buttons zoom on `target` until the reader has
  moved the view, and again once it changes. The picture is an image and takes no focus: from a zoom button, the arrow keys move
  the zoomed view, so a button at its limit is `aria-disabled` and keeps its place in the Tab order.
-->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import type { Language } from '../../lib/types/index.ts';
  import { scaleBarMm } from '../../lib/core/catalog/donor-sections.ts';
  import { decimal, withUnit } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as donorCopy from '../../lib/core/i18n/areas/donor.ts';
  import { canvasRestores } from '../../lib/ui/canvas-restores.svelte.ts';
  import IconButton from '../../lib/ui/IconButton.svelte';

  let {
    lang,
    label,
    picture,
    plate,
    target,
    name = null,
    onpress,
    outlines,
  }: {
    lang: Language;
    /** The picture's accessible name. */
    label: string;
    picture: ImageBitmap;
    plate: { pixels: number; field_mm: number; up: 'S' | 'A'; right: 'R' | 'A' };
    /** The picture pixel the zoom buttons zoom on; without one, the centre of the view. */
    target: { x: number; y: number } | null;
    /** A name written under or over a picture pixel, inside the frame. */
    name?: { text: string; x: number; y: number } | null;
    /** A click or a tap, at a picture pixel. */
    onpress?: (x: number, y: number) => void;
    /** What is drawn over the picture, in its pixels, given how many of them one CSS pixel covers. */
    outlines: Snippet<[number]>;
  } = $props();

  const OPPOSITE = { R: 'L', A: 'P' } as const;
  const MAX_ZOOM = 4;
  /** How far a pointer moves, in CSS pixels, before it drags: a finger is never quite still. */
  const DRAG_START = 4;
  /** The share of the shown field an arrow key moves the view by, right and down. */
  const PAN_KEYS: Record<string, readonly [number, number]> = {
    ArrowLeft: [-0.25, 0],
    ArrowRight: [0.25, 0],
    ArrowUp: [0, -0.25],
    ArrowDown: [0, 0.25],
  };
  const copy = $derived(lang === 'fr' ? donorCopy.fr : donorCopy.en);
  const marks = $derived(t(lang, 'orientation'));

  let canvas = $state<HTMLCanvasElement>();
  let frame = $state<HTMLDivElement>();
  let frameWidth = $state(1);
  const canvasPixels = $derived(Math.max(1, Math.round(frameWidth * devicePixelRatio)));
  // The view: a zoom from 1 (the whole plate) and the plate pixel at the frame's centre.
  let zoom = $state(1);
  let centre = $state(untrack(() => ({ x: plate.pixels / 2, y: plate.pixels / 2 })));
  /** Whether a drag, a pinch or an arrow key has moved the view since it last showed the whole plate. */
  let moved = false;
  const pointers = new Map<number, { x: number; y: number }>();
  /** Whether the pointers now down have dragged or pinched, and so press nothing. */
  let dragged = false;
  $effect(() => {
    if (target) moved = false;
  });

  /** The square of plate pixels in view. */
  const view = $derived({
    x: centre.x - plate.pixels / zoom / 2,
    y: centre.y - plate.pixels / zoom / 2,
    width: plate.pixels / zoom,
  });
  const shownMm = $derived(plate.field_mm / zoom);
  const barMm = $derived(scaleBarMm(shownMm));
  /** Where the name stands, in shares of the frame, or null while its pixel is out of view. */
  const named = $derived.by(() => {
    if (!name) return null;
    const x = (name.x - view.x) / view.width;
    const y = (name.y - view.y) / view.width;
    return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { text: name.text, x, y } : null;
  });

  // The canvas matches the frame's device pixels, so the browser never resamples the drawn view.
  $effect(() => {
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => {
      frameWidth = Math.max(1, entry!.contentRect.width);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  });

  $effect(() => {
    if (!canvas) return;
    void canvasRestores(canvas);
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

  /** A zoom button's step: on the target, or on the view's centre once the reader has moved the view. */
  function zoomStep(factor: number) {
    if (moved || !target) zoomBy(factor);
    else setView(zoom * factor, target.x, target.y);
  }

  function onkeydown(event: KeyboardEvent) {
    const step = PAN_KEYS[event.key];
    if (!step || zoom <= 1) return;
    event.preventDefault();
    moved = true;
    setView(zoom, centre.x + step[0] * view.width, centre.y + step[1] * view.width);
  }

  function platePoint(clientX: number, clientY: number) {
    const box = frame!.getBoundingClientRect();
    return {
      x: view.x + ((clientX - box.left) / box.width) * view.width,
      y: view.y + ((clientY - box.top) / box.height) * view.width,
    };
  }

  function onpointerdown(event: PointerEvent) {
    dragged = pointers.size > 0;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    frame!.setPointerCapture(event.pointerId);
  }

  // One pointer drags the view; two pinch it about their midpoint.
  function onpointermove(event: PointerEvent) {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    dragged ||= Math.hypot(event.clientX - last.x, event.clientY - last.y) >= DRAG_START;
    if (!dragged) return;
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
    const pressed = pointers.delete(event.pointerId) && !dragged && event.type === 'pointerup';
    if (!pressed || event.button !== 0) return;
    const { x, y } = platePoint(event.clientX, event.clientY);
    onpress?.(x, y);
  }

  // A trackpad pinch arrives as a wheel event with ctrlKey; a plain wheel scrolls the panel.
  $effect(() => {
    const element = frame;
    if (!element) return;
    const onwheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const point = platePoint(event.clientX, event.clientY);
      moved = true;
      zoomBy(Math.exp(-event.deltaY / 100), point.x, point.y);
    };
    element.addEventListener('wheel', onwheel, { passive: false });
    return () => element.removeEventListener('wheel', onwheel);
  });
</script>

<div class="plate-stage">
  <div
    bind:this={frame}
    class={['plate-frame', zoom > 1 && 'zoomed']}
    role="img"
    aria-label={label}
    {onpointerdown}
    {onpointermove}
    onpointerup={onpointerend}
    onpointercancel={onpointerend}
  >
    <canvas bind:this={canvas} width={canvasPixels} height={canvasPixels} aria-hidden="true"
    ></canvas>
    <svg viewBox="{view.x} {view.y} {view.width} {view.width}" aria-hidden="true">
      {@render outlines(view.width / frameWidth)}
    </svg>
    <div class="plate-marks" aria-hidden="true">
      <span class="measure">
        {withUnit(decimal(barMm, barMm < 1 ? 1 : 0, lang), 'mm', lang)}
      </span>
      <span class="rule" style:width="{(barMm / shownMm) * 100}%"></span>
      {#if named}
        <!-- Shifted left by its own share of the width, it never leaves the frame. -->
        <span
          class={['name', named.y > 0.7 && 'above']}
          style:left="{named.x * 100}%"
          style:top="min({named.y * 100}%, 100% - 3rem)"
          style:--shift="{-named.x * 100}%"
        >
          {named.text}
        </span>
      {/if}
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

<style>
  @layer features {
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
    .name {
      max-width: 100%;
      padding: 0 var(--space-1);
      letter-spacing: 0;
      white-space: nowrap;
      translate: var(--shift) 7px;
    }
    /* Over its pixel, and over the zoom and the scale bar. */
    .name.above {
      translate: var(--shift) calc(-100% - 7px);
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
