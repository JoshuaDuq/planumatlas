<!--
  A labelled native range (tract opacity and minimum length, MRI window). APG Slider, built on the
  native element: arrows step, PageUp/PageDown take the larger step, Home/End jump, and the platform
  supplies the roles and `aria-valuenow`. `aria-valuetext` is the formatted value, in the reader's
  notation (decimal comma and U+2212 minus come from `format`).

  - `oninput` fires while the thumb moves; `onchange` when the value is committed. The readout
    follows the thumb either way, so a caller applies on whichever suits it.
  - `value` is not copied into a control that has focus (the reader is moving it); the control
    catches up on blur.
-->
<script lang="ts">
  import { untrack } from 'svelte';

  let {
    label,
    value,
    min,
    max,
    step = 1,
    format,
    disabled = false,
    oninput,
    onchange,
  }: {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    /** The value as text in the reader's language: the readout and `aria-valuetext`. */
    format: (value: number) => string;
    disabled?: boolean;
    oninput?: (value: number) => void;
    onchange?: (value: number) => void;
  } = $props();

  const id = $props.id();

  let draft = $state(0);
  let rangeFocused = $state(false);

  $effect.pre(() => {
    const next = value;
    if (!untrack(() => rangeFocused)) draft = next;
  });
</script>

<div class="control-field">
  <div class="head">
    <label for="{id}-range">{label}</label>
    <output class="readout" for="{id}-range" aria-hidden="true">{format(draft)}</output>
  </div>
  <div class="inputs">
    <input
      id="{id}-range"
      class="slider"
      type="range"
      {min}
      {max}
      {step}
      {disabled}
      value={draft}
      aria-valuetext={format(draft)}
      onfocus={() => (rangeFocused = true)}
      onblur={() => {
        rangeFocused = false;
        draft = value;
      }}
      oninput={(event) => {
        draft = event.currentTarget.valueAsNumber;
        oninput?.(draft);
      }}
      onchange={(event) => onchange?.(event.currentTarget.valueAsNumber)}
    />
  </div>
</div>

<style>
  @layer components {
    .control-field {
      display: grid;
      gap: var(--space-2);
    }
    .head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-3);
    }
    label {
      display: block;
      font-size: var(--text-ui);
      font-weight: 500;
      color: var(--text-secondary);
    }
    .readout {
      flex: none;
      font-weight: 400;
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
    }
    .inputs {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }
    .slider {
      flex: 1;
      min-width: 0;
    }
  }
</style>
