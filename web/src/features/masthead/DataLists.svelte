<!--
  The data popover's lists: Atlas, Colour, Internal anatomy and Subject, each an APG Toolbar of
  `aria-pressed` buttons (decision 0003: a choice that downloads is not applied by arrowing past it).
  Under Subject, the reader opens the dialog that takes their own scan, segmented in this browser;
  while it is the subject, an atlas the test scans failed says so, and so does a registration past
  their checks or a cortex meshed from the labels.
  Each atlas but the shown one has a second toggle in its row that draws its borders over the shown one.
  A chunk of its own (BUILD-15): the data bar fetches it when the reader first points at, focuses or
  opens the summary. The bar holds what is chosen; this draws it and says what each option is.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import {
    atlasAside,
    colourAside,
    colourGroups,
    loadingText,
    subjectName,
  } from '../../lib/core/panels/header.ts';
  import { defaultDetailOf } from '../../lib/core/catalog/visibility.ts';
  import type { PaletteSources } from '../../lib/core/panels/palettes.ts';
  import type { ModelPort } from '../../lib/core/state/ports.ts';
  import { atlasSwitchLabel, t, templateCopy } from '../../lib/core/i18n/index.ts';
  import * as scanWords from '../../lib/core/i18n/areas/scan.ts';
  import { DEFAULTS } from '../../lib/core/state/url-state.ts';
  import { SCAN_ANATOMY } from '../../lib/core/assets/local-anatomy.ts';
  import { percent } from '../../lib/core/format.ts';
  import { mapFileReason } from '../../lib/core/user-map/map-file-error.ts';
  import {
    registrationReason,
    ScanError,
    scanReason as reasonOf,
  } from '../../lib/core/user-scan/scan-error.ts';
  import { statisticsCopy } from '../../lib/core/panels/statistics.ts';
  import type { ScanStatistics } from '../../lib/core/user-scan/statistics.ts';
  import type { UserScanStore } from '../../lib/state/user-scan.svelte.ts';
  import type {
    Language,
    LoadProgress,
    ManifestAnatomy,
    Rgb,
    SurfaceColor,
  } from '../../lib/types/index.ts';
  import type { PublishedAnatomy } from '../../lib/core/assets/published-anatomy.ts';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';
  import { roving } from '../../lib/ui/Toolbar.svelte';

  type Field = 'atlas' | 'colour' | 'detail';

  interface Choice {
    value: string;
    name: string;
    /** What else choosing it changes, or how far the chosen one has loaded. */
    aside: string | null;
    /** What it is: the chosen one's note, another's few words, or nothing. */
    note: string | null;
    /** A colouring's own colours, drawn beside its name. */
    palette?: readonly Rgb[] | null;
    /** What a first visit opens on: the manifest's first atlas, the default colour and level. */
    isDefault?: boolean;
    /** How fine a detail level's segmentation is, beside its name. */
    precision?: string;
    /** An atlas whose borders can be drawn over the shown one: whether they are. */
    borders?: boolean;
  }

  interface ChoiceGroup {
    label?: string;
    options: readonly Choice[];
  }

  interface Props {
    lang: Language;
    progress: LoadProgress | null;
    /** What each list shows pressed: the state, or a choice still settling. */
    shown: Record<Field, string>;
    /** Which lists hold a choice still settling, so their pressed option says how far it has loaded. */
    held: Record<Field, boolean>;
    /** The tab's paint kind while one is drawn, shown as the pressed Colour option. */
    painted: string | null;
    /** The value Colour takes while a tab paints. */
    paintValue: string;
    atlases: readonly string[];
    detailLevels: readonly string[];
    colourings: PaletteSources & { striatal?: unknown } & Pick<ModelPort, 'cabNp'>;
    anatomy: ManifestAnatomy;
    anatomies: readonly PublishedAnatomy[];
    borrowed: { own: string; by: 'functions' | 'deficits' } | null;
    /** A download or the tour runs: another subject, another page, would end it, so it waits. */
    holdsSubject: boolean;
    /** A colouring's own colours, in its key's order (palettes.ts). */
    palette: (mode: SurfaceColor) => readonly Rgb[] | null;
    /** The atlas a colouring would need, were `atlas` the one shown. */
    required: (colour: string, atlas: string) => string | null | undefined;
    /** The atlas whose borders are drawn over the shown one, or null. */
    atlasBorders: string | null;
    /** The atlases whose borders each atlas's cortex can draw, by that atlas. */
    bordersOver: ReadonlyMap<string, ReadonlySet<string>>;
    onChoose: (field: Field, value: string) => void;
    /** Draw this atlas's borders over the shown one, or none. */
    onBorders: (atlas: string | null) => void;
    onAnatomy: (id: string) => void;
    onAtlasIntent: () => void;
    /** The reader's own scan, which opens as another subject once segmented. */
    scan: Pick<
      UserScanStore,
      | 'state'
      | 'atlasesStaged'
      | 'lobulesStaged'
      | 'lobulesRefused'
      | 'showAtlases'
      | 'showLobules'
      | 'registrationFailure'
      | 'registerAgain'
      | 'licence'
      | 'kept'
      | 'keepsOpen'
      | 'keeping'
      | 'keep'
      | 'forget'
    >;
    /** Open the dialog that takes a scan and shows it being processed. */
    onScan: (event: MouseEvent) => void;
    /** Opens the Statistics sheet of the reader's scan, the subject open; rejects with why not. */
    onStatistics: (event: MouseEvent) => Promise<void>;
    /** The reader's scan is the subject and its registration went past the test scans' checks. */
    scanOutsideTested: boolean;
    scanNeedsReview: boolean;
    /** How the cortex of the reader's scan was made, or that it was read back from an archive. */
    scanCortex: ScanStatistics['cortex'] | 'archive' | null;
    /** The name of the file the reader opened, while their scan is the subject. */
    scanFile: string | null;
  }

  let {
    lang,
    progress,
    shown,
    held,
    painted,
    paintValue,
    atlases,
    detailLevels,
    colourings,
    anatomy,
    anatomies,
    borrowed,
    holdsSubject,
    required,
    palette,
    atlasBorders,
    bordersOver,
    onChoose,
    onBorders,
    onAnatomy,
    onAtlasIntent,
    scan,
    onScan,
    onStatistics,
    scanOutsideTested,
    scanNeedsReview,
    scanCortex,
    scanFile,
  }: Props = $props();

  const uid = $props.id();
  const captionId = (name: string) => `${name}-caption-${uid}`;

  const copy = $derived(t(lang, 'header'));
  const display = $derived(t(lang, 'display'));
  // Notes: what the chosen option is, printed under its name; the other atlases and levels say it in a few words.
  const atlasNote = (id: string) =>
    (copy.notes as Record<string, string | undefined>)[id] ??
    (t(lang, 'atlases') as Record<string, string | undefined>)[id] ??
    '';
  const scanCopy = $derived(lang === 'fr' ? scanWords.fr : scanWords.en);
  const hasScan = $derived(anatomies.some(({ id }) => id === SCAN_ANATOMY));
  const atlasLine = $derived(
    borrowed
      ? copy.borrowedNote[borrowed.by](
          atlasSwitchLabel(shown.atlas, lang),
          atlasSwitchLabel(borrowed.own, lang),
        )
      : atlasNote(shown.atlas),
  );
  const notes = $derived({
    subject:
      anatomy.id === SCAN_ANATOMY
        ? [
            // Which file is open, then what becomes of it.
            [scanFile, scan.keepsOpen ? scanCopy.keptNote : scanCopy.note]
              .filter(Boolean)
              .join(' · '),
            ...(scanCortex && scanCortex !== 'fitted' ? [scanCopy.cortex[scanCortex]] : []),
          ].join(' ')
        : anatomy.individual === false
          ? templateCopy(lang).subjectNote
          : typeof anatomy.individual === 'boolean'
            ? t(lang, 'footer').kind(anatomy.individual)
            : '',
    atlas: atlasLine,
    colour:
      (painted
        ? (display.paintTitles as Record<string, string>)[painted]
        : (display.surfaceColorTitles as Record<string, string | undefined>)[shown.colour]) ?? '',
    detail: atlasNote(shown.detail),
  });
  const brief = (id: string) => (copy.briefs as Record<string, string | undefined>)[id] ?? null;
  const line = (field: 'subject' | Field, value: string, pressed: string, other: string | null) =>
    value === pressed ? notes[field] || null : other;

  // The pressed option says how far it has loaded, or the tab that set an atlas; every other
  // option says what else choosing it would change.
  const aside = (field: Field, value: string, other: string | null) =>
    value !== shown[field]
      ? other
      : held[field]
        ? loadingText(lang, progress)
        : field === 'atlas' && borrowed
          ? copy.borrowedBy[borrowed.by]
          : null;

  const atlasOptions = $derived<Choice[]>(
    atlases.map((id) => ({
      value: id,
      name: atlasSwitchLabel(id, lang),
      aside: aside('atlas', id, atlasAside(lang, id, required(shown.colour, id))),
      note: line('atlas', id, shown.atlas, brief(id)),
      isDefault: id === atlases[0],
      ...(bordersOver.get(shown.atlas)?.has(id) && { borders: id === atlasBorders }),
    })),
  );
  const colourOptions = $derived<ChoiceGroup[]>([
    ...(painted
      ? [
          {
            options: [
              {
                value: paintValue,
                name: display.paints[painted as keyof typeof display.paints],
                aside: null,
                note: notes.colour || null,
              },
            ],
          },
        ]
      : []),
    ...colourGroups(colourings).map(([group, modes]) => ({
      label: group ? copy.colourGroups[group as keyof typeof copy.colourGroups] : undefined,
      options: modes.map((mode) => ({
        value: mode,
        name: display.surfaceColors[mode],
        aside: aside(
          'colour',
          mode,
          colourAside(lang, { atlas: shown.atlas, required: required(mode, shown.atlas) }),
        ),
        note: line('colour', mode, shown.colour, brief(mode)),
        palette: palette(mode),
        isDefault: mode === DEFAULTS.surfaceColor,
      })),
    })),
  ]);
  const defaultDetail = $derived(defaultDetailOf(detailLevels.map((id) => ({ id }))));
  const comparesPrecision = $derived(
    Object.keys(copy.precision).every((id) => detailLevels.includes(id)),
  );
  const detailOptions = $derived<Choice[]>(
    detailLevels.map((id) => ({
      value: id,
      name: atlasSwitchLabel(id, lang),
      aside: aside('detail', id, null),
      note: line('detail', id, shown.detail, brief(id)),
      isDefault: id === defaultDetail,
      // Each level's precision is said against the other's, so only where both are listed.
      precision: comparesPrecision ? copy.precision[id] : undefined,
    })),
  );
  const lobulesSaid = $derived(
    anatomy.id === SCAN_ANATOMY &&
      (scan.lobulesStaged ||
        scan.lobulesRefused !== null ||
        (scan.state.status === 'working' && scan.state.lobules !== null)),
  );
  const scanNoteId = `scan-note-${uid}`;
  const scanStatusId = `scan-status-${uid}`;
  const scanKeepId = `scan-keep-${uid}`;
  const scanReviewId = `scan-review-${uid}`;
  /** Why the Statistics sheet last failed to open, until it is asked for again. */
  let statisticsFailure = $state.raw<{ error: unknown } | null>(null);
  /** Why the scan failed: segmentation's own reasons, or the file's as the overlay words them. */
  const scanReason = (error: unknown) =>
    error instanceof ScanError
      ? reasonOf(scanCopy.reasons, error)
      : mapFileReason(t(lang, 'overlay'), t(lang, 'errors'), error);

  const subjectOptions = $derived<Choice[]>(
    anatomies.map((entry) => ({
      value: entry.id,
      name: subjectName(entry, lang),
      aside: null,
      note: line('subject', entry.id, anatomy.id, null),
    })),
  );
</script>

{#snippet scanOpener()}
  {@const state = scan.state}
  {@const busy = state.status === 'working'}
  {#if anatomy.id === SCAN_ANATOMY}
    <button
      type="button"
      class="data-scan-open"
      aria-describedby={scanNeedsReview ? scanReviewId : undefined}
      onclick={(event) => {
        statisticsFailure = null;
        onStatistics(event).catch((error: unknown) => {
          console.error(error);
          statisticsFailure = { error };
        });
      }}
    >
      {scanCopy.statistics}
    </button>
    {#if scanNeedsReview}
      <p class="data-scan-warning" id={scanReviewId}>{scanCopy.review}</p>
    {/if}
    {#if statisticsFailure}
      <p class="data-scan-error" role="alert">
        {scanCopy.statisticsFailed(scanReason(statisticsFailure.error))}
      </p>
    {/if}
    <!-- The built anatomy is kept across reloads only at the reader's word, and removed the same way. -->
    {@const saving = scan.keeping === 'saving'}
    <button
      type="button"
      class="data-scan-open"
      aria-disabled={saving || undefined}
      aria-describedby={scanKeepId}
      onclick={() => {
        if (saving) return;
        void (scan.keepsOpen ? scan.forget() : scan.keep());
      }}
    >
      {saving ? scanCopy.keeping : scan.keepsOpen ? scanCopy.remove : scanCopy.keep}
    </button>
    {#if scan.keeping instanceof ScanError}
      <p class="data-scan-error" role="alert">{reasonOf(scanCopy.reasons, scan.keeping)}</p>
    {/if}
    <p class="data-scan-note" id={scanKeepId}>
      {scan.keepsOpen && scan.kept
        ? scanCopy.keptSize(scan.kept.bytes)
        : scan.kept
          ? scanCopy.keepReplaces(scan.kept.name)
          : scanCopy.keepNote}
    </p>
  {:else if scan.kept}
    <!-- A scan kept in this browser can be removed without opening it. -->
    <button type="button" class="data-scan-open" onclick={() => void scan.forget()}>
      {scanCopy.remove}
    </button>
    <p class="data-scan-note">{scanCopy.keptElsewhere(scan.kept.name, scan.kept.bytes)}</p>
  {/if}
  <!-- The dialog takes the file, and shows the scan being processed and what stopped it. -->
  <button
    type="button"
    class="data-scan-open"
    aria-describedby={busy ? scanStatusId : `${scanNoteId} ${scanStatusId}`}
    aria-disabled={(!busy && holdsSubject) || undefined}
    onclick={(event) => {
      if (busy || !holdsSubject) onScan(event);
    }}
  >
    {busy ? scanCopy.processing : hasScan ? scanCopy.openAnother : scanCopy.open}
  </button>
  {@const warned = !busy && anatomy.id === SCAN_ANATOMY && scanOutsideTested}
  {@const said =
    state.status === 'working'
      ? scanCopy.stages[state.progress.stage]
      : warned
        ? statisticsCopy(lang).outsideTested
        : ''}
  <!-- The stage is announced as it changes; the figure, which ticks every second, is not. -->
  <p class="data-scan-status" class:data-scan-warning={warned} id={scanStatusId}>
    <span role="status">{said}</span>
    {#if state.status === 'working'}{percent(state.share, lang)}{/if}
  </p>
  {#if state.status === 'error'}
    <p class="data-scan-error" role="alert">{scanReason(state.error)}</p>
  {/if}
  {#if !busy}
    <p class="data-scan-note" id={scanNoteId}>{scanCopy.openNote}</p>
  {/if}
{/snippet}

{#snippet list(
  name: 'subject' | Field,
  caption: string,
  groups: readonly ChoiceGroup[],
  pressed: string,
  onpress: (value: string) => void,
  unavailable = false,
  after?: Snippet,
)}
  <div class="data-field" data-field={name}>
    <h2 class="data-label" id={captionId(name)}>{caption}</h2>
    <div
      role="toolbar"
      aria-orientation="vertical"
      aria-labelledby={captionId(name)}
      class="data-options"
      {@attach roving}
    >
      {#each groups as group, index (group.label ?? index)}
        {@const groupId = group.label ? `${name}-group-${index}-${uid}` : undefined}
        <div
          class="data-option-group"
          role={group.label ? 'group' : undefined}
          aria-labelledby={groupId}
        >
          {#if group.label}
            <h3 id={groupId} class="data-group-label">{group.label}</h3>
          {/if}
          {#each group.options as option (option.value)}
            {#if name === 'atlas'}
              <div class:data-option-row={option.borders !== undefined}>
                {@render choice(name, option, pressed, onpress, unavailable)}
                {#if option.borders !== undefined}
                  <button
                    type="button"
                    class="data-option-borders"
                    disabled={held.atlas}
                    aria-pressed={option.borders}
                    aria-label={copy.bordersOf(option.name)}
                    data-tooltip={copy.bordersTip(option.name, atlasSwitchLabel(shown.atlas, lang))}
                    onclick={() => onBorders(option.borders ? null : option.value)}
                  >
                    <span class="data-option-line" aria-hidden="true"></span>{copy.borders}
                  </button>
                {/if}
              </div>
            {:else}
              {@render choice(name, option, pressed, onpress, unavailable)}
            {/if}
          {/each}
        </div>
      {/each}
    </div>
    {@render after?.()}
  </div>
{/snippet}

{#snippet choice(
  name: 'subject' | Field,
  option: Choice,
  pressed: string,
  onpress: (value: string) => void,
  unavailable: boolean,
)}
  {@const id = `${name}-${option.value}-${uid}`}
  <button
    type="button"
    class="data-option"
    aria-labelledby={[`${id}-name`, option.aside && `${id}-aside`, option.note && `${id}-note`]
      .filter(Boolean)
      .join(' ')}
    aria-pressed={option.value === pressed}
    aria-disabled={unavailable || undefined}
    onpointerenter={name === 'atlas' ? onAtlasIntent : undefined}
    onfocus={name === 'atlas' ? onAtlasIntent : undefined}
    onclick={() => {
      if (!unavailable && option.value !== pressed) onpress(option.value);
    }}
  >
    <span class="data-option-check">
      {#if option.value === pressed}{@render iconGraphic('check')}{/if}
    </span>
    <span class="data-option-name" id="{id}-name">
      {option.name}{#if option.isDefault}{' '}<span class="data-option-default">
          {copy.isDefault}
        </span>{/if}{#if option.precision}{' '}<span class="data-option-default">
          {option.precision}
        </span>{/if}
    </span>
    {#if option.palette}
      <span class="data-option-palette" aria-hidden="true">
        {#each option.palette as [r, g, b], index (index)}
          <span style:background="rgb({r} {g} {b})"></span>
        {/each}
      </span>
    {/if}
    {#if option.aside}
      <span class="data-option-aside" id="{id}-aside">{option.aside}</span>
    {/if}
    {#if option.note}
      <span class="data-option-note" id="{id}-note">{option.note}</span>
    {/if}
  </button>
{/snippet}

{#snippet scanLobules()}
  {@const state = scan.state}
  {#if scan.lobulesStaged}
    <button type="button" class="data-scan-open" onclick={() => scan.showLobules()}>
      {scanCopy.showLobules}
    </button>
    <p class="data-scan-note">{scanCopy.lobulesReady}</p>
  {:else if state.status === 'working' && state.lobules && state.lobules.seconds === undefined}
    <p class="data-scan-note">{scanCopy.lobulesFollow}</p>
  {:else if scan.lobulesRefused}
    <p class="data-scan-note">{scanCopy.lobulesRefused[scan.lobulesRefused]}</p>
  {/if}
{/snippet}

{#snippet scanAtlases()}
  {@const state = scan.state}
  {#if anatomy.id === SCAN_ANATOMY}
    {#if scan.atlasesStaged}
      <button type="button" class="data-scan-open" onclick={() => scan.showAtlases()}>
        {scanCopy.showAtlases}
      </button>
      <p class="data-scan-note">{scanCopy.atlasesReady}</p>
    {:else if state.status === 'working' && state.opened && state.stages.includes('registering') && !state.fitFailed}
      <!-- An open scan labelling its lobules has a registration to come only where it fitted. -->
      <p class="data-scan-note">{scanCopy.atlasesFollow} {percent(state.share, lang)}</p>
    {:else if scan.registrationFailure}
      <!-- It runs again under a licence FreeSurfer accepts: one it refused is loaded again first. -->
      {#if scan.licence === 'loaded'}
        <button type="button" class="data-scan-open" onclick={() => void scan.registerAgain()}>
          {scanCopy.registerAgain}
        </button>
      {/if}
      <p class="data-scan-note">{registrationReason(scanCopy, scan.registrationFailure)}</p>
    {/if}
  {/if}
{/snippet}

{@render list(
  'atlas',
  copy.atlas,
  [{ options: atlasOptions }],
  shown.atlas,
  (value) => onChoose('atlas', value),
  false,
  scanAtlases,
)}
{@render list('colour', copy.colour, colourOptions, shown.colour, (value) =>
  onChoose('colour', value),
)}
<!-- Another subject reloads the page, so it waits for a download to land, a scan to finish and the tour to end. -->
{#if anatomies.length > 1}
  {@render list(
    'subject',
    copy.subject,
    [{ options: subjectOptions }],
    anatomy.id,
    onAnatomy,
    holdsSubject,
    scanOpener,
  )}
{/if}
<!-- The scan's lobules are said where its levels are, while they run, once they wait or why there are none. -->
{#if detailLevels.length > 1 || lobulesSaid}
  {@render list(
    'detail',
    display.internalAnatomy,
    [{ options: detailOptions }],
    shown.detail,
    (value) => onChoose('detail', value),
    false,
    anatomy.id === SCAN_ANATOMY ? scanLobules : undefined,
  )}
{/if}

<style>
  @layer features {
    /* One list under another, in the order they are read; two columns where there is width (below). */
    .data-field {
      grid-column: 1 / -1;
      min-width: 0;
      padding: var(--space-3) var(--space-2);
    }
    .data-field + .data-field {
      border-top: 1px solid var(--border-subtle);
    }
    /* Atlas and Colour start together. Subject and Internal anatomy stack under Atlas. */
    @container data-columns (min-width: 20rem) {
      .data-field {
        padding-block: var(--space-2);
      }
      .data-field[data-field='atlas'] {
        grid-row: 1;
      }
      .data-field[data-field='subject'] {
        grid-row: 2;
      }
      .data-field[data-field='detail'] {
        grid-row: 3;
      }
      .data-field:not([data-field='colour']) {
        grid-column: 1;
      }
      .data-field[data-field='colour'] {
        grid-row: 1 / -1;
        grid-column: 2;
        border-top: 0;
        border-left: 1px solid var(--border-subtle);
      }
    }
    .data-label {
      margin: 0 0 var(--space-1);
      padding: 0 var(--space-2);
      font-size: var(--text-ui);
      font-weight: 600;
      line-height: var(--lh-ui);
      color: var(--text-primary);
    }
    .data-options {
      display: flex;
      flex-direction: column;
    }
    .data-option-group + .data-option-group {
      margin-top: var(--space-2);
      padding-top: var(--space-2);
      border-top: 1px solid var(--border-subtle);
    }
    .data-group-label {
      margin: 0 0 var(--space-1);
      padding: 0 var(--space-2);
      font-size: 0.75rem;
      font-weight: 600;
      line-height: var(--lh-caption);
      color: var(--text-tertiary);
    }
    .data-option {
      display: grid;
      grid-template-columns: 16px minmax(0, 1fr) auto;
      align-items: center;
      column-gap: var(--space-2);
      width: 100%;
      min-height: 30px;
      padding: var(--space-1) var(--space-2);
      border: 0;
      border-radius: var(--radius-small);
      background: none;
      color: var(--text-primary);
      font: inherit;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      text-align: left;
      cursor: pointer;
    }
    .data-option[aria-pressed='true'] {
      cursor: default;
    }
    .data-option[aria-pressed='true'] .data-option-name {
      font-weight: 600;
    }
    .data-option[aria-disabled='true'] {
      color: var(--text-tertiary);
      cursor: default;
    }
    .data-option:focus-visible {
      outline-offset: -2px;
    }
    @media (hover: hover) and (pointer: fine) {
      .data-option:hover:not([aria-pressed='true'], [aria-disabled='true']) {
        background: var(--surface-hover);
      }
    }
    /*
     * An atlas's row with its borders toggle at the end of its name's line. The choice shares the row's
     * columns, so its note runs on under the toggle at the full width of the other options.
     */
    .data-option-row {
      display: grid;
      grid-template-columns: 16px minmax(0, 1fr) auto;
      align-items: start;
      column-gap: var(--space-2);
      padding-inline: var(--space-2);
    }
    .data-option-row > .data-option {
      grid-column: 1 / -1;
      grid-row: 1;
      grid-template-columns: subgrid;
      width: auto;
      margin-inline: calc(-1 * var(--space-2));
    }
    /* A 24px target centred on the name's line, clear of the note under it. */
    .data-option-row > .data-option-borders {
      grid-column: 3;
      grid-row: 1;
      min-height: 24px;
      margin-block-start: calc(var(--space-1) + (var(--lh-ui) - 24px) / 2);
      margin-inline-end: calc(-1 * var(--space-2));
    }
    .data-option-borders {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: var(--space-1);
      min-height: 30px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-small);
      background: none;
      color: var(--text-secondary);
      font: inherit;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      cursor: pointer;
    }
    .data-option-borders[aria-pressed='true'] {
      background: var(--surface-pressed);
      color: var(--text-primary);
      font-weight: 600;
    }
    .data-option-borders:focus-visible {
      outline-offset: -2px;
    }
    .data-option-borders:disabled {
      background: var(--surface-sunken);
      color: var(--text-tertiary);
      cursor: default;
    }
    /* The line the borders are drawn with on the stage (BORDER_INK). */
    .data-option-line {
      width: 12px;
      height: 3px;
      background: #f2f2f2;
      box-shadow: 0 0 0 1px #1b1b1b;
      forced-color-adjust: none;
    }
    @media (hover: hover) and (pointer: fine) {
      .data-option-borders:hover:not(:disabled, [aria-pressed='true']) {
        background: var(--surface-hover);
      }
    }
    .data-option-check {
      display: flex;
      grid-row: 1;
    }
    .data-option-name {
      min-width: 0;
      font-variant-numeric: tabular-nums;
    }
    .data-option-default {
      font-weight: 400;
      color: var(--text-tertiary);
    }
    /* The colouring's own colours, as its key draws them, beside its name. */
    .data-option-palette {
      display: flex;
      gap: 1px;
      grid-column: 3;
      grid-row: 1;
      width: 52px;
      height: 10px;
      border-radius: var(--radius-mark);
      overflow: hidden;
    }
    .data-option-palette > span {
      flex: 1;
    }
    .data-option-aside {
      grid-column: 2 / -1;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-tertiary);
      font-variant-numeric: tabular-nums;
    }
    .data-option-note {
      grid-column: 2 / -1;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
      text-wrap: pretty;
    }

    /* The scan's opener under the subjects, its text in line with their names. */
    .data-scan-open {
      display: block;
      width: 100%;
      min-height: 30px;
      margin-top: var(--space-1);
      padding: var(--space-1) var(--space-2) var(--space-1) calc(var(--space-2) * 2 + 16px);
      border: 0;
      border-radius: var(--radius-small);
      background: none;
      color: var(--text-primary);
      font: inherit;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      text-align: left;
      cursor: pointer;
    }
    .data-scan-open[aria-disabled='true'] {
      color: var(--text-tertiary);
      cursor: default;
    }
    .data-scan-open:focus-visible {
      outline-offset: -2px;
    }
    @media (hover: hover) and (pointer: fine) {
      .data-scan-open:hover:not([aria-disabled='true']) {
        background: var(--surface-hover);
      }
    }
    .data-scan-status,
    .data-scan-warning,
    .data-scan-error,
    .data-scan-note {
      margin: 0;
      padding: 0 var(--space-2) 0 calc(var(--space-2) * 2 + 16px);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
      text-wrap: pretty;
    }
    .data-scan-status {
      font-variant-numeric: tabular-nums;
    }
    .data-scan-warning {
      color: var(--text-primary);
    }
    .data-scan-note {
      margin-top: var(--space-1);
      color: var(--text-tertiary);
    }

    /* Touch targets: 44px options, whatever --control-height is. */
    @media (pointer: coarse), (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .data-option,
      .data-option-borders {
        min-height: 44px;
      }
      /* A 44px toggle reaches past the name's line, so the note keeps clear of it. */
      .data-option-row > .data-option-borders {
        min-height: 44px;
        margin-block-start: 0;
      }
      .data-option-row .data-option-aside,
      .data-option-row .data-option-note {
        grid-column: 2;
      }
      .data-field[data-field='atlas'] .data-options {
        container: atlas-options / inline-size;
      }
      /* In a narrow column, start the description below the touch target and use its full line. */
      @container atlas-options (max-width: 16rem) {
        .data-option-row > .data-option {
          grid-template-rows: minmax(calc(44px - var(--space-1)), auto);
        }
        .data-option-row .data-option-aside,
        .data-option-row .data-option-note {
          grid-column: 2 / -1;
        }
      }
    }
  }

  @layer a11y {
    @media (forced-colors: active) {
      /* A forced background would paint the strip in one colour; a colouring's colours are data. */
      .data-option-palette {
        forced-color-adjust: none;
        outline: 1px solid CanvasText;
      }
    }
  }
</style>
