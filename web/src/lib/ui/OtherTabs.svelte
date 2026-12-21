<!--
  One line under a search field: the other tabs that find the same words, each a button that carries
  the search there. It is no part of the results, so it stays with the field while they scroll.
-->
<script lang="ts">
  import type { Elsewhere } from '../core/elsewhere.ts';
  import { count, grouped } from '../core/format.ts';
  import { t } from '../core/i18n/index.ts';
  import type { Explorer, Language } from '../types/index.ts';

  let {
    lang,
    others,
    onchoose,
  }: {
    lang: Language;
    others: readonly Elsewhere[];
    onchoose: (mode: Explorer) => void | Promise<void>;
  } = $props();

  const uid = $props.id();
  const copy = $derived(t(lang, 'navigator'));
  const tabs = $derived(t(lang, 'workspace').modes);
</script>

{#if others.length}
  <div class="other-tabs" role="group" aria-labelledby="{uid}-lead">
    <span id="{uid}-lead" class="lead">{copy.inOtherTabs}</span>
    {#each others as other, index (other.mode)}
      <span class="tab">
        <button
          type="button"
          data-tab={other.mode}
          aria-label={copy.showInTab(tabs[other.mode], count(other.count, 'match', lang))}
          onclick={() => onchoose(other.mode)}
        >
          <span class="name">{tabs[other.mode]}</span>
          <span class="measure">{grouped(other.count)}</span>
        </button>
        {#if index < others.length - 1}<span aria-hidden="true">·</span>{/if}
      </span>
    {/each}
  </div>
{/if}

<style>
  @layer components {
    .other-tabs {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .lead {
      margin-inline-end: var(--space-1);
    }
    /* A tab, its number and the dot after it wrap as one. */
    .tab {
      display: inline-flex;
      align-items: center;
      min-width: 0;
    }
    button {
      min-width: 24px;
      min-height: 24px;
      height: auto;
      margin: 0;
      padding: 0 var(--space-1);
      border: 0;
      background: none;
      color: var(--accent);
      font-size: inherit;
      font-weight: 400;
      line-height: inherit;
      text-align: start;
    }
    button:focus-visible {
      outline-offset: -2px;
    }
    @media (hover: hover) and (pointer: fine) {
      button:hover:not(:disabled) {
        background: none;
      }
      button:hover .name {
        color: var(--accent-hover);
        text-decoration: underline;
        text-underline-offset: 3px;
      }
    }
    @media (pointer: coarse) {
      button {
        min-width: 44px;
        min-height: 44px;
      }
    }
  }
</style>
