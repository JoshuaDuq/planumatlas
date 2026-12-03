<script lang="ts">
  import { reloadWithoutStoredModels } from '../../lib/core/assets/published-assets.ts';
  import { codeOf } from '../../lib/core/i18n/errors.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import type { Language } from '../../lib/types/index.ts';

  let {
    error,
    message,
    lang,
    retry,
    returnFocusId,
  }: {
    error: unknown;
    message: string;
    lang: Language;
    retry: () => void;
    returnFocusId?: string;
  } = $props();

  const code = $derived(codeOf(error));

  function recover(event: MouseEvent) {
    if (code === 'asset-updated') return reloadWithoutStoredModels();
    const button = event.currentTarget as HTMLButtonElement;
    if (button === document.activeElement) {
      const target =
        (returnFocusId ? document.getElementById(returnFocusId) : null) ??
        button.closest('details')?.querySelector('summary') ??
        button.closest('.lesion-report')?.querySelector('h2');
      target?.focus();
    }
    retry();
  }
</script>

<p class="detail-note lesion-error" role="alert">
  {code === 'asset-updated' ? t(lang, 'errors').updated : message}
</p>
{#if code === 'asset-fetch' || code === 'asset-updated'}
  <div class="actions">
    <button type="button" onclick={recover}>
      {code === 'asset-updated' ? t(lang, 'errors').reload : t(lang, 'viewport').retry}
    </button>
  </div>
{/if}
