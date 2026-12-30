<!--
  A lesion's outline on the reader's scan before the scan is built around it: SynthStroke's
  suggestion, or the reader's own mask file, on three planes they move, to use, replace or ignore.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { decimal, withUnit } from '../../lib/core/format.ts';
  import type * as scanWords from '../../lib/core/i18n/areas/scan.ts';
  import {
    largestSlices,
    outlineEdges,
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
  import Disclosure from '../../lib/ui/Disclosure.svelte';
  import { downloadBytes } from '../../lib/ui/download.ts';
  import ScanPlanes from './ScanPlanes.svelte';

  interface Props {
    lang: Language;
    words: (typeof scanWords.en)['dialog'];
    name: string;
    review: LesionReview;
    onAnswer: (answer: LesionAnswer) => void;
  }
  let { lang, words, name, review, onAnswer }: Props = $props();

  const uid = $props.id();
  const copy = $derived(words.lesion);
  const outline = $derived(review.lesion?.outline ?? null);
  // A new outline opens on its largest sections.
  const centre = $derived(review.centre);
  let slices = $derived(outline ? largestSlices(outline) : slicesThrough(centre));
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
    if (given instanceof File) reading = given.name;
    onAnswer(given);
  }

  let saving = $state(false);
  let saveFailed = $state(false);
  async function save(shown: Uint8Array) {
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

<p class="review-lead" id="{uid}-lead">
  {review.lesion?.from === 'file' ? copy.fromFile(review.lesion.file) : copy.search[review.search]}
</p>
{#if review.refused}
  <p class="review-refused" role="alert">
    <strong>{copy.refused(review.refused.file)}</strong>
    {copy.problems[review.refused.problem]}
  </p>
{/if}

<ScanPlanes label={words.view} names={words.planes} edges>
  {#snippet layers(plane)}
    <canvas
      bind:this={canvases[plane].scan}
      class="review-layer"
      width={VIEW_SIZE}
      height={VIEW_SIZE}
    ></canvas>
    <canvas
      bind:this={canvases[plane].line}
      class="review-layer"
      width={VIEW_SIZE * LINE_SCALE}
      height={VIEW_SIZE * LINE_SCALE}
    ></canvas>
  {/snippet}
  {#snippet controls(plane)}
    <input
      class="slider review-slider"
      type="range"
      min="0"
      max={VIEW_SIZE - 1}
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

<Disclosure summary={copy.limits}>
  <p class="review-limits">{copy.limitsBody}</p>
</Disclosure>

<div class="review-actions">
  {#if review.lesion}
    <button
      type="button"
      class="review-button review-button-primary"
      aria-describedby="{uid}-lead"
      disabled={reading !== null}
      onclick={() => answer('use')}
    >
      {copy.use}
    </button>
  {/if}
  <button
    type="button"
    class="review-button"
    disabled={reading !== null}
    onclick={() => input?.click()}
  >
    {copy.file}
  </button>
  <button
    type="button"
    class="review-button"
    disabled={reading !== null}
    onclick={() => answer('ignore')}
  >
    {copy.ignore}
  </button>
  {#if outline}
    <button
      type="button"
      class="review-button review-button-quiet"
      disabled={saving}
      onclick={() => void save(outline)}
    >
      {saving ? copy.saving : copy.save}
    </button>
  {/if}
</div>
<p class="review-note" role="status">
  {reading ? copy.reading(reading) : saveFailed ? copy.saveFailed : ''}
</p>
{#if outline && !reading}<p class="review-note">{copy.correct}</p>{/if}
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
      margin: 0 0 var(--space-3);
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
    .review-layer {
      position: absolute;
      inset: var(--scan-margin);
      width: calc(100% - 2 * var(--scan-margin));
      height: calc(100% - 2 * var(--scan-margin));
    }
    .review-slider {
      display: block;
      width: calc(100% - 2 * 0.875rem);
      margin: var(--space-1) auto;
    }
    .review-line {
      display: inline-block;
      width: 18px;
      height: 2px;
      border-radius: 1px;
    }
    .review-limits,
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
      margin-top: var(--space-3);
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
    .review-button:disabled {
      background: var(--surface-tonal);
      color: var(--text-secondary);
      cursor: default;
    }
    .review-button-quiet,
    .review-button-quiet:disabled {
      background: none;
      color: var(--text-secondary);
      font-weight: 400;
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    @media (hover: hover) and (pointer: fine) {
      .review-button:enabled:hover {
        background: var(--surface-tonal-hover);
      }
      .review-button-primary:enabled:hover {
        background: var(--primary-fill-hover);
      }
      .review-button-quiet:enabled:hover {
        background: none;
        color: var(--text-primary);
      }
    }
    @media (pointer: coarse) {
      .review-button {
        min-height: 44px;
      }
    }
    @media (max-width: 520px) {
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
