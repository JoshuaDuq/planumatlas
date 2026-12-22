<!--
  The masthead's data group: one button reading "Subject <kind> Atlas <atlas> Colour <colour> Internal
  anatomy <level>", which opens every choice of Atlas, Colour, Internal anatomy and Subject as lists
  (DataLists.svelte, a chunk of its own fetched when the reader first points at, focuses or opens the
  summary: BUILD-15).
  APG Disclosure: the summary keeps focus when it opens, Tab enters the lists,
  Escape, a press elsewhere or focus leaving closes it.
  - where the atlas would be cut short, the internal anatomy yields, then the colour, then the subject;
  - `data-reference` on the root: the tract reference shows its name alone, with no popover;
  - a download started from a list is announced (WCAG 4.1.3, deviation h3-load-announcements).
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { dataSummary, loadingText, type SummaryPart } from '../../lib/core/panels/header.ts';
  import { colourPalette, type PaletteSources } from '../../lib/core/panels/palettes.ts';
  import { paintKind } from '../../lib/core/state/paint.ts';
  import type { ModelPort } from '../../lib/core/state/ports.ts';
  import { requiredAtlas } from '../../lib/core/state/scene-commands.ts';
  import { atlasSwitchLabel, t } from '../../lib/core/i18n/index.ts';
  import {
    PHONE_QUERY,
    type Language,
    type LoadProgress,
    type LoadStatus,
    type ManifestAnatomy,
    type Paint,
    type SurfaceColor,
  } from '../../lib/types/index.ts';
  import type { PublishedAnatomy } from '../../lib/core/assets/published-anatomy.ts';
  import { SCAN_ANATOMY } from '../../lib/core/assets/local-anatomy.ts';
  import { percent } from '../../lib/core/format.ts';
  import type { ScanStatistics } from '../../lib/core/user-scan/statistics.ts';
  import { announce } from '../../lib/ui/announcer.svelte.ts';
  import { isKeyboardActivation } from '../../lib/ui/instant.ts';
  import { dataLists, loadLists } from './data-lists.svelte.ts';
  import type { SubjectScan } from './data-lists.svelte.ts';

  type Field = 'atlas' | 'colour' | 'detail';

  interface Props {
    lang: Language;
    status: LoadStatus;
    progress: LoadProgress | null;
    atlas: string;
    surfaceColor: SurfaceColor;
    /** Null until the model reports one; the first published level is shown then. */
    detail: string | null;
    /** The tab's paint over the colour chosen here, while one is drawn. */
    paint: Paint | null;
    atlases: readonly string[];
    detailLevels: readonly string[];
    /** What this build publishes: the Colour list offers only these colourings, each with its palette. */
    colourings: PaletteSources & { striatal?: unknown } & Pick<ModelPort, 'cabNp'>;
    anatomy: ManifestAnatomy;
    anatomies: readonly PublishedAnatomy[];
    /** The tract reference, another subject with nothing to choose. */
    reference: { label: string; description?: string } | null;
    /** The atlas whose borders are drawn over the shown one, or null. */
    atlasBorders?: string | null;
    /** The atlases whose borders each atlas's cortex can draw, by that atlas; none where none are published. */
    bordersOver?: ReadonlyMap<string, ReadonlySet<string>>;
    /** The reader's own atlas while the tab's open function or deficit shows another; leaving it brings it back. */
    borrowed: { own: string; by: 'functions' | 'deficits' } | null;
    /** The settings panel; opening this popover closes it, and it opening closes this. */
    settingsOpen?: boolean;
    /** A list holds a choice still downloading: the status bar leaves that download to the bar (header.js:538). */
    choosing?: boolean;
    /** S3's `chooseAtlas`. */
    onAtlas: (id: string) => unknown;
    /** The reader points at or focuses the Atlas list, or the summary that holds it. */
    onAtlasIntent: () => void;
    /** S3's `chooseAtlasBorders`. */
    onBorders?: (atlas: string | null) => unknown;
    /** The composition lifts the paint first (app.js:633-636), then runs the colour command. */
    onSurfaceColor: (colour: SurfaceColor) => unknown;
    onDetail: (id: string) => unknown;
    /** Another subject is another page: the link is rewritten and the page reloads (S4). */
    onAnatomy: (id: string) => void;
    /** The reader's own scan, opened under Subject. */
    scan: SubjectScan;
    /** Open the dialog that takes a scan and shows it being processed. */
    onScan: (event: MouseEvent) => void;
    /** Open the Statistics sheet of the reader's scan, the subject open; rejects with why not. */
    onStatistics: (event: MouseEvent) => Promise<void>;
    /** The reader's scan is the subject and its registration went past the test scans' checks. */
    scanOutsideTested: boolean;
    scanNeedsReview: boolean;
    /** How the cortex of the reader's scan was made, or that it was read back from an archive. */
    scanCortex: ScanStatistics['cortex'] | 'archive' | null;
    /** The name of the file the reader opened, while their scan is the subject. */
    scanFile: string | null;
    /**
     * The guided tour runs: a reload would end it, so the Subject list waits for it, and a press on
     * its card leaves the lists open.
     */
    touring?: boolean;
    /** The open popover's right edge in the window, so the stage can frame the anatomy beside it; null once closed. */
    onPanel?: (right: number | null, immediate: boolean) => void;
  }

  let {
    lang,
    status,
    progress,
    atlas,
    surfaceColor,
    detail,
    paint,
    atlases,
    detailLevels,
    colourings,
    anatomy,
    anatomies,
    reference,
    atlasBorders = null,
    bordersOver = new Map(),
    borrowed,
    settingsOpen = $bindable(false),
    choosing = $bindable(false),
    onAtlas,
    onAtlasIntent,
    onBorders = () => {},
    onSurfaceColor,
    onDetail,
    onAnatomy,
    scan,
    onScan,
    onStatistics,
    scanOutsideTested,
    scanNeedsReview,
    scanCortex,
    scanFile,
    touring = false,
    onPanel,
  }: Props = $props();

  /** The Colour value while a tab paints; it is never offered. */
  const PAINT = 'paint';

  const phone = new MediaQuery(PHONE_QUERY);
  const uid = $props.id();
  const dataId = `masthead-data-${uid}`;
  const noteId = `subject-note-${uid}`;

  const copy = $derived(t(lang, 'header'));
  const display = $derived(t(lang, 'display'));
  const switching = $derived(status === 'switching');
  const offersDetail = $derived(detailLevels.length > 1);
  // The lists the popover holds, read before they are fetched: the guided tour stops only at these.
  const offers = $derived(
    [
      'atlas',
      'colour',
      ...(anatomies.length > 1 ? ['subject'] : []),
      ...(offersDetail ? ['detail'] : []),
    ].join(' '),
  );
  const painted = $derived(reference ? null : paintKind(paint));
  const values = $derived<Record<Field, string>>({
    atlas,
    colour: painted ? PAINT : surfaceColor,
    detail: detail ?? detailLevels[0],
  });

  // What the reader just chose in a list, held as pressed until its command settles: the status
  // turns to switching only once the download starts, so it cannot say when the choice is over.
  let chosen = $state<Record<Field, string | null>>({ atlas: null, colour: null, detail: null });
  $effect.pre(() => {
    for (const field of Object.keys(chosen) as Field[]) {
      if (chosen[field] !== null && chosen[field] === values[field]) chosen[field] = null;
    }
    choosing = Object.values(chosen).some((value) => value !== null);
  });
  const shown = (field: Field) => chosen[field] ?? values[field];

  const paintLabel = $derived(
    painted ? display.paints[painted as keyof typeof display.paints] : '',
  );
  // A value as its list names it, including the progress of an outstanding choice.
  const selectedText = (field: Field): string => {
    const value = shown(field);
    const name =
      value === PAINT
        ? paintLabel
        : field === 'colour'
          ? display.surfaceColors[value as SurfaceColor]
          : atlasSwitchLabel(value, lang);
    const extra = chosen[field] ? loadingText(lang, progress) : null;
    return [name, extra].filter(Boolean).join(' · ');
  };
  const atlasValue = $derived(selectedText('atlas'));
  const atlasSource = $derived(
    borrowed && !chosen.atlas ? ` · ${copy.borrowedBy[borrowed.by]}` : '',
  );

  const captions = $derived<Record<SummaryPart, string>>({
    atlas: copy.atlas,
    colour: copy.colour,
    detail: display.internalAnatomy,
    subject: copy.subject,
  });
  // A failed scan is said in the summary until the lists that give its reason are open.
  let seenFailure = $state<unknown>(null);
  // The summary draws what the brain is, the atlas, the colour and the internal anatomy, as its name
  // does; the reader's scan by name, and how far it has run while it is processed.
  const subjectKind = $derived.by(() => {
    const state = scan.state;
    // An open scan still being registered is named as any subject; the bar under the summary runs on.
    if (state.status === 'working' && !state.opened) {
      return `${copy.scanName} · ${percent(state.share, lang)}`;
    }
    if (state.status === 'error' && state.error !== seenFailure) {
      return `${copy.scanName} · ${copy.scanFailed}`;
    }
    if (anatomy.id === SCAN_ANATOMY) return copy.scanName;
    return typeof anatomy.individual === 'boolean'
      ? copy.subjectKind[anatomy.individual ? 'individual' : 'template']
      : null;
  });
  const summary = $derived(
    dataSummary({
      subject: subjectKind,
      atlas: atlasValue + atlasSource,
      colour: selectedText('colour'),
      detail: offersDetail ? selectedText('detail') : null,
      reference: reference?.label,
    }),
  );
  const summaryLabel = $derived(
    summary.map(({ part, text }) => `${captions[part]} ${text}`).join(', '),
  );

  // The reference's name, which has no popover, carries its description as a tooltip.
  const description = $derived(reference?.description ?? '');

  const Lists = $derived(dataLists.component);
  let open = $state(false);
  // Before the DOM update, so that `fit` measures the summary it draws.
  $effect.pre(() => {
    if (open && scan.state.status === 'error') seenFailure = scan.state.error;
  });
  let panel: HTMLDivElement;
  async function prepareLists() {
    if (Lists) return;
    try {
      await loadLists();
    } catch {
      // A missing deployment chunk already offers Reload through the page's preload-error notice.
      if (document.activeElement === panel) toggle.focus();
      open = false;
      return;
    }
    // Tab can enter the panel before its toolbars arrive. Follow their normal tab order once ready.
    await tick();
    if (open && document.activeElement === panel)
      panel.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  }
  function intent() {
    onAtlasIntent();
    prepareLists();
  }

  let instant = $state(false);
  // The same, unreactive: an effect's cleanup reads state as it was when the effect ran.
  let keyed = false;
  let root: HTMLDivElement;
  let toggle: HTMLButtonElement;
  /** The summary, for a dialog opened from the lists to hand focus to once they have closed. */
  export function summaryButton(): HTMLElement | null {
    return toggle ?? null;
  }
  /** Closes the lists at once, as a dialog opened from them takes the page. */
  export function close() {
    instant = keyed = true;
    open = false;
  }
  let summaryNode = $state<HTMLSpanElement>();

  const visible = (element: HTMLElement) => element.checkVisibility();

  /** The next control after the data bar in the masthead, for when the one holding focus goes. */
  function nextControl(): HTMLElement | undefined {
    return [
      ...root
        .closest('header')!
        .querySelectorAll<HTMLElement>('button:not(:disabled), a[href], select:not(:disabled)'),
    ].find(
      (element) =>
        !root.contains(element) &&
        root.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING &&
        visible(element),
    );
  }

  // The first arrangement that leaves the atlas whole: every part, without the internal anatomy, then
  // also without the colour, without the subject, then the atlas alone. The atlas is dropped only for
  // the progress of the reader's scan, which then stands alone where the two do not fit, without its
  // caption where it is tighter still.
  const ARRANGEMENTS = [
    [],
    ['detail'],
    ['detail', 'colour'],
    ['detail', 'subject'],
    ['detail', 'colour', 'subject'],
    ['detail', 'colour', 'subject', 'atlas-caption'],
  ] as const;
  const PROCESSING = [
    [],
    ['detail'],
    ['detail', 'colour'],
    ['detail', 'colour', 'atlas'],
    ['detail', 'colour', 'atlas', 'caption'],
  ] as const;
  function fit() {
    if (!summaryNode) return;
    const processing = scan.state.status === 'working' && !scan.state.opened;
    const atlas = summaryNode.querySelector<HTMLElement>('[data-part="atlas"] .data-summary-value');
    const whole = () =>
      (!atlas || !atlas.checkVisibility() || atlas.clientWidth >= atlas.scrollWidth) &&
      (!processing || summaryNode!.clientWidth >= summaryNode!.scrollWidth);
    for (const dropped of processing ? PROCESSING : ARRANGEMENTS) {
      if (dropped.length) summaryNode.dataset.short = dropped.join(' ');
      else summaryNode.removeAttribute('data-short');
      if (whole()) return;
    }
    // The chooser still names the tab that set the atlas when only the atlas name fits here.
    if (atlasSource) {
      summaryNode.dataset.short += ' atlas-source';
      if (whole()) return;
    }
    summaryNode.dataset.short += ' truncate';
  }

  // A new summary or language changes the width; so do the window, the font and the room.
  // The language and the reference are followed by value: given again unchanged, as each change of
  // the view gives them, they ask for no fit, which is a forced layout per arrangement tried.
  const fittedLanguage = $derived(lang);
  const fittedReference = $derived(reference);
  $effect(() => {
    void [summaryLabel, fittedLanguage, fittedReference];
    untrack(fit);
  });
  $effect(() => {
    let frame = 0;
    const scheduleFit = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        fit();
      });
    };
    const observer = new ResizeObserver(scheduleFit);
    observer.observe(root);
    window.addEventListener('resize', scheduleFit);
    let live = true;
    void document.fonts.ready.then(() => live && fit());
    return () => {
      live = false;
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', scheduleFit);
    };
  });

  // A reference hides every control, so focus moves on before they go (deviation h3-focus-never-lost).
  const isReference = $derived(reference !== null);
  $effect.pre(() => {
    if (isReference && root?.contains(document.activeElement)) untrack(nextControl)?.focus();
  });

  // The settings panel and this popover are never open together (header.js:174, 398).
  $effect(() => {
    if (settingsOpen) open = false;
  });
  // The tour's card points into the lists: its Next and Back, pressed or focused, leave them open
  // from stop to stop.
  const onTourCard = (target: EventTarget | null) =>
    touring && target instanceof Element && target.closest('.guide-card') !== null;
  $effect(() => {
    if (!open) return;
    panel.scrollTop = 0;
    const outside = (event: PointerEvent) => {
      if (root.contains(event.target as Node) || onTourCard(event.target)) return;
      instant = keyed = false;
      open = false;
    };
    // Marked handled: the page's own Escape would otherwise go on to clear the selection. On the
    // document, as legacy, so it works when a click on a note left focus on the page.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      instant = keyed = true;
      open = false;
      toggle.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  });

  // The open popover's right edge, from layout offsets, which its entry scale does not move.
  $effect(() => {
    if (!open || reference || !onPanel) return;
    const report = onPanel;
    const measure = () =>
      report(
        (panel.offsetParent as HTMLElement).getBoundingClientRect().left +
          panel.offsetLeft +
          panel.offsetWidth,
        keyed,
      );
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      report(null, keyed);
    };
  });

  function onToggle(event: MouseEvent) {
    instant = keyed = isKeyboardActivation(event);
    open = !open;
    if (open) {
      settingsOpen = false;
      prepareLists();
    }
  }
  // Tabbing past the last control leaves the popover. No related target means the window lost focus.
  function onfocusout(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (!open || next === null || root.contains(next) || onTourCard(next)) return;
    instant = keyed = true;
    open = false;
  }

  // What a screen reader hears of a download started here: that it began, and that it landed.
  let pending: { field: Field; value: string; begun: boolean } | null = null;
  const separator = $derived(lang === 'fr' ? ' : ' : ': ');
  function begin() {
    if (!pending || pending.begun || !switching) return;
    pending.begun = true;
    const { field, value } = pending;
    const name =
      field === 'colour'
        ? display.surfaceColors[value as SurfaceColor]
        : atlasSwitchLabel(value, lang);
    announce(`${name}${separator}${copy.loading}`);
  }
  async function choose(field: Field, value: string, command: (value: string) => unknown) {
    chosen[field] = value;
    const asked = { field, value, begun: false };
    pending = asked;
    const done = command(value);
    await tick();
    begin();
    try {
      await done;
    } finally {
      if (chosen[field] === value) chosen[field] = null;
      if (pending === asked && !asked.begun) pending = null;
    }
  }
  /** On a phone the lists cover the sheet, where the notice says why the download failed. */
  function uncoverNotice() {
    if (!open || !phone.current) return;
    if (panel.contains(document.activeElement)) toggle.focus();
    close();
  }
  $effect(() => {
    const busy = switching;
    const current = values;
    if (!pending) return;
    if (busy) return untrack(begin);
    if (!pending.begun) return;
    if (current[pending.field] === pending.value) announce(t(lang, 'viewport').loaded);
    else untrack(uncoverNotice);
    pending = null;
  });
</script>

<div
  bind:this={root}
  class="data-bar"
  data-reference={reference ? '' : undefined}
  role="presentation"
  {onfocusout}
>
  <button
    bind:this={toggle}
    class="data-toggle"
    type="button"
    aria-expanded={open}
    aria-controls={dataId}
    aria-label="{summaryLabel}. {copy.dataSummary}"
    data-offers={offers}
    data-tooltip={copy.dataSummary}
    onclick={onToggle}
    onpointerenter={intent}
    onfocus={intent}
  >
    <span bind:this={summaryNode} class="data-summary">
      <!-- The space keeps the parts apart as words, where the flex gap only parts them on screen. -->
      {#each summary as { part, text } (part)}
        <span class="data-summary-part" data-part={part}>
          <span class="data-summary-caption">{captions[part]}</span>
          <span class="data-summary-value">
            {#if part === 'atlas' && atlasSource}
              {atlasValue}<span class="atlas-source">{atlasSource}</span>
            {:else}
              {text}
            {/if}
          </span>
        </span>{' '}
      {/each}
    </span>
    <!-- How far the reader's scan has run, where the summary has no room to say it. -->
    {#if scan.state.status === 'working'}
      <span class="data-scan-progress" aria-hidden="true" style:--share={scan.state.share}></span>
    {/if}
  </button>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    bind:this={panel}
    id={dataId}
    class="masthead-data scroll-edge"
    role="group"
    aria-label={copy.dataSummary}
    aria-describedby={open && !Lists ? `${dataId}-loading` : undefined}
    tabindex={open && !Lists ? 0 : -1}
    data-open={open ? '' : undefined}
    data-instant={instant ? '' : undefined}
  >
    {#if reference}
      <div class="data-reference">
        <span class="data-label">{copy.subject}</span>
        <!-- A tooltip trigger is reachable by keyboard (WCAG 1.4.13, 2.1.1: deviation h3-name-description-reachable). -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <p
          class="study-name"
          tabindex={description ? 0 : undefined}
          aria-describedby={description ? noteId : undefined}
          data-tooltip={description || undefined}
        >
          {reference.label}
        </p>
        {#if description}<p class="data-note" id={noteId}>{description}</p>{/if}
      </div>
    {:else if Lists}
      <Lists
        {lang}
        {progress}
        shown={{ atlas: shown('atlas'), colour: shown('colour'), detail: shown('detail') }}
        held={{
          atlas: chosen.atlas !== null,
          colour: chosen.colour !== null,
          detail: chosen.detail !== null,
        }}
        {painted}
        paintValue={PAINT}
        {atlases}
        {detailLevels}
        {colourings}
        {anatomy}
        {anatomies}
        {borrowed}
        holdsSubject={switching ||
          touring ||
          (scan.state.status === 'working' && !scan.state.opened)}
        required={(colour, atlas) => requiredAtlas(colourings, colour as SurfaceColor, atlas)}
        palette={(mode) => colourPalette(mode, colourings)}
        {atlasBorders}
        {bordersOver}
        onBorders={(next) => void onBorders(next)}
        onChoose={(field, value) =>
          choose(
            field,
            value,
            field === 'atlas'
              ? onAtlas
              : field === 'detail'
                ? onDetail
                : (next) => onSurfaceColor(next as SurfaceColor),
          )}
        {onAnatomy}
        {onAtlasIntent}
        {scan}
        {onScan}
        {onStatistics}
        {scanOutsideTested}
        {scanNeedsReview}
        {scanCortex}
        {scanFile}
      />
    {:else if open}
      <p class="data-loading" id={`${dataId}-loading`} role="status">{copy.loading}</p>
    {/if}
  </div>
</div>

<style>
  @layer features {
    .data-bar {
      grid-column: 2;
      grid-row: 1;
      position: relative;
      display: flex;
      flex: 1 1 auto;
      align-items: center;
      align-self: stretch;
      min-width: 0;
    }
    :global(#app:is([data-status='loading'], [data-status='error'])) .data-bar {
      visibility: hidden;
    }

    /* The summary: caption and value for the subject, the atlas, the colour and the internal anatomy, on one line. */
    .data-bar .data-toggle {
      position: relative;
      display: inline-flex;
      flex: 0 1 auto;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
      max-width: 100%;
      min-height: var(--control-height);
      height: auto;
      justify-content: flex-start;
      padding: var(--space-1) var(--space-2);
      border: 0;
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
      color: var(--text-secondary);
      font-weight: 400;
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        transform var(--press-transition) var(--ease-ui);
    }
    .data-bar .data-toggle:active:not(:focus-visible) {
      transform: scale(var(--press-scale));
    }
    .data-bar .data-toggle[aria-expanded='true'] {
      background: var(--surface-tonal-hover);
    }
    @media (hover: hover) and (pointer: fine) {
      .data-bar .data-toggle:hover {
        background: var(--surface-tonal-hover);
      }
    }
    .data-bar .data-toggle::after {
      content: '';
      flex: none;
      width: 6px;
      height: 6px;
      margin: 0 4px 0 2px;
      border-right: 1.5px solid var(--text-secondary);
      border-bottom: 1.5px solid var(--text-secondary);
      transform: translateY(-2px) rotate(45deg);
      transition: transform var(--ui-transition) var(--ease-ui);
    }
    .data-bar .data-toggle[aria-expanded='true']::after {
      transform: translateY(1px) rotate(225deg);
    }
    .data-scan-progress {
      position: absolute;
      inset: auto var(--radius-control) 3px;
      height: 2px;
      overflow: hidden;
      border-radius: 1px;
      background: var(--border-subtle);
    }
    .data-scan-progress::before {
      content: '';
      position: absolute;
      inset: 0;
      background: var(--text-primary);
      transform: scaleX(var(--share));
      transform-origin: left;
      transition: transform 1s linear;
    }
    .data-summary {
      display: flex;
      flex: 0 1 auto;
      align-items: baseline;
      gap: 10px;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .data-summary-part {
      display: flex;
      flex: none;
      align-items: baseline;
      gap: var(--space-1);
      min-width: 0;
    }
    /* A hairline between two parts, so each caption reads with its own value. */
    .data-summary-part + .data-summary-part::before {
      content: '';
      flex: none;
      align-self: center;
      width: 1px;
      height: 14px;
      margin-right: 6px;
      background: var(--thumb-ring);
      opacity: 0.5;
    }
    .data-summary:global([data-short~='subject'] [data-part='atlas'])::before {
      display: none;
    }
    .data-summary-part[data-part='atlas'] {
      flex: 0 1 auto;
    }
    .data-summary-caption {
      flex: none;
      font-size: var(--text-caption);
      color: var(--text-tertiary);
    }
    .data-summary-value {
      min-width: 0;
      overflow: hidden;
      color: var(--text-primary);
      font-weight: 600;
      /* Loading progress counts up inside the value without shaking it. */
      font-variant-numeric: tabular-nums;
    }
    .data-summary:global([data-short~='truncate']) .data-summary-value {
      text-overflow: ellipsis;
    }
    .data-summary:global([data-short~='detail'] [data-part='detail']),
    .data-summary:global([data-short~='colour'] [data-part='colour']),
    .data-summary:global([data-short~='subject'] [data-part='subject']),
    .data-summary:global([data-short~='atlas'] [data-part='atlas']),
    .data-summary:global([data-short~='caption'] .data-summary-caption),
    .data-summary:global([data-short~='atlas-caption'] [data-part='atlas'] .data-summary-caption),
    .data-summary:global([data-short~='atlas-source']) .atlas-source {
      display: none;
    }

    /* The popover: the lists side by side, each a caption, its options and the chosen one's note. */
    .masthead-data {
      --data-width: min(34rem, calc(100vw - 2 * var(--space-3)));
      position: absolute;
      top: calc(100% + var(--space-1));
      right: 0;
      display: none;
      grid-template-columns: minmax(0, 5fr) minmax(0, 4fr);
      width: var(--data-width);
      max-height: calc(100dvh - var(--header-height) - var(--footer-height) - var(--space-2));
      overflow-y: auto;
      overscroll-behavior: contain;
      --scroll-ground: var(--surface-base);
      background: var(--surface-base);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-panel);
      box-shadow: var(--shadow-popover);
      transform-origin: top right;
    }
    .masthead-data[data-open] {
      display: grid;
      transition:
        opacity var(--popover-transition) var(--ease-ui),
        transform var(--popover-transition) var(--ease-ui);
    }
    .data-loading {
      grid-column: 1 / -1;
      margin: 0;
      padding: var(--space-3) var(--space-4);
      color: var(--text-secondary);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .masthead-data[data-instant] {
      transition: none;
    }
    @starting-style {
      .masthead-data[data-open] {
        opacity: 0;
        transform: scale(0.97);
      }
    }
    /* A tract reference offers no choices: its name sits in the bar, with no popover behind it. */
    .data-bar[data-reference] .data-toggle {
      display: none;
    }
    .data-bar[data-reference] .masthead-data {
      position: static;
      display: flex;
      width: auto;
      max-height: none;
      overflow: visible;
      background: none;
      border: 0;
      border-radius: 0;
      box-shadow: none;
    }
    .data-reference {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
    }
    .data-label {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-tertiary);
      white-space: nowrap;
    }
    .study-name {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--text-ui);
      font-weight: 600;
      line-height: var(--lh-ui);
      color: var(--text-primary);
    }
    /* The description is the name's tooltip; this copy is what it is described by. */
    .data-note {
      display: none;
    }

    /* The summary's first caption stands on the stage gutter; the popover drops from its edge and stays on screen. */
    @media (min-width: 801px) and (min-height: 481px),
      (min-width: 801px) and (orientation: portrait) {
      .data-bar {
        padding-left: var(--stage-gutter);
      }
      .data-bar .data-toggle {
        margin-left: calc(-1px - var(--space-2));
      }
      .masthead-data {
        right: auto;
        left: min(
          calc(var(--stage-gutter) - 1px - var(--space-2)),
          calc(
            100vw - var(--masthead-rail-width, var(--rail-width)) - var(--data-width) -
              var(--space-3)
          )
        );
        transform-origin: top left;
      }
    }
    /*
     * From the summary's edge the lists would leave the anatomy too little room beside them and a
     * colour's key, and shrink the picture each choice changes. They open over the task panel instead.
     */
    @media (min-width: 801px) and (max-width: 1559px) and (min-height: 481px),
      (min-width: 801px) and (max-width: 1559px) and (orientation: portrait) {
      .masthead-data {
        left: calc(var(--space-3) - var(--masthead-rail-width, var(--rail-width)));
        transform-origin: var(--masthead-rail-width, var(--rail-width)) 0;
      }
    }

    @media (min-width: 801px), (max-height: 480px) and (orientation: landscape) {
      .masthead-data[data-open] {
        container: data-columns / inline-size;
      }
      .masthead-data {
        /* The Colour list spans all three rows. The first two size to Atlas and Subject. */
        grid-template-rows: max-content max-content 1fr;
      }
    }

    /* Phones: one list under another, inset from both screen edges like the settings panel. */
    @media (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .data-bar {
        position: static;
      }
      .masthead-data {
        left: max(var(--space-3), env(safe-area-inset-left));
        right: max(var(--space-3), env(safe-area-inset-right));
        grid-template-columns: minmax(0, 1fr);
        width: auto;
        /* Below the text-aware bar, its rule, and a gutter. */
        max-height: calc(
          100dvh - env(safe-area-inset-top) - var(--header-height) - 1px - var(--space-1) -
            var(--space-3)
        );
      }
      .data-label {
        display: none;
      }
    }

    /* Touch targets: a 44px summary, whatever --control-height is. */
    @media (pointer: coarse), (max-width: 800px), (max-height: 480px) and (orientation: landscape) {
      .data-bar .data-toggle {
        min-height: 44px;
      }
    }

    /* A phone on its side has width but little height: the two columns again. */
    @media (max-height: 480px) and (orientation: landscape) {
      .masthead-data {
        right: auto;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        width: min(640px, calc(100vw - 2 * var(--space-3)));
      }
    }
  }

  @layer a11y {
    @media (prefers-reduced-motion: reduce) {
      .masthead-data[data-open] {
        transition-property: opacity;
      }
      .data-bar .data-toggle::after {
        transition: none;
      }
      .data-bar .data-toggle:active {
        transform: none;
      }
      .data-scan-progress::before {
        transition: none;
      }
    }
    @media (forced-colors: active) {
      .data-scan-progress::before {
        background: CanvasText;
      }
    }
  }
</style>
