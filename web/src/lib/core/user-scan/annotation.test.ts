import { describe, expect, it } from 'vitest';
import {
  annotationName,
  colourTable,
  readAnnotation as readOwnAnnotation,
  readVertexValues,
  writeAnnotation,
  writeLabel,
  writeVertexValues,
  type ColourEntry,
} from './annotation.ts';
import { readAnnotation } from './annotation-test-support.ts';
import { FSAVERAGE_ATLASES } from './fsaverage/read.ts';

const int = (value: number) => [...new Uint8Array(new Int32Array([value]).buffer)].reverse();

describe('FreeSurfer annotations', () => {
  const table: ColourEntry[] = [
    { name: 'unknown', rgbt: [25, 5, 25, 0] },
    { name: 'V1', rgbt: [1, 2, 3, 255] },
  ];

  it('writes each vertex’s value as its entry’s colour, then the numbered colour table', () => {
    const bytes = writeAnnotation(Int16Array.of(1, -1, 0), table);
    const name = (text: string) => [...int(text.length + 1), ...new TextEncoder().encode(text), 0];
    expect([...bytes]).toEqual(
      [
        int(3),
        // Vertex and value: blue, green and red from the high byte down; 0 without an entry.
        [int(0), 0, 3, 2, 1],
        [int(1), int(0)],
        [int(2), 0, 25, 5, 25],
        // A table follows, version 2, of 2 entries, from "fsaverage"; then both entries.
        [int(1), int(-2), int(2), name('fsaverage'), int(2)],
        [int(0), name('unknown'), int(25), int(5), int(25), int(0)],
        [int(1), name('V1'), int(1), int(2), int(3), int(255)],
      ].flat(2),
    );
    expect(readAnnotation(bytes).values).toEqual([0x030201, 0, 0x190519]);
  });

  it('reads an annotation back: each vertex’s value, and the name its table gives a value', () => {
    const { values, names } = readOwnAnnotation(writeAnnotation(Int16Array.of(1, -1, 0), table));
    expect([...values]).toEqual([0x030201, 0, 0x190519]);
    expect([...names]).toEqual([
      [0x190519, 'unknown'],
      [0x030201, 'V1'],
    ]);
    // Each value is filed under the vertex it names, whatever the order.
    const listed = [int(2), [int(1), 0, 3, 2, 1], [int(0), 0, 25, 5, 25]].flat(2);
    const tail = writeAnnotation(Int16Array.of(), table).subarray(4);
    expect([...readOwnAnnotation(Uint8Array.of(...listed, ...tail)).values]).toEqual([
      0x190519, 0x030201,
    ]);
  });

  it('refuses an annotation without its table, cut short, or naming a vertex it does not hold', () => {
    const bytes = writeAnnotation(Int16Array.of(1, 0), table);
    const refused = 'Not a FreeSurfer annotation with its colour table';
    // The vertices alone, as an annotation written without a table.
    expect(() => readOwnAnnotation(bytes.subarray(0, 4 + 2 * 8))).toThrow(refused);
    expect(() => readOwnAnnotation(bytes.subarray(0, bytes.length - 3))).toThrow(refused);
    const stray = bytes.slice();
    stray.set(int(2), 4);
    expect(() => readOwnAnnotation(stray)).toThrow(refused);
    // Naming vertex 0 twice would leave vertex 1 silently unlabelled.
    const duplicate = bytes.slice();
    duplicate.set(int(0), 12);
    expect(() => readOwnAnnotation(duplicate)).toThrow(refused);
    // No vertices, then a table of three entries whose name length, -24, steps back to the entry's start.
    const negative = [0, 1, -2, 1, 0, 3, 0, -24, 0, 0, 0, 0].flatMap((value) => [...int(value)]);
    expect(() => readOwnAnnotation(Uint8Array.from(negative))).toThrow(refused);
    // The older table format, which numbers no entry.
    const old = bytes.slice();
    old.set(int(2), 4 + 2 * 8 + 4);
    expect(() => readOwnAnnotation(old)).toThrow(refused);
  });

  it('refuses a label the table lacks', () => {
    expect(() => writeAnnotation(Int16Array.of(2), table)).toThrow('No colour table entry 2');
    expect(() => writeAnnotation(Int16Array.of(-2), table)).toThrow('No colour table entry -2');
  });

  it('holds fsaverage’s colour table of each atlas, whose colours tell its entries apart', () => {
    expect(FSAVERAGE_ATLASES.map(annotationName)).toEqual([
      'aparc',
      'aparc.a2009s',
      'HCPMMP1',
      'JulichBrain3.1',
      'Schaefer2018_400Parcels_7Networks_order',
    ]);
    expect(FSAVERAGE_ATLASES.map((atlas) => colourTable(atlas, 'rh').length)).toEqual([
      36, 76, 181, 149, 201,
    ]);
    for (const atlas of FSAVERAGE_ATLASES) {
      for (const hemi of ['lh', 'rh'] as const) {
        const entries = colourTable(atlas, hemi);
        // An annotation names a vertex's entry by its colour alone.
        expect(new Set(entries.map(({ rgbt: [r, g, b] }) => `${r} ${g} ${b}`)).size).toBe(
          entries.length,
        );
        for (const { name, rgbt } of entries) {
          expect(name, atlas).not.toBe('');
          expect(rgbt.every((value) => Number.isInteger(value) && value >= 0 && value <= 255)).toBe(
            true,
          );
        }
      }
    }
    expect(colourTable('desikan', 'lh')[35]).toEqual({ name: 'insula', rgbt: [255, 192, 32, 0] });
    // A name with spaces keeps them.
    expect(colourTable('julich', 'lh').map(({ name }) => name)).toContain('Area 45 (IFG)');
    expect(colourTable('hcp-mmp', 'rh')[1]!.name).toBe('R_V1_ROI');
  });
});

describe('FreeSurfer curvature files', () => {
  it('refuses non-finite values before they reach a regional mean', () => {
    for (const invalid of [NaN, Infinity, -Infinity]) {
      const bytes = writeVertexValues(Float32Array.of(1, invalid), 1);
      expect(() => readVertexValues(bytes)).toThrow('non-finite');
    }
  });

  it('holds the vertex and face counts, then a big-endian float32 per vertex', () => {
    expect([...writeVertexValues(Float32Array.of(2.5, 0), 4)]).toEqual(
      [[255, 255, 255], int(2), int(4), int(1), [0x40, 0x20, 0, 0], int(0)].flat(),
    );
  });

  it('reads each vertex’s value back, and refuses a file of another kind or cut short', () => {
    const bytes = writeVertexValues(Float32Array.of(2.5, 0, 4.25), 2);
    expect([...readVertexValues(bytes)]).toEqual([2.5, 0, 4.25]);
    expect(() => readVertexValues(bytes.subarray(0, bytes.length - 1))).toThrow(
      'A truncated curvature file',
    );
    const refused = 'Not a FreeSurfer curvature file of one value per vertex';
    // A surface file begins with another magic number.
    expect(() => readVertexValues(Uint8Array.of(255, 255, 254, ...bytes.subarray(3)))).toThrow(
      refused,
    );
    const paired = bytes.slice();
    paired.set(int(2), 11);
    expect(() => readVertexValues(paired)).toThrow(refused);
  });
});

describe('FreeSurfer label files', () => {
  it('lists each vertex with its white-surface position to 0.001 mm, as recon-all writes cortex.label', () => {
    const white = Float32Array.of(-11.3854, -100.8901, -0.3772, 1, 2, 3, 0.0004, -60.25, 7.5);
    // FreeSurfer 8.2's lh.cortex.label of bert opens with this line and vertex.
    expect(new TextDecoder().decode(writeLabel([0, 2], white))).toBe(
      [
        '#!ascii label , from subject vox2ras=TkReg',
        '2',
        '0  -11.385  -100.890  -0.377 0.0000000000',
        '2  0.000  -60.250  7.500 0.0000000000',
        '',
      ].join('\n'),
    );
  });
});
