import { afterEach, expect, test, vi } from 'vitest';
import { lobuleWorker } from './scan.ts';

const BrowserWorker = Worker;
const GRID = { dims: [2, 2, 2] as [number, number, number], voxelToWorld: [] as number[][] };

/** CerebNet's worker replaced by one running `source`; the workers made are kept to see them end. */
const workerRunning = (source: string) =>
  workersAt(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));

/** CerebNet's worker started from `url`, in place of its own script. */
function workersAt(url: string) {
  const made: Worker[] = [];
  vi.stubGlobal(
    'Worker',
    class extends BrowserWorker {
      constructor(_: URL, options: WorkerOptions) {
        super(url, options);
        made.push(this);
        vi.spyOn(this as Worker, 'terminate');
      }
    },
  );
  return made;
}

const label = (worker = lobuleWorker()) =>
  worker.run({
    t1: new Uint8Array(8),
    codes: new Uint16Array(8),
    scan: GRID,
    labels: { voxelToWorld: [] },
  });

/** The run's outcome, or a wait said as one. */
const settled = (run: Promise<unknown>) =>
  Promise.race([
    run.catch((error: unknown) => error),
    new Promise((resolve) => setTimeout(() => resolve('still waiting'), 3000)),
  ]);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('the lobules CerebNet’s worker labels are given, and the worker ends', async () => {
  const made = workerRunning(`onmessage = ({ data }) => {
    if (data.kind === 'run') postMessage({ kind: 'done', result: data.codes.map(() => 601) });
  };`);
  expect(await settled(label())).toEqual(new Uint16Array(8).fill(601));
  expect(made[0]!.terminate).toHaveBeenCalled();
});

test('a reason the worker gives is given, and an error it reports stops the stage', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  workerRunning(`onmessage = ({ data }) => {
    if (data.kind === 'run') postMessage({ kind: 'done', result: 'field-of-view' });
  };`);
  expect(await settled(label())).toBe('field-of-view');
  // A rejection would end the scan worker's build before it awaits the registration.
  const made = workerRunning(`onmessage = ({ data }) => {
    if (data.kind === 'run') postMessage({ kind: 'error', error: 'a bug' });
  };`);
  expect(await settled(label())).toBe('stopped');
  expect(logged).toHaveBeenCalledWith(new Error('a bug'));
  expect(made[0]!.terminate).toHaveBeenCalled();
});

test('a worker that stopped before the lobules were asked for gives the reason at once', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const made = workerRunning(`throw new Error('it could not start');`);
  const worker = lobuleWorker();
  await new Promise((resolve) => made[0]!.addEventListener('error', resolve));
  expect(await settled(label(worker))).toBe('stopped');
  expect(made[0]!.terminate).toHaveBeenCalled();
});

test('a worker whose script could not be fetched gives no lobules, as a model not downloaded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const made = workersAt('/assets/gone-worker-0000.js');
  const worker = lobuleWorker();
  await new Promise((resolve) => made[0]!.addEventListener('error', resolve));
  expect(await settled(label(worker))).toBe('download');
  expect(made[0]!.terminate).toHaveBeenCalled();
});

test('a worker that raises an error while it labels ends the stage, not the scan worker', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // An error its worker leaves unhandled would be raised again where the worker was made.
  const raised = vi.fn();
  window.addEventListener('error', raised);
  const made = workerRunning(
    `onmessage = () => setTimeout(() => { throw new Error('a crash'); });`,
  );
  expect(await settled(label())).toBe('stopped');
  window.removeEventListener('error', raised);
  expect(made[0]!.terminate).toHaveBeenCalled();
  expect(raised).not.toHaveBeenCalled();
});

test('a worker that leaves a ping unanswered for 30 s has stopped; one that answers is waited for', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
  // Each step lets a real reply arrive before the next check.
  const pass = async (seconds: number) => {
    for (let s = 0; s < seconds; s += 10) {
      await vi.advanceTimersByTimeAsync(10_000);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };
  const silent = workerRunning(`onmessage = () => {};`);
  const blocked = label();
  await pass(30);
  expect(await settled(blocked)).toBe('still waiting');
  await pass(10);
  expect(await settled(blocked)).toBe('stopped');
  expect(silent[0]!.terminate).toHaveBeenCalled();

  workerRunning(`onmessage = ({ data }) => {
    if (data.kind === 'ping') postMessage({ kind: 'pong' });
    else setTimeout(() => postMessage({ kind: 'done', result: 'no-cerebellum' }), 1000);
  };`);
  const slow = label();
  await pass(120);
  expect(await settled(slow)).toBe('no-cerebellum');
});
