// Segment the reader's scan in this browser and build its anatomy's files. Nothing leaves the machine.
import { version } from '@brainchop/core/package.json';
import { ASSET_BASE } from '../../../../build/site.ts';
import { fetchAsset } from '../assets/asset-cache.ts';
import { loadAnatomies } from '../assets/published-anatomy.ts';
import { MapFileError } from '../user-map/map-file-error.ts';
import { readMapFile } from '../user-map/nifti.ts';
import type { Companion } from './files.ts';
import { isMgh, mghToNifti } from './mgh.ts';
import { ScanError, type ScanFailure } from './scan-error.ts';
import type { AtlasEntry } from './anatomy.ts';
import { FSAVERAGE_ATLASES } from './fsaverage/read.ts';
import type { BuildListener, ScanCompanions } from './scan.ts';
import type { ScanJob, ScanRead, ScanReply } from './scan-worker.ts';

/** What the page hears of a scan being processed: the worker's reports, and what it read first. */
export interface ScanListener extends BuildListener {
  /** The scan is read: the file's grid, and whether this device fits surfaces. */
  onRead: (read: ScanRead) => void;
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
      appearance: Record<string, unknown>;
      atlases: AtlasEntry[];
      neuropsych_domains: { file: string };
      disorder_effects: { file: string };
    }
  >('manifest.json');
  const fitted = (atlas?: string) => (FSAVERAGE_ATLASES as (string | undefined)[]).includes(atlas);
  const companion = async <T>(entry: { file: string }): Promise<Companion<T>> => ({
    entry,
    data: await readJson<T>(entry.file),
  });
  const [domains, disorders] = await Promise.all([
    companion<ScanCompanions['domains']['data']>(manifest.neuropsych_domains),
    companion<ScanCompanions['disorders']['data']>(manifest.disorder_effects),
  ]);
  return {
    appearance: manifest.appearance,
    domains,
    disorders,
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
    },
  };
}

function scanWorker(listener: BuildListener) {
  const worker = new Worker(new URL('./scan-worker.ts', import.meta.url), { type: 'module' });
  const ask = (job: ScanJob, transfer: Transferable[]) =>
    new Promise<Extract<ScanReply, { kind: 'read' | 'build' }>>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<ScanReply>) => {
        try {
          if (data.kind === 'progress') return listener.onProgress(data.progress);
          if (data.kind === 'view') return listener.onView(data.view);
          if (data.kind === 'fit-failed') return listener.onFitFailed();
        } catch (error) {
          // A listener that throws would otherwise leave the scan waiting for ever.
          return reject(error instanceof Error ? error : new Error(String(error)));
        }
        if (data.kind !== 'error') return resolve(data);
        reject(
          data.file
            ? new MapFileError(data.file.code, data.file.params)
            : data.scan
              ? new ScanError(data.scan)
              : new Error(data.error),
        );
      };
      worker.onerror = (event) => reject(new Error(event.message || 'The scan worker failed'));
      worker.postMessage(job, transfer);
    });
  return { ask, terminate: () => worker.terminate() };
}

/** `work`, or the abort's reason as soon as `signal` fires. */
function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

/**
 * The files of the reader's anatomy: their scan read (so a bad file fails first; a FreeSurfer
 * .mgz or .mgh as NIfTI, mgh.ts), segmented by
 * brainchop's mindsnap on its conformed grid, then meshed and described in a worker. brainchop's
 * worker and GPU device are released once it has segmented, and every worker once `signal` aborts.
 */
export async function buildScan(
  file: File,
  companions: Omit<ScanCompanions, 'segmentation' | 'segmentationSeconds'>,
  listener: ScanListener,
  signal: AbortSignal,
): Promise<Map<string, ArrayBuffer>> {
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
      worker.ask({ kind: 'read', file: file.name, scan: copy }, [copy]),
      signal,
    );
    if (read.kind !== 'read') throw new Error('The scan worker did not read the scan');
    listener.onRead({ input: read.input, fits: read.fits });
    onProgress({ stage: 'segmenting', fraction: 0 });
    const brainchop = await import('@brainchop/core/mindsnap');
    let result;
    try {
      result = await abortable(
        brainchop.segment(buffer, {
          model: 'mindsnap',
          saveConform: true,
          worker: true,
          onProgress: ({ progress }) => onProgress({ stage: 'segmenting', fraction: progress }),
        }),
        signal,
      );
    } catch (error) {
      // An option mindsnap lacks is Planum's mistake, not the reader's file.
      if (!(error instanceof brainchop.BrainchopError) || error.code === 'unsupported-option') {
        throw error;
      }
      // Offline, the model that could not be fetched is the reason, whatever the device can run.
      const code: ScanFailure =
        error.code === 'bad-input'
          ? 'input'
          : error.code === 'inference-failed'
            ? 'segmentation'
            : navigator.onLine === false
              ? 'download'
              : 'device';
      throw new ScanError(code, { cause: error });
    } finally {
      brainchop.disposeWorker();
    }
    const reply = await abortable(
      worker.ask(
        {
          kind: 'build',
          labels: result.image,
          ...companions,
          segmentation: `Brainchop MindSnap (@brainchop/core ${version}, ${result.backend})`,
          segmentationSeconds: (performance.now() - started) / 1000,
        },
        [result.image],
      ),
      signal,
    );
    if (reply.kind !== 'build') throw new Error('The scan worker did not build the anatomy');
    return new Map(reply.files);
  } finally {
    worker.terminate();
  }
}
