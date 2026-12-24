<!-- Fixture for the Deficits tests: the four panels as I1 composes them, over the real catalogs and a fake session. Not shipped. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { View } from '../../lib/state/view.svelte.ts';
  import circuitRecords from '../../../../data/circuits.yaml';
  import authoredRecords from '../../../../data/neuropsychology.yaml';
  import clinicalRecords from '../../../../data/neuropsychology.yaml?index';
  import domains from '../../../../public/models/cdmd/neuropsych-domains.json' with { type: 'json' };
  import { createCatalog } from '../../lib/core/catalog/catalog.ts';
  import { createClinicalCatalog } from '../../lib/core/clinical/catalog.ts';
  import { splitClinicalData } from '../../lib/core/clinical/prose.ts';
  import type { AuthoredClinicalData, ClinicalProse } from '../../lib/core/clinical/types.ts';
  import type { CircuitData } from '../../lib/core/learning/catalog.ts';
  import { circuitCatalog } from '../../lib/core/learning/load.ts';
  import { createInvolvement } from '../../lib/core/panels/related.ts';
  import { createClinicalProseStore } from '../../lib/state/clinical-prose.svelte.ts';
  import { readerState } from '../../lib/core/state/reader-state.ts';
  import type { Manifest, Region } from '../../lib/types/index.ts';
  import { attachAnnouncer } from '../../lib/ui/announcer.svelte.ts';
  import { FOCUS_TARGETS, registerFocusTarget } from '../../lib/ui/focus.ts';
  import DeficitList from './DeficitList.svelte';
  import DeficitProfile from './DeficitProfile.svelte';
  import DeficitRestore from './DeficitRestore.svelte';
  import type { Fixture } from './deficits-test-support.ts';
  import { createDeficitsExplorer, type DeficitsDeps } from './explorer.svelte.ts';
  import RelatedDeficits from './RelatedDeficits.svelte';

  let {
    manifest,
    onready,
    hold = [],
    failWith = null,
    functionMatches = 0,
    restorable = true,
    restoreHold = null,
    restoreFails = null,
    regionRow,
    showShortcut = true,
    strokeCases = true,
    complete = true,
    readProse = async () => splitClinicalData(authoredRecords as AuthoredClinicalData).prose,
  }: {
    manifest: Manifest;
    /** The manifest must resolve every profile, as the default anatomy's does. */
    complete?: boolean;
    onready: (fixture: Fixture) => void;
    /** Holds `openDeficit` for these deficits until the test releases it. */
    hold?: { id: string; release: Promise<boolean> }[];
    /** Makes `onRegion` reject. */
    failWith?: Error | null;
    functionMatches?: number;
    restorable?: boolean;
    /** Holds Restore until this settles. */
    restoreHold?: Promise<void> | null;
    /** Makes Restore reject. */
    restoreFails?: Error | null;
    /** The region row the excursion was opened from. */
    regionRow?: () => Promise<boolean>;
    showShortcut?: boolean;
    /** Whether the anatomy has a stroke cohort. */
    strokeCases?: boolean;
    /** Stands in for the download of the findings' text. */
    readProse?: () => Promise<ClinicalProse>;
  } = $props();

  // The manifest is fixed for the life of a fixture.
  // svelte-ignore state_referenced_locally
  const catalog = createCatalog(manifest, 'en');
  // svelte-ignore state_referenced_locally
  const clinical = createClinicalCatalog(clinicalRecords, manifest, domains.units, complete);
  // svelte-ignore state_referenced_locally
  const regions = new Map<string, Region>(manifest.regions.map((region) => [region.id, region]));
  const calls: string[] = [];
  // svelte-ignore state_referenced_locally
  const tours = circuitCatalog(circuitRecords as CircuitData, manifest, clinical, complete);
  const circuits = {
    circuits: tours.all,
    async openLandmark(id: string, index: number) {
      calls.push(`landmark:${id}:${index}`);
      return true;
    },
  };

  const view = $state({
    lang: 'en',
    explorer: 'deficits',
    selectedDeficit: null,
    selectedFinding: null,
    clinicalQuery: '',
    paint: null,
    selectedRegion: null,
    atlas: 'destrieux',
    detail: 'aseg',
    internalSystem: null,
    internalConstituents: new Set(),
    cutAtlas: null,
    cutActive: false,
    hemisphere: 'both',
    cortexVisible: true,
    cortexOpacity: 1,
    internalVisible: true,
    spinalCordVisible: true,
    surfaceColor: 'tissue',
    isolatedRegion: null,
    hiddenRegions: new Set(),
    dissectionCanUndo: false,
  } as unknown as View);
  $effect.pre(() => catalog.setLanguage(view.lang));

  const excursions = {
    get restorable() {
      return restorable;
    },
    get regionRow() {
      return regionRow;
    },
    involved: createInvolvement(regions),
    checkedMaps: (deficit: string) =>
      deficit === 'aphasia'
        ? [{ id: 'language', name: 'Language', color: [10, 20, 30] as const }]
        : [],
    pickPaint(id: string | null) {
      view.selectedFinding = id;
      view.paint = clinical.paint(view.selectedDeficit!, id).paint;
    },
    async openDeficit(id: string) {
      calls.push(`deficit:${id}`);
      view.explorer = 'deficits';
      view.selectedDeficit = id;
      view.selectedFinding = null;
      return hold.find((entry) => entry.id === id)?.release ?? true;
    },
    async openListedRegion(id: string) {
      calls.push(`region:${id}`);
      if (failWith) throw failWith;
      view.selectedRegion = regions.get(id)!;
      return true;
    },
    captureDeficitView: () => readerState(view, view),
    async restoreDeficitView(scene: ReturnType<typeof readerState>) {
      view.selectedRegion = scene.selectedRegion ? regions.get(scene.selectedRegion)! : null;
      return true;
    },
    resumeDeficit() {},
    async restoreBeforeExcursion() {
      calls.push('restore');
      if (restoreHold) await restoreHold;
      if (restoreFails) throw restoreFails;
      view.selectedDeficit = null;
      return true;
    },
    offerReload(error: unknown) {
      calls.push(`failure:${(error as Error).message}`);
    },
    async openDeficitMri(id: string, finding: string | null, { instant }: { instant: boolean }) {
      calls.push(`mri:${id}:${finding}:${instant}`);
    },
    beneath: null,
    showBeneathCortex() {},
  } satisfies DeficitsDeps['excursions'];

  // svelte-ignore state_referenced_locally
  const prose = createClinicalProseStore(readProse);
  const explorer = createDeficitsExplorer({
    clinical,
    prose,
    anatomy: catalog,
    view: { current: view },
    session: {
      state: view,
      setClinicalQuery(query) {
        calls.push(`query:${query}`);
        view.clinicalQuery = query;
        return true;
      },
    },
    excursions,
    openFunction: (id) => calls.push(`function:${id}`),
    strokeCases: {
      get available() {
        return strokeCases;
      },
      reveal: () => calls.push('reveal cases'),
    },
  });

  let announcer: HTMLElement;
  onMount(() => {
    const detach = attachAnnouncer(announcer);
    const unregister = registerFocusTarget(FOCUS_TARGETS.regionTitle, () =>
      document.getElementById('region-title'),
    );
    onready({ view, explorer, calls });
    return () => {
      detach();
      unregister();
    };
  });
</script>

<div bind:this={announcer} role="status" class="visually-hidden"></div>
<div class="panes">
  <div class="rail" data-testid="list">
    <DeficitList
      {explorer}
      {view}
      {showShortcut}
      elsewhere={(query) =>
        query && functionMatches ? [{ mode: 'functions', count: functionMatches }] : []}
      onElsewhere={(mode, query) => {
        calls.push(`search-${mode}:${query}`);
      }}
    />
  </div>
  <div class="rail" data-testid="detail">
    <div class="trailing"><DeficitRestore {explorer} {view} /></div>
    <DeficitProfile {explorer} {circuits} {view} />
    <RelatedDeficits
      {explorer}
      {view}
      label={(id) => catalog.label(id).name}
      onregion={excursions.openListedRegion}
    />
    <h2 id="region-title" tabindex="-1">{view.selectedRegion?.label ?? ''}</h2>
    <div class="spacer"></div>
  </div>
</div>

<style>
  @layer features {
    .panes {
      display: grid;
      grid-template-columns: 380px 380px;
      height: 600px;
    }
    /* H5's location bar styles the one trailing button. */
    .trailing :global(button) {
      padding: var(--space-2) var(--panel-inset);
      border: 0;
      background: none;
      color: var(--accent);
      font-size: var(--text-caption);
    }
    .spacer {
      height: 800px;
    }
    .rail {
      overflow-y: auto;
      min-height: 0;
      background: var(--surface-base);
    }
  }
</style>
