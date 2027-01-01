<!--
  Fixture for the stage keys tests: the stage host as the Stage region renders it, with the variables
  the overlay writes, the keys and, when given an engine, the orientation gizmo. Not shipped.
-->
<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import type { Legend } from '../../lib/core/state/paint.ts';
  import type { FakeEngine } from '../../lib/engine/fake.ts';
  import type { Media } from '../../lib/state/media.svelte.ts';
  import type { StageLayout } from '../../lib/state/stage-layout.svelte.ts';
  import type { Language, LoadStatus, SurfaceColor } from '../../lib/types/index.ts';
  import OrientationGizmo from './OrientationGizmo.svelte';
  import StageKeys from './StageKeys.svelte';
  import './stage-vars.css';
  import type { ColoredNetworks, KeySources } from './stage-keys.ts';

  interface Props {
    stage: StageLayout;
    /** Reactive, so a test can change what the stage shows. */
    live: {
      lang: Language;
      status: LoadStatus;
      surfaceColor: SurfaceColor;
      atlas?: string;
      borders?: string | null;
      networks: ColoredNetworks | null;
      cabNp: ColoredNetworks | null;
      legend: Legend | null;
      directionShown: boolean;
      maps?: KeySources['maps'];
      media: Pick<Media, 'phone' | 'sideways' | 'coarsePointer'>;
      touring?: boolean;
    };
    onPaintPick?: (id: string | null) => void;
    networkMatrix?: boolean;
    onPlateAction?: ComponentProps<typeof StageKeys>['onPlateAction'];
    /** The stage's size in CSS pixels. */
    width?: number;
    height?: number;
    /** Receives `keys.model`, which the snapshot reads. */
    handle?: { model?: StageKeys['model'] };
    gizmo?: FakeEngine;
  }

  let keys: StageKeys;

  let {
    stage,
    live,
    onPaintPick = () => {},
    networkMatrix = false,
    onPlateAction,
    width = 1200,
    height = 800,
    handle,
    gizmo,
  }: Props = $props();

  $effect(() => {
    if (handle) handle.model = () => keys.model();
  });
</script>

<main
  id="viewport"
  tabindex="-1"
  style:width="{width}px"
  style:height="{height}px"
  style:--stage-gutter="12px"
  style:--vis-top="0px"
  style:--vis-right="0px"
  style:--vis-bottom="0px"
  style:--vis-left="0px"
  style:--dock-height="38px"
  style:--key-top="0px"
  style:--key-right="0px"
>
  <canvas id="stage-canvas" tabindex="0" aria-label="Brain model"></canvas>
  {#if gizmo}
    <OrientationGizmo
      engine={gizmo}
      {stage}
      lang={live.lang}
      ready
      viewName="oblique"
      commands={{ chooseView: () => {}, resetView: () => {} }}
    />
  {/if}
  <StageKeys
    bind:this={keys}
    {stage}
    media={live.media}
    touring={live.touring}
    lang={live.lang}
    status={live.status}
    surfaceColor={live.surfaceColor}
    atlas={live.atlas}
    borders={live.borders}
    networks={live.networks}
    cabNp={live.cabNp}
    legend={live.legend}
    directionShown={live.directionShown}
    maps={live.maps}
    {onPaintPick}
    {networkMatrix}
    {onPlateAction}
  />
</main>

<style>
  @layer features {
    main {
      position: relative;
      overflow: hidden;
      background: var(--scene-background);
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
  }
</style>
