import { AssetError } from '../assets/published-assets.ts';
import { UNSTATED } from '../coordinates/spaces.ts';
import { NEUROVAULT } from '../methods.ts';
import type { Statistic } from './display.ts';
import { entity } from './file-name.ts';
import { MapFileError } from './map-file-error.ts';
import { MAX_FILE_BYTES } from './nifti.ts';

/** What Planum reads of an image's API record. */
export interface NeuroVaultImage {
  name: string;
  /** The file's address, over HTTPS: the API gives it over HTTP, which a secure page may not ask for. */
  file: string;
  fileName: string;
  /** What NeuroVault says the values are; null leaves it to the file's header. */
  statistic: Statistic | null;
  /** The space NeuroVault states, or, for its generic MNI, the one the file's name gives; else `unstated`. */
  space: string;
}

interface ImageRecord {
  name: string;
  file: string | null;
  file_size: number | null;
  /** An atlas has none. */
  map_type?: string;
  target_template_image: string;
  not_mni: boolean | null;
}

/** The template's name at NeuroVault and in BIDS. */
const MNI_2009C = 'MNI152NLin2009cAsym';
/** NeuroVault's human templates; its others are a mouse's and a macaque's. */
const TEMPLATES: Readonly<Record<string, string>> = {
  GenericMNI: UNSTATED,
  [MNI_2009C]: 'mni152nlin2009casym',
};
const MAP_TYPES: Readonly<Record<string, Statistic>> = { 'Z map': 'z', 'T map': 't', 'F map': 'F' };

/** An image's number, given alone or in its page's or its identifiers.org address; null for anything else. */
export function imageNumber(text: string): number | null {
  const [, number] =
    /^(?:(?:https?:\/\/)?(?:www\.)?neurovault\.org\/images\/|(?:https?:\/\/)?identifiers\.org\/neurovault\.image:)?([1-9]\d{0,8})\/?$/.exec(
      text.trim(),
    ) ?? [];
  return number ? Number(number) : null;
}

/** A public image's record, refused with its reason where Overlay would draw it wrongly. */
export async function findImage(image: number, signal: AbortSignal): Promise<NeuroVaultImage> {
  let response: Response;
  try {
    response = await ask(`${NEUROVAULT}/api/images/${image}/?format=json`, signal);
  } catch (cause) {
    // NeuroVault's error answers carry no CORS header, so a browser cannot tell a missing or private
    // image from a lost connection: the reason names them all.
    throw signal.aborted ? cause : new MapFileError('noImage', [], { cause });
  }
  const record = (await response.json()) as ImageRecord;
  const space = TEMPLATES[record.target_template_image];
  if (!space) throw new MapFileError('otherTemplate', [record.target_template_image]);
  if (record.not_mni) throw new MapFileError('notMni');
  if (!record.map_type || record.map_type === 'parcellation') throw new MapFileError('labels');
  if (record.map_type.startsWith('P map')) throw new MapFileError('pValues');
  if (!record.file) throw new MapFileError('noVolume');
  if (record.file_size !== null && record.file_size > MAX_FILE_BYTES) {
    throw new MapFileError('fileSize', [record.file_size, MAX_FILE_BYTES]);
  }
  const file = new URL(record.file);
  file.protocol = 'https:';
  if (file.origin !== NEUROVAULT) {
    throw new Error(`NeuroVault image ${image} is stored elsewhere, at ${file.origin}.`);
  }
  const fileName = decodeURIComponent(file.pathname.split('/').at(-1)!);
  return {
    name: record.name,
    file: file.href,
    fileName,
    statistic: MAP_TYPES[record.map_type] ?? null,
    space: entity(fileName, 'space') === MNI_2009C ? TEMPLATES[MNI_2009C]! : space,
  };
}

/** The image's NIfTI file under its own name, read from here on as one the reader chose. */
export async function downloadImage(
  { file, fileName }: Pick<NeuroVaultImage, 'file' | 'fileName'>,
  signal: AbortSignal,
): Promise<File> {
  let response: Response;
  try {
    response = await ask(file, signal);
  } catch (cause) {
    // A missing file is refused without a CORS header and rejects as a lost connection does. An
    // opaque request resolves whatever the status, so it tells the two apart.
    const answers = await fetch(file, { method: 'HEAD', mode: 'no-cors', signal }).then(
      () => true,
      () => false,
    );
    if (signal.aborted) throw cause;
    throw answers ? new MapFileError('noFile', [], { cause }) : lost(file, cause);
  }
  try {
    return new File([await response.blob()], fileName);
  } catch (cause) {
    throw signal.aborted ? cause : lost(file, cause);
  }
}

const lost = (file: string, cause: unknown) =>
  new AssetError('asset-fetch', `Could not download ${file}`, { cause });

async function ask(url: string, signal: AbortSignal): Promise<Response> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return response;
}
