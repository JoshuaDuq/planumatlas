import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeEach, describe, it, vi } from 'vitest';
import { LineBasicMaterial, Matrix4, Mesh } from 'three';
import type { Material, Object3D } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { readDiffusionAsset } from '../core/assets/diffusion-assets.ts';
import { tractCatalog } from '../core/diffusion/catalogs.ts';
import { t } from '../core/i18n/index.ts';
import type { LoadProgress } from '../types/index.ts';
import type { Engine } from './api.ts';
import { createEngine } from './index.ts';
import { cutSamples, programKinds } from './programs-ahead.ts';
import { GeometryJobs } from './model/geometry-jobs.ts';
import { BrainSections } from './slices/sections.ts';
import { SolidSections } from './tissues/solid-sections.ts';
import { createMriUniforms } from './render/mri-material.ts';
import { modelDirectory, publishedLoader, readManifest } from './model/test-support.ts';
import type { Outlined } from './render/scene.ts';

// The unit files share one module cache (isolate: false): import this file's modules afresh under its
// mocks, and leave none built on them to the next file.
vi.hoisted(() => vi.resetModules());
afterAll(() => {
  vi.resetModules();
});

// The renderer needs a GL context, the model's files come from disk, and the scene and the overlay's
// geometry are spied on: this is the facade's wiring, not the drawing.
const stage = vi.hoisted(() => ({
  outlined: [] as (Outlined | undefined)[],
  attributes: new Map<string, string>(),
  overlap: null as unknown,
  overlayVisible: [] as boolean[],
  warmFails: false,
  scene: null as import('three').Scene | null,
  controls: null as { minPolarAngle: number; maxPolarAngle: number } | null,
  mriAppearance: [] as boolean[],
  rendererDisposed: 0,
  model: null as import('./model/brain-atlas.ts').BrainAtlas | null,
  compiled: [] as Object3D[],
  /** The layers in the model when each compile was asked for. */
  compiledLayers: [] as string[][],
  /** Whether each compiled root was on the stage when its compile was asked for. */
  compiledOnStage: [] as boolean[],
  /** Holds each compile while set. */
  compileHeld: null as Promise<void> | null,
  /** Redraws asked for while the internal anatomy was shown but not yet compiled. */
  uncompiledDraws: 0,
  /** Holds the internal anatomy's download while set. */
  detailHeld: null as Promise<void> | null,
  /** Holds the cortex's download while set. */
  cortexHeld: null as Promise<void> | null,
  /** Which programs the browser refuses: those met as the cortex is first drawn, or once it is on the stage. */
  refused: null as 'cortex' | 'internal' | null,
  /** The layers in the model each time the light rig and its environment were made. */
  litWith: [] as string[][],
}));

vi.mock('three', async (importOriginal) => {
  const original = await importOriginal<typeof import('three')>();
  class FakeRenderer {
    domElement = Object.assign(new EventTarget(), {
      style: {} as Record<string, string>,
      tabIndex: -1,
      clientHeight: 600,
      setAttribute(name: string, value: string) {
        stage.attributes.set(name, value);
      },
      remove() {},
      ownerDocument: new EventTarget(),
      getRootNode: () => new EventTarget(),
      setPointerCapture() {},
      releasePointerCapture() {},
      hasPointerCapture: () => false,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    });
    ratio = 1;
    toneMapping = 0;
    getContext = () => ({ isContextLost: () => false, getExtension: () => null });
    properties = {
      get: () => ({
        programs: new Map([
          [
            '',
            {
              getUniforms() {},
              diagnostics: {
                runnable: stage.refused !== (stage.model?.group.parent ? 'internal' : 'cortex'),
              },
            },
          ],
        ]),
      }),
    };
    setPixelRatio = (ratio: number) => {
      this.ratio = ratio;
    };
    getPixelRatio = () => this.ratio;
    setOpaqueSort() {}
    setTransparentSort() {}
    setSize() {}
    initRenderTarget() {}
    setAnimationLoop() {}
    dispose() {
      stage.rendererDisposed++;
    }
    forceContextLoss() {}
  }
  return { ...original, WebGLRenderer: FakeRenderer };
});

// The studio environment is drawn on the GPU.
vi.mock('../core/assets/diffusion-assets.ts', async () => {
  const { readPublishedDiffusion } = await import('./diffusion/test-support.ts');
  return { readDiffusionAsset: vi.fn(readPublishedDiffusion) };
});

vi.mock('./render/lighting.ts', () => ({
  prepareEnvironment: () => undefined,
  disposeEnvironment: () => {},
  createAnatomicalLighting: () => {
    stage.litWith.push([...(stage.model?.layers.keys() ?? [])]);
    return { texture: null, dispose() {} };
  },
}));

vi.mock('./render/scene.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('./render/scene.ts')>();
  return {
    ...original,
    createScene: (...args: Parameters<typeof original.createScene>) => {
      const scene = original.createScene(...args);
      return new Proxy(scene, {
        get(target, key) {
          if (key === 'setOutlined') {
            return (outlined?: Outlined) => {
              stage.outlined.push(outlined);
              target.setOutlined(outlined);
            };
          }
          if (key === 'setMriAppearance') {
            return (active: boolean) => {
              stage.mriAppearance.push(active);
              target.setMriAppearance(active);
            };
          }
          if (key === 'scene') stage.scene = target.scene;
          if (key === 'controls') stage.controls = target.controls;
          if (key === 'compile') {
            return (root: Object3D) => {
              stage.compiled.push(root);
              stage.compiledLayers.push([...(stage.model?.layers.keys() ?? [])]);
              stage.compiledOnStage.push(root.parent !== null);
              return stage.compileHeld ?? Promise.resolve();
            };
          }
          if (key === 'invalidate') {
            return () => {
              const learning = stage.model?.layers.get('learning')?.scene;
              const compiled = stage.compiledLayers.some((layers) => layers.includes('learning'));
              if (learning?.visible && stage.model!.group.parent && !compiled)
                stage.uncompiledDraws++;
              target.invalidate();
            };
          }
          if (key === 'warmOutlines') {
            return async () => {
              if (stage.warmFails) throw new Error('The outline programs did not compile.');
            };
          }
          return Reflect.get(target, key) as unknown;
        },
      });
    },
  };
});

vi.mock('./model/brain-atlas.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('./model/brain-atlas.ts')>();
  class FromDisk extends original.BrainAtlas {
    static override async load(
      _url: string | URL,
      atlas?: string,
      options?: import('./model/brain-atlas.ts').LoadOptions,
    ): Promise<InstanceType<typeof original.BrainAtlas>> {
      const published = publishedLoader(modelDirectory('cdmd'));
      const manifest = readManifest('cdmd');
      // As the real load does: the manifest is handed over before any layer is asked for.
      options?.onManifest?.(manifest);
      const model = new original.BrainAtlas(manifest, {
        async loadAsync(file, onProgress) {
          await (file === 'learning.glb' ? stage.detailHeld : stage.cortexHeld);
          const scene = await published.loadAsync(file);
          onProgress?.({ loaded: 1, total: 1 });
          return scene;
        },
      });
      stage.model = model;
      await model.initialize(atlas, options);
      return model;
    }
  }
  return { ...original, BrainAtlas: FromDisk };
});

// The overlap's geometry is a file only the browser project fetches; its outline is the subject here.
vi.mock('./comparison/overlay.ts', async () => {
  const { Group } = await import('three');
  return {
    createComparisonOverlay: () => {
      const group = new Group();
      let active = false;
      return {
        group,
        get outlined() {
          return active && group.visible ? [stage.overlap as Object3D] : [];
        },
        async highlight() {
          active = true;
          return true;
        },
        clear() {
          active = false;
        },
        setVisible(visible: boolean) {
          group.visible = visible;
          stage.overlayVisible.push(visible);
        },
        dispose() {},
      };
    },
  };
});

beforeEach(() => {
  stage.outlined = [];
  stage.attributes.clear();
  stage.overlap = new Mesh();
  stage.overlayVisible = [];
  stage.warmFails = false;
  stage.refused = null;
  stage.mriAppearance = [];
  stage.rendererDisposed = 0;
  stage.model = null;
  stage.compiled = [];
  stage.compiledLayers = [];
  stage.compiledOnStage = [];
  stage.compileHeld = null;
  stage.uncompiledDraws = 0;
  stage.detailHeld = null;
  stage.cortexHeld = null;
  stage.litWith = [];
  vi.spyOn(EffectComposer.prototype, 'render').mockImplementation(() => {});
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('document', { documentElement: {} });
  vi.stubGlobal('location', { href: 'http://localhost/' });
  vi.stubGlobal('getComputedStyle', () => ({
    getPropertyValue: (name: string) => (name === '--scene-exposure' ? '1' : '#808080'),
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function boot(onProgress?: (progress: LoadProgress) => void): Promise<Engine> {
  const host = Object.assign(new EventTarget(), {
    prepend() {},
    getBoundingClientRect: () => ({ width: 800, height: 600 }),
  });
  return createEngine({
    host: host as unknown as HTMLElement,
    manifestUrl: 'http://localhost/models/cdmd/manifest.json',
    theme: 'light',
    ...(onProgress && { onProgress }),
  });
}

const GEOMETRY = { file: 'atlas-overlaps.glb', sha256: '0'.repeat(64) };

describe('the engine facade', () => {
  it('words the canvas in the reader’s language, and as the reference when it is shown alone', async () => {
    const engine = await boot();
    engine.present({ lang: 'fr', referenceOnly: false });
    assert.equal(stage.attributes.get('aria-label'), t('fr', 'viewport').canvasLabel);
    assert.equal(stage.attributes.get('aria-roledescription'), t('fr', 'viewport').canvasRole);
    engine.present({ lang: 'en', referenceOnly: true });
    assert.equal(stage.attributes.get('aria-label'), t('en', 'diffusion').nativeCanvas);
    assert.equal(stage.attributes.get('aria-roledescription'), t('en', 'viewport').canvasRole);
    engine.dispose();
  });

  it('redraws nothing for a presentation or a comparison visibility the stage already shows', async () => {
    const engine = await boot();
    engine.present({ lang: 'en', referenceOnly: false });
    assert.equal(stage.attributes.get('aria-label'), t('en', 'viewport').canvasLabel);
    stage.outlined = [];
    engine.present({ lang: 'en', referenceOnly: false });
    engine.comparison.setVisible(true);
    assert.equal(stage.outlined.length, 0);
    assert.deepEqual(stage.overlayVisible, []);
    engine.present({ lang: 'fr', referenceOnly: false });
    assert.equal(stage.outlined.length, 1, 'a new language is a new presentation');
    engine.dispose();
  });

  it('draws the overlap in place of the selection, and puts the selection back when it is hidden', async () => {
    const engine = await boot();
    const region = engine.model.manifest.regions.find(
      (candidate) => candidate.kind === 'cortex' && candidate.atlas === engine.model.settings.atlas,
    )!;
    engine.model.select(region.id);
    const drawn = () => stage.outlined.at(-1)!;
    assert.equal(drawn().selected!.length, 1, 'the selection is outlined');
    assert.equal(await engine.comparison.highlight('overlap', GEOMETRY), true);
    assert.deepEqual(drawn().selected, [stage.overlap], 'the overlap replaces the selection');
    // Opening a cut hides the overlay; the outline must follow without another model change.
    stage.outlined = [];
    engine.comparison.setVisible(false);
    assert.deepEqual(stage.overlayVisible, [false]);
    assert.equal(stage.outlined.length, 1, 'setVisible redraws the outline itself');
    assert.equal(drawn().selected!.length, 1);
    assert.notDeepEqual(drawn().selected, [stage.overlap]);
    engine.comparison.setVisible(true);
    assert.deepEqual(drawn().selected, [stage.overlap]);
    engine.comparison.clear();
    assert.notDeepEqual(drawn().selected, [stage.overlap]);
    engine.dispose();
  });

  it('keeps every model change in one change event with the cut’s state beside it', async () => {
    const engine = await boot();
    const changes: unknown[] = [];
    engine.on('change', (change) => changes.push(change));
    engine.model.setHemisphere('left');
    const last = changes.at(-1) as { model: { hemisphere: string }; sections: { mode: string } };
    assert.equal(last.model.hemisphere, 'left');
    assert.equal(last.sections.mode, 'off');
    engine.dispose();
  });

  it('publishes MRI crosshair moves without redrawing an uncut stage', async () => {
    const engine = await boot();
    const positions: number[] = [];
    engine.on('change', ({ sections }) => positions.push(sections.crosshair[2]));
    stage.outlined = [];
    engine.sections.setCrosshair([0, 0, 1]);
    engine.sections.setCrosshair([0, 0, 2]);
    assert.deepEqual(positions, [1, 2]);
    assert.equal(stage.outlined.length, 0);
    engine.dispose();
  });

  it('sends the cut’s programs ahead in parts, each after the page has had a turn', async () => {
    vi.stubGlobal('requestIdleCallback', () => 0);
    vi.stubGlobal('cancelIdleCallback', () => {});
    const engine = await boot();
    const solids = Array.from({ length: 110 }, () => new Mesh());
    vi.spyOn(BrainSections.prototype, 'prefetch').mockResolvedValue();
    vi.spyOn(SolidSections.prototype, 'programSamples').mockReturnValue(solids);
    const own = cutSamples(programKinds(stage.model!)).length;
    const atStart = stage.compiled.length;
    const parts = () => stage.compiled.slice(atStart);
    vi.useFakeTimers();
    try {
      let done = false;
      void engine.sections.prefetch().then(() => (done = true));
      const sizes: number[] = [];
      for (let turn = 0; !done && turn < 20; turn++) {
        // Nothing more is sent until the page's next turn, and one part in it.
        await Promise.resolve();
        assert.equal(parts().length, sizes.length);
        await vi.runOnlyPendingTimersAsync();
        if (parts().length > sizes.length) sizes.push(parts().at(-1)!.children.length);
        assert.equal(parts().length, sizes.length);
      }
      assert.ok(done);
      assert.ok(sizes.length >= 3 && Math.max(...sizes) <= 48, `parts of ${sizes.join(', ')}`);
      // Every sample once, in the order one compile would have taken them.
      const sent = parts().flatMap((part) => part.children);
      assert.equal(sent.length, own + solids.length);
      assert.deepEqual(sent.slice(own), solids);
      assert.ok(parts().every((part) => part.parent === null));
    } finally {
      vi.useRealTimers();
    }
  });

  it('has a cut opened before its prefetch wait for its programs', async () => {
    vi.stubGlobal('requestIdleCallback', () => 0);
    vi.stubGlobal('cancelIdleCallback', () => {});
    const engine = await boot();
    const solids = [new Mesh()];
    vi.spyOn(SolidSections.prototype, 'programSamples').mockReturnValue(solids);
    const prefetch = vi
      .spyOn(BrainSections.prototype, 'prefetch')
      .mockReturnValue(new Promise(() => {}));
    void engine.sections.prefetch();
    const { tissues } = prefetch.mock.contexts[0] as BrainSections;
    await engine.compilePrograms();
    let compiled!: () => void;
    stage.compileHeld = new Promise((resolve) => (compiled = resolve));
    let opened = false;
    const opening = tissues.beforeCut().then(() => (opened = true));
    await vi.waitFor(() =>
      assert.ok(stage.compiled.some((part) => part.children.includes(solids[0]!))),
    );
    assert.equal(opened, false);
    compiled();
    await opening;
    engine.dispose();
  });

  it('sends no more of the cut’s programs once the engine is disposed', async () => {
    vi.stubGlobal('requestIdleCallback', () => 0);
    vi.stubGlobal('cancelIdleCallback', () => {});
    const engine = await boot();
    vi.spyOn(BrainSections.prototype, 'prefetch').mockResolvedValue();
    vi.spyOn(SolidSections.prototype, 'programSamples').mockReturnValue(
      Array.from({ length: 110 }, () => new Mesh()),
    );
    const atStart = stage.compiled.length;
    vi.useFakeTimers();
    try {
      const prefetched = engine.sections.prefetch();
      await vi.runOnlyPendingTimersAsync();
      assert.equal(stage.compiled.length, atStart + 1);
      engine.dispose();
      await vi.runAllTimersAsync();
      await prefetched;
      assert.equal(stage.compiled.length, atStart + 1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('compiles a first Focus’s, T1 colour’s and Tracts tab’s programs at idle, drawing nothing new', async () => {
    const idle: (() => void)[] = [];
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => idle.push(callback));
    vi.stubGlobal('cancelIdleCallback', () => {});
    const engine = await boot();
    const meshes = stage.model!.visibleMeshes;
    const drawn = () =>
      meshes.map(({ material }) => [material.transparent, material.customProgramCacheKey()]);
    const before = drawn();
    const atStart = stage.compiled.length;
    const internal = stage.model!.layers.get('learning')!.scene;
    assert.ok(
      stage.compiled.every((root) => root === stage.model!.group || root === internal),
      'until the page is idle, only what is drawn is compiled',
    );
    for (const run of idle.splice(0)) run();
    await vi.waitFor(() => assert.equal(stage.compiled.length, atStart + 1));
    const samples = stage.compiled.at(-1)!;
    assert.equal(samples.parent, null, 'the samples are not on the stage');
    const compiled = samples.children.map((child) => (child as Mesh).material as Material);
    const key = (kind: (region: string) => boolean) =>
      meshes
        .find((mesh) => kind(mesh.userData['kind'] as string))!
        .material.customProgramCacheKey();
    const cortex = key((kind) => kind === 'cortex');
    const deep = key((kind) => kind !== 'cortex' && kind !== 'non-region');
    const has = (transparent: boolean, programKey: string) =>
      compiled.some(
        (material) =>
          material.transparent === transparent && material.customProgramCacheKey() === programKey,
      );
    assert.ok(has(true, cortex), 'Focus sees through the cortex');
    assert.ok(has(true, deep), 'and through what lies under it');
    const passes = (programKey: string) =>
      compiled
        .filter(
          (material) => material.transparent && material.customProgramCacheKey() === programKey,
        )
        .map((material) => material.forceSinglePass);
    assert.deepEqual(passes(cortex), [true], 'the cortex in one pass, behind its depth');
    assert.deepEqual(passes(deep), [false], 'a deep ghost in two');
    assert.ok(has(false, `${cortex}-mri-surface-mid-thickness`), 'the T1 colour scans the cortex');
    assert.ok(has(false, `${deep}-mri-surface-inside`), 'and the deep structures');
    assert.equal(compiled.filter((material) => material instanceof LineBasicMaterial).length, 2);
    assert.deepEqual(drawn(), before, 'what is drawn keeps its materials');
    engine.dispose();
  });

  it('FACADE-40 draws the cortex while the internal anatomy downloads, and starts only once that is in', async () => {
    let release!: () => void;
    stage.detailHeld = new Promise((resolve) => (release = resolve));
    const reported: LoadProgress[] = [];
    let started = false;
    const starting = boot((progress) => reported.push(progress)).then((engine) => {
      started = true;
      return engine;
    });
    await vi.waitFor(() => assert.ok(reported.some((progress) => progress.internal)));
    assert.equal(
      stage.scene!.children.includes(stage.model!.group),
      true,
      'the cortex is on stage',
    );
    assert.deepEqual(stage.compiledLayers[0], ['destrieux'], 'its programs compiled on their own');
    assert.equal(stage.compiledOnStage[0], false, 'before it is on the stage');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(started, false, 'the engine is not handed over while the internal anatomy loads');
    assert.equal(stage.model!.layers.has('learning'), false);
    release();
    const engine = await starting;
    assert.deepEqual(stage.compiledLayers.at(-1)!.sort(), ['destrieux', 'learning']);
    assert.equal(stage.uncompiledDraws, 0, 'the internal anatomy is not drawn before it compiles');
    assert.ok(
      stage.model!.layers.get('learning')!.meshes.every((mesh) => mesh.geometry.boundsTree),
    );
    engine.dispose();
  });

  it('sends the internal anatomy’s programs behind the cortex’s, before its geometry is indexed', async () => {
    let release!: () => void;
    stage.detailHeld = new Promise((resolve) => (release = resolve));
    const starting = boot();
    await vi.waitFor(() => assert.equal(stage.compiled.length, 1));
    assert.equal(stage.compiled[0], stage.model!.group, 'the cortex’s are sent on their own');
    release();
    const engine = await starting;
    const { group, layers } = stage.model!;
    assert.deepEqual(stage.compiled.slice(0, 3), [group, layers.get('learning')!.scene, group]);
    assert.deepEqual(
      stage.compiledLayers[1],
      ['destrieux'],
      'while the layer is not yet in the model',
    );
    assert.equal(stage.compiledOnStage[1], false, 'and its meshes are not on the stage');
    assert.equal(stage.uncompiledDraws, 0);
    engine.dispose();
  });

  it('holds the internal anatomy’s programs until the cortex’s are sent, when its materials come first', async () => {
    let release!: () => void;
    stage.cortexHeld = new Promise((resolve) => (release = resolve));
    // A layer's geometry is indexed right after its materials are handed over.
    const indexed = vi.spyOn(GeometryJobs.prototype, 'bvhs');
    const starting = boot();
    await vi.waitFor(() => assert.equal(indexed.mock.calls.length, 1));
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(stage.compiled, [], 'nothing is sent ahead of the cortex');
    release();
    const engine = await starting;
    const { group, layers } = stage.model!;
    assert.deepEqual(stage.compiled.slice(0, 3), [group, layers.get('learning')!.scene, group]);
    engine.dispose();
  });

  it('lights the stage from the manifest when this thread is idle before the cortex is in, once', async () => {
    // Idle at once: the cortex is still on its way.
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
      queueMicrotask(callback);
      return 1;
    });
    vi.stubGlobal('cancelIdleCallback', () => {});
    (await boot()).dispose();
    // Made before a layer was in, and not again when the cortex was drawn.
    assert.deepEqual(stage.litWith, [[]]);
  });

  it('lights the stage as the cortex is drawn when this thread was not idle before it, once', async () => {
    const idle: (() => void)[] = [];
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => idle.push(callback));
    vi.stubGlobal('cancelIdleCallback', () => {});
    const engine = await boot();
    assert.equal(stage.litWith.length, 1);
    assert.ok(stage.litWith[0]!.includes('destrieux'));
    for (const run of idle.splice(0)) run();
    assert.equal(stage.litWith.length, 1);
    engine.dispose();
  });

  it('FACADE-40 a start that fails while the cortex compiles draws and reports nothing more', async () => {
    let fail!: (error: Error) => void;
    stage.detailHeld = new Promise((_resolve, reject) => (fail = reject));
    let compiled!: () => void;
    stage.compileHeld = new Promise((resolve) => (compiled = resolve));
    const reported: LoadProgress[] = [];
    const starting = boot((progress) => reported.push(progress));
    await vi.waitFor(() => assert.equal(stage.compiled.length, 1));
    fail(new Error('learning.glb: HTTP 404'));
    await assert.rejects(starting, /HTTP 404/);
    const heard = reported.length;
    compiled();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(stage.model!.group.parent, null, 'the cortex is not put on the stage');
    assert.equal(reported.length, heard, 'no progress after the failure');
    assert.equal(stage.compiled.length, 1);
    assert.equal(stage.model!.disposed, true);
  });

  it('places a lesion over the visual-field map, whose readings wait until it is placed', async () => {
    const engine = await boot();
    const readings: unknown[] = [];
    const points: unknown[] = [];
    engine.on('visualFieldPoint', (event) => readings.push(event));
    engine.on('lesionPoint', (event) => points.push(event));
    engine.visualField.show({ dot: null });
    engine.visualField.setProbing(true);
    const click = () => {
      for (const type of ['pointerdown', 'pointerup']) {
        engine.canvas.dispatchEvent(
          Object.assign(new Event(type), {
            isPrimary: true,
            pointerId: 1,
            pointerType: 'mouse',
            button: 0,
            clientX: 400,
            clientY: 300,
          }),
        );
      }
    };
    click();
    assert.equal(readings.length, 1);
    engine.lesion.setPlacing(true);
    click();
    assert.equal(points.length, 1);
    assert.equal(readings.length, 1);
    engine.lesion.setPlacing(false);
    click();
    assert.equal(readings.length, 2);
    engine.dispose();
  });

  it('draws the visual-field pair from near level, without the sphere and the streamlines, until a cut opens', async () => {
    const engine = await boot();
    const drawn = () => ({
      tilt: [stage.controls!.minPolarAngle, stage.controls!.maxPolarAngle],
      hidden: stage.scene!.children.filter(({ visible }) => !visible).length,
    });
    const { hidden } = drawn();
    engine.visualField.show({ dot: null });
    assert.deepEqual(drawn(), { tilt: [Math.PI / 4, (3 * Math.PI) / 4], hidden: hidden + 2 });
    stage.model!.setCutState({ atlas: 'aseg', active: true });
    assert.deepEqual(drawn(), { tilt: [0, Math.PI], hidden });
    engine.dispose();
  });

  it('draws the tract reference alone beside an exploded brain, and no lesion with it', async () => {
    const engine = await boot();
    await engine.tracts.setActive(true);
    engine.tracts.setOverlay(true);
    const drawn = () => [engine.tracts.streamlinesVisible, engine.lesion.drawn];
    assert.deepEqual(drawn(), [true, true]);
    engine.present({ lang: 'en', referenceOnly: true });
    assert.deepEqual(drawn(), [true, false]);
    engine.model.setExploded(true);
    assert.deepEqual(drawn(), [true, false]);
    engine.present({ lang: 'en', referenceOnly: false });
    assert.deepEqual(drawn(), [false, false]);
    engine.dispose();
  });

  it('leaves the exploded view alone when a lesion tract lands after it was cleared', async () => {
    const engine = await boot();
    const [bundle] = tractCatalog('cdmd').bundles;
    const { readPublishedDiffusion } = await import('./diffusion/test-support.ts');
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    vi.mocked(readDiffusionAsset).mockImplementation(async (file) => {
      if (file === bundle!.file) await held;
      return readPublishedDiffusion(file);
    });
    engine.model.setExploded(true);
    const shown = engine.lesion.showTract(bundle!.id, { centre: [0, 0, 0], radius: 10 });
    engine.lesion.clearTract();
    release();
    await shown;
    vi.mocked(readDiffusionAsset).mockImplementation(readPublishedDiffusion);
    assert.equal(engine.model.settings.exploded, true);
    engine.dispose();
  });

  describe('a stroke case picked', () => {
    /** An engine with one case drawn, its cohort and masks read, and the lesions on its stage. */
    async function drawn() {
      const directory = modelDirectory('cdmd');
      vi.stubGlobal('fetch', async (url: URL) => {
        const file = new URL(String(url)).pathname.split('/').pop()!;
        return new Response(await readFile(new URL(file, directory)));
      });
      const engine = await boot();
      const meshes = () => {
        const found: string[] = [];
        stage.scene!.traverse((object) => object instanceof Mesh && found.push(object.uuid));
        return found;
      };
      const anatomy = new Set(meshes());
      const lesions = () => meshes().filter((uuid) => !anatomy.has(uuid));
      const { cases } = await engine.strokeCases.cases();
      const [first, second] = [...cases].sort((a, b) => a.runs[1] - b.runs[1]).map(({ id }) => id);
      await engine.strokeCases.show([first!]);
      assert.equal(lesions().length, 1);
      return { engine, lesions, first: first!, second: second! };
    }
    /** Everything already waiting has run, but the page has not had a turn: the press is not drawn yet. */
    const beforeTheNextTurn = async () => {
      for (let i = 0; i < 50; i++) await Promise.resolve();
    };

    it('builds its surfaces only after the page has had a turn', async () => {
      const { engine, lesions, first, second } = await drawn();
      const before = lesions();
      const shown = engine.strokeCases.show([first, second]);
      await beforeTheNextTurn();
      assert.deepEqual(lesions(), before);
      await shown;
      assert.ok(lesions().length >= 2 && !lesions().includes(before[0]!));
      engine.dispose();
    });

    it('is not drawn when another is picked, or the choice cleared, before its surfaces are built', async () => {
      const { engine, lesions, first, second } = await drawn();
      const before = lesions();
      const overtaken = engine.strokeCases.show([first, second]);
      await beforeTheNextTurn();
      const latest = engine.strokeCases.show([second]);
      await overtaken;
      assert.deepEqual(lesions(), before, 'the overtaken pair is never drawn');
      await latest;
      assert.equal(lesions().length, 1);
      const cleared = engine.strokeCases.show([first]);
      await beforeTheNextTurn();
      await engine.strokeCases.show([]);
      await cleared;
      assert.deepEqual(lesions(), []);
      engine.dispose();
    });

    it('is not drawn on an anatomy closed before its surfaces are built', async () => {
      const { engine, lesions, second } = await drawn();
      const shown = engine.strokeCases.show([second]);
      await beforeTheNextTurn();
      engine.dispose();
      await shown;
      assert.deepEqual(lesions(), []);
    });
  });

  it('rejects when the outline programs cannot be compiled, freeing the scene and the model', async () => {
    stage.warmFails = true;
    await assert.rejects(boot(), /outline programs did not compile/);
    assert.equal(stage.rendererDisposed, 1);
    assert.equal(stage.model!.disposed, true);
  });

  it.each(['cortex', 'internal'] as const)(
    'BOOT-38 rejects when the browser refuses a program of the %s anatomy, freeing the scene and the model',
    async (refused) => {
      stage.refused = refused;
      await assert.rejects(boot(), { code: 'shader-failed' });
      assert.equal(stage.rendererDisposed, 1);
      assert.equal(stage.model!.disposed, true);
    },
  );

  it('opens with the cut hidden, and keeps the scan under a paint, though not under the reference', async () => {
    const engine = await boot();
    const cut = stage.scene!.children.find((child) => child.name === 'GPU labelled brain sections');
    assert.equal(cut?.visible, false, 'no cut is drawn until one is chosen');
    stage.model!.setMriAnatomy({
      mriUniforms: createMriUniforms({
        texture: null,
        worldToVoxel: new Matrix4(),
        volume: { shape: [1, 1, 1] },
      }),
    });
    engine.model.setSurfaceColor('mri');
    assert.equal(stage.mriAppearance.at(-1), true);
    const region = engine.model.manifest.regions.find((candidate) => candidate.kind === 'cortex')!;
    engine.model.setPaint({ id: 'paint', colors: new Map([[region.id, [1, 2, 3] as const]]) });
    assert.equal(stage.mriAppearance.at(-1), true, 'a paint is drawn over the scan');
    engine.present({ lang: 'en', referenceOnly: true });
    assert.equal(stage.mriAppearance.at(-1), false, 'the reference shows no scan');
    engine.present({ lang: 'en', referenceOnly: false });
    assert.equal(stage.mriAppearance.at(-1), true);
    engine.dispose();
  });
});
