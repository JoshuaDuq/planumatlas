// A ZIP archive of files held in memory: each entry deflated, with the CRC-32 of its bytes, then the
// central directory (PKWARE APPNOTE 4.3). Names are UTF-8; no entry or archive reaches 4 GB.
// An archive is read back from its central directory, as unzip programs read one.
import { ScanError } from './scan-error.ts';

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  /** The entry's path in the archive, with forward slashes. */
  name: string;
  bytes: Uint8Array;
}

const STORED = 0;
const DEFLATE = 8;
const VERSION = 20;
// General-purpose bit 11: the name is UTF-8.
const UTF8_NAME = 0x0800;

/** The archive of `entries` in order, each stamped with the local time `at`. */
export async function zip(entries: readonly ZipEntry[], at: Date): Promise<Uint8Array> {
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1);
  const date = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  const packed = await Promise.all(
    entries.map(async ({ name, bytes }) => ({
      name: new TextEncoder().encode(name),
      crc: crc32(bytes),
      size: bytes.length,
      data: new Uint8Array(
        await new Response(
          new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw')),
        ).arrayBuffer(),
      ),
    })),
  );
  const local = packed.reduce((sum, { name, data }) => sum + 30 + name.length + data.length, 0);
  const directory = packed.reduce((sum, { name }) => sum + 46 + name.length, 0);
  const out = new Uint8Array(local + directory + 22);
  const view = new DataView(out.buffer);
  // The fields a local header and its directory record share, from the version needed on.
  const shared = (to: number, { name, crc, size, data }: (typeof packed)[number]) => {
    view.setUint16(to, VERSION, true);
    view.setUint16(to + 2, UTF8_NAME, true);
    view.setUint16(to + 4, DEFLATE, true);
    view.setUint16(to + 6, time, true);
    view.setUint16(to + 8, date, true);
    view.setUint32(to + 10, crc, true);
    view.setUint32(to + 14, data.length, true);
    view.setUint32(to + 18, size, true);
    view.setUint16(to + 22, name.length, true);
  };
  let offset = 0;
  let record = local;
  for (const entry of packed) {
    view.setUint32(record, 0x02014b50, true);
    view.setUint16(record + 4, VERSION, true);
    shared(record + 6, entry);
    view.setUint32(record + 42, offset, true);
    out.set(entry.name, record + 46);
    record += 46 + entry.name.length;

    view.setUint32(offset, 0x04034b50, true);
    shared(offset + 4, entry);
    out.set(entry.name, offset + 30);
    out.set(entry.data, offset + 30 + entry.name.length);
    offset += 30 + entry.name.length + entry.data.length;
  }
  view.setUint32(record, 0x06054b50, true);
  view.setUint16(record + 8, packed.length, true);
  view.setUint16(record + 10, packed.length, true);
  view.setUint32(record + 12, directory, true);
  view.setUint32(record + 16, local, true);
  return out;
}

const LOCAL = 0x04034b50;
const DIRECTORY = 0x02014b50;
const END = 0x06054b50;
const END_BYTES = 22;
// What may follow the end record: the archive's comment.
const COMMENT_BYTES = 0xffff;
// ZIP64's locator, which lies just before the end record of an archive of 4 GB or more.
const ZIP64_LOCATOR = 0x07064b50;
const ZIP64_LOCATOR_BYTES = 20;
// A field ZIP64 moved to its own record.
const ZIP64_FIELD = 0xffffffff;
const ENCRYPTED = 0x0001;
// The files are held in memory: an archive that states 2 GiB of them or more is refused.
const UNPACKED_BYTES = 2 ** 31;

/**
 * Every file of a ZIP archive, with its path in it; a folder's own entry is left out. An entry is
 * stored or deflated, as this module and unzip programs write it, and must match its size and CRC-32.
 * An archive that is split, ZIP64, encrypted, compressed another way or damaged, or whose files
 * together reach 2 GiB, is refused (`zip`); no entry is inflated past the size it states.
 */
export async function unzip(archive: Uint8Array): Promise<ZipEntry[]> {
  const refuse = (cause?: unknown): never => {
    throw new ScanError('zip', cause === undefined ? undefined : { cause });
  };
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const within = (at: number, length: number) => {
    if (at < 0 || at + length > archive.length) refuse();
    return at;
  };
  const u16 = (at: number) => view.getUint16(within(at, 2), true);
  const u32 = (at: number) => view.getUint32(within(at, 4), true);
  const bytes = (at: number, length: number) => archive.subarray(within(at, length), at + length);

  let end = archive.length - END_BYTES;
  const first = Math.max(0, end - COMMENT_BYTES);
  // The end record's comment runs to the archive's end: a comment may hold the signature too.
  const ends = (at: number) =>
    view.getUint32(at, true) === END &&
    at + END_BYTES + view.getUint16(at + 20, true) === archive.length;
  while (end >= first && !ends(end)) end--;
  if (end < first) refuse();
  if (end >= ZIP64_LOCATOR_BYTES && u32(end - ZIP64_LOCATOR_BYTES) === ZIP64_LOCATOR) refuse();
  const [disk, directoryDisk, onDisk, count, size, offset] = [
    u16(end + 4),
    u16(end + 6),
    u16(end + 8),
    u16(end + 10),
    u32(end + 12),
    u32(end + 16),
  ];
  if (disk || directoryDisk || onDisk !== count || offset + size > end) refuse();

  const files: { name: string; method: number; crc: number; length: number; data: Uint8Array }[] =
    [];
  let at = offset;
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (u32(at) !== DIRECTORY) refuse();
    const [flags, method, crc, packed, length, nameLength, local] = [
      u16(at + 8),
      u16(at + 10),
      u32(at + 16),
      u32(at + 20),
      u32(at + 24),
      u16(at + 28),
      u32(at + 42),
    ];
    const name = new TextDecoder().decode(bytes(at + 46, nameLength));
    at += 46 + nameLength + u16(at + 30) + u16(at + 32);
    if (name.endsWith('/')) continue;
    if (
      flags & ENCRYPTED ||
      (method !== STORED && method !== DEFLATE) ||
      [packed, length, local].includes(ZIP64_FIELD) ||
      u32(local) !== LOCAL
    )
      refuse();
    total += length;
    // The local header's name and extra field may differ in length from the directory's.
    const data = bytes(local + 30 + u16(local + 26) + u16(local + 28), packed);
    files.push({ name, method, crc, length, data });
  }
  if (total >= UNPACKED_BYTES) refuse();

  const inflated = async (data: Uint8Array, length: number) => {
    const reader = new Blob([data as BlobPart])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'))
      .getReader();
    // Written in place: the sizes stated are bounded together, and no entry is held twice.
    const out = new Uint8Array(length);
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read().catch(refuse);
      if (done) break;
      if (size + value.length > length) {
        await reader.cancel().catch(refuse);
        refuse();
      }
      out.set(value, size);
      size += value.length;
    }
    return size === length ? out : refuse();
  };
  const entries: ZipEntry[] = [];
  for (const { name, method, crc, length, data } of files) {
    const content = method === STORED ? data.slice() : await inflated(data, length);
    if (content.length !== length || crc32(content) !== crc) refuse();
    entries.push({ name, bytes: content });
  }
  return entries;
}
