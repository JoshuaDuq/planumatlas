<!-- Opens a published map by its NeuroVault number or page address. Folded: most maps are files. -->
<script lang="ts">
  import * as words from '../../lib/core/i18n/areas/neurovault.ts';
  import { imageNumber } from '../../lib/core/user-map/neurovault.ts';
  import type { Language } from '../../lib/types/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';

  let {
    lang,
    into,
    busy,
    onOpen,
  }: {
    lang: Language;
    /** Where the image goes: an empty tool, beside the map shown, or over it. */
    into: 'submit' | 'add' | 'replace';
    busy: boolean;
    /** Opens the image; true once it is read, so a failed one can be asked for again. */
    onOpen: (image: number) => Promise<boolean>;
  } = $props();

  const uid = $props.id();
  const fieldId = `neurovault-image-${uid}`;
  const hintId = `neurovault-hint-${uid}`;
  const errorId = `neurovault-error-${uid}`;

  const copy = $derived(lang === 'fr' ? words.fr : words.en);
  let open = $state(false);
  let text = $state('');
  let unreadable = $state(false);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const image = imageNumber(text);
    unreadable = image === null;
    if (image !== null && (await onOpen(image))) text = '';
  }
</script>

<div class="neurovault">
  <Disclosure summary={copy.open} bind:open>
    <form novalidate onsubmit={submit}>
      <label class="stage-field-label" for={fieldId}>{copy.field}</label>
      <input
        id={fieldId}
        type="text"
        autocomplete="off"
        spellcheck="false"
        aria-invalid={unreadable}
        aria-describedby={unreadable ? `${errorId} ${hintId}` : hintId}
        bind:value={text}
        oninput={() => (unreadable = false)}
      />
      {#if unreadable}<p id={errorId} class="error" role="alert">{copy.unreadable}</p>{/if}
      <p id={hintId} class="hint">{copy.hint}</p>
      <button type="submit" class="stage-command" disabled={busy}>{copy[into]}</button>
    </form>
  </Disclosure>
</div>

<style>
  @layer features {
    .neurovault {
      margin-top: var(--space-3);
    }
    form {
      padding-top: var(--space-2);
    }
    input {
      box-sizing: border-box;
      width: 100%;
      height: var(--control-height);
      padding: 0 var(--space-3);
      border: 1px solid var(--border-control);
      border-radius: var(--radius-control);
      background: var(--surface-base);
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-variant-numeric: tabular-nums;
    }
    input[aria-invalid='true'] {
      border-color: var(--danger);
    }
    @media (hover: hover) and (pointer: fine) {
      input:hover:not(:focus) {
        border-color: var(--text-secondary);
      }
    }
    @media (pointer: coarse) {
      input {
        height: 44px;
      }
    }
    .hint,
    .error {
      margin: var(--space-2) 0 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--overlay-ink-muted);
    }
    .error {
      color: var(--danger);
    }
    button {
      margin-top: var(--space-3);
    }
  }
</style>
