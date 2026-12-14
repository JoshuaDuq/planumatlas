import { inflateRawSync } from 'node:zlib';

export interface ZipRecord {
  name: string;
  /** The entry's bytes, inflated. */
  bytes: Uint8Array;
  crc: number;
  flags: number;
  method: number;
  time: number;
  date: number;
}

/** An archive's entries, read from its central directory as an unzip program reads them. */
export function readZip(archive: Uint8Array): ZipRecord[] {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const end = archive.length - 22;
  if (view.getUint32(end, true) !== 0x06054b50) throw new Error('No end of central directory');
  const count = view.getUint16(end + 10, true);
  if (end !== view.getUint32(end + 16, true) + view.getUint32(end + 12, true))
    throw new Error('The central directory does not end the archive');
  let at = view.getUint32(end + 16, true);
  return Array.from({ length: count }, () => {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('No directory record');
    const [packed, size, nameLength] = [
      view.getUint32(at + 20, true),
      view.getUint32(at + 24, true),
      view.getUint16(at + 28, true),
    ];
    const name = new TextDecoder().decode(archive.subarray(at + 46, at + 46 + nameLength));
    const local = view.getUint32(at + 42, true);
    if (view.getUint32(local, true) !== 0x04034b50) throw new Error('No local header');
    // The local header repeats the directory's fields from the version needed to the name's length.
    const repeated = (from: number) => [...archive.subarray(from, from + 24)].join();
    if (repeated(local + 4) !== repeated(at + 6)) throw new Error('The two headers differ');
    const data = local + 30 + nameLength + view.getUint16(local + 28, true);
    const bytes = new Uint8Array(inflateRawSync(archive.subarray(data, data + packed)));
    if (bytes.length !== size) throw new Error(`${name} inflates to another size`);
    const record = {
      name,
      bytes,
      crc: view.getUint32(at + 16, true),
      flags: view.getUint16(at + 8, true),
      method: view.getUint16(at + 10, true),
      time: view.getUint16(at + 12, true),
      date: view.getUint16(at + 14, true),
    };
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    return record;
  });
}
