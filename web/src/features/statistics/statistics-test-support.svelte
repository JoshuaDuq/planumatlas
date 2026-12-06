<!-- Fixture for the Statistics sheet tests: its opener, the live region and the ⋯ fallback. Not shipped. -->
<script lang="ts">
  import { onMount, type ComponentProps } from 'svelte';
  import { attachAnnouncer } from '../../lib/ui/announcer.svelte.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import StatisticsDialog from './StatisticsDialog.svelte';

  let {
    lang,
    ...dialog
  }: Omit<ComponentProps<typeof StatisticsDialog>, 'open' | 'instant' | 'fallbackFocus'> = $props();

  let open = $state(false);
  let instant = $state(false);
  let more: HTMLButtonElement;
  let region: HTMLElement;
  onMount(() => attachAnnouncer(region));
</script>

<div bind:this={region} role="status" aria-live="polite" class="visually-hidden"></div>
<button
  type="button"
  onclick={(event) => {
    instant = isKeyboardActivation(event);
    open = true;
  }}
>
  Statistics…
</button>
<button type="button" bind:this={more}>More</button>
<StatisticsDialog bind:open bind:instant {lang} fallbackFocus={() => more} {...dialog} />
