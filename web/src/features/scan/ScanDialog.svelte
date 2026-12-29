<!--
  The reader's own scan, from the Subject list's opener: what it takes and what stays on the device,
  the reader's FreeSurfer licence, a file to choose or drop, then the scan being processed. While it runs the dialog shows three planes
  of the reader's own scan (as read, then with mindsnap's labels, then with TopoFit's surfaces drawn
  across them), each step with its time, and one progress figure. Closing it leaves the scan running;
  the masthead's summary keeps the figure. Native modal Dialog, as the Statistics sheet.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as scanWords from '../../lib/core/i18n/areas/scan.ts';
  import { decimal, percent, withUnit } from '../../lib/core/format.ts';
  import { statisticsCopy } from '../../lib/core/panels/statistics.ts';
  import { mapFileReason } from '../../lib/core/user-map/map-file-error.ts';
  import type { DicomSeries } from '../../lib/core/user-scan/dicom.ts';
  import { MINDSNAP_CODES, isCortex, regionId } from '../../lib/core/user-scan/mindsnap.ts';
  import { ScanError, scanChunk, scanReason } from '../../lib/core/user-scan/scan-error.ts';
  import type { ScanStage } from '../../lib/core/user-scan/scan.ts';
  import {
    VIEW_EDGES,
    VIEW_PLANES,
    VIEW_SIZE,
    type ViewPlane,
  } from '../../lib/core/user-scan/view.ts';
  import { hardwareAdapter } from '../../lib/core/user-scan/webgpu.ts';
  import type { Placed, UserScanStore } from '../../lib/state/user-scan.svelte.ts';
  import type { Language } from '../../lib/types/index.ts';
  import { announce } from '../../lib/ui/announcer.svelte.ts';
  import { canvasRestores } from '../../lib/ui/canvas-restores.svelte.ts';
  import { droppedFiles } from '../../lib/ui/dropped-files.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import { iconGraphic } from '../../lib/ui/IconButton.svelte';
  import ExternalLink from '../info/ExternalLink.svelte';
  import MethodsLink from '../info/MethodsLink.svelte';

  interface Props {
    open?: boolean;
    instant?: boolean;
    lang: Language;
    scan: Pick<
      UserScanStore,
      | 'state'
      | 'read'
      | 'readSubject'
      | 'cancel'
      | 'dismiss'
      | 'prepare'
      | 'licence'
      | 'useLicence'
      | 'forgetLicence'
      | 'batch'
      | 'readBatch'
      | 'dismissBatch'
      | 'readTracts'
      | 'readNextbrain'
    >;
    /** Takes focus on close when the opener is hidden: the data summary that shows it again. */
    fallbackFocus: () => HTMLElement | null;
    /** Lists and converts DICOM series: dcm2niix, loaded when a reader first gives it files. */
    dicomTool?: DicomTool;
  }

  interface DicomTool {
    list: (
      files: File[],
      signal: AbortSignal,
      onRead: (share: number) => void,
    ) => Promise<DicomSeries[]>;
    convert: (series: DicomSeries, signal: AbortSignal) => Promise<File>;
  }
  const loadDicom = () => scanChunk(import('../../lib/core/user-scan/dicom.ts'));

  let {
    open = $bindable(false),
    instant = $bindable(false),
    lang,
    scan,
    fallbackFocus,
    dicomTool = {
      list: async (...given) => (await loadDicom()).listDicom(...given),
      convert: async (...given) => (await loadDicom()).convertDicom(...given),
    },
  }: Props = $props();

  const uid = $props.id();
  const words = $derived(lang === 'fr' ? scanWords.fr : scanWords.en);
  const copy = $derived(words.dialog);
  const current = $derived(scan.state);
  const work = $derived(current.status === 'working' ? current : null);
  // Several scans measured into one table: shown while they run, and once they have unless a scan
  // opened from the table is processed or failed.
  const batch = $derived(scan.batch?.running || current.status === 'idle' ? scan.batch : null);
  let ScanBatch = $state<typeof import('./ScanBatch.svelte').default>();
  /** The batch's view, fetched before its queue starts: a chunk not fetched starts none. */
  const loadBatchView = async () =>
    (ScanBatch ??= (await scanChunk(import('./ScanBatch.svelte'))).default);
  $effect(() => {
    if (batch && !ScanBatch) void loadBatchView();
  });

  // What mindsnap labels and Planum draws: the Desikan-Killiany cortex, and the aseg structures but
  // white matter and CSF.
  const CORTICAL = MINDSNAP_CODES.filter(isCortex).length;
  const STRUCTURES = MINDSNAP_CODES.filter((code) => !isCortex(code) && regionId(code)).length;

  // Whether TopoFit can run here, as the scan worker asks it: WebGPU with a hardware adapter.
  let device = $state<'checking' | 'fits' | 'labels'>('checking');
  $effect(() => {
    if (!open || device !== 'checking') return;
    void hardwareAdapter().then((adapter) => (device = adapter ? 'fits' : 'labels'));
  });

  // Where FreeSurfer registers its users and emails each a license.txt.
  const FREESURFER_REGISTRATION = 'https://surfer.nmr.mgh.harvard.edu/registration.html';
  let licenceInput = $state<HTMLInputElement>();
  let licenceRow = $state<HTMLElement>();
  // The row's command changes with the licence, so focus follows to the one now shown.
  const focusLicence = () => tick().then(() => licenceRow?.querySelector('button')?.focus());
  async function useLicence(file: File | undefined) {
    if (!file) return;
    await scan.useLicence(file);
    await focusLicence();
  }
  function forgetLicence() {
    scan.forgetLicence();
    void focusLicence();
  }

  // Whether the surfaces, and the atlases read through them, open for this reader, or what they need.
  const surfaces = $derived(
    device === 'checking' || scan.licence === 'checking'
      ? 'checking'
      : device === 'labels'
        ? 'webgpu'
        : scan.licence === 'loaded'
          ? 'ready'
          : 'licence',
  );

  let input = $state<HTMLInputElement>();
  let addedInput = $state<HTMLInputElement>();
  let folderInput = $state<HTMLInputElement>();
  let title = $state<HTMLElement>();
  let dropping = $state(false);
  // One file of these names is a volume; anything else, or several files, is read as DICOM. A .hdr
  // is read so that its refusal names a NIfTI or Analyze pair.
  const VOLUME = /\.(nii|gz|mgz|mgh|hdr)$/i;
  // What a folder holds beside its one volume: BIDS sidecars, the file manager's hidden files and a
  // pair's .img.
  const BESIDE = /^\.|\.(json|tsv|bval|bvec|img)$/i;
  /** DICOM files on their way to a volume: being listed, waiting for the reader's series, converted. */
  type Dicom =
    | { status: 'listing'; files: number }
    | { status: 'choosing'; series: DicomSeries[]; name: string }
    | { status: 'converting'; series: DicomSeries };
  let dicom = $state.raw<Dicom | null>(null);
  let chosen = $state('');
  /** The share of the files listed so far, 0 to 1: it moves as each folder of several is read. */
  let listed = $state(0);
  /** A folder being added to the open scan: what it adds, its name and the share done, 0 to 1. */
  let placing = $state.raw<{ adds: Placed; name: string; share: number } | null>(null);
  /** What could not be read before it reached the scan: its name and why. */
  let failed = $state.raw<{ name: string; error: unknown } | null>(null);
  let converting: AbortController | null = null;
  // Each choice or drop counts; a dropped folder walked after a later one, or after closing, is let go.
  let given = 0;
  const busy = () => scan.state.status === 'working' || converting !== null;
  /** The open scan is still processed (its lobules, its registration): it takes a folder. */
  const takesFolder = $derived(work !== null && work.opened && !work.subject);

  async function run(name: string, work: (signal: AbortSignal) => Promise<void>) {
    const controller = (converting = new AbortController());
    listed = 0;
    try {
      await work(controller.signal);
    } catch (error) {
      dicom = null;
      if (controller.signal.aborted) return;
      console.error(error);
      failed = { name, error };
    } finally {
      if (converting === controller) converting = null;
    }
  }
  async function convertSeries(series: DicomSeries, signal: AbortSignal) {
    dicom = { status: 'converting', series };
    const file = await dicomTool.convert(series, signal);
    if (signal.aborted) return;
    dicom = null;
    void scan.read(file);
  }
  /**
   * One volume file is read as it is, alone or beside its sidecars, and a FreeSurfer subject's folder
   * from its own files, as is an archive Planum saved, zipped or not. A SUBJECTS_DIR's subjects are
   * measured into one table (batch.ts). Files that hold no subject and exactly one volume, unpacked
   * from a ZIP or not, are read as that volume, whatever else they hold; two or more are refused.
   * DICOM files without a volume are listed. Only a lone series identified as T1w opens directly.
   * A TractSeg or NextBrain output folder, zipped or not, adds its tracts or labels to the open scan;
   * while that scan is processed, it is all the dialog takes.
   */
  function take(files: File[], name: string) {
    given++;
    if (!files.length || converting !== null) return;
    const working = scan.state.status === 'working';
    if (working && !takesFolder) return;
    failed = null;
    dicom = null;
    scan.dismissBatch();
    const volumes = files.filter(({ name }) => VOLUME.test(name));
    if (
      !working &&
      volumes.length === 1 &&
      // A lone mri/orig.mgz in a subject folder still needs the reconstruction checks.
      volumes[0]!.name !== 'orig.mgz' &&
      files.every((file) => file === volumes[0] || BESIDE.test(file.name))
    )
      return void scan.read(volumes[0]!);
    scan.dismiss();
    void run(name, async (signal) => {
      const [{ batchScans, loneVolume }, { subjectFolders, unpacked }, { tractFolder }, nextbrain] =
        await scanChunk(
          Promise.all([
            import('../../lib/core/user-scan/batch.ts'),
            import('../../lib/core/user-scan/subject.ts'),
            import('../../lib/core/user-scan/tracts/folder.ts'),
            import('../../lib/core/user-scan/nextbrain/folder.ts'),
          ]),
        );
      const found = await unpacked(files);
      if (signal.aborted) return;
      // A TractSeg or NextBrain output folder holds several volumes and is no scan: it adds to the
      // open one. A subject folder that holds one is the subject, unless the open scan is still
      // processed.
      if (scan.state.status === 'working' || !subjectFolders(found).length) {
        const tracts = tractFolder(found);
        const labels = nextbrain.nextbrainFolder(found);
        if (tracts && labels) throw new ScanError('nextbrainAmbiguous');
        if (tracts) {
          return add('tracts', name, (told) => scan.readTracts(tracts, name, told, signal));
        }
        if (labels) {
          return add('nextbrain', name, (told) => scan.readNextbrain(labels, told, signal));
        }
      }
      // The open scan may have ended its processing while the files were unpacked.
      if (scan.state.status === 'working') throw new ScanError('tractOnly');
      const scans = batchScans(found);
      if (scans.length > 1) {
        await loadBatchView();
        if (signal.aborted) return;
        return void scan.readBatch(scans, name);
      }
      if (scans[0]) return void scan.readSubject(scans[0].subject);
      const volume = loneVolume(found);
      if (volume) return void scan.read(volume);
      dicom = { status: 'listing', files: found.length };
      const series = await dicomTool.list(found, signal, (share) => (listed = share));
      if (signal.aborted) return;
      const candidates = series.filter(({ t1w }) => t1w);
      if (series.length === 1 && candidates.length === 1)
        return convertSeries(candidates[0]!, signal);
      // A localizer is often first. Only preselect a unique T1w candidate.
      chosen = candidates.length === 1 ? candidates[0]!.id : '';
      dicom = { status: 'choosing', series, name };
      await tick();
      if (!signal.aborted)
        seriesList?.querySelector<HTMLInputElement>(chosen ? 'input:checked' : 'input')?.focus();
    });
  }
  /** Adds a folder to the open scan, which opens again with it. */
  async function add(
    adds: Placed,
    name: string,
    read: (onProgress: (share: number) => void) => Promise<void>,
  ) {
    const told = (share: number) => (placing = { adds, name, share });
    told(0);
    try {
      await read(told);
    } finally {
      placing = null;
    }
  }
  let seriesList = $state<HTMLElement>();
  function openChosen() {
    if (dicom?.status !== 'choosing' || !chosen || converting) return;
    const { series, name } = dicom;
    const picked = series.find(({ id }) => id === chosen)!;
    void run(name, (signal) => convertSeries(picked, signal));
  }
  function leaveBatch() {
    scan.dismissBatch();
    void tick().then(() => title?.focus());
  }
  function leaveDicom() {
    converting?.abort();
    converting = null;
    dicom = null;
  }
  /** What a failure names: the folder, the one file, or how many files. */
  const named = (files: readonly File[], folder?: string) =>
    folder || (files.length === 1 ? files[0]!.name : copy.dicom.files(files.length));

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
    if (busy() && !(takesFolder && converting === null)) {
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
    const { files, items } = event.dataTransfer!;
    // Entries stay readable once the handler has returned; the items do not.
    const entries = Array.from(items).flatMap((item) => item.webkitGetAsEntry?.() ?? []);
    const folder = entries.find((entry) => entry.isDirectory)?.name;
    const dropped = Array.from(files);
    if (folder === undefined) return take(dropped, named(dropped));
    const drop = ++given;
    droppedFiles(entries).then(
      (found) => void (drop === given && take(found, folder)),
      (error: unknown) => void (drop === given && (failed = { name: folder, error })),
    );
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
    if (open && !wasOpen) void scan.prepare();
    if (wasOpen && !open) {
      given++;
      scan.dismiss();
      leaveDicom();
      failed = null;
    }
    wasOpen = open;
  });

  /** Why the scan failed: segmentation's own reasons, or the file's as the overlay words them. */
  const reasonIn = (error: unknown, language: Language) =>
    error instanceof ScanError
      ? scanReason((language === 'fr' ? scanWords.fr : scanWords.en).reasons, error)
      : mapFileReason(t(language, 'overlay'), t(language, 'errors'), error);
  const reason = (error: unknown) => reasonIn(error, lang);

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
    // The lobules run once the scan is open, beside the registration where it runs: their own state.
    const { lobules } = work;
    const lobuleStatus: StepState = !lobules
      ? 'pending'
      : lobules.refused
        ? 'failed'
        : lobules.seconds === undefined
          ? 'running'
          : 'done';
    return work.stages.map((stage, index) => {
      const failed = stage === 'fitting' && work.fitFailed;
      const status: StepState =
        stage === 'lobules'
          ? lobuleStatus
          : failed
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
        name: work.subject && stage === 'reading' ? copy.readSubject : copy.steps[stage],
        detail: status === 'running' && side ? copy.side[side] : null,
        time:
          status === 'failed'
            ? copy.fitFailed
            : status === 'done'
              ? seconds(stage === 'lobules' ? lobules!.seconds! : (work.took[stage] ?? 0))
              : status === 'running'
                ? seconds(
                    stage === 'lobules'
                      ? (performance.now() - lobules!.started) / 1000
                      : work.stageSeconds,
                  )
                : '',
      };
    });
  });
  const note = $derived(
    !work
      ? null
      : work.fitFailed
        ? copy.fitFailedNote
        : work.subject
          ? null
          : !work.licensed
            ? copy.noLicence
            : work.input && !work.stages.includes('fitting')
              ? copy.noWebGpu
              : null,
  );

  const lobulesNote = $derived(
    work?.lobules?.refused ? words.lobulesRefused[work.lobules.refused] : null,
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
  // Surfaces are drawn at three times the planes' resolution, so a line stays fine when the plane is enlarged.
  const LINE_SCALE = 3;

  function paint(
    layer: 't1' | 'labels',
    planes: Record<ViewPlane, Uint8Array | Uint8ClampedArray>,
  ) {
    for (const plane of VIEW_PLANES) {
      const canvas = canvases[plane][layer];
      const context = canvas?.getContext('2d');
      if (!canvas || !context) continue;
      void canvasRestores(canvas);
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
      void canvasRestores(canvas);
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
      {batch ? (batch.running ? copy.measuring : copy.measured) : work ? copy.working : copy.title}
    </h2>
  {/snippet}

  {#if batch}
    {#if ScanBatch}
      <ScanBatch
        {lang}
        {batch}
        reason={reasonIn}
        onCancel={cancel}
        onOpen={(one) => void scan.readSubject(one.subject)}
        onBack={leaveBatch}
      />
    {/if}
  {:else if work}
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
      <p class="scan-key">
        {#if labels}
          <span>{work.subject ? copy.key.subjectLabels : copy.key.labels}</span>
        {:else if t1}
          <span>{copy.key.scan}</span>
        {/if}
        {#if fitted}
          <span><i class="scan-key-line" data-surface="white"></i>{copy.key.white}</span>
          <span><i class="scan-key-line" data-surface="pial"></i>{copy.key.pial}</span>
        {/if}
      </p>
    </div>

    <div class="scan-progress">
      <progress id="{uid}-progress" aria-label={copy.progress} value={work.share} max="1"
      ></progress>
      <p class="scan-figure">
        <span class="scan-percent">{percent(work.share, lang)}</span>
        <span>{copy.elapsed(clock(work.elapsed))}</span>
      </p>
    </div>
    <!-- The stage is announced as it changes; the figures, which tick every second, are not. -->
    <p class="visually-hidden" role="status">{stageSaid}</p>

    <ol class="scan-steps">
      {#each steps as step (step.stage)}
        <li
          class="scan-step"
          data-status={step.status}
          aria-current={step.status === 'running' ? 'step' : undefined}
        >
          <span class="scan-mark" data-mark={step.status} aria-hidden="true">
            {#if step.status === 'done'}{@render iconGraphic('check')}{/if}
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
    {#if note}<p class="scan-notice scan-caution">{note}</p>{/if}
    {#if lobulesNote}<p class="scan-notice scan-caution">{lobulesNote}</p>{/if}

    <div class="scan-foot">
      <p class="scan-note">
        {work.opened
          ? work.subject
            ? copy.continuesMeasures
            : work.stages.includes('registering')
              ? copy.continuesOpen
              : copy.continuesLobules
          : copy.continues}
      </p>
      <!-- An open folder's files are whole only once measured, in a few seconds. -->
      {#if !(work.opened && work.subject)}
        <button type="button" class="scan-button" onclick={cancel}>{words.cancel}</button>
      {/if}
    </div>
    {#if takesFolder}
      {#if failed}
        <p class="scan-notice scan-error" role="alert">
          <strong>{copy.failed(failed.name)}</strong>
          {reason(failed.error)}
        </p>
      {/if}
      <div class="scan-foot">
        {#if placing}
          <p class="scan-note">
            <span role="status">{copy.adding[placing.adds](placing.name)}</span>
            {#if placing.share > 0}
              <span class="scan-percent" aria-hidden="true">{percent(placing.share, lang)}</span>
            {/if}
          </p>
          <button type="button" class="scan-button" onclick={leaveDicom}>{copy.adding.stop}</button>
        {:else}
          <p class="scan-note" id="{uid}-folder">{copy.adding.adds}</p>
          <button
            type="button"
            class="scan-button"
            aria-describedby="{uid}-folder"
            onclick={() => addedInput?.click()}
          >
            {copy.adding.choose}
          </button>
        {/if}
      </div>
      <input
        bind:this={addedInput}
        class="visually-hidden"
        type="file"
        webkitdirectory
        tabindex="-1"
        aria-hidden="true"
        onchange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          take(files, named(files, files[0]?.webkitRelativePath.split('/')[0]));
        }}
      />
    {/if}
  {:else}
    {#if failed ?? (current.status === 'error' ? current : null)}
      {@const { name, error } = failed ?? (current as { name: string; error: unknown })}
      <p class="scan-notice scan-error" role="alert">
        <strong>{copy.failed(name)}</strong>
        {reason(error)}
      </p>
    {/if}
    <input
      bind:this={input}
      class="visually-hidden"
      type="file"
      accept=".nii,.nii.gz,.gz,.mgz,.mgh,.zip,.dcm,.ima,application/dicom"
      multiple
      tabindex="-1"
      aria-hidden="true"
      onchange={(event) => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = '';
        take(files, named(files));
      }}
    />
    <input
      bind:this={folderInput}
      class="visually-hidden"
      type="file"
      webkitdirectory
      tabindex="-1"
      aria-hidden="true"
      onchange={(event) => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = '';
        take(files, named(files, files[0]?.webkitRelativePath.split('/')[0]));
      }}
    />
    <input
      bind:this={licenceInput}
      class="visually-hidden"
      type="file"
      accept=".txt,.license,text/plain"
      tabindex="-1"
      aria-hidden="true"
      onchange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        void useLicence(file);
      }}
    />
    {#if dicom?.status === 'choosing'}
      <!-- An unconfirmed series or a choice of several: the reader identifies the T1. -->
      <fieldset class="scan-series">
        <legend class="scan-heading">{copy.dicom.choose}</legend>
        <p class="scan-note">{copy.dicom.check}</p>
        <div class="scan-series-list" bind:this={seriesList}>
          {#each dicom.series as series (series.id)}
            <label class="scan-series-row">
              <!-- Not bind:group, whose runtime would join the first visit's entry. -->
              <input
                type="radio"
                name="{uid}-series"
                value={series.id}
                checked={chosen === series.id}
                onchange={() => (chosen = series.id)}
              />
              <span class="scan-series-name">{series.number} · {series.description}</span>
              <span class="scan-series-meta">
                {copy.dicom.meta(series.images, series.columns, series.rows)}
              </span>
            </label>
          {/each}
        </div>
      </fieldset>
      <div class="scan-foot">
        <button type="button" class="scan-button" onclick={leaveDicom}>{copy.dicom.back}</button>
        <button
          type="button"
          class="scan-button scan-button-primary"
          disabled={!chosen}
          onclick={openChosen}
        >
          {copy.dicom.open}
        </button>
      </div>
    {:else if placing}
      <div class="scan-drop">
        <p class="scan-drop-line">
          <span role="status">{copy.adding[placing.adds](placing.name)}</span>
          {#if placing.share > 0}
            <span class="scan-percent" aria-hidden="true">{percent(placing.share, lang)}</span>
          {/if}
          <button type="button" class="scan-button" onclick={leaveDicom}>{copy.dicom.stop}</button>
        </p>
      </div>
    {:else if dicom}
      <div class="scan-drop">
        <p class="scan-drop-line">
          <span role="status">
            {dicom.status === 'listing'
              ? copy.dicom.listing(dicom.files)
              : copy.dicom.converting(`${dicom.series.number} · ${dicom.series.description}`)}
          </span>
          {#if dicom.status === 'listing' && listed > 0}
            <span class="scan-percent" aria-hidden="true">{percent(listed, lang)}</span>
          {/if}
          <button type="button" class="scan-button" onclick={leaveDicom}>{copy.dicom.stop}</button>
        </p>
      </div>
    {:else}
      <div class="scan-drop" data-dropping={dropping ? '' : undefined}>
        <p class="scan-drop-line">{dropping ? copy.dropping : copy.drop}</p>
        <div class="scan-choices">
          <button
            type="button"
            class="scan-button scan-button-primary"
            aria-describedby="{uid}-inputs"
            onclick={() => input?.click()}
          >
            {copy.choose}
          </button>
          <button
            type="button"
            class="scan-button"
            aria-describedby="{uid}-inputs"
            onclick={() => folderInput?.click()}
          >
            {copy.chooseFolder}
          </button>
        </div>
        <p class="scan-accepts" id="{uid}-inputs">{copy.inputs}</p>
      </div>
    {/if}

    <ul class="scan-opens" aria-label={copy.result}>
      <li class="scan-part">
        <span class="scan-mark" data-mark="done" aria-hidden="true">
          {@render iconGraphic('check')}
        </span>
        <span class="scan-part-name">{copy.labels.name}</span>
        <span class="scan-part-status">{copy.opens.included}</span>
      </li>
      <li class="scan-part">
        <span
          class="scan-mark"
          data-mark={surfaces === 'ready' ? 'done' : 'pending'}
          aria-hidden="true"
        >
          {#if surfaces === 'ready'}{@render iconGraphic('check')}{/if}
        </span>
        <span class="scan-part-name">{copy.surfaces.name}</span>
        <span class="scan-part-status">{copy.opens[surfaces]}</span>
        {#if device === 'labels'}
          <p class="scan-need">{copy.deviceBody.labels}</p>
        {/if}
        <div bind:this={licenceRow} class="scan-need scan-licence">
          <span
            role="status"
            class:scan-licence-refused={scan.licence === 'refused' || scan.licence === 'unchecked'}
          >
            {copy.licence[scan.licence]}
          </span>
          {#if scan.licence === 'loaded'}
            <button type="button" class="scan-button scan-button-quiet" onclick={forgetLicence}>
              {copy.licence.remove}
            </button>
          {:else if scan.licence !== 'checking'}
            <button type="button" class="scan-button" onclick={() => licenceInput?.click()}>
              {copy.licence.choose}
            </button>
            <ExternalLink href={FREESURFER_REGISTRATION} {lang} hreflang="en">
              {copy.licence.register}
            </ExternalLink>
          {/if}
        </div>
      </li>
    </ul>

    <Disclosure summary={copy.more}>
      <dl class="scan-facts">
        <dt>{copy.filesTitle}</dt>
        <dd>{copy.accepts}</dd>
        <dt>{copy.foldersTitle}</dt>
        <dd>{copy.folders}</dd>
        <dt>{copy.t1}</dt>
        <dd>{copy.t1Body}</dd>
        <dt>{copy.subject}</dt>
        <dd>{copy.subjectBody}</dd>
        <dt>{copy.labels.name}</dt>
        <dd>{copy.labels.body(CORTICAL, STRUCTURES)}</dd>
        <dt>{copy.surfaces.name}</dt>
        <dd>{copy.surfaces.body} {copy.timeBody}</dd>
      </dl>
    </Disclosure>

    <p class="scan-methods">
      <span><strong>{copy.privacy}</strong> {copy.privacyBody} {copy.limitsBody}</span>
      <MethodsLink page="scan" {lang} />
    </p>
  {/if}
</Dialog>

<style>
  @layer features {
    .scan-title {
      margin: 0;
    }
    .scan-file,
    .scan-note,
    .scan-accepts {
      margin: 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .scan-choices {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-2);
    }
    .scan-accepts {
      max-width: 56ch;
      text-wrap: balance;
      overflow-wrap: anywhere;
    }
    .scan-file {
      margin-block: var(--space-2);
      overflow-wrap: anywhere;
      font-variant-numeric: tabular-nums;
    }

    /* The chooser: a ruled area that takes a dropped file, with the one primary command inside it. */
    .scan-drop {
      display: grid;
      justify-items: center;
      gap: var(--space-3);
      margin-top: var(--space-2);
      padding: var(--space-4);
      border: 1px dashed var(--border-control);
      border-radius: var(--radius-panel);
      background: var(--surface-navigation);
      text-align: center;
      transition:
        border-color var(--ui-transition) var(--ease-ui),
        background-color var(--ui-transition) var(--ease-ui);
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
      gap: var(--space-2) var(--space-3);
      margin: 0;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      font-weight: 500;
      overflow-wrap: anywhere;
    }
    /* The series of a DICOM folder: one row each, the list scrolling past a dozen. */
    .scan-series {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .scan-series .scan-heading {
      margin-top: 0;
      padding: 0;
    }
    .scan-series-list {
      margin-top: var(--space-3);
      max-height: 17rem;
      overflow-y: auto;
      border-block: 1px solid var(--border-subtle);
    }
    .scan-series-row {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--space-3);
      min-height: var(--control-height);
      padding: var(--space-1) var(--space-2);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      cursor: pointer;
    }
    .scan-series-row + .scan-series-row {
      border-top: 1px solid var(--border-subtle);
    }
    .scan-series-row:has(:checked) {
      background: var(--accent-wash);
    }
    .scan-series-row input {
      margin: 0;
      accent-color: var(--accent);
    }
    .scan-series-name {
      overflow-wrap: anywhere;
    }
    .scan-series-meta {
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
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
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        transform var(--press-transition) var(--ease-ui);
    }
    .scan-button-primary {
      padding-inline: var(--space-4);
      background: var(--primary-fill);
      color: var(--primary-ink);
    }
    .scan-button:disabled {
      background: var(--surface-tonal);
      color: var(--text-secondary);
      cursor: default;
    }
    .scan-button:enabled:active {
      transform: scale(var(--press-scale, 0.97));
    }

    /* What is said about the scan: a file that could not be opened, a cortex meshed from the labels. */
    .scan-notice {
      margin: 0;
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control);
      background: var(--surface-navigation);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .scan-error {
      margin-bottom: var(--space-3);
    }
    .scan-error strong {
      display: block;
      font-weight: 600;
      color: var(--danger);
      overflow-wrap: anywhere;
    }
    .scan-caution {
      margin-top: var(--space-3);
    }

    /* What opens: each part of a scan on a ruled row, marked and worded as the steps are. */
    .scan-heading {
      margin: var(--space-5) 0 var(--space-2);
      font-size: var(--text-ui);
      font-weight: 600;
      line-height: var(--lh-ui);
    }
    .scan-opens {
      margin: var(--space-4) 0 var(--space-2);
      padding: 0;
      list-style: none;
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .scan-part {
      display: grid;
      grid-template-columns: 16px minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--space-1) var(--space-2);
      padding: var(--space-2) 0;
    }
    .scan-part + .scan-part {
      border-top: 1px solid var(--border-subtle);
    }
    .scan-part-name {
      font-weight: 500;
    }
    .scan-part-status,
    .scan-need {
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    /* What the second part needs, with the command that provides it. */
    .scan-need {
      grid-column: 2 / -1;
      margin: 0;
    }
    .scan-licence {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
    }
    .scan-licence-refused {
      color: var(--danger);
    }
    .scan-button-quiet {
      min-height: 0;
      padding: 0;
      background: none;
      color: var(--text-secondary);
      font-weight: 400;
      text-decoration: underline;
      text-underline-offset: 2px;
    }

    .scan-facts {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      gap: var(--space-2) var(--space-4);
      margin: var(--space-1) 0 var(--space-2);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .scan-facts dt {
      font-weight: 500;
      color: var(--text-primary);
    }
    .scan-facts dd {
      margin: 0;
      text-wrap: pretty;
    }
    .scan-methods {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: var(--space-1) var(--space-4);
      margin: var(--space-3) 0 0;
      padding-top: var(--space-3);
      border-top: 1px solid var(--border-subtle);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
    }
    .scan-methods strong {
      font-weight: 500;
      color: var(--text-primary);
    }

    /* The planes sit on true black, as a workstation shows slices, in both themes. */
    .scan-view {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      /* Apart, so that one plane's edge letter is not read with its neighbour's. */
      column-gap: var(--space-4);
      padding: var(--space-1) var(--space-2) var(--space-2);
      border-radius: var(--radius-panel);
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
    /* The key belongs to the planes: under them, on their black, ruled off from the slices. */
    .scan-key {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-1) var(--space-4);
      min-height: var(--lh-caption);
      margin: var(--space-2) 0 0;
      padding-top: var(--space-2);
      border-top: 1px solid var(--overlay-border);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .scan-key span {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }
    .scan-key-line {
      display: inline-block;
      width: 18px;
      height: 2px;
      border-radius: 1px;
      background: var(--line);
    }
    .scan-key-line[data-surface='white'] {
      --line: var(--overlay-ink);
    }
    .scan-key-line[data-surface='pial'] {
      --line: var(--overlay-accent);
    }

    /* One figure for the whole scan, then the steps it counts. */
    .scan-progress {
      margin-top: var(--space-4);
    }
    progress {
      appearance: none;
      display: block;
      width: 100%;
      height: 4px;
      border: 0;
      border-radius: 2px;
      overflow: hidden;
      background: var(--border-subtle);
      color: var(--text-primary);
    }
    progress::-webkit-progress-bar {
      background: var(--border-subtle);
    }
    progress::-webkit-progress-value {
      border-radius: 2px;
      background: var(--text-primary);
      transition: width 1s linear;
    }
    progress::-moz-progress-bar {
      border-radius: 2px;
      background: var(--text-primary);
    }
    .scan-figure {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-4);
      margin: var(--space-2) 0 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
      color: var(--text-secondary);
    }
    .scan-percent {
      font-size: var(--text-ui);
      font-weight: 600;
      line-height: var(--lh-ui);
      color: var(--text-primary);
    }

    .scan-steps {
      margin: var(--space-3) 0 0;
      padding: 0;
      list-style: none;
      border-top: 1px solid var(--border-subtle);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .scan-step {
      display: grid;
      grid-template-columns: 16px minmax(0, 1fr) auto;
      align-items: center;
      column-gap: var(--space-2);
      padding: var(--space-2) 0;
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
    /* A check for what is done or opens, a ring for what is to come or does not, a dot for the step running, a bar for one that did not run. */
    .scan-mark {
      display: grid;
      place-items: center;
      width: 16px;
      height: 16px;
    }
    .scan-mark:not([data-mark='done'])::before {
      content: '';
      width: 6px;
      height: 6px;
      border: 1px solid currentColor;
      border-radius: 50%;
    }
    .scan-part .scan-mark[data-mark='pending'] {
      color: var(--text-tertiary);
    }
    .scan-mark[data-mark='running']::before {
      background: currentColor;
    }
    .scan-mark[data-mark='failed']::before {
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

    .scan-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      margin-top: var(--space-4);
    }
    @media (hover: hover) and (pointer: fine) {
      .scan-button:enabled:hover {
        background: var(--surface-tonal-hover);
      }
      .scan-button-quiet:enabled:hover {
        background: none;
        color: var(--text-primary);
      }
      .scan-button-primary:enabled:hover {
        background: var(--primary-fill-hover);
      }
    }
    @media (pointer: coarse) {
      .scan-button {
        min-height: 44px;
      }
    }
    @media (max-width: 520px) {
      .scan-series-row {
        grid-template-columns: auto minmax(0, 1fr);
        row-gap: 0;
      }
      .scan-series-meta {
        grid-column: 2;
        white-space: normal;
      }
      /* A narrow sheet gives the width to the slices. */
      .scan-view {
        column-gap: var(--space-2);
        padding-inline: var(--space-1);
      }
      /* A part's state goes under its name, and what it needs under each label. */
      .scan-part {
        grid-template-columns: 16px minmax(0, 1fr);
      }
      .scan-part-status {
        grid-column: 2;
      }
      .scan-facts {
        grid-template-columns: minmax(0, 1fr);
        row-gap: 0;
      }
      .scan-facts dd {
        margin-bottom: var(--space-2);
      }
      .scan-facts dd:last-child {
        margin-bottom: 0;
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
