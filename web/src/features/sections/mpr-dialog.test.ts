// How the Linked MRI dialog moves the shared crosshair and opens, over the fake engine's sections
// (real clamping and validation, a synthetic scan). Fixed expected values.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import manifest from '../../../../public/models/cdmd/manifest.json' with { type: 'json' };
import template from '../../../../public/models/mni152/manifest.json' with { type: 'json' };
import type { Region } from '../../lib/types/index.ts';
import { createFakeEngine } from '../../lib/engine/fake.ts';
import type { FakeEngine } from '../../lib/engine/fake.ts';
import type { Manifest } from '../../lib/types/index.ts';
import { createMprDialog, wheelCoordinate } from './mpr-dialog.svelte.ts';
import type { MprDialogController } from './mpr-dialog.svelte.ts';

let engine: FakeEngine;
// What the engine's solids answer for each point asked, in order.
let answers: {
  promise: Promise<Region | null>;
  resolve: (region: Region | null) => void;
  reject: (error: unknown) => void;
}[];
let select: ReturnType<typeof vi.fn<(id: string) => void>>;
let showPlane: ReturnType<typeof vi.fn<(plane: string) => void>>;
let frames: (() => void)[];

function build() {
  const sections = Object.create(engine.sections, {
    regionAt: {
      value: () => {
        let resolve!: (region: Region | null) => void;
        let reject!: (error: unknown) => void;
        const promise = new Promise<Region | null>((yes, no) => {
          resolve = yes;
          reject = no;
        });
        answers.push({ promise, resolve, reject });
        return promise;
      },
    },
  });
  return createMprDialog({ engine: { model: engine.model, sections }, select, showPlane });
}

const crosshair = () => engine.sections.state.crosshair;
const nextFrame = () => frames.splice(0).forEach((run) => run());

beforeEach(async () => {
  engine = createFakeEngine({ manifest: manifest as unknown as Manifest });
  await engine.sections.load();
  answers = [];
  select = vi.fn();
  showPlane = vi.fn();
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
  vi.stubGlobal('cancelAnimationFrame', () => frames.splice(0));
});
afterEach(() => vi.unstubAllGlobals());

describe('the wheel', () => {
  test.each([
    [10, 120, 9],
    [10, -3, 11],
    [-128, -1, -127],
  ])(
    'moves one millimetre a notch whatever the delta: %d with delta %d gives %d',
    (at, delta, to) => {
      expect(wheelCoordinate(at, delta)).toBe(to);
    },
  );

  test.each([
    [128, -5],
    [-128, 50],
    [0, 0],
  ])('leaves the event to the page when it cannot move: %d with delta %d', (at, delta) => {
    expect(wheelCoordinate(at, delta)).toBeNull();
  });

  test('moves only the axis of the panel it is over', () => {
    const mpr = build();
    engine.sections.setCrosshair([10, 20, 30]);
    expect(mpr.wheel('coronal', 100)).toBe(true);
    expect(crosshair()).toEqual([10, 19, 30]);
    expect(mpr.wheel('axial', -100)).toBe(true);
    expect(crosshair()).toEqual([10, 19, 31]);
  });

  test('moves one of the MNI template’s millimetres on the template, which is drawn at 0.9', async () => {
    engine = createFakeEngine({ manifest: template as unknown as Manifest });
    await engine.sections.load();
    const mpr = build();
    engine.sections.setCrosshair([10, 20, 30]);
    mpr.wheel('coronal', 100);
    expect(crosshair()[1]).toBeCloseTo(19.1, 9);
  });

  test('reports false and moves nothing at the end of the range', () => {
    const mpr = build();
    engine.sections.setCrosshair([128, 0, 0]);
    expect(mpr.wheel('sagittal', -1)).toBe(false);
    expect(crosshair()).toEqual([128, 0, 0]);
  });
});

describe('a slider', () => {
  test('moves the crosshair on its axis once a frame, to the latest value', () => {
    const mpr = build();
    engine.sections.setCrosshair([1, 2, 3]);
    mpr.moveTo('axial', 40);
    mpr.moveTo('axial', 41);
    mpr.moveTo('axial', 42);
    expect(crosshair()).toEqual([1, 2, 3]);
    nextFrame();
    expect(crosshair()).toEqual([1, 2, 42]);
  });

  test('two sliders moved in one frame both land', () => {
    const mpr = build();
    mpr.moveTo('sagittal', 5);
    mpr.moveTo('coronal', -6);
    nextFrame();
    expect(crosshair()).toEqual([5, -6, engine.sections.opening[2]]);
  });

  test('window and level set in one frame arrive together; the one not moved keeps its value', () => {
    const mpr = build();
    const was = engine.sections.display!;
    mpr.setWindow({ width: 150 });
    mpr.setWindow({ center: 80 });
    nextFrame();
    expect(engine.sections.display).toMatchObject({ windowWidth: 150, windowCenter: 80 });
    mpr.setWindow({ width: 120 });
    nextFrame();
    expect(engine.sections.display).toMatchObject({ windowWidth: 120, windowCenter: 80 });
    expect(was.windowWidth).not.toBe(120);
  });

  test('selects on a move only where the panel in front allows it, and names the region all the same', async () => {
    const region = { id: 'aseg:left:10' } as Region;
    const regionAt = vi.spyOn(engine.sections, 'regionAt').mockResolvedValue(region);
    const mpr = createMprDialog({
      engine: { model: engine.model, sections: engine.sections },
      select,
      selectsOnMove: () => false,
      showPlane,
    });
    mpr.moveTo('axial', 40);
    nextFrame();
    expect(crosshair()[2]).toBe(40);
    await regionAt.mock.results[0]!.value;
    expect(mpr.drawnAt(crosshair())).toBe(region);
    expect(select).not.toHaveBeenCalled();
  });

  test('a disposed dialog runs nothing that was waiting', () => {
    const mpr = build();
    mpr.moveTo('axial', 40);
    mpr.dispose();
    nextFrame();
    expect(crosshair()).toEqual(engine.sections.opening);
  });
});

describe('a click on a picture', () => {
  test('cuts the stage on its own plane; the wheel and the slider move a slice and leave the cut', () => {
    const mpr = build();
    mpr.wheel('axial', 1);
    mpr.moveTo('coronal', 4);
    nextFrame();
    expect(showPlane).not.toHaveBeenCalled();
    mpr.pick('sagittal', [0, 0, 0]);
    mpr.pick('coronal', [0, 0, 0]);
    expect(showPlane.mock.calls).toEqual([['sagittal'], ['coronal']]);
  });

  test('SECT-42 places the crosshair at the point clicked, cuts the stage on its plane, and selects what is there', async () => {
    const mpr = build();
    mpr.pick('axial', [-30.5, -0.6, 19]);
    expect(crosshair()).toEqual([-30.5, -0.6, 19]);
    expect(showPlane.mock.calls).toEqual([['axial']]);
    answers[0]!.resolve({ id: 'aseg:left:12' } as Region);
    await answers[0]!.promise;
    await Promise.resolve();
    expect(select.mock.calls).toEqual([['aseg:left:12']]);
  });
});

describe('the region under the crosshair', () => {
  const found = { id: 'ctx-lh-1' } as Region;

  test('becomes the selection: the region the 3D brain draws there', async () => {
    build().wheel('axial', 1);
    answers[0]!.resolve(found);
    await answers[0]!.promise;
    expect(select).toHaveBeenCalledExactlyOnceWith('ctx-lh-1');
  });

  test('does not, where no drawn region is', async () => {
    build().wheel('axial', 1);
    answers[0]!.resolve(null);
    await answers[0]!.promise;
    expect(select).not.toHaveBeenCalled();
  });

  test('is the latest point: an earlier answer landing after it selects nothing', async () => {
    const mpr = build();
    mpr.wheel('axial', 1);
    mpr.wheel('axial', 1);
    answers[1]!.resolve({ id: 'later' } as Region);
    answers[0]!.resolve(found);
    await Promise.all(answers.map(({ promise }) => promise));
    expect(select).toHaveBeenCalledExactlyOnceWith('later');
  });
});

describe('MRI-3 a lookup the reader has left', () => {
  const found = { id: 'aseg:left:10' } as Region;
  /** Lets each settled lookup run its handlers. */
  const settled = () => Promise.allSettled(answers.map(({ promise }) => promise));

  test.each([
    ['its Close', (mpr: MprDialogController) => mpr.close({ instant: false })],
    ['the dialog’s own close', (mpr: MprDialogController) => (mpr.open = false)],
    ['disposal', (mpr: MprDialogController) => mpr.dispose()],
  ])('selects nothing once the MRI is closed by %s', async (_, close) => {
    const mpr = build();
    mpr.show({ instant: true });
    mpr.wheel('axial', 1);
    close(mpr);
    answers[0]!.resolve(found);
    await settled();
    expect(select).not.toHaveBeenCalled();
  });

  test('a slice move still waiting for its frame is dropped when the MRI closes', () => {
    const mpr = build();
    mpr.show({ instant: true });
    mpr.moveTo('coronal', 40);
    mpr.close({ instant: false });
    nextFrame();
    expect(crosshair()).toEqual(engine.sections.opening);
    expect(answers).toHaveLength(0);
  });

  test('selects nothing, and reports nothing, once a stage control has moved the crosshair', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const mpr = build();
    mpr.show({ instant: true });
    mpr.wheel('axial', 1);
    mpr.wheel('axial', 1);
    engine.sections.setCrosshair([10, 0, 2]);
    answers[0]!.reject(new Error('ribbon'));
    answers[1]!.resolve(found);
    await settled();
    expect(select).not.toHaveBeenCalled();
    expect(mpr.lookupFailedAt(crosshair())).toBe(false);
  });

  test('a failure at the crosshair is reported at that point until the crosshair moves on', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    engine.sections.setCrosshair([0, 0, 0]);
    const mpr = build();
    mpr.show({ instant: true });
    mpr.wheel('axial', 1);
    answers[0]!.reject(new Error('ribbon'));
    await settled();
    expect(mpr.lookupFailedAt([0, 0, -1])).toBe(true);
    expect(mpr.lookupFailedAt([0, 0, 0])).toBe(false);
    mpr.wheel('axial', 1);
    expect(mpr.lookupFailedAt([0, 0, -1])).toBe(false);
    answers[1]!.resolve(found);
    await settled();
    expect(select).toHaveBeenCalledExactlyOnceWith('aseg:left:10');
  });
});

describe('SECT-29 the region the readout names', () => {
  const nucleus = { id: 'learning:left:red-nucleus' } as Region;
  const answer = async (at: number, region: Region | null) => {
    answers[at]!.resolve(region);
    await answers[at]!.promise;
  };

  test('is found for a crosshair placed elsewhere, once, without selecting it', async () => {
    const mpr = build();
    mpr.identify();
    expect(answers).toHaveLength(0);
    mpr.show({ instant: true });
    mpr.follow([-4, -20, 8]);
    mpr.identify();
    mpr.identify();
    expect(mpr.drawnAt(crosshair())).toBeNull();
    await answer(0, nucleus);
    expect(mpr.drawnAt(crosshair())).toBe(nucleus);
    expect(mpr.drawnAt([0, 0, 0])).toBeNull();
    mpr.identify();
    expect(answers).toHaveLength(1);
    expect(select).not.toHaveBeenCalled();
  });

  test('is found again when the brain draws another set', async () => {
    const mpr = build();
    mpr.show({ instant: true });
    mpr.identify();
    await answer(0, nucleus);
    engine.model.hideRegions([nucleus.id]);
    expect(mpr.drawnAt(crosshair())).toBeNull();
    mpr.identify();
    await answer(1, null);
    expect(mpr.drawnAt(crosshair())).toBeNull();
    expect(answers).toHaveLength(2);
  });

  test('does not take the selection from a click still being answered', async () => {
    const mpr = build();
    mpr.show({ instant: true });
    mpr.pick('axial', [-4, -20, 8]);
    mpr.identify();
    await answer(0, nucleus);
    expect(select).toHaveBeenCalledExactlyOnceWith(nucleus.id);
  });
});

describe('a click on the 3D brain', () => {
  test('moves the open crosshair to the point without choosing again', () => {
    const mpr = build();
    mpr.show({ instant: true });
    mpr.follow([12, -30, 41.5]);
    expect(crosshair()).toEqual([12, -30, 41.5]);
    expect(answers).toHaveLength(0);
  });

  test('leaves the crosshair alone while the MRI is closed', () => {
    const mpr = build();
    mpr.follow([12, -30, 41.5]);
    expect(crosshair()).toEqual(engine.sections.opening);
  });

  test('outranks an MRI click whose region is still being found', async () => {
    const mpr = build();
    mpr.show({ instant: true });
    mpr.wheel('axial', 1);
    mpr.follow([12, -30, 41.5]);
    answers[0]!.resolve({ id: 'ctx-lh-1' } as Region);
    await answers[0]!.promise;
    expect(select).not.toHaveBeenCalled();
  });
});

describe('opening', () => {
  test("show opens, and carries the opener's keyboard activation to the transition", () => {
    const mpr = build();
    mpr.show({ instant: true });
    expect(mpr.isOpen()).toBe(true);
    expect(mpr.instant).toBe(true);
  });

  test('close from the keyboard is instant', () => {
    const mpr = build();
    mpr.show({ instant: false });
    mpr.close({ instant: true });
    expect(mpr.isOpen()).toBe(false);
    expect(mpr.instant).toBe(true);
  });

  test("a lesson's plane opens on that plane, animated, as three planes even after serial sections", async () => {
    const mpr = build();
    mpr.layout = 'series';
    await mpr.openPreparedPlane('coronal', () => true);
    expect(mpr.isOpen()).toBe(true);
    expect(mpr.plane).toBe('coronal');
    expect(mpr.layout).toBe('planes');
    expect(mpr.instant).toBe(false);
  });

  test('a lesson step that moved on while the scan loaded opens nothing', async () => {
    const mpr = build();
    await mpr.openPreparedPlane('sagittal', () => false);
    expect(mpr.isOpen()).toBe(false);
    expect(mpr.plane).toBe('axial');
  });

  test('an unknown plane is an error, not a guess', async () => {
    await expect(build().openPreparedPlane('oblique' as 'axial', () => true)).rejects.toThrow(
      'Unknown MRI plane: oblique',
    );
  });
});
