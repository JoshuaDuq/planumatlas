import assert from 'node:assert/strict';
import { beforeEach, describe, it, vi } from 'vitest';
import { BufferGeometry, Mesh, MeshBasicMaterial } from 'three';
import type { Object3D } from 'three';
import type { EngineEvents } from './api.ts';
import { createProgramsAhead } from './programs-ahead.ts';

/** Every callback and promise already due, those they set off among them. */
const settle = async () => {
  for (let turn = 0; turn < 4; turn++) await new Promise((resolve) => setTimeout(resolve, 1));
};
const cutOf = (kind: string) => [`cut false ${nameOf(kind)}`, `cut true ${nameOf(kind)}`];
const seeThrough = (kind: string) => `see-through ${nameOf(kind)}`;
const SOLIDS = ['solid', 'solid'];

/** A surface whose material has a program of its own, named as `programKinds` names it. */
function surface(kind: string) {
  const material = new MeshBasicMaterial();
  material.customProgramCacheKey = () => kind;
  return new Mesh(new BufferGeometry(), material);
}
const nameOf = (kind: string) => `layer|MeshBasicMaterial|${kind}|0|`;

/** The kinds of material the surfaces draw with. */
let kinds: string[];
let sent: string[][];
let compile: (root: Object3D) => Promise<void>;
let disposed: boolean;
/** The T1 scan of a page that opened on its colour. */
let attached: object | null;
let atlas: EventTarget & { settings: { surfaceColor: string } };
let emit: (type: keyof EngineEvents) => void;

function programs() {
  const listeners = new Map<string, () => void>();
  emit = (type) => listeners.get(type)?.();
  return createProgramsAhead({
    atlas: Object.defineProperties(atlas, {
      manifest: { value: {} },
      materials: { value: { mri: attached, sampleOf: () => 'inside' } },
      layers: { get: () => new Map([['layer', { meshes: kinds.map(surface) }]]) },
    }) as never,
    solids: { programSamples: () => SOLIDS.map((name) => Object.assign(new Mesh(), { name })) },
    compile: (root) => {
      sent.push(root.children.map(({ name }) => name));
      return compile(root);
    },
    on: (type, listener) => {
      listeners.set(type, listener as () => void);
      return () => {};
    },
    disposed: () => disposed,
  });
}

/** The T1 MRI colour: its scan gives every kind of material another program. */
async function scan() {
  kinds = kinds.map((kind) => `${kind}+t1`);
  atlas.settings.surfaceColor = 'mri';
  atlas.dispatchEvent(new Event('change'));
  await settle();
}

beforeEach(() => {
  kinds = ['cortex', 'deep'];
  sent = [];
  disposed = false;
  attached = null;
  compile = async () => {};
  atlas = Object.assign(new EventTarget(), { settings: { surfaceColor: 'atlas' } });
});

describe('programs compiled ahead', () => {
  it('go one at a time for the surfaces, each once', async () => {
    let linked!: () => void;
    compile = () => new Promise((resolve) => (linked = resolve));
    const ahead = programs();
    void ahead.surfaces();
    await settle();
    assert.deepEqual(sent, [[seeThrough('cortex')]]);
    linked();
    await settle();
    assert.deepEqual(sent, [[seeThrough('cortex')], [seeThrough('deep')]]);
    linked();
    await ahead.surfaces();
    assert.equal(sent.length, 2);
  });

  it('take in what the scan changes once it is attached, the cut’s only if they were sent', async () => {
    await programs().surfaces();
    sent = [];
    await scan();
    assert.deepEqual(sent, [[seeThrough('cortex+t1')], [seeThrough('deep+t1')]]);

    atlas = Object.assign(new EventTarget(), { settings: { surfaceColor: 'atlas' } });
    kinds = ['cortex'];
    const ahead = programs();
    await ahead.surfaces();
    sent = [];
    await ahead.cut();
    assert.deepEqual(sent.splice(0), [[...cutOf('cortex'), ...SOLIDS]]);
    await scan();
    assert.deepEqual(sent, [[seeThrough('cortex+t1')], cutOf('cortex+t1')]);
  });

  it('are only Focus’s, the T1 colour’s and the tracts’ until the page is ready', async () => {
    kinds = ['cortex'];
    const ahead = programs();
    await ahead.opening();
    // The two tract materials' samples have no name.
    assert.deepEqual(sent.splice(0), [
      [seeThrough('cortex'), `scanned ${nameOf('cortex')}`, '', ''],
    ]);
    await scan();
    assert.deepEqual(sent, []);
    await ahead.surfaces();
    assert.deepEqual(sent, [[seeThrough('cortex+t1')]]);
  });

  it('leave out the T1 colour’s on a page that opened on it: the surfaces have them', async () => {
    attached = {};
    kinds = ['cortex+t1'];
    await programs().opening();
    assert.deepEqual(sent, [[seeThrough('cortex+t1'), '', '']]);
  });

  it('hold a cut until the ones already on their way have linked', async () => {
    let linked!: () => void;
    compile = () => new Promise((resolve) => (linked = resolve));
    const ahead = programs();
    void ahead.cut();
    await settle();
    let open = false;
    void ahead.cut().then(() => (open = true));
    await settle();
    assert.equal(open, false);
    linked();
    await vi.waitFor(() => assert.ok(open));
    assert.equal(sent.length, 1);
  });

  it.each([
    ['is refused', () => Promise.reject(new Error('compile'))],
    [
      'throws',
      () => {
        throw new Error('compile');
      },
    ],
  ])('let the cut open when a compile %s, and say so', async (_, failing) => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    compile = failing;
    await programs().cut();
    assert.equal(warned.mock.calls.length, 1);
    warned.mockRestore();
  });

  it('let the cut open when the context is lost, and are all sent again once it is restored', async () => {
    const ahead = programs();
    compile = () => new Promise(() => {});
    const cut = ahead.cut();
    await settle();
    emit('contextLost');
    await cut;
    emit('contextRestored');
    compile = async () => {};
    const [first] = sent.splice(0);
    await ahead.cut();
    assert.deepEqual(sent, [first]);
  });

  it('stop once the engine is disposed', async () => {
    const ahead = programs();
    disposed = true;
    await ahead.opening();
    await ahead.surfaces();
    await ahead.cut();
    assert.deepEqual(sent, []);
  });
});
