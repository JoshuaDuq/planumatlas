<!-- Fixture for the anatomy explorer tests: a real catalog over a few regions, and the state the app holds around it. Not shipped. -->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { createCatalog, type CatalogSettings } from '../../lib/core/catalog/catalog.ts';
  import type { Elsewhere } from '../../lib/core/elsewhere.ts';
  import type { Region } from '../../lib/types/index.ts';
  import type { Language } from '../../lib/types/index.ts';
  import { attachAnnouncer } from '../../lib/ui/announcer.svelte.ts';
  import AnatomyExplorer from './AnatomyExplorer.svelte';

  let {
    calls = [],
    lang = 'en',
    template = false,
    scan = null,
    nextbrain = false,
    settings: overrides = {},
    selected = null,
    crowd = 0,
    area44 = false,
    planum = false,
    brainstem = false,
    shownAtlas = crowd > 0 ? 'hcp-mmp' : 'destrieux',
    elsewhere = [],
  }: {
    calls?: string[];
    lang?: Language;
    /** The brain is the MNI template. */
    template?: boolean;
    /** The brain is the reader's T1 or subject folder. */
    scan?: 'scan' | 'subject' | null;
    /** The scan has its reader's NextBrain folder. */
    nextbrain?: boolean;
    /** Display settings over the defaults: a hidden hemisphere, the cut off, the cut's labels. */
    settings?: Record<string, unknown>;
    selected?: string | null;
    /** This many HCP-MMP areas whose names all contain "V1", more than a search lists. */
    crowd?: number;
    /** HCP-MMP's area 44 too, which “broca” finds beside Destrieux's opercular part. */
    area44?: boolean;
    /**
     * Destrieux's planum temporale under its published id, whose definition names Wernicke's area and
     * speech, and a nucleus whose name is a letter from “speech”.
     */
    planum?: boolean;
    /**
     * The brainstem under its published id, whose Donor tissue shows the sections, NextBrain's facial
     * nucleus, too small for the cut, and the mesencephalic reticular formation.
     */
    brainstem?: boolean;
    shownAtlas?: 'destrieux' | 'hcp-mmp';
    /** What the other tabs find, whatever the words. */
    elsewhere?: Elsewhere[];
  } = $props();

  // Fixtures carry only the fields the catalog reads.
  const asRegion = (fields: object) => fields as Region;
  const asSettings = (fields: object) => fields as CatalogSettings;
  const region = (id: string, hemisphere: string, kind: string, atlas: string, source: string) =>
    asRegion({ id, hemisphere, kind, atlas, source_name: source });
  const regions = [
    region('d:left:cuneus', 'left', 'cortex', 'destrieux', 'G_cuneus'),
    region('d:right:cuneus', 'right', 'cortex', 'destrieux', 'G_cuneus'),
    region('d:left:ifg', 'left', 'cortex', 'destrieux', 'G_front_inf-Opercular'),
    region('d:left:central', 'left', 'cortex', 'destrieux', 'S_central'),
    region('a:left:putamen', 'left', 'structure', 'aseg', 'Left-Putamen'),
    region('a:right:putamen', 'right', 'structure', 'aseg', 'Right-Putamen'),
    // The teaching set's putamen, another structure set than the one shown.
    ...(['left', 'right'] as const).map((side) =>
      asRegion({
        ...region(`l:${side}:putamen`, side, 'structure', 'learning', 'putamen'),
        display_names: { en: 'Putamen', fr: 'Putamen' },
        system_names: { en: 'Basal ganglia', fr: 'Noyaux gris centraux' },
      }),
    ),
    ...(untrack(() => brainstem)
      ? [
          region('aseg:midline:16', 'midline', 'structure', 'aseg', 'Brain-Stem'),
          asRegion({
            ...region('t:right:facial', 'right', 'tissue-region', 'nextbrain', 'facial_nucleus'),
            source_label_id: 10666,
            cut_atlases: [],
          }),
          asRegion({
            ...region('n:left:mrt', 'left', 'structure', 'aan', 'mRt'),
            supplemental: true,
            display_names: {
              en: 'Mesencephalic reticular formation',
              fr: 'Formation réticulée mésencéphalique',
            },
            system_names: { en: 'Brainstem', fr: 'Tronc cérébral' },
            aliases: { en: [], fr: ['Noyau cunéiforme du mésencéphale'] },
          }),
        ]
      : []),
    region('a:left:cerebellum', 'left', 'structure', 'aseg', 'Left-Cerebellum-Cortex'),
    // Drawn once its layer downloads, which can fail.
    asRegion({
      ...region('n:midline:raphe', 'midline', 'structure', 'aan', 'DR'),
      supplemental: true,
      display_names: { en: 'Dorsal raphe', fr: 'Raphé dorsal' },
      system_names: { en: 'Arousal nuclei', fr: 'Noyaux de l’éveil' },
    }),
    region('h:left:v1', 'left', 'cortex', 'hcp-mmp', 'L_V1_ROI'),
    asRegion({
      ...region('t:left:tiny', 'left', 'tissue-region', 'nextbrain', 'Tiny_nucleus'),
      source_label_id: 48,
      cut_atlases: [],
    }),
    asRegion({
      ...region('t:left:small', 'left', 'tissue-region', 'nextbrain', 'Small_nucleus'),
      source_label_id: 117,
    }),
    ...(untrack(() => area44)
      ? [region('h:left:44', 'left', 'cortex', 'hcp-mmp', 'L_44_ROI')]
      : []),
    ...(untrack(() => planum)
      ? [
          region('destrieux:left:36', 'left', 'cortex', 'destrieux', 'G_temp_sup-Plan_tempo'),
          asRegion({
            ...region('t:left:speach', 'left', 'tissue-region', 'nextbrain', 'Speach_nucleus'),
            source_label_id: 118,
          }),
        ]
      : []),
    ...Array.from({ length: untrack(() => crowd) }, (_, index) =>
      region(`h:left:${index}`, 'left', 'cortex', 'hcp-mmp', `L_V1${index}_ROI`),
    ),
  ];
  const catalog = createCatalog(
    { regions },
    untrack(() => lang),
  );

  const atlases = [
    { id: 'destrieux', label: 'Destrieux' },
    { id: 'hcp-mmp', label: 'HCP-MMP' },
  ];
  let query = $state('');
  let expanded = $state(new Set<string>());
  let hiddenRegions = $state(new Set<string>());
  let selectedId = $state<string | null>(untrack(() => selected));
  let atlas = $state(untrack<string>(() => shownAtlas));
  let switching = $state(false);
  let cortexVisible = $state(true);
  const current = $derived(
    asSettings({
      lang,
      detail: 'aseg',
      surfaceColor: 'atlas',
      hemisphere: 'both',
      cortexOpacity: 1,
      internalVisible: true,
      spinalCordVisible: true,
      cutActive: true,
      isolatedRegion: null,
      internalSystem: null,
      cutAtlas: 'nextbrain',
      ...overrides,
      atlas,
      cortexVisible,
      hiddenRegions,
    }),
  );
  const groups = $derived(catalog.groups(current));

  let explorer: ReturnType<typeof AnatomyExplorer>;
  let live: HTMLElement;
  onMount(() => attachAnnouncer(live));
</script>

<div bind:this={live} role="status" aria-live="polite" aria-atomic="true" id="announcer"></div>
<button id="before">before</button>
<div class="panel">
  <AnatomyExplorer
    bind:this={explorer}
    {lang}
    {template}
    {scan}
    {nextbrain}
    bind:query
    search={(text, limit) => catalog.search(text, current, limit)}
    {groups}
    {hiddenRegions}
    {expanded}
    onExpandedChange={(next) => (expanded = next)}
    {selectedId}
    {atlases}
    {atlas}
    inside={!cortexVisible}
    {switching}
    onScope={() => {
      calls.push('scope');
      cortexVisible = !cortexVisible;
    }}
    onSelect={(id) => {
      calls.push(`select ${id}`);
      selectedId = id;
    }}
    onReveal={(reason, id) => calls.push(`reveal ${reason} ${id}`)}
    onHide={(ids) => calls.push(`hide ${ids.join(',')}`)}
    onShow={(ids) => calls.push(`show ${ids.join(',')}`)}
    onAtlas={(id) => {
      calls.push(`atlas ${id}`);
      atlas = id;
    }}
    elsewhere={() => elsewhere}
    onCoordinate={(entry) => calls.push(`coordinate ${entry}`)}
    onElsewhere={(mode) => {
      calls.push(`tab ${mode}`);
    }}
    table={() => ({ anatomy: 'fixture', atlas, detail: 'aseg', regions })}
  >
    {#snippet systemPicker()}<p id="system-picker">System picker</p>{/snippet}
  </AnatomyExplorer>
</div>
<button id="switch" onclick={() => (switching = !switching)}>switch</button>
<!-- A press must not take focus: the keys these stand for run from wherever focus already is. -->
<button
  id="search-key"
  onmousedown={(e) => e.preventDefault()}
  onclick={() => explorer.focusSearch()}
>
  search key
</button>
<button
  id="walk-down"
  onmousedown={(e) => e.preventDefault()}
  onclick={() => explorer.moveFocus(1)}
>
  walk down
</button>

<style>
  @layer components {
    /* The panel gives the explorer its height, as the workspace does. */
    .panel {
      display: flex;
      flex-direction: column;
      height: 600px;
      width: min(360px, 100%);
    }
    button {
      background: none;
      border: 0;
    }
  }
</style>
