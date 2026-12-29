import { afterEach, expect, onTestFinished, test, vi } from 'vitest';
import '../../styles/tokens.css';
import manifestUrl from '../../../../public/models/cdmd/manifest.json?url';
import { fetchAsset } from '../core/assets/asset-cache.ts';
import { createEngine } from './index.ts';

// Disposing the engine loses its context, which waits for the frames already sent: one of a cut can
// take SwiftShader half a minute on a CI runner.
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 });
afterEach(() => vi.restoreAllMocks());

/** The real engine on the CDMD manifest. */
async function open() {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:0;top:0;width:800px;height:600px';
  document.body.append(host);
  const engine = await createEngine({ host, manifestUrl, theme: 'light' });
  onTestFinished(() => {
    engine.dispose();
    host.remove();
  });
  return engine;
}

// Every file a prefetch downloads is asked for at low
// priority, through each loader the cut and the other atlas go through.
test('the cut and atlas prefetches download every file at low priority', async () => {
  const engine = await open();
  const fetches = vi.spyOn(globalThis, 'fetch');
  await engine.sections.prefetch();
  await engine.model.prefetchLayer('hcp-mmp');
  const asked = fetches.mock.calls.map(([input, init]) => ({
    file: new URL(String(input)).pathname.split('/').pop(),
    priority: init?.priority,
  }));
  expect(asked.map(({ file }) => file)).toEqual(
    expect.arrayContaining(['tissue-envelopes.glb', 'mri.volume', 'cortex-hcp-mmp.glb']),
  );
  expect(asked.filter(({ priority }) => priority !== 'low')).toEqual([]);
});

test('an atlas or a cut the reader asks for stops giving way, though a prefetch made its request', async () => {
  const engine = await open();
  // Another download the reader waits for, which never ends here.
  const real = globalThis.fetch;
  let end!: () => void;
  const endless = new ReadableStream({ start: (controller) => (end = () => controller.close()) });
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) =>
    String(input).includes('endless') ? new Response(endless) : real(input, init),
  );
  const waiting = fetchAsset(new URL('/endless.bin', location.href));
  const ahead = [engine.sections.prefetch(), engine.model.prefetchLayer('hcp-mmp')];
  let done = false;
  void Promise.all(ahead).then(() => (done = true));
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect(done).toBe(false);
  await engine.model.setAtlas('hcp-mmp');
  await engine.sections.setMode('axial');
  expect(engine.sections.state.mode).toBe('axial');
  await Promise.all(ahead);
  end();
  await waiting;
});
