// A network's own worker, as the scan worker holds it: started as the scan is read so its model
// comes down meanwhile, and ended with its one run.
import { workerUnloaded } from './scan-error.ts';

export type NetworkJob<Input> = ({ kind: 'run' } & Input) | { kind: 'ping' };
export type NetworkReply<Result> =
  { kind: 'pong' } | { kind: 'done'; result: Result } | { kind: 'error'; error: string };

// A thread onnxruntime has blocked answers nothing and raises nothing, so a network's worker has
// stopped once it leaves a ping unanswered this long.
const UNANSWERED_MS = 30_000;

/** `name`'s worker. `run` gives its result, or that its script was not fetched or that it stopped. */
export function networkWorker<Input extends object, Result>(worker: Worker, name: string) {
  type Refusal = 'download' | 'stopped';
  let failure: { cause: unknown; refusal: Refusal } | null = null;
  let stop = (cause: unknown, refusal: Refusal = 'stopped') =>
    void (failure ??= { cause, refusal });
  // Kept from the scan worker, which an uncaught error of its own would end. A script that did not
  // load is a download that failed.
  worker.onerror = (event) => {
    event.preventDefault();
    if (workerUnloaded(event)) return stop(new Error(`${name}’s worker did not load`), 'download');
    stop(event.error ?? new Error(event.message || `${name}’s worker stopped`));
  };
  worker.onmessageerror = () => stop(new Error(`A reply of ${name}’s worker could not be read`));
  const ask = (job: NetworkJob<Input>) => worker.postMessage(job);
  return {
    end: () => worker.terminate(),
    /** The worker ends with the run. `input` is copied: the build goes on with it. */
    run: (input: Input) =>
      new Promise<Result | Refusal>((resolve) => {
        let asked: number | null = null;
        const watch = setInterval(() => {
          if (asked === null) {
            asked = performance.now();
            ask({ kind: 'ping' });
          } else if (performance.now() - asked >= UNANSWERED_MS) {
            stop(new Error(`${name}’s worker left a ping unanswered for ${UNANSWERED_MS} ms`));
          }
        }, UNANSWERED_MS / 3);
        const end = () => {
          clearInterval(watch);
          worker.terminate();
        };
        stop = (cause, refusal = 'stopped') => {
          end();
          console.error(cause);
          resolve(refusal);
        };
        if (failure) return stop(failure.cause, failure.refusal);
        worker.onmessage = ({ data }: MessageEvent<NetworkReply<Result>>) => {
          if (data.kind === 'pong') return void (asked = null);
          // An error the run reports ends it as one it raised would: the build goes on.
          if (data.kind === 'error') return stop(new Error(data.error));
          end();
          resolve(data.result);
        };
        ask({ kind: 'run', ...input });
      }),
  };
}

interface WorkerScope<Input, Result> {
  onmessage: ((event: MessageEvent<NetworkJob<Input>>) => void) | null;
  postMessage(message: NetworkReply<Result>, transfer: Transferable[]): void;
}

/** The worker's own side: answers a ping at once, and each run with what `run` gives. */
export function serveNetwork<Input extends object, Result>(
  run: (input: Input) => Promise<Result>,
  transfer: (result: Result) => Transferable[],
) {
  const scope = globalThis as unknown as WorkerScope<Input, Result>;
  scope.onmessage = async ({ data: job }) => {
    if (job.kind === 'ping') return scope.postMessage({ kind: 'pong' }, []);
    try {
      const result = await run(job as Input);
      scope.postMessage({ kind: 'done', result }, transfer(result));
    } catch (error) {
      scope.postMessage(
        { kind: 'error', error: error instanceof Error ? error.message : String(error) },
        [],
      );
    }
  };
}
