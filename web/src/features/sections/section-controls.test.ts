// The plane choice, the slider queue and the Linked MRI opener, over the fake engine.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import manifest from '../../../../public/models/cdmd/manifest.json' with { type: 'json' };
import template from '../../../../public/models/mni152/manifest.json' with { type: 'json' };
import { createFakeEngine } from '../../lib/engine/fake.ts';
import type { FakeEngine } from '../../lib/engine/fake.ts';
import { createEngineSync } from '../../lib/state/engine-sync.svelte.ts';
import type { CutMode, Manifest } from '../../lib/types/index.ts';
import { createSectionControls } from './section-controls.svelte.ts';
import type { SectionControlsDeps } from './section-controls.svelte.ts';

const published = manifest as unknown as Manifest;

/** A promise the test settles. */
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

let engine: FakeEngine;
let setView: ReturnType<typeof vi.fn<(view: string) => boolean>>;
let openLinkedMri: ReturnType<typeof vi.fn<SectionControlsDeps['openLinkedMri']>>;
let onClosed: ReturnType<typeof vi.fn<SectionControlsDeps['onClosed']>>;
let cut: ReturnType<typeof vi.fn<(plane: CutMode, current: () => boolean) => Promise<boolean>>>;

function build() {
  const engineState = createEngineSync(engine);
  return createSectionControls({
    engine,
    engineState,
    commands: { begin: () => () => true, cut },
    session: { setView },
    onClosed,
    openLinkedMri,
  });
}

beforeEach(() => {
  engine = createFakeEngine({ manifest: published });
  setView = vi.fn(() => true);
  openLinkedMri = vi.fn(async () => {});
  onClosed = vi.fn(async () => {});
  cut = vi.fn(async (plane: CutMode) => {
    await engine.sections.setMode(plane);
    return true;
  });
});

afterEach(() => vi.restoreAllMocks());

const calls = (method: string) =>
  engine.calls.filter((call) => call.domain === 'sections' && call.method === method);

describe('choosing a plane', () => {
  test('names it at once while its anatomy is prepared, then faces the cut', async () => {
    const landed = deferred<boolean>();
    cut.mockImplementationOnce(async (plane) => {
      await engine.sections.setMode(plane);
      return landed.promise;
    });
    const controls = build();
    const choosing = controls.choose('coronal');
    expect(controls.plane).toBe('coronal');
    expect(controls.pending).toBe(true);
    landed.resolve(true);
    await choosing;
    expect(controls.pending).toBe(false);
    expect(controls.state.mode).toBe('coronal');
    expect(calls('setMode').map((call) => call.args[0])).toEqual(['coronal']);
    expect(engine.calls.some((call) => call.method === 'faceCut')).toBe(true);
    expect(setView).toHaveBeenCalledWith('anterior');
  });

  test('meets the region already selected rather than the midline', async () => {
    const region = published.regions.find(
      (r) => r.atlas === engine.model.state.atlas && r.kind === 'cortex' && r.hemisphere === 'left',
    )!;
    engine.model.select(region.id);
    const controls = build();
    await controls.choose('sagittal');
    expect(controls.offset).toBe(engine.model.anchorOf(region.id)![0]);
    expect(controls.offset).not.toBe(0);
    // At the region itself, not on the midline, so the linked MRI opens on it.
    expect(engine.sections.state.crosshair).toEqual(engine.model.anchorOf(region.id));
  });

  test('a Linked MRI click cuts through the point clicked, not the region already selected', async () => {
    const region = published.regions.find(
      (r) => r.atlas === engine.model.state.atlas && r.kind === 'cortex' && r.hemisphere === 'left',
    )!;
    engine.model.select(region.id);
    engine.sections.setCrosshair([21, -7, 30]);
    const controls = build();
    await controls.showMriPlane('sagittal');
    expect(controls.state.mode).toBe('sagittal');
    expect(engine.sections.state.crosshair).toEqual([21, -7, 30]);
    expect(controls.offset).toBe(21);
    expect(setView).toHaveBeenCalled();
  });

  test('the plane already on screen, or already being prepared, is not cut again', async () => {
    const controls = build();
    await controls.choose('off');
    expect(cut).not.toHaveBeenCalled();
    const landed = deferred<boolean>();
    cut.mockImplementationOnce(() => landed.promise);
    const first = controls.choose('axial');
    await controls.choose('axial');
    expect(cut).toHaveBeenCalledTimes(1);
    landed.resolve(false);
    await first;
  });

  test('a plane chosen while another is prepared overtakes it; only the newer one faces its cut', async () => {
    const sagittal = deferred<boolean>();
    cut.mockImplementationOnce(() => sagittal.promise);
    const controls = build();
    const first = controls.choose('sagittal');
    const second = controls.choose('axial');
    expect(controls.plane).toBe('axial');
    await second;
    sagittal.resolve(true);
    await first;
    expect(controls.state.mode).toBe('axial');
    expect(setView.mock.calls).toEqual([['superior']]);
    expect(controls.pending).toBe(false);
  });

  test('a cut that fails is said, and leaves no plane pending', async () => {
    const error = new Error('cut failed');
    cut.mockRejectedValueOnce(error);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const controls = build();
    await controls.choose('coronal');
    expect(controls.pending).toBe(false);
    expect(controls.plane).toBe('off');
    expect(controls.failure).toBe(error);
    expect(logged).toHaveBeenCalledWith(error);
    // The next change of the cut replaces the failure.
    await engine.sections.setMode('axial');
    expect(controls.failure).toBeNull();
  });
});

test('Close goes back to the whole brain and forgets a plane being prepared', async () => {
  const controls = build();
  await controls.choose('axial');
  cut.mockImplementationOnce(() => new Promise(() => {}));
  void controls.choose('coronal');
  await controls.close();
  expect(controls.pending).toBe(false);
  expect(controls.state.mode).toBe('off');
  expect(controls.current).toBeNull();
  expect(onClosed).toHaveBeenCalledOnce();
});

test('Whole brain in the popover closes the cut as the bar does', async () => {
  const controls = build();
  await controls.choose('coronal');
  expect(onClosed).not.toHaveBeenCalled();
  await controls.choose('off');
  expect(controls.state.mode).toBe('off');
  expect(onClosed).toHaveBeenCalledOnce();
});

test('a plane chosen right after Whole brain keeps the scene that follows a close from replacing it', async () => {
  const controls = build();
  await controls.choose('axial');
  await Promise.all([controls.choose('off'), controls.choose('coronal')]);
  expect(controls.state.mode).toBe('coronal');
  expect(onClosed).not.toHaveBeenCalled();
});

test('a cut closed while it was prepared does not say that its download failed', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const controls = build();
  const preparing = deferred<boolean>();
  cut.mockImplementationOnce(() => preparing.promise);
  const choosing = controls.choose('coronal');
  await controls.close();
  const lost = new Error('offline');
  preparing.reject(lost);
  await choosing;
  expect(controls.state.mode).toBe('off');
  expect(controls.failure).toBeNull();
  expect(logged).toHaveBeenCalledWith(lost);
});

test('a plane chosen while the cut closes keeps the scene that follows a close from replacing it', async () => {
  const controls = build();
  await controls.choose('axial');
  const closing = controls.close();
  await Promise.all([closing, controls.choose('coronal')]);
  expect(controls.state.mode).toBe('coronal');
  expect(onClosed).not.toHaveBeenCalled();
});

test('the slider builds one cut at a time and skips to the newest value', async () => {
  const controls = build();
  await controls.choose('axial');
  const first = deferred();
  const original = engine.sections.setOffsetReady.bind(engine.sections);
  const ready = vi
    .spyOn(engine.sections, 'setOffsetReady')
    .mockImplementationOnce(async (offset) => {
      await first.promise;
      return original(offset);
    });
  controls.slideOffset(5);
  controls.slideOffset(6);
  controls.slideOffset(7);
  expect(ready.mock.calls).toEqual([[5]]);
  first.resolve();
  await vi.waitFor(() => expect(ready.mock.calls).toEqual([[5], [7]]));
  await vi.waitFor(() => expect(controls.offset).toBe(7));
});

describe('choosing again before a download ends', () => {
  test('Axial, Whole brain, Axial: the first Axial settling does not end the second one’s preparation', async () => {
    const first = deferred<boolean>();
    const second = deferred<boolean>();
    const controls = build();
    cut.mockImplementationOnce(() => first.promise);
    const choosingFirst = controls.choose('axial');
    await controls.choose('off');
    cut.mockImplementationOnce(async (plane) => {
      await second.promise;
      await engine.sections.setMode(plane);
      return true;
    });
    const choosingSecond = controls.choose('axial');
    first.resolve(false);
    await choosingFirst;
    expect(controls.plane).toBe('axial');
    expect(controls.pending).toBe(true);
    second.resolve(true);
    await choosingSecond;
    expect(controls.pending).toBe(false);
    expect(controls.state.mode).toBe('axial');
  });
});

describe('the slide queue after a failure', () => {
  test('a rejected build is said, and the next slide still runs', async () => {
    const controls = build();
    await controls.choose('axial');
    const error = new Error('build failed');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const ready = vi.spyOn(engine.sections, 'setOffsetReady').mockRejectedValueOnce(error);
    controls.slideOffset(5);
    await vi.waitFor(() => expect(controls.failure).toBe(error));
    // Acting on the section again replaces the failure, with the mode unchanged.
    controls.slideOffset(6);
    expect(controls.failure).toBeNull();
    await vi.waitFor(() => expect(controls.offset).toBe(6));
    expect(ready.mock.calls).toEqual([[5], [6]]);
  });
});

test('Reverse side keeps the other half and turns the camera to face it', async () => {
  const controls = build();
  await controls.choose('coronal');
  controls.setReverse(true);
  expect(controls.state.reverse).toBe(true);
  expect(setView).toHaveBeenLastCalledWith('posterior');
});

test('the exact field moves the cut directly', async () => {
  const controls = build();
  await controls.choose('axial');
  for (const value of [-12.5, 0, 18.75]) controls.setOffset(value);
  expect(calls('setOffset').map((call) => call.args[0])).toEqual([-12.5, 0, 18.75]);
});

test('on the MNI template a position is its own millimetre, and the cut stays in surface RAS', async () => {
  engine = createFakeEngine({ manifest: template as unknown as Manifest });
  const controls = build();
  await controls.choose('coronal');
  // It opens between the thalami. The cut is 0.9 of the template's millimetres, shifted by 15.75.
  expect(engine.sections.offset).toBe(-1);
  expect(controls.offset).toBeCloseTo(-16.75 / 0.9, 6);
  for (const typed of [-18.6, 0, 37.25]) {
    controls.setOffset(typed);
    expect(engine.sections.offset).toBeCloseTo(0.9 * typed + 15.75, 5);
    expect(controls.offset).toBe(typed);
    expect(controls.current).toMatchObject({ offset: typed, exactOffset: typed, mni: true });
  }
  controls.slideOffset(12);
  await vi.waitFor(() => expect(controls.offset).toBe(12));
  // The drawn range is −128 to 128.
  expect(controls.offsetRange).toEqual([-159, 124]);
});

describe('Linked MRI', () => {
  test('passes on how it was opened, and a second press while it loads does nothing', async () => {
    const loaded = deferred();
    openLinkedMri.mockImplementationOnce(() => loaded.promise);
    const controls = build();
    const opening = controls.openLinkedMri({ instant: true });
    expect(controls.opening).toBe(true);
    await controls.openLinkedMri({ instant: false });
    expect(openLinkedMri.mock.calls).toEqual([[{ instant: true }]]);
    loaded.resolve();
    await opening;
    expect(controls.opening).toBe(false);
    await controls.openLinkedMri({ instant: false });
    expect(openLinkedMri.mock.calls).toEqual([[{ instant: true }], [{ instant: false }]]);
  });

  test('a failure to open is said, and the opener is free again', async () => {
    const error = new Error('no scan');
    openLinkedMri.mockRejectedValueOnce(error);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const controls = build();
    await controls.openLinkedMri({ instant: false });
    expect(controls.failure).toBe(error);
    expect(controls.opening).toBe(false);
  });

  test('MRI-2 a failure to open is the MRI’s, not the section’s; a later cut failure is the section’s', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const controls = build();
    await controls.choose('coronal');
    openLinkedMri.mockRejectedValueOnce(new Error('no scan'));
    await controls.openLinkedMri({ instant: false });
    expect(controls.failureOperation).toBe('mri');
    vi.spyOn(engine.sections, 'setOffsetReady').mockRejectedValueOnce(new Error('build failed'));
    controls.slideOffset(5);
    await vi.waitFor(() => expect(controls.failureOperation).toBe('section'));
  });
});

test('the caption gives the cut on screen, and nothing while one is prepared', async () => {
  const controls = build();
  expect(controls.current).toBeNull();
  engine.sections.setCrosshair([0, 0, 0]);
  await controls.choose('oblique');
  expect(controls.current).toEqual({ plane: 'oblique', offset: 0, tilt: 30, azimuth: 30 });
  cut.mockImplementationOnce(() => new Promise(() => {}));
  void controls.choose('axial');
  expect(controls.current).toBeNull();
});

test('with nothing selected, each plane opens through the thalami rather than the volume’s centre', async () => {
  const controls = build();
  const [x, y, z] = engine.sections.opening;
  expect([x, y, z]).not.toEqual([0, 0, 0]);
  await controls.choose('axial');
  expect(controls.offset).toBe(z);
  await controls.choose('coronal');
  expect(controls.offset).toBe(y);
});

test('the slider travels the anatomy, or as far as a position set beyond it', async () => {
  vi.spyOn(engine.sections, 'anatomyRange', 'get').mockReturnValue([-48, 84]);
  const controls = build();
  await controls.choose('axial');
  expect(controls.travel).toEqual([-48, 84]);
  expect(controls.offsetRange).toEqual([-128, 128]);
  controls.setOffset(100);
  expect(controls.travel).toEqual([-48, 100]);
});

describe('FIG-4 the position the caption gives', () => {
  test('is the exact entry while the cut stays there, carried by a keyboard step, and dropped by a drag', async () => {
    const controls = build();
    await controls.choose('coronal');
    controls.setOffset(18.75);
    expect(controls.current).toMatchObject({ plane: 'coronal', exactOffset: 18.75 });
    controls.slideOffset(19.75, true);
    await vi.waitFor(() => expect(controls.sliding).toBe(false));
    expect(controls.current).toMatchObject({ offset: 19.75, exactOffset: 19.75 });
    controls.slideOffset(20);
    await vi.waitFor(() => expect(controls.sliding).toBe(false));
    expect(controls.offset).toBe(20);
    expect(controls.current).not.toHaveProperty('exactOffset');
  });

  test('linked MRI keeps only the matching orthogonal entry as its exact plane', async () => {
    const controls = build();
    await controls.choose('sagittal');
    controls.setOffset(1.49);
    expect(controls.exactPlane).toBe('sagittal');
    controls.slideOffset(2);
    await vi.waitFor(() => expect(controls.sliding).toBe(false));
    expect(controls.exactPlane).toBeNull();
    await controls.choose('oblique');
    controls.setOffset(1.49);
    expect(controls.exactPlane).toBeNull();
  });

  test('is the oblique entry, though the crosshair projected back carries a roundoff', async () => {
    const controls = build();
    await controls.choose('oblique');
    controls.setOffset(18.7);
    expect(controls.offset).not.toBe(18.7);
    expect(controls.current).toMatchObject({ plane: 'oblique', exactOffset: 18.7 });
  });
});

test.each([
  ['subject-segmentation', 'nextbrainSegmented'],
  ['atlas-estimate', 'nextbrainEstimated'],
  ['template-registration', 'nextbrainWarped'],
])('a cut captions NextBrain by its procedure: %s', (procedure, wording) => {
  const cut_atlases = published.cut_atlases!.map((atlas) =>
    atlas.id === 'nextbrain' ? { ...atlas, procedure } : atlas,
  );
  engine = createFakeEngine({ manifest: { ...published, cut_atlases } });
  expect(build().nextbrain).toBe(wording);
});
