import { beforeEach, describe, expect, it, vi } from 'vitest';
import { networkWorker, serveNetwork, type NetworkReply } from './network-worker.ts';

/** A worker the test answers for: what it was sent, and whether it was ended. */
class HeldWorker {
  sent: unknown[] = [];
  terminate = vi.fn();
  onmessage: ((event: { data: NetworkReply<string> }) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  postMessage(message: unknown) {
    this.sent.push(message);
  }
  reply(data: NetworkReply<string>) {
    this.onmessage!({ data });
  }
}

describe('a network’s worker, as the scan worker holds it', () => {
  let held: HeldWorker;
  let network: ReturnType<typeof networkWorker<{ values: number }, string>>;
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers();
    held = new HeldWorker();
    network = networkWorker(held as unknown as Worker, 'SynthStroke');
    return () => vi.useRealTimers();
  });
  /** An error the script threw carries its message; one of a script not loaded has none. */
  const thrown = () => Object.assign(new Event('error'), { message: 'Out of memory' });

  it('gives the run’s result, and ends with it', async () => {
    const running = network.run({ values: 7 });
    expect(held.sent).toEqual([{ kind: 'run', values: 7 }]);
    held.reply({ kind: 'done', result: 'outline' });
    expect(await running).toBe('outline');
    expect(held.terminate).toHaveBeenCalledOnce();
    expect(console.error).not.toHaveBeenCalled();
  });

  it('has stopped where it reports an error, throws one or sends what cannot be read', async () => {
    const ends = [
      () => held.reply({ kind: 'error', error: 'The scan is uniform' }),
      () => held.onerror!(thrown()),
      () => held.onmessageerror!(),
    ];
    for (const end of ends) {
      held = new HeldWorker();
      const running = networkWorker(held as unknown as Worker, 'SynthStroke').run({});
      end();
      expect(await running).toBe('stopped');
      expect(held.terminate).toHaveBeenCalledOnce();
    }
  });

  it('was not downloaded where its script did not load, before the run or during it', async () => {
    held.onerror!(new Event('error'));
    expect(await network.run({ values: 7 })).toBe('download');
    expect(held.sent).toEqual([]);

    const during = new HeldWorker();
    const running = networkWorker(during as unknown as Worker, 'SynthStroke').run({});
    during.onerror!(new Event('error'));
    expect(await running).toBe('download');
  });

  it('has stopped once it leaves a ping unanswered for 30 s, and not while it answers', async () => {
    let end: unknown = null;
    void network.run({ values: 7 }).then((result) => (end = result));
    const pings = () => held.sent.filter((job) => (job as { kind: string }).kind === 'ping').length;
    const untilPinged = async () => {
      const before = pings();
      for (let s = 0; s < 60 && pings() === before; s++) await vi.advanceTimersByTimeAsync(1000);
      expect(pings()).toBe(before + 1);
    };
    // A run may take any time as long as its pings are answered.
    for (let ping = 0; ping < 10; ping++) {
      await untilPinged();
      held.reply({ kind: 'pong' });
    }
    await untilPinged();
    await vi.advanceTimersByTimeAsync(29_000);
    expect(end).toBeNull();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(end).toBe('stopped');
    expect(held.terminate).toHaveBeenCalledOnce();
  });
});

describe('a network’s worker, on its own side', () => {
  it('answers a ping while it runs, and each run with its result or why it failed', async () => {
    const postMessage = vi.fn();
    vi.stubGlobal('onmessage', null);
    vi.stubGlobal('postMessage', postMessage);
    const probability = new Float32Array(4);
    let finish: (result: Float32Array) => void = () => {};
    const run = vi.fn<(input: { values: number }) => Promise<Float32Array>>(
      () => new Promise((resolve) => (finish = resolve)),
    );
    serveNetwork(run, (result) => [result.buffer]);
    const send = (data: unknown) =>
      (globalThis as unknown as { onmessage: (event: unknown) => Promise<void> }).onmessage({
        data,
      });

    const running = send({ kind: 'run', values: 7 });
    await send({ kind: 'ping' });
    expect(postMessage.mock.calls).toEqual([[{ kind: 'pong' }, []]]);
    finish(probability);
    await running;
    expect(run).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ values: 7 }));
    expect(postMessage).toHaveBeenLastCalledWith({ kind: 'done', result: probability }, [
      probability.buffer,
    ]);

    run.mockRejectedValueOnce(new Error('The scan is uniform'));
    await send({ kind: 'run', values: 8 });
    expect(postMessage).toHaveBeenLastCalledWith(
      { kind: 'error', error: 'The scan is uniform' },
      [],
    );
  });
});
