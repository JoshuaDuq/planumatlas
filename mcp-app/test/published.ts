import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

export const models = new URL('../../public/models/cdmd/', import.meta.url);

/** A published volume, read by its own affine at a point in R, A, S millimetres. */
export function volume({ file, dtype, shape, voxel_to_surface_ras_mm: affine }: any) {
  const bytes = gunzipSync(readFileSync(new URL(file, models)));
  const data = dtype === '<u2' ? new Uint16Array(new Uint8Array(bytes).buffer) : bytes;
  // The three axes are only swapped and flipped, so the transpose undoes the rotation.
  const read = (ras: number[]) => {
    const [i, j, k] = [0, 1, 2].map((column) =>
      [0, 1, 2].reduce((sum, row) => sum + affine[row][column] * (ras[row]! - affine[row][3]), 0),
    ) as [number, number, number];
    return data[i + shape[0] * (j + shape[1] * k)]!;
  };
  return { data, shape, affine, read };
}

const { spaces } = JSON.parse(
  readFileSync(new URL('manifest.json', models), 'utf8'),
).coordinate_spaces;
const { field } = spaces.find(({ id }: any) => id === 'mni152nlin2009casym');
const shifts = new Int16Array(
  new Uint8Array(gunzipSync(readFileSync(new URL(field.file, models)))).buffer,
);
/** Where the published registration puts a point of the scan on the MNI template, to its 1.5 mm. */
export function onTemplate(ras: number[]) {
  const [wide, tall, deep] = field.shape;
  let [best, nearest] = [Infinity, [0, 0, 0]];
  for (let k = 0, node = 0; k < deep; k++) {
    for (let j = 0; j < tall; j++) {
      for (let i = 0; i < wide; i++, node++) {
        if (shifts[node * 3] === field.outside) continue;
        const at = [i, j, k].map((step, axis) => step * 1.5 + field.node_to_template_mm[axis][3]);
        let far = 0;
        for (let axis = 0; axis < 3; axis++) {
          far += (at[axis]! + shifts[node * 3 + axis]! * field.unit_mm - ras[axis]!) ** 2;
        }
        if (far < best) [best, nearest] = [far, at];
      }
    }
  }
  return nearest;
}

const { atlases } = JSON.parse(readFileSync(new URL('tissue-labels.json', models), 'utf8'));
const cortexOf = (atlas: 'desikan' | 'destrieux') => {
  const tissue = volume({ ...atlases[atlas], dtype: '<u2' });
  return (ras: number[]): string | undefined => {
    const label = atlases[atlas].labels[tissue.read(ras)];
    return label?.kind === 'cortex' ? label.region_id : undefined;
  };
};
/** The Desikan-Killiany region published at a point, or undefined outside the cortex. */
export const cortexAt = cortexOf('desikan');
/** The same of the Destrieux atlas, which labels the sulci. */
export const sulcusAt = cortexOf('destrieux');

const diffusion = new URL('../../public/diffusion/cdmd-sub-013/', import.meta.url);
export const { files: tractFiles } = JSON.parse(
  readFileSync(new URL('provenance.json', diffusion), 'utf8'),
);
const { scanner_ras_to_surface_ras: shift } = JSON.parse(
  readFileSync(new URL('surface-space.json', diffusion), 'utf8'),
);

/**
 * The streamlines of a published TrackVis file, each its points in the scan's R, A, S millimetres.
 * The reading is checked against the points NiBabel read when the file was made.
 */
export function streamlines(file: string): number[][][] {
  const bytes = new Uint8Array(gunzipSync(readFileSync(new URL(file, diffusion)))).buffer;
  const header = new DataView(bytes);
  const [i, j, k] = [12, 16, 20].map((at) => header.getFloat32(at, true)) as [
    number,
    number,
    number,
  ];
  const affine = Array.from({ length: 12 }, (_, at) => header.getFloat32(440 + at * 4, true));
  const [counts, values] = [new Int32Array(bytes, 1000), new Float32Array(bytes, 1000)];
  const lines: number[][][] = [];
  const all: number[][] = [];
  for (let word = 0; word < counts.length;) {
    const count = counts[word++]!;
    const line = Array.from({ length: count }, () => {
      const voxel = [
        values[word]! / i - 0.5,
        values[word + 1]! / j - 0.5,
        values[word + 2]! / k - 0.5,
      ];
      word += 3;
      return [0, 1, 2].map((row) =>
        voxel.reduce(
          (sum, at, column) => sum + affine[row * 4 + column]! * at,
          affine[row * 4 + 3]!,
        ),
      );
    });
    lines.push(line);
    all.push(...line);
  }
  const { rasmm_samples: samples } = tractFiles.find((each: any) => each.file === file);
  for (const { index, position } of samples) {
    const off = Math.hypot(...all[index]!.map((mm, axis) => mm - position[axis]));
    if (off > 1e-3) throw new Error(`${file} point ${index} is read ${off} mm off.`);
  }
  return lines.map((line) => line.map((point) => point.map((mm, axis) => mm + shift[axis][3])));
}

/** What the site says each structure is, and the papers it cites. */
export const { definitions, references } = createRequire(
  new URL('../../web/package.json', import.meta.url),
)('yaml').parse(
  readFileSync(new URL('../../data/region-definitions.yaml', import.meta.url), 'utf8'),
);

/** A definition with its connection sentence, and every paper behind the two. */
export function whole({ text, sources, connection }: any) {
  const said = (lang: 'en' | 'fr') =>
    connection ? `${text[lang]} ${connection.text[lang].replace(/[[\]]/g, '')}` : text[lang];
  return {
    text: { en: said('en'), fr: said('fr') },
    papers: [...new Set([...sources, ...(connection?.sources ?? [])])].map((source) =>
      references.find(({ id }: any) => id === source),
    ),
  };
}
