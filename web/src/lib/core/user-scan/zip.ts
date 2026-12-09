// A ZIP archive of files held in memory: each entry deflated, with the CRC-32 of its bytes, then the
// central directory (PKWARE APPNOTE 4.3). Names are UTF-8; no entry or archive reaches 4 GB.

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
