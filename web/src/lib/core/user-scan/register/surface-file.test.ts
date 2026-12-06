import { describe, expect, it } from 'vitest';
import { readSurfaceVertices, writeSurface } from './surface-file.ts';

// One vertex (1, 2, -3) and one face (0, 0, 0), big-endian after a blank-line-ended creation line.
const COUNTS = [0, 0, 0, 1, 0, 0, 0, 1];
const VERTEX = [0x3f, 0x80, 0, 0, 0x40, 0, 0, 0, 0xc0, 0x40, 0, 0];
const FACE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

describe('FreeSurfer surface files', () => {
  it('writes the magic number, a creation line, then big-endian counts, vertices and faces', () => {
    const bytes = writeSurface(Float32Array.of(1, 2, -3), Uint32Array.of(0, 0, 0));
    expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xff, 0xfe]);
    const text = new TextDecoder().decode(bytes.subarray(3, bytes.length - 32));
    expect(text).toMatch(/^created by [^\n]+\n\n$/);
    expect([...bytes.subarray(-32)]).toEqual([...COUNTS, ...VERTEX, ...FACE]);
  });

  it('reads the vertices after any creation line', () => {
    const header = [0xff, 0xff, 0xfe, ...new TextEncoder().encode('created by someone else\n\n')];
    const bytes = Uint8Array.from([...header, ...COUNTS, ...VERTEX, ...FACE, 1, 2, 3]);
    expect([...readSurfaceVertices(bytes)]).toEqual([1, 2, -3]);
    expect(() => readSurfaceVertices(bytes.subarray(1))).toThrow('Not a FreeSurfer');
  });
});
