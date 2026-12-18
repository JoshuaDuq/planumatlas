import { crc32 as zlibCrc32, deflateRawSync } from 'node:zlib';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { crc32, unzip, zip } from './zip.ts';
import { readZip } from './zip-test-support.ts';

interface Foreign {
  name: string;
  bytes: Uint8Array;
  method?: number;
  flags?: number;
  /** Bytes of extra field in the local header, which the directory record does not repeat. */
  extra?: number;
  crc?: number;
  /** The size the headers state, where it is not the bytes'. */
  size?: number;
}

const concat = (parts: readonly Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  parts.reduce((at, part) => (out.set(part, at), at + part.length), 0);
  return out;
};

/** An archive as other programs write one, field by field (APPNOTE 4.3), its comment after it. */
function foreignZip(entries: readonly Foreign[], comment = ''): Uint8Array {
  const locals: Uint8Array[] = [];
  const records: Uint8Array[] = [];
  let offset = 0;
  for (const { name, bytes, method = 8, flags = 0, extra = 0, crc, size } of entries) {
    const encoded = new TextEncoder().encode(name);
    // Any method but storing deflates here, so that only the method's number differs.
    const data = method === 0 ? bytes : new Uint8Array(deflateRawSync(bytes));
    // The fields both headers hold, from the version needed to the name's length.
    const shared = (view: DataView, at: number) => {
      view.setUint16(at, 20, true);
      view.setUint16(at + 2, flags, true);
      view.setUint16(at + 4, method, true);
      view.setUint32(at + 10, crc ?? zlibCrc32(bytes), true);
      view.setUint32(at + 14, data.length, true);
      view.setUint32(at + 18, size ?? bytes.length, true);
      view.setUint16(at + 22, encoded.length, true);
    };
    const local = new Uint8Array(30 + encoded.length + extra + data.length);
    const head = new DataView(local.buffer);
    head.setUint32(0, 0x04034b50, true);
    shared(head, 4);
    head.setUint16(28, extra, true);
    local.set(encoded, 30);
    local.set(data, 30 + encoded.length + extra);
    const record = new Uint8Array(46 + encoded.length);
    const view = new DataView(record.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(4, 20, true);
    shared(view, 6);
    view.setUint32(42, offset, true);
    record.set(encoded, 46);
    locals.push(local);
    records.push(record);
    offset += local.length;
  }
  const text = new TextEncoder().encode(comment);
  const end = new Uint8Array(22 + text.length);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, entries.length, true);
  view.setUint16(10, entries.length, true);
  view.setUint32(
    12,
    records.reduce((sum, record) => sum + record.length, 0),
    true,
  );
  view.setUint32(16, offset, true);
  view.setUint16(20, text.length, true);
  end.set(text, 22);
  return concat([...locals, ...records, end]);
}

describe('ZIP archives', () => {
  it('computes the CRC-32 of the format', () => {
    // The check value of CRC-32/ISO-HDLC.
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  it('holds each entry deflated under its UTF-8 name, with its CRC-32 and the time given', async () => {
    const text = new TextEncoder().encode('surface RAS\n'.repeat(400));
    const values = Uint8Array.from({ length: 70_000 }, (_, n) => (n * 2654435761) >>> 24);
    const entries = [
      { name: 'café-planum/README.txt', bytes: text },
      { name: 'café-planum/surf/lh.pial', bytes: values },
      { name: 'café-planum/empty', bytes: new Uint8Array(0) },
    ];
    const archive = await zip(entries, new Date(2026, 11, 8, 13, 45, 58));
    const read = readZip(archive);
    expect(read.map(({ name }) => name)).toEqual(entries.map(({ name }) => name));
    read.forEach(({ bytes, crc, flags, method, time, date }, n) => {
      expect(bytes).toEqual(entries[n]!.bytes);
      expect(crc).toBe(zlibCrc32(entries[n]!.bytes));
      // Deflate, a UTF-8 name, and MS-DOS's date and two-second time.
      expect([method, flags]).toEqual([8, 0x0800]);
      expect([date >> 9, (date >> 5) & 15, date & 31]).toEqual([2026 - 1980, 12, 8]);
      expect([time >> 11, (time >> 5) & 63, (time & 31) * 2]).toEqual([13, 45, 58]);
    });
    // The repeated text deflates; the archive is no copy of its entries.
    expect(archive.length).toBeLessThan(text.length + values.length);
  });

  it('reads back what it writes', async () => {
    const entries = [
      { name: 'bert-planum/README.txt', bytes: new TextEncoder().encode('Planum\n'.repeat(90)) },
      { name: 'bert-planum/surf/lh.white', bytes: Uint8Array.from({ length: 5000 }, (_, n) => n) },
      { name: 'bert-planum/empty', bytes: new Uint8Array(0) },
    ];
    expect(await unzip(await zip(entries, new Date(2026, 11, 9)))).toEqual(entries);
  });

  it('reads what another program wrote: stored and deflated entries, extra fields, folders and a comment', async () => {
    const text = new TextEncoder().encode('lh.white\n'.repeat(300));
    const values = Uint8Array.from({ length: 3000 }, (_, n) => (n * 2654435761) >>> 24);
    const archive = foreignZip(
      [
        { name: 'bert-planum/', bytes: new Uint8Array(0), method: 0 },
        { name: 'bert-planum/README.txt', bytes: text, extra: 28 },
        { name: 'bert-planum/surf/lh.white', bytes: values, method: 0, extra: 9 },
      ],
      // A comment that holds the end record's signature, more than a record's length from the end.
      'saved by another program PK\x05\x06 and then by this one, in December',
    );
    expect(await unzip(archive)).toEqual([
      { name: 'bert-planum/README.txt', bytes: text },
      { name: 'bert-planum/surf/lh.white', bytes: values },
    ]);
  });

  it('refuses an archive it cannot read: encrypted, compressed another way, damaged, split or ZIP64', async () => {
    const bytes = new TextEncoder().encode('surface RAS\n'.repeat(50));
    const entry = { name: 'scan/README.txt', bytes };
    const valid = foreignZip([entry]);
    const end = valid.length - 22;
    const edited = (at: number, value: number) => {
      const copy = valid.slice();
      new DataView(copy.buffer).setUint16(at, value, true);
      return copy;
    };
    const locator = new Uint8Array(20);
    new DataView(locator.buffer).setUint32(0, 0x07064b50, true);
    const cases = {
      encrypted: foreignZip([{ ...entry, flags: 1 }]),
      bzip2: foreignZip([{ ...entry, method: 12 }]),
      'wrong CRC-32': foreignZip([{ ...entry, crc: 1234 }]),
      'damaged data': ((copy) => (copy.fill(0xff, 40, 60), copy))(valid.slice()),
      truncated: valid.subarray(0, valid.length - 30),
      split: edited(end + 4, 1),
      zip64: concat([valid.subarray(0, end), locator, valid.subarray(end)]),
      'no archive': new TextEncoder().encode('not a ZIP archive at all'),
    };
    expect(await unzip(valid)).toEqual([entry]);
    for (const [name, archive] of Object.entries(cases)) {
      await expect(unzip(archive), name).rejects.toMatchObject({ name: 'ScanError', code: 'zip' });
    }
  });

  it('inflates no entry past the size it states, and none where the files reach 2 GiB', async () => {
    // The bytes each inflater gives out.
    let inflated = 0;
    const Native = DecompressionStream;
    vi.stubGlobal(
      'DecompressionStream',
      class {
        readonly readable: ReadableStream<Uint8Array>;
        readonly writable: WritableStream<BufferSource>;
        constructor(format: CompressionFormat) {
          const native = new Native(format);
          this.writable = native.writable;
          this.readable = native.readable.pipeThrough(
            new TransformStream({
              transform(chunk: Uint8Array, out) {
                inflated += chunk.length;
                out.enqueue(chunk);
              },
            }),
          );
        }
      },
    );
    onTestFinished(() => void vi.unstubAllGlobals());
    // 64 MiB of zeros deflate to 64 KB: a bomb that states 1 KB.
    const zeros = new Uint8Array(64 * 2 ** 20);
    const bomb = foreignZip([{ name: 'bomb', bytes: zeros, size: 1024 }]);
    await expect(unzip(bomb)).rejects.toMatchObject({ name: 'ScanError', code: 'zip' });
    expect(inflated).toBeLessThan(8 * 2 ** 20);
    inflated = 0;
    const half = { bytes: new Uint8Array(16), size: 2 ** 30 };
    const large = foreignZip([
      { name: 'a', ...half },
      { name: 'b', ...half },
    ]);
    await expect(unzip(large)).rejects.toMatchObject({ name: 'ScanError', code: 'zip' });
    expect(inflated).toBe(0);
  });
});
