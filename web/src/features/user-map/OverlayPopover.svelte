<!--
  The Overlay popover's body: the reader's own NIfTI maps, read on their machine and carried onto this
  brain by the template's registration. The template is chosen as the Coordinate tool's is. With two
  maps, a choice names the one shown below it; the map added last is drawn on top.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { nativeSpace, scannerSpace } from '../../lib/core/coordinates/spaces.ts';
  import { t, templateCopy } from '../../lib/core/i18n/index.ts';
  import { entity } from '../../lib/core/user-map/file-name.ts';
  import { mapFileReason } from '../../lib/core/user-map/map-file-error.ts';
  import type { MapLayer, UserMapStore } from '../../lib/state/user-map.svelte.ts';
  import type { CoordinateSpaces, Language, LinkedMap } from '../../lib/types/index.ts';
  import ChoiceGroup from '../../lib/ui/ChoiceGroup.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';
  import { overlayWording } from '../../lib/core/coordinates/overlay-wording.ts';
  import { spaceOptions } from '../../lib/core/coordinates/space-wording.ts';
  import NeuroVaultForm from './NeuroVaultForm.svelte';
  import OverlayMap from './OverlayMap.svelte';

  let {
    map,
    spaces,
    scan = null,
    lang,
    onPlace,
    onFound,
  }: {
    map: UserMapStore;
    spaces: CoordinateSpaces;
    /** The file of the reader's scan this brain is; null on a published one. */
    scan?: string | null;
    lang: Language;
    /** Place a peak (template mm in `space`) as a published coordinate and show its report. */
    onPlace: (mm: [number, number, number], space: string, map: string) => void;
    /** What a map's new threshold, size or volume leaves of it, for a screen reader. */
    onFound: (layer: MapLayer, found: string) => void;
  } = $props();

  const uid = $props.id();
  const spaceId = `overlay-space-${uid}`;

  const options = $derived(spaceOptions(spaces, lang));

  // The map shown below the choice: the one picked, else the one on top, else the first slot.
  let picked = $state<number | null>(null);
  const layer = $derived.by(() => {
    const listed = map.listed;
    return listed.find((entry) => entry.slot === picked) ?? listed[0] ?? map.maps[0]!;
  });
  const current = $derived(layer.state);
  const copy = $derived(overlayWording(lang, spaces, layer.space));
  // A map just read leaves a slot for another beside it.
  const beside = $derived(current.status === 'ready' && map.free !== null);
  // In slot order, so a choice keeps its place when the other map is drawn on top.
  const choices = $derived(
    map.maps
      .filter(({ state }) => state.status !== 'empty')
      .map(({ slot, state, title }) => ({
        value: String(slot),
        label: state.status === 'ready' ? title : state.status === 'empty' ? '' : state.name,
      })),
  );

  let input: HTMLInputElement;
  let chooseButton: HTMLButtonElement;
  // The file input reads into the map shown, or into a new slot on top.
  let adding = false;
  // The slot a file was last read into: its threshold field takes focus once it is ready.
  let readInto = $state<number | null>(null);

  function choose(add: boolean) {
    adding = add;
    input.click();
  }

  function read(file: File) {
    // A BIDS name gives MNI152NLin2009cAsym by its published label.
    const space = entity(file.name, 'space');
    const named = spaces.spaces.find(({ label }) => label === space)?.id ?? null;
    if (adding && map.free !== null) {
      picked = readInto = map.free;
      void map.add(file, named);
    } else {
      readInto = layer.slot;
      void layer.open(file, named);
    }
  }

  /** Into an empty slot while there is one, else over the map shown, drawn as NeuroVault describes it. */
  async function openImage(image: number): Promise<boolean> {
    const source: LinkedMap = {
      image,
      threshold: null,
      max: null,
      space: null,
      colours: null,
      opacity: 1,
      minVoxels: 0,
    };
    const into = beside ? map.maps[map.free!]! : layer;
    picked = readInto = into.slot;
    await (beside ? map.add(source) : into.open(source));
    return into.image === image && into.state.status === 'ready';
  }

  /** The button goes with the map, so focus moves to the one that chooses another. */
  async function remove(event: MouseEvent) {
    const hadFocus = document.activeElement === event.currentTarget;
    layer.remove();
    picked = null;
    await tick();
    if (hadFocus) chooseButton.focus();
  }
</script>

<div class="overlay" aria-busy={current.status === 'loading'}>
  {#if choices.length > 1}
    <ChoiceGroup
      class="map-choice stage-tabs"
      label={copy.maps}
      options={choices}
      bind:value={
        () => String(layer.slot),
        (slot) => {
          picked = Number(slot);
          readInto = null;
        }
      }
    />
  {/if}
  {#if current.status === 'ready'}
    {#key layer.slot}
      <OverlayMap
        {layer}
        ready={current}
        {map}
        {spaces}
        {scan}
        {lang}
        {onPlace}
        {onFound}
        askThreshold={readInto === layer.slot}
      />
    {/key}
    <p class="hint">{nativeSpace(spaces) ? templateCopy(lang).overlay.source : copy.caveat}</p>
    {#if choices.length > 1}<p class="hint">{copy.hues}</p>{/if}
  {:else}
    {#if choices.length < 2}<p class="hint intro">{copy.intro}</p>{/if}
    {#if options.length > 1}
      <div class="stage-field">
        <label class="stage-field-label" for={spaceId}>{copy.space}</label>
        <Select
          id={spaceId}
          {options}
          bind:value={() => layer.space, (space) => void layer.setSpace(space)}
          disabled={current.status === 'loading'}
        />
      </div>
    {/if}
  {/if}
  {#if current.status === 'loading'}
    <p class="hint" role="status">{copy.reading(current.name)}</p>
  {:else if current.status === 'error'}
    <p class="error" role="alert">
      {copy.failed(current.name)}
      {mapFileReason(copy, t(lang, 'errors'), current.error)}
    </p>
    {#if current.retry}
      <button type="button" class="stage-command" onclick={current.retry}>
        {t(lang, 'viewport').retry}
      </button>
    {/if}
  {/if}
  <input
    bind:this={input}
    class="visually-hidden"
    type="file"
    accept=".nii,.nii.gz,.gz"
    tabindex="-1"
    aria-hidden="true"
    onchange={(event) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (file) read(file);
    }}
  />
  <div class="actions">
    <button
      bind:this={chooseButton}
      type="button"
      class="stage-command"
      disabled={current.status === 'loading'}
      onclick={() => choose(false)}
    >
      {current.status === 'ready' ? copy.another : copy.choose}
    </button>
    {#if beside}
      <button type="button" class="stage-command stage-command-quiet" onclick={() => choose(true)}>
        {copy.add}
      </button>
    {/if}
    <!-- A NeuroVault image can be given up while it downloads, and leaves the link with its slot. -->
    {#if current.status === 'ready' || layer.image !== null || (current.status === 'error' && map.listed.length > 1)}
      <button type="button" class="stage-command stage-command-quiet" onclick={remove}>
        {copy.remove}
      </button>
    {/if}
  </div>
  <!-- NeuroVault's maps are in a template, which a reader's own scan is not. -->
  {#if !scannerSpace(spaces)}
    <NeuroVaultForm
      {lang}
      into={beside ? 'add' : current.status === 'ready' ? 'replace' : 'submit'}
      busy={current.status === 'loading'}
      onOpen={openImage}
    />
  {/if}
  <p class="stage-methods"><MethodsLink page="overlay" {lang} /></p>
</div>

<style>
  @layer features {
    .overlay {
      --danger: var(--overlay-danger);
    }
    .hint,
    .error {
      margin: var(--space-2) 0 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--overlay-ink-muted);
    }
    .intro {
      margin-top: 0;
    }
    /* As Add's own choice, in 13px; a map apiece, a long title cut short rather than run over. */
    .overlay :global(.map-choice) {
      display: flex;
      width: 100%;
      margin-bottom: var(--space-3);
    }
    .overlay :global(.map-choice [role='radio']) {
      flex: 1 1 0;
      min-width: 0;
      overflow: hidden;
      padding-inline: 6px;
      font-size: var(--text-caption);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .error {
      color: var(--danger);
      overflow-wrap: anywhere;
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
