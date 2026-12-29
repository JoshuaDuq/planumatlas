import { afterEach, expect, test, vi } from 'vitest';
import { BoxGeometry, BufferAttribute, Mesh } from 'three';
import { offerReloadAfterDeploy } from '../../../boot/new-deploy.ts';
import type { Notice } from '../../types/index.ts';
import { GeometryJobs } from './geometry-jobs.ts';
import type { GeometryCopy, GeometryJob, GeometryReply } from './geometry-worker.ts';

/** A geometry worker that answers its first job with `error`, before any message. */
function failingWorker(error: () => Event) {
  return class {
    onerror: ((event: Event) => void) | null = null;
    postMessage() {
      queueMicrotask(() => this.onerror!(error()));
    }
    terminate() {}
  };
}

/** The page as the app starts it: `dispatchEvent` on the window reaches the startup listener. */
function page() {
  const window = new EventTarget();
  vi.stubGlobal('location', { pathname: '/' });
  vi.stubGlobal('fetch', async () => new Response(null));
  vi.stubGlobal('dispatchEvent', (event: Event) => window.dispatchEvent(event));
  const notices: Notice[] = [];
  offerReloadAfterDeploy(
    {
      session: { notify: (notice) => void notices.push(notice), state: { notice: null } },
      language: { current: 'en' },
    },
    window,
  );
  return notices;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test('a worker script that did not load fails the job as asset-updated and offers the reload', async () => {
  const notices = page();
  vi.stubGlobal(
    'Worker',
    failingWorker(() => new Event('error')),
  );
  const jobs = new GeometryJobs();
  const error: unknown = await jobs
    .feather([new Mesh(new BoxGeometry())])
    .catch((reason: unknown) => reason);
  await vi.waitFor(() => expect(notices).toHaveLength(1));
  expect(error).toHaveProperty('code', 'asset-updated');
  expect(notices).toEqual([
    {
      kind: 'error',
      key: 'start',
      text: 'A file on the server no longer matches this page; Planum has probably been updated. Reload to continue.',
      action: 'reload',
    },
  ]);
});

test('a worker script that threw stays an uncoded failure with no notice', async () => {
  const notices = page();
  vi.stubGlobal(
    'Worker',
    failingWorker(() => Object.assign(new Event('error'), { message: 'boom' })),
  );
  const failure = new GeometryJobs().feather([new Mesh(new BoxGeometry())]);
  await expect(failure).rejects.toThrow('boom');
  await expect(failure).rejects.not.toHaveProperty('code');
  expect(notices).toEqual([]);
});

test('after a script that did not load the next job starts the workers again, whatever the old ones say', async () => {
  vi.stubGlobal('dispatchEvent', () => true);
  const started: { onerror: ((event: Event) => void) | null; terminated: boolean }[] = [];
  vi.stubGlobal(
    'Worker',
    class {
      onerror: ((event: Event) => void) | null = null;
      onmessage: ((event: { data: GeometryReply }) => void) | null = null;
      terminated = false;
      constructor() {
        started.push(this);
      }
      postMessage({ token, geometries }: GeometryJob) {
        if (started.length <= 3) return;
        const [{ position }] = geometries as [GeometryCopy];
        const data = {
          token,
          feathers: [new Float32Array(position.length)],
          positions: [position],
        };
        queueMicrotask(() => this.onmessage!({ data }));
      }
      terminate() {
        this.terminated = true;
      }
    },
  );
  const mesh = new Mesh(new BoxGeometry());
  const count = mesh.geometry.getAttribute('position').count;
  mesh.geometry.setAttribute('_feather', new BufferAttribute(new Float32Array(count * 3), 3));
  const jobs = new GeometryJobs();
  const lost = jobs.feather([mesh]);
  started[0]!.onerror!(new Event('error'));
  await expect(lost).rejects.toMatchObject({ code: 'asset-fetch' });
  const next = jobs.feather([mesh]);
  // The other two of the first three report the same missing script once the next ones are running.
  started[1]!.onerror!(new Event('error'));
  await expect(next).resolves.toBeUndefined();
  const terminated = started.map((worker) => worker.terminated);
  expect(terminated).toEqual([true, true, true, false, false, false]);
});

test('workers whose script threw stay failed for every later job', async () => {
  page();
  const Failing = failingWorker(() => Object.assign(new Event('error'), { message: 'boom' }));
  const started = vi.fn();
  vi.stubGlobal(
    'Worker',
    class extends Failing {
      constructor() {
        super();
        started();
      }
    },
  );
  const jobs = new GeometryJobs();
  await expect(jobs.feather([new Mesh(new BoxGeometry())])).rejects.toThrow('boom');
  const first = started.mock.calls.length;
  await expect(jobs.feather([new Mesh(new BoxGeometry())])).rejects.toThrow('boom');
  expect(started).toHaveBeenCalledTimes(first);
});
