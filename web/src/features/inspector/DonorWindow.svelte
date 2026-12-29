<script lang="ts">
  import type { Language } from '../../lib/types/index.ts';
  import { ASSET_BASE } from '../../../build/site.ts';
  import {
    outlineCentre,
    scaleBarMm,
    type DonorPlate,
  } from '../../lib/core/catalog/donor-sections.ts';
  import {
    plateWindow,
    pickPoint,
    panCentre,
    mark,
    spanMm,
    sectionLength,
    type Point,
  } from '../../lib/core/catalog/donor-pair.ts';
  import { decimal, withUnit } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as labels from '../../lib/core/i18n/areas/donor-pair.ts';
  import * as text from '../../lib/core/i18n/areas/donor.ts';
  import { canvasRestores } from '../../lib/ui/canvas-restores.svelte.ts';
  import ExternalLink from '../info/ExternalLink.svelte';

  let {
    lang,
    plate,
    code,
    name,
    picture,
    field,
    outlines,
    ruler,
  }: {
    lang: Language;
    plate: DonorPlate;
    code: number;
    name: string;
    picture: ImageBitmap;
    field: number;
    outlines: boolean;
    ruler: boolean;
  } = $props();
  const hintId = $props.id();
  const copy = $derived(lang === 'fr' ? labels.fr : labels.en);
  const donor = $derived(lang === 'fr' ? text.fr : text.en);
  const marks = $derived(t(lang, 'orientation'));
  const side = $derived(t(lang, 'sides').words[plate.side]);
  const title = $derived(copy.frame(name, plate.donor, donor.plane[plate.orientation]));
  const origin = $derived(outlineCentre(plate.outline));
  const bar = $derived(scaleBarMm(field));
  const movable = $derived(plate.field_mm > field);
  let centre = $state<Point | null>(null);
  const view = $derived(plateWindow(plate, field, centre ?? origin));
  let frame = $state<HTMLButtonElement>();
  let canvas = $state<HTMLCanvasElement>();
  let extent = $state(1);
  let points = $state.raw<Point[]>([]);
  let outside = $state(false);
  let cursor = $state({ x: 0.5, y: 0.5 });
  let drag: { id: number; x: number; y: number } | null = null;

  // Only one copy of the existing bitmap. Pan and zoom move this canvas under
  // the same viewport as the outline and ruler in native plate coordinates.
  $effect(() => {
    if (!canvas) return;
    void canvasRestores(canvas);
    canvas.getContext('2d')!.drawImage(picture, 0, 0);
  });
  export function recenter() {
    centre = null;
    cursor = { x: 0.5, y: 0.5 };
    outside = false;
  }

  function pan(dx: number, dy: number) {
    if (movable) centre = panCentre(view, dx, dy);
  }
  function start(event: PointerEvent) {
    if (ruler || !movable || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    frame!.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id || ruler) return;
    pan((drag.x - event.clientX) / extent, (drag.y - event.clientY) / extent);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }
  function end(event: PointerEvent) {
    if (event.pointerId === drag?.id) drag = null;
  }
  function pick(event: MouseEvent) {
    if (!ruler) return;
    if (event.detail !== 0) {
      const box = frame!.getBoundingClientRect();
      cursor = {
        x: (event.clientX - box.left) / box.width,
        y: (event.clientY - box.top) / box.height,
      };
    }
    const point = pickPoint(view, plate.pixels, cursor.x, cursor.y);
    outside = point === null;
    points = mark(points, point);
  }

  function keys(event: KeyboardEvent) {
    const arrows: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    const step = arrows[event.key];
    if (!step || (!ruler && !movable)) return;
    event.preventDefault();
    if (ruler) {
      const fraction = (event.shiftKey ? 1 : 8) / extent;
      const clamp = (v: number) => Math.max(0, Math.min(1, v));
      cursor = { x: clamp(cursor.x + step[0] * fraction), y: clamp(cursor.y + step[1] * fraction) };
    } else pan(step[0] / 8, step[1] / 8);
  }
</script>

<figure>
  <span id={hintId} class="visually-hidden">{ruler ? copy.measure : copy.pan}</span>
  <button
    type="button"
    bind:this={frame}
    bind:clientWidth={extent}
    class="frame"
    class:ruler
    class:movable
    aria-label={title}
    aria-describedby={hintId}
    onpointerdown={start}
    onpointermove={move}
    onpointerup={end}
    onpointercancel={end}
    onclick={pick}
    onkeydown={keys}
  >
    <canvas
      bind:this={canvas}
      width={plate.pixels}
      height={plate.pixels}
      style:left={(-view.x / view.width) * 100 + '%'}
      style:top={(-view.y / view.width) * 100 + '%'}
      style:width={(plate.pixels / view.width) * 100 + '%'}
      aria-hidden="true"
    ></canvas>
    <svg viewBox="{view.x} {view.y} {view.width} {view.width}" aria-hidden="true">
      {#if outlines}
        <path class="halo" d={plate.outline} /><path d={plate.outline} />
      {/if}
      {#if points.length === 2}
        <line x1={points[0]!.x} x2={points[1]!.x} y1={points[0]!.y} y2={points[1]!.y} />
      {/if}
      {#each points as point, i (i)}
        <circle cx={point.x} cy={point.y} r={(4 * view.width) / extent} />
      {/each}
    </svg>
    {#if ruler}<span
        class="cursor"
        style:left={cursor.x * 100 + '%'}
        style:top={cursor.y * 100 + '%'}
        aria-hidden="true"
      ></span>{/if}
    <span class="top" aria-hidden="true">{marks[plate.up]}</span>
    <span class="left" aria-hidden="true">{marks[plate.right === 'R' ? 'L' : 'P']}</span>
    <span class="right" aria-hidden="true">{marks[plate.right]}</span>
    <span class="bar" style:width={(bar / field) * 100 + '%'}>
      {withUnit(decimal(bar, bar < 1 ? 1 : 0, lang), 'mm', lang)}
    </span>
  </button>
  {#if ruler || points.length}
    <div class="distance">
      <strong role="status">
        {#if outside}{copy.outside}
        {:else if points.length === 2}
          {@const length = spanMm(plate, points[0]!, points[1]!)}
          {length > 0 && length < 0.1 ? '' : '≈ '}{sectionLength(length, lang)}
        {:else if points.length === 1}{copy.firstPoint}
        {:else}—{/if}
      </strong>
      {#if points.length || outside}<button
          type="button"
          class="clear"
          onclick={() => {
            points = [];
            outside = false;
          }}
        >
          {copy.clear}
        </button>{/if}
    </div>
  {/if}
  <figcaption>
    <p><strong>{name}</strong></p>
    <p>{copy.donor(plate.donor)} · {side} · {donor.plane[plate.orientation]}</p>
    <p>{donor.source(plate.case.replace('-', '‑'), plate.block, plate.section)}</p>
    {#if outlines && plate.joins}<p>{donor.outlineJoined}</p>{/if}
    <ExternalLink {lang} href={ASSET_BASE + 'histology/nextbrain-donors/' + code + '.json'}>
      {copy.record} · {code}
    </ExternalLink>
  </figcaption>
</figure>

<style>
  @layer features {
    figure,
    p {
      margin: 0;
    }
    .frame {
      position: relative;
      display: block;
      overflow: hidden;
      width: 100%;
      aspect-ratio: 1;
      border: 0;
      border-radius: var(--radius-control);
      padding: 0;
      background: repeating-linear-gradient(
        135deg,
        var(--surface-sunken) 0 5px,
        var(--border-subtle) 5px 7px
      );
      color: var(--overlay-ink);
      user-select: none;
      touch-action: pan-y;
    }
    .frame.movable:not(.ruler) {
      cursor: grab;
      touch-action: none;
    }
    .frame.movable:not(.ruler):active {
      cursor: grabbing;
    }
    .frame.ruler {
      cursor: crosshair;
    }
    .frame > * {
      pointer-events: none;
      position: absolute;
    }
    canvas {
      height: auto;
      max-width: none;
    }
    svg {
      inset: 0;
      width: 100%;
      height: 100%;
    }
    path,
    line,
    circle {
      fill: none;
      stroke: var(--scene-outline);
      stroke-linejoin: round;
      stroke-width: 1.5px;
      vector-effect: non-scaling-stroke;
    }
    .halo {
      stroke: var(--overlay-halo-core);
      stroke-width: 3px;
    }
    line,
    circle {
      stroke: #ffdc67;
      stroke-width: 2px;
      filter: drop-shadow(0 0 1px #000);
    }
    circle {
      fill: #171515;
    }
    .frame span {
      font-size: var(--text-caption);
      font-weight: 600;
      -webkit-text-stroke: 3px var(--overlay-halo-core);
      paint-order: stroke fill;
      line-height: var(--lh-caption);
    }
    .top {
      top: var(--space-1);
      left: 50%;
      translate: -50% 0;
    }
    .left,
    .right {
      top: 50%;
      translate: 0 -50%;
    }
    .left {
      left: var(--space-2);
    }
    .right {
      right: var(--space-2);
    }
    .bar {
      left: var(--space-2);
      bottom: var(--space-2);
      border: 1px solid currentColor;
      border-top: none;
      font-variant-numeric: tabular-nums;
      filter: drop-shadow(0 0 1px #000);
    }
    .cursor {
      display: none;
    }
    .frame:focus-visible .cursor {
      display: block;
      width: 21px;
      height: 21px;
      transform: translate(-50%, -50%);
      filter: drop-shadow(0 0 1px #000);
    }
    .cursor::before,
    .cursor::after {
      position: absolute;
      content: '';
      background: #ffdc67;
      inset: 10px 0;
    }
    .cursor::after {
      inset: 0 10px;
    }
    .distance {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      justify-content: space-between;
      min-height: var(--control-height);
      gap: var(--space-1);
    }
    .clear {
      color: var(--accent);
      background: none;
      cursor: pointer;
      padding: 0;
      border: none;
      font: inherit;
      min-height: var(--control-height);
    }
    figcaption {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
      margin-top: var(--space-2);
      display: grid;
      gap: var(--space-1);
    }
    strong {
      font-size: var(--text-ui);
      font-weight: 600;
      line-height: var(--lh-ui);
      color: var(--text-primary);
    }
  }

  @layer a11y {
    @media (forced-colors: active) {
      /* The system's ink, black in a light scheme, would merge with the dark halo. */
      .frame span {
        forced-color-adjust: none;
      }
    }
  }
</style>
