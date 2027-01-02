import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { Volume } from './slices/volume.ts';
import { centeredFrame } from './slices/coordinates.ts';
import { createEngineModel, createEngineSections } from './adapters.ts';

/** Only what `mriWindowLink` reads of the sections object. */
function link(display: object | null, published: object | null) {
  const stub = {
    display,
    volumes: published && { metadata: { display: published } },
    state: { crosshair: [0, 0, 0] },
    frame: centeredFrame('axial', [0, 0, 0]),
  };
  return createEngineSections(stub as never, async () => {}, {} as never).mriWindowLink();
}

const PUBLISHED = { window_center: 94, window_width: 188 };

describe('the MRI window link', () => {
  it('FACADE-37 is null before the linked MRI has loaded', () => {
    assert.equal(link({ windowCenter: 104, windowWidth: 208 }, null), null);
    assert.equal(link(null, PUBLISHED), null);
  });

  it('FACADE-37 is null while the published window is shown', () => {
    assert.equal(link({ windowCenter: 94, windowWidth: 188 }, PUBLISHED), null);
  });

  it('FACADE-37 carries the window once it differs, even by one in the centre or the width alone', () => {
    assert.deepEqual(link({ windowCenter: 104, windowWidth: 208 }, PUBLISHED), {
      center: 104,
      width: 208,
    });
    assert.deepEqual(link({ windowCenter: 95, windowWidth: 188 }, PUBLISHED), {
      center: 95,
      width: 188,
    });
    assert.deepEqual(link({ windowCenter: 94, windowWidth: 189 }, PUBLISHED), {
      center: 94,
      width: 189,
    });
  });
});

describe('the model', () => {
  it('a cut opens inside the selected NextBrain label on the coarser display grid', () => {
    // The eight MNI152 neighbours of the left supraoptic decussation's 0.4 mm anchor.
    // Source labels 181, 208 and 209 are packed here as 1, 2 and 3.
    const id = 'nextbrain:left:209';
    const anchor = [-4.4, 16.8, -32.4];
    const volume = new Volume(
      {
        shape: [2, 2, 2],
        order: 'F',
        voxel_to_surface_ras_mm: [
          [0.8, 0, 0, -4.6],
          [0, 0.8, 0, 16.2],
          [0, 0, 0.8, -32.6],
          [0, 0, 0, 1],
        ],
      },
      Uint16Array.of(1, 1, 2, 1, 1, 1, 3, 1),
    );
    const atlas = {
      regions: new Map([[id, { kind: 'tissue-region', atlas: 'nextbrain' }]]),
      anchorOf: () => anchor,
    };
    const layer = { volume, codes: new Map([[id, 3]]) };
    const sections = {
      active: true,
      state: { cutAtlas: 'nextbrain' },
      tissues: { layers: new Map([['nextbrain', layer]]) },
    };
    const model = createEngineModel(
      atlas as never,
      { inSight: () => [], seenAt: () => [], point: () => {} },
      new URL('https://example.test/manifest.json'),
      sections as never,
    );
    assert.equal(volume.label(anchor), 1);
    assert.equal(volume.label(model.anchorOf(id)!), 3);
    sections.active = false;
    assert.deepEqual(model.anchorOf(id), anchor);
  });

  it('ATLAS-54 has a layer only once the model calls it whole, not while a cortex is still blending', () => {
    const atlas = { hasLayer: (id: string) => id === 'a', layers: new Map([['b', {}]]) };
    const model = createEngineModel(
      atlas as never,
      { inSight: () => [], seenAt: () => [], point: () => {} },
      new URL('https://example.test/manifest.json'),
      { active: false } as never,
    );
    assert.equal(model.hasLayer('a'), true);
    assert.equal(model.hasLayer('b'), false);
  });
});

describe('a slide', () => {
  it('uses motion rendering during an MRI drag only when a 3D cut is visible', () => {
    const draws: string[] = [];
    const stub = { active: false, setCrosshair: () => draws.push('moved') };
    const sections = createEngineSections(stub as never, async () => {}, {
      markMotion: () => draws.push('motion'),
      slide: (step) => step,
    });
    sections.setCrosshair([0, 0, 1], true);
    stub.active = true;
    sections.setCrosshair([0, 0, 2], true);
    sections.setCrosshair([0, 0, 3]);
    assert.deepEqual(draws, ['moved', 'moved', 'motion', 'moved']);
  });

  it('SCENE-08 draws as the camera moving once each step has landed; a typed position does not', async () => {
    const order: string[] = [];
    const stub = {
      setOffsetReady: async () => void order.push('offset landed'),
      setAnglesReady: async () => void order.push('angles landed'),
      setOffset: () => void order.push('offset set'),
      setAngles: () => void order.push('angles set'),
    };
    const sections = createEngineSections(stub as never, async () => {}, {
      markMotion: () => order.push('moving'),
      slide: (step) => step.then(() => void order.push('moving')),
    });
    await sections.setOffsetReady(4);
    await sections.setAnglesReady(30, 20);
    sections.setOffset(5);
    sections.setAngles(40, 10);
    assert.deepEqual(order, [
      'offset landed',
      'moving',
      'angles landed',
      'moving',
      'offset set',
      'angles set',
    ]);
  });
});
