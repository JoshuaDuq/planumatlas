// A lazy panel whose chunk does not load is asked for once: the notice of its failure makes a new
// snapshot of the view, which must not ask again.
import '../../styles/index.css';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createShell } from '../../app/regions/shell-test-support.ts';

vi.mock('../../lib/core/assets/published-anatomy.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/core/assets/published-anatomy.ts')>()),
  loadAnatomies: async () => ({ default: 'cdmd', anatomies: [{ id: 'cdmd' }] }),
}));

const asked = vi.hoisted(() => new Map<string, number>());
const refused = vi.hoisted(() => (name: string) => () => {
  asked.set(name, (asked.get(name) ?? 0) + 1);
  return Promise.resolve();
});
vi.mock('../tracts/tract-profile.svelte.ts', () => ({
  tractProfilePanel: { component: null },
  loadTractProfile: refused('tract'),
}));
vi.mock('../functions/function-profile.svelte.ts', () => ({
  functionProfilePanel: { component: null },
  loadFunctionProfile: refused('function'),
}));
vi.mock('../inspector/atlas-comparison.svelte.ts', () => ({
  atlasComparison: { component: null },
  loadAtlasComparison: refused('atlases'),
}));
vi.mock('../inspector/network-section.svelte.ts', () => ({
  networkSection: { component: null },
  loadNetworkSection: refused('networks'),
}));
vi.mock('../inspector/region-definitions.svelte.ts', () => ({
  regionDefinitions: { of: null, partnerOf: null, linkedText: null, noteOf: null, supplyOf: null },
  loadRegionDefinitions: refused('definitions'),
}));

const shell = createShell();
beforeEach(() => asked.clear());
afterEach(() => shell.close());

function postNotices() {
  for (const text of ['one', 'two', 'three']) {
    shell.app.session.notify({ kind: 'error', key: 'start', text, action: 'reload' });
    flushSync();
  }
}
const pick = (id: string) => {
  shell.engine.emit('pick', { id, point: null });
  flushSync();
};

test('BOOT-32 · the chunks of a region’s sheet are asked for once a region', async () => {
  await shell.open();
  pick('destrieux:left:30');
  await expect.poll(() => asked.get('atlases')).toBe(1);
  postNotices();
  expect(Object.fromEntries(asked)).toEqual({ atlases: 1, networks: 1, definitions: 1 });
  // The next region asks again for what is still missing.
  pick('destrieux:left:14');
  expect(Object.fromEntries(asked)).toEqual({ atlases: 2, networks: 2, definitions: 2 });
});

test.for([
  ['tract', '#tab=diffusion'],
  // With an atlas, a link selects the function without opening it (links.ts).
  ['function', '#tab=functions&function=language-comprehension&atlas=destrieux'],
] as const)('BOOT-32 · the %s profile is asked for once', async ([name, hash]) => {
  await shell.open({ hash });
  await expect.poll(() => asked.get(name)).toBe(1);
  postNotices();
  expect(asked.get(name)).toBe(1);
});
