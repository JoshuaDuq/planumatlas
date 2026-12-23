<!--
  Whatever reads the findings' and publications' text (state/clinical-prose.svelte.ts), shown once
  it is in. Until then a status line stands in its place, as tall as a panel, so what follows an
  opened finding comes into view once, where it stays. A failed download has Retry, or Reload once a
  newer deploy has replaced the file; any other failure would only fail again, so it has no button.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import type { ClinicalProse } from '../../lib/core/clinical/types.ts';
  import { codeOf } from '../../lib/core/i18n/errors.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { ClinicalProseStore } from '../../lib/state/clinical-prose.svelte.ts';
  import type { Language } from '../../lib/types/index.ts';

  let {
    prose,
    lang,
    children,
  }: { prose: ClinicalProseStore; lang: Language; children: Snippet<[ClinicalProse]> } = $props();

  const text = $derived(t(lang, 'clinical'));
  const code = $derived(prose.state.status === 'error' ? codeOf(prose.state.error) : null);

  function retry(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
    // The button goes with the failure, so focus moves to what heads it.
    const button = event.currentTarget;
    const head =
      button.closest('details')?.querySelector('summary') ??
      button.closest('dialog')?.querySelector('h2');
    head?.focus();
    prose.load();
  }
</script>

{#if prose.state.status === 'ready'}
  {@render children(prose.state.data)}
{:else if prose.state.status === 'error'}
  <p class="failure" role="alert">
    {code === 'asset-updated' ? t(lang, 'errors').updated : text.evidenceFailed}
  </p>
  {#if code === 'asset-updated'}
    <button type="button" onclick={() => void reloadWithoutStoredModels()}>
      {t(lang, 'errors').reload}
    </button>
  {:else if code === 'asset-fetch'}
    <button type="button" onclick={retry}>{t(lang, 'viewport').retry}</button>
  {/if}
{:else}
  <p class="loading" role="status">{text.evidenceLoading}</p>
{/if}

<style>
  @layer features {
    p {
      margin: var(--space-3) 0 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .loading {
      min-height: 100vh;
      color: var(--text-secondary);
    }
    .failure {
      color: var(--danger);
    }
    button {
      min-height: var(--control-height);
      margin-top: var(--space-3);
      padding: var(--space-1) var(--space-3);
      border: 1px solid transparent;
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
      cursor: pointer;
    }
    @media (hover: hover) and (pointer: fine) {
      button:hover {
        background: var(--surface-tonal-hover);
      }
    }
    @media (pointer: coarse) {
      button {
        min-height: 44px;
      }
    }
  }
</style>
