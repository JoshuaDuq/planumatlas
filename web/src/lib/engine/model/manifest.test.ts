import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import { fetchManifest } from './manifest.ts';

test('the manifest is handed over once, while its companion files are still on their way', async () => {
  const manifest = { cab_np: { file: 'cab-np.json' }, functional_regions: { file: 'areas.json' } };
  const asked: string[] = [];
  let send!: () => void;
  const held = new Promise<void>((resolve) => (send = resolve));
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    const name = String(url).split('/').pop()!.replace(/\?.*$/, '');
    asked.push(name);
    if (name === 'manifest.json') return new Response(JSON.stringify(manifest));
    await held;
    return new Response(JSON.stringify({ from: name }));
  });
  const handed: unknown[] = [];
  let done = false;
  const read = fetchManifest(new URL('https://example.invalid/model/manifest.json'), (given) =>
    handed.push(given),
  ).then((result) => {
    done = true;
    return result;
  });
  await vi.waitFor(() => assert.deepEqual(asked, ['manifest.json', 'cab-np.json', 'areas.json']));
  assert.deepEqual(handed, [manifest]);
  assert.equal(done, false);

  send();
  const { manifest: returned, companions } = await read;
  assert.equal(returned, handed[0]);
  assert.equal(handed.length, 1);
  assert.deepEqual(companions.slice(0, 2), [{ from: 'cab-np.json' }, { from: 'areas.json' }]);
  assert.ok(companions.slice(2).every((companion) => companion === null));
});

test('a manifest that cannot be read is handed to no one', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('', { status: 404 }));
  const handed: unknown[] = [];
  await assert.rejects(
    fetchManifest(new URL('https://example.invalid/model/manifest.json'), (given) =>
      handed.push(given),
    ),
  );
  assert.deepEqual(handed, []);
});
