// fsaverage's atlases on the reader's surfaces: each hemisphere registered to FreeSurfer's folding
// atlas in a worker of its own, its sphere carried back to TopoFit's vertices, the atlases read.
// The same worker measures the hemisphere's sulcal depth.
import type { AtlasLayers, AtlasRecords } from '../anatomy.ts';
import { readVertexValues } from '../annotation.ts';
import { carrySphere, carryValues, readLayers, type Fsaverage } from '../fsaverage/read.ts';
import layers from '../fsaverage/layers.json';
import type { Hemisphere } from '../topofit/preprocess.ts';
import type { TopoFitSurfaces } from '../topofit/surfaces.ts';
import { RegistrationError, workerUnloaded } from '../scan-error.ts';
import { countFolds, type RegistrationCheck, type Side } from '../statistics.ts';
import { download, STEPS } from './chain.ts';
import { readSurface, writeSurface } from './surface-file.ts';
import type { RegisterJob, RegisterReply } from './worker.ts';

const HEMISPHERES: readonly Hemisphere[] = ['lh', 'rh'];

/** fsaverage's sphere.reg, atlas labels, language atlas and body map (scripts/prepare_scan_fsaverage.py). */
export async function loadFsaverage(): Promise<Fsaverage> {
  const [sphere, labels, language, body] = await Promise.all([
    download(new URL('../fsaverage/sphere.bin', import.meta.url)).then(
      (b) => new Float32Array(b.buffer),
    ),
    download(new URL('../fsaverage/labels.bin', import.meta.url)).then(
      (b) => new Int16Array(b.buffer),
    ),
    download(new URL('../fsaverage/language.bin', import.meta.url)),
    download(new URL('../fsaverage/body.bin', import.meta.url)),
  ]);
  const count = layers.vertices;
  if (
    sphere.length !== count * 3 ||
    labels.length !== count * 2 * layers.atlases.length ||
    language.length !== count * 2 ||
    body.length !== count * 2
  ) {
    throw new Error('fsaverage’s files do not match layers.json');
  }
  return { sphere, labels, language, body };
}

interface Registered {
  /** sphere.reg at the fitted vertices, x y z each. */
  sphere: Float32Array;
  /** FreeSurfer's sulcal depth at the fitted vertices, mm. */
  sulc: Float32Array;
  check: RegistrationCheck;
}

/**
 * One hemisphere's sphere.reg and sulcal depth at its fitted vertices, and its checks. Its worker
 * ends once it has replied. One that failed, or that `stopped` stops hearing, ends with this worker.
 */
function registerHemisphere(
  hemi: Hemisphere,
  surfaces: TopoFitSurfaces,
  tools: string,
  licence: string,
  onStep: (step: number) => void,
  stopped: AbortSignal,
): Promise<Registered> {
  const { white, faces } = surfaces[hemi];
  const fitted = writeSurface(white, faces);
  const side = hemi === 'lh' ? 'left' : 'right';
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const lock = `planum-register-${crypto.randomUUID()}`;
  return new Promise<Registered>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<RegisterReply>) => {
      // The lock granted here is the worker's end; after a reply that settled this, it changes nothing.
      if (data.kind === 'held') {
        return void navigator.locks.request(lock, () =>
          reject(new RegistrationError({ cause: 'worker', side })),
        );
      }
      if (data.kind === 'step') return onStep(data.step);
      if (data.kind === 'error') {
        return reject(
          data.failure
            ? new RegistrationError(data.failure, { cause: data.error })
            : new Error(`${hemi} registration: ${data.error}`),
        );
      }
      if (data.kind !== 'done')
        return reject(new Error(`${hemi} registration replied ${data.kind}`));
      // Files that do not read fail the registration rather than leaving it waiting.
      try {
        const remeshed = readSurface(data.white);
        const registered = readSurface(data.sphereReg);
        if (registered.vertices.length !== remeshed.vertices.length) {
          return reject(
            new Error(`${hemi}.sphere.reg has ${registered.vertices.length / 3} vertices`),
          );
        }
        const folds = countFolds(registered.vertices, registered.faces);
        resolve({
          sphere: carrySphere(white, remeshed, registered.vertices),
          sulc: carryValues(
            white,
            readSurface(data.depth.white),
            readVertexValues(data.depth.sulc),
          ),
          check: { distance_error_percent: data.distanceError, folds },
        });
      } catch (error) {
        reject(error);
      }
    };
    worker.onmessageerror = () => reject(new RegistrationError({ cause: 'worker', side }));
    // A script that did not load is the registration's code; an error it threw stops the worker.
    worker.onerror = (event) =>
      reject(
        new RegistrationError(
          workerUnloaded(event) ? { cause: 'chunk' } : { cause: 'worker', side },
          {
            cause: event.message,
          },
        ),
      );
    stopped.addEventListener(
      'abort',
      () => {
        worker.onmessage = null;
        reject(new Error(`${hemi} registration stopped`));
      },
      { once: true },
    );
    worker.postMessage(
      { kind: 'register', hemi, fitted, tools, licence, lock } satisfies RegisterJob,
      [fitted.buffer],
    );
  }).then((registered) => {
    worker.terminate();
    return registered;
  });
}

/** One hemisphere's chain: the rough seconds of its steps done, the step running and when it began (ms). */
export interface Clock {
  done: number;
  step: number;
  since: number;
}

/** The share of the registration done at `now` (ms): a running step counts up to 90% of its rough time. */
export function registrationShare(clocks: readonly Clock[], now: number): number {
  const total = clocks.length * STEPS.reduce((sum, { seconds }) => sum + seconds, 0);
  return (
    clocks.reduce((sum, { done, step, since }) => {
      const running = STEPS[step];
      const elapsed = (now - since) / 1000;
      return sum + done + (running ? Math.min(elapsed, 0.9 * running.seconds) : 0);
    }, 0) / total
  );
}

/**
 * Each atlas's labels at every vertex of the reader's surfaces, with the default anatomy's entries
 * and records, each hemisphere's sulcal depth and its registration checks, under the reader's
 * FreeSurfer `licence`.
 * `onProgress` hears the share of the registration done, 0 to 1, as each step ends and every few
 * seconds within one.
 */
export async function registeredLayers(
  fitted: TopoFitSurfaces,
  records: AtlasRecords,
  tools: string,
  licence: string,
  onProgress: (fraction: number) => void,
): Promise<{
  layers: AtlasLayers;
  sulc: Record<Hemisphere, Float32Array>;
  sphere: Record<Hemisphere, Float32Array>;
  registration: Record<Side, RegistrationCheck>;
}> {
  const clocks: Clock[] = HEMISPHERES.map(() => ({ done: 0, step: 0, since: performance.now() }));
  const report = () => onProgress(registrationShare(clocks, performance.now()));
  const ticking = setInterval(report, 3000);
  // One hemisphere's failure ends the registration, and the other is no longer heard. Neither
  // worker is stopped: a worker that ends while a worker it stopped is still shutting down stays in
  // Chrome's page with its memory, and this one ends once the failure is said.
  const ended = new AbortController();
  const [fsaverage, ...registered] = await Promise.all([
    loadFsaverage(),
    ...HEMISPHERES.map((hemi, h) =>
      registerHemisphere(
        hemi,
        fitted,
        tools,
        licence,
        (step) => {
          const clock = clocks[h]!;
          clock.done += STEPS[step]!.seconds;
          clock.step = step + 1;
          clock.since = performance.now();
          report();
        },
        ended.signal,
      ),
    ),
  ]).finally(() => {
    clearInterval(ticking);
    ended.abort();
  });
  const [lh, rh] = registered.map(({ sphere }, h) =>
    readLayers(fsaverage, HEMISPHERES[h]!, sphere),
  );
  const [left, right] = registered.map(({ check }) => check);
  return {
    layers: {
      ...records,
      labels: { lh: lh!.labels, rh: rh!.labels },
      language: { lh: lh!.language, rh: rh!.language },
      body: { lh: lh!.body, rh: rh!.body },
    },
    sulc: { lh: registered[0]!.sulc, rh: registered[1]!.sulc },
    sphere: { lh: registered[0]!.sphere, rh: registered[1]!.sphere },
    registration: { left: left!, right: right! },
  };
}
