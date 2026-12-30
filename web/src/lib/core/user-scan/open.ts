// Segment the reader's scan in this browser and build its anatomy's files. Nothing leaves the machine.
import { version } from '@brainchop/core/package.json';
import { ASSET_BASE } from '../../../../build/site.ts';
import { fetchAsset } from '../assets/asset-cache.ts';
import { loadAnatomies } from '../assets/published-anatomy.ts';
import { MapFileError } from '../user-map/map-file-error.ts';
import { readMapFile } from '../user-map/nifti.ts';
import { GROUP_TABLES, type Companion, type GroupTables } from './tables.ts';
import { isMgh, mghToNifti } from './mgh.ts';
import { ScanError, scanChunk, workerUnloaded, type ScanFailure } from './scan-error.ts';
import type { BodyMap, LanguageNetwork, Networks17 } from '../../types/index.ts';
import type { AtlasEntry } from './anatomy.ts';
import { FSAVERAGE_ATLASES } from './fsaverage/read.ts';
import type { LicenceJob, RegisterReply } from './register/worker.ts';
import type { BuildListener, ScanCompanions } from './scan.ts';
import type { LesionAnswer, LesionOrigin, LesionRequest, LesionReview } from './lesion/review.ts';
import type { ScanJob, ScanRead, ScanReply } from './scan-worker.ts';
import { readSubjectFiles, subjectBuffers, type Subject } from './subject.ts';

/** What the page hears of a scan being processed: the worker's reports, and what it read first. */
export interface ScanListener extends BuildListener {
  /** The scan is read: the file's grid, and whether this device fits surfaces. */
  onRead: (read: ScanRead) => void;
  /** The outline to check before the scan is built; asked again where a mask file is given. */
  onReview: (review: LesionReview) => Promise<LesionAnswer>;
}

/**
 * The default anatomy's appearance, its domain and disorder companions (entries and data), and its
 * entries and records of fsaverage's atlases: an individual's look, and the published tables, never
 * another scan's already narrowed to its regions.
 */
export async function scanCompanions(): Promise<
  Omit<ScanCompanions, 'segmentation' | 'segmentationSeconds'>
> {
  const { default: home } = await loadAnatomies(`${ASSET_BASE}models/anatomies.json`);
  const base = new URL(`${ASSET_BASE}models/${home}/`, globalThis.location.href);
  const readJson = async <T>(file: string) =>
    JSON.parse(new TextDecoder().decode(await fetchAsset(new URL(file, base)))) as T;
  const manifest = await readJson<
    Pick<ScanCompanions['atlasRecords'], 'regions' | 'networks'> & {
      networks_17: Networks17;
      language_network: LanguageNetwork;
      body_map: BodyMap;
      appearance: Record<string, unknown>;
      atlases: AtlasEntry[];
      neuropsych_domains: { file: string };
      disorder_effects: { file: string };
    } & Partial<Record<keyof GroupTables, { file: string }>>
  >('manifest.json');
  const fitted = (atlas?: string) => (FSAVERAGE_ATLASES as (string | undefined)[]).includes(atlas);
  const companion = async <T>(entry: { file: string }): Promise<Companion<T>> => ({
    entry,
    data: await readJson<T>(entry.file),
  });
  const [domains, disorders, ...tables] = await Promise.all([
    companion<ScanCompanions['domains']['data']>(manifest.neuropsych_domains),
    companion<ScanCompanions['disorders']['data']>(manifest.disorder_effects),
    ...GROUP_TABLES.map((key) => {
      const entry = manifest[key];
      if (!entry) throw new Error(`The default anatomy publishes no ${key}`);
      return companion(entry);
    }),
  ]);
  return {
    appearance: manifest.appearance,
    domains,
    disorders,
    tables: Object.fromEntries(
      GROUP_TABLES.map((key, index) => [key, tables[index]]),
    ) as unknown as GroupTables,
    atlasRecords: {
      atlases: manifest.atlases
        .filter(({ id }) => fitted(id))
        .map(({ id, label, citation, annotation, license_file }) => ({
          id,
          label,
          citation,
          annotation,
          license_file,
        })),
      regions: manifest.regions.filter(({ atlas }) => fitted(atlas)),
      networks: manifest.networks,
      networks17: (({ id, label, networks, colors, citation, parcellation, pairing }) => ({
        id,
        label,
        networks,
        colors,
        citation,
        parcellation,
        pairing,
      }))(manifest.networks_17),
      languageNetwork: (({
        label,
        source,
        dataset,
        citations,
        license,
        people,
        levels,
        display,
      }) => ({ label, source, dataset, citations, license, people, levels, display }))(
        manifest.language_network,
      ),
      bodyMap: (({ label, source, citations, license, parts, people, floor }) => ({
        label,
        source,
        citations,
        license,
        parts,
        people,
        floor,
      }))(manifest.body_map),
    },
  };
}

function scanWorker(listener: BuildListener) {
  const worker = new Worker(new URL('./scan-worker.ts', import.meta.url), { type: 'module' });
  // An error the worker did not catch, a reply it could not send, or its end (the lock it held is
  // released) ends the scan, between jobs too. A script that did not load is the scan's code.
  let stopped: ScanError | null = null;
  let stop = (error: ScanError) => void (stopped = error);
  let terminated = false;
  const lock = `planum-scan-worker-${crypto.randomUUID()}`;
  let watched = false;
  /** Asked once the worker has replied, so it holds the lock by then. */
  const watch = () => {
    if (watched) return;
    watched = true;
    void navigator.locks.request(lock, () => {
      if (!terminated) stop(new ScanError('worker'));
    });
  };
  worker.onerror = (event) =>
    stop(
      new ScanError(workerUnloaded(event) ? 'chunk' : 'worker', {
        cause: event.error ?? event.message,
      }),
    );
  worker.onmessageerror = () => stop(new ScanError('worker'));
  const ask = (job: ScanJob, transfer: Transferable[]) =>
    new Promise<Extract<ScanReply, { kind: ScanJob['kind'] }>>((resolve, reject) => {
      if (stopped) return reject(stopped);
      stop = (error) => {
        stopped = error;
        reject(error);
      };
      worker.onmessage = ({ data }: MessageEvent<ScanReply>) => {
        watch();
        try {
          if (data.kind === 'progress') return listener.onProgress(data.progress);
          if (data.kind === 'view') return listener.onView(data.view);
          if (data.kind === 'fit-failed') return listener.onFitFailed();
          if (data.kind === 'registration-failed') {
            return listener.onRegistrationFailed(data.failure);
          }
          if (data.kind === 'open') return listener.onOpen(new Map(data.files));
          if (data.kind === 'lobules')
            return listener.onLobules(
              typeof data.lobules === 'string' ? data.lobules : new Map(data.lobules),
            );
        } catch (error) {
          // A listener that throws would otherwise leave the scan waiting for ever.
          return reject(error instanceof Error ? error : new Error(String(error)));
        }
        if (data.kind !== 'error') return resolve(data);
        reject(
          data.file
            ? new MapFileError(data.file.code, data.file.params)
            : data.scan
              ? new ScanError(data.scan, { file: data.scanFile })
              : new Error(data.error),
        );
      };
      worker.postMessage(job, transfer);
    });
  return {
    ask,
    lock,
    terminate() {
      terminated = true;
      worker.terminate();
    },
  };
}

/** How brainchop words weights it could not fetch (its own WEBGPU_NON_RUNTIME_RE). */
const WEIGHTS_FAILED = /failed to load .* weights|fetching weights for/i;
/**
 * How brainchop words a worker whose script did not load: an error event without a message, or
 * with an empty one.
 */
const WORKER_UNLOADED = /worker failed to start or threw: (?:unknown)?$/;
/**
 * A fallback module's script or .wasm that was not fetched, as Chrome, Firefox, Safari and
 * emscripten word it; brainchop passes the error on as `inference-failed`.
 */
const MODULE_UNFETCHED =
  /dynamically imported module|Importing a module script failed|fetching of the wasm failed/i;

/** Segmentations brainchop's worker has not settled; it is released once none is left. */
let segmenting = 0;

/** `work`, or the abort's reason as soon as `signal` fires. */
function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) {
      // Nobody waits for the work any more: what it fails of is not said.
      work.catch(() => {});
      return stop();
    }
    signal.addEventListener('abort', stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

/** Whether FreeSurfer's licence check accepts `licence`, the text of a license.txt (register/chain.ts). */
export function checkLicence(licence: string): Promise<boolean> {
  const tools = import.meta.env.SCAN_TOOLS;
  if (!tools) throw new Error('FreeSurfer’s tools are not served.');
  const worker = new Worker(new URL('./register/worker.ts', import.meta.url), { type: 'module' });
  return new Promise<boolean>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<RegisterReply>) => {
      if (data.kind === 'licence') return resolve(data.accepted);
      reject(
        new Error(data.kind === 'error' ? data.error : `The licence check replied ${data.kind}`),
      );
    };
    worker.onerror = (event) => reject(new Error(event.message || 'The licence check failed'));
    worker.postMessage({ kind: 'licence', tools, licence } satisfies LicenceJob);
  }).finally(() => worker.terminate());
}

/** A volume segmented by brainchop's mindsnap: its labels on the conformed grid. */
async function segment(
  volume: ArrayBuffer,
  signal: AbortSignal,
  onFraction: (fraction: number) => void = () => {},
) {
  const brainchop = await scanChunk(import('@brainchop/core/mindsnap'));
  signal.throwIfAborted();
  // brainchop's worker cannot stop a job: terminated mid-job, the job never settles and every
  // later segmentation queues behind it until its 15-minute timeout. A cancelled job runs out.
  segmenting += 1;
  try {
    return await brainchop.segment(volume, {
      model: 'mindsnap',
      saveConform: true,
      // The scan worker reads the labels; gzipped they would only be inflated again.
      gzipOutput: false,
      worker: true,
      onProgress: ({ progress }) => onFraction(progress),
    });
  } catch (error) {
    // An option mindsnap lacks is Planum's mistake, not the reader's file.
    if (!(error instanceof brainchop.BrainchopError) || error.code === 'unsupported-option') {
      throw error;
    }
    // Weights that could not be fetched are the reason, whatever the device can run: brainchop
    // words them so, and offline no model comes down.
    const code: ScanFailure =
      error.code === 'bad-input'
        ? 'input'
        : error.code === 'inference-failed'
          ? WORKER_UNLOADED.test(error.message) || MODULE_UNFETCHED.test(error.message)
            ? 'chunk'
            : 'segmentation'
          : navigator.onLine === false || WEIGHTS_FAILED.test(error.message)
            ? 'download'
            : 'device';
    throw new ScanError(code, { cause: error });
  } finally {
    segmenting -= 1;
    if (segmenting === 0) brainchop.disposeWorker();
  }
}

/**
 * The lesion the reader accepts on the scan `labels` label, and the scan with it filled; no `origin`
 * where they go on without one. `seconds` leaves out the time the reader took.
 */
async function outlineLesion(
  { ask }: Pick<ReturnType<typeof scanWorker>, 'ask'>,
  labels: ArrayBuffer,
  lesion: Exclude<LesionRequest, null>,
  { onReview }: Pick<ScanListener, 'onReview'>,
  signal: AbortSignal,
): Promise<{ origin?: LesionOrigin; filled?: ArrayBuffer | null; seconds: number }> {
  let seconds = 0;
  const timed = async <Kind extends 'outline' | 'mask' | 'fill'>(
    job: Extract<ScanJob, { kind: Kind }>,
    transfer: Transferable[],
  ) => {
    const since = performance.now();
    const reply = await abortable(ask(job, transfer), signal);
    seconds += (performance.now() - since) / 1000;
    if (reply.kind !== (job as ScanJob).kind)
      throw new Error(`The scan worker answered ${reply.kind}`);
    return reply as Extract<ScanReply, { kind: Kind }>;
  };
  const search = (again: boolean) =>
    timed<'outline'>({ kind: 'outline', labels: labels.slice(0), again }, []);
  const read = await search(false);
  let accepted = lesion === 'search' ? null : lesion;
  if (!accepted) {
    const reviewOf = (found: typeof read): LesionReview => ({
      t1: found.t1,
      voxelToWorld: found.voxelToWorld,
      scan: found.scan,
      centre: found.centre,
      search: found.search!,
      lesion: found.outline && { from: 'suggestion', outline: found.outline },
      refused: null,
    });
    let review = reviewOf(read);
    for (;;) {
      const answer = await abortable(onReview(review), signal);
      if (answer === 'ignore') return { seconds };
      if (answer === 'use') break;
      if (answer === 'search') {
        review = reviewOf(await search(true));
        continue;
      }
      const { name: file } = answer;
      const given = await abortable(
        readMapFile(answer).catch((error: unknown) => {
          console.error(error);
          return null;
        }),
        signal,
      );
      const { mask } = given
        ? await timed<'mask'>({ kind: 'mask', file, mask: given }, [given])
        : { mask: 'unread' as const };
      review =
        typeof mask === 'string'
          ? { ...review, refused: { file, problem: mask } }
          : { ...review, refused: null, lesion: { from: 'file', file, outline: mask } };
    }
    if (!review.lesion) throw new Error('No outline was shown to use');
    accepted = review.lesion;
  }
  const { outline, ...origin } = accepted;
  const { scan } = await timed<'fill'>({ kind: 'fill', outline }, []);
  return { origin, filled: scan, seconds };
}

/**
 * The files of the reader's anatomy: their scan read (so a bad file fails first; a FreeSurfer
 * .mgz or .mgh as NIfTI, mgh.ts), segmented by
 * brainchop's mindsnap on its conformed grid, then meshed and described in a worker. brainchop's
 * worker and GPU device are released once no segmentation is left, and Planum's workers once
 * `signal` aborts.
 * FreeSurfer's surface fit and registration run only under the reader's `licence`. Where this
 * browser has WebGPU the scan gives its files to `onOpen` first, then is registered and its lobules
 * labelled (scan.ts `buildScanFiles`): its files come here, or null. Without WebGPU they come here
 * once.
 * Where a `lesion` is asked for, the scan waits for the reader to accept, replace or ignore its
 * outline. One accepted is filled, and the filled scan segmented again, before the build.
 */
export async function buildScan(
  file: File,
  companions: Omit<ScanCompanions, 'segmentation' | 'segmentationSeconds'>,
  licence: string | null,
  lesion: LesionRequest,
  listener: ScanListener,
  signal: AbortSignal,
): Promise<Map<string, ArrayBuffer> | null> {
  const started = performance.now();
  const { onProgress } = listener;
  onProgress({ stage: 'reading', fraction: null });
  const given = await abortable(readMapFile(file), signal);
  // A FreeSurfer volume is read as the NIfTI of the same voxels on the same grid.
  const buffer = isMgh(file.name) ? await abortable(mghToNifti(given), signal) : given;
  const worker = scanWorker(listener);
  try {
    const copy = buffer.slice(0);
    const read = await abortable(
      worker.ask(
        {
          kind: 'read',
          file: file.name,
          scan: copy,
          licence,
          searches: lesion === 'search',
          lock: worker.lock,
        },
        [copy],
      ),
      signal,
    );
    if (read.kind !== 'read') throw new Error('The scan worker did not read the scan');
    listener.onRead({ input: read.input, fits: read.fits });
    onProgress({ stage: 'segmenting', fraction: 0 });
    let segmented = await abortable(
      segment(buffer, signal, (fraction) => onProgress({ stage: 'segmenting', fraction })),
      signal,
    );
    const segmentationSeconds = (performance.now() - started) / 1000;
    let accepted: { origin: LesionOrigin; seconds: number } | undefined;
    if (lesion) {
      onProgress({ stage: 'outlining', fraction: null });
      const outlined = await outlineLesion(worker, segmented.image, lesion, listener, signal);
      if (outlined.origin) {
        if (outlined.filled) {
          const since = performance.now();
          segmented = await abortable(segment(outlined.filled, signal), signal);
          outlined.seconds += (performance.now() - since) / 1000;
        }
        accepted = { origin: outlined.origin, seconds: outlined.seconds };
      }
    }
    const reply = await abortable(
      worker.ask(
        {
          kind: 'build',
          labels: segmented.image,
          ...companions,
          segmentation: `Brainchop MindSnap (@brainchop/core ${version}, ${segmented.backend})`,
          segmentationSeconds,
          ...(accepted && { lesion: accepted }),
        },
        [segmented.image],
      ),
      signal,
    );
    if (reply.kind !== 'build') throw new Error('The scan worker did not build the anatomy');
    return reply.files && new Map(reply.files);
  } finally {
    worker.terminate();
  }
}

/**
 * The files of the anatomy of a FreeSurfer subject (subject.ts): its folder's own files read here,
 * so one that is missing fails first, then parsed, meshed and described in a worker. No model is
 * fetched and no FreeSurfer code runs. A subject that `opens` gives `onOpen` the files of its first
 * view, and those its measures give are returned; a batch's returns its measurements, and no file
 * that only draws it.
 */
export async function buildSubject(
  subject: Subject,
  companions: Omit<ScanCompanions, 'segmentation' | 'segmentationSeconds'>,
  listener: BuildListener,
  signal: AbortSignal,
  opens: boolean,
): Promise<Map<string, ArrayBuffer>> {
  listener.onProgress({ stage: 'reading', fraction: null });
  const buffers = await abortable(readSubjectFiles(subject), signal);
  const worker = scanWorker(listener);
  try {
    const reply = await abortable(
      worker.ask(
        { kind: 'subject', name: subject.name, buffers, lock: worker.lock, opens, ...companions },
        subjectBuffers(buffers),
      ),
      signal,
    );
    if (reply.kind !== 'build' || !reply.files) {
      throw new Error('The scan worker did not build the anatomy');
    }
    return new Map(reply.files);
  } finally {
    worker.terminate();
  }
}
