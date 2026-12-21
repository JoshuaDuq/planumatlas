<!--
  The scale bar (viewport-chrome.js:445-463; stage.css:152-179): a rule in true millimetres on a 1-2-5
  sequence, from the engine's `camera` event. Its rule and label are written straight into the DOM on every
  camera move; only its width, from a ResizeObserver, goes to the stage-layout store, where it decides
  whether the dock and the bar share a line. No width is remembered per wording, so a late webfont, larger
  text or text spacing refits it, and a fit during a sheet drag forces no layout.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { decimal, withUnit } from '../../lib/core/format.ts';
  import type { CameraView, Engine } from '../../lib/engine/api.ts';
  import { fitScaleBar } from '../../lib/engine/render/scale-bar.ts';
  import type { StageLayout } from '../../lib/state/stage-layout.svelte.ts';
  import type { Language } from '../../lib/types/index.ts';

  interface Props {
    engine: Pick<Engine, 'on' | 'camera'>;
    stage: StageLayout;
    lang: Language;
    /** The anatomy is on screen (status `ready` or `switching`). */
    ready: boolean;
  }

  let { engine, stage, lang, ready }: Props = $props();

  let bar: HTMLElement;
  let rule: HTMLElement;
  let label: HTMLElement;
  // The scale the camera last reported; the engine is the stage's for its whole life.
  let scale: CameraView['scale'] = untrack(() => engine.camera.view.scale);

  /** The gap and the widest label ("200 mm"), in the bar's own type size. */
  const LABEL_EMS = 4.5;
  let fontSize = $state(0);

  /** The longest rule there is room for, or null where nothing stands beside the bar. */
  const ruleRoom = $derived.by(() => {
    if (stage.compactGizmo) return 72;
    return stage.scaleBarRoom === null ? null : stage.scaleBarRoom - LABEL_EMS * fontSize;
  });

  function paint() {
    // The label stacks under the rule beside the 44px view control. Reserve a gap
    // even on the 160px stage next to a half-open panel at high zoom.
    const fitted = scale && ruleRoom !== null ? fitScaleBar(scale, ruleRoom) : scale;
    bar.hidden = !(ready && fitted);
    if (!ready || !fitted) return;
    const { millimetres, pixels } = fitted;
    const ruleWidth = `${Math.round(pixels)}px`;
    const text = withUnit(decimal(millimetres, 1, lang, { trim: true }), 'mm', lang);
    if (rule.style.width !== ruleWidth) rule.style.width = ruleWidth;
    if (label.textContent !== text) label.textContent = text;
  }

  // The bar is as wide as the camera and the text make it (a rule, a gap and a label, in whatever face and
  // size the reader has), so its own border box is watched, not a width remembered per wording.
  $effect(() => {
    const observer = new ResizeObserver(([entry]) => {
      fontSize = parseFloat(getComputedStyle(bar).fontSize);
      stage.setScaleBarWidth(bar.hidden ? 0 : Math.round(entry!.borderBoxSize[0]!.inlineSize));
    });
    observer.observe(bar);
    return () => observer.disconnect();
  });

  // Re-worded and re-shown when the language or the status changes, from the scale already held.
  $effect(paint);

  $effect(() =>
    engine.on('camera', (camera) => {
      scale = camera.scale;
      paint();
    }),
  );

  function register(node: HTMLElement) {
    stage.registerScaleBar(node);
    return () => stage.registerScaleBar(null);
  }
</script>

<div
  id="scale-bar"
  class="scale-bar"
  data-compact={stage.compactGizmo || undefined}
  bind:this={bar}
  hidden
  {@attach register}
>
  <span class="scale-bar-rule" bind:this={rule}></span>
  <span class="measure" bind:this={label}></span>
</div>

<style>
  @layer features {
    .scale-bar {
      position: absolute;
      z-index: 2;
      right: calc(var(--vis-right) + var(--stage-gutter));
      /* Centred on the tools' line: the dock's border and inset, then half what a tool has over the words. */
      bottom: calc(
        var(--vis-bottom) + var(--stage-gutter) + 1px + var(--space-1) +
          (var(--control-height) - var(--lh-caption)) / 2
      );
      display: flex;
      align-items: center;
      gap: var(--space-2);
      pointer-events: none;
      color: var(--overlay-ink);
      -webkit-text-stroke: 3px var(--overlay-halo-core);
      paint-order: stroke fill;
      text-shadow:
        0 0 1px var(--overlay-halo-core),
        0 0 2px var(--overlay-halo-core),
        0 0 4px var(--overlay-halo-core),
        0 0 8px var(--overlay-halo);
      font-size: var(--text-stage);
      line-height: var(--lh-caption);
    }
    .scale-bar-rule {
      height: 6px;
      border: 1px solid var(--overlay-ink);
      border-top: 0;
      filter: drop-shadow(0 0 1px var(--overlay-halo-core))
        drop-shadow(0 0 1px var(--overlay-halo-core));
    }
    /* When the dock and the bar cannot share the bottom line, the bar sits above the dock. */
    :global(#viewport[data-chrome='tight']) {
      --scale-dock-gap: var(--space-2);
    }
    /* Too wide to sit beside the bottom letter: one line higher. */
    :global(#viewport[data-chrome='stacked']) {
      --scale-dock-gap: calc(2 * var(--space-2) + 16px);
    }
    :global(#viewport:is([data-chrome='tight'], [data-chrome='stacked'])) .scale-bar {
      bottom: calc(
        var(--vis-bottom) + var(--stage-gutter) + var(--dock-height) + var(--scale-dock-gap)
      );
      right: calc(var(--vis-right) + var(--space-3));
    }
    /* The right-hand legend scrolls before it reaches this raised scale. */
    @media (min-width: 801px) and (min-height: 481px),
      (min-width: 801px) and (orientation: portrait) {
      :global(
        #viewport:is([data-chrome='tight'], [data-chrome='stacked']):has(#scale-bar:not([hidden]))
      ) {
        --key-scale-room: calc(var(--scale-dock-gap) + var(--lh-caption));
      }
    }
    /*
     * Above the dock the bar stands where an open popover's plate opens, and a rule cut short by the plate
     * would misstate the scale: it steps aside until the popover closes, as on phones. A saved image keeps it.
     */
    :global(
        #viewport:is([data-chrome='tight'], [data-chrome='stacked']):has(
            .stage-popover:not([hidden])
          )
      )
      .scale-bar {
      visibility: hidden;
    }
    /* Phones: the dock owns the bottom line, so the bar takes the top left, under any key, at 13px. */
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .scale-bar,
      :global(#viewport[data-chrome]) .scale-bar {
        top: calc(var(--vis-top) + var(--key-top) + var(--scale-inset, var(--stage-gutter)));
        right: auto;
        bottom: auto;
        left: calc(var(--vis-left) + var(--stage-gutter));
        font-size: var(--text-caption);
      }
      :global(#viewport):has(.scale-bar[data-compact]) {
        --scale-inset: var(--space-2);
        --scale-rule-row: 6px;
      }
      .scale-bar[data-compact] {
        flex-direction: column;
        align-items: flex-start;
        gap: 0;
      }
    }
  }

  @layer a11y {
    @media (prefers-reduced-motion: reduce) {
      .scale-bar {
        transition-property: opacity;
      }
    }
    /* The stage stays dark in every mode, so its markings keep the overlay ink and halo. */
    @media (forced-colors: active) {
      .scale-bar,
      .scale-bar-rule {
        forced-color-adjust: none;
      }
    }
  }
</style>
