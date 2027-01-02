<!--
  The Linked MRI: the three
  source-grid planes through the shared crosshair, a window and level, and the segmentation overlay.
  Opened by the section bar's Linked MRI button, `M` and the region inspector through `openLinkedMri`
  (lesson.ts, which loads the scan), or by a lesson; StageRegion mounts it.
  - on a desktop it is a region docked beside the live stage, with no focus trap;
  - on a phone, over the full-screen stage, or where docking would leave the stage under 360 px, it
    is the modal Dialog. A phone or a narrow dock shows one plane at a time, chosen by a radio
    group; each plane is a named section whose heading stays for assistive technology;
  - the pictures are `canvas role=img`, not focusable and without key handlers; the plane's slider is
    the keyboard route. The crosshair, letters and an axial
    or coronal panel's convention are marked over the slice, and drawn into the bitmap only when it is
    saved;
  - the readout is said through the region's one live region after the crosshair has rested;
    Save PNG is named by its plane and confirmed; the wheel leaves Ctrl and Meta to the browser's zoom.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { on } from 'svelte/events';
  import { MediaQuery, createSubscriber } from 'svelte/reactivity';
  import {
    AGREEMENT_CATEGORIES,
    AGREEMENT_COLORS,
  } from '../../lib/core/catalog/segmentation-agreement.ts';
  import { readoutOf } from '../../lib/core/coordinates/readout.ts';
  import { decimal, formatRas, millimetres, percent } from '../../lib/core/format.ts';
  import { t } from '../../lib/core/i18n/index.ts';
  import * as agreementWords from '../../lib/core/i18n/areas/agreement.ts';
  import * as serialCopy from '../../lib/core/i18n/areas/serial.ts';
  import { mapNumber } from '../../lib/core/user-map/display.ts';
  import type { EngineSync } from '../../lib/state/engine-sync.svelte.ts';
  import type { MapLayer } from '../../lib/state/user-map.svelte.ts';
  import type {
    EngineModel,
    EngineSections,
    EngineTracts,
    MprPlane,
    PlaneFrame,
    PlaneOutlines,
    Vec3,
  } from '../../lib/engine/api.ts';
  import { PHONE_QUERY } from '../../lib/types/index.ts';
  import type { Language, ManifestAnatomy } from '../../lib/types/index.ts';
  import ChoiceGroup from '../../lib/ui/ChoiceGroup.svelte';
  import { REPEAT_GAP_MS } from '../../lib/ui/announcer.svelte.ts';
  import { canvasRestores } from '../../lib/ui/canvas-restores.svelte.ts';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import { captureInvoker } from '../../lib/ui/focus.ts';
  import IconButton from '../../lib/ui/IconButton.svelte';
  import RangeField from '../../lib/ui/RangeField.svelte';
  import StatusLine from '../../lib/ui/StatusLine.svelte';
  import Switch from '../../lib/ui/Switch.svelte';
  import type { MprDialogController } from './mpr-dialog.svelte.ts';
  import { DOCK_MIN, STAGE_MIN, hasMriDockRoom } from './mpr-layout.ts';
  import MprSeries from './MprSeries.svelte';
  import {
    AXES,
    COORDINATE_LIMIT,
    CROSSHAIR_INK,
    CROSSHAIR_RING,
    NORMALS,
    PLANES,
    annotatedCopy,
    drawOutlines,
    edgeLetter,
  } from './mpr-draw.ts';
  import type { Crop, OutlineInks } from './mpr-draw.ts';
  import { createPlaneCache } from './mpr-plane-cache.ts';
  import { SERIES_COUNT, onCrop, pointOnCrop, scanCrop } from './mpr-series.ts';
  import {
    canvasName,
    mprCopy,
    planeName,
    seenFrom,
    sideConvention,
    pngFileName,
    positionLabel,
    readoutText,
    saveSuffix,
    savedAnnouncement,
    mriCopy,
  } from './mpr-words.ts';

  interface Props {
    mpr: MprDialogController;
    exactPlane?: MprPlane | null;
    engine: {
      model: Pick<EngineModel, 'manifest'>;
      sections: Pick<
        EngineSections,
        'display' | 'sample' | 'mprFrame' | 'slice' | 'pixels' | 'labelBox' | 'loadOutlines'
      >;
      tracts: Pick<EngineTracts, 'onPlane' | 'onPlanes' | 'loadFa' | 'hasFa'>;
    };
    /** The sections' display snapshot, replaced on every engine `change` (engine-sync). */
    engineState: Pick<EngineSync, 'model' | 'sections'>;
    lang: Language;
    anatomy: Pick<ManifestAnatomy, 'id' | 'subject' | 'individual'>;
    /** The structure whose segmentation agreement the planes show; null when none is. */
    agreementName: string | null;
    /** A region's name in the reader's language, for the readout. */
    regionName: (id: string) => string;
    /** Takes focus on close when the opener is gone. */
    fallbackFocus?: () => HTMLElement | null;
    /**
     * The reader's own maps while the stage draws them, the one on top first: what the readout calls
     * each, and a key that changes whenever how they are drawn does, so the planes are drawn again.
     */
    maps?: {
      key: string;
      drawn: readonly Pick<MapLayer, 'slot' | 'title' | 'statistic' | 'settings'>[];
    } | null;
    /**
     * Present while the tracts are this brain's own: a key that changes whenever what the stage draws
     * of them does. The planes then draw them, and offer FA.
     */
    tracts?: { key: string } | null;
  }

  let {
    mpr,
    exactPlane = null,
    engine,
    engineState,
    lang,
    anatomy,
    agreementName,
    regionName,
    fallbackFocus,
    maps = null,
    tracts = null,
  }: Props = $props();

  /**
   * The planes as they are laid out, as SPM and NiiVue lay theirs: the coronal and sagittal share
   * their height, the coronal and axial their width.
   */
  const LAID_OUT = ['coronal', 'sagittal', 'axial'] as const satisfies readonly MprPlane[];
  /** The readout waits for the crosshair to rest, so a drag or a held key is not said per step. */
  const READOUT_QUIET_MS = 250;
  const EDGES = ['top', 'right', 'bottom', 'left'] as const;

  const uid = $props.id();
  // Every position shown is in the reader's millimetres; the crosshair is in surface RAS.
  const shown = $derived(readoutOf(engine.model.manifest.coordinate_spaces));
  const copy = $derived(mprCopy(lang, shown.mni));
  const serial = $derived(lang === 'fr' ? serialCopy.fr : serialCopy.en);
  const agreementCopy = $derived(lang === 'fr' ? agreementWords.fr : agreementWords.en);
  const phone = new MediaQuery(PHONE_QUERY);
  const fullscreenChange = createSubscriber((update) => on(document, 'fullscreenchange', update));
  const resized = createSubscriber((update) => on(window, 'resize', update));
  // Two 200 px slices need space for the gap and the dock's two insets.
  const MULTI_PLANE_DOCK_MIN = 448;
  let dockWidth = $state(0);
  /**
   * Beside the rail, the dock at its narrowest would leave the stage less than its minimum, as a window
   * just wider than a phone's does (820 px leaves 260 px and wraps the stage's tools; 2026-11-20
   * review): the MRI opens as the phone's modal does instead.
   */
  const cramped = $derived.by(() => {
    resized();
    // Measured again as the MRI opens or closes: the rail may not be in the document when this first runs.
    void mpr.open;
    // A phone's width is the phone query's, whose change comes after the resize: it decides alone, so
    // the focus handed between its layouts moves once.
    if (matchMedia(PHONE_QUERY).matches) return false;
    return !hasMriDockRoom();
  });
  // Only the stage goes full screen, so a docked sibling would not be drawn; the modal's top layer is.
  const modal = $derived.by(() => {
    fullscreenChange();
    return phone.current || cramped || document.fullscreenElement !== null;
  });
  const singlePlane = $derived(
    modal ? phone.current : dockWidth > 0 && dockWidth < MULTI_PLANE_DOCK_MIN,
  );
  // The dock's header holds the layout choice where it has room for it.
  const headed = $derived(!modal && !singlePlane);
  // The region's one live region: the phone's modal makes the page's announcer inert.
  let said = $state('');
  let quiet: ReturnType<typeof setTimeout> | undefined;

  // FA is the reader's to show, downloaded the first time its opacity leaves zero.
  let faOpacity = $state(0);
  let fa = $state.raw<((point: Vec3) => number) | null>(null);
  let faFailed = $state(false);
  const faShown = $derived(tracts !== null && fa !== null && faOpacity > 0);
  function setFaOpacity(value: number) {
    faOpacity = value;
    if (value === 0 || fa) return;
    faFailed = false;
    engine.tracts.loadFa().then(
      (loaded) => (fa = loaded),
      (error: unknown) => {
        console.error(error);
        faFailed = true;
        faOpacity = 0;
      },
    );
  }

  // The white and pial surfaces where they cross each plane. A cortex meshed from a scan's labels has
  // no white surface to outline. A reader's own scan shows them at first, to check its fit.
  const cortex = $derived(engine.model.manifest.scan_statistics?.cortex);
  const outlinable = $derived(cortex === undefined || cortex === 'fitted' || cortex === 'subject');
  let outlinesChosen = $state<boolean | null>(null);
  const outlinesShown = $derived(outlinable && (outlinesChosen ?? cortex !== undefined));
  let outline = $state.raw<((frame: PlaneFrame) => PlaneOutlines) | null>(null);
  let outlinesFailed = $state(false);
  $effect(() => {
    if (!mpr.open || !outlinesShown || outline) return;
    outlinesFailed = false;
    engine.sections.loadOutlines().then(
      (loaded) => (outline = loaded),
      (error: unknown) => {
        console.error(error);
        outlinesFailed = true;
        outlinesChosen = false;
      },
    );
  });

  /** Window, Level, FA, the overlay and the outlines as the scan opens; FA stays downloaded for its next use. */
  function resetDisplay() {
    mpr.resetDisplay();
    faOpacity = 0;
    outlinesChosen = null;
  }

  let root = $state<HTMLElement>();
  let dock = $state<HTMLElement>();
  let canvases = $state<Partial<Record<MprPlane, HTMLCanvasElement>>>({});

  const crosshair = $derived(engineState.sections.crosshair);
  const position = $derived(shown.point([...crosshair]));
  // The engine's getters are not reactive: they are read again with every new snapshot.
  const reading = $derived.by(() => {
    void engineState.sections;
    if (!mpr.open) return null;
    const display = engine.sections.display;
    if (!display) throw new Error('The linked MRI opened before the scan loaded.');
    return { display, sample: engine.sections.sample(crosshair) };
  });
  // Each panel as the stage faces its cut: read again with every snapshot, as the cut's side may change.
  const frames = $derived.by(() => {
    void engineState.sections;
    return Object.fromEntries(
      PLANES.map((plane) => [plane, engine.sections.mprFrame(plane)]),
    ) as Record<MprPlane, PlaneFrame>;
  });
  // Each picture is the part of the grid the scan fills, so the three share one scale and none spends
  // its panel on padding.
  const crops = $derived.by(() => {
    if (!reading) return null;
    const { box, fieldOfView, size } = reading.display;
    return Object.fromEntries(
      PLANES.map((plane) => [plane, scanCrop(frames[plane], box, fieldOfView, size)]),
    ) as Record<MprPlane, Crop>;
  });
  const series = $derived(mpr.layout === 'series');
  const OVERLAYS = ['none', 'segmentation', 'colours'] as const;
  const overlay = $derived(
    engineState.sections.colours
      ? 'colours'
      : engineState.sections.overlay
        ? 'segmentation'
        : 'none',
  );
  const visible = $derived(series ? [] : singlePlane ? [mpr.plane] : PLANES);
  // The opening, a click on the brain and the stage's own controls move the crosshair without a lookup.
  $effect(() => {
    void [crosshair, engineState.model];
    if (mpr.open && mpr.previewPlane === null) untrack(() => mpr.identify());
  });
  const readout = $derived.by(() => {
    if (!reading) return null;
    void engineState.model;
    // The cut's labels show through where a set draws nothing, so what the brain draws there comes first.
    const region = mpr.drawnAt(crosshair) ?? reading.sample.cutRegion;
    const { name, details } = readoutText(
      formatRas(position, lang, exactPlane ? AXES[exactPlane] : undefined),
      { ...reading.sample, cutRegion: region },
      lang,
      region && regionName(region.id),
      shown.mni,
    );
    const values = new Map(
      (reading.sample.mapValues ?? []).map(({ slot, value }) => [slot, value]),
    );
    for (const { slot, title, statistic, settings } of maps?.drawn ?? []) {
      const value = values.get(slot);
      if (value !== undefined && Number.isFinite(value))
        details.push(
          t(lang, 'overlay').readout(title, statistic, mapNumber(value, lang, settings)),
        );
    }
    const anisotropy = faShown ? fa!(crosshair) : NaN;
    if (!Number.isNaN(anisotropy)) details.push(copy.fa(decimal(anisotropy, 2, lang)));
    return { name, details: details.join(' · ') };
  });

  // Each plane redrawn only when its picture changes, from what it kept (mpr-plane-cache.ts).
  const planes = createPlaneCache({ engine: () => engine, fa: () => fa });
  function drawPlanes(preview: MprPlane | null, into = canvases) {
    if (!reading) {
      planes.clear();
      return;
    }
    planes.draw({
      display: reading.display,
      shown: visible,
      preview,
      canvases: into,
      frames,
      crops: crops!,
      sections: engineState.sections,
      mapKey: maps?.key,
      tractsKey: tracts && tracts.key,
      faOpacity: faShown ? faOpacity : null,
    });
  }
  $effect(() => drawPlanes(mpr.previewPlane));

  // Each plane's outlines are drawn over its picture at the device's own pixels, so a line stays one
  // CSS pixel wide and on the mesh at any panel size. A plane is cut again only when it moves.
  let outlineCanvases = $state<Partial<Record<MprPlane, HTMLCanvasElement>>>({});
  let outlineSizes = $state<Partial<Record<MprPlane, number>>>({});
  let inks: OutlineInks | null = null;
  const cut = new Map<MprPlane, { place: string; value: PlaneOutlines }>();
  const outlined = new Map<MprPlane, { canvas: HTMLCanvasElement; key: string }>();
  function outlineCanvas(plane: MprPlane) {
    return (canvas: HTMLCanvasElement) => {
      const style = getComputedStyle(canvas);
      inks = {
        white: style.getPropertyValue('--outline-white').trim(),
        pial: style.getPropertyValue('--outline-pial').trim(),
      };
      outlineCanvases[plane] = canvas;
      const observer = new ResizeObserver(([entry]) => {
        outlineSizes[plane] = Math.round(entry!.contentRect.width * devicePixelRatio);
      });
      observer.observe(canvas);
      return () => {
        observer.disconnect();
        delete outlineCanvases[plane];
      };
    };
  }
  function planeOutlines(plane: MprPlane): PlaneOutlines {
    const frame = frames[plane];
    const place = JSON.stringify([frame.center, frame.u, frame.v]);
    const made = cut.get(plane);
    if (made?.place === place) return made.value;
    const value = outline!(frame);
    cut.set(plane, { place, value });
    return value;
  }
  $effect(() => {
    for (const plane of PLANES) {
      const canvas = outlineCanvases[plane];
      const width = outlineSizes[plane];
      const crop = crops?.[plane];
      if (!canvas || !width || !crop) continue;
      const frame = frames[plane];
      const shown = Boolean(outline && outlinesShown && visible.includes(plane));
      const key = shown
        ? JSON.stringify([frame.center, frame.u, frame.v, crop, width, canvasRestores(canvas)])
        : '';
      const last = outlined.get(plane);
      if (last?.canvas === canvas && last.key === key) continue;
      outlined.set(plane, { canvas, key });
      untrack(() => {
        const scale = width / crop.width;
        const height = Math.round(crop.height * scale);
        if (canvas.width !== width || canvas.height !== height)
          Object.assign(canvas, { width, height });
        const context = canvas.getContext('2d')!;
        context.resetTransform();
        context.clearRect(0, 0, width, height);
        if (!shown) return;
        const { size, fieldOfView } = reading!.display;
        context.translate(-crop.x * scale, -crop.y * scale);
        drawOutlines(context, planeOutlines(plane), {
          size: size * scale,
          fieldOfView,
          inks: inks!,
          width: devicePixelRatio,
        });
      });
    }
  });

  // Opening says nothing (the region's name does); a later change of what is under the crosshair is
  // said once it has rested. A lookup that leaves the words as they are does not restart the wait.
  let spoken: string | null = null;
  const words = $derived(readout ? `${readout.name} · ${readout.details}` : '');
  $effect(() => {
    const text = words;
    clearTimeout(quiet);
    if (!mpr.open) {
      spoken = null;
      said = '';
      return;
    }
    if (spoken !== null && text !== spoken)
      quiet = setTimeout(() => (said = text), READOUT_QUIET_MS);
    spoken = text;
  });
  $effect(() => () => clearTimeout(quiet));

  // The phone dialog's sticky header grows when its title wraps (200 % text, a narrow phone): the
  // focus scroll margin follows its measured height (WCAG 2.4.11).
  $effect(() => {
    const header = root?.closest('dialog')?.querySelector('.dialog-header');
    if (!root || !header) return;
    const target = root;
    const observer = new ResizeObserver(() =>
      target.style.setProperty('--header-clearance', `${header.getBoundingClientRect().height}px`),
    );
    observer.observe(header);
    return () => observer.disconnect();
  });

  // Focus inside what a layout change removes goes to what replaces it: a plane that becomes
  // hidden hands it to the plane picker; the picker going hands it to the plane's slider; a radio
  // group drawn again in the other shell takes it back.
  const picker = $derived(singlePlane || series);
  let handOff: 'picker' | 'layout' | 'slider' | null = null;
  let wasModal = false;
  let wasHeaded = false;
  $effect.pre(() => {
    const shellChanged = modal !== wasModal;
    const choiceMoves = shellChanged || headed !== wasHeaded;
    wasModal = modal;
    wasHeaded = headed;
    const pickerShown = picker;
    const shown = visible;
    untrack(() => {
      const focused = document.activeElement;
      if (!(dock ?? root)?.contains(focused)) return;
      const inPlane = (focused as Element).closest<HTMLElement>('.plane');
      if (inPlane && !shown.includes(inPlane.dataset.plane as MprPlane))
        handOff = pickerShown ? 'picker' : null;
      else if ((shellChanged || !pickerShown) && (focused as Element).closest('.mpr-plane-picker'))
        handOff = pickerShown ? 'picker' : 'slider';
      else if (choiceMoves && (focused as Element).closest('.mpr-layout')) handOff = 'layout';
    });
  });
  $effect(() => {
    void modal;
    void headed;
    void visible;
    if (!handOff) return;
    const target = handOff;
    handOff = null;
    void tick().then(() => {
      const next =
        target === 'slider'
          ? root?.querySelector<HTMLElement>(
              `.plane[data-plane="${mpr.plane}"] input[type="range"]`,
            )
          : (dock ?? root)?.querySelector<HTMLElement>(
              `.mpr-${target === 'picker' ? 'plane-picker' : 'layout'} [role="radio"][aria-checked="true"]`,
            );
      next?.focus();
    });
  });

  /** Hide removes its own button. The restored overlay is the next keyboard stop. */
  async function hideAgreement(event: MouseEvent) {
    const hadFocus = document.activeElement === event.currentTarget;
    mpr.hideAgreement();
    if (!hadFocus) return;
    await tick();
    root?.querySelector<HTMLElement>('.mpr-overlay [role="radio"][aria-checked="true"]')?.focus();
  }

  /** The keymap's `mprOpen`: the modal holds the page's keys; docked, only focus inside it does. */
  export function holdsKeys(): boolean {
    if (!mpr.open) return false;
    return modal || Boolean(dock?.contains(document.activeElement));
  }

  /** Close takes focus on opening; closing with focus inside (now on the body) returns it to the opener. */
  function docked(region: HTMLElement) {
    const returnToOpener = captureInvoker();
    region.querySelector<HTMLElement>('.mpr-dock-close')!.focus();
    const stop = on(region, 'keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      mpr.close({ instant: true });
    });
    return () => {
      stop();
      const active = document.activeElement;
      if (active && active !== document.body && !region.contains(active)) return;
      if (!returnToOpener()) fallbackFocus?.()?.focus();
    };
  }

  const RESIZE_STEP = 24;
  let resizing: { x: number; width: number; max: number } | null = null;

  /** The widest the dock may be now: what it and the stage share, less the stage's minimum. */
  function widest(): number {
    const stage = document.getElementById('viewport')!.getBoundingClientRect().width;
    return Math.max(DOCK_MIN, dockWidth + stage - STAGE_MIN);
  }
  function resizeTo(width: number, max: number) {
    mpr.width = Math.round(Math.min(max, Math.max(DOCK_MIN, width)));
  }
  function startResize(event: PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    resizing = { x: event.clientX, width: dockWidth, max: widest() };
  }
  function moveResize(event: PointerEvent) {
    if (!resizing) return;
    // The dock sits right of the stage, so moving left widens it.
    resizeTo(resizing.width + resizing.x - event.clientX, resizing.max);
  }
  function positionKey(plane: MprPlane, event: KeyboardEvent) {
    // A range input snaps a fractional point to a tick before applying the arrow's 1 mm step.
    if (Number.isInteger(position[AXES[plane]])) return;
    const delta = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    mpr.wheel(plane, delta);
  }

  function resizeKey(event: KeyboardEvent) {
    const step = { ArrowLeft: RESIZE_STEP, ArrowRight: -RESIZE_STEP }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    resizeTo(dockWidth + step, widest());
  }

  /** Pointer shortcuts on a picture: a click places the crosshair, the wheel scrolls the slice. The
   * keyboard route is the plane's slider. */
  function pointer(plane: MprPlane) {
    return (canvas: HTMLCanvasElement) => {
      const stops = [
        on(canvas, 'click', (event) => {
          const rect = canvas.getBoundingClientRect();
          const { fieldOfView, size } = reading!.display;
          mpr.pick(
            plane,
            pointOnCrop(
              frames[plane],
              crops![plane],
              (event.clientX - rect.left) / rect.width,
              (event.clientY - rect.top) / rect.height,
              fieldOfView,
              size,
            ),
          );
        }),
        // Not passive: a wheel that moves the slice must not also scroll the page.
        on(
          canvas,
          'wheel',
          (event) => {
            // Ctrl and Meta with the wheel are the browser's zoom.
            if (event.ctrlKey || event.metaKey) return;
            if (mpr.wheel(plane, event.deltaY)) event.preventDefault();
          },
          { passive: false },
        ),
      ];
      return () => stops.forEach((stop) => stop());
    };
  }

  function save(plane: MprPlane) {
    const { fieldOfView, size } = reading!.display;
    const crop = crops![plane];
    // Not the canvas on screen: that may be a half-size preview, or blank while the graphics restart.
    const canvas = document.createElement('canvas');
    drawPlanes(null, { ...canvases, [plane]: canvas });
    const link = document.createElement('a');
    const offset = position[AXES[plane]];
    const exact = plane === exactPlane;
    link.download = pngFileName(anatomy.subject, plane, offset, exact);
    link.href = annotatedCopy(canvas, {
      plane,
      position: millimetres(offset, lang, exact),
      space: copy.space,
      frame: frames[plane],
      fieldOfView,
      size,
      crop,
      crosshair,
      crosshairShown: mpr.crosshairShown,
      outlines: outline && outlinesShown ? { value: planeOutlines(plane), inks: inks! } : null,
      lang,
    }).toDataURL('image/png');
    link.click();
    announce(savedAnnouncement(plane, lang));
  }

  // The same sentence again must change the region to be spoken again: cleared, then written after
  // a gap, as the page announcer does, so the two writes fall in separate rendering updates.
  function announce(sentence: string) {
    clearTimeout(quiet);
    said = '';
    quiet = setTimeout(() => (said = sentence), REPEAT_GAP_MS);
  }
</script>

{#snippet layoutChoice()}
  <ChoiceGroup
    class="mpr-layout"
    label={serial.layout}
    options={(['planes', 'series'] as const).map((layout) => ({
      value: layout,
      label: serial.layouts[layout],
    }))}
    bind:value={mpr.layout}
  />
{/snippet}

{#snippet body()}
  <div
    class="mpr"
    bind:this={root}
    data-single-plane={(singlePlane && !series) || undefined}
    data-series={series || undefined}
    style:--crosshair-ink={CROSSHAIR_INK}
    style:--crosshair-ring={CROSSHAIR_RING}
  >
    {#if !headed}{@render layoutChoice()}{/if}
    {#if picker}
      <ChoiceGroup
        class="mpr-plane-picker"
        label={copy.planes}
        options={PLANES.map((plane) => ({ value: plane, label: planeName(plane, lang) }))}
        bind:value={mpr.plane}
      />
    {/if}

    <div
      class="grid"
      style:--left-right={crops && `${crops.coronal.width}fr`}
      style:--front-back={crops && `${crops.sagittal.width}fr`}
    >
      {#if series && reading}
        <MprSeries
          {engine}
          plane={mpr.plane}
          {frames}
          display={reading.display}
          sections={engineState.sections}
          {crosshair}
          readout={shown}
          crosshairShown={mpr.crosshairShown}
          mapKey={maps?.key}
          tractsKey={tracts && tracts.key}
          faOpacity={faShown ? faOpacity : null}
          fa={() => fa}
          {lang}
          subject={anatomy.subject}
          pick={(plane, point) => mpr.pick(plane, point)}
          {announce}
        />
      {/if}
      {#each LAID_OUT as plane (plane)}
        {@const crop = crops?.[plane]}
        {@const frame = frames[plane]}
        {@const at = position[AXES[plane]]}
        {@const place = millimetres(at, lang, plane === exactPlane)}
        {@const [low, high] = shown.range([-COORDINATE_LIMIT, COORDINATE_LIMIT], NORMALS[plane])}
        {@const move = (value: number, preview = false) =>
          mpr.moveTo(plane, shown.toRas(value, NORMALS[plane]), preview)}
        {@const finish = (value: number) =>
          mpr.finishDrag(plane, shown.toRas(value, NORMALS[plane]))}
        {@const convention = sideConvention(frame.edges)}
        <section
          class="plane"
          data-plane={plane}
          hidden={!visible.includes(plane)}
          aria-labelledby="{uid}-{plane}"
        >
          <h3 id="{uid}-{plane}">
            <span class="plane-name">{planeName(plane, lang)}</span>
            <span class="seen-from">
              {copy.seenFrom[seenFrom(plane, frame.edges)]}
            </span><!-- The picture carries the convention's mark; the heading says it for those who cannot see it. -->
            {#if convention}<span class="visually-hidden">
                {`· ${copy.conventions[convention]}`}
              </span>{/if}
          </h3>
          <div class="picture" style:--aspect={crop && crop.width / crop.height}>
            <!-- A picture of data is an image (ARIA 1.2 img; HTML-AAM allows it on canvas). -->
            <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
            <canvas
              role="img"
              width="512"
              height="512"
              aria-label={canvasName(plane, frame.edges, lang)}
              bind:this={canvases[plane]}
              {@attach pointer(plane)}
            ></canvas>
            {#if outlinable}
              <canvas class="outlines" aria-hidden="true" {@attach outlineCanvas(plane)}></canvas>
            {/if}
            {#if reading && crop}
              {@const { fieldOfView, size } = reading.display}
              {@const [across, down] = onCrop(frame, crop, crosshair, fieldOfView, size)}
              <!-- The canvas's name says which way each edge faces; these marks are its picture. -->
              {#if mpr.crosshairShown}
                <div
                  class="crosshair-across"
                  aria-hidden="true"
                  style:top="{down * 100}%"
                  style:--meet="{across * 100}%"
                ></div>
                <div
                  class="crosshair-down"
                  aria-hidden="true"
                  style:left="{across * 100}%"
                  style:--meet="{down * 100}%"
                ></div>
              {/if}
              {#each EDGES as edge, index (edge)}
                <span class="edge" data-edge={edge} aria-hidden="true">
                  {edgeLetter(frame.edges[index]!, lang)}
                </span>
              {/each}
              {#if convention}
                <!-- The heading says it too, but a row of pictures is scanned, not read. -->
                <span class="convention" aria-hidden="true">
                  {copy.conventionMarks[convention]}
                </span>
              {/if}
            {/if}
          </div>
          <div class="position">
            <label class="visually-hidden" for="{uid}-position-{plane}">
              {positionLabel(plane, lang)}
            </label>
            <input
              id="{uid}-position-{plane}"
              class="slider"
              type="range"
              min={low}
              max={high}
              step="1"
              value={at}
              aria-valuetext={place}
              onkeydown={(event) => positionKey(plane, event)}
              oninput={(event) => move(event.currentTarget.valueAsNumber, true)}
              onchange={(event) => move(event.currentTarget.valueAsNumber)}
              onpointerup={(event) => finish(event.currentTarget.valueAsNumber)}
              onpointercancel={(event) => finish(event.currentTarget.valueAsNumber)}
            />
            <output class="value" for="{uid}-position-{plane}" aria-hidden="true">
              {place}
            </output>
          </div>
          <IconButton
            class="save"
            icon="download"
            label={`${copy.savePng}${saveSuffix(plane, lang)}`}
            data-tooltip={`${copy.savePng}${saveSuffix(plane, lang)}`}
            onclick={() => save(plane)}
          />
        </section>
      {/each}

      <div class="controls">
        <p class="where measure">
          <strong class:unlabelled={readout?.name === mriCopy(lang).tissueNames.Unknown}>
            {readout?.name}
          </strong>
          {readout?.details}
        </p>
        {#if mpr.lookupFailedAt(crosshair)}<p class="alert lookup-error" role="alert">
            {copy.lookupFailed}
          </p>{/if}
        {#if agreementName}
          <div class="agreement">
            <p class="agreement-name">{agreementCopy.legend(agreementName)}</p>
            <ul class="agreement-key">
              {#each AGREEMENT_CATEGORIES as category (category)}
                <li>
                  <span
                    class="agreement-swatch"
                    aria-hidden="true"
                    style:background="rgb({AGREEMENT_COLORS[category].join(' ')})"
                  ></span>{agreementCopy.category[category]}
                </li>
              {/each}
            </ul>
            <button type="button" class="save" onclick={hideAgreement}>
              {agreementCopy.hide}
            </button>
          </div>
        {/if}
        <StatusLine class="visually-hidden" text={said} />

        <div class="display">
          <RangeField
            label={copy.contrastWindow}
            value={reading?.display.windowWidth ?? 0}
            min={10}
            max={256}
            step={1}
            format={(value) => decimal(value, 0, lang)}
            oninput={(width) => mpr.setWindow({ width })}
          />
          <RangeField
            label={copy.windowCenter}
            value={reading?.display.windowCenter ?? 0}
            min={0}
            max={255}
            step={1}
            format={(value) => decimal(value, 0, lang)}
            oninput={(center) => mpr.setWindow({ center })}
          />
          {#if tracts && engine.tracts.hasFa}
            <RangeField
              label={copy.faOpacity}
              value={faOpacity}
              min={0}
              max={1}
              step={0.05}
              format={(value) => percent(value, lang)}
              onchange={setFaOpacity}
            />
          {/if}
          <div class="overlay">
            <span id="{uid}-overlay" class="overlay-label">{copy.overlay}</span>
            <!-- A shown agreement holds the overlay: the choice stays reachable but does not change. -->
            <ChoiceGroup
              class="mpr-overlay"
              labelledby="{uid}-overlay"
              options={OVERLAYS.map((choice) => ({ value: choice, label: copy.overlays[choice] }))}
              bind:value={() => overlay, (choice) => mpr.setOverlay(choice)}
              ariaDisabled={agreementName !== null}
            />
          </div>
          <div class="marks">
            <Switch label={copy.crosshair} bind:checked={mpr.crosshairShown} />
            {#if outlinable && !series}
              <Switch
                label={copy.outlines}
                bind:checked={() => outlinesShown, (shown) => (outlinesChosen = shown)}
              />
              {#if outlinesShown}
                <ul class="outline-key">
                  {#each ['white', 'pial'] as const as boundary (boundary)}
                    <li>
                      <span class="outline-swatch" data-boundary={boundary} aria-hidden="true"
                      ></span>{copy.outlineKey[boundary]}
                    </li>
                  {/each}
                </ul>
              {/if}
            {/if}
            <button type="button" class="save reset" onclick={resetDisplay}>
              {copy.resetDisplay}
            </button>
          </div>
        </div>
        {#if faFailed}<p class="alert" role="alert">{copy.faFailed}</p>{/if}
        {#if outlinesFailed}<p class="alert" role="alert">{copy.outlinesFailed}</p>{/if}
      </div>
    </div>

    <div class="mpr-about">
      <Disclosure summary={t(lang, 'link').aboutData} variant="section">
        <div class="note">
          <p>{copy.asStage}</p>
          <p>{copy.subtitle}</p>
          <p>{copy.note(anatomy)}</p>
          {#if anatomy.id === 'cdmd'}<p>{copy.scanContrast}</p>{/if}
          <p>{copy.coloursNote}</p>
          {#if outlinable}<p>{copy.outlinesNote}</p>{/if}
          <p>{serial.note(SERIES_COUNT)}</p>
          {#if tracts}<p>{copy.tracts}{engine.tracts.hasFa ? ` ${copy.faNote}` : ''}</p>{/if}
        </div>
      </Disclosure>
    </div>
  </div>
{/snippet}

{#if modal}
  <Dialog
    bind:open={
      () => mpr.open,
      (open) => {
        // Docked instead once the window widens, the views stay open.
        if (modal) mpr.open = open;
      }
    }
    bind:instant={mpr.instant}
    variant="imaging"
    {fallbackFocus}
    closeLabel={copy.close}
  >
    {#snippet heading(id)}
      <h2 {id}>{copy.title}</h2>
    {/snippet}
    {@render body()}
  </Dialog>
{:else if mpr.open}
  <section
    class="mpr-dock"
    class:sized={mpr.width !== null}
    style:--mpr-dock-width={mpr.width === null ? null : `${mpr.width}px`}
    aria-labelledby="{uid}-title"
    bind:this={dock}
    bind:clientWidth={dockWidth}
    {@attach docked}
  >
    <!-- The dock's left edge: dragged, or moved with the arrow keys; a double click restores the layout's width. -->
    <!-- A focusable separator is a widget (ARIA 1.2 separator), which Svelte's check does not know. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class="mpr-dock-resize"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      aria-label={copy.resize}
      aria-valuemin={DOCK_MIN}
      aria-valuemax={Math.round(dockWidth ? widest() : DOCK_MIN)}
      aria-valuenow={Math.round(dockWidth)}
      data-tooltip={copy.resizeHint}
      onpointerdown={startResize}
      onpointermove={moveResize}
      onpointerup={() => (resizing = null)}
      onpointercancel={() => (resizing = null)}
      ondblclick={() => (mpr.width = null)}
      onkeydown={resizeKey}
    ></div>
    <div class="mpr-dock-header">
      <h2 id="{uid}-title">{copy.title}</h2>
      {#if headed}{@render layoutChoice()}{/if}
      <IconButton
        class="mpr-dock-close"
        icon="close"
        label={copy.close}
        onclick={() => mpr.close({ instant: false })}
      />
    </div>
    <div class="mpr-dock-body scroll-fade">
      {@render body()}
    </div>
  </section>
{/if}

<style>
  @layer components {
    .mpr {
      /* Light and dark, so the two surfaces differ in lightness, not hue, over the scan and its colours. */
      --outline-white: var(--overlay-ink);
      --outline-pial: var(--overlay-halo-core);
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-2);
      margin-top: var(--space-3);
      min-width: 0;
    }
    .mpr :global(:is(button, input, canvas)) {
      /* The sticky header must not cover what a keyboard puts in view (WCAG 2.4.11). */
      scroll-margin-top: calc(var(--header-clearance, var(--header-height)) + var(--space-2));
    }
    .grid {
      --columns: minmax(0, var(--left-right, 1fr)) minmax(0, var(--front-back, 1fr));
      display: grid;
      grid-template-columns: var(--columns) minmax(0, var(--left-right, 1fr));
      gap: var(--space-3) var(--space-4);
    }
    /* Each plane's heading, picture and position on the grid's own rows, so the pictures of a row
       line up when one heading wraps. */
    .plane {
      grid-row: span 3;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-rows: subgrid;
      gap: 0 var(--space-3);
      align-items: center;
      align-content: start;
    }
    .plane[hidden] {
      display: none;
    }
    /* The plane, then the side it is seen from, which wraps whole under it on a narrow panel. */
    h3 {
      grid-column: 1;
      grid-row: 1;
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      column-gap: var(--space-1);
      margin: 0;
      font-size: var(--text-ui);
      font-weight: 600;
    }
    /* Which side the picture faces, quieter than the plane it qualifies. */
    .seen-from {
      white-space: nowrap;
      color: var(--text-secondary);
      font-weight: 400;
    }
    .plane :global(.save) {
      grid-column: 2;
      grid-row: 1;
      justify-self: end;
      color: var(--text-secondary);
    }
    .save {
      grid-column: 2;
      grid-row: 1;
      justify-self: end;
      height: var(--control-height);
      padding: 0 var(--space-2);
      border: 1px solid transparent;
      border-radius: var(--radius-control);
      background: none;
      color: var(--text-secondary);
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
      cursor: pointer;
      transition:
        background-color var(--ui-transition) var(--ease-ui),
        color var(--ui-transition) var(--ease-ui),
        transform var(--press-transition) var(--ease-ui);
    }
    .save:active:not(:focus-visible) {
      transform: scale(var(--press-scale));
    }
    .picture {
      grid-column: 1 / -1;
      grid-row: 2;
      position: relative;
      aspect-ratio: var(--aspect, 1);
      margin-top: var(--space-1);
      overflow: hidden;
      border-radius: var(--radius-mark);
      background: var(--mpr-canvas);
      container: mpr-picture / inline-size;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      cursor: crosshair;
    }
    .outlines {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    /* The crosshair at one screen pixel, edged in dark, however small the panel draws the slice. Its
       lines part about the point they mark, so that what is there shows. The serial sections' too. */
    .mpr :global(:is(.crosshair-across, .crosshair-down)) {
      --parted: #000 calc(var(--meet) - 6px), transparent 0 calc(var(--meet) + 6px), #000 0;
      position: absolute;
      border: 0 solid var(--crosshair-ring);
      background: var(--crosshair-ink);
      pointer-events: none;
    }
    .mpr :global(.crosshair-across) {
      left: 0;
      right: 0;
      height: 3px;
      border-width: 1px 0;
      margin-top: -1.5px;
      mask: linear-gradient(to right, var(--parted));
    }
    .mpr :global(.crosshair-down) {
      top: 0;
      bottom: 0;
      width: 3px;
      border-width: 0 1px;
      margin-left: -1.5px;
      mask: linear-gradient(to bottom, var(--parted));
    }
    /* The edge letters as the stage marks its own: haloed type, not plates (Orientation.svelte). */
    .edge,
    .convention {
      position: absolute;
      color: var(--overlay-ink);
      -webkit-text-stroke: 3px var(--overlay-halo-core);
      paint-order: stroke fill;
      text-shadow:
        0 0 1px var(--overlay-halo-core),
        0 0 2px var(--overlay-halo-core),
        0 0 4px var(--overlay-halo-core),
        0 0 8px var(--overlay-halo);
      font-size: var(--text-stage);
      font-weight: 600;
      line-height: var(--lh-caption);
      letter-spacing: 0.06em;
      pointer-events: none;
    }
    [data-edge='top'],
    [data-edge='bottom'] {
      left: 50%;
      translate: -50% 0;
    }
    [data-edge='top'] {
      top: var(--space-1);
    }
    [data-edge='bottom'] {
      bottom: var(--space-1);
    }
    [data-edge='left'],
    [data-edge='right'] {
      top: 50%;
      translate: 0 -50%;
    }
    [data-edge='left'] {
      left: var(--space-2);
    }
    [data-edge='right'] {
      right: var(--space-2);
    }
    /* Which way left and right fall, quiet in the corner the top letter leaves free. */
    .convention {
      top: var(--space-1);
      left: var(--space-2);
      color: var(--overlay-ink-muted);
      font-size: var(--text-caption);
      font-weight: 500;
      letter-spacing: 0.02em;
    }
    /* A picture too narrow for the word beside the top letter takes it a line lower. */
    @container mpr-picture (width < 12.5rem) {
      .convention {
        top: calc(var(--space-1) + var(--lh-caption));
      }
    }
    /* The readout and the display controls: a row under the planes, or the fourth cell of a column's 2 × 2. */
    .controls {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-content: start;
      gap: var(--space-3);
      min-width: 0;
      container: mpr-controls / inline-size;
    }
    /* The slider always shows the crosshair, which a RangeField holds back while it has focus. */
    .position {
      grid-column: 1 / -1;
      grid-row: 3;
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-top: var(--space-1);
    }
    .position input {
      flex: 1;
      min-width: 0;
    }
    .value {
      /* The slider keeps its length as the digits change. */
      min-width: 4.5em;
      text-align: right;
      color: var(--text-tertiary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      font-variant-numeric: tabular-nums;
    }
    /* What is under the crosshair, then where that is. Two lines of it are kept, so the controls
       stay still as the crosshair moves. */
    .where {
      min-height: calc(var(--lh-ui) + 2 * var(--lh-caption));
      margin: 0;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      overflow-wrap: anywhere;
    }
    .where strong {
      display: block;
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 600;
      line-height: var(--lh-ui);
    }
    .where .unlabelled {
      color: inherit;
      font-weight: 400;
    }
    /* The agreement shown: what is compared, the planes' key, and the way back to the segmentation. */
    .agreement {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-4);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .agreement-name {
      margin: 0;
      font-weight: 600;
    }
    .agreement-key {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-4);
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--text-secondary);
    }
    .agreement-key li {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    .agreement-swatch {
      width: 10px;
      height: 10px;
      border-radius: var(--radius-mark);
    }
    .agreement .save {
      margin-left: auto;
    }
    /* One line a control: its label, its slider and its value; two to a line where there is room. */
    .display {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--space-2) var(--space-3);
    }
    .display > :global(.control-field) {
      grid-column: span 3;
      display: grid;
      grid-template-columns: subgrid;
      align-items: center;
    }
    .display :global(.control-field > .head) {
      display: contents;
    }
    .display :global(.control-field > .inputs) {
      grid-area: 1 / 2;
    }
    .display :global(.control-field > .head > .readout) {
      grid-area: 1 / 3;
      text-align: right;
    }
    @container mpr-controls (width >= 26rem) {
      .display {
        grid-template-columns: repeat(2, auto minmax(0, 1fr) auto);
      }
      .where {
        min-height: calc(var(--lh-ui) + var(--lh-caption));
      }
    }
    .overlay,
    .marks {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-2);
      font-size: var(--text-ui);
    }
    .marks {
      column-gap: var(--space-4);
    }
    .overlay-label {
      font-weight: 500;
      color: var(--text-secondary);
    }
    .outline-key {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-4);
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .outline-key li {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    /* Each line on a grey of the scan, where both inks show. */
    .outline-swatch {
      width: 18px;
      height: 10px;
      border-radius: var(--radius-mark);
      background: linear-gradient(var(--line), var(--line)) center / 100% 2px no-repeat
        var(--overlay-ink-faint);
    }
    .outline-swatch[data-boundary='white'] {
      --line: var(--outline-white);
    }
    .outline-swatch[data-boundary='pial'] {
      --line: var(--outline-pial);
    }
    .marks .reset {
      margin-left: calc(-1 * var(--space-2));
    }
    .alert {
      margin: 0;
      color: var(--danger);
      font-size: var(--text-ui);
    }
    .mpr-about {
      padding-top: var(--space-1);
      border-top: 1px solid var(--border-subtle);
    }
    .mpr-about :global(details.section) {
      margin-top: 0;
    }
    .mpr-about :global(details.section > summary) {
      min-height: var(--row-height);
      font-weight: 500;
    }
    .note {
      padding-bottom: var(--space-1);
      color: var(--text-secondary);
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
    }
    .note > p {
      margin: 0;
      max-width: 72ch;
      text-wrap: pretty;
    }
    .note > p + p {
      margin-top: var(--space-1);
    }
    @media (hover: hover) and (pointer: fine) {
      .save:hover {
        background: var(--surface-hover);
        color: var(--text-primary);
      }
      .mpr-dock-resize:hover::after {
        background: var(--overlay-ink-muted);
      }
    }
    @media (pointer: coarse) {
      .save {
        height: 44px;
      }
    }
    /* The imaging dialog's dark in both themes; layout.css places it. */
    .mpr-dock {
      color-scheme: dark;
      --text-primary: var(--overlay-ink);
      --text-secondary: var(--overlay-ink-muted);
      --text-tertiary: var(--overlay-ink-faint);
      --accent: var(--overlay-accent);
      --accent-hover: var(--overlay-accent-hover);
      --accent-wash: var(--overlay-accent-wash);
      --primary-fill: var(--overlay-primary-fill);
      --primary-fill-hover: var(--overlay-primary-fill-hover);
      --surface-base: var(--overlay-plate);
      --surface-navigation: var(--overlay-track);
      --surface-sunken: var(--scene-background);
      --surface-hover: var(--overlay-plate-hover);
      --surface-raised: var(--overlay-raised);
      --surface-tonal: var(--overlay-track);
      --surface-tonal-hover: var(--overlay-track-hover);
      --border-subtle: var(--overlay-border);
      --border-control: var(--overlay-control-border);
      --thumb-ring: var(--overlay-ink-faint);
      --danger: var(--overlay-danger);
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      background: var(--surface-base);
      color: var(--text-primary);
    }
    .mpr-dock {
      position: relative;
    }
    /* A grip straddling the dock's border; its line shows only under the pointer or the keyboard. */
    .mpr-dock-resize {
      position: absolute;
      inset: 0 auto 0 -5px;
      z-index: 1;
      width: 9px;
      cursor: col-resize;
      touch-action: none;
    }
    .mpr-dock-resize::after {
      content: '';
      position: absolute;
      inset: 0 auto 0 4px;
      width: 1px;
      background: transparent;
      transition: background-color var(--ui-transition) var(--ease-ui);
    }
    .mpr-dock-resize:is(:active, :focus-visible)::after {
      background: var(--overlay-ink-muted);
    }
    .mpr-dock-resize:focus-visible {
      outline-offset: -2px;
    }
    .mpr-dock :focus-visible {
      outline-color: var(--overlay-accent);
    }
    .mpr-dock-header {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      min-height: var(--header-height);
      padding: var(--space-1) var(--space-4);
      border-bottom: 1px solid var(--border-subtle);
    }
    .mpr-dock-header h2 {
      min-width: 0;
      margin: 0;
      font-size: var(--text-ui);
      font-weight: 600;
    }
    .mpr-dock-header :global(.mpr-layout) {
      flex: none;
      margin-left: auto;
    }
    /* The glyph, not its ground, meets the content edge. */
    .mpr-dock-header :global(.mpr-dock-close) {
      flex: none;
      margin-right: calc((16px - var(--control-height)) / 2);
    }
    /* Its own size decides its shape: a column beside the stage is taller than wide. */
    /*
     * The containing block of what it scrolls: a visually hidden heading or status line is placed
     * absolutely, and on the dock it would escape this scroller and scroll the page.
     */
    .mpr-dock-body {
      position: relative;
      flex: 1;
      min-height: 0;
      padding: 0 var(--space-4) var(--space-3);
      overflow: auto;
      overscroll-behavior: contain;
      container: mpr-dock / size;
    }
    @container mpr-dock (max-aspect-ratio: 1 / 1) {
      /*
       * The controls, taller than the axial plane beside them, would spread their height over its three
       * rows and part its heading from its picture: the last row, alone flexible, takes it all.
       */
      .grid {
        grid-template-columns: var(--columns);
        grid-template-rows: repeat(5, auto) 1fr;
      }
      .controls {
        grid-column: auto;
        grid-row: span 3;
      }
      .position {
        align-self: start;
      }
    }
    /* One plane or the serial sections take the whole width, with the controls under them. */
    .mpr:is([data-single-plane], [data-series]) .grid {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: none;
    }
    .mpr:is([data-single-plane], [data-series]) .controls {
      grid-column: 1;
      grid-row: auto;
      gap: var(--space-2);
    }
    /* On a sideways phone the full-width square is taller than the window: it takes the height the
       header leaves, with its heading and slider beside it, and the pickers share a line. */
    @media (max-height: 480px) and (orientation: landscape) {
      .mpr:is([data-single-plane], [data-series]) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        column-gap: var(--space-4);
      }
      .mpr > :global(:not(.mpr-layout, .mpr-plane-picker)) {
        grid-column: 1 / -1;
      }
      .mpr[data-single-plane] .plane {
        grid-template-columns: auto minmax(0, 1fr) auto;
        column-gap: var(--space-4);
      }
      .mpr[data-single-plane] .picture {
        grid-column: 1;
        grid-row: 1 / -1;
        width: min(
          50vw,
          var(--aspect, 1) *
            (100dvh - var(--header-clearance, var(--header-height)) - 2 * var(--space-4))
        );
        margin-top: 0;
      }
      .mpr[data-single-plane] h3 {
        grid-column: 2;
      }
      .mpr[data-single-plane] .plane :global(.save) {
        grid-column: 3;
      }
      .mpr[data-single-plane] .position {
        grid-column: 2 / -1;
        grid-row: 2;
        align-self: start;
      }
    }
    .mpr :global(:is(.mpr-plane-picker, .mpr-layout, .mpr-overlay)) {
      flex-wrap: wrap;
    }
    /* Under its label rather than on two lines of its own. */
    .overlay :global(.mpr-overlay) {
      flex: 1 1 auto;
    }
    .mpr :global(:is(.mpr-plane-picker, .mpr-layout, .mpr-overlay) [role='radio']) {
      flex: 1;
      min-width: min-content;
      padding-inline: var(--space-2);
    }
    .overlay :global(.mpr-overlay [role='radio']) {
      padding-inline: 6px;
    }
  }

  @layer a11y {
    @media (prefers-reduced-motion: reduce) {
      .save {
        transition-property: background-color, color;
        transform: none;
      }
    }
    @media (prefers-contrast: more) {
      .mpr {
        --text-tertiary: var(--text-secondary);
        --border-control: var(--text-primary);
        --border-subtle: var(--border-control);
      }
    }
    @media (forced-colors: active) {
      .save:focus-visible {
        outline: 2px solid Highlight;
      }
      /* The system's ink, black in a light scheme, would merge with the dark halo. */
      .edge,
      .convention {
        forced-color-adjust: none;
      }
    }
  }
</style>
