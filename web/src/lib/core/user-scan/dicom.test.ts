import { describe, expect, it, vi } from 'vitest';
import { listDicom, undecodedLine } from './dicom.ts';

describe('undecodedLine', () => {
  // dcm2niix's wordings, as its WebAssembly holds them, filled in.
  const refusals = [
    "Unsupported transfer syntax '1.2.840.10008.1.2.1.99' (inflate files with 'dcmconv +te gz.dcm raw.dcm' or 'gdcmconv -w gz.dcm raw.dcm)'",
    "Unsupported transfer syntax '1.2.840.10008.1.2.4.100' (see www.nitrc.org/plugins/mwiki/index.php/dcm2nii:MainPage)",
    "1 Unable to decompress DICOM transfer syntax '1.2.840.10008.1.2.4.80'",
    'Unable to decode 16-bit images with Transfer Syntax 1.2.840.10008.1.2.4.51, decompress with dcmdjpg or gdcmconv',
  ];

  it('is the line that refuses a transfer syntax, in each of dcm2niix’s wordings', () => {
    for (const line of refusals)
      expect(undecodedLine(['Chris Rorden’s dcm2niiX', line])).toBe(line);
  });

  it('is none where dcm2niix only warns that a file states no transfer syntax', () => {
    expect(
      undecodedLine(['Missing transfer syntax: assuming default (1.2.840.10008.1.2)']),
    ).toBeUndefined();
  });
});

describe('listing a session of several folders', () => {
  /** A listing under way: its folder, and how its worker answers. */
  interface Listing {
    folder: string;
    series: (...ids: string[]) => void;
    none: () => void;
    fail: (message: string) => void;
    ended: boolean;
  }

  /** Stands in for dcm2niix's worker with one that answers when it is told to. */
  function dcm2niixWorkers() {
    const listings: Listing[] = [];
    vi.stubGlobal(
      'Worker',
      class {
        #onmessage?: (event: { data: object }) => void;
        #listing?: Listing;
        set onmessage(hear: (event: { data: object }) => void) {
          const first = !this.#onmessage;
          this.#onmessage = hear;
          if (first) queueMicrotask(() => this.#answer({ type: 'ready' }));
        }
        #answer(data: object) {
          this.#onmessage!({ data });
        }
        postMessage({ fileList }: { fileList: { webkitRelativePath: string }[] }) {
          const result = (exitCode: number, convertedFiles: File[]) =>
            this.#answer({ type: 'result', exitCode, convertedFiles, paths: [], log: [] });
          this.#listing = {
            folder: fileList[0]!.webkitRelativePath.split('/')[1]!,
            series: (...ids) =>
              result(0, [
                new File(
                  [
                    JSON.stringify(
                      ids.map((CRC) => ({
                        CRC,
                        SeriesNumber: 1,
                        SeriesDescription: CRC,
                        Files: fileList.length,
                        Rows: 4,
                        Columns: 4,
                      })),
                    ),
                  ],
                  'dcm2niix_series.json',
                ),
              ]),
            none: () => result(2, []),
            fail: (message) => this.#answer({ type: 'error', message }),
            ended: false,
          };
          listings.push(this.#listing);
        }
        terminate() {
          if (this.#listing) this.#listing.ended = true;
        }
      },
    );
    return listings;
  }

  /** One file in each of `count` folders, named a, b, c… */
  const session = (count: number) =>
    Array.from({ length: count }, (_, n) => {
      const file = new File(['x'], 'i.dcm');
      const folder = String.fromCharCode(97 + n);
      Object.defineProperty(file, 'webkitRelativePath', { value: `session/${folder}/i.dcm` });
      return file;
    });
  const folders = (listings: Listing[]) => listings.map(({ folder }) => folder);
  const until = (listings: Listing[], count: number) =>
    vi.waitFor(() => expect(listings).toHaveLength(count));
  /** Lets every answer given reach what waits on it. */
  const settled = () => new Promise((resolve) => setImmediate(resolve));

  it('lists four folders at a time, and merges them in the folders’ order whichever ends first', async () => {
    const listings = dcm2niixWorkers();
    const files = session(6);
    const shares: number[] = [];
    const listed = listDicom(files, new AbortController().signal, (share) => shares.push(share));
    await until(listings, 4);
    expect(folders(listings)).toEqual(['a', 'b', 'c', 'd']);
    // The later folders answer first: a series they share is named by the first folder's listing.
    listings[3]!.series('shared', 'd');
    listings[2]!.series('c');
    listings[1]!.none();
    await settled();
    expect(shares).toEqual([]);
    listings[0]!.series('shared', 'a');
    await until(listings, 6);
    expect(listings.slice(0, 4).every(({ ended }) => ended)).toBe(true);
    expect(shares).toEqual([1 / 6, 2 / 6, 3 / 6, 4 / 6]);
    // Folder b ended before a, so f started before e.
    expect(folders(listings).slice(4)).toEqual(['f', 'e']);
    listings[5]!.series('shared');
    listings[4]!.none();
    const series = await listed;
    expect(shares).toEqual([1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1]);
    expect(series.map(({ id }) => id)).toEqual(['a', 'c', 'd', 'shared']);
    const shared = series.at(-1)!;
    expect(shared.images).toBe(3);
    // By path: files made in the same millisecond are equal to `toEqual`.
    expect(shared.files.map((file) => file.webkitRelativePath)).toEqual(
      ['a', 'd', 'e'].map((folder) => `session/${folder}/i.dcm`),
    );
  });

  it('fails with the first folder that fails, in the folders’ order, and ends the other listings', async () => {
    const listings = dcm2niixWorkers();
    const shares: number[] = [];
    const listed = listDicom(session(6), new AbortController().signal, (share) =>
      shares.push(share),
    );
    const failure = listed.catch((error: unknown) => error);
    await until(listings, 4);
    listings[2]!.fail('folder c');
    await settled();
    listings[1]!.fail('folder b');
    await settled();
    expect(shares).toEqual([]);
    listings[0]!.series('a');
    expect(await failure).toEqual(new Error('folder b'));
    // As one listing after another: the share of the folder before it is said, and no more.
    expect(shares).toEqual([1 / 6]);
    await settled();
    expect(listings.every(({ ended }) => ended)).toBe(true);
  });

  it('stops every listing as the reader cancels, and says no more', async () => {
    const listings = dcm2niixWorkers();
    const cancelled = new AbortController();
    const shares: number[] = [];
    const listed = listDicom(session(6), cancelled.signal, (share) => {
      shares.push(share);
      cancelled.abort();
    });
    const failure = listed.catch((error: unknown) => error);
    await until(listings, 4);
    listings[1]!.series('b');
    await settled();
    listings[0]!.series('a');
    expect(await failure).toBe(cancelled.signal.reason);
    expect(shares).toEqual([1 / 6]);
    await settled();
    expect(listings.every(({ ended }) => ended)).toBe(true);
    // The sixth took the second's place before the reader cancelled; the fifth waited for the first.
    expect(folders(listings)).toEqual(['a', 'b', 'c', 'd', 'f']);
  });
});
