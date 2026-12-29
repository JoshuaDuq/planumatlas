import { afterEach, expect, test, vi } from 'vitest';
import { UNSTATED } from '../coordinates/spaces.ts';
import { MAX_FILE_BYTES } from './nifti.ts';
import { downloadImage, findImage, imageNumber } from './neurovault.ts';

/** The fields Planum reads of an API record, as neurovault.org answered for image 3155's kind. */
const record = {
  id: 3155,
  name: 'motor: left hand',
  file: 'http://neurovault.org/media/images/457/tfMRI_MOTOR_LH.nii.gz',
  file_size: 200,
  map_type: 'Z map',
  target_template_image: 'GenericMNI',
  not_mni: false,
};
const answer = (body: unknown, status = 200) =>
  vi.fn(async (_url: string | URL, _options?: RequestInit) =>
    body instanceof Uint8Array
      ? new Response(body as Uint8Array<ArrayBuffer>, { status })
      : new Response(JSON.stringify(body), { status }),
  );
const signal = new AbortController().signal;
const found = {
  name: 'a',
  file: 'https://neurovault.org/media/images/457/left%20hand.nii.gz',
  fileName: 'left hand.nii.gz',
  statistic: null,
  space: UNSTATED,
};

afterEach(() => vi.unstubAllGlobals());

test('NVLT-1 · an image is named by its number or by the address of its page', () => {
  for (const text of [
    '10426',
    ' 10426 ',
    'https://neurovault.org/images/10426/',
    'http://www.neurovault.org/images/10426',
    'neurovault.org/images/10426/',
    'https://identifiers.org/neurovault.image:10426',
  ]) {
    expect(imageNumber(text), text).toBe(10426);
  }
  for (const text of [
    '',
    '0',
    '-3',
    '3.1',
    'https://neurovault.org/collections/658/',
    'https://neurovault.org.example.com/images/10426/',
    'https://example.com/?u=neurovault.org/images/10426/',
  ]) {
    expect(imageNumber(text), text).toBeNull();
  }
});

test('NVLT-2 · a record gives the name, statistic and template, and a file asked for over HTTPS', async () => {
  const fetched = answer(record);
  vi.stubGlobal('fetch', fetched);
  expect(await findImage(3155, signal)).toEqual({
    name: 'motor: left hand',
    file: 'https://neurovault.org/media/images/457/tfMRI_MOTOR_LH.nii.gz',
    fileName: 'tfMRI_MOTOR_LH.nii.gz',
    statistic: 'z',
    space: UNSTATED,
  });
  expect(String(fetched.mock.calls[0]![0])).toBe(
    'https://neurovault.org/api/images/3155/?format=json',
  );

  vi.stubGlobal(
    'fetch',
    answer({
      ...record,
      map_type: 'univariate-beta map',
      target_template_image: 'MNI152NLin2009cAsym',
    }),
  );
  expect(await findImage(3155, signal)).toMatchObject({
    statistic: null,
    space: 'mni152nlin2009casym',
  });
});

test('NVLT-3 · an image Overlay cannot draw truthfully is refused with its reason, before its file is asked for', async () => {
  const refused = async (change: object) => {
    const fetched = answer({ ...record, ...change });
    vi.stubGlobal('fetch', fetched);
    const error = await findImage(3155, signal).then(
      () => null,
      (reason: { code: string; params: unknown[] }) => [reason.code, reason.params],
    );
    expect(fetched).toHaveBeenCalledOnce();
    return error;
  };
  expect(await refused({ target_template_image: 'NMT' })).toEqual(['otherTemplate', ['NMT']]);
  expect(await refused({ not_mni: true })).toEqual(['notMni', []]);
  expect(await refused({ map_type: 'parcellation' })).toEqual(['labels', []]);
  // An atlas's record names no map type (AAL2, image 14255).
  expect(await refused({ map_type: undefined })).toEqual(['labels', []]);
  expect(await refused({ map_type: 'P map (given null hypothesis)' })).toEqual(['pValues', []]);
  expect(await refused({ file: null })).toEqual(['noVolume', []]);
  expect(await refused({ file_size: MAX_FILE_BYTES + 1 })).toEqual([
    'fileSize',
    [MAX_FILE_BYTES + 1, MAX_FILE_BYTES],
  ]);
});

test('NVLT-26 · a generic MNI image is in the space its file’s name gives, where Planum publishes it', async () => {
  const spaceOf = async (name: string, template: string) => {
    const file = `http://neurovault.org/media/images/457/${name}`;
    vi.stubGlobal('fetch', answer({ ...record, file, target_template_image: template }));
    return (await findImage(3155, signal)).space;
  };
  const named = (space: string) => `task-rest_space-${space}_stat-z_statmap.nii.gz`;
  expect(await spaceOf(named('MNI152NLin2009cAsym'), 'GenericMNI')).toBe('mni152nlin2009casym');
  // Another space is never taken for one that is published: the image stays unstated.
  for (const space of ['MNI152NLin6Asym', 'MNI152NLin2009aAsym', 'IXI549Space', 'T1w']) {
    expect(await spaceOf(named(space), 'GenericMNI'), space).toBe(UNSTATED);
  }
  // The uploader's own statement outweighs the name.
  expect(await spaceOf(named('MNI152NLin6Asym'), 'MNI152NLin2009cAsym')).toBe(
    'mni152nlin2009casym',
  );
});

test('NVLT-4 · a record that does not come is one reason, since a browser cannot say why', async () => {
  // A missing image and a busy server answer without a CORS header, which a browser rejects as it does
  // a lost connection.
  const blocked = vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')));
  for (const fails of [blocked, answer({ detail: 'Not found.' }, 404), answer({}, 503)]) {
    vi.stubGlobal('fetch', fails);
    await expect(findImage(3155, signal)).rejects.toMatchObject({ code: 'noImage' });
  }
});

test('NVLT-25 · a file NeuroVault refuses is told from a lost connection', async () => {
  const code = () =>
    downloadImage(found, signal).then(
      () => null,
      (error: { code: string }) => error.code,
    );
  const rejects = () => Promise.reject(new TypeError('Failed to fetch'));
  // Chromium and WebKit on a 404 without a CORS header: the file's request rejects, an opaque one resolves.
  const refused = vi.fn(async (_url: string, options?: RequestInit) =>
    options?.mode === 'no-cors' ? new Response() : rejects(),
  );
  vi.stubGlobal('fetch', refused);
  expect(await code()).toBe('noFile');
  expect(refused.mock.calls.map(([url]) => url)).toEqual([found.file, found.file]);

  vi.stubGlobal('fetch', vi.fn(rejects));
  expect(await code()).toBe('asset-fetch');

  // A connection lost part way through the file, and then back.
  const cut = new ReadableStream({ start: (stream) => stream.error(new TypeError('network')) });
  vi.stubGlobal('fetch', async () => new Response(cut));
  expect(await code()).toBe('asset-fetch');
});

test('NVLT-5 · a file elsewhere than neurovault.org is never asked for', async () => {
  vi.stubGlobal('fetch', answer({ ...record, file: 'https://example.com/map.nii.gz' }));
  await expect(findImage(3155, signal)).rejects.toThrow(/example\.com/);
});

test('NVLT-6 · the file keeps its own name, and a read given up is not a failed download', async () => {
  vi.stubGlobal('fetch', answer(new Uint8Array([1, 2, 3])));
  const file = await downloadImage(found, signal);
  expect([file.name, file.size]).toEqual(['left hand.nii.gz', 3]);

  const given = new AbortController();
  given.abort();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, options: RequestInit) => options.signal!.throwIfAborted()),
  );
  await expect(downloadImage(found, given.signal)).rejects.toMatchObject({ name: 'AbortError' });
});
