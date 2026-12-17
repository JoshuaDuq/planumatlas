import { expect, test, vi } from 'vitest';
import { writeSeries, type SeriesVolume } from './dicom-test-support.ts';
import { convertDicom, imageSeries, listDicom, MOST_FOLDERS } from './dicom.ts';
import { ScanError } from './scan-error.ts';

// Voxels of 1 × 1.5 × 2 mm, the first axis running to the left: a different value in each.
function volume(number: number, description: string, shape: SeriesVolume['shape']): SeriesVolume {
  const voxels = Uint16Array.from({ length: shape[0] * shape[1] * shape[2] }, (_, at) => 7 + at);
  return {
    shape,
    toRas: [-1, 0, 0, 40, 0, 1.5, 0, -30, 0, 0, 2, 12],
    voxels,
    number,
    description,
  };
}
const files = (series: SeriesVolume, folder: string) =>
  writeSeries(series).map(({ name, bytes }) => {
    const file = new File([bytes], name);
    // As a folder chosen in the browser gives each file's path.
    Object.defineProperty(file, 'webkitRelativePath', { value: `session/${folder}/${name}` });
    return file;
  });
const T1 = volume(5, 't1_mprage_sag', [8, 6, 5]);
const LOCALIZER = volume(1, 'localizer', [4, 4, 3]);
const never = new AbortController().signal;

test('lists a folder’s series and converts the chosen one to a volume with the scanner’s placement', async () => {
  // Both series hold a file of each name, as scanner exports do.
  const [localizer, t1] = [files(LOCALIZER, 'a'), files(T1, 'b')];
  const session = [...t1, ...localizer];
  const shares: number[] = [];
  const listed = await listDicom(session, never, (share) => shares.push(share));
  expect(listed).toMatchObject([
    { number: 1, description: 'localizer', images: 3, rows: 4, columns: 4, t1w: false },
    { number: 5, description: 't1_mprage_sag', images: 5, rows: 6, columns: 8, t1w: false },
  ]);
  // In series order, each converted from its own folder; the share read counts each folder's files.
  expect(listed.map(({ files }) => files)).toEqual([localizer, t1]);
  expect(shares).toEqual([5 / 8, 1]);

  const image = await convertDicom(listed[1]!, never);
  expect(image.name).toBe('5_t1_mprage_sag.nii');
  const view = new DataView(await image.arrayBuffer());
  const dims = [42, 44, 46].map((at) => view.getInt16(at, true));
  expect([...dims].sort()).toEqual([5, 6, 8]);
  const row = (at: number) => [0, 4, 8, 12].map((step) => view.getFloat32(at + step, true));
  const toRas = [row(280), row(296), row(312)];
  const data = view.getFloat32(108, true);
  // Every voxel lies where the series placed it, whatever order the converter stores them in.
  const [nx, ny] = T1.shape;
  let read = 0;
  for (let k = 0; k < dims[2]!; k++)
    for (let j = 0; j < dims[1]!; j++)
      for (let i = 0; i < dims[0]!; i++) {
        const [r, a, s] = toRas.map((m) => m[0]! * i + m[1]! * j + m[2]! * k + m[3]!);
        const source = [(40 - r!) / 1, (a! + 30) / 1.5, (s! - 12) / 2].map(Math.round);
        const value = view.getUint16(data + 2 * (i + dims[0]! * (j + dims[1]! * k)), true);
        expect(value).toBe(T1.voxels[source[0]! + nx * (source[1]! + ny * source[2]!)]);
        read++;
      }
  expect(read).toBe(T1.voxels.length);
});

test('a series spread over folders is one series, converted from all of them', async () => {
  const slices = files(T1, 'b');
  const spread = slices.map((file, at) => {
    const moved = new File([file], file.name);
    Object.defineProperty(moved, 'webkitRelativePath', {
      value: `session/${at < 2 ? 'first' : 'rest'}/${file.name}`,
    });
    return moved;
  });
  const listed = await listDicom([...files(LOCALIZER, 'a'), ...spread], never, () => {});
  expect(listed.map(({ number, images, files }) => [number, images, files.length])).toEqual([
    [1, 3, 3],
    [5, 5, 5],
  ]);
  const image = await convertDicom(listed[1]!, never);
  const view = new DataView(await image.arrayBuffer());
  expect([42, 44, 46].map((at) => view.getInt16(at, true)).sort()).toEqual([5, 6, 8]);
});

test('a series of two image sizes in one folder is one series, holding each file once', async () => {
  // One series number and UID: dcm2niix lists each size under the same id.
  const named = (series: SeriesVolume, prefix: string) =>
    files(series, 'a').map((file) => {
      const renamed = new File([file], prefix + file.name);
      Object.defineProperty(renamed, 'webkitRelativePath', { value: `session/a/${renamed.name}` });
      return renamed;
    });
  const folder = [...named(T1, 'large'), ...named(volume(5, 't1_mprage_sag', [4, 4, 3]), 'small')];
  const [listed, ...rest] = await listDicom(folder, never, () => {});
  expect(rest).toEqual([]);
  expect(listed!.images).toBe(8);
  expect(listed!.files).toEqual(folder);
});

test('a tree of more folders than dcm2niix is started for is listed as one', async () => {
  const deep = volume(7, 'one_slice_a_folder', [4, 4, MOST_FOLDERS + 1]);
  const tree = writeSeries(deep).map(({ name, bytes }, at) => {
    const file = new File([bytes], name);
    Object.defineProperty(file, 'webkitRelativePath', { value: `session/${at}/${name}` });
    return file;
  });
  const read: number[] = [];
  const [listed] = await listDicom(tree, never, (share) => read.push(share));
  expect(read).toEqual([1]);
  expect([listed!.images, listed!.files.length]).toEqual([MOST_FOLDERS + 1, MOST_FOLDERS + 1]);
  // One folder fewer is listed folder by folder.
  const fewer: number[] = [];
  await listDicom(tree.slice(1), never, (share) => fewer.push(share));
  expect(fewer).toHaveLength(MOST_FOLDERS);
});

test('keeps the image series of a listing, and marks the one dcm2niix takes for a T1', () => {
  // A scanner session as dcm2niix 1.4.20261029 lists it: the fields a Siemens MPRAGE, a field map
  // and a physiology log gave.
  const listed = (number: number, guess: [string, string] | undefined, size = 64) => ({
    CRC: `crc${number}`,
    SeriesNumber: number,
    SeriesDescription: guess ? `series ${number}` : '',
    ProtocolName: `protocol ${number}`,
    Modality: 'MR',
    Manufacturer: 'Siemens',
    ImageType: 'ORIGINAL_PRIMARY_M_ND',
    Files: 3,
    Rows: size,
    Columns: size + 2,
    ...(guess && { BidsGuess: guess }),
  });
  const series = imageSeries([
    listed(12, ['fmap', '_acq-fm2_magnitude2']),
    listed(99, ['func', '_task-rest_physio'], 1),
    listed(13, ['anat', '_acq-spc_T2w']),
    listed(11, ['anat', '_acq-tfl3p2_run-11_T1w']),
    listed(3, undefined),
  ]);
  expect(series.map(({ id, description, t1w }) => [id, description, t1w])).toEqual([
    ['crc12', 'series 12', false],
    ['crc13', 'series 13', false],
    ['crc11', 'series 11', true],
    ['crc3', 'protocol 3', false],
  ]);
  expect(series[2]).toMatchObject({ number: 11, images: 3, rows: 64, columns: 66 });
});

test('says that files hold no DICOM image', async () => {
  const text = [new File(['not an image'], 'notes.txt'), new File(['{}'], 'scan.json')];
  const failure = await listDicom(text, never, () => {}).catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(ScanError);
  expect((failure as ScanError).code).toBe('dicomNone');
});

test('says that DICOM files of a transfer syntax dcm2niix does not decode could not be converted', async () => {
  // Deflated explicit VR little endian: DICOM, which dcm2niix lists as no valid file.
  const deflated = files({ ...T1, transferSyntax: '1.2.840.10008.1.2.1.99' }, 'b');
  const failure = await listDicom(deflated, never, () => {}).catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(ScanError);
  expect((failure as ScanError).code).toBe('dicom');
});

test('says the scan’s code where dcm2niix’s worker could not be fetched', async () => {
  const BrowserWorker = Worker;
  vi.stubGlobal(
    'Worker',
    class extends BrowserWorker {
      constructor(_: URL, options: WorkerOptions) {
        super('/assets/gone-worker-0000.js', options);
      }
    },
  );
  const failure = await listDicom(files(T1, 'b'), never, () => {}).catch((error: unknown) => error);
  vi.unstubAllGlobals();
  expect(failure).toBeInstanceOf(ScanError);
  expect((failure as ScanError).code).toBe('chunk');
});

test('stops when the reader cancels', async () => {
  const cancelled = new AbortController();
  const listing = listDicom(files(T1, 'b'), cancelled.signal, () => {});
  cancelled.abort();
  await expect(listing).rejects.toMatchObject({ name: 'AbortError' });
});
