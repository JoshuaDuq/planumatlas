<!--
  The reader's own scan, from the Subject list's opener: what it takes and what stays on the device,
  a file to choose or drop, then the scan being processed. While it runs the dialog shows three planes
  of the reader's own scan (as read, then with mindsnap's labels, then with TopoFit's surfaces drawn
  across them), each step with its time, and one progress figure. Closing it leaves the scan running;
  the masthead's summary keeps the figure. Native modal Dialog, as the Statistics sheet.
-->
<script lang="ts">
  import { t } from '../../lib/core/i18n/index.ts';
  import * as scanWords from '../../lib/core/i18n/areas/scan.ts';
  import { decimal, percent, withUnit } from '../../lib/core/format.ts';
  import { statisticsCopy } from '../../lib/core/panels/statistics.ts';
  import { MapFileError, mapFileReason } from '../../lib/core/user-map/map-file-error.ts';
  import { MINDSNAP_CODES, isCortex, regionId } from '../../lib/core/user-scan/mindsnap.ts';
  import { ScanError } from '../../lib/core/user-scan/scan-error.ts';
  import type { ScanStage } from '../../lib/core/user-scan/scan.ts';
  import {
    VIEW_EDGES,
    VIEW_PLANES,
    VIEW_SIZE,
    type ViewPlane,
  } from '../../lib/core/user-scan/view.ts';
  import type { UserScanStore } from '../../lib/state/user-scan.svelte.ts';
  import type { Language } from '../../lib/types/index.ts';
  import { announce } from '../../lib/ui/announcer.svelte.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';

  interface Props {
    open?: boolean;
    instant?: boolean;
    lang: Language;
    scan: Pick<UserScanStore, 'state' | 'read' | 'cancel' | 'dismiss' | 'prepare'>;
    /** Takes focus on close when the opener is hidden: the data summary that shows it again. */
    fallbackFocus: () => HTMLElement | null;
  }

  let {
    open = $bindable(false),
    instant = $bindable(false),
    lang,
    scan,
    fallbackFocus,
  }: Props = $props();

  const uid = $props.id();
  const words = $derived(lang === 'fr' ? scanWords.fr : scanWords.en);
  const copy = $derived(words.dialog);
  const current = $derived(scan.state);
  const work = $derived(current.status === 'working' ? current : null);

  // What mindsnap labels and Planum draws: the Desikan-Killiany cortex, and the aseg structures but
  // white matter and CSF.
  const CORTICAL = MINDSNAP_CODES.filter(isCortex).length;
  const STRUCTURES = MINDSNAP_CODES.filter((code) => !isCortex(code) && regionId(code)).length;

  // Whether TopoFit can run here, as the scan worker asks it: WebGPU with an adapter.
  let device = $state<'checking' | 'fits' | 'labels'>('checking');
  $effect(() => {
    if (!open || device !== 'checking') return;
    const { gpu } = navigator as { gpu?: { requestAdapter(): Promise<unknown> } };
    void Promise.resolve(gpu?.requestAdapter())
      .catch(() => null)
      .then((adapter) => (device = adapter ? 'fits' : 'labels'));
  });

  let input = $state<HTMLInputElement>();
  let title = $state<HTMLElement>();
  let dropping = $state(false);
  /** What was dropped that is not one file: a folder, or several files, as a DICOM series is. */
  let refused = $state<{ folder: string } | { files: number } | null>(null);

  function read(file: File | undefined) {
    if (!file || scan.state.status === 'working') return;
    refused = null;
    void scan.read(file);
  }

  // While the dialog is open the whole page takes the drop, so a file let go beside the box is
  // read, and the browser never leaves the page for a dropped file: not while a scan runs either.
  // `dragover` repeats for as long as a file is held over the page, so the hint ends shortly after
  // the last one, wherever the pointer left.
  const DRAG_ENDS_MS = 400;
  let dragEnds: ReturnType<typeof setTimeout> | undefined;
  const holdsFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
  function ondragover(event: DragEvent) {
    if (!open || !holdsFiles(event)) return;
    event.preventDefault();
    if (scan.state.status === 'working') {
      event.dataTransfer!.dropEffect = 'none';
      return;
    }
    dropping = true;
    clearTimeout(dragEnds);
    dragEnds = setTimeout(() => (dropping = false), DRAG_ENDS_MS);
  }
  function ondrop(event: DragEvent) {
    if (!open || !holdsFiles(event)) return;
    event.preventDefault();
    clearTimeout(dragEnds);
    dropping = false;
    if (scan.state.status === 'working') return;
    const { files, items } = event.dataTransfer!;
    const folder = Array.from(items).some((item) => item.webkitGetAsEntry?.()?.isDirectory);
    if (files.length === 0) return;
    if (!folder && files.length === 1) return read(files[0]);
    scan.dismiss();
    refused = folder && files.length === 1 ? { folder: files[0]!.name } : { files: files.length };
  }
  $effect(() => () => clearTimeout(dragEnds));
  function cancel() {
    scan.cancel();
    announce(words.cancelled);
  }

  // The chooser and the steps replace one another, so focus goes to the heading that names what is shown.
  let shownStatus: string | null = null;
  $effect(() => {
    const { status } = current;
    const changed = shownStatus !== null && status !== shownStatus;
    shownStatus = status;
    if (changed && open) title?.focus();
  });

  // The scan's code comes down while the reader chooses a file. A failure read here needs no
  // saying again in the masthead and the Subject list.
  let wasOpen = false;
  $effect(() => {
    if (open && !wasOpen) scan.prepare();
    if (wasOpen && !open) {
      scan.dismiss();
      refused = null;
    }
    wasOpen = open;
  });

  /** Why the scan failed: segmentation's own reasons, or the file's as the overlay words them. */
  const reason = (error: unknown) =>
    error instanceof ScanError
      ? words.reasons[error.code]
      : mapFileReason(t(lang, 'overlay'), t(lang, 'errors'), error);
  /** A file in a format that is not read, which a converter turns into NIfTI. */
  const converts = (error: unknown) =>
    error instanceof MapFileError && (error.code === 'notNifti' || error.code === 'magic');

  const TIMES = ' × ';
  const grid = $derived(
    work?.input
      ? statisticsCopy(lang).inputValue(
          work.input.shape.join(TIMES),
          withUnit(
            work.input.voxel_mm.map((v) => decimal(v, 2, lang, { trim: true })).join(TIMES),
            'mm',
            lang,
          ),
        )
      : null,
  );
  const seconds = (value: number) => withUnit(decimal(value, 0, lang), 's', lang);
  const clock = (value: number) =>
    `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;

  type StepState = 'done' | 'running' | 'pending' | 'failed';
  const steps = $derived.by(() => {
    if (!work) return [];
    const at = work.stages.indexOf(work.progress.stage);
    return work.stages.map((stage, index) => {
      const failed = stage === 'fitting' && work.fitFailed;
      const status: StepState = failed
        ? 'failed'
        : index < at
          ? 'done'
          : index === at
            ? 'running'
            : 'pending';
      const { side } = work.progress;
      return {
        stage,
        status,
        name: copy.steps[stage],
        detail: status === 'running' && side ? copy.side[side] : null,
        time:
          status === 'failed'
            ? copy.fitFailed
            : status === 'done'
              ? seconds(work.took[stage] ?? 0)
              : status === 'running'
                ? seconds(work.stageSeconds)
                : '',
      };
    });
  });
  const note = $derived(
    !work
      ? null
      : work.fitFailed
        ? copy.fitFailedNote
        : work.input && !work.stages.includes('fitting')
          ? copy.noWebGpu
          : null,
  );

  // Each part of the view is drawn once, when it arrives: the store replaces a part, never edits it.
  const t1 = $derived(work?.view.t1 ?? null);
  const labels = $derived(work?.view.labels ?? null);
  const left = $derived(work?.view.surfaces.left ?? null);
  const right = $derived(work?.view.surfaces.right ?? null);
  const fitted = $derived(Boolean(left || right));

  type Layer = 't1' | 'labels' | 'left' | 'right';
  const canvases: Record<ViewPlane, Partial<Record<Layer, HTMLCanvasElement>>> = $state({
    sagittal: {},
    coronal: {},
    axial: {},
  });
  // Surfaces are drawn at twice the planes' resolution, so a line stays fine when the plane is enlarged.
  const LINE_SCALE = 3;

  function paint(
    layer: 't1' | 'labels',
    planes: Record<ViewPlane, Uint8Array | Uint8ClampedArray>,
  ) {
    for (const plane of VIEW_PLANES) {
      const context = canvases[plane][layer]?.getContext('2d');
      if (!context) continue;
      const image = context.createImageData(VIEW_SIZE, VIEW_SIZE);
      const source = planes[plane];
      if (layer === 'labels') image.data.set(source);
      else
        for (let p = 0; p < source.length; p++) {
          image.data.fill(source[p]!, p * 4, p * 4 + 3);
          image.data[p * 4 + 3] = 255;
        }
      context.putImageData(image, 0, 0);
    }
  }
  function clear(layer: Layer) {
    for (const plane of VIEW_PLANES) {
      const canvas = canvases[plane][layer];
      canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
  function stroke(layer: 'left' | 'right', surfaces: NonNullable<typeof left>) {
    for (const plane of VIEW_PLANES) {
      const canvas = canvases[plane][layer];
      const context = canvas?.getContext('2d');
      if (!canvas || !context) continue;
      const style = getComputedStyle(canvas);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.lineWidth = LINE_SCALE * 0.5;
      context.lineCap = 'round';
      for (const [surface, ink] of [
        ['white', '--scan-white'],
        ['pial', '--scan-pial'],
      ] as const) {
        const segments = surfaces[surface][plane];
        context.strokeStyle = style.getPropertyValue(ink);
        context.beginPath();
        for (let s = 0; s < segments.length; s += 4) {
          context.moveTo(segments[s]! * LINE_SCALE, segments[s + 1]! * LINE_SCALE);
          context.lineTo(segments[s + 2]! * LINE_SCALE, segments[s + 3]! * LINE_SCALE);
        }
        context.stroke();
      }
    }
  }
  $effect(() => (t1 ? paint('t1', t1) : clear('t1')));
  $effect(() => (labels ? paint('labels', labels) : clear('labels')));
  $effect(() => (left ? stroke('left', left) : clear('left')));
  $effect(() => (right ? stroke('right', right) : clear('right')));

  const stepIcon: Record<StepState, 'check' | null> = {
    done: 'check',
    running: null,
    pending: null,
    failed: null,
  };
  const stageSaid = $derived(work ? words.stages[work.progress.stage as ScanStage] : '');
</script>

<svelte:window {ondragover} {ondrop} />

<Dialog
  bind:open
  bind:instant
  {fallbackFocus}
  variant="wide"
  isolateKeys
  closeLabel={t(lang, 'footer').close}
>
  {#snippet heading(id)}
    <!-- svelte-ignore a11y_autofocus -->
    <h2 {id} bind:this={title} class="scan-title" tabindex="-1" autofocus>
      {work ? copy.working : copy.title}
    </h2>
  {/snippet}

  {#if work}
    <p class="scan-file">{grid ? copy.file(work.name, grid) : work.name}</p>
    <div class="scan-view" role="group" aria-label={copy.view}>
      {#each VIEW_PLANES as plane (plane)}
        {@const [top, rightEdge, bottom, leftEdge] = VIEW_EDGES[plane]}
        <figure class="scan-plane">
          <div class="scan-plane-frame">
            <canvas
              bind:this={canvases[plane].t1}
              class="scan-layer"
              class:scan-layer-shown={t1}
              width={VIEW_SIZE}
              height={VIEW_SIZE}
            ></canvas>
            <canvas
              bind:this={canvases[plane].labels}
              class="scan-layer scan-layer-labels"
              class:scan-layer-shown={labels}
              class:scan-layer-under={fitted}
              width={VIEW_SIZE}
              height={VIEW_SIZE}
            ></canvas>
            {#each ['left', 'right'] as const as side (side)}
              <canvas
                bind:this={canvases[plane][side]}
                class="scan-layer"
                class:scan-layer-shown={side === 'left' ? left : right}
                width={VIEW_SIZE * LINE_SCALE}
                height={VIEW_SIZE * LINE_SCALE}
              ></canvas>
            {/each}
            {#if t1}
              <span class="scan-edge" data-edge="top" aria-hidden="true">{top}</span>
              <span class="scan-edge" data-edge="right" aria-hidden="true">{rightEdge}</span>
              <span class="scan-edge" data-edge="bottom" aria-hidden="true">{bottom}</span>
              <span class="scan-edge" data-edge="left" aria-hidden="true">{leftEdge}</span>
            {/if}
          </div>
          <figcaption>{copy.planes[plane]}</figcaption>
        </figure>
      {/each}
    </div>
    <p class="scan-key">
      {#if labels}
        <span>{copy.key.labels}</span>
      {:else if t1}
        <span>{copy.key.scan}</span>
      {/if}
      {#if fitted}
        <span><i class="scan-key-line" data-surface="white"></i>{copy.key.white}</span>
        <span><i class="scan-key-line" data-surface="pial"></i>{copy.key.pial}</span>
      {/if}
    </p>

    <ol class="scan-steps">
      {#each steps as step (step.stage)}
        <li
          class="scan-step"
          data-status={step.status}
          aria-current={step.status === 'running' ? 'step' : undefined}
        >
          <span class="scan-step-mark" aria-hidden="true">
            {#if stepIcon[step.status]}{@render iconGraphic('check')}{/if}
          </span>
          <span class="scan-step-name">
            {step.name}{#if step.detail}<span class="scan-step-detail">
                {` · ${step.detail}`}
              </span>{/if}
          </span>
          <span class="scan-step-time">{step.time}</span>
        </li>
      {/each}
    </ol>
    {#if note}<p class="scan-note scan-caution">{note}</p>{/if}

    <div class="scan-progress">
      <progress id="{uid}-progress" aria-label={copy.progress} value={work.share} max="1"
      ></progress>
      <p class="scan-figure">
        <span>{percent(work.share, lang)}</span>
        <span>{copy.elapsed(clock(work.elapsed))}</span>
      </p>
    </div>
    <!-- The stage is announced as it changes; the figures, which tick every second, are not. -->
    <p class="visually-hidden" role="status">{stageSaid}</p>

    <div class="scan-foot">
      <p class="scan-note">{copy.continues}</p>
      <button type="button" class="scan-button" onclick={cancel}>{words.cancel}</button>
    </div>
  {:else}
    <p class="scan-lead">{copy.lead}</p>
    {#if refused}
      <p class="scan-error" role="alert">
        <strong>
          {'folder' in refused ? copy.folder(refused.folder) : copy.several(refused.files)}
        </strong>
        {copy.oneFile}
        {copy.convert}
      </p>
    {:else if current.status === 'error'}
      <p class="scan-error" role="alert">
        <strong>{copy.failed(current.name)}</strong>
        {reason(current.error)}
        {#if converts(current.error)}{copy.convert}{/if}
      </p>
    {/if}
    <input
      bind:this={input}
      class="visually-hidden"
      type="file"
      accept=".nii,.nii.gz,.gz,.mgz,.mgh"
      tabindex="-1"
      aria-hidden="true"
      onchange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        read(file);
      }}
    />
    <div class="scan-drop" data-dropping={dropping ? '' : undefined}>
      <p class="scan-drop-line">
        {#if dropping}
          {copy.dropping}
        {:else}
          {copy.drop}
          <button
            type="button"
            class="scan-button"
            aria-describedby="{uid}-accepts"
            onclick={() => input?.click()}
          >
            {copy.choose}
          </button>
        {/if}
      </p>
      <p class="scan-accepts" id="{uid}-accepts">{copy.accepts}</p>
    </div>
    <dl class="scan-facts">
      <dt>{copy.privacy}</dt>
      <dd>{copy.privacyBody}</dd>
      <dt>{copy.result}</dt>
      <dd>{copy.resultBody(CORTICAL, STRUCTURES)}</dd>
      <dt>{copy.device}</dt>
      <dd>{copy.deviceBody[device]}</dd>
      <dt>{copy.time}</dt>
      <dd>{copy.timeBody}</dd>
      <dt>{copy.limits}</dt>
      <dd>{copy.limitsBody}</dd>
    </dl>
    <p class="scan-methods"><MethodsLink page="scan" {lang} /></p>
  {/if}
</Dialog>

<style>
  @layer features {
    .scan-title {
      margin: 0;
    }
    .scan-lead {
      margin: var(--space-2) 0 var(--space-3);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .scan-file,
    .scan-note,
    .scan-key,
    .scan-accepts {
      margin: 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .scan-file {
      margin-block: var(--space-2);
      overflow-wrap: anywhere;
      font-variant-numeric: tabular-nums;
    }

    /* The chooser: a ruled area that takes a dropped file, with the one command inside it. */
    .scan-drop {
      display: grid;
      justify-items: center;
      gap: var(--space-1);
      padding: var(--space-5) var(--space-4);
      border: 1px dashed var(--border-control);
      border-radius: var(--radius-panel);
      background: var(--surface-navigation);
      text-align: center;
    }
    .scan-drop[data-dropping] {
      border-style: solid;
      border-color: var(--accent);
      background: var(--accent-wash);
    }
    .scan-drop-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: var(--space-2);
      min-height: var(--control-height);
      margin: 0;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .scan-button {
      min-height: var(--control-height);
      padding: var(--space-1) var(--space-3);
      border: 1px solid transparent;
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
      white-space: nowrap;
      cursor: pointer;
    }
    .scan-button:active {
      transform: scale(var(--press-scale, 0.97));
    }
    .scan-error {
      margin: 0 0 var(--space-3);
      padding: var(--space-2) var(--space-3);
      border-left: 2px solid var(--danger);
      background: var(--surface-navigation);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .scan-error strong {
      display: block;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .scan-facts {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      gap: var(--space-2) var(--space-4);
      margin: var(--space-4) 0 0;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .scan-facts dt {
      color: var(--text-secondary);
    }
    .scan-facts dd {
      margin: 0;
    }
    .scan-methods {
      margin: var(--space-3) 0 0;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }

    /* The planes sit on true black, as a workstation shows slices, in both themes. */
    .scan-view {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      /* Apart, so that one plane's edge letter is not read with its neighbour's. */
      column-gap: var(--space-4);
      padding: var(--space-1) var(--space-2) var(--space-2);
      border-radius: var(--radius-control);
      background: var(--scene-background);
      color: var(--overlay-ink-muted);
      --scan-white: var(--overlay-ink);
      --scan-pial: var(--overlay-accent);
    }
    .scan-plane {
      margin: 0;
      min-width: 0;
    }
    .scan-plane figcaption {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      text-align: center;
    }
    /* The orientation letters stand in a margin around each slice, never over the anatomy. */
    .scan-plane-frame {
      --scan-margin: 0.875rem;
      position: relative;
      aspect-ratio: 1;
    }
    .scan-layer {
      position: absolute;
      inset: var(--scan-margin);
      width: calc(100% - 2 * var(--scan-margin));
      height: calc(100% - 2 * var(--scan-margin));
      opacity: 0;
      transition: opacity 400ms linear;
    }
    .scan-layer-shown {
      opacity: 1;
    }
    /* The labels tint the scan; once surfaces cross them they step back. */
    .scan-layer-labels.scan-layer-shown {
      opacity: 0.5;
    }
    .scan-layer-labels.scan-layer-under {
      opacity: 0.3;
    }
    .scan-edge {
      position: absolute;
      display: grid;
      place-items: center;
      font-size: 0.75rem;
      line-height: var(--lh-caption);
      font-weight: 500;
    }
    .scan-edge[data-edge='top'],
    .scan-edge[data-edge='bottom'] {
      inset-inline: 0;
      height: var(--scan-margin);
    }
    .scan-edge[data-edge='left'],
    .scan-edge[data-edge='right'] {
      inset-block: 0;
      width: var(--scan-margin);
    }
    .scan-edge[data-edge='top'] {
      top: 0;
    }
    .scan-edge[data-edge='bottom'] {
      bottom: 0;
    }
    .scan-edge[data-edge='left'] {
      left: 0;
    }
    .scan-edge[data-edge='right'] {
      right: 0;
    }
    .scan-key {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-4);
      min-height: var(--lh-caption);
      margin-top: var(--space-1);
    }
    .scan-key span {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }
    /* The key's lines are drawn on the planes' black, where their inks are legible in both themes. */
    .scan-key-line {
      display: inline-block;
      width: 18px;
      height: 6px;
      border-radius: 1px;
      background: linear-gradient(var(--line), var(--line)) center / 100% 2px no-repeat
        var(--scene-background);
    }
    .scan-key-line[data-surface='white'] {
      --line: var(--overlay-ink);
    }
    .scan-key-line[data-surface='pial'] {
      --line: var(--overlay-accent);
    }

    .scan-steps {
      margin: var(--space-4) 0 0;
      padding: 0;
      list-style: none;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .scan-step {
      display: grid;
      grid-template-columns: 16px minmax(0, 1fr) auto;
      align-items: center;
      column-gap: var(--space-2);
      padding: var(--space-1) 0;
      border-bottom: 1px solid var(--border-subtle);
      color: var(--text-secondary);
    }
    .scan-step[data-status='pending'] {
      color: var(--text-tertiary);
    }
    .scan-step[data-status='running'] {
      color: var(--text-primary);
      font-weight: 600;
    }
    .scan-step-mark {
      display: grid;
      place-items: center;
      width: 16px;
      height: 16px;
    }
    /* A ring for a step to come, a dot for the one running, a bar for one that did not run. */
    .scan-step:not([data-status='done']) .scan-step-mark::before {
      content: '';
      width: 6px;
      height: 6px;
      border: 1px solid currentColor;
      border-radius: 50%;
    }
    .scan-step[data-status='running'] .scan-step-mark::before {
      background: currentColor;
    }
    .scan-step[data-status='failed'] .scan-step-mark::before {
      width: 8px;
      height: 0;
      border-width: 1px 0 0;
      border-radius: 0;
    }
    .scan-step-detail {
      font-weight: 400;
      color: var(--text-secondary);
    }
    .scan-step-time {
      font-weight: 400;
      font-variant-numeric: tabular-nums;
      color: var(--text-secondary);
    }
    .scan-caution {
      margin-top: var(--space-2);
      color: var(--text-primary);
    }

    .scan-progress {
      margin-top: var(--space-4);
    }
    progress {
      appearance: none;
      display: block;
      width: 100%;
      height: 2px;
      border: 0;
      border-radius: 1px;
      overflow: hidden;
      background: var(--border-subtle);
      color: var(--text-primary);
    }
    progress::-webkit-progress-bar {
      background: var(--border-subtle);
    }
    progress::-webkit-progress-value {
      background: var(--text-primary);
      transition: width 1s linear;
    }
    progress::-moz-progress-bar {
      background: var(--text-primary);
    }
    .scan-figure {
      display: flex;
      justify-content: space-between;
      gap: var(--space-4);
      margin: var(--space-1) 0 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      color: var(--text-secondary);
    }
    .scan-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      margin-top: var(--space-4);
    }
    @media (hover: hover) and (pointer: fine) {
      .scan-button:hover {
        background: var(--surface-tonal-hover);
      }
    }
    @media (pointer: coarse) {
      .scan-button {
        min-height: 44px;
      }
    }
    @media (max-width: 520px) {
      /* A narrow sheet gives the width to the slices. */
      .scan-view {
        column-gap: var(--space-2);
        padding-inline: var(--space-1);
      }
      .scan-facts {
        grid-template-columns: minmax(0, 1fr);
        gap: 0;
      }
      .scan-facts dd {
        margin-bottom: var(--space-2);
      }
      .scan-foot {
        flex-direction: column;
        align-items: stretch;
      }
    }
  }
  @layer a11y {
    @media (prefers-contrast: more) {
      .scan-button {
        border-color: var(--border-control);
      }
    }
    @media (forced-colors: active) {
      progress {
        forced-color-adjust: none;
        background: Canvas;
        outline: 1px solid CanvasText;
        color: Highlight;
      }
      progress::-webkit-progress-bar {
        background: Canvas;
      }
      progress::-webkit-progress-value {
        forced-color-adjust: none;
        background: Highlight;
      }
      progress::-moz-progress-bar {
        forced-color-adjust: none;
        background: Highlight;
      }
    }
  }
</style>
