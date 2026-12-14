import { describe, expect, it } from 'vitest';
import { readSurface, writeSurface } from './surface-file.ts';

// One vertex (1, 2, -3) and one face (0, 0, 0), big-endian after a blank-line-ended creation line.
const COUNTS = [0, 0, 0, 1, 0, 0, 0, 1];
const VERTEX = [0x3f, 0x80, 0, 0, 0x40, 0, 0, 0, 0xc0, 0x40, 0, 0];
const FACE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
// Two more vertices and a face (0, 2, 1), whose order a reader must keep.
const THREE = [0, 0, 0, 3, 0, 0, 0, 1];
const WOUND = [0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 1];

describe('FreeSurfer surface files', () => {
  it('refuses a non-finite vertex or a truncated mesh before reading the faces', () => {
    const bad = writeSurface(Float32Array.of(1, NaN, 3), Uint32Array.of(0, 0, 0));
    expect(() => readSurface(bad)).toThrow('non-finite');
    expect(() => readSurface(bad.subarray(0, -1))).toThrow('truncated');
  });

  it('writes the magic number, a creation line, then big-endian counts, vertices and faces', () => {
    const bytes = writeSurface(Float32Array.of(1, 2, -3), Uint32Array.of(0, 0, 0));
    expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xff, 0xfe]);
    const text = new TextDecoder().decode(bytes.subarray(3, bytes.length - 32));
    expect(text).toMatch(/^created by [^\n]+\n\n$/);
    expect([...bytes.subarray(-32)]).toEqual([...COUNTS, ...VERTEX, ...FACE]);
  });

  it('states the conformed grid after the faces, as FreeSurfer writes a volume geometry', () => {
    const plain = writeSurface(Float32Array.of(1, 2, -3), Uint32Array.of(0, 0, 0));
    const placed = writeSurface(Float32Array.of(1, 2, -3), Uint32Array.of(0, 0, 0), {
      volume: '../mri/labels.nii.gz',
      centre: [3.5, -4, 5.25],
    });
    expect([...placed.subarray(0, plain.length)]).toEqual([...plain]);
    const footer = placed.subarray(plain.length);
    // The tags TAG_OLD_USEREALRAS, its value 0, and TAG_OLD_SURF_GEOM.
    expect([...footer.subarray(0, 12)]).toEqual([0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 20]);
    expect(new TextDecoder().decode(footer.subarray(12)).split('\n')).toEqual([
      'valid = 1  # volume info valid',
      'filename = ../mri/labels.nii.gz',
      'volume = 256 256 256',
      'voxelsize = 1 1 1',
      'xras   = -1 0 0',
      'yras   = 0 0 -1',
      'zras   = 0 1 0',
      'cras   = 3.5 -4 5.25',
      '',
    ]);
    expect([...readSurface(placed).vertices]).toEqual([1, 2, -3]);
    expect([...readSurface(placed).faces]).toEqual([0, 0, 0]);
  });

  it('reads the vertices and faces after any creation line', () => {
    const header = [0xff, 0xff, 0xfe, ...new TextEncoder().encode('created by someone else\n\n')];
    const bytes = Uint8Array.from([...header, ...COUNTS, ...VERTEX, ...FACE, 1, 2, 3]);
    expect([...readSurface(bytes).vertices]).toEqual([1, 2, -3]);
    expect([...readSurface(bytes).faces]).toEqual([0, 0, 0]);
    const wound = Uint8Array.from([...header, ...THREE, ...VERTEX, ...VERTEX, ...VERTEX, ...WOUND]);
    expect([...readSurface(wound).faces]).toEqual([0, 2, 1]);
    expect(() => readSurface(bytes.subarray(1))).toThrow('Not a FreeSurfer');
    // A face (0, 2, 1) over the one vertex.
    const beyond = Uint8Array.from([...header, ...COUNTS, ...VERTEX, ...WOUND]);
    expect(() => readSurface(beyond)).toThrow('face names no vertex');
  });
});
