import assert from 'node:assert/strict';
import { describe, expect, test, vi } from 'vitest';
import {
  ALL_DOMAINS,
  domainAreas,
  domainPaint,
  revealedRegions,
} from '../core/catalog/neuropsych-domains.ts';
import { createScene, sceneBefore } from './excursion-test-support.ts';
import type { ReaderState } from '../core/state/reader-state.ts';
import type { Scene } from './excursion-test-support.ts';

const DEFICIT = 'acalculia';
const OTHER_DEFICIT = 'amusia';
const ALL_IN_SIGHT = { unseen: [], least: 1 };

describe('an excursion into a deficit', () => {
  test('opens on the internal anatomy drawing most of its structures, not one drawing a few', async () => {
    const scene = createScene();
    await scene.engine.model.setDetail('aseg');
    // Dysarthria cites two FreeSurfer putamina and the teaching set's pontine halves and
    // cerebellar lobules: FreeSurfer's segmentation draws two of the ten.
    assert.equal(await scene.excursions.openDeficit('dysarthria'), true);
    const { settings } = scene.engine.model;
    assert.equal(settings.detail, 'learning');
    for (const id of ['learning:left:pons', 'learning:lobule-v-right']) {
      assert.equal(scene.engine.model.isRegionDrawn(id), true, id);
    }
    assert.equal(scene.excursions.restorable, true);
    assert.notEqual(scene.session.state.notice, null);
  });

  test('opens each deficit on the internal anatomy that draws most of the structures it cites', async () => {
    const scene = createScene();
    const { model } = scene.engine;
    const fewer: string[] = [];
    for (const { id } of scene.clinical.search('', 'en')) {
      const structures = scene.clinical
        .mappedRegions(id)
        .filter((region) => model.regions.get(region)!.kind === 'structure');
      const drawnOn = (level: string) =>
        structures.filter((region) =>
          scene.clinical
            .drawnAs(region, level)
            .some((drawn) => model.regions.get(drawn)!.atlas === level),
        ).length;
      await model.setDetail('learning');
      await scene.excursions.openDeficit(id);
      const most = Math.max(...['learning', 'aseg', 'nextbrain'].map(drawnOn));
      if (drawnOn(model.settings.detail) < most) fewer.push(id);
    }
    assert.deepEqual(fewer, []);
  });

  test('holds the scene it found, opens the profile at once, then draws and frames the regions', async () => {
    const scene = createScene();
    const mark = scene.engine.calls.length;
    assert.equal(await scene.excursions.openDeficit(DEFICIT), true);

    assert.equal(scene.reader.capture.mock.calls.length, 1);
    assert.equal(scene.excursions.restorable, true);
    assert.equal(scene.session.state.explorer, 'deficits');
    assert.equal(scene.session.state.selectedDeficit, DEFICIT);

    const timeline = scene.calls(mark);
    // The tab (a render of its own), the profile and its detail, the scene's own changes, then the
    // paint drawn before the framing.
    assert.deepEqual(timeline.slice(0, 3), ['app.render', 'app.render', 'shell.showDetail']);
    assert.deepEqual(timeline.slice(-3), ['app.render', 'camera.frameRegions', 'app.render']);
    const framed = scene.engine.calls.findLast((call) => call.method === 'frameRegions')!;
    assert.deepEqual(framed.args, [scene.clinical.mappedRegions(DEFICIT)]);
  });

  test('every published deficit opens, and so does each region it lists', async () => {
    const scene = createScene();
    const failed: string[] = [];
    const opens = async (what: string, open: () => Promise<boolean>) => {
      const opened = await open().catch((error: Error) => error.message);
      if (opened !== true) failed.push(`${what}: ${opened}`);
    };
    for (const { id } of scene.clinical.search('', 'en')) {
      await opens(id, () => scene.excursions.openDeficit(id));
      for (const region of scene.clinical.mappedRegions(id)) {
        await opens(`${id}, ${region}`, () => scene.excursions.openListedRegion(region));
      }
    }
    assert.deepEqual(failed, []);
  });

  for (const open of ['openDeficit', 'openFunction'] as const) {
    test(`${open} ends Focus, after holding the scene that had it for Restore`, async () => {
      const scene = createScene();
      const { model } = scene.engine;
      // On the atlas the map is drawn on, so the reveal itself does not drop the selection.
      if (open === 'openFunction') await model.setAtlas(scene.domains.atlas);
      const cortex = [...model.regions.values()].find(
        (region) =>
          region.kind === 'cortex' &&
          region.atlas === model.settings.atlas &&
          model.canSelect(region),
      )!;
      model.select(cortex.id);
      model.setFocused(true);
      const focusedWhenHeld: boolean[] = [];
      scene.reader.capture.mockImplementationOnce(() => {
        focusedWhenHeld.push(scene.engine.model.settings.focused);
        return sceneBefore('focused');
      });
      const mark = scene.engine.calls.length;
      await scene.excursions[open](open === 'openDeficit' ? 'neglect' : ALL_DOMAINS);
      assert.deepEqual(focusedWhenHeld, [true]);
      assert.equal(scene.engine.model.settings.focused, false);
      // Before the profile's first render, so the paint is never drawn under a ghost.
      const timeline = scene.calls(mark);
      assert.equal(timeline.filter((call) => call === 'model.setFocused').length, 1);
      assert.ok(timeline.indexOf('model.setFocused') < timeline.indexOf('app.render'));
    });
  }

  test('keeps the first scene across later steps; Restore puts it back and closes the item that opened it', async () => {
    const scene = createScene();
    await scene.excursions.openDeficit(DEFICIT);
    await scene.excursions.openDeficit(OTHER_DEFICIT);
    await scene.excursions.openListedRegion(scene.clinical.mappedRegions(OTHER_DEFICIT)[0]!);
    assert.equal(scene.reader.capture.mock.calls.length, 1);

    assert.equal(await scene.excursions.restoreBeforeExcursion(), true);
    const [target] = scene.reader.apply.mock.calls[0]!;
    assert.equal(target, scene.reader.capture.mock.results[0]!.value);
    assert.equal(scene.excursions.restorable, false);
    assert.equal(scene.session.state.selectedDeficit, null);
    assert.equal(scene.session.state.notice?.text, 'Previous view restored.');
  });

  test('Restore returns to the tab the excursion left, and stays in the list it was opened from', async () => {
    const scene = createScene();
    scene.excursions.chooseExplorer('anatomy');
    await scene.excursions.openDeficit(DEFICIT);
    assert.equal(scene.session.state.explorer, 'deficits');
    await scene.excursions.restoreBeforeExcursion();
    assert.equal(scene.session.state.explorer, 'anatomy');

    scene.excursions.chooseExplorer('deficits');
    await scene.excursions.openDeficit(DEFICIT);
    await scene.excursions.restoreBeforeExcursion();
    assert.equal(scene.session.state.explorer, 'deficits');
  });

  test('another tab ends it on that tab’s list: the scene comes back, and its selection opens no detail', async () => {
    const scene = createScene();
    await scene.excursions.openFunction('language');
    const mark = scene.engine.calls.length;
    await scene.excursions.chooseMode('circuits');

    assert.equal(scene.reader.apply.mock.calls.length, 1);
    // The restored selection is drawn (and drilled into) before the list replaces it, then the tab.
    assert.deepEqual(scene.calls(mark), ['app.render', 'shell.showList', 'app.render']);
    assert.equal(scene.session.state.explorer, 'circuits');
    assert.equal(scene.session.state.selectedFunction, 'language');
  });

  test('Restore to Tracts holds the reader’s own opacity, not the excursion’s', async () => {
    const scene = createScene();
    scene.excursions.chooseExplorer('diffusion');
    await scene.excursions.openDeficit(DEFICIT);
    await scene.excursions.restoreBeforeExcursion();
    assert.equal(scene.session.state.explorer, 'diffusion');
    scene.excursions.chooseExplorer('anatomy');
    assert.equal(scene.engine.model.settings.cortexOpacity, 1);
  });

  test('REGION-3 · the region row the first function came from is held with its scene, until Restore', async () => {
    const scene = createScene();
    const first = async () => true;
    await scene.excursions.openFunction('language', first);
    await scene.excursions.openDeficit(DEFICIT);
    await scene.excursions.openFunction('motor', async () => true);
    assert.equal(scene.excursions.regionRow, first);
    await scene.excursions.restoreBeforeExcursion();
    assert.equal(scene.excursions.regionRow, undefined);
  });

  test('REGION-3 · a function opened from a lesson has no region row to return to', async () => {
    const scene = createScene();
    await scene.excursions.openCircuit(scene.circuits.all[0]!.id);
    await scene.excursions.openFunction('language', async () => true);
    assert.equal(scene.excursions.regionRow, undefined);
  });

  test('Restore on Functions closes the open function', async () => {
    const scene = createScene();
    await scene.excursions.openFunction('language');
    await scene.excursions.restoreBeforeExcursion();
    assert.equal(scene.session.state.selectedFunction, null);
  });

  for (const back of ['restore', 'another tab'] as const) {
    test(`${back} draws compared stroke cases again over the display they found`, async () => {
      const scene = createScene();
      scene.reader.capture.mockReturnValueOnce({
        ...sceneBefore('cases'),
        cortexOpacity: 0.15,
        surfaceColor: 'tissue',
      });
      Object.assign(scene.strokeCases, {
        chosen: ['M1', 'M2'],
        heldOpacity: 1,
        heldColor: 'atlas',
      });
      await scene.excursions.openFunction('language');
      // Cleared by the excursion itself, whether or not it kept the selection.
      expect(scene.strokeCases.clear).toHaveBeenCalledOnce();

      if (back === 'restore') await scene.excursions.restoreBeforeExcursion();
      else await scene.excursions.chooseMode('anatomy');
      const [target] = scene.reader.apply.mock.calls[0]!;
      assert.equal(target.cortexOpacity, 1);
      assert.equal(target.surfaceColor, 'atlas');
      expect(scene.strokeCases.show).toHaveBeenCalledExactlyOnceWith(['M1', 'M2']);
    });
  }

  // The deficit's colours are off while a case is drawn, and the region that shows it can stay selected.
  for (const [name, leave] of [
    ['a finding', (scene) => scene.excursions.pickPaint('acalculia-parietal')],
    [
      'the Linked MRI',
      (scene) => scene.excursions.openDeficitMri(DEFICIT, null, { instant: true }),
    ],
    ['another deficit', (scene) => scene.excursions.openDeficit(OTHER_DEFICIT)],
    ['closing the deficit', (scene) => scene.excursions.closeDeficit()],
    ['Restore', (scene) => scene.excursions.restoreBeforeExcursion()],
    ['Back to finding', (scene) => scene.excursions.restoreDeficitView(sceneBefore('finding'))],
  ] as readonly (readonly [string, (scene: Scene) => unknown])[]) {
    test(`${name} takes a case picked from an open deficit off, before a scene is put back`, async () => {
      const scene = createScene();
      await scene.excursions.openDeficit(DEFICIT);
      scene.strokeCases.chosen = ['M1'];
      scene.reader.apply.mockImplementation(async () => {
        assert.deepEqual(scene.strokeCases.chosen, []);
        return [];
      });
      await leave(scene);
      expect(scene.strokeCases.clear).toHaveBeenCalledOnce();
      expect(scene.strokeCases.show).not.toHaveBeenCalled();
    });
  }

  test('a deficit’s view is held over the display its cases found, not the one they hold', () => {
    const scene = createScene();
    scene.reader.capture.mockReturnValueOnce({
      ...sceneBefore('case'),
      cortexOpacity: 0.15,
      surfaceColor: 'tissue',
    });
    Object.assign(scene.strokeCases, { chosen: ['M1'], heldOpacity: 1, heldColor: 'atlas' });
    const held = scene.excursions.captureDeficitView();
    assert.equal(held.cortexOpacity, 1);
    assert.equal(held.surfaceColor, 'atlas');
  });

  test('a restore with no cases shown draws none', async () => {
    const scene = createScene();
    await scene.excursions.openFunction('language');
    await scene.excursions.restoreBeforeExcursion();
    expect(scene.strokeCases.show).not.toHaveBeenCalled();
  });

  test('a restore that fails in part throws every cause and keeps the scene to try again', async () => {
    const scene = createScene();
    await scene.excursions.openDeficit(DEFICIT);
    const error = new Error('cut failed');
    scene.reader.apply.mockImplementationOnce(async () => [{ fields: ['cut'], error }]);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(scene.excursions.restoreBeforeExcursion()).rejects.toMatchObject({
      name: 'AggregateError',
      errors: [error],
    });
    expect(logged).toHaveBeenCalledWith(error);
    assert.equal(scene.excursions.restorable, true);
    assert.equal(scene.session.state.selectedDeficit, DEFICIT);
  });

  test('a restore a later command overtook changes nothing', async () => {
    const scene = createScene();
    await scene.excursions.openDeficit(DEFICIT);
    scene.reader.apply.mockImplementationOnce(async (_target, current) => {
      scene.commands.begin();
      assert.equal(current(), false);
      return [];
    });
    assert.equal(await scene.excursions.restoreBeforeExcursion(), false);
    assert.equal(scene.excursions.restorable, true);
    assert.equal(scene.session.state.selectedDeficit, DEFICIT);
  });

  test('leaving the tab, overtaken, keeps the scene and its stroke cases for Restore', async () => {
    const scene = createScene();
    scene.strokeCases.chosen = ['M1'];
    await scene.excursions.openFunction('language');
    scene.reader.apply.mockImplementationOnce(async () => {
      scene.commands.begin();
      return [];
    });
    await scene.excursions.chooseMode('anatomy');
    expect(scene.strokeCases.show).not.toHaveBeenCalled();
    assert.equal(scene.excursions.restorable, true);

    await scene.excursions.chooseMode('functions');
    assert.equal(await scene.excursions.restoreBeforeExcursion(), true);
    expect(scene.strokeCases.show).toHaveBeenCalledExactlyOnceWith(['M1']);
  });

  test('there is nothing to restore before an excursion', async () => {
    const scene = createScene();
    await expect(scene.excursions.restoreBeforeExcursion()).rejects.toThrow(/no scene/);
  });

  test('closing the deficit or the function brings back the scene from before it, on the tab’s list', async () => {
    const scene = createScene();
    await scene.excursions.openDeficit(DEFICIT);
    await scene.excursions.closeDeficit();
    assert.equal(scene.excursions.restorable, false);
    assert.equal(scene.session.state.selectedDeficit, null);
    assert.equal(scene.session.state.explorer, 'deficits');
    assert.equal(scene.session.state.notice?.text, 'Previous view restored.');

    await scene.excursions.openFunction('language');
    const mark = scene.engine.calls.length;
    await scene.excursions.closeFunction();
    assert.equal(scene.excursions.restorable, false);
    assert.equal(scene.session.state.selectedFunction, null);
    assert.deepEqual(
      scene.reader.apply.mock.calls.map(([state]) => state),
      [sceneBefore('scene 1'), sceneBefore('scene 2')],
    );
    assert.deepEqual(scene.calls(mark), ['app.render', 'shell.showList']);
  });

  test('closing with no excursion held only closes', async () => {
    const scene = createScene();
    scene.session.setFunction('language');
    await scene.excursions.closeFunction();
    assert.equal(scene.session.state.selectedFunction, null);
    assert.equal(scene.reader.apply.mock.calls.length, 0);
  });

  test('the reader’s own atlas is held while the excursion is, and an atlas the reader chooses ends it', async () => {
    const scene = createScene();
    const own = scene.engine.model.settings.atlas;
    assert.equal(scene.excursions.heldAtlas, null);
    scene.reader.capture.mockReturnValueOnce({ ...sceneBefore('own'), atlas: own });
    await scene.excursions.openFunction('language');
    assert.equal(scene.excursions.heldAtlas, own);

    const other = scene.engine.model.manifest.atlases.find((atlas) => atlas.id !== own)!;
    await scene.excursions.chooseAtlas(other.id);
    assert.equal(scene.excursions.heldAtlas, null);
    assert.equal(scene.excursions.restorable, false);
    await scene.excursions.closeFunction();
    assert.equal(scene.reader.apply.mock.calls.length, 0);
  });

  test('a command that overtakes the reveal stops it before it draws, says or frames anything', async () => {
    const scene = createScene();
    const opening = scene.excursions.openDeficit(DEFICIT);
    scene.commands.begin();
    assert.equal(await opening, false);
    assert.equal(
      scene.engine.calls.some((call) => call.method === 'frameRegions'),
      false,
    );
    assert.equal(scene.session.state.notice, null);
    // The profile opened and the scene is held: the later command owns what happens next.
    assert.equal(scene.excursions.restorable, true);
  });
});

describe('an excursion into a function', () => {
  test('draws the function’s areas and frames the whole brain', async () => {
    const scene = createScene();
    const mark = scene.engine.calls.length;
    assert.equal(await scene.excursions.openFunction('language'), true);
    assert.equal(scene.session.state.explorer, 'functions');
    assert.equal(scene.session.state.selectedFunction, 'language');
    assert.deepEqual(scene.calls(mark).slice(-3), [
      'app.render',
      'camera.frameWhole',
      'app.render',
    ]);
    const shown = [...domainPaint(scene.domains, 'language').colors.keys()];
    assert.ok(shown.every((id) => scene.engine.model.isRegionDrawn(id)));
    // From a view that shows its five strongest areas.
    const framed = scene.engine.calls.findLast((call) => call.method === 'frameWhole')!;
    assert.deepEqual(framed.args, [
      domainAreas(scene.domains, 'language')
        .slice(0, 5)
        .map(({ region }) => region),
    ]);
  });

  test('a strongest area no view shows is said, as a deficit’s out-of-sight regions are', async () => {
    const scene = createScene();
    const [hidden] = domainAreas(scene.domains, 'language').filter(
      ({ region }) => scene.engine.model.regions.get(region)!.kind === 'cortex',
    );
    vi.spyOn(scene.engine.camera, 'frameWhole').mockReturnValue([hidden!.region]);
    assert.equal(await scene.excursions.openFunction('language'), true);
    expect(scene.session.state.notice?.text).toMatch(/out of sight/i);
  });

  for (const [detail, drawnOn] of [
    ['learning', 'learning'],
    ['nextbrain', 'learning'],
    ['aseg', 'aseg'],
  ]) {
    test(`from the ${detail} detail, draws its structures on ${drawnOn}`, async () => {
      const scene = createScene();
      const { model } = scene.engine;
      await model.setDetail(detail);
      await scene.excursions.openFunction('reward');
      assert.equal(model.settings.detail, drawnOn);
      const paint = domainPaint(scene.domains, 'reward');
      const structures = revealedRegions(scene.domains, paint, drawnOn).filter((id) =>
        id.startsWith(`${drawnOn}:`),
      );
      assert.ok(structures.length > 0);
      assert.ok(structures.every((id) => model.isRegionDrawn(id)));
    });
  }

  test('a structure it lists opens as the teaching units that carry its score', async () => {
    const scene = createScene();
    await scene.engine.model.setDetail('nextbrain');
    await scene.excursions.openFunction('motor');
    assert.equal(await scene.excursions.openListedRegion('aseg:left:13'), true);
    assert.equal(scene.engine.model.settings.detail, 'learning');
    assert.equal(scene.engine.model.state.selectedRegion?.id, 'learning:left:pallidum-external');
    const framed = scene.engine.calls.findLast((call) => call.method === 'frameRegions')!;
    assert.deepEqual(framed.args, [
      ['learning:left:pallidum-external', 'learning:left:pallidum-internal'],
    ]);
  });

  test('a lesson it is opened from ends there and hands over the scene from before it', async () => {
    const scene = createScene();
    const [circuit] = scene.circuits.all;
    await scene.excursions.openCircuit(circuit!.id);
    assert.equal(scene.lesson.state.circuit, circuit!.id);
    const held = scene.reader.capture.mock.results[0]!.value;

    await scene.excursions.openFunction('language');
    assert.equal(scene.lesson.state.circuit, null);
    assert.equal(scene.reader.capture.mock.calls.length, 1);
    await scene.excursions.restoreBeforeExcursion();
    assert.equal(scene.reader.apply.mock.calls[0]![0], held);
    // The lesson's scene was handed over: leaving no lesson, there is nothing for it to restore.
    await scene.excursions.leaveLesson();
    assert.equal(scene.reader.apply.mock.calls.length, 1);
  });

  test('CTRL-29 a deficit opened from a lesson ends it and hands over the scene from before it', async () => {
    const scene = createScene();
    const [circuit] = scene.circuits.all;
    await scene.excursions.openCircuit(circuit!.id);
    const held = scene.reader.capture.mock.results[0]!.value;

    await scene.excursions.openDeficit(DEFICIT);
    assert.equal(scene.lesson.state.circuit, null);
    assert.equal(scene.reader.capture.mock.calls.length, 1);
    await scene.excursions.restoreBeforeExcursion();
    assert.equal(scene.reader.apply.mock.calls[0]![0], held);
    await scene.excursions.leaveLesson();
    assert.equal(scene.reader.apply.mock.calls.length, 1);
  });

  test('a lesson step says the side it shows alone, and leaving the lesson says the scene came back', async () => {
    const scene = createScene();
    const circuit = scene.circuits.all.find(
      (entry) => scene.engine.model.regions.get(entry.steps[0]!.region)!.hemisphere === 'left',
    )!;
    scene.excursions.chooseExplorer('circuits');
    await scene.excursions.openCircuit(circuit.id);
    await scene.excursions.openLessonStep(0);
    assert.equal(scene.engine.model.settings.hemisphere, 'left');
    assert.match(scene.session.state.notice!.text, /^left hemisphere shown alone/i);
    await scene.excursions.leaveLesson();
    assert.equal(scene.session.state.notice!.text, 'Previous view restored.');
  });

  test('CTRL-30 a function uses its atlas on the cut without repeating the masthead’s atlas as a notice', async () => {
    const scene = createScene();
    assert.equal(scene.engine.model.settings.atlas, 'destrieux');
    await scene.excursions.openFunction('language');
    assert.equal(scene.engine.model.settings.atlas, 'hcp-mmp');
    assert.equal(scene.session.state.notice, null);
    assert.equal(scene.engine.sections.state.cutAtlas, 'hcp-mmp');
  });

  test('switching away from a function restores the view quietly', async () => {
    const scene = createScene();
    await scene.excursions.openFunction('language');
    await scene.excursions.chooseMode('diffusion');
    assert.equal(scene.reader.apply.mock.calls.length, 1);
    assert.equal(scene.session.state.explorer, 'diffusion');
    assert.equal(scene.session.state.notice, null);
  });

  test('a region it names is selected and framed, and holds the scene if none is held', async () => {
    const scene = createScene();
    assert.equal(await scene.excursions.openListedRegion('destrieux:left:25'), true);
    assert.equal(scene.engine.model.state.selectedRegion?.id, 'destrieux:left:25');
    assert.equal(scene.excursions.restorable, true);
    const framed = scene.engine.calls.findLast((call) => call.method === 'frameRegions')!;
    assert.deepEqual(framed.args, [['destrieux:left:25']]);
  });
});

describe('an area opened from a profile', () => {
  test('replaces the profile’s out-of-sight notice: said again for the new view, else cleared', async () => {
    const scene = createScene();
    const [hidden, other] = domainAreas(scene.domains, 'language').filter(
      ({ region }) => scene.engine.model.regions.get(region)!.kind === 'cortex',
    );
    const frameWhole = vi
      .spyOn(scene.engine.camera, 'frameWhole')
      .mockReturnValue([hidden!.region, other!.region]);
    await scene.excursions.openFunction('language');
    expect(scene.session.state.notice?.text).toMatch(/out of sight/i);
    frameWhole.mockRestore();
    const frameListed = vi
      .spyOn(scene.engine.camera, 'frameRegions')
      .mockReturnValueOnce({ unseen: [hidden!.region], least: 1 });
    assert.equal(await scene.excursions.openListedRegion(hidden!.region), true);
    expect(scene.session.state.notice?.text.match(/Out of sight/g)).toHaveLength(1);
    expect(scene.session.state.notice).toMatchObject({
      action: 'focus-region',
      focusRegion: hidden!.region,
    });
    const paint = scene.engine.model.settings.paint;
    scene.excursions.focusListedRegion();
    expect(scene.engine.model.settings.focused).toBe(true);
    expect(scene.engine.model.settings.paint).toBe(paint);
    expect(scene.session.state.selectedFunction).toBe('language');
    expect(frameListed).toHaveBeenLastCalledWith([hidden!.region]);
    // Framed on its own, the area is in sight: the notice about the whole-brain view goes.
    frameListed.mockReturnValueOnce(ALL_IN_SIGHT);
    assert.equal(await scene.excursions.openListedRegion(hidden!.region), true);
    expect(scene.session.state.notice).toBeNull();
    // An area no view of it shows is said.
    frameListed.mockReturnValueOnce({ unseen: [hidden!.region], least: 1 });
    await scene.excursions.openListedRegion(hidden!.region);
    expect(scene.session.state.notice?.text).toMatch(/out of sight/i);
  });
});

describe('a deficit’s FreeSurfer structures', () => {
  for (const [detail, drawnOn] of [
    ['learning', 'learning'],
    ['nextbrain', 'learning'],
    ['aseg', 'aseg'],
  ]) {
    test(`from the ${detail} detail, draws its FreeSurfer structures on ${drawnOn}`, async () => {
      const scene = createScene();
      const { model } = scene.engine;
      await model.setDetail(detail);
      await scene.excursions.openDeficit('somatoparaphrenia');
      assert.equal(model.settings.detail, drawnOn);
      const framed = scene.engine.calls.findLast((call) => call.method === 'frameRegions')!;
      const regions = framed.args[0] as string[];
      assert.ok(regions.every((id) => id.startsWith(`${drawnOn}:`) && model.isRegionDrawn(id)));
      assert.equal(regions.includes('learning:right:pallidum-internal'), drawnOn === 'learning');
    });
  }

  test('structures the teaching set does not draw as cited open on their own segmentation', async () => {
    const scene = createScene();
    await scene.engine.model.setDetail('learning');
    // Its lesions are cited on NextBrain's pontine nuclei.
    await scene.excursions.openDeficit('locked-in');
    assert.equal(scene.engine.model.settings.detail, 'nextbrain');
  });

  test('a deficit mapped on structures alone hides the cortex and offers nothing', async () => {
    const scene = createScene();
    await scene.excursions.openDeficit('abulia');
    assert.equal(scene.engine.model.settings.cortexVisible, false);
    assert.equal(scene.session.state.notice?.action ?? null, null);
  });
});

describe('searching in the other evidence tab', () => {
  test('carries the words, closes the open item, forgets the excursion and chooses the tab', async () => {
    const scene = createScene();
    await scene.excursions.openDeficit(DEFICIT);
    await scene.excursions.searchIn('functions', 'memory');
    assert.equal(scene.session.state.explorer, 'functions');
    assert.equal(scene.session.state.functionQuery, 'memory');
    assert.equal(scene.session.state.selectedFunction, null);
    assert.equal(scene.excursions.restorable, false);

    await scene.excursions.openFunction('language');
    await scene.excursions.searchIn('deficits', 'aphasia');
    assert.equal(scene.session.state.explorer, 'deficits');
    assert.equal(scene.session.state.clinicalQuery, 'aphasia');
    assert.equal(scene.session.state.selectedDeficit, null);
  });

  test('counts the matches the other tab would list', () => {
    const scene = createScene();
    const { excursions, clinical } = scene;
    assert.equal(excursions.deficitsMatching('acalc', 'en'), clinical.search('acalc', 'en').length);
    assert.ok(excursions.functionsMatching('memory', 'en') > 0);
    assert.equal(excursions.functionsMatching('qqqqzzzz', 'en'), 0);
  });

  test('lists the curated functions whose lesion checks cite a deficit', () => {
    const scene = createScene();
    const checks = scene.domains.lesion_checks as Record<string, { deficit: string }[]>;
    const [domain, [check]] = Object.entries(checks).find(([, list]) => list.length)!;
    const maps = scene.excursions.checkedMaps(check!.deficit, 'en');
    assert.ok(maps.some((map) => map.id === domain));
    for (const map of maps) {
      assert.ok(checks[map.id]!.some((entry) => entry.deficit === check!.deficit));
    }
  });
});

describe('a colour only cuts show', () => {
  // Each registered volume's own voxel centroid in surface RAS mm, measured with nibabel on CDMD.
  for (const [colour, plane, view, centre] of [
    ['striatal', 'axial', 'superior', [0.4, 7.7, 27.9]],
  ] as const) {
    test(`${colour}, chosen with no cut open, cuts ${plane} through its map's centre, facing it`, async () => {
      const scene = createScene();
      await scene.excursions.chooseSurfaceColor(colour);
      const { state } = scene.engine.sections;
      assert.equal(state.mode, plane);
      state.crosshair.forEach((value, axis) => expect(value).toBeCloseTo(centre[axis]!, 1));
      assert.equal(scene.session.state.view, view);
    });
  }

  test('a cut already open stays where the reader put it, and a surface colour opens none', async () => {
    const scene = createScene();
    await scene.excursions.chooseSurfaceColor('network');
    assert.equal(scene.engine.sections.state.mode, 'off');
    const view = scene.session.state.view;
    await scene.excursions.chooseSurfaceColor('cerebellar');
    assert.equal(scene.engine.model.settings.surfaceColor, 'cerebellar');
    assert.equal(scene.engine.sections.state.mode, 'off', 'the cerebellar map is on its surface');
    assert.equal(scene.session.state.view, view);
    await scene.engine.sections.setMode('sagittal');
    const before = scene.engine.sections.state.crosshair;
    await scene.excursions.chooseSurfaceColor('striatal');
    assert.equal(scene.engine.sections.state.mode, 'sagittal');
    assert.deepEqual(scene.engine.sections.state.crosshair, before);
  });
});

describe('the stage key', () => {
  test('on Functions a row opens that function, and none returns to all of them', async () => {
    const scene = createScene();
    await scene.excursions.openFunction('language');
    scene.excursions.pickPaint(null);
    await scene.settled();
    assert.equal(scene.session.state.selectedFunction, ALL_DOMAINS);
    scene.excursions.pickPaint('working-memory');
    await scene.settled();
    assert.equal(scene.session.state.selectedFunction, 'working-memory');
  });

  test('on Deficits a row shows one finding alone', async () => {
    const scene = createScene();
    await scene.excursions.openDeficit(DEFICIT);
    scene.excursions.pickPaint('acalculia-parietal');
    assert.equal(scene.session.state.selectedFinding, 'acalculia-parietal');
    scene.excursions.pickPaint(null);
    assert.equal(scene.session.state.selectedFinding, null);
  });

  describe('a finding alone', () => {
    // Akinetic mutism also cites the cingulate cortex, so it opens with the cortex shown.
    async function opened() {
      const scene = createScene();
      await scene.excursions.openDeficit('akinetic-mutism');
      assert.equal(scene.engine.model.settings.cortexVisible, true);
      return { scene, camera: scene.engine.camera };
    }

    test('of deep structures out of sight hides the cortex over them and frames them; all findings bring it back', async () => {
      const { scene, camera } = await opened();
      vi.spyOn(camera, 'outOfSight').mockImplementation((ids) => ids);
      const frame = vi.spyOn(camera, 'frameRegions');
      scene.excursions.pickPaint('akinetic-mutism-thalamic');
      assert.equal(scene.engine.model.settings.cortexVisible, false);
      assert.equal(frame.mock.calls.length, 1);
      scene.excursions.pickPaint(null);
      assert.equal(scene.engine.model.settings.cortexVisible, true);
      assert.equal(frame.mock.calls.length, 2, 'all findings are framed again');
      assert.ok(frame.mock.lastCall![0].some((id) => id.startsWith('destrieux:')));
    });

    test('of a structure another level holds opens on that level, and all findings bring the first back', async () => {
      const scene = createScene();
      await scene.excursions.openDeficit('holmes-tremor');
      const { model, camera } = scene.engine;
      const opened = model.settings.detail;
      assert.equal(opened, 'learning');
      const frame = vi.spyOn(camera, 'frameRegions');
      scene.excursions.pickPaint('holmes-tremor-pontine');
      await vi.waitFor(() => assert.equal(frame.mock.calls.length, 1));
      assert.equal(model.settings.detail, 'nextbrain');
      const [cited] = scene.clinical
        .forDeficit('holmes-tremor')
        .find(({ id }) => id === 'holmes-tremor-pontine')!.mappings;
      assert.deepEqual(frame.mock.lastCall, [[cited!.region]]);
      scene.excursions.pickPaint(null);
      await vi.waitFor(() => assert.equal(frame.mock.calls.length, 2));
      assert.equal(model.settings.detail, opened);
      assert.ok(frame.mock.lastCall![0].length > 1, 'all findings are framed again');
    });

    test('with a region already in sight moves nothing', async () => {
      const { scene, camera } = await opened();
      vi.spyOn(camera, 'outOfSight').mockReturnValue([]);
      const frame = vi.spyOn(camera, 'frameRegions');
      scene.excursions.pickPaint('akinetic-mutism-thalamic');
      assert.equal(scene.engine.model.settings.cortexVisible, true);
      assert.equal(frame.mock.calls.length, 0);
    });
  });
});

describe('a deficit citing cortex alone', () => {
  const ALEXIA = 'alexia';

  /** The internal anatomy covers every cited region, unless it hides nothing (`helps` false). */
  async function opened({ helps }: { helps: boolean }) {
    const scene = createScene();
    const { model, camera } = scene.engine;
    scene.reader.capture.mockImplementation(
      () => ({ internalVisible: model.settings.internalVisible }) as ReaderState,
    );
    scene.reader.apply.mockImplementation(async ({ internalVisible }) => {
      model.setInternalVisible(internalVisible);
      return [];
    });
    const cited = scene.clinical.mappedRegions(ALEXIA);
    assert.ok(cited.every((id) => model.regions.get(id)!.kind === 'cortex'));
    vi.spyOn(camera, 'frameRegions').mockImplementation((ids) =>
      helps && !model.settings.internalVisible ? ALL_IN_SIGHT : { unseen: ids, least: 1 },
    );
    await scene.excursions.openDeficit(ALEXIA);
    return { scene, model, said: () => scene.session.state.notice?.text ?? '' };
  }

  test('hides the internal anatomy that covers it, and says so', async () => {
    const { model, said } = await opened({ helps: true });
    assert.equal(model.settings.internalVisible, false);
    assert.match(said(), /internal anatomy hidden/i);
    assert.doesNotMatch(said(), /sight/i);
  });

  test('keeps the internal anatomy when hiding it shows no more', async () => {
    const { model, said } = await opened({ helps: false });
    assert.equal(model.settings.internalVisible, true);
    assert.doesNotMatch(said(), /internal anatomy hidden/i);
    assert.match(said(), /sight/i);
  });

  const OTHER_ATLAS = 'hcp-mmp';
  test.each<[string, (scene: Scene) => Promise<unknown>]>([
    ['the next deficit', ({ excursions }) => excursions.openDeficit(DEFICIT)],
    ['the next function', ({ excursions }) => excursions.openFunction('language')],
    ['closing it', ({ excursions }) => excursions.closeDeficit()],
    ['another tab', ({ excursions }) => excursions.chooseMode('anatomy')],
    ['the list of the other evidence tab', ({ excursions }) => excursions.chooseMode('functions')],
    [
      'a search carried to Functions',
      ({ excursions }) => excursions.searchIn('functions', 'reading'),
    ],
    [
      'another atlas, then closing it',
      async ({ excursions }) => {
        await excursions.chooseAtlas(OTHER_ATLAS);
        await excursions.closeDeficit();
      },
    ],
    [
      'another atlas, then another tab',
      async ({ excursions }) => {
        await excursions.chooseAtlas(OTHER_ATLAS);
        await excursions.chooseMode('anatomy');
      },
    ],
    [
      'another atlas, then a function',
      async ({ excursions }) => {
        await excursions.chooseAtlas(OTHER_ATLAS);
        await excursions.openFunction('language');
      },
    ],
    [
      'a lesson opened from it, once that is left',
      async ({ excursions, circuits }) => {
        await excursions.openLessonLandmark(circuits.all[0]!.id, 0);
        await excursions.leaveLesson();
      },
    ],
  ])('gives the internal anatomy back to %s', async (_, leave) => {
    const { scene, model } = await opened({ helps: true });
    vi.spyOn(scene.engine.camera, 'frameRegions').mockReturnValue(ALL_IN_SIGHT);
    await leave(scene);
    await scene.settled();
    assert.equal(model.settings.internalVisible, true);
  });

  test('gives back the internal anatomy alone after another atlas, not the scene from before', async () => {
    const { scene, model } = await opened({ helps: true });
    await scene.excursions.chooseAtlas(OTHER_ATLAS);
    await scene.excursions.closeDeficit();
    assert.equal(model.settings.internalVisible, true);
    assert.equal(model.settings.atlas, OTHER_ATLAS);
    assert.equal(scene.reader.apply.mock.calls.length, 0);
  });

  test('hides it again on the way back from the other evidence tab', async () => {
    const { scene, model } = await opened({ helps: true });
    await scene.excursions.chooseMode('functions');
    await scene.excursions.chooseMode('deficits');
    await scene.settled();
    assert.equal(model.settings.internalVisible, false);
    // One that hides nothing is still drawn on the way back, and the camera stays.
    const frame = vi.spyOn(scene.engine.camera, 'frameRegions').mockReturnValue(ALL_IN_SIGHT);
    await scene.excursions.openDeficit(DEFICIT);
    frame.mockClear();
    await scene.excursions.chooseMode('functions');
    await scene.excursions.chooseMode('deficits');
    await scene.settled();
    assert.equal(frame.mock.calls.length, 0);
  });

  test('leaves the internal anatomy as the reader has set it since', async () => {
    const { scene, model } = await opened({ helps: true });
    model.setInternalVisible(true);
    model.setInternalVisible(false);
    await scene.excursions.chooseAtlas(OTHER_ATLAS);
    await scene.excursions.closeDeficit();
    assert.equal(model.settings.internalVisible, false);
  });

  test('gives it back after a region that shows it and Back to the finding', async () => {
    const { scene, model } = await opened({ helps: true });
    const view = scene.excursions.captureDeficitView();
    await scene.excursions.openListedRegion('learning:left:thalamus');
    assert.equal(model.settings.internalVisible, true);
    await scene.excursions.restoreDeficitView(view);
    assert.equal(model.settings.internalVisible, false);
    await scene.excursions.chooseAtlas(OTHER_ATLAS);
    assert.equal(model.settings.internalVisible, true);
  });

  test('gives it back after a finding shown alone, another atlas and all findings again', async () => {
    const { scene, model } = await opened({ helps: true });
    vi.spyOn(scene.engine.camera, 'outOfSight').mockImplementation((ids) => ids);
    scene.excursions.pickPaint(scene.clinical.forDeficit(ALEXIA)[0]!.id);
    await scene.excursions.chooseAtlas(OTHER_ATLAS);
    scene.excursions.pickPaint(null);
    await scene.excursions.closeDeficit();
    assert.equal(model.settings.internalVisible, true);
  });

  test('gives it back after a scene kept in place, as Reset display keeps one, is restored', async () => {
    const { scene, model } = await opened({ helps: true });
    const { inPlace, chooseAtlas } = scene.excursions;
    const kept = inPlace.capture();
    model.setInternalVisible(true);
    await inPlace.apply(kept, () => true);
    assert.equal(model.settings.internalVisible, false);
    await chooseAtlas(OTHER_ATLAS);
    assert.equal(model.settings.internalVisible, true);
  });

  test('gives it back on the next subject, which the link opens without it', async () => {
    const { scene, model } = await opened({ helps: true });
    assert.equal(scene.excursions.hidInternal, true);
    scene.excursions.forget();
    assert.equal(scene.excursions.hidInternal, false);
    scene.excursions.keepInternalHidden();
    await scene.excursions.closeDeficit();
    assert.equal(model.settings.internalVisible, true);
  });

  test('framed again on the next subject, is judged there anew', async () => {
    const { scene, model, said } = await opened({ helps: true });
    scene.excursions.forget();
    scene.excursions.keepInternalHidden();
    scene.session.notify(null);
    scene.excursions.frameDeficit();
    assert.equal(model.settings.internalVisible, false);
    assert.match(said(), /internal anatomy hidden/i);
    const frame = vi.spyOn(scene.engine.camera, 'frameRegions').mockReturnValue(ALL_IN_SIGHT);
    scene.excursions.frameDeficit();
    assert.deepEqual(frame.mock.lastCall![0], scene.clinical.mappedRegions(ALEXIA));
    assert.equal(model.settings.internalVisible, true, 'nothing covers it there');
  });

  test('shows the internal anatomy a circuit’s map hid', async () => {
    const scene = createScene();
    const { model } = scene.engine;
    scene.reader.capture.mockReturnValue({ internalVisible: true } as ReaderState);
    await scene.excursions.openCortexMap('language-network');
    assert.equal(model.settings.internalVisible, false);
    await scene.excursions.openDeficit(ALEXIA);
    assert.equal(model.settings.internalVisible, true);
  });

  test.each<[string, (scene: Scene) => Promise<unknown>]>([
    ['closing', async () => undefined],
    [
      'opening a region, which holds the scene, then closing',
      ({ excursions, clinical }) => excursions.openListedRegion(clinical.mappedRegions(ALEXIA)[0]!),
    ],
  ])('gives back what a finding of a linked deficit hid on %s', async (_, first) => {
    const { scene, model } = await opened({ helps: true });
    // The deficit as a link opens it: nothing held, the internal anatomy shown.
    scene.excursions.forget();
    model.setInternalVisible(true);
    vi.spyOn(scene.engine.camera, 'outOfSight').mockImplementation((ids) => ids);
    scene.excursions.pickPaint(scene.clinical.forDeficit(ALEXIA)[0]!.id);
    assert.equal(model.settings.internalVisible, false);
    await first(scene);
    await scene.excursions.closeDeficit();
    assert.equal(model.settings.internalVisible, true);
  });

  test.each<[string, (scene: Scene) => Promise<unknown>]>([
    ['closed', ({ excursions }) => excursions.closeDeficit()],
    ['restored from', ({ excursions }) => excursions.restoreBeforeExcursion()],
  ])('a scene the reader had without it stays so once the deficit is %s', async (_, leave) => {
    const { scene, model } = await opened({ helps: true });
    await scene.excursions.closeDeficit();
    model.setInternalVisible(false);
    await scene.excursions.openDeficit(DEFICIT);
    model.setInternalVisible(true);
    await scene.excursions.openDeficit(ALEXIA);
    await leave(scene);
    await scene.excursions.chooseMode('anatomy');
    assert.equal(model.settings.internalVisible, false);
  });

  test('a link’s own hidden internal anatomy stays hidden on its tab', async () => {
    const { scene, model } = await opened({ helps: true });
    scene.excursions.forget();
    scene.excursions.chooseExplorer('anatomy');
    assert.equal(model.settings.internalVisible, false);
  });

  test.each([
    ['hides', 0.16, 0.92, false],
    ['keeps', 0.36, 0.6, true],
    ['tries nothing on', 0.5, 1, true],
  ])(
    '%s the internal anatomy over a region %d in sight, %d without it',
    async (_, now, without, kept) => {
      const scene = createScene();
      const { model, camera } = scene.engine;
      const tried: boolean[] = [];
      vi.spyOn(camera, 'frameRegions').mockImplementation(() => {
        tried.push(model.settings.internalVisible);
        return { unseen: [], least: model.settings.internalVisible ? now : without };
      });
      await scene.excursions.openDeficit(ALEXIA);
      assert.equal(model.settings.internalVisible, kept);
      assert.equal(tried.at(-1), kept, 'framed last as it stays');
      assert.equal(tried.includes(false), now < 0.5);
    },
  );
});

describe('regions said to be out of sight', () => {
  const [ONE, TWO] = ['destrieux:left:21', 'destrieux:right:21'] as const;

  test('are said no more once the reader has turned to them', async () => {
    const scene = createScene();
    const { camera } = scene.engine;
    vi.spyOn(camera, 'frameRegions').mockReturnValue({ unseen: [ONE, TWO], least: 1 });
    const hidden = vi.spyOn(camera, 'outOfSight').mockReturnValue([ONE, TWO]);
    await scene.excursions.openDeficit(DEFICIT);
    const said = () => scene.session.state.notice?.text ?? '';
    assert.match(said(), /left and right/i);
    scene.excursions.cameraRested();
    assert.match(said(), /left and right/i, 'neither is in sight yet');
    hidden.mockReturnValue([TWO]);
    scene.excursions.cameraRested();
    assert.match(said(), /\(right\)/i);
    hidden.mockReturnValue([]);
    scene.excursions.cameraRested();
    assert.doesNotMatch(said(), /sight/i);
  });

  test('stay dismissed once the reader has dismissed the notice', async () => {
    const scene = createScene();
    vi.spyOn(scene.engine.camera, 'frameRegions').mockReturnValue({
      unseen: [ONE, TWO],
      least: 1,
    });
    await scene.excursions.openDeficit(DEFICIT);
    scene.session.dismissNotice();
    vi.spyOn(scene.engine.camera, 'outOfSight').mockReturnValue([TWO]);
    scene.excursions.cameraRested();
    assert.equal(scene.session.state.notice, null);
  });

  test('choosing an atlas or a colour lifts the open paint first', async () => {
    const scene = createScene();
    await scene.excursions.openFunction('language');
    await scene.excursions.chooseSurfaceColor('tissue');
    assert.equal(scene.session.state.paintLifted, true);
    assert.equal(scene.engine.model.settings.surfaceColor, 'tissue');

    scene.session.setFunction('language');
    assert.equal(scene.session.state.paintLifted, false);
    const other = scene.engine.model.manifest.atlases.find(
      (atlas) => atlas.id !== scene.engine.model.settings.atlas,
    )!;
    await scene.excursions.chooseAtlas(other.id);
    assert.equal(scene.session.state.paintLifted, true);
    assert.equal(scene.engine.model.settings.atlas, other.id);
  });

  test('CTRL-35 · a deficit keeps its colours on an atlas that has all of them, and gets them back there', async () => {
    const scene = createScene();
    const { chooseAtlas, chooseSurfaceColor, openDeficit } = scene.excursions;
    const lifted = () => scene.session.state.paintLifted;
    const cited = (deficit: string) =>
      scene.clinical.mappedRegions(deficit).map((id) => scene.engine.model.regions.get(id)!);

    // The substantia nigra and pallidum, which every cortical atlas draws alike.
    assert.ok(cited('parkinsonism').every(({ kind }) => kind === 'structure'));
    await openDeficit('parkinsonism');
    await chooseAtlas('hcp-mmp');
    assert.equal(lifted(), false);

    // Cortex, cited on Destrieux.
    assert.ok(cited('neglect').some(({ atlas }) => atlas === 'destrieux'));
    await openDeficit('neglect');
    await chooseAtlas('hcp-mmp');
    assert.equal(lifted(), true);
    await chooseAtlas('julich');
    assert.equal(lifted(), true);
    await chooseAtlas('destrieux');
    assert.equal(lifted(), false);
    await chooseAtlas('destrieux');
    assert.equal(lifted(), false);

    // Start over loads the opening atlas without choosing it.
    await chooseAtlas('hcp-mmp');
    scene.excursions.returnPaint('julich');
    assert.equal(lifted(), true);
    scene.excursions.returnPaint('destrieux');
    assert.equal(lifted(), false);

    // A colour the reader chose stays, before or after the atlas.
    await chooseSurfaceColor('tissue');
    await chooseAtlas('hcp-mmp');
    await chooseAtlas('destrieux');
    assert.equal(lifted(), true);
    await openDeficit('neglect');
    await chooseAtlas('hcp-mmp');
    await chooseSurfaceColor('tissue');
    await chooseAtlas('destrieux');
    assert.equal(lifted(), true);
  });

  test('STATE-68 · another atlas keeps the reader’s highlights and lifts any other paint', async () => {
    const scene = createScene();
    const atlas = scene.engine.model.settings.atlas;
    const other = scene.engine.model.manifest.atlases.find((entry) => entry.id !== atlas)!;
    for (const [id, lifted] of [
      ['highlight:destrieux:left:30:blue', false],
      ['connectivity:julich:left:1', true],
    ] as const) {
      scene.session.showPaint();
      scene.engine.model.setPaint({ id, colors: new Map() });
      const next = scene.engine.model.settings.atlas === atlas ? other.id : atlas;
      await scene.excursions.chooseAtlas(next);
      assert.equal(scene.session.state.paintLifted, lifted, id);
    }
  });

  test('STAGE-62 · another atlas ends a connectivity paint; the same one keeps it', async () => {
    const scene = createScene();
    const atlas = scene.engine.model.settings.atlas;
    scene.session.setConnectivitySeed('julich:left:1');
    await scene.excursions.chooseAtlas(atlas);
    assert.equal(scene.session.state.connectivitySeed, 'julich:left:1');
    const other = scene.engine.model.manifest.atlases.find((entry) => entry.id !== atlas)!;
    await scene.excursions.chooseAtlas(other.id);
    assert.equal(scene.session.state.connectivitySeed, null);
  });

  test('STAGE-75 · showing a disorder chooses Desikan-Killiany; another atlas ends it', async () => {
    const scene = createScene();
    assert.notEqual(scene.engine.model.settings.atlas, 'desikan');
    // The structure it was asked from stays selected, though the switch clears a selection.
    scene.engine.model.select('learning:left:hippocampus');
    await scene.excursions.showDisorder('schizophrenia');
    assert.equal(scene.engine.model.settings.atlas, 'desikan');
    assert.equal(scene.engine.model.state.selectedRegion?.id, 'learning:left:hippocampus');
    assert.equal(scene.session.state.disorderShown, 'schizophrenia');
    assert.equal(scene.session.state.paintLifted, false);
    await scene.excursions.chooseAtlas('desikan');
    assert.equal(scene.session.state.disorderShown, 'schizophrenia');
    await scene.excursions.chooseAtlas('destrieux');
    assert.equal(scene.session.state.disorderShown, null);
  });

  test.each([
    ['another region', 'learning:right:hippocampus'],
    ['none', null],
  ])(
    'a reader who chooses %s while Desikan-Killiany downloads does not get the structure back',
    async (_, id) => {
      const scene = createScene();
      scene.engine.model.select('learning:left:hippocampus');
      let arrive!: () => void;
      const held = new Promise<void>((resolve) => (arrive = resolve));
      const setAtlas = scene.engine.model.setAtlas.bind(scene.engine.model);
      vi.spyOn(scene.engine.model, 'setAtlas').mockImplementationOnce(async (atlas, progress) => {
        await held;
        return setAtlas(atlas, progress);
      });
      const shown = scene.excursions.showDisorder('schizophrenia');
      scene.pick(id);
      arrive();
      await shown;
      assert.equal(scene.engine.model.settings.atlas, 'desikan');
      // The switch clears the reader's choice as any atlas switch does.
      assert.equal(scene.engine.model.state.selectedRegion, null);
      assert.equal(scene.session.state.disorderShown, 'schizophrenia');
    },
  );
});

describe('a failure that needs a newer deploy', () => {
  test('offers the notice’s Reload; any other failure is the panel’s to word', () => {
    const scene = createScene();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    scene.excursions.offerReload(Object.assign(new Error('moved'), { code: 'other' }));
    expect(scene.session.state.notice).toBeNull();
    scene.excursions.offerReload(Object.assign(new Error('moved'), { code: 'asset-updated' }));
    assert.equal(scene.session.state.notice?.action, 'reload');
  });
});

test('a link’s scene is the new baseline: nothing is left to restore', async () => {
  const scene = createScene();
  await scene.excursions.openDeficit(DEFICIT);
  scene.excursions.forget();
  assert.equal(scene.excursions.restorable, false);
});

describe('the cut atlas', () => {
  test('follows the internal anatomy and the colouring, which a colouring’s map overrides', async () => {
    const scene = createScene();
    const { model, sections } = scene.engine;
    assert.equal(sections.state.cutAtlas, 'destrieux');
    await model.setDetail('nextbrain');
    assert.equal(sections.state.cutAtlas, 'nextbrain');
    assert.equal(model.settings.cutAtlas, 'nextbrain');
    await sections.setSurfaceColor('territory');
    assert.equal(sections.state.cutAtlas, 'arterial');
    await sections.setSurfaceColor('atlas');
    assert.equal(sections.state.cutAtlas, 'nextbrain');
  });
});

describe("a function's Linked MRI", () => {
  test('centres on its strongest area, wherever the crosshair was, once the scan has loaded', async () => {
    const scene = createScene();
    await scene.excursions.openFunction('language');
    scene.engine.sections.setCrosshair([1, 2, 3]);
    const strongest = domainAreas(scene.domains, 'language')[0]!.region;
    await scene.excursions.openFunctionMri('language', { instant: true });
    assert.deepEqual(scene.engine.sections.state.crosshair, scene.engine.model.anchorOf(strongest));
    assert.deepEqual(scene.mri.show.mock.calls.at(-1), [{ instant: true }]);
    const timeline = scene.calls();
    assert.ok(timeline.lastIndexOf('sections.load') < timeline.lastIndexOf('mri.show'));
  });

  test('the overview has no one area, so it opens where the crosshair is', async () => {
    const scene = createScene();
    await scene.excursions.openFunction(ALL_DOMAINS);
    scene.engine.sections.setCrosshair([1, 2, 3]);
    await scene.excursions.openFunctionMri(ALL_DOMAINS, { instant: false });
    assert.deepEqual(scene.engine.sections.state.crosshair, [1, 2, 3]);
    assert.deepEqual(scene.mri.show.mock.calls.at(-1), [{ instant: false }]);
  });
});

describe("a deficit's Linked MRI", () => {
  test('centres on its first finding’s first region as this detail level draws it, or the chosen finding’s', async () => {
    const scene = createScene();
    await scene.excursions.openDeficit(DEFICIT);
    scene.engine.sections.setCrosshair([1, 2, 3]);
    const detail = scene.engine.model.settings.detail;
    const first = (finding: string | null) =>
      scene.clinical.drawnAs(
        [...scene.clinical.paint(DEFICIT, finding).paint.colors.keys()][0]!,
        detail,
      )[0]!;
    await scene.excursions.openDeficitMri(DEFICIT, null, { instant: true });
    assert.deepEqual(
      scene.engine.sections.state.crosshair,
      scene.engine.model.anchorOf(first(null)),
    );
    assert.deepEqual(scene.mri.show.mock.calls.at(-1), [{ instant: true }]);

    const findings = scene.clinical.paint(DEFICIT).findings;
    const last = findings.findLast(({ association }) => association.mappings.length)!.association
      .id;
    assert.notDeepEqual(
      first(last),
      first(null),
      'the fixture picks a finding citing another region',
    );
    await scene.excursions.openDeficitMri(DEFICIT, last, { instant: false });
    assert.deepEqual(
      scene.engine.sections.state.crosshair,
      scene.engine.model.anchorOf(first(last)),
    );
  });
});
