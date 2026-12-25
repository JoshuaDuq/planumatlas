import { convert as dcm2niix, exitCodes, type SeriesListing } from '@niivue/dcm2niix';
import { ScanError } from './scan-error.ts';

/** One image series among DICOM files, as dcm2niix lists it without reading pixels. */
export interface DicomSeries {
  /** What dcm2niix converts the series by. */
  id: string;
  number: number;
  description: string;
  /** How many files the series holds. */
  images: number;
  rows: number;
  columns: number;
  /** Whether dcm2niix's BIDS guess, made from the sequence, names the series T1-weighted. */
  t1w: boolean;
  /** Every file of the folders that hold the series: what it is converted from. */
  files: File[];
}

/** The image series of one dcm2niix listing. */
export function imageSeries(listing: SeriesListing[]): Omit<DicomSeries, 'files'>[] {
  return (
    listing
      // A physiology log is listed with one row and one column, and converts to no image.
      .filter(({ Rows, Columns }) => Rows > 1 && Columns > 1)
      .map((listed) => ({
        id: listed.CRC,
        number: listed.SeriesNumber,
        description: listed.SeriesDescription || listed.ProtocolName,
        images: listed.Files,
        rows: listed.Rows,
        columns: listed.Columns,
        t1w: listed.BidsGuess?.[1].endsWith('_T1w') ?? false,
      }))
  );
}

/** How dcm2niix words a worker or WebAssembly it could not load. */
const UNLOADED = /^dcm2niix (worker|WASM) failed to load/;

/** dcm2niix's run; its code not loaded is the scan's code. */
const convert: typeof dcm2niix = (files, options) =>
  dcm2niix(files, options).catch((cause: unknown) => {
    throw cause instanceof Error && UNLOADED.test(cause.message)
      ? new ScanError('chunk', { cause })
      : cause;
  });

/**
 * A tree of more folders than this is listed as one, and each of its series converted from every
 * file: a listing starts dcm2niix anew.
 */
export const MOST_FOLDERS = 64;

/** Folders listed at once: each listing holds a WebAssembly heap and the files it has read. */
const LISTINGS_AT_ONCE = 4;

/** The files of each folder, by the path a chosen or dropped folder gives each file. */
function byFolder(files: File[]): File[][] {
  const folders = new Map<string, File[]>();
  for (const file of files) {
    const path =
      file.webkitRelativePath ||
      (file as File & { _webkitRelativePath?: string })._webkitRelativePath ||
      '';
    const folder = path.slice(0, path.lastIndexOf('/') + 1);
    const list = folders.get(folder);
    if (list) list.push(file);
    else folders.set(folder, [file]);
  }
  return folders.size > MOST_FOLDERS ? [files] : [...folders.values()];
}

/**
 * The first line of dcm2niix's log that refuses to decode a transfer syntax (nii_dicom.cpp's three
 * wordings), not its warning that a file states none.
 */
export const undecodedLine = (log: readonly string[]): string | undefined =>
  log.find((line) =>
    /Unsupported transfer syntax|Unable to decompress DICOM transfer syntax|Unable to decode .* Transfer Syntax/.test(
      line,
    ),
  );

/**
 * A folder's series as dcm2niix lists them. A folder without one gives the line of the log that
 * refused a transfer syntax, if one did: those files are DICOM that dcm2niix cannot decode.
 */
async function listed(
  files: File[],
  signal: AbortSignal,
): Promise<{ listing: SeriesListing[]; undecoded?: string }> {
  const { exitCode, files: written, log } = await convert(files, { args: ['-n', '-2'], signal });
  if (exitCode === exitCodes.noValidFiles) {
    return {
      listing: [],
      undecoded: undecodedLine(log),
    };
  }
  const listing = written.find(({ name }) => name === 'dcm2niix_series.json');
  if (exitCode !== exitCodes.ok || !listing)
    throw new ScanError('dicom', { cause: new Error(log.slice(-3).join(' ')) });
  return { listing: JSON.parse(await listing.text()) as SeriesListing[] };
}

/**
 * The image series among `files`, in series order. dcm2niix (WebAssembly) reads them in a worker of
 * this page. Each folder is listed on its own, so that a series is converted from the folders that
 * hold it and not from a whole session. Several are listed at once and merged in the folders' order,
 * so the series, the first failure and the shares `onRead` is told are those of one after another.
 */
export async function listDicom(
  files: File[],
  signal: AbortSignal,
  onRead: (share: number) => void,
): Promise<DicomSeries[]> {
  const found = new Map<string, DicomSeries>();
  let read = 0;
  let undecoded: string | undefined;
  const folders = byFolder(files);
  const ended = new AbortController();
  const stop = () => ended.abort(signal.reason);
  if (signal.aborted) stop();
  signal.addEventListener('abort', stop, { once: true });
  const listings: ReturnType<typeof listed>[] = [];
  for (const [n, folder] of folders.entries())
    listings.push(
      Promise.resolve(listings[n - LISTINGS_AT_ONCE]).then(() => listed(folder, ended.signal)),
    );
  // A later folder's failure is said in its turn, or never.
  Promise.all(listings).catch(() => {});
  try {
    for (const [n, folder] of folders.entries()) {
      signal.throwIfAborted();
      const listing = await listings[n]!;
      undecoded ??= listing.undecoded;
      // dcm2niix lists a series of two image sizes twice, under one id.
      const listedHere = new Set<string>();
      for (const series of imageSeries(listing.listing)) {
        const held = found.get(series.id);
        if (!held) found.set(series.id, { ...series, files: [...folder] });
        else {
          held.images += series.images;
          if (!listedHere.has(series.id)) held.files.push(...folder);
        }
        listedHere.add(series.id);
      }
      read += folder.length;
      onRead(read / files.length);
    }
  } finally {
    signal.removeEventListener('abort', stop);
    ended.abort();
  }
  if (!found.size) {
    throw undecoded
      ? new ScanError('dicom', { cause: new Error(undecoded) })
      : new ScanError('dicomNone');
  }
  return [...found.values()].sort((a, b) => a.number - b.number || a.id.localeCompare(b.id));
}

/**
 * One series as an uncompressed NIfTI volume named by its number and description, without a
 * sidecar: no name, date or identifier of the header is written.
 */
export async function convertDicom({ id, files }: DicomSeries, signal: AbortSignal): Promise<File> {
  const { exitCode, series, log } = await convert(files, {
    args: ['-n', id, '-b', 'n', '-z', 'n', '-f', '%s_%d'],
    signal,
  });
  if (exitCode !== exitCodes.ok)
    throw new ScanError('dicom', { cause: new Error(log.slice(-3).join(' ')) });
  // Echoes and derived images convert to a volume each, and a scan is one.
  if (series.length !== 1) throw new ScanError('dicomVolumes');
  return series[0]!.image;
}
