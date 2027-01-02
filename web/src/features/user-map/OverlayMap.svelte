<!--
  One of the reader's maps in the Overlay popover: its summary, the threshold and top of its colour
  scale typed in the map's own units, its colours, and its folded settings. A statistical map is drawn
  once a threshold is typed, and the field takes focus when the map is ready to ask for it.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { formatRas, grouped, parseDecimal, percent, withUnit } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as tableWords from '../../lib/core/i18n/areas/overlayTable.ts';
  import { inScannerSpace, readIn } from '../../lib/core/coordinates/spaces.ts';
  import { clusterCsv, peakLabel } from '../../lib/core/user-map/cluster-csv.ts';
  import { otherSpace as spaceInName, templateSpace } from '../../lib/core/user-map/file-name.ts';
  import { SMALL_MM3, regionCsv } from '../../lib/core/user-map/region-csv.ts';
  import {
    COLOUR_SCALE_IDS,
    CORTEX_SURFACES,
    STATISTICS,
    mapNumber,
    mapTitle,
    scaleNumber,
    validDisplay,
    volumeParts,
  } from '../../lib/core/user-map/display.ts';
  import type { CortexSurface, Statistic } from '../../lib/core/user-map/display.ts';
  import type { MapLayer, UserMapState, UserMapStore } from '../../lib/state/user-map.svelte.ts';
  import type { ColourScale, CoordinateSpaces, Language } from '../../lib/types/index.ts';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import RangeField from '../../lib/ui/RangeField.svelte';
  import { downloadText } from '../../lib/ui/download.ts';
  import Select from '../../lib/ui/Select.svelte';
  import ShowAll from '../../lib/ui/ShowAll.svelte';
  import Switch from '../../lib/ui/Switch.svelte';
  import { NEUROVAULT } from '../../lib/core/methods.ts';
  import ExternalLink from '../info/ExternalLink.svelte';
  import { overlayWording } from '../../lib/core/coordinates/overlay-wording.ts';
  import { spaceOptions } from '../../lib/core/coordinates/space-wording.ts';

  let {
    layer,
    ready,
    map,
    spaces,
    scan,
    lang,
    onPlace,
    onFound,
    askThreshold,
  }: {
    layer: MapLayer;
    /** The layer's state, which holds a map. */
    ready: Extract<UserMapState, { status: 'ready' }>;
    map: UserMapStore;
    spaces: CoordinateSpaces;
    /** The file of the reader's scan this brain is; null on a published one. */
    scan: string | null;
    lang: Language;
    /** Place a peak (template mm) as a published coordinate and show its report. */
    onPlace: (mm: [number, number, number], space: string, map: string) => void;
    /** The clusters a new threshold, size or volume leaves, once the reader has paused, for a screen reader. */
    onFound: (layer: MapLayer, found: string) => void;
    /** The file was just read: a map without a threshold asks for one by focusing its field. */
    askThreshold: boolean;
  } = $props();

  /** Peaks listed here; the CSV holds them all. */
  const LISTED = 20;
  /** Peaks listed before "Show all". */
  const LEADING = 5;

  const uid = $props.id();
  const spaceId = `overlay-space-${uid}`;
  const titleId = `overlay-title-${uid}`;
  const titleHintId = `overlay-title-hint-${uid}`;
  const statisticId = `overlay-statistic-${uid}`;
  const coloursId = `overlay-colours-${uid}`;
  const sizeId = `overlay-size-${uid}`;
  const sizeHintId = `overlay-size-hint-${uid}`;
  const sizeInvalidId = `overlay-size-invalid-${uid}`;
  const surfaceId = `overlay-surface-${uid}`;
  const surfaceHintId = `overlay-surface-hint-${uid}`;
  const tableHintId = `overlay-table-hint-${uid}`;
  const thresholdId = `overlay-threshold-${uid}`;
  const maxId = `overlay-max-${uid}`;
  const hintId = `overlay-hint-${uid}`;
  const invalidId = `overlay-invalid-${uid}`;

  const copy = $derived(overlayWording(lang, spaces, layer.space));
  const options = $derived(spaceOptions(spaces, lang));
  const statistics = $derived([
    { value: '', label: copy.value },
    ...STATISTICS.map((statistic) => ({ value: statistic, label: statistic })),
  ]);
  const surfaces = $derived(
    CORTEX_SURFACES.map((surface) => ({ value: surface, label: copy.surfaces[surface] })),
  );
  const scales = $derived(
    COLOUR_SCALE_IDS.map((scale) => ({ value: scale, label: copy.colourScales[scale] })),
  );
  // The other map, while both are loaded: this one covers it, or is covered by it.
  const other = $derived(
    map.listed.find((entry) => entry.slot !== layer.slot && entry.state.status === 'ready'),
  );

  let thresholdField = $state<HTMLInputElement>();
  // A number as the field shows it: none yet is an empty field.
  const shown = (value: number) => (Number.isFinite(value) ? scaleNumber(value, lang) : '');
  // What the reader typed, kept as typed until it reads as a number.
  let thresholdText = $state(untrack(() => shown(layer.settings.threshold)));
  let maxText = $state(untrack(() => shown(layer.settings.max)));
  // A new map's defaults replace what was typed for the last one.
  $effect(() => {
    const { threshold, max } = layer.settings;
    untrack(() => {
      if (!Object.is(parseDecimal(thresholdText), threshold)) thresholdText = shown(threshold);
      if (!Object.is(parseDecimal(maxText), max)) maxText = shown(max);
    });
  });
  // A statistical map waits for its threshold: the field takes focus once the file is read.
  // Settings stay untracked, so editing another field leaves focus where it is.
  $effect(() => {
    if (askThreshold) {
      untrack(() => {
        if (!Number.isFinite(layer.settings.threshold)) thresholdField?.focus();
      });
    }
  });
  const typed = $derived({
    ...layer.settings,
    threshold: parseDecimal(thresholdText),
    max: parseDecimal(maxText),
  });
  // An empty threshold is not yet an error: the hint asks for one.
  const invalid = $derived(thresholdText.trim() !== '' && !validDisplay(typed));

  function apply() {
    layer.setSettings(typed);
  }

  // Typed as a number of voxels; applied once it reads as a whole number of them.
  let sizeText = $state(untrack(() => String(layer.minVoxels)));
  const sizeInvalid = $derived(!/^\s*\d+\s*$/.test(sizeText));
  function applySize() {
    if (!sizeInvalid) layer.setMinVoxels(Number(sizeText));
  }

  let settingsOpen = $state(false);
  let settingsSection: HTMLDivElement;
  const settingsLine = $derived(
    copy.settingsLine(
      options.find(({ value }) => value === layer.space)!.label,
      layer.statistic ?? copy.value,
      layer.minVoxels > 1 ? copy.captionMinVoxels(String(layer.minVoxels)) : copy.everyCluster,
      copy.surfaces[map.surface],
    ),
  );

  let clustersOpen = $state(true);
  let listed = $state(LEADING);
  let peakList = $state<HTMLElement>();
  /** "Show all" leaves as it adds the rest: the first peak it added takes focus in its place. */
  async function showPeaks() {
    listed = LISTED;
    await tick();
    peakList?.querySelectorAll('button')[LEADING]?.focus();
  }
  const peaks = $derived(
    layer.clusters.status === 'ready'
      ? layer.clusters.data.flatMap((cluster) =>
          cluster.peaks.map((peak, index) => ({
            label: peakLabel(cluster, index).replace('-', '−'),
            ...peak,
            size: index ? null : cluster.sizeMm3,
          })),
        )
      : [],
  );
  const none = $derived(
    layer.clusters.status === 'ready' && layer.clusters.minVoxels > 1
      ? copy.clustersNoneAtSize
      : copy.clustersNone,
  );
  /** How long the reader must pause: a threshold typed digit by digit is said once. */
  const FOUND_QUIET_MS = 500;
  // The clusters listed as the popover opens are not news.
  let heard = untrack(() => layer.clusters);
  $effect(() => {
    const { clusters } = layer;
    if (clusters.status !== 'ready' || clusters === heard) return;
    const timer = setTimeout(() => {
      heard = clusters;
      onFound(layer, clusters.data.length ? `${copy.clusters(clusters.data.length)}.` : none);
    }, FOUND_QUIET_MS);
    return () => clearTimeout(timer);
  });
  const statisticValue = (value: number) =>
    `${layer.statistic ? `${layer.statistic} ` : ''}${mapNumber(value, lang, layer.settings)}`;

  // A title the reader gave a file replaces its name in what is saved; a NeuroVault number is public.
  const savedFile = $derived(
    layer.image === null && layer.title !== mapTitle(ready.name) ? '' : ready.name,
  );

  /** What both tables say of the map. */
  const described = () => {
    const readAs = readIn(spaces, layer.space).id;
    return {
      title: layer.title,
      file: savedFile,
      space: inScannerSpace(spaces, layer.space) ? readAs : layer.space,
      readAs,
      statistic: layer.statistic,
      scan,
    };
  };

  function download() {
    if (layer.clusters.status !== 'ready') return;
    const { data, threshold, minVoxels, volume } = layer.clusters;
    const series = ready.summary.volumes > 1;
    downloadText(
      clusterCsv(data, {
        ...described(),
        threshold,
        minVoxels,
        volume: series ? volume : null,
      }),
      `planum-clusters-${layer.title.replace(/[^\w.-]+/g, '_')}${series ? `-volume-${volume + 1}` : ''}.csv`,
      'text/csv;charset=utf-8',
    );
  }

  // Loaded with the tool rather than with the page.
  const tableCopy = $derived(lang === 'fr' ? tableWords.fr : tableWords.en);
  let tabling = $state<'idle' | 'loading' | 'error'>('idle');
  // What the file says of its space against the template it is read in: its name, else its header.
  const otherSpace = $derived.by(() => {
    const xform = ready.summary.xform ?? 0;
    if (inScannerSpace(spaces, layer.space)) {
      const { onScan } = tableCopy;
      const template = templateSpace(layer.fileName);
      if (template) return onScan.nameSays(template);
      return onScan.header[xform] ? onScan.headerSays(onScan.header[xform]) : null;
    }
    const read = readIn(spaces, layer.space);
    const named = spaceInName(layer.fileName, read);
    if (named) return tableCopy.nameSays(named, read.label);
    const header = tableCopy.header[xform];
    return header ? tableCopy.headerSays(header, read.label) : null;
  });
  // A map in this brain's own space is placed without a registration.
  const registered = $derived(!readIn(spaces, layer.space).native);

  /** Every region's values of the map as it is now, saved once the worker has read them. */
  async function downloadTable() {
    if (tabling === 'loading') return;
    tabling = 'loading';
    const named = {
      ...described(),
      secondsPerVolume: ready.summary.secondsPerVolume,
      registered,
    };
    try {
      const made = await layer.regionTable();
      downloadText(
        regionCsv(made, named),
        `planum-map-regions-${made.atlas}-${named.title.replace(/[^\w.-]+/g, '_')}.csv`,
        'text/csv;charset=utf-8',
      );
      tabling = 'idle';
    } catch (error) {
      // A newer map in this slot: the table it asked for is not this one's.
      if ((error as Error).name === 'AbortError') {
        tabling = 'idle';
        return;
      }
      console.error(error);
      tabling = 'error';
    }
  }

  function summary(): string {
    const { shape, voxelMm, range, binary, cortexCovered, volumes, secondsPerVolume } =
      ready.summary;
    const voxel = withUnit(
      voxelMm.map((edge: number) => mapNumber(edge, lang)).join(' × '),
      'mm',
      lang,
    );
    const every =
      secondsPerVolume === null ? null : withUnit(mapNumber(secondsPerVolume, lang), 's', lang);
    return [
      copy.shape(shape.join(' × '), voxel),
      ...(volumes > 1 ? [copy.series(grouped(volumes), every)] : []),
      binary
        ? copy.mask
        : copy.range(
            mapNumber(range[0], lang, layer.settings),
            mapNumber(range[1], lang, layer.settings),
          ),
      copy.reach(percent(cortexCovered, lang)),
    ].join(' · ');
  }
</script>

<p class="name">{layer.image === null ? ready.name : layer.title}</p>
{#if layer.image !== null}
  <p class="hint">
    <ExternalLink href={`${NEUROVAULT}/images/${layer.image}/`} {lang} hreflang="en">
      {ready.name}
    </ExternalLink>
  </p>
{/if}
<p class="hint">{summary()}</p>
{#if otherSpace}<p class="hint">{otherSpace}</p>{/if}
<div class="stage-field">
  <Switch label={copy.show} bind:checked={() => layer.shown, (shown) => layer.setShown(shown)} />
</div>
{#if other}
  <div class="order">
    {#if map.top === layer.slot}
      <p class="hint">{copy.covers(other.title)}</p>
    {:else}
      <p class="hint">{copy.coveredBy(other.title)}</p>
      <button
        type="button"
        class="stage-command stage-command-quiet"
        onclick={() => map.setTop(layer.slot)}
      >
        {copy.onTop}
      </button>
    {/if}
  </div>
{/if}
{#if ready.summary.volumes > 1}
  {@const series = ready.summary}
  <div class="stage-field">
    <RangeField
      label={copy.volume}
      value={layer.volume}
      min={0}
      max={series.volumes - 1}
      format={(volume) => copy.volumeOf(...volumeParts(series, volume, lang))}
      oninput={(volume) => layer.setVolume(volume)}
    />
    <button
      type="button"
      class="stage-command stage-command-quiet play"
      disabled={!layer.drawn}
      onclick={() => layer.setPlaying(!layer.playing)}
    >
      {layer.playing ? copy.pause : copy.play}
    </button>
    <p class="hint">{copy.volumeHint}</p>
  </div>
{/if}
<div class="scale">
  <div>
    <label class="stage-field-label" for={thresholdId}>{copy.threshold}</label>
    <input
      bind:this={thresholdField}
      id={thresholdId}
      type="text"
      inputmode="decimal"
      autocomplete="off"
      aria-invalid={invalid}
      aria-describedby={invalid ? `${invalidId} ${hintId}` : hintId}
      bind:value={thresholdText}
      oninput={apply}
    />
  </div>
  <div>
    <label class="stage-field-label" for={maxId}>{copy.max}</label>
    <input
      id={maxId}
      type="text"
      inputmode="decimal"
      autocomplete="off"
      aria-invalid={invalid}
      aria-describedby={invalid ? invalidId : undefined}
      bind:value={maxText}
      oninput={apply}
    />
  </div>
</div>
<p id={hintId} class="hint">{layer.byViewer ? copy.byViewer : copy.thresholdHint}</p>
{#if invalid}<p id={invalidId} class="error" role="alert">{copy.invalid}</p>{/if}
<!-- What the threshold leaves, straight under it: its blobs may lie where the surface does not show. -->
{#if layer.clusters.status === 'ready'}
  <div class="stage-field">
    <Disclosure summary={copy.clusters(layer.clusters.data.length)} bind:open={clustersOpen}>
      {#if peaks.length}
        <p class="hint">{copy.clustersHint}</p>
        <ol class="peaks" bind:this={peakList}>
          {#each peaks.slice(0, listed) as peak (peak.label)}
            <li>
              <button
                type="button"
                class="peak"
                onclick={() => onPlace(peak.mm, layer.space, layer.title)}
              >
                <span>
                  {copy.peak(peak.label, statisticValue(peak.value), formatRas(peak.mm, lang))}
                </span>
                {#if peak.size !== null}
                  <span class="size">{copy.clusterSize(grouped(Math.round(peak.size)))}</span>
                {/if}
              </button>
            </li>
          {/each}
        </ol>
        {#if listed < Math.min(peaks.length, LISTED)}
          <ShowAll
            label={t(lang, 'navigator').showAll(Math.min(peaks.length, LISTED))}
            inset={false}
            onclick={showPeaks}
          />
        {:else if peaks.length > LISTED}
          <p class="hint">{copy.morePeaks(peaks.length - LISTED)}</p>
        {/if}
        <button type="button" class="stage-command stage-command-quiet" onclick={download}>
          {copy.download}
        </button>
      {:else}
        <p class="hint">{none}</p>
      {/if}
    </Disclosure>
  </div>
{:else if layer.clusters.status === 'loading'}
  <p class="hint" role="status">{copy.clustersLoading}</p>
{:else if layer.clusters.status === 'error'}
  <p class="error" role="alert">{copy.clustersFailed}</p>
  <button
    type="button"
    class="stage-command"
    onclick={() => {
      settingsSection.querySelector('summary')?.focus();
      layer.retryClusters();
    }}
  >
    {t(lang, 'viewport').retry}
  </button>
{/if}
<div class="stage-field">
  <RangeField
    label={copy.opacity}
    value={layer.settings.opacity}
    min={0.1}
    max={1}
    step={0.05}
    format={(value) => percent(value, lang)}
    oninput={(opacity) => layer.setSettings({ ...layer.settings, opacity })}
  />
</div>
<div class="stage-field">
  <label class="stage-field-label" for={coloursId}>{copy.colours}</label>
  <Select
    id={coloursId}
    options={scales}
    bind:value={
      () => layer.settings.colours,
      (colours) => layer.setSettings({ ...layer.settings, colours: colours as ColourScale })
    }
  />
</div>
<!-- Set once for a map, so folded; the closed line still says what each is. -->
<div class="stage-field" bind:this={settingsSection}>
  <Disclosure summary={copy.settings} bind:open={settingsOpen}>
    {#if options.length > 1}
      <div class="stage-field">
        <label class="stage-field-label" for={spaceId}>{copy.space}</label>
        <Select
          id={spaceId}
          {options}
          bind:value={() => layer.space, (space) => void layer.setSpace(space)}
        />
      </div>
    {/if}
    <div class="stage-field">
      <label class="stage-field-label" for={titleId}>{copy.title}</label>
      <input
        id={titleId}
        type="text"
        autocomplete="off"
        aria-describedby={titleHintId}
        value={layer.title}
        onchange={(event) => {
          layer.setTitle(event.currentTarget.value);
          event.currentTarget.value = layer.title;
        }}
      />
      <p id={titleHintId} class="hint">{copy.titleHint}</p>
    </div>
    <div class="stage-field">
      <label class="stage-field-label" for={statisticId}>{copy.statistic}</label>
      <Select
        id={statisticId}
        options={statistics}
        bind:value={
          () => layer.statistic ?? '',
          (value) => layer.setStatistic((value || null) as Statistic | null)
        }
      />
    </div>
    <div class="stage-field">
      <label class="stage-field-label" for={sizeId}>{copy.minVoxels}</label>
      <input
        id={sizeId}
        type="text"
        inputmode="numeric"
        autocomplete="off"
        aria-invalid={sizeInvalid}
        aria-describedby={sizeInvalid ? `${sizeInvalidId} ${sizeHintId}` : sizeHintId}
        bind:value={sizeText}
        oninput={applySize}
      />
      <p id={sizeHintId} class="hint">{copy.minVoxelsHint}</p>
      {#if sizeInvalid}
        <p id={sizeInvalidId} class="error" role="alert">{copy.minVoxelsInvalid}</p>
      {/if}
    </div>
    <div class="stage-field">
      <label class="stage-field-label" for={surfaceId}>{copy.surface}</label>
      <Select
        id={surfaceId}
        options={surfaces}
        describedby={surfaceHintId}
        bind:value={() => map.surface, (surface) => map.setSurface(surface as CortexSurface)}
      />
      <p id={surfaceHintId} class="hint">{copy.surfaceHint}</p>
    </div>
  </Disclosure>
  {#if !settingsOpen}<p class="hint settings-line">{settingsLine}</p>{/if}
</div>
<div class="stage-field">
  <button
    type="button"
    class="stage-command stage-command-quiet"
    aria-describedby={tableHintId}
    aria-disabled={tabling === 'loading' || undefined}
    onclick={downloadTable}
  >
    {tableCopy.download}
  </button>
  <p id={tableHintId} class="hint">
    {tableCopy.hint(ready.summary.volumes > 1)}
    {#if registered}{tableCopy.small(withUnit(grouped(SMALL_MM3), 'mm³', lang))}{/if}
  </p>
  {#if tabling === 'loading'}
    <p class="hint" role="status">{tableCopy.loading}</p>
  {:else if tabling === 'error'}
    <p class="error" role="alert">{tableCopy.failed}</p>
  {/if}
</div>

<style>
  @layer features {
    .name {
      margin: 0;
      color: var(--overlay-ink);
      font-size: var(--text-ui);
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .hint,
    .error {
      margin: var(--space-2) 0 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--overlay-ink-muted);
    }
    /* Under the summary's words, past its chevron's slot and gap. */
    .settings-line {
      margin-top: 0;
      padding-left: calc(12px + var(--space-2));
    }
    .order {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-2);
    }
    .play {
      margin-top: var(--space-2);
    }
    .error {
      color: var(--danger);
      overflow-wrap: anywhere;
    }
    .scale {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-3);
      margin-top: var(--space-4);
    }
    /* Numbers typed in the map's units, so their digits line up. */
    input[type='text'] {
      box-sizing: border-box;
      width: 100%;
      height: var(--control-height);
      padding: 0 var(--space-3);
      border: 1px solid var(--border-control);
      border-radius: var(--radius-control);
      background: var(--surface-base);
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-variant-numeric: tabular-nums;
    }
    input[aria-invalid='true'] {
      border-color: var(--danger);
    }
    @media (hover: hover) and (pointer: fine) {
      input[type='text']:hover:not(:focus) {
        border-color: var(--text-secondary);
      }
    }
    @media (pointer: coarse) {
      input[type='text'] {
        height: 44px;
      }
    }
    .peaks {
      margin: var(--space-2) 0;
      padding: 0;
      list-style: none;
    }
    .peak {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      width: 100%;
      min-height: var(--control-height);
      padding: var(--space-1) var(--space-2);
      border: 0;
      border-radius: var(--radius-control);
      background: none;
      color: var(--overlay-ink);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      text-align: left;
      cursor: pointer;
    }
    @media (hover: hover) and (pointer: fine) {
      .peak:hover {
        background: var(--overlay-plate-hover);
      }
    }
    @media (pointer: coarse) {
      .peak {
        min-height: 44px;
      }
    }
    .size {
      color: var(--overlay-ink-muted);
    }
  }
</style>
