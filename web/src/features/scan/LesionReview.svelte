<!--
  A lesion's outline on the reader's scan before the scan is built around it: SynthStroke's
  suggestion, or the reader's own mask file, on three planes they move, to use, replace or ignore.
-->
<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { decimal, withUnit } from '../../lib/core/format.ts';
  import type * as scanWords from '../../lib/core/i18n/areas/scan.ts';
  import {
    fieldAbout,
    outlineEdges,
    outlineSlices,
    planeOf,
    slicesThrough,
  } from '../../lib/core/user-scan/lesion/planes.ts';
  import { savedOutline } from '../../lib/core/user-scan/lesion/save-outline.ts';
  import type { LesionAnswer, LesionReview } from '../../lib/core/user-scan/lesion/review.ts';
  import { asegLabel, LESION_CODES } from '../../lib/core/user-scan/mindsnap.ts';
  import { scanStem } from '../../lib/core/user-scan/statistics.ts';
  import { VIEW_PLANES, VIEW_SIZE, type ViewPlane } from '../../lib/core/user-scan/view.ts';
  import type { Language } from '../../lib/types/index.ts';
  import { canvasRestores } from '../../lib/ui/canvas-restores.svelte.ts';
  import ChoiceGroup from '../../lib/ui/ChoiceGroup.svelte';
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import { downloadBytes } from '../../lib/ui/download.ts';
  import MethodsLink from '../info/MethodsLink.svelte';
  import ScanPlanes from './ScanPlanes.svelte';

  interface Props {
    lang: Language;
    words: (typeof scanWords.en)['dialog'];
    name: string;
    review: LesionReview;
    onAnswer: (answer: LesionAnswer) => void;
    /** The command that cancels the scan, at the end of the answers. */
    children: Snippet;
  }
  let { lang, words, name, review, onAnswer, children }: Props = $props();

  const uid = $props.id();
  const copy = $derived(words.lesion);
  const outline = $derived(review.lesion?.outline ?? null);
  const spans = $derived(outline && outlineSlices(outline));
  const centre = $derived(review.centre);
  const field = $derived(fieldAbout(centre, spans));
  // A new outline opens on its largest sections.
  let slices = $derived(
    spans
      ? {
          sagittal: spans.sagittal.largest,
          coronal: spans.coronal.largest,
          axial: spans.axial.largest,
        }
      : slicesThrough(centre),
  );
  // The plane a narrow sheet shows.
  let alone = $state<ViewPlane>('axial');
  /** Where a slider position lies along a plane's slider, as a share of its travel. */
  const share = (plane: ViewPlane, position: number) =>
    Math.min(1, Math.max(0, (position - field.from[plane]) / (field.side - 1)));
  // SynthStroke's limits bear on what it found, not on the reader's own mask.
  const suggested = $derived(
    review.lesion
      ? review.lesion.from === 'suggestion'
      : ['none', 'extent'].includes(review.search),
  );
  // Without WebGPU another search would end the same way.
  const searchable = $derived(
    !review.lesion && !['none', 'extent', 'no-webgpu'].includes(review.search),
  );
  const volume = $derived.by(() => {
    if (!outline) return '';
    const voxels = outline.reduce((sum, inside) => sum + inside, 0);
    return withUnit(decimal(voxels / 1000, 1, lang), 'cm³', lang);
  });
  const colour = `rgb(${asegLabel(LESION_CODES.left)!.color.join(' ')})`;

  // The line is drawn at three times the slices' resolution, so it stays fine when they are enlarged.
  const LINE_SCALE = 3;
  const canvases: Record<ViewPlane, { scan?: HTMLCanvasElement; line?: HTMLCanvasElement }> =
    $state({ sagittal: {}, coronal: {}, axial: {} });

  function draw(plane: ViewPlane, slice: number) {
    const { scan, line } = canvases[plane];
    const grey = scan?.getContext('2d');
    if (scan && grey) {
      void canvasRestores(scan);
      const image = grey.createImageData(VIEW_SIZE, VIEW_SIZE);
      planeOf(review.t1, plane, slice).forEach((value, p) => {
        image.data.fill(value, p * 4, p * 4 + 3);
        image.data[p * 4 + 3] = 255;
      });
      grey.putImageData(image, 0, 0);
    }
    const ink = line?.getContext('2d');
    if (!line || !ink) return;
    void canvasRestores(line);
    ink.clearRect(0, 0, line.width, line.height);
    if (!outline) return;
    const edges = outlineEdges(planeOf(outline, plane, slice));
    ink.strokeStyle = colour;
    ink.lineWidth = LINE_SCALE * 0.75;
    ink.lineCap = 'square';
    ink.beginPath();
    for (let e = 0; e < edges.length; e += 4) {
      ink.moveTo(edges[e]! * LINE_SCALE, edges[e + 1]! * LINE_SCALE);
      ink.lineTo(edges[e + 2]! * LINE_SCALE, edges[e + 3]! * LINE_SCALE);
    }
    ink.stroke();
  }
  for (const plane of VIEW_PLANES) $effect(() => draw(plane, slices[plane]));

  let input = $state<HTMLInputElement>();
  /** The mask file being read. */
  let reading = $state<string | null>(null);
  $effect(() => {
    void review;
    reading = null;
  });
  function answer(given: LesionAnswer) {
    if (reading !== null) return;
    if (given instanceof File) reading = given.name;
    onAnswer(given);
  }

  let saving = $state(false);
  let saveFailed = $state(false);
  async function save(shown: Uint8Array) {
    if (saving) return;
    saving = true;
    saveFailed = false;
    // The button says so before the outline is resampled on this thread.
    await tick();
    await new Promise((resolve) => setTimeout(resolve));
    try {
      downloadBytes(
        await savedOutline(shown, review),
        `${scanStem(name)}-lesion.nii.gz`,
        'application/gzip',
      );
    } catch (error) {
      console.error(error);
      saveFailed = true;
    } finally {
      saving = false;
    }
  }
</script>

<p class="review-lead" id="{uid}-lead" role="status">
  {review.lesion?.from === 'file' ? copy.fromFile(review.lesion.file) : copy.search[review.search]}
</p>
<ChoiceGroup
  class="review-alone"
  label={copy.plane}
  options={VIEW_PLANES.map((plane) => ({ value: plane, label: words.planes[plane] }))}
  bind:value={alone}
/>
<ScanPlanes label={words.view} names={words.planes} edges {alone}>
  {#snippet layers(plane)}
    <div class="review-field">
      <div
        class="review-grid"
        style:width="{(100 * VIEW_SIZE) / field.side}%"
        style:left="{(-100 * field.corner[plane][0]) / field.side}%"
        style:top="{(-100 * field.corner[plane][1]) / field.side}%"
      >
        <canvas bind:this={canvases[plane].scan} width={VIEW_SIZE} height={VIEW_SIZE}></canvas>
        <canvas
          bind:this={canvases[plane].line}
          width={VIEW_SIZE * LINE_SCALE}
          height={VIEW_SIZE * LINE_SCALE}
        ></canvas>
      </div>
    </div>
  {/snippet}
  {#snippet controls(plane)}
    <input
      class="slider review-slider"
      type="range"
      class:review-slider-crossed={spans}
      style:--from={spans && share(plane, spans[plane].first - 0.5)}
      style:--to={spans && share(plane, spans[plane].last + 0.5)}
      style:--lesion={colour}
      min={field.from[plane]}
      max={field.from[plane] + field.side - 1}
      value={slices[plane]}
      aria-label={copy.slider[plane]}
      aria-valuetext={copy.slice(slices[plane] + 1, VIEW_SIZE)}
      oninput={(event) => (slices = { ...slices, [plane]: event.currentTarget.valueAsNumber })}
    />
  {/snippet}
  {#snippet key()}
    {#if review.lesion}
      <span>
        <i class="review-line" style:background={colour}></i>
        {copy.outline(volume)}
      </span>
    {:else}
      <span>{copy.none}</span>
    {/if}
  {/snippet}
</ScanPlanes>

<div class="review-more">
  {#if outline}
    <Disclosure summary={copy.correct}>
      <p class="review-note">{copy.correctBody}</p>
      <button
        type="button"
        class="review-button review-save"
        aria-disabled={saving || undefined}
        onclick={() => void save(outline)}
      >
        {saving ? copy.saving : copy.save}
      </button>
      <p class="review-note" role="status">{saveFailed ? copy.saveFailed : ''}</p>
    </Disclosure>
  {/if}
  {#if suggested}
    <Disclosure summary={copy.limits}>
      <p class="review-note">{copy.limitsBody}</p>
      <MethodsLink page="scanLesion" {lang} />
    </Disclosure>
  {/if}
</div>

<!-- A file refused twice is announced twice. -->
{#key review.refused}
  {#if review.refused}
    <p class="review-refused" role="alert">
      <strong>{copy.refused(review.refused.file)}</strong>
      {copy.problems[review.refused.problem]}
    </p>
  {/if}
{/key}

<div class="review-actions">
  {#if review.lesion}
    <button
      type="button"
      class="review-button review-button-primary"
      aria-describedby="{uid}-lead"
      aria-disabled={reading !== null || undefined}
      onclick={() => answer('use')}
    >
      {copy.use}
    </button>
  {/if}
  {#if searchable}
    <button
      type="button"
      class="review-button review-button-primary"
      aria-describedby="{uid}-lead"
      aria-disabled={reading !== null || undefined}
      onclick={() => answer('search')}
    >
      {copy.again}
    </button>
  {/if}
  <button
    type="button"
    class="review-button"
    aria-disabled={reading !== null || undefined}
    onclick={() => reading === null && input?.click()}
  >
    {copy.file}
  </button>
  <button
    type="button"
    class="review-button"
    aria-disabled={reading !== null || undefined}
    onclick={() => answer('ignore')}
  >
    {copy.ignore}
  </button>
  <span class="review-end">{@render children()}</span>
</div>
<p class="review-note" role="status">{reading ? copy.reading(reading) : ''}</p>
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
    if (file) answer(file);
  }}
/>

<style>
  @layer features {
    .review-lead {
      margin: var(--space-2) 0 var(--space-3);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
      text-wrap: pretty;
      overflow-wrap: anywhere;
    }
    .review-refused {
      margin: var(--space-3) 0 0;
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control);
      background: var(--surface-navigation);
      font-size: var(--text-ui);
      line-height: var(--lh-ui);
    }
    .review-refused strong {
      display: block;
      font-weight: 600;
      color: var(--danger);
      overflow-wrap: anywhere;
    }
    :global(.segmented.choice-group.review-alone) {
      display: none;
    }
    .review-field {
      position: absolute;
      inset: var(--scan-margin);
      overflow: hidden;
    }
    .review-grid {
      position: absolute;
      aspect-ratio: 1;
    }
    .review-grid canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .review-slider {
      display: block;
      width: calc(100% - 2 * 0.875rem);
      margin: var(--space-1) auto;
      --thumb: 14px;
    }
    /* The track takes the outline's colour where the slices cross it, from thumb centre to thumb centre. */
    .review-slider-crossed::-webkit-slider-runnable-track {
      height: 4px;
      background: var(--crossed);
    }
    .review-slider-crossed::-webkit-slider-thumb {
      margin-top: -5px;
    }
    .review-slider-crossed::-moz-range-track {
      height: 4px;
      background: var(--crossed);
    }
    .review-slider-crossed {
      --travel: (100% - var(--thumb));
      --start: calc(var(--thumb) / 2 + var(--from) * var(--travel));
      --end: calc(var(--thumb) / 2 + var(--to) * var(--travel));
      --crossed:
        linear-gradient(
          to right,
          transparent var(--start),
          var(--lesion) var(--start) var(--end),
          transparent var(--end)
        ),
        linear-gradient(var(--border-control), var(--border-control)) center / 100% 2px no-repeat;
    }
    .review-line {
      display: inline-block;
      width: 18px;
      height: 2px;
      border-radius: 1px;
    }
    .review-more {
      margin-top: var(--space-2);
    }
    .review-note {
      margin: var(--space-2) 0 0;
      font-size: var(--text-caption);
      line-height: var(--lh-caption);
      color: var(--text-secondary);
      text-wrap: pretty;
    }
    .review-note:empty {
      margin: 0;
    }
    .review-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin-top: var(--space-4);
    }
    .review-end {
      display: grid;
      margin-inline-start: auto;
    }
    .review-save {
      margin-block: var(--space-2);
    }
    .review-button {
      min-height: var(--control-height);
      padding: var(--space-1) var(--space-3);
      border: 1px solid transparent;
      border-radius: var(--radius-control);
      background: var(--surface-tonal);
      color: var(--text-primary);
      font-size: var(--text-ui);
      font-weight: 500;
      line-height: var(--lh-ui);
      cursor: pointer;
      transition: background-color var(--ui-transition) var(--ease-ui);
    }
    .review-button-primary {
      padding-inline: var(--space-4);
      background: var(--primary-fill);
      color: var(--primary-ink);
    }
    .review-button[aria-disabled='true'] {
      background: var(--surface-tonal);
      color: var(--text-secondary);
      cursor: default;
    }
    @media (hover: hover) and (pointer: fine) {
      .review-button:not([aria-disabled='true']):hover {
        background: var(--surface-tonal-hover);
      }
      .review-button-primary:not([aria-disabled='true']):hover {
        background: var(--primary-fill-hover);
      }
    }
    @media (pointer: coarse) {
      .review-button {
        min-height: 44px;
      }
      .review-slider {
        --thumb: 20px;
      }
      .review-slider-crossed::-webkit-slider-thumb {
        margin-top: -8px;
      }
    }
    @media (max-width: 520px) {
      :global(.segmented.choice-group.review-alone) {
        display: grid;
        grid-auto-flow: column;
        grid-auto-columns: 1fr;
        margin-bottom: var(--space-2);
      }
      .review-end {
        margin-inline-start: 0;
      }
      .review-actions {
        flex-direction: column;
        align-items: stretch;
      }
    }
  }
  @layer a11y {
    @media (prefers-contrast: more) {
      .review-button {
        border-color: var(--border-control);
      }
    }
  }
</style>
