<!--
  The detail view's location bar, "‹ Mode › Place". An APG breadcrumb: a labelled nav holding an ordered
  list. The first item is a Back button (the list/detail view is not a URL, so it is not a link); the last
  is the place, a button that shows it in the list, so it keeps aria-current="location" while shown
  (deviations/h5-breadcrumb-current.md). `stepper` (X3) and `trailing` (S3's restore) are the slots to the
  right, then the tab's search as an icon, which shows the list with its search field in focus, as `/` does
  (2026-11-20 review: the detail's own search line took 48 px above its title).
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { Crumb } from '../../lib/core/workspace.ts';
  import type { Language } from '../../lib/types/index.ts';
  import { ARIA_KEYSHORTCUTS } from '../../lib/controller/keymap.ts';
  import { singleKeyShortcut } from '../../lib/ui/single-key-shortcut.ts';
  import IconButton from '../../lib/ui/IconButton.svelte';

  type Props = {
    lang: Language;
    /** From `locationCrumbs`: the mode, then its place when it has one. */
    crumbs: readonly Crumb[];
    onBack: () => void;
    onGroup: () => void;
    backLabel?: string;
    /** What Back leads to when that is not the mode's list: the region a link was followed from. */
    backPlace?: string;
    backBusy?: boolean;
    back?: HTMLButtonElement | null;
    stepper?: Snippet;
    trailing?: Snippet;
    /** The tab's search, named by its label; none where the tab has no search. */
    search?: { label: string; onclick: () => void };
  };

  let {
    lang,
    crumbs,
    onBack,
    onGroup,
    backLabel,
    backPlace,
    backBusy,
    back = $bindable(null),
    stepper,
    trailing,
    search,
  }: Props = $props();

  const copy = $derived(t(lang, 'workspace'));
  const list = $derived(crumbs[0]);
  const group = $derived(crumbs[1]);
  const target = $derived(backPlace ?? list.label);
</script>

<!-- Keep hints above this row so keyboard focus on Back leaves the new title readable. -->
<div
  class="detail-location"
  data-tooltip-side="top"
  class:named-back={(backLabel || backPlace) && !group}
>
  <nav class="detail-path" class:mode-back={group && !backLabel} aria-label={copy.path}>
    <ol>
      <li>
        <button
          type="button"
          class="detail-back"
          aria-label={backLabel ?? copy.back(target)}
          data-tooltip={(group || backPlace) && !backLabel ? copy.back(target) : undefined}
          aria-disabled={backBusy || undefined}
          bind:this={back}
          onclick={onBack}
        >
          <span class="chevron back-chevron" aria-hidden="true"></span>
          <span class="detail-back-label">{backLabel ?? target}</span>
        </button>
      </li>
      {#if group}
        <li>
          <span class="chevron" aria-hidden="true"></span>
          <button
            type="button"
            class="detail-crumb"
            aria-current="location"
            aria-label={copy.showInList(group.label)}
            data-tooltip={copy.showInList(group.label)}
            onclick={onGroup}
          >
            {group.label}
          </button>
        </li>
      {/if}
    </ol>
  </nav>
  {#if stepper}
    <div class="detail-stepper">{@render stepper()}</div>
  {/if}
  {#if trailing}
    <div class="detail-trailing">{@render trailing()}</div>
  {/if}
  {#if search}
    <IconButton
      class="detail-search"
      icon="search"
      label={search.label}
      data-tooltip={search.label}
      aria-keyshortcuts={singleKeyShortcut(ARIA_KEYSHORTCUTS.search)}
      onclick={search.onclick}
    />
  {/if}
</div>

<style>
  @layer features {
    /*
     * One line at tab height: the way back, then the place it names, then the circuit stepper
     * and one quiet text action in the trailing slot. The place gives way to an ellipsis
     * before the way back does.
     */
    .detail-location {
      display: flex;
      align-items: center;
      flex: none;
      height: var(--tab-height);
      /* The rule is drawn inside, so the way back and the crumb keep the bar's full 44px as their target. */
      box-shadow: inset 0 -1px var(--border-subtle);
      background: var(--surface-base);
    }
    /* A translated Restore command can need several lines at the reader's text size. */
    .detail-location:has(.detail-trailing > :global(button)) {
      height: auto;
      min-height: var(--tab-height);
    }
    /*
     * The path starts from its own width, so on a short row the place and the trailing action give way
     * together: the action wraps to a second line rather than leave the place a letter (French's
     * "Rétablir la vue précédente" left "A." of a region's group).
     */
    .detail-path {
      flex: 1 1 auto;
      align-self: stretch;
      min-width: 0;
    }
    ol {
      display: flex;
      height: 100%;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      min-width: 0;
    }
    li:has(+ li) {
      flex: none;
    }
    .detail-location:has(.detail-crumb) {
      container: detail-location / inline-size;
    }
    /* With Restore beside two crumbs, Back can shorten before the group loses its target. */
    .detail-location:has(.detail-trailing > :global(button)) .detail-path:has(li + li) {
      --group-slot: calc(2 * var(--space-8) + var(--space-3));
      min-width: calc(var(--control-height) + var(--group-slot));
    }
    .detail-location:has(.detail-trailing > :global(button)) li:has(+ li) {
      flex-shrink: 1;
    }
    .detail-location:has(.detail-trailing > :global(button)) li + li {
      min-width: var(--group-slot);
    }
    .back-chevron {
      --chevron-turn: 180deg;
    }
    .detail-back,
    .detail-crumb {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
      height: 100%;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: 0;
      background: none;
      color: var(--text-secondary);
      font: inherit;
      text-align: left;
      cursor: pointer;
      transition: background-color var(--ui-transition) var(--ease-ui);
    }
    .detail-back:active:not(:focus-visible),
    .detail-crumb:active:not(:focus-visible) {
      background: var(--surface-pressed);
      transition-duration: 0s;
    }
    .detail-back:focus-visible,
    .detail-crumb:focus-visible,
    .detail-trailing :global(button:focus-visible) {
      outline-offset: -2px;
    }
    /* Breadcrumbs share the panel's content column. */
    .detail-back {
      padding-left: var(--panel-inset);
    }
    .detail-crumb {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--text-primary);
      font-weight: 600;
    }
    .detail-back-label {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .named-back:has(.detail-trailing > :global(button)) .detail-back-label {
      white-space: normal;
      overflow-wrap: anywhere;
      text-wrap: balance;
    }
    .detail-back[aria-disabled='true'] {
      color: var(--text-tertiary);
      cursor: default;
    }
    .detail-stepper {
      display: contents;
    }
    .detail-location:has(:global(.start-route)) {
      flex-wrap: wrap;
      height: auto;
      min-height: var(--tab-height);
    }
    .detail-location:has(:global(.start-route)) .detail-path {
      flex-basis: 0;
      min-height: var(--tab-height);
    }
    /* The bar's full height, its glyph on the panel's inset. */
    .detail-location > :global(.detail-search) {
      flex: none;
      align-self: stretch;
      width: auto;
      height: auto;
      padding: 0 var(--panel-inset) 0 var(--space-2);
      border-radius: 0;
    }
    .detail-location > :global(.detail-search:focus-visible) {
      outline-offset: -2px;
    }
    .detail-trailing {
      display: flex;
      flex: 0 1 auto;
      align-self: stretch;
    }
    .detail-trailing > :global(button) {
      height: auto;
      padding: 0 var(--panel-inset) 0 var(--space-2);
      border: 0;
      border-radius: 0;
      background: none;
      color: var(--accent);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      text-align: start;
      text-wrap: balance;
    }
    /* Give a named return destination its own row when Restore also needs the space. */
    @container detail-panel (max-width: 13rem) {
      .named-back:has(.detail-trailing > :global(button)) {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
      }
      .named-back .detail-path:has(~ .detail-trailing > :global(button)) {
        grid-column: 1 / -1;
        min-height: var(--control-height);
      }
      .named-back .detail-trailing > :global(button) {
        min-height: var(--control-height);
        padding-left: var(--panel-inset);
      }
    }
    @container detail-location (max-width: 13rem) {
      .detail-location:has(:global(.start-route)) .detail-path {
        flex-basis: 100%;
        min-height: var(--control-height);
      }
      .detail-stepper > :global(.circuit-stepper:has(.start-route)) {
        flex: 1;
        min-width: 0;
        grid-template-columns: minmax(0, 1fr);
        margin: 0 0 var(--space-1) var(--panel-inset);
      }
      .detail-stepper :global(.start-route) {
        padding-inline: var(--space-2);
      }
      /* The selected tab above already names the mode. Keep its back arrow and show the place. */
      .mode-back .detail-back-label,
      .mode-back li + li > .chevron {
        display: none;
      }
      .mode-back .detail-back {
        min-width: var(--control-height);
      }
      .detail-crumb {
        padding-inline: var(--space-1);
      }
      .detail-back {
        gap: var(--space-1);
        padding-right: var(--space-1);
      }
      .detail-location > :global(.detail-search) {
        padding-left: var(--space-1);
      }
    }
    @media (hover: hover) and (pointer: fine) {
      .detail-back:hover:not([aria-disabled='true']),
      .detail-crumb:hover {
        background: none;
        color: var(--accent);
      }
      .detail-trailing > :global(button:hover) {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
  }
  @layer a11y {
    /* Forced colours drop shadows: the rule returns as an edge. */
    @media (forced-colors: active) {
      .detail-location {
        border-bottom: 1px solid CanvasText;
      }
    }
  }
</style>
