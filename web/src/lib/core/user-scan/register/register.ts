// fsaverage's atlases on the reader's surfaces: each hemisphere registered to FreeSurfer's folding
// atlas in a worker of its own, its sphere carried to TopoFit's full resolution, the atlases read.
import type { AtlasLayers } from '../anatomy.ts';
import { carrySphere, readAtlases, type Fsaverage } from '../fsaverage/read.ts';
import layers from '../fsaverage/layers.json';
import type { Hemisphere } from '../topofit/preprocess.ts';
import type { FittedSurfaces } from '../topofit/surfaces.ts';
import { countFolds, type RegistrationCheck, type Side } from '../statistics.ts';
import { STEPS } from './chain.ts';
import { readSurfaceVertices, writeSurface } from './surface-file.ts';
import type { RegisterJob, RegisterReply } from './worker.ts';

const HEMISPHERES: readonly Hemisphere[] = ['lh', 'rh'];

async function download(url: URL): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url.pathname}: HTTP ${response.status}`);
  return response.arrayBuffer();
}

/** fsaverage's sphere.reg and atlas labels (scripts/prepare_scan_fsaverage.py). */
async function loadFsaverage(): Promise<Fsaverage> {
  const [sphere, labels] = await Promise.all([
    download(new URL('../fsaverage/sphere.bin', import.meta.url)).then((b) => new Float32Array(b)),
    download(new URL('../fsaverage/labels.bin', import.meta.url)).then((b) => new Int16Array(b)),
  ]);
  const count = layers.vertices;
  if (sphere.length !== count * 3 || labels.length !== count * 2 * layers.atlases.length) {
    throw new Error('fsaverage’s files do not match layers.json');
  }
  return { sphere, labels };
}

/** One hemisphere's resolution-5 sphere.reg, x y z per coarse vertex, and its checks. */
function registerHemisphere(
  hemi: Hemisphere,
  { surfaces, coarse }: FittedSurfaces,
  tools: string,
  onStep: (step: number) => void,
): Promise<{ sphere: Float32Array; check: RegistrationCheck }> {
  const white = writeSurface(
    surfaces[hemi].white.subarray(0, coarse.vertices * 3),
    coarse.faces[hemi],
  );
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return new Promise<{ sphere: Float32Array; check: RegistrationCheck }>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<RegisterReply>) => {
      if (data.kind === 'step') return onStep(data.step);
      if (data.kind === 'error') return reject(new Error(`${hemi} registration: ${data.error}`));
      const sphere = readSurfaceVertices(data.sphereReg);
      if (sphere.length !== coarse.vertices * 3) {
        return reject(new Error(`${hemi}.sphere.reg has ${sphere.length / 3} vertices`));
      }
      const folds = countFolds(sphere, coarse.faces[hemi]);
      resolve({ sphere, check: { distance_error_percent: data.distanceError, folds } });
    };
    worker.onerror = (event) => reject(new Error(event.message || 'A registration worker failed'));
    worker.postMessage({ hemi, white, tools } satisfies RegisterJob, [white.buffer]);
  }).finally(() => worker.terminate());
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
 * and records, and each hemisphere's registration checks. `onProgress` hears the share of the
 * registration done, 0 to 1, as each step ends and every few seconds within one.
 */
export async function registeredLayers(
  fitted: FittedSurfaces,
  records: Omit<AtlasLayers, 'labels'>,
  tools: string,
  onProgress: (fraction: number) => void,
): Promise<{ layers: AtlasLayers; registration: Record<Side, RegistrationCheck> }> {
  const clocks: Clock[] = HEMISPHERES.map(() => ({ done: 0, step: 0, since: performance.now() }));
  const report = () => onProgress(registrationShare(clocks, performance.now()));
  const ticking = setInterval(report, 3000);
  const [fsaverage, ...registered] = await Promise.all([
    loadFsaverage(),
    ...HEMISPHERES.map((hemi, h) =>
      registerHemisphere(hemi, fitted, tools, (step) => {
        const clock = clocks[h]!;
        clock.done += STEPS[step]!.seconds;
        clock.step = step + 1;
        clock.since = performance.now();
        report();
      }),
    ),
  ]).finally(() => clearInterval(ticking));
  const labels = Object.fromEntries(
    HEMISPHERES.map((hemi, h) => [
      hemi,
      readAtlases(fsaverage, hemi, carrySphere(registered[h]!.sphere, fitted.coarse.edges)),
    ]),
  ) as AtlasLayers['labels'];
  const [left, right] = registered.map(({ check }) => check);
  return { layers: { ...records, labels }, registration: { left: left!, right: right! } };
}
