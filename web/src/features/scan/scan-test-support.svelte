<!-- Fixture for the scan dialog tests: its opener, the live region and the ⋯ fallback. Not shipped. -->
<script lang="ts">
  import { onMount, type ComponentProps } from 'svelte';
  import { attachAnnouncer } from '../../lib/ui/announcer.svelte.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import ScanDialog from './ScanDialog.svelte';

  let {
    lang,
    scan,
    dicomTool,
  }: Pick<ComponentProps<typeof ScanDialog>, 'lang' | 'scan' | 'dicomTool'> = $props();

  let open = $state(false);
  let instant = $state(false);
  let more: HTMLButtonElement;
  let region: HTMLElement;
  onMount(() => attachAnnouncer(region));
</script>

<div
  bind:this={region}
  role="status"
  aria-live="polite"
  class="visually-hidden"
  id="announcer"
></div>
<button
  type="button"
  onclick={(event) => {
    instant = isKeyboardActivation(event);
    open = true;
  }}
>
  Open your scan…
</button>
<button type="button" bind:this={more}>More</button>
<ScanDialog bind:open bind:instant {lang} {scan} {dicomTool} fallbackFocus={() => more} />
