import { crc32 as zlibCrc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { crc32, zip } from './zip.ts';
import { readZip } from './zip-test-support.ts';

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
});
