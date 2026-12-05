import type { JulichArea, JulichProbabilities, JulichTable } from '../../types/index.ts';
import { fetchAsset, sha256Hex } from '../assets/asset-cache.ts';
import { loadOtherAnatomyFiles } from '../assets/published-assets.ts';
import type { Coordinate } from './parse.ts';

/** An area's probability at a coordinate. */
export interface Probability {
  area: JulichArea;
  probability: number;
}

export interface JulichField {
  table: JulichTable;
  /** The areas at least `display_floor` probable at the voxel nearest `point`, most probable first. */
  at(point: Readonly<Coordinate>): Probability[];
}

/** The field `payload` holds, as brain_model/layers/julich_probabilities.py `encode` writes it. */
export function createJulichField(table: JulichTable, payload: ArrayBuffer): JulichField {
  const { grid, field, steps, display_floor: floor, areas } = table;
  const affine = grid.voxel_to_mni_mm;
  const axisAligned =
    grid.shape.length === 3 &&
    field.corner.length === 3 &&
    field.shape.length === 3 &&
    [0, 1, 2].every((row) =>
      [0, 1, 2].every((column) => (row === column) === (affine[row]![column] !== 0)),
    );
  if (!axisAligned) throw new Error('Unsupported Julich-Brain probability grid.');
  const [nx, ny, nz] = field.shape as [number, number, number];
  const cells = nx * ny * nz;
  if (payload.byteLength !== cells + 3 * field.entries) {
    throw new Error('Julich-Brain probability field length mismatch.');
  }
  const counts = new Uint8Array(payload, 0, cells);
  let entries = 0;
  for (const count of counts) entries += count;
  if (entries !== field.entries) throw new Error('Julich-Brain probability counts mismatch.');
  const view = new DataView(payload);
  const valuesAt = cells + 2 * field.entries;

  return {
    table,
    at(point) {
      // `nearest_voxels`: each voxel index rounded half up.
      const local = [0, 1, 2].map(
        (axis) =>
          Math.floor((point[axis]! - affine[axis]![3]!) / affine[axis]![axis]! + 0.5) -
          field.corner[axis]!,
      );
      if (local.some((index, axis) => index < 0 || index >= field.shape[axis]!)) return [];
      const cell = local[0]! + nx * (local[1]! + ny * local[2]!);
      // One lookup per coordinate, so the voxel's first entry is counted here, not indexed on load.
      let first = 0;
      for (let i = 0; i < cell; i++) first += counts[i]!;
      const rows: Probability[] = [];
      for (let entry = first; entry < first + counts[cell]!; entry++) {
        const probability = view.getUint8(valuesAt + entry) / steps;
        if (probability < floor) continue;
        const area = areas[view.getUint16(cells + 2 * entry, true)];
        if (!area) throw new Error('The Julich-Brain probability field names an unlisted area.');
        rows.push({ area, probability });
      }
      // Stable: equal probabilities keep the maps' order.
      return rows.sort((a, b) => b.probability - a.probability);
    },
  };
}

const loaded = new Map<string, Promise<JulichField>>();

/** The shared table and field, downloaded and verified once however many anatomies name them. */
export function loadJulichField(
  record: JulichProbabilities,
  manifestUrl: string | URL,
): Promise<JulichField> {
  const url = new URL(record.table_file, new URL(manifestUrl, globalThis.location?.href)).href;
  const key = `${url} ${record.sha256}`;
  let loading = loaded.get(key);
  if (!loading) {
    loading = download(record, url);
    loaded.set(key, loading);
    loading.catch(() => loaded.delete(key));
  }
  return loading;
}

async function download(record: JulichProbabilities, url: string): Promise<JulichField> {
  await loadOtherAnatomyFiles();
  const tableBytes = await fetchAsset(url);
  if ((await sha256Hex(tableBytes)) !== record.sha256) {
    throw new Error('Julich-Brain probability table checksum mismatch.');
  }
  const table = JSON.parse(new TextDecoder().decode(tableBytes)) as JulichTable;
  const { field } = table;
  if (table.space !== record.space || field.compression !== 'gzip') {
    throw new Error('Unsupported Julich-Brain probability table.');
  }
  const compressed = await fetchAsset(new URL(field.file, url));
  if ((await sha256Hex(compressed)) !== field.sha256) {
    throw new Error('Julich-Brain probability field checksum mismatch.');
  }
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const payload = await new Response(stream).arrayBuffer();
  if (
    payload.byteLength !== field.byte_length ||
    (await sha256Hex(payload)) !== field.decoded_sha256
  ) {
    throw new Error('Decoded Julich-Brain probability field integrity check failed.');
  }
  return createJulichField(table, payload);
}
