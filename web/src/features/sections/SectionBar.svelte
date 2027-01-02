<!--
  The section row above the dock's tools while a plane is cut. A `role=group` named by the plane.
  - Position: a native slider (one cut build at a time, `aria-valuetext` in signed millimetres) and the exact
    field beside it. The field applies on change; empty puts the position back; a value outside the plane's
    range is not applied and is explained under the row. Neither
    takes the cut's value back while the reader is on it.
  - Reverse side, Linked MRI (`M`), and Close, which hands focus to the Section tool before the row goes.
    While compact (`stage.sectionCompact`: always on a phone, elsewhere when the first line would not fit),
    Linked MRI stays visible and Reverse side folds behind a disclosure.
  - An oblique cut adds tilt and azimuth sliders.
  - Every slider steps in whole units of its own (mm, degrees): arrows one, Page Up and Page Down ten, Home
    and End to the ends; a wheel over it one a notch, ten with Shift. A wheel holds a slider as focus does,
    until the pointer leaves it.
  - The position slider has a line of its own, under the plane's name, exact field and controls.
  - While the chosen plane's anatomy is prepared the row names the plane and says so, with nothing to move.
  - The status sentence is spoken from a live region that stays when the row goes, so closing the section
    is heard. It waits while a slider is dragged or the position slider
    has focus, and is said once the reader lets go; the shown line leaves out the position.
  - The first line's width is measured into `stage.sectionNeed` whenever its words change.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import type { Attachment } from 'svelte/attachments';
  import { on } from 'svelte/events';
  import { ARIA_KEYSHORTCUTS } from '../../lib/controller/keymap.ts';
  import { singleKeyShortcut } from '../../lib/ui/single-key-shortcut.ts';
  import { cutPosition, parseDecimal, withUnit } from '../../lib/core/format.ts';
  import { cutCopy } from '../../lib/core/i18n/index.ts';
  import type { StageLayout } from '../../lib/state/stage-layout.svelte.ts';
  import type { View } from '../../lib/state/view.svelte.ts';
  import { PHONE_QUERY, type Language } from '../../lib/types/index.ts';
  import { trackDrag } from '../../lib/ui/drag.ts';
  import IconButton from '../../lib/ui/IconButton.svelte';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { enteredOffset, type SectionControls } from './section-controls.svelte.ts';
  import { axisEnds, degrees, rangeMessage, sectionSentences } from './section-text.ts';

  interface Props {
    controls: SectionControls;
    stage: Pick<StageLayout, 'sectionNeed' | 'sectionCompact' | 'fontEpoch'>;
    lang: Language;
    /** The colouring on screen, for the note the sentence ends with. */
    view: Pick<View, 'surfaceColor' | 'paint'>;
    /** The tract reference is shown alone, without the brain or its cut. */
    tractReference: boolean;
    /** Linked MRI is currently open, so its trigger latches as pressed. */
    mriOpen?: boolean;
    onToggleMri?: (options: { instant: boolean }) => void;
  }

  let {
    controls,
    stage,
    lang,
    view,
    tractReference,
    mriOpen = false,
    onToggleMri,
  }: Props = $props();

  const uid = $props.id();
  const positionId = `cut-position-${uid}`;
  const detailsId = `cut-details-${uid}`;
  const anglesId = `cut-angles-${uid}`;
  const errorId = `cut-error-${uid}`;

  const copy = $derived(cutCopy(lang, controls.mni));
  // `lang` is read from a view replaced at every cut; this changes only with the language.
  const words = $derived(lang);
  const plane = $derived(controls.plane);
  const shown = $derived(plane !== 'off' && !tractReference);
  const pending = $derived(controls.pending);
  // A failure is drawn even when no plane is cut: the first cut is the one that downloads, and it can fail.
  const failed = $derived(controls.failure !== null);
  const compact = $derived(stage.sectionCompact);
  const ends = $derived(axisEnds(plane, lang));
  const [minimum, maximum] = $derived(controls.offsetRange);
  // The slider travels the anatomy; the exact field takes any legal position.
  const [start, end] = $derived(controls.travel);

  let bar: HTMLElement;
  let details = $state<HTMLElement>();
  let more = $state<HTMLElement>();
  let expanded = $state(false);

  // The slider and the field each keep what the reader is doing with them until they leave.
  let rangeFocused = $state(false);
  let numberFocused = $state(false);
  // Chrome does not focus a slider dragged by touch, so focus alone would let each cut pull the thumb back.
  let dragging = $state<'position' | 'angles' | null>(null);
  let draft = $state(0);
  let numberText = $state('');
  let exactOffset = $state<number | null>(null);
  // A typed offset carries the reader's precision. An oblique thumb position inherits its
  // fractional grid origin from the geometry; its ordinary readout stays at a tenth.
  const readout = (offset: number) =>
    enteredOffset(offset, exactOffset) ?? Number(offset.toFixed(1));
  let invalid = $state(false);
  let tilt = $state(0);
  let azimuth = $state(0);
  let angleFocused = $state(false);
  const phone = new MediaQuery(PHONE_QUERY);
  // When the phone layout folds the angles, keep the slider the reader is using exposed.
  $effect.pre(() => {
    if (phone.current && untrack(() => angleFocused)) expanded = true;
  });
  // The slider a wheel is moving, held until the pointer leaves it: the cut lags a fast wheel.
  let wheeling = $state<'position' | 'angles' | null>(null);

  $effect.pre(() => {
    const offset = controls.offset;
    if (dragging === 'position' || controls.sliding === 'position') return;
    if (!untrack(() => rangeFocused || wheeling === 'position')) draft = offset;
    if (!untrack(() => numberFocused)) {
      // Untracked: a step's exact value comes ahead of its cut, and would be read on the old offset.
      numberText = cutPosition(
        untrack(() => readout(offset)),
        lang,
      );
      invalid = false;
    }
  });
  $effect.pre(() => {
    const { tilt: nextTilt, azimuth: nextAzimuth } = controls.state;
    if (dragging === 'angles' || controls.sliding === 'angles') return;
    if (untrack(() => angleFocused || wheeling === 'angles')) return;
    tilt = nextTilt;
    azimuth = nextAzimuth;
  });

  // A failure belongs to the cut it happened on: when the mode changes it is dropped, not just hidden, so a
  // command that moves the plane away and back does not bring it back.
  const cutMode = $derived(controls.state.mode);
  let seenMode = untrack(() => cutMode);
  $effect.pre(() => {
    if (cutMode === seenMode) return;
    seenMode = cutMode;
    untrack(() => controls.forgetFailure());
  });

  const sentences = $derived(
    sectionSentences({
      lang,
      state: controls.state,
      active: controls.active,
      offset: readout(controls.offset),
      mni: controls.mni,
      spacing: controls.spacing,
      surfaceColor: view.surfaceColor,
      paint: view.paint,
      nextbrain: controls.nextbrain,
      colourAtlases: controls.colourAtlases,
      failure: controls.failure,
      failureOperation: controls.failureOperation,
    }),
  );
  // A live region rewritten at every step of a drag is noise; the sentence waits until the slider is left.
  let said = $state(untrack(() => sentences.said));
  $effect(() => {
    const next = sentences.said;
    if (!dragging && !rangeFocused && !wheeling) said = next;
  });

  /** A slider's drag lasts from its first input until it is released, cancelled or left (`trackDrag`). */
  const tracked: Attachment<HTMLInputElement> = (slider) => {
    const drag = trackDrag([slider], () => (dragging = null));
    return () => drag.dispose();
  };

  type Range = readonly [number, number];
  const TILT: Range = [0, 90];
  const AZIMUTH: Range = [-180, 180];
  const KEY_STEPS: Record<string, number> = {
    ArrowRight: 1,
    ArrowUp: 1,
    ArrowLeft: -1,
    ArrowDown: -1,
    PageUp: 10,
    PageDown: -10,
    Home: -Infinity,
    End: Infinity,
  };
  const clamp = (value: number, [low, high]: Range) => Math.min(high, Math.max(low, value));

  /**
   * A slider's own keys and wheel, in whole units (APG Slider). The native slider steps by its `step` and
   * pages by a tenth of its range, 25.6 mm or 36°. A wheel notch that cannot move it, or one with Ctrl or
   * Meta (the browser's zoom), is left to the page, as the linked MRI's wheel is.
   */
  function stepping(
    kind: 'position' | 'angles',
    value: () => number,
    range: () => Range,
    move: (value: number) => void,
  ): Attachment<HTMLInputElement> {
    return (slider) => {
      const stops = [
        on(slider, 'keydown', (event) => {
          const step = KEY_STEPS[event.key];
          if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
          event.preventDefault();
          const next = clamp(value() + step, range());
          if (next !== value()) move(next);
        }),
        // Not passive: a wheel that moves the slider must not also scroll the page.
        on(
          slider,
          'wheel',
          (event) => {
            if (slider.disabled || event.ctrlKey || event.metaKey) return;
            // Shift turns the wheel horizontal on some platforms.
            const delta = event.deltaY || (event.shiftKey ? event.deltaX : 0);
            const next = clamp(value() - Math.sign(delta) * (event.shiftKey ? 10 : 1), range());
            if (next === value()) return;
            event.preventDefault();
            wheeling = kind;
            move(next);
          },
          { passive: false },
        ),
        ...(['pointerleave', 'pointercancel', 'blur'] as const).map((type) =>
          on(slider, type, release),
        ),
      ];
      return () => {
        stops.forEach((stop) => stop());
        // A slider removed under the pointer (a plane being prepared, a plane change) gets no pointerleave.
        if (wheeling === kind) wheeling = null;
      };
    };

    function release() {
      if (wheeling !== kind) return;
      wheeling = null;
      if (kind === 'position') leavePosition();
      else catchUpAngles();
    }
  }

  function movePosition(next: number) {
    // A whole-millimetre step from an entered value keeps its digits, not the float sum's noise. An end
    // no whole step reaches (an oblique Home or End) is not an entered value.
    const entered = enteredOffset(draft, exactOffset);
    const places = String(entered).split('.')[1]?.length ?? 0;
    exactOffset =
      entered === null
        ? null
        : enteredOffset(next, Number((entered + Math.round(next - entered)).toFixed(places)));
    const offset = exactOffset ?? next;
    draft = offset;
    numberText = cutPosition(readout(offset), lang);
    invalid = false;
    controls.slideOffset(offset, exactOffset !== null);
  }

  function moveAngles(nextTilt: number, nextAzimuth: number) {
    tilt = nextTilt;
    azimuth = nextAzimuth;
    controls.slideAngles(tilt, azimuth);
  }

  /** The position slider, no longer held, takes the cut's value. */
  function leavePosition() {
    if (!rangeFocused && wheeling !== 'position') draft = controls.offset;
  }

  /**
   * The Section tool, or the model when the tract reference hides every tool. Decided by the tract
   * reference, not by what is drawn: this runs before the dock hides the tool.
   */
  function focusTool() {
    const dock = bar.parentElement!;
    // The Section tool carries its label as `section-tool-…` (Dock.svelte).
    const next = tractReference
      ? dock.parentElement!.querySelector<HTMLElement>(':scope > canvas')
      : [...dock.querySelectorAll<HTMLElement>('.stage-tool')].find((tool) =>
          tool.querySelector('[id^="section-tool-"]'),
        );
    next!.focus({ preventScroll: true });
  }

  // Before the row goes: focus inside it would otherwise fall to the page.
  $effect.pre(() => {
    if (shown) return;
    wheeling = null;
    const group = untrack(() => bar?.querySelector('[role="group"]'));
    if (group?.contains(document.activeElement)) focusTool();
  });

  // Keep focus in the section when the compact layout trades the checkbox for its disclosure.
  $effect.pre(() => {
    const active = document.activeElement;
    const disappearing = compact ? details : more;
    if ((compact && expanded) || !disappearing?.contains(active)) return;
    tick().then(() => {
      if (document.activeElement !== active && document.activeElement !== document.body) return;
      const target = compact
        ? more
        : (details?.querySelector<HTMLInputElement>('input:enabled') ??
          bar.querySelector<HTMLButtonElement>('.cut-mri'));
      if (target?.checkVisibility()) target.focus();
    });
  });

  /**
   * The first line's natural width, the slider asking for none, in one forced layout, read again only
   * when its words, its plane or the webfont change. Chrome reads a touch that follows on the measured
   * width, so a measure at every cut made a drag jump.
   */
  $effect(() => {
    void [words, plane, pending, stage.fontEpoch];
    if (!shown) {
      stage.sectionNeed = 0;
      return;
    }
    const style = getComputedStyle(bar.parentElement!);
    // Measured uncompacted; the attribute is put back before anything is drawn.
    const compactAttribute = bar.dataset.compact!;
    delete bar.dataset.compact;
    bar.dataset.measure = '';
    const width =
      bar.offsetWidth + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
    delete bar.dataset.measure;
    bar.dataset.compact = compactAttribute;
    stage.sectionNeed = width;
  });

  /** Leaving a cut angle's slider: both sliders catch up with the cut, as the position slider does. */
  function leaveAngles() {
    angleFocused = false;
    catchUpAngles();
  }

  function catchUpAngles() {
    if (angleFocused || wheeling === 'angles') return;
    // While a slide is building the cut lags the sliders: the cut catches up when it lands.
    if (controls.sliding !== 'angles') ({ tilt, azimuth } = controls.state);
  }

  function closeSection() {
    focusTool();
    void controls.close();
  }

  function inPositionRange(value: number) {
    return Number.isFinite(value) && value >= minimum && value <= maximum;
  }

  function commitNumber(field: HTMLInputElement) {
    if (field.value.trim() === '') {
      numberText = cutPosition(readout(controls.offset), lang);
      invalid = false;
      return;
    }
    const typed = parseDecimal(field.value);
    if (!inPositionRange(typed)) {
      invalid = true;
      return;
    }
    invalid = false;
    exactOffset = typed;
    controls.setOffset(typed);
  }
</script>

<div
  bind:this={bar}
  class="section-bar"
  data-shown={shown ? '' : undefined}
  data-failed={failed ? '' : undefined}
  data-pending={pending}
  data-compact={compact}
  data-expanded={expanded}
>
  {#if shown}
    <div role="group" aria-label={copy.sectionNames[plane as keyof typeof copy.sectionNames]}>
      <div class="section-bar-row">
        <span class="section-bar-name">{copy.modes[plane]}</span>
        {#if !pending}
          <div class="cut-position-row">
            <label class="visually-hidden" for={positionId}>{copy.axes[plane]}</label>
            <span class="cut-end" aria-hidden="true">{ends[0]}</span>
            <input
              id={positionId}
              type="range"
              min={start}
              max={end}
              step={Number.isInteger((draft - start) * 2) ? '0.5' : 'any'}
              value={draft}
              disabled={!controls.active}
              aria-valuetext={withUnit(cutPosition(readout(draft), lang, true), 'mm', lang)}
              {@attach tracked}
              {@attach stepping(
                'position',
                () => draft,
                () => [start, end],
                movePosition,
              )}
              onfocus={() => (rangeFocused = true)}
              onblur={() => {
                rangeFocused = false;
                leavePosition();
              }}
              oninput={(event) => {
                dragging = 'position';
                // The thumb moves on the original half-millimetre grid. Exact entries can sit between ticks.
                const tick = Math.round((event.currentTarget.valueAsNumber - start) * 2);
                const offset = start + Math.min(tick, Math.floor((end - start) * 2)) / 2;
                event.currentTarget.valueAsNumber = offset;
                exactOffset = null;
                movePosition(offset);
              }}
            />
            <span class="cut-end" aria-hidden="true">{ends[1]}</span>
          </div>
          <input
            class="cut-number"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            disabled={!controls.active}
            aria-label={copy.exactPositionAria}
            aria-invalid={invalid}
            aria-describedby={invalid ? errorId : undefined}
            bind:value={numberText}
            oninput={(event) => {
              if (invalid && inPositionRange(parseDecimal(event.currentTarget.value)))
                invalid = false;
            }}
            onfocus={() => {
              numberFocused = true;
              if (!invalid) numberText = cutPosition(controls.offset, lang);
            }}
            onblur={() => {
              numberFocused = false;
              if (!invalid) numberText = cutPosition(readout(controls.offset), lang);
            }}
            onchange={(event) => commitNumber(event.currentTarget)}
          />
          <span class="cut-unit" aria-hidden="true">{copy.unit}</span>
          <button
            bind:this={more}
            type="button"
            class="stage-icon-button cut-more"
            aria-expanded={expanded}
            aria-controls={phone.current && plane === 'oblique'
              ? `${detailsId} ${anglesId}`
              : detailsId}
            aria-label={copy.moreControls}
            onclick={() => (expanded = !expanded)}
          >
            <span class="stage-tool-chevron" aria-hidden="true"></span>
          </button>
          <div bind:this={details} id={detailsId} class="cut-details">
            <label class="check">
              <input
                type="checkbox"
                data-tooltip={copy.reverseSide}
                checked={controls.state.reverse}
                disabled={!controls.active}
                onchange={(event) => controls.setReverse(event.currentTarget.checked)}
              />
              <span>{copy.reverseShort}</span>
            </label>
          </div>
          <button
            type="button"
            class="stage-command cut-mri"
            aria-pressed={mriOpen}
            aria-keyshortcuts={singleKeyShortcut(ARIA_KEYSHORTCUTS.linkedMri)}
            aria-disabled={controls.opening ? 'true' : undefined}
            data-tooltip={mriOpen ? copy.closeMprTitle : copy.openMprTitle}
            onclick={(event) =>
              (onToggleMri ?? controls.openLinkedMri)({ instant: isKeyboardActivation(event) })}
          >
            {copy.openLinkedMpr}
          </button>
        {/if}
        <IconButton
          icon="close"
          class="cut-close"
          label={copy.closeCut}
          data-tooltip={copy.closeCut}
          onclick={closeSection}
        />
      </div>
      {#if invalid && !pending}
        <p id={errorId} class="cut-error">{rangeMessage([minimum, maximum], lang)}</p>
      {/if}
      {#if controls.state.mode === 'oblique' && !pending}
        <div id={anglesId} class="section-bar-row cut-angles" hidden={phone.current && !expanded}>
          <label class="cut-angle">
            <span>{copy.tiltShort}</span>
            <input
              type="range"
              data-tooltip={copy.tilt}
              min={TILT[0]}
              max={TILT[1]}
              step="1"
              value={tilt}
              aria-valuetext={degrees(tilt, lang)}
              {@attach tracked}
              {@attach stepping(
                'angles',
                () => tilt,
                () => TILT,
                (next) => moveAngles(next, azimuth),
              )}
              onfocus={() => (angleFocused = true)}
              onblur={leaveAngles}
              oninput={(event) => {
                dragging = 'angles';
                moveAngles(event.currentTarget.valueAsNumber, azimuth);
              }}
            />
            <output aria-hidden="true">{degrees(tilt, lang)}</output>
          </label>
          <label class="cut-angle">
            <span>{copy.azimuthShort}</span>
            <input
              type="range"
              data-tooltip={copy.azimuth}
              min={AZIMUTH[0]}
              max={AZIMUTH[1]}
              step="1"
              value={azimuth}
              aria-valuetext={degrees(azimuth, lang, true)}
              {@attach tracked}
              {@attach stepping(
                'angles',
                () => azimuth,
                () => AZIMUTH,
                (next) => moveAngles(tilt, next),
              )}
              onfocus={() => (angleFocused = true)}
              onblur={leaveAngles}
              oninput={(event) => {
                dragging = 'angles';
                moveAngles(tilt, event.currentTarget.valueAsNumber);
              }}
            />
            <output aria-hidden="true">{degrees(azimuth, lang, true)}</output>
          </label>
        </div>
      {/if}
    </div>
  {/if}
  <!-- The slider and the field state the position; the sentence carrying it is spoken once it settles. -->
  <p role="status" class="cut-status">
    <span class="visually-hidden">{said}</span>{#if shown || failed}<span aria-hidden="true">
        {sentences.shown}
      </span>{/if}
  </p>
</div>

<style>
  @layer features {
    /* The dock's upper row while a plane is cut, ruled off from the tools under it. */
    .section-bar:is([data-shown], [data-failed]) {
      /* The plane's name starts on the tools' words: the toolbar's inset and a tool's padding. */
      padding: var(--space-1) var(--space-1) var(--space-2) calc(var(--space-1) + var(--space-3));
      border-bottom: 1px solid var(--overlay-border);
      color: var(--overlay-ink);
    }
    /* With no plane and no failure only the live region is left, and it draws nothing. */
    .section-bar:not([data-shown], [data-failed]) .cut-status {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .section-bar-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-3);
      min-height: var(--control-height);
    }
    /* The plane, its exact position and the controls on one line; the slider under them, the row's width. */
    .section-bar[data-pending='false'] .section-bar-row:first-child {
      display: grid;
      grid-template-columns: auto auto auto auto auto minmax(0, 1fr) auto;
      grid-template-areas:
        'name number unit reverse mri . close'
        'position position position position position position position';
      row-gap: 0;
    }
    .section-bar-name {
      grid-area: name;
      flex: none;
      font-size: var(--text-stage);
      font-weight: 600;
    }
    .cut-position-row {
      grid-area: position;
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
      padding-right: var(--space-2);
    }
    .cut-end {
      flex: none;
      min-width: 1ch;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-weight: 600;
      letter-spacing: 0.06em;
      text-align: center;
      color: var(--overlay-ink-muted);
    }
    /*
     * A 24px hit area around the 2px track. The position slider's natural length gives its 14px thumb 512px
     * of travel: a pixel for each 0.5 mm step of the head's 256 mm. The angle sliders share their row.
     */
    input[type='range'] {
      appearance: none;
      flex: 1 1 auto;
      width: calc(512px + 14px);
      min-width: 64px;
      height: 24px;
      margin: 0;
      padding: 0;
      background: transparent;
      cursor: pointer;
    }
    input[type='range']::-webkit-slider-runnable-track {
      height: 2px;
      background: var(--border-control);
      border-radius: 1px;
    }
    input[type='range']::-moz-range-track {
      height: 2px;
      background: var(--border-control);
      border-radius: 1px;
    }
    input[type='range']::-webkit-slider-thumb {
      appearance: none;
      width: 14px;
      height: 14px;
      margin-top: -6px;
      background: var(--surface-base);
      border: 2px solid var(--accent);
      border-radius: 50%;
    }
    input[type='range']::-moz-range-thumb {
      width: 10px;
      height: 10px;
      background: var(--surface-base);
      border: 2px solid var(--accent);
      border-radius: 50%;
    }
    input:disabled {
      cursor: default;
    }
    .cut-number {
      grid-area: number;
      flex: none;
      width: 4.5rem;
      height: var(--control-height);
      padding: 0 var(--space-2);
      border: 1px solid var(--border-control);
      border-radius: var(--radius-control);
      background-color: var(--surface-base);
      color: var(--text-primary);
      font-size: var(--text-stage);
      font-variant-numeric: tabular-nums;
      text-align: right;
    }
    /* The same hover edge as the stage's select. */
    @media (hover: hover) and (pointer: fine) {
      .cut-number:hover:not(:disabled, [aria-invalid='true']) {
        border-color: var(--text-secondary);
      }
    }
    .cut-number[aria-invalid='true'] {
      border-color: var(--overlay-danger);
    }
    .cut-unit {
      grid-area: unit;
      margin-left: calc(var(--space-1) - var(--space-3));
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--overlay-ink-muted);
    }
    .cut-error {
      margin: var(--space-1) 0 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--overlay-danger);
    }
    .cut-mri {
      grid-area: mri;
    }
    .cut-mri[aria-pressed='true'] {
      border: 1px solid var(--overlay-accent);
      background: var(--overlay-accent-wash);
      color: var(--overlay-accent);
    }
    .cut-details {
      grid-area: details;
      display: contents;
    }
    .check {
      grid-area: reverse;
      display: flex;
      flex: none;
      align-items: center;
      gap: var(--space-2);
      min-height: var(--control-height);
      margin: 0;
      font-size: var(--text-stage);
      white-space: nowrap;
      cursor: pointer;
    }
    input[type='checkbox'] {
      appearance: none;
      display: grid;
      place-content: center;
      flex: none;
      width: 16px;
      height: 16px;
      margin: 0;
      border: 1px solid var(--border-control);
      border-radius: var(--radius-small);
      background: var(--surface-base);
      cursor: pointer;
    }
    input[type='checkbox']::before {
      content: '';
      width: 8px;
      height: 4px;
      border-left: 1.5px solid transparent;
      border-bottom: 1.5px solid transparent;
      transform: rotate(-45deg) translateY(-1px);
    }
    input[type='checkbox']:checked {
      background: var(--accent);
      border-color: var(--accent);
    }
    input[type='checkbox']:checked::before {
      border-color: var(--surface-base);
    }
    .stage-icon-button,
    .section-bar :global(.icon-button.cut-close) {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: var(--control-height);
      height: var(--control-height);
      padding: 0;
      border: 0;
      border-radius: var(--radius-small);
      background: none;
      color: var(--overlay-ink-muted);
      cursor: pointer;
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        color var(--ui-transition) var(--ease-ui),
        transform var(--press-transition) var(--ease-ui);
    }
    .stage-icon-button:active:not(:focus-visible) {
      transform: scale(var(--press-scale));
    }
    @media (hover: hover) and (pointer: fine) {
      .stage-icon-button:hover:not(:disabled),
      .section-bar :global(.icon-button.cut-close:hover) {
        background: var(--overlay-plate-hover);
        color: var(--overlay-ink);
      }
    }
    .cut-more {
      grid-area: more;
      display: none;
    }
    .section-bar :global(.cut-close) {
      grid-area: close;
      margin-left: auto;
    }
    .cut-angles {
      margin-top: var(--space-1);
      padding-right: var(--space-2);
    }
    .cut-angle {
      display: flex;
      flex: 1 1 220px;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
      font-size: var(--text-stage);
      color: var(--overlay-ink-muted);
    }
    .cut-angle input[type='range'] {
      width: 160px;
    }
    .cut-angle output {
      min-width: 5ch;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      text-align: right;
      color: var(--overlay-ink);
    }
    .section-bar:is([data-shown], [data-failed]) .cut-status {
      margin: var(--space-1) 0 0;
      padding-right: var(--space-2);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--overlay-ink-muted);
    }

    /*
     * Compact (`stage.sectionCompact`, where the first line would not fit): it keeps the plane and the exact
     * position and Linked MRI. Reverse side opens from the disclosure beside the slider.
     */
    .section-bar[data-compact='true'][data-pending='false'] .section-bar-row:first-child {
      grid-template-columns: auto auto auto minmax(0, 1fr) auto auto;
      grid-template-areas:
        'name number unit . mri close'
        'position position position position position more'
        'details details details details details details';
      column-gap: var(--space-2);
    }
    .section-bar[data-compact='true'] .cut-unit {
      margin-left: calc(var(--space-1) - var(--space-2));
    }
    .section-bar[data-compact='true'] .cut-number {
      width: 4rem;
    }
    .section-bar[data-compact='true'] .cut-more {
      display: inline-flex;
      justify-self: end;
    }
    .section-bar[data-compact='true'] .cut-mri {
      padding-inline: var(--space-2);
    }
    .section-bar[data-compact='true'] .cut-details {
      display: none;
    }
    .section-bar[data-compact='true'][data-expanded='true'] .cut-details {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: 0 var(--space-2) var(--space-1) 0;
    }

    /* Measured whole on one line, out of the dock's flow and unseen, for `stage.sectionNeed`. */
    .section-bar:global([data-measure]) {
      position: absolute;
      top: 0;
      left: 0;
      width: max-content;
      visibility: hidden;
    }
    .section-bar:global([data-measure]) .section-bar-row:first-child {
      flex-wrap: nowrap;
    }
    /* The slider fills whatever width the first line leaves; it does not ask for its own. */
    .section-bar:global([data-measure]) input[type='range'] {
      width: 0;
      min-width: 0;
    }
    .section-bar:global([data-measure]) :is(.cut-more, .cut-angles, .cut-error, .cut-status) {
      display: none;
    }

    /* The phone's rules, on the literal twin of PHONE_QUERY. */
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      /* A cut plane's row takes the stage's width. */
      :global(.stage-dock:has(> .section-bar[data-shown])) {
        width: calc(100% - var(--vis-left) - var(--vis-right) - 2 * var(--stage-gutter));
      }
      /* Always compact here, on the tools' words. */
      .section-bar[data-shown] {
        padding: var(--space-1) 0 0 var(--space-3);
      }
      .section-bar[data-shown]:not([data-measure]) {
        container: cut-bar / inline-size;
      }
      /* Keep the slider's full travel when larger text needs another line for the actions. */
      @container cut-bar (max-width: 18rem) {
        .section-bar[data-compact='true'][data-pending='false'] .section-bar-row:first-child {
          grid-template-columns: auto minmax(0, 4rem) minmax(0, 1fr) auto;
          grid-template-areas:
            'name number unit unit'
            'mri mri mri close'
            'position position position more'
            'details details details details';
        }
        .section-bar[data-compact='true'] .cut-number {
          max-width: 100%;
        }
        .section-bar[data-compact='true'] .cut-mri {
          justify-self: start;
        }
      }
      .cut-angles {
        flex-wrap: wrap;
        padding-bottom: var(--space-1);
      }
      input[type='range'] {
        height: 44px;
      }
      /* Folded, the status line still speaks; it is simply not drawn, unless it is a failure. */
      .section-bar:not([data-expanded='true'], [data-failed]) .cut-status {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
      .section-bar[data-shown][data-expanded='true'] .cut-status {
        padding-bottom: var(--space-2);
      }
      /* 16px, so a phone does not zoom the page into the field. */
      .cut-number {
        font-size: var(--text-title);
      }
      /* The field meets the scrollport's top edge. Keep its ring inside the validation border. */
      .cut-number:focus-visible {
        outline-offset: -4px;
      }
    }
    /* A short landscape stage uses one row when the dock has room for the slider and its ends. */
    @media (max-height: 480px) and (orientation: landscape) {
      /* The touch slider already separates the status text from the actions above it. */
      @container cut-bar (18rem < width < 26.2rem) {
        .section-bar[data-compact='true'][data-failed] .cut-status {
          margin-top: 0;
        }
      }
      @container cut-bar (min-width: 26.2rem) {
        .section-bar[data-compact='true'][data-pending='false'] .section-bar-row:first-child {
          grid-template-columns: auto auto auto minmax(5.5rem, 1fr) auto auto auto;
          grid-template-areas:
            'name number unit position mri more close'
            'details details details details details details details';
        }
      }
      @container cut-bar (26.2rem <= width < 28rem) {
        .section-bar[data-compact='true'][data-pending='false'] .section-bar-row:first-child {
          column-gap: var(--space-1);
        }
        .section-bar[data-compact='true'] .cut-unit {
          margin-left: 0;
        }
        .cut-position-row {
          gap: var(--space-1);
          padding: 0 0 0 var(--space-1);
        }
      }
    }
    @media (pointer: coarse) {
      input[type='range'] {
        height: 44px;
      }
      .check {
        min-height: 44px;
      }
      input[type='range']::-webkit-slider-thumb {
        width: 20px;
        height: 20px;
        margin-top: -9px;
      }
      input[type='range']::-moz-range-thumb {
        width: 20px;
        height: 20px;
      }
    }
    /* Use one small gap between the value and its unit on the narrowest phones. */
    @media (max-width: 360px) {
      .section-bar[data-compact='true'] .cut-unit {
        margin-left: 0;
      }
      .section-bar[data-compact='true'][data-pending='false'] .section-bar-row:first-child {
        column-gap: var(--space-1);
      }
    }
  }

  @layer a11y {
    @media (prefers-reduced-motion: reduce) {
      .stage-icon-button,
      .section-bar :global(.icon-button.cut-close) {
        transition-property: background-color, color;
      }
      .stage-icon-button:active {
        transform: none;
      }
    }
    @media (forced-colors: active) {
      .cut-number:focus-visible {
        outline: 2px solid Highlight;
      }
      .cut-number[aria-invalid='true'] {
        border-color: CanvasText;
        border-width: 2px;
      }
      /* A transparent track is forced to nothing; the track and thumb keep system colours of their own. */
      input[type='range'] {
        forced-color-adjust: none;
      }
      input[type='range']::-webkit-slider-runnable-track {
        background: CanvasText;
      }
      input[type='range']::-moz-range-track {
        background: CanvasText;
      }
      input[type='range']::-webkit-slider-thumb {
        background: Canvas;
        border-color: CanvasText;
      }
      input[type='range']::-moz-range-thumb {
        background: Canvas;
        border-color: CanvasText;
      }
      input[type='range']:focus-visible {
        outline: 2px solid Highlight;
      }
      /* The tick would be forced to ink on every box, checked or not: the system control draws itself. */
      input[type='checkbox'] {
        appearance: auto;
        background: Canvas;
        border-color: CanvasText;
      }
      input[type='checkbox']::before {
        content: none;
      }
    }
  }
</style>
