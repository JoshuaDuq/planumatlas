<!--
  The keyboard shortcuts sheet (ui/chrome/shortcuts.js, index.html:679-687): the keys grouped by
  area and what a mouse or finger does on the model. The single-key shortcuts are turned on and off
  above the keys they are (WCAG 2.1.4).
  Opened by the settings menu's item and by `?` through `open`; mounted only by I3b (decision 0008).
  Native modal Dialog: trap, Escape, inert page, `data-instant` and focus return are U5's. It does
  not isolate keys: `?` must reach the page keymap to close it.
  - the title takes initial focus, not Close (deviations/s5b-initial-focus.md);
  - one <div> per group, not an unnamed <section> (deviations/s5b-group-structure.md);
  - a range's dash is read as "to" (deviations/s5b-shortcut-strings.md).
-->
<script lang="ts">
  import { PHONE_QUERY, type Language } from '../../lib/types/index.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { ShortcutGroup } from '../../lib/core/i18n/areas/shortcuts.ts';
  import ChoiceGroup from '../../lib/ui/ChoiceGroup.svelte';
  import Dialog from '../../lib/ui/Dialog.svelte';

  interface Props {
    open?: boolean;
    instant?: boolean;
    lang: Language;
    /** The reader has not turned single-key shortcuts off (WCAG 2.1.4). */
    singleKeys: boolean;
    onSingleKeys: (on: boolean) => void;
    /** Takes focus on close when the opener is hidden (the settings menu's item): the ⋯ button. */
    fallbackFocus: () => HTMLElement | null;
  }

  let {
    open = $bindable(false),
    instant = $bindable(false),
    lang,
    singleKeys,
    onSingleKeys,
    fallbackFocus,
  }: Props = $props();

  // Opened by `?` with nothing focused, it closes the same way: focus stays on the page
  // (shortcuts.js:109,125). The fallback is for an opener that went away, not for none.
  let openedFromBody = false;
  let gesturesFirst = $state(false);
  $effect.pre(() => {
    if (!open) return;
    openedFromBody = document.activeElement === document.body;
    // A phone or tablet tap should reach gestures without scrolling past 25 keys.
    // Keyboard opens are instant. Keep the reading order stable on rotation.
    gesturesFirst = !instant && matchMedia(`${PHONE_QUERY}, (pointer: coarse)`).matches;
  });

  const copy = $derived(t(lang, 'shortcuts'));
  const singleKeysId = $props.id();

  /** A dash between two keys is a range, not a key to press (shortcuts.js:12-13). */
  const isRange = (token: string) => /^[–—-]$/.test(token);
  const caps = (keys: string) => keys.split(' ').filter(Boolean);
</script>

<!-- A group's terms are keys drawn as caps, or, for the gestures, words that are no key to press. -->
{#snippet group([title, rows]: ShortcutGroup, keys: boolean)}
  <div class="shortcuts-section">
    <h3 class="shortcuts-group">{title}</h3>
    <dl class="shortcuts-list" class:gestures={!keys}>
      {#each rows as [term, description]}
        <dt>
          {#if keys}
            {#each caps(term) as token}
              {#if isRange(token)}
                <span class="key-range">
                  <span aria-hidden="true">{token}</span><span class="visually-hidden">
                    {copy.rangeTo}
                  </span>
                </span>
              {:else}
                <kbd>{token}</kbd>
              {/if}
            {/each}
          {:else}
            {term}
          {/if}
        </dt>
        <dd>{description}</dd>
      {/each}
    </dl>
  </div>
{/snippet}

<Dialog
  bind:open
  bind:instant
  fallbackFocus={() => (openedFromBody ? null : fallbackFocus())}
  closeLabel={copy.close}
>
  {#snippet heading(id)}
    <!-- Native modal dialogs focus an `autofocus` descendant on open (HTML standard, dialog focusing steps). -->
    <!-- svelte-ignore a11y_autofocus -->
    <h2 {id} class="shortcuts-title" tabindex="-1" autofocus>{copy.title}</h2>
  {/snippet}
  {#if gesturesFirst}
    {@render group(copy.gestures, false)}
  {/if}
  <div class="shortcuts-single">
    <p id={singleKeysId}>
      {copy.singleKeys} <span class="shortcuts-note">{copy.singleKeysNote}</span>
    </p>
    <ChoiceGroup
      labelledby={singleKeysId}
      options={[
        { value: 'on', label: copy.singleKeysOn, name: copy.singleKeysOn },
        { value: 'off', label: copy.singleKeysOff, name: copy.singleKeysOff },
      ]}
      bind:value={() => (singleKeys ? 'on' : 'off'), (next) => onSingleKeys(next === 'on')}
    />
  </div>
  <div class="shortcuts-groups">
    {#each copy.groups as keys}
      {@render group(keys, true)}
    {/each}
    {#if !gesturesFirst}
      {@render group(copy.gestures, false)}
    {/if}
  </div>
</Dialog>

<style>
  @layer features {
    .shortcuts-title {
      margin: 0;
    }
    .shortcuts-section {
      container: shortcut-group / inline-size;
    }
    /* Key column then description; the keycaps carry the rows, so only each group is ruled. */
    .shortcuts-group {
      margin: 0;
      padding: var(--space-6) 0 var(--space-2);
      border-bottom: 1px solid var(--border-subtle);
      font-size: var(--text-caption);
      font-weight: 600;
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .shortcuts-section:first-of-type .shortcuts-group {
      padding-top: var(--space-4);
    }
    /* The key column holds its longest row, Shift and the four arrows, on one line, also where
       another font draws wider arrows. */
    .shortcuts-list {
      display: grid;
      grid-template-columns: 10.75rem minmax(0, 1fr);
      margin: 0;
      padding-top: var(--space-1);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .shortcuts-list dt,
    .shortcuts-list dd {
      margin: 0;
      padding: var(--space-1) 0;
    }
    .shortcuts-list dt {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: var(--space-1);
      padding-right: var(--space-4);
    }
    .shortcuts-list dd {
      overflow-wrap: anywhere;
    }
    .gestures dt {
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .shortcuts-single {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);
      padding-top: var(--space-4);
    }
    .shortcuts-single p {
      margin: 0;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .shortcuts-single :global(.choice-group [role='radio']) {
      min-width: 3.5rem;
    }
    .shortcuts-note {
      display: block;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    /* Two columns where the window has the width, so the sheet is read whole, without scrolling. */
    @media (min-width: 1100px) and (min-height: 481px) {
      :global(.dialog):has(.shortcuts-title) {
        width: min(72rem, calc(100vw - var(--space-8)));
      }
      .shortcuts-groups {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        column-gap: var(--space-8);
      }
      /* The left column's keys are short: its descriptions take the room, and fewer of them wrap. */
      .shortcuts-groups .shortcuts-section:nth-child(odd) .shortcuts-list {
        grid-template-columns: 7.5rem minmax(0, 1fr);
      }
      .shortcuts-groups .shortcuts-group {
        padding-top: var(--space-4);
      }
      .shortcuts-groups dt,
      .shortcuts-groups dd {
        padding-block: 3px;
      }
    }
    /* Stack only when the key column would leave too little room for the description. */
    @container shortcut-group (max-width: 28rem) {
      .shortcuts-list {
        grid-template-columns: minmax(0, 1fr);
      }
      .shortcuts-list dt {
        padding: var(--space-2) 0 var(--space-1);
      }
      .shortcuts-list dd {
        padding: 0;
      }
    }
  }
</style>
