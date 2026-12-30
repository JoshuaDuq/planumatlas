// What the scan's tests build an anatomy from: synthetic labels and surfaces, and CDMD's companions.
import { readFile } from 'node:fs/promises';
import { readManifest } from '../../engine/model/test-support.ts';
import { GRID } from './anatomy.ts';
import type { ScanSources } from './files.ts';
import { GROUP_TABLES, type Companion, type GroupTables } from './tables.ts';

// The conformed grid on a scan whose centre lies at (3, −4, 5) mm of scanner RAS.
export const GRID_TO_SCANNER = [
  [-1, 0, 0, 131],
  [0, 0, 1, -132],
  [0, -1, 0, 133],
  [0, 0, 0, 1],
];
const [NX, NY] = GRID;

/**
 * Two hemispheres on the conformed grid: a white-matter ball in a cortex shell split front and back
 * between two Desikan parcels, around a thalamus. Left is i > 128, front k > 128.
 */
export function syntheticScan() {
  const codes = new Uint16Array(GRID[0] * GRID[1] * GRID[2]);
  const t1 = new Uint8Array(codes.length);
  const hemispheres = [
    { centre: 168, white: 2, thalamus: 10, cortex: 1000 },
    { centre: 88, white: 41, thalamus: 49, cortex: 2000 },
  ];
  for (const { centre, white, thalamus, cortex } of hemispheres) {
    for (let k = 100; k < 156; k++)
      for (let j = 100; j < 156; j++)
        for (let i = centre - 28; i < centre + 28; i++) {
          const r = Math.hypot(i - centre, j - 128, k - 128);
          const at = i + NX * (j + NY * k);
          if (r <= 6) [codes[at], t1[at]] = [thalamus, 120];
          else if (r <= 18) [codes[at], t1[at]] = [white, 144];
          else if (r <= 23) [codes[at], t1[at]] = [cortex + (k >= 128 ? 28 : 11), 96];
        }
  }
  return { codes, t1 };
}

/** Gives a scan ventricles, putamina and caudates, in the white matter of `syntheticScan` where it has none, with the left caudate as dark as the ventricles. */
export function addCaudates(codes: Uint16Array, values: Uint8Array | Float32Array) {
  const bytes = new Map<number, number>();
  const present = new Set(codes);
  for (const [centre, ...structures] of [
    [168, [4, 20], [12, 100], [11, 20]],
    [88, [43, 20], [51, 100], [50, 100]],
  ] as const)
    structures.forEach(([code, byte], n) => {
      bytes.set(code, byte);
      if (present.has(code)) return;
      const [i, j] = [centre + [0, 0, 12][n]!, 128 + [-12, 12, 0][n]!];
      for (let at = 0; at < 8; at++)
        codes[i + (at & 1) + NX * (j + ((at >> 1) & 1) + NY * (128 + (at >> 2)))] = code;
    });
  codes.forEach((code, voxel) => {
    const byte = bytes.get(code);
    if (byte !== undefined) values[voxel] = byte;
  });
}

/** A unit sphere: the icosahedron's faces split in four `levels` times. */
export function icosphere(levels: number) {
  const g = (1 + Math.sqrt(5)) / 2;
  const vertices = [
    [-1, g, 0],
    [1, g, 0],
    [-1, -g, 0],
    [1, -g, 0],
    [0, -1, g],
    [0, 1, g],
    [0, -1, -g],
    [0, 1, -g],
    [g, 0, -1],
    [g, 0, 1],
    [-g, 0, -1],
    [-g, 0, 1],
  ].map((v) => v.map((x) => x / Math.hypot(...v)));
  let faces = [
    0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1,
    8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
  ];
  for (let level = 0; level < levels; level++) {
    const middle = new Map<string, number>();
    const split = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!middle.has(key)) {
        const m = vertices[a]!.map((x, k) => x + vertices[b]![k]!);
        vertices.push(m.map((x) => x / Math.hypot(...m)));
        middle.set(key, vertices.length - 1);
      }
      return middle.get(key)!;
    };
    faces = faces.flatMap((_, f) => {
      if (f % 3) return [];
      const [a, b, c] = faces.slice(f, f + 3) as [number, number, number];
      const [ab, bc, ca] = [split(a, b), split(b, c), split(c, a)];
      return [a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca];
    });
  }
  return { vertices, faces: Uint32Array.from(faces) };
}

export const readJson = async <T>(file: string) =>
  JSON.parse(
    await readFile(new URL(`../../../../../public/models/cdmd/${file}`, import.meta.url), 'utf8'),
  ) as T;

/** The companions a scan reads from the default anatomy, CDMD here. */
export async function companions(): Promise<
  Pick<ScanSources, 'appearance' | 'domains' | 'disorders' | 'tables'>
> {
  const manifest = await readManifest('cdmd');
  const companion = async (entry: { file: string }): Promise<Companion<never>> => ({
    entry,
    data: await readJson<never>(entry.file),
  });
  const tables = await Promise.all(
    GROUP_TABLES.map(async (key) => [key, await companion(manifest[key] as { file: string })]),
  );
  return {
    appearance: manifest.appearance as never,
    domains: await companion(manifest.neuropsych_domains!),
    disorders: await companion(manifest.disorder_effects!),
    tables: Object.fromEntries(tables) as GroupTables,
  };
}

/** A custom vertex attribute of each mesh of a GLB, with the mesh's positions. */
export function glbField(glb: ArrayBuffer, attribute: string) {
  const view = new DataView(glb);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLength))) as {
    meshes: { name: string; primitives: [{ attributes: Record<string, number> }] }[];
    accessors: { bufferView: number; count: number; type: string }[];
    bufferViews: { byteOffset: number }[];
  };
  const floats = (accessor: number) => {
    const { bufferView, count, type } = json.accessors[accessor]!;
    const offset = 20 + jsonLength + 8 + json.bufferViews[bufferView]!.byteOffset;
    return new Float32Array(glb.slice(offset, offset + 4 * count * (type === 'VEC3' ? 3 : 1)));
  };
  return json.meshes.map(({ name, primitives: [{ attributes }] }) => ({
    name,
    positions: floats(attributes['POSITION']!),
    values: floats(attributes[attribute]!),
  }));
}
