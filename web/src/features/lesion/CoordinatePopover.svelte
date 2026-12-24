<!--
  The Coordinate popover's body, a published coordinate's entry: the numbers as a paper prints them
  and the template they are in, placed on this brain by that template's field. What cannot be read, or lies beyond the template's brain, is said under the field and not placed.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type { CoordinatePlacement } from '../../lib/controller/coordinates.ts';
  import { isSurfaceRas, parseCoordinate } from '../../lib/core/coordinates/parse.ts';
  import { readoutOf } from '../../lib/core/coordinates/readout.ts';
  import { UNSTATED } from '../../lib/core/coordinates/spaces.ts';
  import { formatRas } from '../../lib/core/format.ts';
  import { framed, t, templateCopy } from '../../lib/core/i18n/index.ts';
  import type { LesionStore } from '../../lib/state/lesion.svelte.ts';
  import type { Language } from '../../lib/types/index.ts';
  import Select from '../../lib/ui/Select.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';
  import { coordinateWording, spaceOptions } from '../../lib/core/coordinates/space-wording.ts';

  let {
    lesion,
    placement,
    typed,
    lang,
    reportShown,
    onReport,
    onPeaks,
  }: {
    lesion: LesionStore;
    placement: Pick<CoordinatePlacement, 'metadata' | 'place'>;
    /** Numbers typed elsewhere for the field to open with, before the placed coordinate's. */
    typed?: string | undefined;
    lang: Language;
    /** The report is in the panel in front, with its own Remove. */
    reportShown: () => boolean;
    /** Open the report in the panel. */
    onReport: () => void;
    onPeaks?: ((event: MouseEvent) => void) | undefined;
  } = $props();

  const uid = $props.id();
  const fieldId = `coordinate-field-${uid}`;
  const spaceId = `coordinate-space-${uid}`;
  const noteId = `coordinate-note-${uid}`;
  const errorId = `coordinate-error-${uid}`;

  const options = $derived(spaceOptions(placement.metadata, lang));
  const placed = $derived(lesion.kind === 'coordinate' ? lesion.sphere : null);
  const readout = $derived(readoutOf(placement.metadata));

  // A coordinate a link placed opens in the field as it was entered.
  let text = $state(untrack(() => typed ?? lesion.coordinate?.entered.join(', ') ?? ''));
  let space = $state(untrack(() => lesion.coordinate?.space ?? UNSTATED));
  const copy = $derived(coordinateWording(lang, placement.metadata, space));
  let error = $state<'unreadable' | 'surfaceRas' | 'outside' | 'failed' | null>(null);
  /** The entry itself is at fault: its words sit under the field until it reads. */
  const misread = $derived(error === 'unreadable' || error === 'surfaceRas');
  let busy = $state(false);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const entered = parseCoordinate(text);
    if (!entered) {
      error = isSurfaceRas(text) ? 'surfaceRas' : 'unreadable';
      await tick();
      document.getElementById(fieldId)?.focus();
      return;
    }
    error = null;
    busy = true;
    // The first placement downloads the field, and the reader may edit meanwhile: an answer only
    // speaks for the entry still shown.
    const asked = { text, space };
    const answer = (next: typeof error) => {
      if (text === asked.text && space === asked.space) error = next;
    };
    try {
      if (!(await placement.place(entered, space))) answer('outside');
    } catch (cause) {
      console.error(cause);
      answer('failed');
    } finally {
      busy = false;
    }
  }

  /** The button goes with the coordinate, so focus moves to the field. */
  async function remove(event: MouseEvent) {
    const hadFocus = document.activeElement === event.currentTarget;
    lesion.remove();
    await tick();
    if (hadFocus) document.getElementById(fieldId)!.focus();
  }
</script>

<form novalidate onsubmit={submit}>
  <label class="stage-field-label" for={fieldId}>{copy.field}</label>
  <input
    id={fieldId}
    type="text"
    autocomplete="off"
    spellcheck="false"
    placeholder={copy.example}
    aria-invalid={misread}
    aria-describedby={error ? `${errorId} ${noteId}` : noteId}
    bind:value={text}
    oninput={(event) => {
      if (!misread || parseCoordinate(event.currentTarget.value)) error = null;
    }}
  />
  {#if error && misread}
    <p id={errorId} class="error" role="alert">{copy[error]}</p>
  {/if}
  {#if options.length > 1}
    <div class="stage-field">
      <label class="stage-field-label" for={spaceId}>{copy.space}</label>
      <Select
        id={spaceId}
        {options}
        bind:value={space}
        onchange={() => {
          if (!misread) error = null;
        }}
      />
    </div>
  {/if}
  <p id={noteId} class="hint">{copy.note}</p>
  {#if error && !misread}
    <p id={errorId} class="error" role="alert">{copy[error]}</p>
  {/if}
  <div class="place">
    <button type="submit" class="stage-command" disabled={busy}>
      {busy ? copy.placing : copy.place}
    </button>
    {#if onPeaks}
      <button
        type="button"
        class="stage-command stage-command-quiet"
        aria-haspopup="dialog"
        disabled={busy}
        onclick={onPeaks}
      >
        {copy.peaks}
      </button>
    {/if}
  </div>
  {#if placed}
    <p class="centre">
      {(readout.mni ? templateCopy(lang) : copy).landed(
        framed(formatRas(readout.point([...placed.centre]), lang), lang, readout.mni),
      )}
    </p>
    {#if !reportShown()}
      <div class="actions">
        <button type="button" class="stage-command" onclick={onReport}>
          {t(lang, 'lesionTool').showReport}
        </button>
        <button type="button" class="stage-command stage-command-quiet" onclick={remove}>
          {t(lang, 'lesionTool').remove}
        </button>
      </div>
    {/if}
  {/if}
</form>
<p class="stage-methods"><MethodsLink page="coordinate" {lang} /></p>

<style>
  @layer features {
    form {
      --danger: var(--overlay-danger);
    }
    /* Typed and pasted from papers, so its digits line up. */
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
    /* The example in the empty field, at the contrast a search field's has (elements.css). */
    input::placeholder {
      color: var(--text-tertiary);
      opacity: 1;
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
    .place {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-top: var(--space-3);
    }
    .centre {
      margin: var(--space-3) 0 0;
      font-size: var(--text-caption);
      font-variant-numeric: tabular-nums;
      color: var(--overlay-ink);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: var(--space-2);
      margin-top: var(--space-3);
      padding-top: var(--space-3);
      border-top: 1px solid var(--overlay-border);
    }
  }
</style>
