<!--
  The orientation gizmo, top right of the visible stage, after Blender's: each anatomical direction as the
  camera sees it frames its view, the centre the oblique one. Positions follow the per-frame `camera` event
  straight into the DOM. The chevrons are the single-pointer alternative to dragging (WCAG 2.5.7). On a
  touch screen they wait unseen, letting touches through to the model, until a finger touches the gizmo
  or a key focuses it, and stay `TOUCH_SHOWN_MS` past the last touch (2026-11-20 review: they were 4 of
  the phone's 24 first-screen controls). They stay named and reachable to assistive technology.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { CameraView, Engine, OrbitTurn } from '../../lib/engine/api.ts';
  import { ORBIT_KEYS, ORBIT_STEP } from '../../lib/engine/render/keyboard-orbit.ts';
  import { projectAxes } from '../../lib/engine/render/orientation.ts';
  import type { Letter } from '../../lib/engine/render/orientation.ts';
  import type { StageLayout } from '../../lib/state/stage-layout.svelte.ts';
  import type { Language, ViewName } from '../../lib/types/index.ts';
  import IconButton, { iconGraphic } from '../../lib/ui/IconButton.svelte';
  import { OWN_KEYS_ATTRIBUTE } from '../../lib/core/keyboard.ts';
  import { ARIA_KEYSHORTCUTS } from '../../lib/controller/keymap.ts';
  import { singleKeyShortcut } from '../../lib/ui/single-key-shortcut.ts';
  import { bindRoving } from '../../lib/ui/roving.ts';
  import type { DockCommands } from './dock-commands.ts';
  import './stage-vars.css';

  interface Props {
    engine: Pick<Engine, 'on'> & {
      camera: Pick<Engine['camera'], 'view' | 'viewHeld' | 'orbitBy'>;
    };
    stage: Pick<
      StageLayout,
      'retireHint' | 'registerGizmo' | 'setGizmoWidth' | 'compactGizmo' | 'sheetFull'
    >;
    lang: Language;
    /** The anatomy is on screen (status `ready` or `switching`). */
    ready: boolean;
    /** The named view the session keeps. */
    viewName: string;
    commands: Pick<DockCommands, 'chooseView' | 'resetView'>;
    onTurn?: () => void;
  }

  let { engine, stage, lang, ready, viewName, commands, onTurn }: Props = $props();

  const VIEWS: Record<Letter, ViewName> = {
    R: 'right',
    L: 'left',
    S: 'superior',
    I: 'inferior',
    P: 'posterior',
    A: 'anterior',
  };
  const LETTERS = Object.keys(VIEWS) as Letter[];
  /** A letter's drawn circle is 18 px across, whatever its target. */
  const DRAWN_RADIUS = 9;
  /**
   * Closer than this to a nearer mark's centre, the nearer circle cuts into the letter of one pointing
   * away. At the opening oblique view R sits 10 px from the centre. On a phone's 56 px span P sits 11.7 px
   * from L, its glyph cut; on the desktop's 60 px span it sits 12.9 px away and stays whole.
   */
  const BEHIND_DISTANCE = 1.4 * DRAWN_RADIUS;
  const PAIRS = [
    ['R', 'L'],
    ['S', 'I'],
    ['P', 'A'],
  ] as const;
  const TURNS = [
    { key: 'orbitLeft', side: 'left', turn: ORBIT_KEYS.ArrowLeft },
    { key: 'orbitRight', side: 'right', turn: ORBIT_KEYS.ArrowRight },
    { key: 'orbitUp', side: 'up', turn: ORBIT_KEYS.ArrowUp },
    { key: 'orbitDown', side: 'down', turn: ORBIT_KEYS.ArrowDown },
  ] as const;

  const copy = $derived(t(lang, 'viewport'));
  const names = $derived(t(lang, 'views'));
  const letters = $derived(t(lang, 'orientation'));

  const controlsId = $props.id();
  let controls: HTMLElement;
  let trigger = $state<HTMLButtonElement>();
  let expanded = $state(false);

  function collapse() {
    if (!expanded) return;
    trigger?.focus({ preventScroll: true });
    expanded = false;
  }

  function focusControls() {
    const target =
      controls?.querySelector<HTMLElement>('[aria-pressed="true"]') ??
      controls?.querySelector<HTMLElement>('[tabindex="0"]');
    target?.focus({ preventScroll: true });
  }

  // Keep the same keyboard stop when rotation or zoom replaces the visible control.
  $effect.pre(() => {
    const compact = stage.compactGizmo;
    const active = document.activeElement;
    if (!compact && active === trigger) void tick().then(focusControls);
    else if (compact && !trigger && controls?.contains(active))
      void tick().then(() => trigger?.focus({ preventScroll: true }));
  });

  async function toggle(event: MouseEvent) {
    if (expanded) return collapse();
    expanded = true;
    if (event.detail === 0) {
      await tick();
      focusControls();
    }
  }

  // A small stage keeps the same keyboard toolbar behind one disclosure. A tap on
  // the model or Tab out closes it without taking focus back from the new target.
  $effect(() => {
    if (!expanded) return;
    if (!stage.compactGizmo || stage.sheetFull || !ready) {
      expanded = false;
      return;
    }
    const outside = (event: Event) => {
      if (
        event.target instanceof Node &&
        !controls.contains(event.target) &&
        !trigger?.contains(event.target)
      )
        expanded = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      collapse();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  });

  // Whether the camera still sits on the named view; the engine says when it stops.
  let held = $state(false);
  $effect(() => {
    held = engine.camera.viewHeld;
    return engine.on('viewHeld', (event) => (held = event.held));
  });
  const heldName = $derived(held ? viewName : '');

  const buttons = {} as Record<Letter, HTMLElement>;
  // Each axis is drawn twice: the stage's dark halo under a faint line, so it reads over tissue too.
  const axes: Partial<Record<Letter, SVGLineElement[]>> = {};
  // How far a letter's centre goes from the axes' origin, in pixels; read again when the gizmo resizes.
  let reach = 21;

  // The basis last drawn, for a re-measure between camera events.
  let shown: CameraView['basis'];

  let field: HTMLElement;
  let centre: HTMLElement;
  // The marks a pointer can take, at their drawn centres in pixels from the axes' origin.
  let marks: { view: ViewName; node: HTMLElement; x: number; y: number; layer: string }[] = [];
  // The mark nearest the pointer, raised over its neighbours so hover, tooltip and press agree.
  let hot: HTMLElement | null = null;

  function place(basis: CameraView['basis']) {
    shown = basis;
    const drawn = projectAxes(basis);
    for (const { letter, x, y, depth } of drawn) {
      const style = buttons[letter].style;
      style.setProperty('--x', x.toFixed(3));
      style.setProperty('--y', y.toFixed(3));
      style.setProperty('--near', ((depth + 1) / 2).toFixed(3));
      // Toward the viewer draws, and takes the pointer, over the centre and over what points away.
      style.zIndex = String(Math.round((depth + 1) * 50));
      buttons[letter].dataset.facing = depth < 0 ? 'away' : 'toward';
      for (const line of axes[letter] ?? []) {
        line.setAttribute('x1', String(x));
        line.setAttribute('y1', String(y));
        line.setAttribute('x2', String(-x));
        line.setAttribute('y2', String(-y));
      }
    }
    // A letter pointing away whose glyph a facing letter's drawn circle, or the centre's, would cut is
    // behind it: it is not drawn and takes no press (the keyboard reaches it, and focus shows it). One
    // only overlapped at its edge is still drawn, and pressed where it is nearer than its neighbours.
    const toward = [{ x: 0, y: 0 }, ...drawn.filter(({ depth }) => depth >= 0)];
    for (const { letter, x, y, depth } of drawn) {
      buttons[letter].dataset.behind = String(
        depth < 0 &&
          toward.some((other) => Math.hypot(other.x - x, other.y - y) * reach < BEHIND_DISTANCE),
      );
    }
    marks = [
      { view: 'oblique' as ViewName, node: centre, x: 0, y: 0, layer: '50' },
      ...drawn
        .filter(({ letter }) => buttons[letter].dataset.behind === 'false')
        .map(({ letter, x, y }) => ({
          view: VIEWS[letter],
          node: buttons[letter],
          x: x * reach,
          y: y * reach,
          layer: buttons[letter].style.zIndex,
        })),
    ];
    if (hot) hot.style.zIndex = '100';
  }

  /** The mark drawn nearest a point of the page: where targets overlap, the one the pointer means. */
  function nearest(clientX: number, clientY: number) {
    const origin = field.getBoundingClientRect();
    const [x, y] = [clientX - origin.left, clientY - origin.top];
    const distance = (mark: (typeof marks)[number]) => Math.hypot(mark.x - x, mark.y - y);
    return marks.reduce((best, mark) => (distance(mark) < distance(best) ? mark : best));
  }

  function heat(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    const mark = nearest(event.clientX, event.clientY);
    if (mark.node === hot) return;
    cool();
    hot = mark.node;
    hot.style.zIndex = '100';
  }

  function cool() {
    if (!hot) return;
    hot.style.zIndex = marks.find((mark) => mark.node === hot)?.layer ?? '';
    hot = null;
  }

  /** The pointer over the marks, for hover; the buttons stay the controls. */
  function follow(node: HTMLElement) {
    node.addEventListener('pointermove', heat);
    node.addEventListener('pointerleave', cool);
    return () => {
      node.removeEventListener('pointermove', heat);
      node.removeEventListener('pointerleave', cool);
    };
  }

  /** A pointer press frames the mark nearest it; a key press, the button that has focus. */
  function press(event: MouseEvent, own: ViewName) {
    choose(event.detail === 0 ? own : nearest(event.clientX, event.clientY).view);
  }

  function measure(node: HTMLElement) {
    stage.registerGizmo(node);
    const observer = new ResizeObserver(([entry]) => {
      stage.setGizmoWidth(entry!.borderBoxSize[0]!.inlineSize);
      const style = getComputedStyle(node);
      reach = parseFloat(style.getPropertyValue('--gizmo-span')) / 2 - DRAWN_RADIUS;
      place(shown);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      stage.registerGizmo(null);
    };
  }

  $effect(() => {
    place(engine.camera.view.basis);
    return engine.on('camera', (camera) => place(camera.basis));
  });

  function rove(group: HTMLElement) {
    const roving = bindRoving(group);
    return () => roving.dispose();
  }

  function choose(view: ViewName) {
    collapse();
    stage.retireHint();
    commands.chooseView(view);
  }

  function turn(step: OrbitTurn) {
    stage.retireHint();
    onTurn?.();
    engine.camera.orbitBy(step);
  }

  /** A held chevron turns at 90°/s from the press, by time; a tap's step is the first 56 ms of it. */
  const HOLD_RATE = Math.PI / 2;
  let holding: {
    pointer: number;
    step: OrbitTurn;
    start: number;
    turned: number;
    frame: number;
  } | null = null;

  /** A press turns by the step at once, then on while it is held. */
  function hold(event: PointerEvent, step: OrbitTurn) {
    if (event.button !== 0 || holding) return;
    // Captured, the lift or a cancel arrives here wherever the pointer has gone.
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    holding = {
      pointer: event.pointerId,
      step,
      start: performance.now(),
      turned: ORBIT_STEP,
      frame: requestAnimationFrame(advance),
    };
    turn(step);
  }

  function advance() {
    if (!holding) return;
    const angle = (HOLD_RATE * (performance.now() - holding.start)) / 1000;
    if (angle > holding.turned) {
      const share = (angle - holding.turned) / ORBIT_STEP;
      const { azimuth = 0, polar = 0 } = holding.step;
      engine.camera.orbitBy({ azimuth: azimuth * share, polar: polar * share });
      holding.turned = angle;
    }
    holding.frame = requestAnimationFrame(advance);
  }

  // Lifting, a cancel and the gizmo hiding each release the capture.
  function letGo(event: PointerEvent) {
    if (holding?.pointer !== event.pointerId) return;
    cancelAnimationFrame(holding.frame);
    holding = null;
  }
  $effect(() => () => {
    if (holding) cancelAnimationFrame(holding.frame);
  });

  /** How long the chevrons stay after a touch on the gizmo, unless one is still held. */
  const TOUCH_SHOWN_MS = 4000;
  let touched = $state(false);
  let untouch = 0;
  function onTouch(event: PointerEvent) {
    if (event.pointerType === 'mouse') return;
    touched = true;
    clearTimeout(untouch);
    const fade = () => {
      if (holding) untouch = window.setTimeout(fade, TOUCH_SHOWN_MS);
      else touched = false;
    };
    untouch = window.setTimeout(fade, TOUCH_SHOWN_MS);
  }
  $effect(() => () => clearTimeout(untouch));
</script>

<div
  class="orientation-gizmo"
  data-compact={stage.compactGizmo || undefined}
  data-expanded={expanded || undefined}
  hidden={!ready}
  data-touched={touched || undefined}
  {...{ [OWN_KEYS_ATTRIBUTE]: '' }}
  {@attach measure}
>
  {#if stage.compactGizmo}
    <button
      type="button"
      class="gizmo-trigger"
      bind:this={trigger}
      aria-label={copy.viewAria}
      aria-expanded={expanded}
      aria-controls={controlsId}
      data-tooltip={copy.viewAria}
      onclick={toggle}
    >
      {@render iconGraphic(expanded ? 'close' : 'orientation')}
    </button>
  {/if}
  <div
    id={controlsId}
    class="gizmo-controls"
    bind:this={controls}
    hidden={stage.compactGizmo && !expanded}
    role="toolbar"
    aria-label={copy.viewAria}
    onpointerdowncapture={onTouch}
    {@attach rove}
  >
    <div class="gizmo-field" bind:this={field} {@attach follow}>
      <svg class="gizmo-axes" viewBox="-1 -1 2 2" aria-hidden="true" focusable="false">
        {#each ['halo', 'ink'] as layer (layer)}
          {#each PAIRS as [letter] (letter)}
            <line
              class={layer}
              vector-effect="non-scaling-stroke"
              {@attach (node: SVGLineElement) => void (axes[letter] ??= []).push(node)}
            />
          {/each}
        {/each}
      </svg>
      <button
        type="button"
        class="gizmo-centre"
        aria-label={copy.namedView(names.oblique)}
        aria-pressed={heldName === 'oblique'}
        aria-keyshortcuts={singleKeyShortcut(ARIA_KEYSHORTCUTS.views.oblique)}
        data-tooltip={copy.namedView(names.oblique)}
        onclick={(event) => press(event, 'oblique')}
        bind:this={centre}
      ></button>
      {#each LETTERS as letter (letter)}
        <button
          type="button"
          class="gizmo-letter"
          aria-label={copy.namedView(names[VIEWS[letter]])}
          aria-pressed={heldName === VIEWS[letter]}
          data-letter={letter}
          aria-keyshortcuts={singleKeyShortcut(ARIA_KEYSHORTCUTS.views[VIEWS[letter]])}
          data-tooltip={copy.namedView(names[VIEWS[letter]])}
          onclick={(event) => press(event, VIEWS[letter])}
          {@attach (node) => void (buttons[letter] = node)}
        >
          <span aria-hidden="true">{letters[letter]}</span>
        </button>
      {/each}
    </div>
    <div role="group" aria-label={copy.orbitGroup}>
      {#each TURNS as { key, side, turn: step } (key)}
        <!-- A pointer turns from its press; a key's click (detail 0) steps once. -->
        <IconButton
          icon="chevron-right"
          class="gizmo-turn"
          label={copy[key]}
          data-side={side}
          data-tooltip={copy[key]}
          onpointerdown={(event) => hold(event, step)}
          onlostpointercapture={letGo}
          onclick={(event) => event.detail === 0 && turn(step)}
        />
      {/each}
    </div>
    <IconButton
      icon="reset"
      class="gizmo-reset"
      label={t(lang, 'display').resetView}
      data-tooltip={t(lang, 'display').resetView}
      onclick={() => {
        collapse();
        commands.resetView();
      }}
    />
  </div>
</div>

<style>
  @layer features {
    /*
     * No plate: the letters and axes are markings on the picture, held off tissue by the stage's halo. The
     * chevrons and Reset view keep a small glyph by the axes; on a coarse pointer only their hit area grows,
     * outward, never past the gutter.
     */
    .orientation-gizmo {
      /* How far a letter's centre goes: its drawn circle (18 px) stays inside the span. */
      --gizmo-reach: calc(var(--gizmo-span) / 2 - 9px);
      position: absolute;
      z-index: 2;
      top: calc(
        var(--vis-top) + var(--gizmo-drop, var(--key-top)) + var(--stage-gutter) -
          var(--gizmo-spill)
      );
      right: calc(var(--vis-right) + var(--key-right) + var(--stage-gutter) - var(--gizmo-spill));
      width: var(--gizmo-size);
      height: var(--gizmo-size);
      pointer-events: none;
    }
    .orientation-gizmo[hidden] {
      display: none;
    }
    .orientation-gizmo :global(button) {
      pointer-events: auto;
    }
    .orientation-gizmo[data-compact] {
      top: calc(var(--vis-top) + var(--key-top) + var(--space-1));
      right: calc(var(--vis-right) + var(--key-right) + var(--space-1));
      width: var(--control-height);
      height: var(--control-height);
    }
    .gizmo-trigger {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      z-index: 102;
      padding: 0;
      border: 1px solid var(--stage-edge);
      border-radius: var(--radius-control);
      background: var(--overlay-plate);
      color: var(--overlay-ink);
      cursor: pointer;
    }
    .gizmo-trigger :global(svg) {
      width: min(var(--icon-size), 32px);
      height: min(var(--icon-size), 32px);
    }
    .orientation-gizmo[data-expanded] {
      z-index: 4;
    }
    /* Leave the tissue visible while turning it. Hide a rule the controls would cut. */
    :global(#viewport):has(.orientation-gizmo[data-expanded])
      :global(:is(.scale-bar, .orientation)) {
      visibility: hidden;
    }
    .orientation-gizmo[data-expanded] .gizmo-controls {
      position: absolute;
      top: 0;
      right: 0;
      width: max(112px, var(--gizmo-size));
      height: max(112px, var(--gizmo-size));
      border-radius: var(--radius-control);
      background: var(--scrim);
      box-shadow: 0 0 0 1px var(--stage-edge);
      pointer-events: auto;
    }
    .gizmo-trigger[aria-expanded='true'] {
      background: var(--overlay-track);
      border-color: transparent;
    }
    @media (hover: hover) and (pointer: fine) {
      .gizmo-trigger:hover {
        background: var(--overlay-plate-hover);
      }
    }
    .gizmo-field {
      position: absolute;
      top: 50%;
      left: 50%;
    }
    .gizmo-axes {
      position: absolute;
      top: calc(-1 * var(--gizmo-reach));
      left: calc(-1 * var(--gizmo-reach));
      width: calc(2 * var(--gizmo-reach));
      height: calc(2 * var(--gizmo-reach));
      overflow: visible;
    }
    .gizmo-axes .halo {
      stroke: var(--overlay-halo-core);
      stroke-width: 3;
    }
    .gizmo-axes .ink {
      stroke: var(--overlay-ink-faint);
      stroke-width: 1;
    }
    /* Unscaled targets; only the drawn circle shrinks with depth. The one drawn in front takes the press. */
    .gizmo-centre,
    .gizmo-letter {
      position: absolute;
      top: 0;
      left: 0;
      display: grid;
      place-items: center;
      width: var(--gizmo-target);
      height: var(--gizmo-target);
      margin: calc(var(--gizmo-target) / -2);
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      cursor: pointer;
    }
    .gizmo-letter[data-behind='true'] {
      pointer-events: none;
    }
    .gizmo-letter:global([data-behind='true']:not(:focus-visible)) > span {
      visibility: hidden;
    }
    .gizmo-centre {
      z-index: 50;
    }
    .gizmo-centre::before {
      content: '';
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--overlay-ink-muted);
      box-shadow: 0 0 0 1.5px var(--overlay-halo-core);
    }
    .gizmo-letter {
      transform: translate(
        calc(var(--x, 0) * var(--gizmo-reach)),
        calc(var(--y, 0) * var(--gizmo-reach))
      );
      color: var(--overlay-ink);
      /* Drawn inside fixed circles, like the icons: the reader's text size would crowd them. */
      font-size: 13px;
      font-weight: 600;
      line-height: 18px;
    }
    /*
     * A drawn circle of 18 px; pointing away, smaller and dimmer. The held view's is the accent. The outer
     * ring, as the centre dot's, cuts a nearer circle out of one it overlaps, so the overlap reads as depth.
     */
    .gizmo-letter > span {
      display: grid;
      place-items: center;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background-color: var(--overlay-raised);
      box-shadow:
        inset 0 0 0 1px var(--overlay-halo-core),
        0 0 0 1.5px var(--overlay-halo-core);
      scale: calc(0.8 + 0.2 * var(--near, 1));
    }
    .gizmo-letter[data-facing='away'] {
      color: var(--overlay-ink-muted);
    }
    .gizmo-letter:global([data-facing='away']) > span {
      background-color: var(--overlay-track);
    }
    .gizmo-letter[aria-pressed='true'] {
      color: var(--overlay-halo-core);
    }
    .gizmo-letter[aria-pressed='true'] > span,
    .gizmo-centre[aria-pressed='true']::before {
      background-color: var(--overlay-accent);
    }
    @media (hover: hover) and (pointer: fine) {
      .gizmo-letter:hover:not([aria-pressed='true']) {
        color: var(--overlay-ink);
      }
      .gizmo-letter:hover:not([aria-pressed='true']) > span {
        background-color: var(--overlay-control-border);
      }
      .gizmo-centre:hover:not([aria-pressed='true'])::before {
        background: var(--overlay-ink);
      }
    }
    /* Pressed, at once and in place: the disc sinks to the plate inside a lighter ring. */
    .gizmo-letter:active:not([aria-pressed='true']) {
      color: var(--overlay-ink);
    }
    .gizmo-letter:active:not([aria-pressed='true']) > span {
      background-color: var(--overlay-plate-hover);
      box-shadow: inset 0 0 0 1px var(--overlay-control-border);
    }
    .gizmo-centre:active:not([aria-pressed='true'])::before {
      background: var(--overlay-control-border);
    }
    .gizmo-letter[aria-pressed='true']:active > span,
    .gizmo-centre[aria-pressed='true']:active::before {
      background-color: var(--overlay-accent-hover);
    }
    /* Over the letters' targets where they meet: a chevron's glyph is the chevron's to the ring. */
    .orientation-gizmo :global(.icon-button) {
      position: absolute;
      z-index: 101;
      width: var(--gizmo-target);
      height: var(--gizmo-target);
      min-width: 0;
      min-height: 0;
      color: var(--overlay-ink-muted);
    }
    /* Keep the halo local to each glyph. Thin arrows otherwise disappear when a zoom
     * puts bright tissue behind them. Enlarged glyphs stay within their fixed targets. */
    .orientation-gizmo :global(.icon-button .control-icon) {
      width: min(var(--icon-size), var(--gizmo-target));
      height: min(var(--icon-size), var(--gizmo-target));
      border-radius: 50%;
      background: var(--overlay-halo);
      stroke-width: 2.25;
    }
    .orientation-gizmo :global(.gizmo-reset .control-icon) {
      box-shadow: 0 0 0 2px var(--overlay-halo);
      stroke-width: 2;
    }
    @media (hover: hover) and (pointer: fine) {
      .orientation-gizmo :global(.icon-button:hover) {
        background: none;
        color: var(--overlay-ink);
      }
    }
    .orientation-gizmo :global(.icon-button:focus-visible) {
      color: var(--overlay-ink);
    }
    /* A finger held on a chevron turns the model; it must not start a pan that cancels the press. */
    .orientation-gizmo :global(.gizmo-turn) {
      touch-action: none;
      color: var(--overlay-ink-muted);
      transition:
        opacity var(--ui-transition) var(--ease-ui),
        color var(--ui-transition) var(--ease-ui);
    }
    /* The chevrons wait for the pointer on the gizmo, a touch on it, or a key's focus in it. */
    @media (hover: hover) and (pointer: fine) {
      .orientation-gizmo:not([data-expanded], [data-touched], :hover, :has(:focus-visible))
        :global(.gizmo-turn) {
        opacity: 0;
      }
    }
    @media (pointer: coarse) {
      .orientation-gizmo:not([data-expanded], [data-touched], :focus-within) :global(.gizmo-turn) {
        opacity: 0;
        pointer-events: none;
      }
    }
    /* Each chevron's target starts at the ring and grows outward; its glyph keeps to the ring. */
    .orientation-gizmo :global(.gizmo-turn[data-side='right']) {
      top: calc(50% - var(--gizmo-target) / 2);
      left: calc(50% + var(--gizmo-ring));
      justify-content: flex-start;
    }
    .orientation-gizmo :global(.gizmo-turn[data-side='left']) {
      top: calc(50% - var(--gizmo-target) / 2);
      right: calc(50% + var(--gizmo-ring));
      justify-content: flex-end;
    }
    .orientation-gizmo :global(.gizmo-turn[data-side='up']) {
      bottom: calc(50% + var(--gizmo-ring));
      left: calc(50% - var(--gizmo-target) / 2);
      align-items: flex-end;
    }
    .orientation-gizmo :global(.gizmo-turn[data-side='down']) {
      top: calc(50% + var(--gizmo-ring));
      left: calc(50% - var(--gizmo-target) / 2);
      align-items: flex-start;
    }
    .orientation-gizmo :global(.gizmo-turn[data-side='left'] .control-icon) {
      rotate: 180deg;
    }
    .orientation-gizmo :global(.gizmo-turn[data-side='up'] .control-icon) {
      rotate: -90deg;
    }
    .orientation-gizmo :global(.gizmo-turn[data-side='down'] .control-icon) {
      rotate: 90deg;
    }
    /*
     * In the corner under the axes, its glyph toward them. On a phone the stage is short once the sheet or
     * a colour key takes its band, and the right letter comes level with that corner: there it takes the
     * left corner instead, clear of the letter.
     */
    .orientation-gizmo :global(.gizmo-reset) {
      right: 0;
      bottom: 0;
      align-items: flex-start;
      justify-content: flex-start;
    }
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .orientation-gizmo :global(.gizmo-reset) {
        right: auto;
        left: 0;
        justify-content: flex-end;
      }
    }
  }

  @layer a11y {
    @media (forced-colors: active) {
      .gizmo-letter > span,
      .gizmo-centre::before {
        outline: 1px solid ButtonText;
        outline-offset: -1px;
      }
      /* These markings sit on the black imaging canvas in every system palette. */
      .gizmo-axes {
        forced-color-adjust: none;
      }
      .orientation-gizmo :global(.icon-button .control-icon) {
        forced-color-adjust: none;
        color: var(--overlay-ink);
      }
      .gizmo-letter[aria-pressed='true'],
      .gizmo-centre[aria-pressed='true'] {
        outline: 2px solid Highlight;
        outline-offset: 1px;
      }
      /* Keep the system outlines. Some palettes use a dark Highlight on the black canvas. */
      .orientation-gizmo :global(button:is(:focus-visible, [aria-pressed='true']))::after {
        content: '';
        position: absolute;
        inset: 0;
        pointer-events: none;
        border-radius: inherit;
        forced-color-adjust: none;
      }
      .orientation-gizmo :global(button[aria-pressed='true'])::after {
        outline: 2px solid var(--overlay-ink);
        outline-offset: -5px;
      }
      .orientation-gizmo :global(button:focus-visible)::after {
        border: 2px solid var(--overlay-ink);
        box-shadow: inset 0 0 0 1px var(--overlay-halo-core);
      }
    }
  }
</style>
