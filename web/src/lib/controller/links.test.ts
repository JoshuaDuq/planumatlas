import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_DISPLAY } from '../state/display-state.ts';
import { createLinkWriter } from '../core/state/link-writer.ts';
import { createSceneCommands } from '../core/state/scene-commands.ts';
import { decodeState, encodeState } from '../core/state/url-state.ts';
import { SCAN_ANATOMY } from '../core/assets/local-anatomy.ts';
import { judgeLostFile } from '../core/assets/lost-file.svelte.ts';
import { AssetError } from '../core/assets/published-assets.ts';
import * as overlayTable from '../core/i18n/areas/overlayTable.ts';
import { t } from '../core/i18n/index.ts';
import { createFakeEngine } from '../engine/fake.ts';
import { createLessonStore, createSessionStore } from '../state/session.svelte.ts';
import { createUserMapStore } from '../state/user-map.svelte.ts';
import { VIEW_NAMES } from '../types/index.ts';
import type {
  CoordinateSpaces,
  HighlightedRegion,
  Manifest,
  Region,
  SurfaceColor,
} from '../types/index.ts';
import { readRepoJson } from '../../../test/repo.ts';
import type { LesionMode, PlacedCoordinate } from '../state/lesion.svelte.ts';
import type { SectionRequest } from '../state/section-request.svelte.ts';
import { createScene } from './excursion-test-support.ts';
import { createLinks } from './links.ts';
import type { LinkHooks } from './links.ts';

const published = readRepoJson<Manifest>('public/models/cdmd/manifest.json');
const domains = { atlas: 'none', domains: [], lesion_checks: {} };
const mri = { fieldOfView: 256, size: 64, windowCenter: 100, windowWidth: 200 };

/** Links over the fake engine, with a page that records the address bar instead of moving it. */
function setup(
  viewState: object = {},
  anatomy = published.anatomy.id,
  extras: {
    engineOptions?: object;
    circuits?: { all: unknown[]; get: (id: string) => unknown };
    hooks?: Partial<LinkHooks>;
    coordinates?: Parameters<typeof createLinks>[0]['coordinates'];
    strokeCasesAvailable?: boolean;
    embedded?: boolean;
  } = {},
) {
  const followed: string[] = [];
  const engine = createFakeEngine({ manifest: published, domains, mri, ...extras.engineOptions });
  const session = createSessionStore({ views: VIEW_NAMES });
  const lesson = createLessonStore((extras.circuits ?? { get: () => ({ steps: [{}] }) }) as never);
  const calls: [string, ...unknown[]][] = [];
  const page = {
    history: {
      state: null as unknown,
      replaceState(state: unknown, _title: string, url: string) {
        page.history.state = state;
        calls.push(['replace', url]);
      },
    },
    location: {
      hash: '',
      pathname: '/neuroatlas/',
      search: '?x=1',
      reload: () => calls.push(['reload']),
    },
  };
  const link = createLinkWriter(() => {});
  const cancel = link.cancel;
  link.cancel = () => {
    calls.push(['cancel']);
    cancel();
  };
  const commands = createSceneCommands({
    model: engine.model,
    sections: engine.sections,
    // The scene commands read the session through `assemble`, which the store replaces with `state`.
    session: {
      ...session,
      assemble: (state: object) => ({ ...state, ...session.state }),
    } as never,
    render() {},
  });
  // The lesion store as links reads and restores it.
  const lesion = {
    sphere: null as { centre: readonly [number, number, number]; radius: number } | null,
    mode: 'lesion' as LesionMode,
    selectedTract: null as string | null,
    heldOpacity: null as number | null,
    restore: vi.fn(),
    remove: vi.fn(),
    coordinate: null as PlacedCoordinate | null,
    placeCoordinate: vi.fn((placed: PlacedCoordinate) => {
      lesion.coordinate = placed;
    }),
  };
  // The stroke cases as links reads and restores them.
  const strokeCases = {
    available: extras.strokeCasesAvailable ?? true,
    chosen: [] as readonly string[],
    heldOpacity: null as number | null,
    heldColor: null as SurfaceColor | null,
    show: vi.fn((ids: readonly string[]) => {
      strokeCases.chosen = ids;
    }),
    known: vi.fn(async (ids: readonly string[]) =>
      ids.every((id) => ['M2295', 'M2294'].includes(id)),
    ),
    clear: vi.fn(() => {
      strokeCases.chosen = [];
    }),
  };
  // The brainstem section as links reads and asks for it.
  const donorSections = {
    shown: null as SectionRequest | null,
    ask: vi.fn(),
    published: vi.fn(async (_: Region, { level }: { level: string }) => level === 'open-medulla'),
  };
  // The reader's highlights as links reads and replaces them.
  const highlights = {
    list: [] as readonly HighlightedRegion[],
    status: 'drawn' as 'drawn' | 'aside' | 'lifted',
    replace: vi.fn((next: readonly HighlightedRegion[]) => {
      highlights.list = next;
    }),
  };
  const userMap = createUserMapStore({
    engine: engine.userMap,
    display: {
      get color() {
        return engine.model.settings.surfaceColor;
      },
      setColor: (color) => void engine.sections.setSurfaceColor(color),
    },
  });
  const links = createLinks({
    engine,
    session,
    lesson,
    lesion,
    strokeCases,
    donorSections,
    highlights,
    userMap,
    coordinates: extras.coordinates ?? null,
    view: {
      get current() {
        return {
          ...engine.model.state,
          ...session.state,
          lesson: lesson.state,
          anatomy,
          referenceAnatomy: anatomy,
          ...viewState,
        };
      },
    } as never,
    link,
    commands,
    clinical: { search: () => [{ id: 'aphasia' }] } as never,
    circuits: (extras.circuits ?? { all: [], get: () => ({ steps: [] }) }) as never,
    hooks: {
      chooseExplorer: (explorer) => session.setExplorer(explorer),
      tractsExcursionOpen: () => false,
      keepTracts() {},
      forgetScenes() {},
      hidInternal: () => false,
      keepInternalHidden() {},
      frameDeficit() {},
      rememberLessonScene() {},
      openLandmark: async () => true,
      holdRoute() {},
      routeOpacity: () => null,
      readerOpacity: (opacity) => opacity,
      revealInTree() {},
      showDetail() {},
      openFunction() {},
      openDeficit() {},
      showTracts: async () => {},
      sayMap() {},
      ...extras.hooks,
    },
    defaultAnatomy: 'cdmd',
    followLanguage: (lang) => {
      followed.push(lang);
      return lang;
    },
    page: page as never,
    reopen: page.location.reload,
    embedded: extras.embedded ?? false,
  });
  return {
    followed,
    engine,
    session,
    lesson,
    links,
    page,
    calls,
    link,
    commands,
    lesion,
    strokeCases,
    donorSections,
    highlights,
    userMap,
  };
}

const summary = {
  shape: [97, 115, 97] as [number, number, number],
  voxelMm: [2, 2, 2] as [number, number, number],
  range: [-5, 8] as [number, number],
  binary: false,
  intent: 5,
  description: '',
  volumes: 1,
  secondsPerVolume: null,
  cortexCovered: 1,
};

/** Settle the map a slot's engine is asked for. */
async function settle({ engine }: ReturnType<typeof setup>, slot: number) {
  await expect.poll(() => engine.userMap.maps[slot]!.loading).toBe(true);
  engine.userMap.maps[slot]!.settle(summary);
}

describe('writing the link', () => {
  it('LINK-02 names the language as well, in French too', () => {
    const { links, calls } = setup({ lang: 'fr' });
    links.write();
    expect(calls).toEqual([['replace', expect.stringMatching(/^#anatomy=cdmd&.*&lang=fr$/)]]);
  });

  it('replaces the address with the scene, which always names its brain and language', () => {
    const { links, calls } = setup({ hemisphere: 'left' });
    links.write();
    expect(calls).toEqual([
      ['replace', expect.stringMatching(/^#anatomy=cdmd&.*hemi=left&lang=en$/)],
    ]);
  });

  it('carries the cut the sections hold, and the camera the engine reports', async () => {
    const { engine, links } = setup();
    await engine.sections.setMode('coronal');
    engine.sections.setOffset(12.34);
    expect(links.linkState()).toMatchObject({ cut: 'coronal', cutOffset: engine.sections.offset });
    expect(links.linkState().orbit).toEqual(engine.camera.orbitLink());
  });

  it('LINK-24 an embedded page keeps embed=1, last, so a reloaded frame stays one; another page writes none', () => {
    const embedded = setup({}, published.anatomy.id, { embedded: true });
    embedded.links.write();
    expect(embedded.calls).toEqual([
      ['replace', expect.stringMatching(/^#anatomy=cdmd&.*&embed=1$/)],
    ]);
    const plain = setup();
    plain.links.write();
    expect(plain.calls).toEqual([['replace', expect.not.stringContaining('embed')]]);
  });
});

describe('another subject', () => {
  it('keeps the cut, view and panel, replaces the link in place and reloads', async () => {
    const { engine, links, calls } = setup(
      {
        anatomy: 'snail',
        atlas: 'hcp-mmp',
        view: 'left',
        explorer: 'deficits',
        selectedDeficit: 'aphasia',
        selectedRegion: { id: 'destrieux:left:29' },
        hiddenRegions: new Set(['x']),
        lang: 'fr',
      },
      'snail',
    );
    await engine.sections.setMode('coronal');
    engine.sections.setOffset(12.34);
    await engine.sections.load();
    engine.sections.setWindow(50, 60);
    expect(links.linkState().mriWindow).toEqual({ center: 50, width: 60 });
    links.switchAnatomy('bert');
    expect(calls.map(([kind]) => kind)).toEqual(['cancel', 'replace', 'reload']);
    const { state } = decodeState(calls[1]![1] as string);
    assert.deepEqual(state, {
      anatomy: 'bert',
      atlas: 'hcp-mmp',
      cut: 'coronal',
      detail: 'learning',
      cutOffset: 12.34,
      view: 'left',
      explorer: 'deficits',
      selectedDeficit: 'aphasia',
      lang: 'fr',
    });
  });

  it('opens the reader’s scan on its own atlas and level, keeping the rest', async () => {
    const { links, calls } = setup({ atlas: 'hcp-mmp', detail: 'learning', view: 'left' });
    links.switchAnatomy('your-scan');
    const { state } = decodeState(calls[1]![1] as string);
    expect(state).toEqual({ anatomy: 'your-scan', view: 'left', lang: 'en' });
  });

  it('opens a new scan over an earlier one as another brain, on its own atlas', () => {
    const { links, calls } = setup(
      {
        anatomy: 'your-scan',
        atlas: 'destrieux',
        view: 'left',
        selectedRegion: { id: 'destrieux:left:29' },
      },
      'your-scan',
    );
    links.openScan();
    expect(calls.map(([kind]) => kind)).toEqual(['cancel', 'replace', 'reload']);
    const { state } = decodeState(calls[1]![1] as string);
    expect(state).toEqual({ anatomy: 'your-scan', view: 'left', lang: 'en' });
  });

  const TRACT = {
    id: 'corticospinal',
    name: { en: 'Corticospinal tract', fr: 'Faisceau corticospinal' },
    steps: [
      { id: 'hippocampus', region: 'aseg:left:17', view: 'anterior' },
      { id: 'cortex', region: 'destrieux:right:29', view: 'right' },
      { id: 'cord', region: 'pam50:left:gracile-fasciculus', view: 'posterior' },
    ],
  };
  const withTract = { all: [TRACT], get: () => TRACT };
  /** The template: no circuit, no visual field map and no thickness of its own. */
  const template = {
    ...published,
    retinotopy: undefined,
    cortical_thickness: undefined,
  };

  /** The page the subject `to` opens on, its link applied, after `from` chose it. */
  async function choose(
    from: ReturnType<typeof setup>,
    to = 'mni152',
    { hooks, ...extras }: Pick<Parameters<typeof setup>[2] & object, 'circuits' | 'hooks'> = {},
  ) {
    from.links.switchAnatomy(to);
    const next: ReturnType<typeof setup> = setup({}, to, {
      engineOptions: { manifest: template },
      hooks: {
        async openLandmark({ region }) {
          next.engine.model.select(region);
          return true;
        },
        ...hooks,
      },
      ...extras,
    });
    next.page.history.state = from.page.history.state;
    const decoded = decodeState(from.calls[1]![1] as string);
    next.session.setLang(decoded.state.lang!);
    const notApplied = await next.links.restore(decoded, {});
    next.links.report(notApplied);
    return next;
  }
  const onStep = (step: number, state: object = {}) =>
    setup(
      { explorer: 'circuits', lesson: { circuit: TRACT.id, step, route: false }, ...state },
      'cdmd',
      {
        circuits: withTract,
      },
    );

  it('LINK-06 names a circuit the other subject lacks, and leaves the display it had set', async () => {
    const from = onStep(0, { view: 'anterior', spinalCordVisible: true });
    from.engine.model.setHemisphere('left');
    from.engine.model.setCortexVisible(false);
    from.engine.model.setCortexOpacity(0.5);
    const { session, engine } = await choose(from);
    expect(session.state.notice?.text).toBe('Only on MGH CDMD sub_013: Corticospinal tract.');
    expect(engine.model.settings).toMatchObject({
      hemisphere: 'both',
      cortexVisible: true,
      spinalCordVisible: false,
      cortexOpacity: 0.5,
    });
    expect(session.state).toMatchObject({ view: 'oblique', explorer: 'circuits' });
  });

  it('LINK-06 keeps the hemisphere, cortex and view the reader chose over the circuit’s', async () => {
    // The landmark is cortical, on the right and seen from the right.
    const from = onStep(1, { view: 'superior' });
    from.engine.model.setHemisphere('left');
    from.engine.model.setCortexVisible(false);
    const { session, engine } = await choose(from);
    expect(engine.model.settings).toMatchObject({ hemisphere: 'left', cortexVisible: false });
    expect(session.state.view).toBe('superior');
  });

  it('LINK-06 names a circuit map and a colour in the reader’s language, and leaves the map’s view', async () => {
    const from = setup({
      explorer: 'circuits',
      lesson: { circuit: null, step: 0, map: 'visual-field', dot: { eccentricity: 5, angle: 90 } },
      view: 'right',
      internalVisible: false,
      surfaceColor: 'thickness',
    });
    from.session.setLang('fr');
    const { session, engine } = await choose(from);
    expect(session.state.notice?.text).toBe(
      'Uniquement sur MGH CDMD sub_013\u202f: Épaisseur corticale et Carte du champ visuel.',
    );
    expect(session.state.view).toBe('oblique');
    expect(engine.model.settings).toMatchObject({ internalVisible: true, surfaceColor: 'atlas' });
  });

  it('LINK-06 says which selected region was dropped, unless the circuit selects its landmark again', async () => {
    const plain = setup();
    plain.engine.model.select('destrieux:left:29');
    const { session, engine } = await choose(plain);
    expect(engine.model.state.selectedRegion).toBeNull();
    expect(session.state.notice).toMatchObject({
      kind: 'info',
      text: 'Selection cleared: Precentral gyrus, left.',
    });

    const from = onStep(1);
    from.engine.model.select('destrieux:right:29');
    const opened = await choose(from, 'mni152', { circuits: withTract });
    expect(opened.engine.model.state.selectedRegion?.id).toBe('destrieux:right:29');
    expect(opened.session.state.notice).toBeNull();
  });

  it.each(['mni152', SCAN_ANATOMY])(
    'LINK-06 leaves a simulated lesion, whose coordinates are this brain’s, and says so on %s',
    async (to) => {
      const from = setup();
      from.lesion.sphere = { centre: [-46, 14, 16], radius: 12 };
      from.lesion.mode = 'functions';
      from.lesion.selectedTract = 'af-left';
      const { lesion, session } = await choose(from, to);
      const { state } = decodeState(from.calls[1]![1] as string);
      expect(Object.keys(state).filter((key) => key.startsWith('lesion'))).toEqual([]);
      expect(lesion.restore).not.toHaveBeenCalled();
      expect(session.state.notice).toMatchObject({
        kind: 'info',
        text: 'Simulated lesion removed.',
      });
    },
  );

  describe('with the reader’s own map drawn', () => {
    /** The individual's brain in its networks' colours, under a map read from a file. */
    async function mapped(to: string, lang: 'en' | 'fr' = 'en') {
      const from = setup();
      from.session.setLang(lang);
      await from.engine.sections.setSurfaceColor('network');
      const own = from.userMap.add(new File([new Uint8Array(4)], 'mine.nii'));
      await settle(from, 0);
      await own;
      const [map] = from.userMap.maps;
      map!.setSettings({ ...map!.settings, threshold: 3 });
      expect(from.engine.model.settings.surfaceColor).toBe('tissue');
      return choose(from, to);
    }

    it('LINK-06 names the map left behind, and opens on the colour it covered', async () => {
      const { engine, session } = await mapped('mni152');
      expect(engine.model.settings.surfaceColor).toBe('network');
      expect(session.state.notice).toMatchObject({
        kind: 'info',
        text: 'Overlay removed: mine. Choose the file again to draw it on this subject.',
      });
    });

    it('LINK-06 names it in French', async () => {
      const { session } = await mapped('mni152', 'fr');
      expect(session.state.notice?.text).toBe(
        'Superposition retirée\u202f: mine. Rechoisissez le fichier pour l’afficher sur ce sujet.',
      );
    });
  });

  it('LINK-06 takes a published coordinate along, and speaks of no lesion', async () => {
    const from = setup();
    from.lesion.sphere = { centre: [-46, 14, 16], radius: 5 };
    from.lesion.coordinate = { entered: [-42, 22, 6], space: 'mni152nlin2009casym' };
    from.links.switchAnatomy('mni152');
    expect(from.page.history.state).toMatchObject({ lesion: false });
    expect(decodeState(from.calls[1]![1] as string).state).toMatchObject({
      coordinate: [-42, 22, 6],
      coordinateSpace: 'mni152nlin2009casym',
    });
  });

  it.each([
    { deficit: 'aphasia', on: 'has', internal: false, log: ['forget', 'keep hidden'] },
    { deficit: 'elsewhere', on: 'lacks', internal: true, log: ['forget', 'keep hidden'] },
  ])(
    'LINK-06 the next subject, which $on the deficit, can give back the internal anatomy it hid',
    async ({ deficit, internal, log }) => {
      const from = setup({ explorer: 'deficits', selectedDeficit: deficit }, 'cdmd', {
        hooks: { hidInternal: () => true },
      });
      from.engine.model.setInternalVisible(false);
      const done: string[] = [];
      const { engine } = await choose(from, 'mni152', {
        hooks: {
          forgetScenes: () => void done.push('forget'),
          keepInternalHidden: () => void done.push('keep hidden'),
        },
      });
      expect(engine.model.settings.internalVisible).toBe(internal);
      expect(done).toEqual(log);
    },
  );

  it.each([
    { from: 'its own view', turned: true, cut: false, times: 1 },
    { from: 'a named view', turned: false, cut: false, times: 0 },
    { from: 'its own view on a cut', turned: true, cut: true, times: 0 },
  ])(
    'LINK-06 a deficit left on $from is framed on the next subject $times times',
    async ({ turned, cut, times }) => {
      const from = setup({ explorer: 'deficits', selectedDeficit: 'aphasia' });
      vi.spyOn(from.engine.camera, 'orbitLink').mockReturnValue(
        turned ? { position: [0, -300, 0], target: [0, 0, 0] } : null,
      );
      if (cut) await from.engine.sections.setMode('coronal');
      const frameDeficit = vi.fn();
      await choose(from, 'mni152', { hooks: { frameDeficit } });
      expect(frameDeficit).toHaveBeenCalledTimes(times);
    },
  );

  it('LINK-06 keeps internal anatomy the reader hid hidden on a subject without the deficit', async () => {
    const from = setup({ explorer: 'deficits', selectedDeficit: 'elsewhere' });
    from.engine.model.setInternalVisible(false);
    const { engine } = await choose(from);
    expect(engine.model.settings.internalVisible).toBe(false);
  });

  it('LINK-06 claims nothing of the other subjects when one of the two is the reader’s scan', async () => {
    const onto = await choose(onStep(0), SCAN_ANATOMY);
    expect(onto.session.state.notice?.text).toBe(
      'Not available on this subject: Corticospinal tract.',
    );
    const from = setup({ surfaceColor: 'thickness' }, SCAN_ANATOMY);
    const { session } = await choose(from, 'mni152');
    expect(session.state.notice?.text).toBe('Not available on this subject: Cortical thickness.');
  });

  it('opens the scan again on its staged atlases, writing the view as it is now', () => {
    const { links, calls } = setup(
      {
        anatomy: 'your-scan',
        atlas: 'desikan',
        detail: 'aseg',
        view: 'left',
        selectedRegion: { id: 'desikan:left:29' },
      },
      'your-scan',
    );
    links.showStaged('atlases');
    expect(calls.map(([kind]) => kind)).toEqual(['cancel', 'replace', 'reload']);
    const { state } = decodeState(calls[1]![1] as string);
    expect(state).toMatchObject({
      anatomy: 'your-scan',
      atlas: 'desikan',
      detail: 'aseg',
      view: 'left',
      selectedRegion: 'desikan:left:29',
    });
  });

  it('opens the scan again on its staged lobules, keeping the atlas, the view and a lesion', () => {
    const { links, calls, lesion } = setup(
      { anatomy: 'your-scan', atlas: 'destrieux', detail: 'aseg', view: 'left' },
      'your-scan',
    );
    lesion.sphere = { centre: [-46, 14, 16], radius: 12 };
    links.showStaged('lobules');
    expect(calls.map(([kind]) => kind)).toEqual(['cancel', 'replace', 'reload']);
    const { state } = decodeState(calls[1]![1] as string);
    expect(state).toMatchObject({
      anatomy: 'your-scan',
      atlas: 'destrieux',
      detail: 'subregions',
      view: 'left',
      lesion: { centre: [-46, 14, 16], radius: 12 },
    });
  });

  it('opens the scan again on its NextBrain folder’s level, which later lobules leave shown', () => {
    for (const [staged, detail, shown] of [
      ['nextbrain', 'aseg', 'nextbrain'],
      ['nextbrain', 'subregions', 'nextbrain'],
      ['lobules', 'nextbrain', 'nextbrain'],
      ['atlases', 'nextbrain', 'nextbrain'],
    ] as const) {
      const { links, calls } = setup({ anatomy: 'your-scan', detail }, 'your-scan');
      links.showStaged(staged);
      expect(calls.map(([kind]) => kind)).toEqual(['cancel', 'replace', 'reload']);
      expect(decodeState(calls[1]![1] as string).state).toMatchObject({ detail: shown });
    }
  });

  it('drops focus and stroke cases with the region when changing subjects', () => {
    const { links, strokeCases, calls } = setup({
      selectedRegion: { id: 'destrieux:left:4' },
      focused: true,
    });
    strokeCases.chosen = ['M2295', 'M2294'];
    const { state: current } = decodeState(encodeState(links.linkState()));
    expect(current).toMatchObject({
      selectedRegion: 'destrieux:left:4',
      focused: true,
      strokeCases: ['M2295', 'M2294'],
    });
    links.switchAnatomy('mni152');
    const { state } = decodeState(calls[1]![1] as string);
    expect(state.anatomy).toBe('mni152');
    expect(state).not.toHaveProperty('selectedRegion');
    expect.soft(state).not.toHaveProperty('focused');
    expect.soft(state).not.toHaveProperty('strokeCases');
  });

  it('does nothing for the subject already on screen', () => {
    const { links, calls } = setup();
    links.switchAnatomy(published.anatomy.id);
    expect(calls).toEqual([]);
  });
});

describe('a link edited in place', () => {
  it('reloads for another brain and applies nothing', async () => {
    const { links, page, calls, engine } = setup();
    page.location.hash = '#anatomy=other&hemi=left';
    await links.onHashChange();
    expect(calls).toEqual([['reload']]);
    expect(engine.model.settings.hemisphere).toBe('both');
  });

  it('applies it to the same brain, takes its language and says what it could not apply', async () => {
    const { links, page, session, engine } = setup();
    page.location.hash = '#hemi=left&lang=fr&atlas=missing';
    await links.onHashChange();
    expect(engine.model.settings.hemisphere).toBe('left');
    expect(session.state.lang).toBe('fr');
    expect(session.state.notice?.text).toMatch(/atlas/i);
  });

  it('makes the page follow the language of the edited link, and only then', async () => {
    const { links, page, followed } = setup();
    page.location.hash = '#hemi=left';
    await links.onHashChange();
    expect(followed).toEqual([]);
    page.location.hash = '#lang=fr';
    await links.onHashChange();
    expect(followed).toEqual(['fr']);
  });

  it('ends its notice hold when the edited link fails to apply, so later notices are still said', async () => {
    const { links, page, session } = setup({}, undefined, {
      hooks: {
        forgetScenes: () => {
          throw new Error('boom');
        },
      },
    });
    page.location.hash = '#hemi=left';
    await expect(links.onHashChange()).rejects.toThrow('boom');
    session.notify({ kind: 'info', text: 'Later.' });
    expect(session.state.notice?.text).toBe('Later.');
  });

  it('reloads for a link without a brain when the page is on another than the default', async () => {
    const { links, page, calls } = setup({}, 'snail');
    page.location.hash = '#hemi=left';
    await links.onHashChange();
    expect(calls).toEqual([['reload']]);
  });
});

describe('restoring a link', () => {
  it('holds the address and the notices until it settles, then says what it could not apply', async () => {
    const { links, link, session } = setup();
    const hold = vi.spyOn(link, 'hold');
    const schedule = vi.spyOn(link, 'schedule');
    const notApplied = await links.restore(
      decodeState('atlas=missing&view=sideways&hemi=left'),
      {},
    );
    expect(hold).toHaveBeenCalledOnce();
    expect(schedule).toHaveBeenCalledOnce();
    expect(notApplied).toEqual(['atlas', 'view']);
    session.notify({ kind: 'info', text: 'Later.' });
    expect(session.state.notice).toBeNull();
    links.report(notApplied);
    expect(session.state.notice?.text).toContain('Later.');
  });

  it('returns null once a later command has taken over, and still releases its hold', async () => {
    const { links, engine, commands, link, session } = setup();
    const setHemisphere = engine.model.setHemisphere.bind(engine.model);
    engine.model.setHemisphere = (hemisphere) => {
      commands.begin();
      setHemisphere(hemisphere);
    };
    const release = vi.spyOn(link, 'release');
    expect(await links.restore(decodeState('hemi=left&cortex=0'), {})).toBeNull();
    expect(engine.model.settings.cortexVisible).toBe(true);
    expect(release).toHaveBeenCalledOnce();
    expect(() => links.report(null)).not.toThrow();
    expect(session.state.notice).toBeNull();
  });
});

describe('stroke cases in the link', () => {
  it('carries the cases in order, with the cortex as it was before they were shown', () => {
    const { links, strokeCases, calls } = setup({
      cortexOpacity: 0.3,
      surfaceColor: 'tissue',
      selectedRegion: 'destrieux:left:12',
    });
    Object.assign(strokeCases, { chosen: ['M2295', 'M2294'], heldOpacity: 1, heldColor: 'atlas' });
    links.write();
    const hash = calls.at(-1)![1] as string;
    expect(hash).toContain('cases=M2295,M2294');
    expect(hash).not.toContain('opacity=');
    expect(hash).not.toContain('colors=');
  });

  it('leaves cases out of a link without the region they were picked in', () => {
    const { links, strokeCases } = setup();
    strokeCases.chosen = ['M2295'];
    expect(links.linkState().strokeCases).toBeNull();
  });

  it('shows the cases a link names, clearing those shown first, and clears those it does not name', async () => {
    const { links, strokeCases } = setup();
    expect(
      await links.restore(decodeState('region=destrieux:left:12&cases=M2295,M2294'), {}),
    ).toEqual([]);
    expect(strokeCases.show.mock.calls).toEqual([[['M2295', 'M2294']]]);
    await links.restore(decodeState('hemi=left'), {});
    expect(strokeCases.clear).toHaveBeenCalledOnce();
    expect(strokeCases.chosen).toEqual([]);
  });

  it('names cases the cohort does not hold, or that come without a region, as not applied', async () => {
    const { links, strokeCases } = setup();
    expect(await links.restore(decodeState('region=destrieux:left:12&cases=M9999'), {})).toEqual([
      'cases',
    ]);
    expect(await links.restore(decodeState('cases=M2295'), {})).toEqual(['cases']);
    expect(strokeCases.show).not.toHaveBeenCalled();
  });

  it('names cases as not applied on an anatomy that publishes none', async () => {
    const { links, strokeCases } = setup({}, undefined, { strokeCasesAvailable: false });
    expect(await links.restore(decodeState('region=destrieux:left:12&cases=M2295'), {})).toEqual([
      'cases',
    ]);
    expect(strokeCases.show).not.toHaveBeenCalled();
  });
});

describe('a brainstem section in a link', () => {
  const region = 'learning:left:medulla';
  const section = { level: 'open-medulla', structure: 'ambiguus' };

  it('is written while it is open under the selected region, and not over another subject', () => {
    const { links, donorSections, calls } = setup({
      selectedRegion: published.regions.find(({ id }) => id === region),
    });
    expect(links.linkState().brainstemSection).toBeNull();
    donorSections.shown = { region, ...section };
    expect(links.linkState().brainstemSection).toEqual(section);
    links.switchAnatomy('mni152');
    expect(calls.find(([name]) => name === 'replace')![1]).not.toContain('brainstem=');
    donorSections.shown = { region: 'learning:right:medulla', ...section };
    expect(links.linkState().brainstemSection).toBeNull();
  });

  it('opens under the link’s region, and is named as not applied where it is not published', async () => {
    const { links, donorSections } = setup();
    const open = (hash: string) => links.restore(decodeState(hash), {});
    expect(await open(`region=${region}&brainstem=open-medulla:ambiguus`)).toEqual([]);
    expect(donorSections.ask.mock.calls).toEqual([[{ region, ...section }]]);
    expect(donorSections.published.mock.calls[0]![0].id).toBe(region);
    expect(await open(`region=${region}&brainstem=bogus`)).toEqual(['brainstem']);
    expect(await open('brainstem=open-medulla')).toEqual(['brainstem']);
    expect(donorSections.ask).toHaveBeenCalledOnce();
  });

  it('is said when its files do not download, with the rest of the link applied', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { links, donorSections, session } = setup();
    donorSections.published.mockRejectedValueOnce(new AssetError('asset-fetch', 'lost'));
    expect(await links.restore(decodeState(`region=${region}&brainstem=open-medulla`), {})).toEqual(
      [],
    );
    links.report([]);
    await vi.waitFor(() =>
      expect(session.state.notice).toMatchObject({
        text: expect.stringContaining('brainstem section'),
        action: 'retry',
      }),
    );
    expect(donorSections.ask).not.toHaveBeenCalled();
    logged.mockRestore();
  });
});

it('a link to a region shows it in place of an open tract; one without leaves the tract', async () => {
  const { links, session } = setup({ explorer: 'diffusion' });
  session.setExplorer('diffusion');
  session.setTract('af');
  await links.restore(decodeState('tab=diffusion'), {});
  expect(session.state.tractInFront).toBe(true);
  await links.restore(decodeState('region=destrieux:left:12&tab=diffusion'), {});
  expect(session.state.tractInFront).toBe(false);
});

describe('the ticked tracts in the link', () => {
  const name = { en: 'n', fr: 'n' };
  // CDMD's own initial pair, and one more.
  const tractBundles = [
    { id: 'af-left', name, initial: true },
    { id: 'cst-right', name, initial: true },
    { id: 'slf-left', name },
  ];
  const onTracts = (showTracts: LinkHooks['showTracts'] = async () => {}) =>
    setup({ explorer: 'diffusion' }, undefined, {
      engineOptions: { tractBundles },
      hooks: { showTracts },
    });

  it('carries the ticked bundles from the Tracts tab, in catalog order, and none as an empty list', async () => {
    const { engine, links } = onTracts();
    expect(links.linkState().tracts).toBeNull();
    await engine.tracts.setActive(true);
    expect(links.linkState().tracts).toBeNull();
    await engine.tracts.loadBundle('slf-left');
    engine.tracts.setVisible('af-left', false);
    expect(links.linkState().tracts).toEqual(['cst-right', 'slf-left']);
    engine.tracts.setVisible('cst-right', false);
    engine.tracts.setVisible('slf-left', false);
    expect(links.linkState().tracts).toEqual([]);
  });

  it('leaves them out off the Tracts tab', async () => {
    const { engine, links } = setup({ explorer: 'anatomy' }, undefined, {
      engineOptions: { tractBundles },
    });
    await engine.tracts.setActive(true);
    engine.tracts.setVisible('af-left', false);
    expect(links.linkState().tracts).toBeNull();
  });

  it('draws the linked bundles on the Tracts tab, keeping them in the link until they are drawn', async () => {
    let drawn!: () => void;
    const showTracts = vi.fn(() => new Promise<void>((resolve) => (drawn = resolve)));
    const { links } = onTracts(showTracts);
    expect(await links.restore(decodeState('tab=diffusion&tracts=slf-left'), {})).toEqual([]);
    expect(showTracts.mock.calls).toEqual([[['slf-left']]]);
    expect(links.linkState().tracts).toEqual(['slf-left']);
    drawn();
    await Promise.resolve();
    await Promise.resolve();
    expect(links.linkState().tracts).toBeNull();
  });

  it('draws the initial bundles for a Tracts link without its own, and none off the tab', async () => {
    const showTracts = vi.fn(async () => {});
    const { links } = onTracts(showTracts);
    await links.restore(decodeState('tab=diffusion'), {});
    expect(showTracts.mock.calls).toEqual([[['af-left', 'cst-right']]]);
    expect(await links.restore(decodeState('tab=functions&tracts=slf-left'), {})).toEqual([
      'tracts',
    ]);
    expect(showTracts).toHaveBeenCalledOnce();
  });

  it('carries kept bundles and the keeping from another tab', async () => {
    const { engine, links } = setup({ explorer: 'functions', keepTracts: true }, undefined, {
      engineOptions: { tractBundles },
      hooks: { tractsExcursionOpen: () => true },
    });
    await engine.tracts.setActive(true);
    engine.tracts.setVisible('af-left', false);
    expect(links.linkState().tracts).toEqual(['cst-right']);
    expect(encodeState(links.linkState())).toContain('keeptracts=1');
  });

  it('keeps the linked bundles before opening the tab, and draws them there', async () => {
    const log: string[] = [];
    let held = false;
    const showTracts = vi.fn(async () => {});
    const { links } = setup({ explorer: 'anatomy' }, undefined, {
      engineOptions: { tractBundles },
      hooks: {
        showTracts,
        tractsExcursionOpen: () => held,
        keepTracts: (keep) => {
          log.push(`keepTracts(${keep})`);
          held = keep;
        },
        chooseExplorer: (explorer) => void log.push(`chooseExplorer(${explorer})`),
      },
    });
    const linked = decodeState('tab=functions&keeptracts=1&tracts=slf-left');
    expect(await links.restore(linked, {})).toEqual([]);
    expect(log).toEqual(['keepTracts(true)', 'chooseExplorer(functions)']);
    expect(showTracts.mock.calls).toEqual([[['slf-left']]]);
  });
});

describe('a lesion in the link', () => {
  it('carries the lesion, its colouring and the drawn tract, with the cortex opacity the reader chose', () => {
    const { links, lesion, calls } = setup({ cortexOpacity: 0.16 });
    Object.assign(lesion, {
      sphere: { centre: [-54.1, -6, 46.1], radius: 10 },
      mode: 'functions',
      selectedTract: 'arcuate-left',
      heldOpacity: 1,
    });
    links.write();
    const hash = calls.at(-1)![1] as string;
    expect(hash).toContain('lesion=-54.1,-6,46.1,10&lesionmode=functions&lesiontract=arcuate-left');
    expect(hash).not.toContain('opacity=');
  });

  it('restores the lesion and draws the tract it reaches, on Anatomy, its report shown', async () => {
    const showDetail = vi.fn();
    const { links, lesion } = setup({}, undefined, { hooks: { showDetail } });
    const notApplied = await links.restore(
      decodeState('lesion=-30,-10,20,12&lesionmode=deficits&lesiontract=arcuate-left'),
      {},
    );
    expect(notApplied).toEqual([]);
    expect(lesion.restore.mock.calls).toEqual([
      [{ centre: [-30, -10, 20], radius: 12 }, 'deficits', 'arcuate-left'],
    ]);
    expect(showDetail).toHaveBeenCalledOnce();
    await links.restore(decodeState('lesion=-30,-10,20,12&region=destrieux:left:16'), {});
    expect(showDetail).toHaveBeenCalledOnce();
  });

  it('places the lesion but names a tract it cannot reach, or one shown off Anatomy, as not applied', async () => {
    const { links, lesion } = setup();
    expect(
      await links.restore(decodeState('lesion=30,-10,20,12&lesiontract=arcuate-left'), {}),
    ).toEqual(['lesiontract']);
    expect(
      await links.restore(
        decodeState('lesion=-30,-10,20,12&lesiontract=arcuate-left&tab=functions'),
        {},
      ),
    ).toEqual(['lesiontract']);
    expect(lesion.restore.mock.calls.map(([, , tract]) => tract)).toEqual([null, null]);
  });

  it('takes away a lesion the link does not name', async () => {
    const { links, lesion } = setup();
    lesion.sphere = { centre: [0, 0, 0], radius: 10 };
    await links.restore(decodeState('hemi=left'), {});
    expect(lesion.remove).toHaveBeenCalledOnce();
    expect(lesion.restore).not.toHaveBeenCalled();
  });
});

describe('the scene as a link carries it', () => {
  it('keeps an oblique cut with its tilt, azimuth and direction', async () => {
    const { engine, links } = setup();
    await engine.sections.setMode('oblique');
    engine.sections.setAngles(40, -60);
    engine.sections.setDisplay({ reverse: true });
    expect(links.linkState()).toMatchObject({
      cut: 'oblique',
      cutReverse: true,
      cutTilt: 40,
      cutAzimuth: -60,
    });
  });

  it('puts back the session view of the captured scene with its exact camera pose', async () => {
    const { links, session, commands } = setup();
    session.setView('left');
    const scene = links.captureReaderState();
    session.setView('right');
    await links.applyReaderState(scene, commands.begin());
    expect(session.state.view).toBe('left');
  });

  it('puts back a captured scene: layers, display, cut, window and the exact camera pose', async () => {
    const { engine, links, commands } = setup();
    engine.model.setHemisphere('left');
    await engine.sections.setMode('coronal');
    await engine.sections.load();
    engine.sections.setWindow(50, 60);
    engine.camera.applyView('left');
    const scene = links.captureReaderState();
    expect(scene).toMatchObject({
      hemisphere: 'left',
      cut: 'coronal',
      mriWindow: { center: 50, width: 60 },
    });

    engine.model.setHemisphere('both');
    await engine.sections.setMode('off');
    engine.sections.setWindow(90, 180);
    engine.camera.applyView('right');
    const before = engine.calls.length;
    const failures = await links.applyReaderState(scene, commands.begin());
    expect(failures).toEqual([]);
    expect(engine.model.settings.hemisphere).toBe('left');
    expect(engine.sections.state.mode).toBe('coronal');
    expect(engine.sections.display).toMatchObject({ windowCenter: 50, windowWidth: 60 });
    expect(engine.calls.slice(before).filter((call) => call.method === 'restore')).toHaveLength(1);
  });
});

const LANGUAGE_CIRCUIT = {
  id: 'language',
  steps: [
    { id: 'first', region: 'destrieux:left:1' },
    { id: 'second', region: 'destrieux:left:2' },
    { id: 'third', region: 'destrieux:left:3' },
  ],
};
const circuits = {
  all: [LANGUAGE_CIRCUIT],
  get: (id: string) => {
    if (id !== LANGUAGE_CIRCUIT.id) throw new Error(`Unknown circuit: ${id}`);
    return LANGUAGE_CIRCUIT;
  },
};
const linkedDomains = {
  atlas: 'hcp-mmp',
  domains: [{ id: 'language' }],
  lesion_checks: {},
  search: {
    terms: new Map([
      ['term-a', {}],
      ['term:b', {}],
    ]),
  },
};

/** Links for a build that publishes one function, two terms, two deficits and the language circuit. */
function restorer(
  viewState: object = {},
  extras: { engineOptions?: object; hooks?: Partial<LinkHooks> } = {},
) {
  const log: string[] = [];
  const hooks: Partial<LinkHooks> = {
    chooseExplorer: (explorer) => {
      log.push(`chooseExplorer(${explorer})`);
      scene.session.setExplorer(explorer);
    },
    tractsExcursionOpen: () => false,
    forgetScenes: () => void log.push('forgetScenes'),
    rememberLessonScene: (kept) => void log.push(`rememberLessonScene(${typeof kept.camera})`),
    openLandmark: async (step) => {
      log.push(`openLandmark(${step.region})`);
      return true;
    },
    holdRoute: (circuit) => void log.push(`holdRoute(${circuit.id})`),
    showDetail: () => void log.push('showDetail'),
    openFunction: (id) => void log.push(`openFunction(${id})`),
    openDeficit: (id) => void log.push(`openDeficit(${id})`),
    ...extras.hooks,
  };
  const scene = setup(viewState, published.anatomy.id, {
    engineOptions: { domains: linkedDomains, ...extras.engineOptions },
    circuits,
    hooks,
  });
  const restore = (hash: string) => scene.links.restore(decodeState(hash), {});
  return { ...scene, log, restore };
}

describe('the scene as a link writes it', () => {
  it('LINK-03 writes the cut mode and position, and the open lesson with its step', async () => {
    const { engine, links, calls } = restorer({
      explorer: 'circuits',
      lesson: { circuit: 'language', step: 2 },
    });
    await engine.sections.setMode('coronal');
    engine.sections.setOffset(12.34);
    expect(links.linkState()).toMatchObject({ circuit: 'language', circuitStep: 'third' });
    links.write();
    expect(calls[0]![1]).toMatch(/cut=coronal&pos=12\.3/);
  });

  it('names an open function, deficit or lesson only from its own tab, which the session still keeps it for', () => {
    const open = {
      selectedFunction: 'working-memory',
      selectedDeficit: 'aphasia',
      lesson: { circuit: 'language', step: 2 },
    };
    const named = (explorer: string) => {
      const { links, calls } = restorer({ ...open, explorer });
      links.write();
      const { state } = decodeState(calls[0]![1] as string);
      return Object.fromEntries(
        (['selectedFunction', 'selectedDeficit', 'circuit', 'circuitStep'] as const)
          .filter((key) => key in state)
          .map((key) => [key, state[key]]),
      );
    };
    expect(named('anatomy')).toEqual({});
    expect(named('diffusion')).toEqual({});
    expect(named('functions')).toEqual({ selectedFunction: 'working-memory' });
    expect(named('deficits')).toEqual({ selectedDeficit: 'aphasia' });
    expect(named('circuits')).toEqual({ circuit: 'language', circuitStep: 'third' });
  });

  it('writes the whole route on screen, with the cortex opacity the reader had before it', () => {
    const { links } = restorer(
      {
        explorer: 'circuits',
        lesson: { circuit: 'language', step: 1, route: true },
        cortexOpacity: 0.3,
      },
      { hooks: { routeOpacity: () => 0.8 } },
    );
    const { state } = decodeState(encodeState(links.linkState()));
    expect(state).toMatchObject({ circuit: 'language', circuitStep: 'second', circuitRoute: true });
    expect(state.cortexOpacity).toBe(0.8);
  });

  it('LINK-03 writes no landmark and no cut fields without a lesson or a cut', () => {
    const { links } = restorer({ lesson: { circuit: null, step: 5 } });
    const state = links.linkState();
    expect(state).toMatchObject({ circuit: null, circuitStep: null });
    expect(state).not.toHaveProperty('cut');
  });
});

describe('what a link may name', () => {
  it('LINK-09 refuses a colouring, function or deficit this build does not publish', async () => {
    const { restore } = restorer();
    expect(await restore('colors=tissue&function=language&tab=functions')).toEqual([]);
    expect(await restore('colors=functional')).toEqual(['colors']);
    expect(await restore('tab=functions&function=bogus')).toEqual(['function']);
    expect(await restore('tab=deficits&deficit=bogus')).toEqual(['deficit']);
    expect(await restore('view=sideways&tab=bogus')).toEqual(['tab', 'view']);
  });

  it('LINK-09 accepts a Neurosynth term as a function', async () => {
    const { restore } = restorer();
    expect(await restore('tab=functions&function=term-a')).toEqual([]);
  });

  it('LINK-09 accepts a comparison of two published functions, and refuses any other', async () => {
    const { restore } = restorer();
    expect(await restore('tab=functions&function=compare:language,term:b')).toEqual([]);
    expect(await restore('tab=functions&function=compare:language,bogus')).toEqual(['function']);
    expect(await restore('tab=functions&function=compare:language')).toEqual(['function']);
  });

  it('LINK-09 refuses to restore links at all in a build without neuropsychological domains', () => {
    expect(() => setup({}, published.anatomy.id, { engineOptions: { domains: null } })).toThrow(
      'This build publishes no neuropsychological domains for the Functions tab.',
    );
  });
});

describe('what failed', () => {
  it('LINK-10 names the fields that did not parse, in link order', async () => {
    const { restore } = restorer();
    expect(await restore('pos=abc&tilt=999&opacity=2&mri=1,2,3')).toEqual([
      'pos',
      'tilt',
      'opacity',
      'mri',
    ]);
  });

  it('LINK-10 names a failed cut under the cut field when the link only turns hemisphere on', async () => {
    const { restore, engine } = restorer();
    await engine.sections.setMode('coronal');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(engine.sections, 'setMode').mockRejectedValue(new Error('no cut'));
    expect(await restore('hemi=left')).toEqual(['cut']);
    expect(engine.model.settings.hemisphere).toBe('left');
  });

  it('LINK-10 names a failed cut under the fields the link named, in the step field order', async () => {
    const { restore, engine } = restorer();
    await engine.sections.setMode('coronal');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(engine.sections, 'setMode').mockRejectedValue(new Error('no cut'));
    expect(await restore('cut=coronal&pos=3&rev=1')).toEqual(['cut', 'rev', 'pos']);
  });
});

describe('a file a link needs that does not download', () => {
  const lost = () => new AssetError('asset-fetch', 'offline');
  const RETRY = 'A file could not be downloaded. Check the connection and try again.';
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));

  it('LINK-27 says so with a retry that opens the link again, not that the link is wrong', async () => {
    const { links, engine, session } = restorer();
    const cut = vi.spyOn(engine.sections, 'setMode').mockRejectedValue(lost());
    const notApplied = await links.restore(decodeState('cut=coronal&pos=-20&hemi=left'), {});
    expect(notApplied).toEqual([]);
    links.report(notApplied);
    expect(session.state.notice).toMatchObject({
      kind: 'error',
      text: `Not loaded: section. ${RETRY}`,
      action: 'retry',
    });
    cut.mockRestore();
    session.retryNotice();
    await vi.waitFor(() => expect(engine.sections.state.mode).toBe('coronal'));
    expect(engine.sections.offset).toBeCloseTo(-20);
    expect(session.state.notice).toBeNull();
  });

  it('LINK-27 says both what did not download and what the link names wrongly, and retries the first', async () => {
    const { links, engine, session, highlights } = setup();
    const atlas = vi.spyOn(engine.model, 'setAtlas').mockRejectedValue(lost());
    // Without its atlas, the region of a link that names both cannot be selected.
    const select = vi.spyOn(engine.model, 'select').mockImplementation(() => {
      throw new Error('not drawn');
    });
    const link = 'atlas=hcp-mmp&region=hcp-mmp:left:1&mark=learning:corpus-callosum:blue';
    links.report(await links.restore(decodeState(link), {}));
    expect(session.state.notice!.text).toBe(
      `Not loaded: atlas and selected region. ${RETRY} ` +
        'Part of this link could not be used: your highlights. ' +
        'Not available on this subject: learning:corpus-callosum.',
    );
    atlas.mockRestore();
    select.mockRestore();
    highlights.replace.mockClear();
    session.retryNotice();
    await vi.waitFor(() => expect(highlights.replace).toHaveBeenCalled());
    expect(engine.model.settings.atlas).toBe('hcp-mmp');
    expect(engine.model.state.selectedRegion?.id).toBe('hcp-mmp:left:1');
    expect(session.state.notice).toBeNull();
  });

  it.each([
    { link: 'tab=circuits&circuit=language&step=2', named: 'circuit step' },
    { link: 'tab=anatomy&region=destrieux:left:29&cases=M2295', named: 'stroke cases' },
  ])('LINK-27 names the $named that did not download', async ({ link, named }) => {
    const { links, session, strokeCases } = restorer(
      {},
      { hooks: { openLandmark: () => Promise.reject(lost()) } },
    );
    strokeCases.known.mockRejectedValue(lost());
    links.report(await links.restore(decodeState(link), {}));
    expect(session.state.notice?.text).toBe(`Not loaded: ${named}. ${RETRY}`);
  });

  it('LINK-27 offers a reload once the site was updated, and says nothing once overtaken', async () => {
    const { links, engine, session, commands } = restorer();
    const cut = vi.spyOn(engine.sections, 'setMode');
    cut.mockRejectedValue(new AssetError('asset-updated', 'gone'));
    links.report(await links.restore(decodeState('cut=coronal'), {}));
    expect(session.state.notice).toMatchObject({
      action: 'reload',
      text: t('en', 'errors').updated,
    });
    session.dismissNotice();
    cut.mockImplementation(async () => {
      commands.begin();
      throw lost();
    });
    links.report(await links.restore(decodeState('cut=coronal'), {}));
    expect(session.state.notice).toBeNull();
  });

  it.each<[string, string, (scene: ReturnType<typeof restorer>) => unknown]>([
    ['atlas', 'atlas=hcp-mmp', ({ commands }) => commands.chooseAtlas('hcp-mmp')],
    ['section', 'cut=coronal', ({ commands }) => commands.cut('axial', commands.begin())],
  ])('LINK-27 the %s chosen again by hand retires the error', async (named, link, choose) => {
    const scene = restorer();
    const { links, engine, session } = scene;
    vi.spyOn(engine.model, 'setAtlas').mockRejectedValueOnce(lost());
    vi.spyOn(engine.sections, 'setMode').mockRejectedValueOnce(lost());
    links.report(await links.restore(decodeState(link), {}));
    expect(session.state.notice?.text).toBe(`Not loaded: ${named}. ${RETRY}`);
    await choose(scene);
    expect(session.state.notice).toBeNull();
  });

  it('LINK-27 says what did not download though the link’s deficit opens after it', async () => {
    const { links, engine, session, commands } = restorer(
      {},
      { hooks: { openDeficit: () => void commands.begin() } },
    );
    vi.spyOn(engine.sections, 'setMode').mockRejectedValueOnce(lost());
    links.report(await links.restore(decodeState('tab=deficits&deficit=aphasia&cut=axial'), {}));
    expect(session.state.notice?.text).toBe(`Not loaded: section. ${RETRY}`);
  });

  it('LINK-27 an error still being judged when the next link opens is not said over it', async () => {
    let answer!: () => void;
    vi.stubGlobal('location', { pathname: '/' });
    vi.stubGlobal(
      'fetch',
      () => new Promise((resolve) => (answer = () => resolve(new Response()))),
    );
    const { links, engine, session } = restorer();
    const error = new TypeError('Failed to fetch dynamically imported module');
    const judged = judgeLostFile(error);
    vi.spyOn(engine.sections, 'setMode').mockRejectedValueOnce(error);
    links.report(await links.restore(decodeState('cut=coronal'), {}));
    links.report(await links.restore(decodeState('hemi=left'), {}));
    answer();
    await judged;
    await Promise.resolve();
    vi.unstubAllGlobals();
    expect(session.state.notice).toBeNull();
  });

  it('LINK-27 the next link opened retires what the last one could not download', async () => {
    const { links, engine, session } = restorer();
    vi.spyOn(engine.sections, 'setMode').mockRejectedValueOnce(lost());
    links.report(await links.restore(decodeState('cut=coronal'), {}));
    expect(session.state.notice).not.toBeNull();
    links.report(await links.restore(decodeState('hemi=left'), {}));
    expect(session.state.notice).toBeNull();
  });
});

describe('what a link leaves unnamed', () => {
  it.each([
    ['disorder effects', 'setDisorderShown', 'disorderShown'],
    ['a region’s connectivity', 'setConnectivitySeed', 'connectivitySeed'],
  ] as const)(
    'LINK-11 takes %s off the cortex, so the link’s colour shows',
    async (_, set, shown) => {
      const { links, session } = setup();
      session[set]('destrieux:left:29');
      await links.restore(decodeState('colors=network'), {});
      expect(session.state[shown]).toBeNull();
    },
  );

  it('LINK-11 draws the cortex on its pial surface again', async () => {
    const { links, userMap } = setup();
    userMap.setSurface('white');
    await links.restore(decodeState('colors=network'), {});
    expect(userMap.surface).toBe('pial');
  });

  it('LINK-11 puts everything it does not name back to the defaults', async () => {
    const { restore, engine, session, lesson } = restorer();
    await engine.model.setAtlas('hcp-mmp');
    engine.model.select('hcp-mmp:left:1');
    await engine.sections.setMode('coronal');
    await engine.sections.load();
    engine.sections.setWindow(50, 60);
    lesson.start('language');
    expect(await restore('hemi=right')).toEqual([]);
    expect(engine.model.settings).toMatchObject({
      atlas: 'destrieux',
      detail: 'learning',
      cutAtlas: 'destrieux',
      cutActive: false,
      hemisphere: 'right',
    });
    expect(engine.model.state.selectedRegion).toBeNull();
    expect(engine.sections.state.mode).toBe('off');
    expect(engine.sections.display).toMatchObject({ windowCenter: 100, windowWidth: 200 });
    expect(lesson.state.circuit).toBeNull();
    expect(session.state.explorer).toBe('anatomy');
  });
});

describe('the camera a link restores', () => {
  const faceCut = (engine: ReturnType<typeof setup>['engine']) =>
    vi.spyOn(engine.camera, 'faceCut');

  it.each([
    { hash: 'cut=coronal&pos=-12.5&rev=1', view: 'posterior' },
    { hash: 'cut=oblique&tilt=40&az=-60&pos=3', view: 'oblique' },
  ])('LINK-12 $hash faces the cut when no view is named', async ({ hash, view }) => {
    const { restore, engine, session } = restorer();
    // A view other than the cut's own, so the view can only come from what faceCut reports.
    session.setView('left');
    const spy = faceCut(engine);
    await restore(hash);
    expect(spy).toHaveBeenCalledOnce();
    expect(session.state.view).toBe(view);
  });

  it.each([
    { hash: 'cut=axial&view=left', view: 'left' },
    { hash: 'cut=axial&rev=1&view=superior', view: 'superior' },
  ])('LINK-12 $hash frames the view the link names', async ({ hash, view }) => {
    const { restore, engine, session } = restorer();
    const spy = faceCut(engine);
    await restore(hash);
    expect(spy).not.toHaveBeenCalled();
    expect(session.state.view).toBe(view);
  });
});

describe('the Tracts excursion and the panels', () => {
  it('LINK-13 ends the Tracts excursion before applying the display, unless the link opens Tracts', async () => {
    const { restore, engine, log } = restorer({}, { hooks: { tractsExcursionOpen: () => true } });
    const setHemisphere = engine.model.setHemisphere.bind(engine.model);
    engine.model.setHemisphere = (value) => {
      log.push('setHemisphere');
      setHemisphere(value);
    };
    await restore('tab=anatomy&hemi=left');
    expect(log.filter((line) => line !== 'forgetScenes')).toEqual([
      'chooseExplorer(anatomy)',
      'setHemisphere',
      'chooseExplorer(anatomy)',
    ]);
    log.length = 0;
    await restore('tab=diffusion&hemi=right');
    expect(log).toEqual(['setHemisphere', 'forgetScenes', 'chooseExplorer(diffusion)']);
  });

  it('LINK-14 opens the tab, function and lesson the link names once the scene is applied', async () => {
    const { restore, session, lesson, log } = restorer();
    expect(await restore('tab=functions&function=language')).toEqual([]);
    expect(session.state).toMatchObject({
      explorer: 'functions',
      selectedFunction: 'language',
      selectedDeficit: null,
    });
    expect(lesson.state.circuit).toBeNull();
    expect(log).toContain('forgetScenes');
    expect(await restore('tab=circuits&circuit=language&step=2')).toEqual([]);
    expect(lesson.state).toMatchObject({ circuit: 'language', step: 1 });
    expect(session.state.selectedFunction).toBeNull();
  });

  it('LINK-14 opens a deficit, and says a circuit the build lacks was not applied, closing the lesson', async () => {
    const { restore, session, lesson } = restorer();
    await restore('tab=deficits&deficit=aphasia');
    expect(session.state).toMatchObject({ explorer: 'deficits', selectedDeficit: 'aphasia' });
    expect(await restore('tab=circuits&circuit=bogus&step=9')).toEqual(['circuit', 'step']);
    expect(lesson.state.circuit).toBeNull();
  });

  it('LINK-15 opens a lesson linked without its landmark on that landmark, keeping the scene first', async () => {
    const { restore, log } = restorer();
    await restore('tab=circuits&circuit=language&step=2');
    expect(log.filter((line) => /^(remember|openLandmark)/.test(line))).toEqual([
      'rememberLessonScene(object)',
      'openLandmark(destrieux:left:2)',
    ]);
  });

  it('LINK-15 reports step when the landmark fails, and leaves a landmark the link names alone', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = restorer(
      {},
      {
        hooks: {
          openLandmark: async () => {
            throw new Error('not drawn');
          },
        },
      },
    );
    expect((await failing.restore('tab=circuits&circuit=language&step=2'))!.at(-1)).toBe('step');
    const named = restorer();
    await named.restore('tab=circuits&circuit=language&step=2&region=destrieux:left:1');
    expect(named.log.some((line) => line.startsWith('openLandmark'))).toBe(false);
  });

  it('opens a lesson linked on its whole route on that route, keeping the scene first', async () => {
    const { restore, log, lesson } = restorer();
    expect(await restore('tab=circuits&circuit=language&step=2&route=1')).toEqual([]);
    expect(log.filter((line) => /^(remember|openLandmark|holdRoute)/.test(line))).toEqual([
      'rememberLessonScene(object)',
      'holdRoute(language)',
    ]);
    expect(lesson.state).toMatchObject({ circuit: 'language', step: 1, route: true });
  });

  it('LINK-15 returns null when a later command overtakes the landmark', async () => {
    const { restore } = restorer({}, { hooks: { openLandmark: async () => false } });
    expect(await restore('tab=circuits&circuit=language&step=2')).toBeNull();
  });

  it('LINK-16 shows the detail without an atlas-less item being left unopened', async () => {
    const { restore, log } = restorer();
    await restore('tab=functions&function=language');
    expect(log.filter((line) => /^(showDetail|open)/.test(line))).toEqual([
      'showDetail',
      'openFunction(language)',
    ]);
    log.length = 0;
    await restore('tab=functions&function=language&atlas=destrieux');
    expect(log.filter((line) => /^(showDetail|open)/.test(line))).toEqual(['showDetail']);
    log.length = 0;
    await restore('tab=deficits&deficit=aphasia&atlas=destrieux');
    expect(log.filter((line) => /^(showDetail|open)/.test(line))).toEqual(['showDetail']);
    log.length = 0;
    await restore('tab=deficits&deficit=aphasia');
    expect(log.filter((line) => /^(showDetail|open)/.test(line))).toEqual([
      'showDetail',
      'openDeficit(aphasia)',
    ]);
    log.length = 0;
    await restore('tab=anatomy');
    expect(log.filter((line) => /^(showDetail|open)/.test(line))).toEqual([]);
  });
});

describe('a published coordinate in the link', () => {
  const metadata = {
    radius_mm: 5,
    spaces: [{ id: 'mni152nlin2009casym' }],
  } as unknown as CoordinateSpaces;
  /** Every coordinate lands 1 mm to the right, except one beyond the template's brain. */
  const coordinates = {
    metadata,
    map: vi.fn(async ([x, y, z]: readonly number[], _space: string) =>
      x! > 80 ? null : ([x! + 1, y!, z!] as [number, number, number]),
    ),
  };

  it('carries the coordinate as entered and its space, never as a lesion or its tract', () => {
    const { links, lesion, calls } = setup({}, undefined, { coordinates });
    Object.assign(lesion, {
      sphere: { centre: [-41, 22, 6], radius: 5 },
      selectedTract: 'arcuate-left',
      coordinate: { entered: [-42, 22, 6], space: 'unstated' },
    });
    links.write();
    const hash = calls.at(-1)![1] as string;
    expect(hash).toMatch(/&coord=-42,22,6&space=unstated$/);
    expect(hash).not.toMatch(/lesion|lesiontract/);
  });

  it('places it where its field lands it, at the published radius, its report shown', async () => {
    const showDetail = vi.fn();
    const { links, lesion } = setup({}, undefined, { coordinates, hooks: { showDetail } });
    expect(await links.restore(decodeState('coord=-42,22,6&space=unstated'), {})).toEqual([]);
    expect(coordinates.map).toHaveBeenLastCalledWith([-42, 22, 6], 'unstated');
    expect(lesion.placeCoordinate.mock.calls).toEqual([
      [{ entered: [-42, 22, 6], space: 'unstated' }, [-41, 22, 6], 5],
    ]);
    expect(lesion.restore).not.toHaveBeenCalled();
    expect(showDetail).toHaveBeenCalledOnce();
  });

  it('names a coordinate beyond the template’s brain as not applied, and takes the old sphere away', async () => {
    const { links, lesion } = setup({}, undefined, { coordinates });
    lesion.sphere = { centre: [0, 0, 0], radius: 10 };
    expect(await links.restore(decodeState('coord=90,0,0&space=mni152nlin2009casym'), {})).toEqual([
      'coord',
      'space',
    ]);
    expect(lesion.placeCoordinate).not.toHaveBeenCalled();
    expect(lesion.remove).toHaveBeenCalledOnce();
  });

  it('takes no coordinate on an anatomy that publishes no spaces', async () => {
    const { links, lesion } = setup();
    expect(await links.restore(decodeState('coord=-42,22,6&space=unstated'), {})).toEqual([
      'coord',
      'space',
    ]);
    expect(lesion.placeCoordinate).not.toHaveBeenCalled();
  });
});

describe('the visual-field map', () => {
  it('is written from the Circuits tab with its dot, and restored with it', async () => {
    const { links, lesson, session } = setup();
    session.setExplorer('circuits');
    lesson.openMap('visual-field', { x: -3.21, y: 1.5, radius: 0.8 });
    expect(links.linkState()).toMatchObject({
      circuitMap: 'visual-field',
      mapDot: { x: -3.21, y: 1.5, radius: 0.8 },
    });
    lesson.close();
    expect(
      await links.restore(decodeState('tab=circuits&map=visual-field&dot=4,-2,1.5'), {}),
    ).toEqual([]);
    expect(lesson.state).toMatchObject({ map: 'visual-field', dot: { x: 4, y: -2, radius: 1.5 } });
  });

  it('is left out where the anatomy publishes no retinotopy, and a link without it closes it', async () => {
    const { retinotopy: _, ...blind } = published;
    const { links, lesson } = setup({}, published.anatomy.id, {
      engineOptions: { manifest: blind },
    });
    expect(
      await links.restore(decodeState('tab=circuits&map=visual-field&dot=4,-2,1.5'), {}),
    ).toEqual(['map', 'dot']);
    expect(lesson.state.map).toBeUndefined();
    const sighted = setup();
    sighted.lesson.openMap('visual-field', { x: 1, y: 1, radius: 1 });
    await sighted.links.restore(decodeState('tab=circuits'), {});
    expect(sighted.lesson.state.map).toBeUndefined();
  });
});

/** Links over the lessons and excursions the app wires them to. */
function wiredScene() {
  const scene = createScene();
  const { excursions } = scene;
  const links = createLinks({
    engine: scene.engine,
    session: scene.session,
    lesson: scene.lesson,
    view: scene.view,
    lesion: {
      sphere: null,
      mode: 'lesion',
      selectedTract: null,
      heldOpacity: null,
      restore: vi.fn(),
      remove: vi.fn(),
      coordinate: null,
      placeCoordinate: vi.fn(),
    },
    donorSections: { shown: null, ask() {}, published: async () => true },
    strokeCases: {
      available: false,
      chosen: [],
      heldOpacity: null,
      heldColor: null,
      show: vi.fn(),
      clear: vi.fn(),
      known: vi.fn(),
    },
    highlights: { list: [], status: 'drawn', replace: vi.fn() },
    userMap: {
      available: false,
      linked: [],
      listed: [],
      heldColor: null,
      place: () => [],
      removeLinked() {},
      setSurface() {},
    },
    coordinates: null,
    link: createLinkWriter(() => {}),
    commands: scene.commands,
    clinical: scene.clinical,
    circuits: scene.circuits,
    hooks: {
      chooseExplorer: excursions.chooseExplorer,
      tractsExcursionOpen: () => excursions.tractsHeld,
      keepTracts: excursions.keepTracts,
      forgetScenes: excursions.forget,
      hidInternal: () => excursions.hidInternal,
      keepInternalHidden: excursions.keepInternalHidden,
      frameDeficit: excursions.frameDeficit,
      rememberLessonScene: () => excursions.holdBeforeLesson(),
      openLandmark: excursions.openLandmark,
      holdRoute: excursions.holdRoute,
      routeOpacity: () => excursions.routeOpacity,
      readerOpacity: excursions.readerOpacity,
      revealInTree() {},
      showDetail() {},
      openFunction() {},
      openDeficit() {},
      showTracts: async () => {},
      sayMap() {},
    },
    defaultAnatomy: 'cdmd',
    followLanguage: (lang) => lang,
    page: { history: { replaceState() {} }, location: { pathname: '/', search: '' } } as never,
    reopen() {},
  });
  return { ...scene, links };
}

describe('a link written on a whole route', () => {
  it('reopens as written: the route, the region picked on it, the camera and the reader’s own opacity', async () => {
    const { links, excursions, engine, circuits, lesson } = wiredScene();
    const circuit = circuits.all[0]!;
    engine.model.setCortexOpacity(0.6);
    excursions.chooseExplorer('circuits');
    await excursions.openCircuit(circuit.id);
    // On the route, the reader picks a landmark and turns the camera.
    const picked = circuit.steps[1]!.region;
    engine.model.select(picked);
    engine.camera.placeOrbit({ position: [240, 60, 30], target: [0, -10, 5] });
    const written = encodeState(links.linkState());
    expect(decodeState(written).state).toMatchObject({
      circuit: circuit.id,
      circuitRoute: true,
      selectedRegion: picked,
      cortexOpacity: 0.6,
      orbit: { position: [240, 60, 30], target: [0, -10, 5] },
    });

    await excursions.leaveLesson();
    engine.model.select(null);
    engine.camera.applyView('left');
    expect(await links.restore(decodeState(written), {})).toEqual([]);
    expect(lesson.state.route).toBe(true);
    expect(engine.model.settings.cortexOpacity).toBe(
      engine.model.manifest.appearance.see_through_opacity,
    );
    expect(encodeState(links.linkState())).toBe(written);
  });

  it('opening another lesson on its picked landmark drops the display the open lesson set', async () => {
    const { links, excursions, circuits } = wiredScene();
    const [first, second] = circuits.all;
    excursions.chooseExplorer('circuits');
    await excursions.openCircuit(second!.id);
    await excursions.openLessonStep(0);
    const written = encodeState(links.linkState());
    expect(decodeState(written).state).toMatchObject({
      circuit: second!.id,
      selectedRegion: second!.steps[0]!.region,
    });
    await excursions.leaveLesson();
    await excursions.openCircuit(first!.id);
    await excursions.openLessonStep(0);
    expect(excursions.displayBaseline).not.toEqual(DEFAULT_DISPLAY);

    expect(await links.restore(decodeState(written), {})).toEqual([]);
    // The link's scene stands as a fresh load of it does, counted from the defaults.
    expect(excursions.displayBaseline).toEqual(DEFAULT_DISPLAY);
  });
});

describe('a link written over the tracts', () => {
  const written = (scene: ReturnType<typeof wiredScene>) =>
    decodeState(encodeState(scene.links.linkState()));

  it('on Tracts, and with the tracts kept on another tab, carries the opacity the cortex had before them', async () => {
    for (const before of [1, 0.64]) {
      for (const kept of [false, true]) {
        const first = wiredScene();
        first.engine.model.setCortexOpacity(before);
        first.excursions.chooseExplorer('diffusion');
        if (kept) {
          first.excursions.keepTracts(true);
          first.excursions.chooseExplorer('anatomy');
        }
        const shown = first.engine.model.settings.cortexOpacity;
        const reopened = wiredScene();
        expect(await reopened.links.restore(written(first), {})).toEqual([]);
        expect(reopened.engine.model.settings.cortexOpacity).toBe(shown);
        reopened.excursions.keepTracts(false);
        reopened.excursions.chooseExplorer('anatomy');
        expect(reopened.engine.model.settings.cortexOpacity).toBe(before);
      }
    }
  });

  it('carries the opacity the reader chose over them', () => {
    const scene = wiredScene();
    scene.excursions.chooseExplorer('diffusion');
    scene.engine.model.setCortexOpacity(0.4);
    expect(written(scene).state.cortexOpacity).toBe(0.4);
  });

  it('on a whole route opened over kept tracts, carries the opacity from before both', async () => {
    const scene = wiredScene();
    scene.excursions.chooseExplorer('diffusion');
    scene.excursions.keepTracts(true);
    scene.excursions.chooseExplorer('circuits');
    await scene.excursions.openCircuit(scene.circuits.all[0]!.id);
    expect(scene.links.linkState()).toMatchObject({ circuitRoute: true, cortexOpacity: 1 });
  });
});

describe('highlights in the link', () => {
  it('LINK-25 carries the reader’s highlights in order; a link replaces them, and one without any clears them', async () => {
    const { links, highlights, calls } = setup();
    highlights.list = [
      { region: 'destrieux:left:29', color: 'green' },
      { region: 'aseg:left:17', color: 'blue' },
    ];
    links.write();
    expect(calls.at(-1)![1]).toContain('mark=destrieux:left:29:green,aseg:left:17:blue');
    expect(await links.restore(decodeState('hemi=left&mark=aseg:left:17:violet'), {})).toEqual([]);
    expect(highlights.list).toEqual([{ region: 'aseg:left:17', color: 'violet' }]);
    expect(await links.restore(decodeState('hemi=right'), {})).toEqual([]);
    expect(highlights.list).toEqual([]);
    expect(links.linkState().highlights).toBeNull();
  });

  it('LINK-25 names mark when a region is not this anatomy’s, and applies none of the set', async () => {
    const { links, highlights } = setup();
    highlights.list = [{ region: 'destrieux:left:29', color: 'green' }];
    expect(
      await links.restore(decodeState('mark=aseg:left:17:blue,destrieux:left:9999:pink'), {}),
    ).toEqual(['mark']);
    expect(highlights.list).toEqual([]);
  });

  it('LINK-25 names the regions, parts and tracts this subject lacks, and counts those past five', async () => {
    const { links, session } = setup();
    const said = async (hash: string) => {
      links.report(await links.restore(decodeState(hash), {}));
      return session.state.notice?.text;
    };
    expect(await said('mark=aseg:left:17:blue,destrieux:left:9999:pink')).toBe(
      'Part of this link could not be used: your highlights. ' +
        'Not available on this subject: destrieux:left:9999.',
    );
    session.dismissNotice();
    expect(await said('tab=diffusion&tracts=af-left,withdrawn&hidden=a,b,c,d,e,f')).toBe(
      'Part of this link could not be used: hidden parts and tracts. ' +
        'Not available on this subject: a, b, c, d, e, and 2 more.',
    );
  });

  it('LINK-25 leaves out highlights a masthead colour lifted, so the link opens on that colour; set aside, they travel', () => {
    const { links, highlights, calls } = setup({ surfaceColor: 'lobe' });
    highlights.list = [{ region: 'destrieux:left:29', color: 'green' }];
    highlights.status = 'lifted';
    links.write();
    expect(calls.at(-1)![1]).toContain('colors=lobe');
    expect(calls.at(-1)![1]).not.toContain('mark=');
    expect(links.linkState().highlights).toBeNull();
    highlights.status = 'aside';
    expect(links.linkState().highlights).toEqual([{ region: 'destrieux:left:29', color: 'green' }]);
  });
});

describe('names on the brain in the link', () => {
  it('LINK-26 carries names=1 while the names are on; a link turns them on, and one without them off', async () => {
    const { links, session, calls } = setup();
    links.write();
    expect(calls.at(-1)![1]).not.toContain('names=');
    session.setNamesShown(true);
    links.write();
    expect(calls.at(-1)![1]).toContain('&names=1');
    session.setNamesShown(false);
    expect(await links.restore(decodeState('hemi=left&names=1'), {})).toEqual([]);
    expect(session.state.namesShown).toBe(true);
    expect(await links.restore(decodeState('hemi=right'), {})).toEqual([]);
    expect(session.state.namesShown).toBe(false);
    expect(await links.restore(decodeState('names=yes'), {})).toEqual(['names']);
  });
});

describe('NeuroVault images in the link', () => {
  const spaces = {
    metadata: {
      spaces: [{ id: 'mni152nlin2009casym', label: 'MNI152NLin2009cAsym' }],
      unstated: { reads_as: 'mni152nlin2009casym', alternatives: [] },
    } as unknown as CoordinateSpaces,
    map: async () => null,
  };
  /** neurovault.org, answering every image; while `down`, its answers carry no CORS header. */
  function neurovault() {
    const site = { down: false, fileGone: false, name: 'lh.nii.gz' };
    vi.stubGlobal('fetch', async (url: string, { mode }: RequestInit) => {
      if (site.down) throw new TypeError('Failed to fetch');
      if (site.fileGone && !url.includes('/api/')) {
        if (mode === 'no-cors') return new Response();
        throw new TypeError('Failed to fetch');
      }
      if (!url.includes('/api/')) return new Response(new Uint8Array(4));
      return Response.json({
        name: 'Left hand',
        file: `http://neurovault.org/media/images/457/${site.name}`,
        file_size: 4,
        map_type: 'Z map',
        target_template_image: 'GenericMNI',
        not_mni: false,
      });
    });
    return site;
  }
  const site = (hooks: Partial<LinkHooks> = {}) => {
    const answers = neurovault();
    return Object.assign(setup({}, undefined, { coordinates: spaces, hooks }), { answers });
  };
  afterEach(() => vi.unstubAllGlobals());

  it('NVLT-13 opens a link’s image without holding up the scene, keeping it in the link meanwhile', async () => {
    const page = site();
    const { links, userMap, engine, session } = page;
    expect(await links.restore(decodeState('colors=atlas&neurovault=3155:3.1'), {})).toEqual([]);
    links.report([]);
    expect(userMap.maps[0]!.state).toEqual({ status: 'loading', name: 'NeuroVault 3155' });
    expect(encodeState(links.linkState())).toContain('neurovault=3155:3.1');
    await settle(page, 0);
    await expect.poll(() => userMap.drawn).toBe(true);
    // The stage takes the tissue colour for the map; the link keeps the colour it replaced.
    expect(engine.model.settings.surfaceColor).toBe('tissue');
    const { surfaceColor, neurovault } = links.linkState();
    expect(surfaceColor).toBe('atlas');
    expect(encodeState({ neurovault: neurovault! })).toBe('neurovault=3155:3.1');
    expect(session.state.notice).toBeNull();
  });

  it('NVLT-14 says a linked map that is not drawn needs a threshold', async () => {
    const page = site();
    // Only an upper limit is given: Planum guesses no threshold beside it.
    await page.links.restore(decodeState('neurovault=3155::6'), {});
    page.links.report([]);
    await settle(page, 0);
    await expect
      .poll(() => page.session.state.notice)
      .toMatchObject({ kind: 'info', text: t('en', 'overlay').waiting('NeuroVault 3155') });
  });

  it('NVLT-27 a link without a threshold draws the map, and keeps no numbers', async () => {
    const page = site();
    await page.links.restore(decodeState('neurovault=3155'), {});
    page.links.report([]);
    await settle(page, 0);
    await expect.poll(() => page.userMap.drawn).toBe(true);
    // 25% and 75% of the summary's largest value, 8.
    expect(page.userMap.maps[0]!.settings).toMatchObject({ threshold: 2, max: 6 });
    expect(encodeState({ neurovault: page.links.linkState().neurovault! })).toBe('neurovault=3155');
    expect(page.session.state.notice).toBeNull();
  });

  it('NVLT-29 a linked map is said once it is drawn, and never while it is not', async () => {
    const sayMap = vi.fn<LinkHooks['sayMap']>();
    const drawn = site({ sayMap });
    await drawn.links.restore(decodeState('neurovault=3155:3.1'), {});
    expect(sayMap).not.toHaveBeenCalled();
    await settle(drawn, 0);
    await expect.poll(() => sayMap.mock.calls).toEqual([[drawn.userMap.maps[0]]]);

    const waiting = site({ sayMap: sayMap.mockClear() });
    await waiting.links.restore(decodeState('neurovault=3155::6'), {});
    waiting.links.report([]);
    await settle(waiting, 0);
    await expect.poll(() => waiting.session.state.notice).not.toBeNull();
    expect(sayMap).not.toHaveBeenCalled();
  });

  it('NVLT-24 a linked map that is not drawn still takes the atlas’s colours off the brain', async () => {
    const colours = (page: ReturnType<typeof site>) => [
      page.engine.model.settings.surfaceColor,
      page.links.linkState().surfaceColor,
    ];
    const missing = site();
    missing.answers.down = true;
    await missing.links.restore(decodeState('colors=network&neurovault=3155:3.1'), {});
    // From the start, not once the failure is known.
    expect(colours(missing)).toEqual(['tissue', 'network']);
    await expect.poll(() => missing.userMap.maps[0]!.state.status).toBe('error');
    expect(colours(missing)).toEqual(['tissue', 'network']);
    missing.userMap.maps[0]!.remove();
    expect(colours(missing)).toEqual(['network', 'network']);

    const waiting = site();
    await waiting.links.restore(decodeState('neurovault=3155::6'), {});
    await settle(waiting, 0);
    await expect.poll(() => waiting.userMap.maps[0]!.state.status).toBe('ready');
    expect(waiting.userMap.drawn).toBe(false);
    expect(colours(waiting)).toEqual(['tissue', 'atlas']);

    // Opened from Overlay, an image that fails leaves the reader's colours.
    const own = site();
    own.answers.down = true;
    const [asked] = decodeState('neurovault=3155:3.1').state.neurovault!;
    await own.userMap.maps[0]!.open(asked!);
    expect(own.userMap.maps[0]!.state.status).toBe('error');
    expect(colours(own)).toEqual(['atlas', 'atlas']);
  });

  it('NVLT-15 names a linked map that fails, with a retry that opens it', async () => {
    const page = site();
    const { links, session, userMap, answers } = page;
    answers.down = true;
    await links.restore(decodeState('neurovault=3155:3.1'), {});
    links.report([]);
    await expect.poll(() => session.state.notice?.action).toBe('retry');
    expect(session.state.notice!.text).toBe(
      `${t('en', 'overlay').failed('NeuroVault 3155')} ${t('en', 'overlay').reasons.noImage}`,
    );
    expect(encodeState({ neurovault: links.linkState().neurovault! })).toBe('neurovault=3155:3.1');
    answers.down = false;
    session.retryNotice();
    await settle(page, 0);
    await expect.poll(() => userMap.drawn).toBe(true);
    expect(session.state.notice).toBeNull();
  });

  it('NVLT-25 says when NeuroVault does not give the file, which a busy server may give on retry', async () => {
    const page = site();
    const { links, session, userMap, answers } = page;
    answers.fileGone = true;
    await links.restore(decodeState('neurovault=3155:3.1'), {});
    links.report([]);
    await expect.poll(() => session.state.notice?.action).toBe('retry');
    expect(session.state.notice!.text).toBe(
      `${t('en', 'overlay').failed('NeuroVault 3155')} ${t('en', 'overlay').reasons.noFile}`,
    );
    answers.fileGone = false;
    session.retryNotice();
    await settle(page, 0);
    await expect.poll(() => userMap.drawn).toBe(true);
  });

  it('NVLT-26 says when the file’s name gives another space than the map is read in', async () => {
    const { nameSays } = overlayTable.en;
    const page = site();
    page.answers.name = 'space-MNI152NLin6Asym_stat-z_statmap.nii.gz';
    await page.links.restore(decodeState('neurovault=3155:3.1'), {});
    page.links.report([]);
    await settle(page, 0);
    await expect
      .poll(() => page.session.state.notice)
      .toMatchObject({
        kind: 'info',
        text: `NeuroVault 3155. ${nameSays('MNI152NLin6Asym', 'MNI152NLin2009cAsym')}`,
      });
    expect(page.userMap.maps[0]!.space).toBe('unstated');
  });

  it('NVLT-16 a link replaces the images and gives their colour back, and leaves the reader’s files', async () => {
    const page = site();
    const { links, userMap, engine } = page;
    const own = userMap.add(new File([new Uint8Array(4)], 'mine.nii'));
    await settle(page, 0);
    await own;
    await links.restore(decodeState('colors=atlas&neurovault=3155:3.1'), {});
    await settle(page, 1);
    await expect.poll(() => userMap.drawn).toBe(true);
    // Two images, and one slot free of the reader's own file.
    expect(await links.restore(decodeState('neurovault=1:2,2:2'), {})).toEqual(['neurovault']);
    expect(userMap.listed.map(({ title }) => title)).toEqual(['mine']);
    expect(engine.model.settings.surfaceColor).toBe('atlas');
  });

  it('NVLT-17 an image the reader removes while it downloads is not said to have failed', async () => {
    const page = site();
    await page.links.restore(decodeState('neurovault=3155'), {});
    page.links.report([]);
    page.userMap.removeLinked();
    await new Promise((resolve) => setTimeout(resolve));
    expect(page.session.state.notice).toBeNull();
    expect(page.links.linkState().neurovault).toBeNull();
  });

  it('NVLT-17 an image replaced by a file while it downloads says nothing of that file', async () => {
    const page = site();
    let answer!: (response: Response) => void;
    vi.stubGlobal('fetch', () => new Promise((resolve) => (answer = resolve)));
    await page.links.restore(decodeState('neurovault=3155'), {});
    page.links.report([]);
    await expect.poll(() => answer).toBeDefined();
    const [map] = page.userMap.maps;
    const own = map!.open(new File([new Uint8Array(4)], 'mine.nii'));
    await settle(page, 0);
    await own;
    answer(Response.json({}));
    await new Promise((resolve) => setTimeout(resolve));
    expect(map!.title).toBe('mine');
    expect(page.session.state.notice).toBeNull();
  });

  it('NVLT-18 a brain without the image’s template, or a reader’s scan, does not take it', async () => {
    const page = site();
    expect(await page.links.restore(decodeState('neurovault=3155:3::spm12'), {})).toEqual([
      'neurovault',
    ]);
    const scan = setup({}, undefined, {
      coordinates: spaces,
      engineOptions: {
        manifest: { ...published, anatomy: { ...published.anatomy, id: SCAN_ANATOMY } },
      },
    });
    expect(await scan.links.restore(decodeState('neurovault=3155:3'), {})).toEqual(['neurovault']);
  });

  it('NVLT-19 the image goes along to another published brain, and not to the reader’s scan', async () => {
    const page = site();
    await page.links.restore(decodeState('neurovault=3155:3.1'), {});
    page.links.switchAnatomy('mni152');
    expect(page.calls.filter(([name]) => name === 'replace').at(-1)![1]).toContain(
      'neurovault=3155:3.1',
    );
    page.links.openScan();
    expect(page.calls.filter(([name]) => name === 'replace').at(-1)![1]).not.toContain(
      'neurovault',
    );
  });
});
