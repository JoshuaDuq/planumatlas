// MNI152NLin2009cAsym on a FreeSurfer 8.2 subject folder, from the SynthMorph warp recon-all wrote
// there. Planum reads that registration and does not run it. The warp becomes a coordinate field in
// the published format (brain_model/layers/coordinate_spaces.py), so Coordinate and Overlay read it
// as they read a published anatomy's.
import { sha256Hex } from '../assets/asset-cache.ts';
import { slices, usesMillimetres } from '../user-map/nifti.ts';
import type { RegisteredSpace, WarpRefusal } from '../../types/index.ts';
import { GRID } from './anatomy.ts';

/** Where recon-all writes the warp, from the subject's folder. */
export const WARP_FILE = 'mri/transforms/synthmorph.1.0mm.1.0mm/warp.to.mni152.1.0mm.1.0mm.nii.gz';

// config/coordinate-spaces.yaml: the node spacing, the margin past the brain a node is kept within,
// and the hemisphere agreement a registration must reach.
export const NODE_SPACING_MM = 1.5;
export const MARGIN_MM = 4;
export const HEMISPHERE_AGREEMENT_MIN = 0.98;

/** The template as config/coordinate-spaces.yaml publishes it. */
export const TEMPLATE = {
  id: 'mni152nlin2009casym',
  label: 'MNI152NLin2009cAsym',
  description: "ICBM 152 nonlinear asymmetric 2009c, fMRIPrep's default output space",
  citation:
    'Fonov VS, Evans AC, McKinstry RC, Almli CR, Collins DL (2009) Unbiased nonlinear average age-appropriate brain templates from birth to adulthood. NeuroImage 47:S102',
  doi: 'https://doi.org/10.1016/S1053-8119(09)70884-5',
  license: 'MNI template licence (use, copy, modify and distribute with the copyright notice)',
  copyright:
    'Copyright (C) 1993–2004 Louis Collins, McConnell Brain Imaging Centre, Montreal Neurological Institute, McGill University.',
} as const;

/** The template's 1 mm grid, as FreeSurfer 8.2 writes the warp on it. */
const SHAPE = [193, 229, 193] as const;
const ORIGIN_MM = [-96, -132, -78] as const;
/**
 * The registration target's crop box (FreeSurfer's mni152.1.0mm.cropped.nii.gz) in voxels of that
 * grid, both ends in. Outside it the file holds filler: every voxel there points at the folder's
 * voxel (0, 0, 0).
 */
export const BOX = { low: [20, 20, 2], high: [171, 208, 163] } as const;
const FILLER_MM = 0.01;

const HEADER_BYTES = 348;
const DISPVECT = 1006;
const FLOAT32 = 16;
const SLICE = SHAPE[0] * SHAPE[1];
const DATA_BYTES = SLICE * SHAPE[2] * 3 * 4;

const UNIT_MM = 0.01;
const OUTSIDE = -32768;
const FIELD_FILE = `coordinates-${TEMPLATE.id}.field`;

/** Nodes from the box's low corner to as far as a whole step reaches inside it. */
export const NODES = {
  origin: BOX.low.map((low, axis) => ORIGIN_MM[axis]! + low) as [number, number, number],
  shape: BOX.low.map((low, axis) => Math.floor((BOX.high[axis]! - low) / NODE_SPACING_MM) + 1) as [
    number,
    number,
    number,
  ],
};

class Refused extends Error {
  readonly refusal: WarpRefusal;
  constructor(refusal: WarpRefusal) {
    super(`The folder’s SynthMorph warp is refused: ${refusal.reason}`);
    this.refusal = refusal;
  }
}

/** numpy's `rint`: halves to even. */
function rint(value: number): number {
  const rounded = Math.round(value);
  return rounded - value === 0.5 && rounded % 2 !== 0 ? rounded - 1 : rounded;
}

/** The header's checks, as nibabel reads it; the offset of the first value. */
function checkHeader(view: DataView): number {
  const refuse = (field: string): never => {
    throw new Refused({ reason: 'header', field });
  };
  if (view.getInt32(0, true) !== HEADER_BYTES) refuse('sizeof_hdr');
  const magic = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + 344, 4));
  if (magic !== 'n+1\0') refuse('magic');
  const dim = Array.from({ length: 6 }, (_, n) => view.getInt16(40 + 2 * n, true));
  if (dim.join() !== [5, ...SHAPE, 1, 3].join()) refuse('dim');
  if (view.getInt16(68, true) !== DISPVECT) refuse('intent_code');
  if (view.getInt16(70, true) !== FLOAT32) refuse('datatype');
  if (view.getInt16(72, true) !== 32) refuse('bitpix');
  if (!usesMillimetres(view)) refuse('xyzt_units');
  const slope = view.getFloat32(112, true);
  const inter = view.getFloat32(116, true);
  if (Number.isFinite(slope) && slope !== 0 && !(slope === 1 && inter === 0)) refuse('scl_slope');
  if (view.getInt16(254, true) <= 0) refuse('sform_code');
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 4; column++) {
      const expected = column === 3 ? ORIGIN_MM[row]! : row === column ? 1 : 0;
      if (!(Math.abs(view.getFloat32(280 + 16 * row + 4 * column, true) - expected) <= 1e-4)) {
        refuse('srow');
      }
    }
  }
  const offset = view.getFloat32(108, true);
  if (!Number.isInteger(offset) || offset < HEADER_BYTES + 4) refuse('vox_offset');
  return offset;
}

/**
 * Each z slice of each component of the warp, in file order (x fastest, the component slowest), read
 * from the gzip as it inflates: no more than one slice is held.
 */
async function readSlices(
  warp: ArrayBuffer,
  onSlice: (component: number, z: number, values: Float64Array) => void,
): Promise<void> {
  const reader = slices(warp).pipeThrough(new DecompressionStream('gzip')).getReader();
  const damaged = (): never => {
    throw new Refused({ reason: 'gzip' });
  };
  const header = new Uint8Array(HEADER_BYTES);
  const slice = new Uint8Array(SLICE * 4);
  const view = new DataView(slice.buffer);
  const values = new Float64Array(SLICE);
  let at = 0;
  let start = Infinity;
  let filled = 0;
  let read = 0;
  for (;;) {
    const { value: chunk } = await reader.read().catch(damaged);
    if (!chunk) break;
    let n = 0;
    try {
      if (at < HEADER_BYTES) {
        n = Math.min(chunk.length, HEADER_BYTES - at);
        header.set(chunk.subarray(0, n), at);
        if (at + n === HEADER_BYTES) start = checkHeader(new DataView(header.buffer));
      }
      if (at + chunk.length > start + DATA_BYTES) throw new Refused({ reason: 'size' });
      // The extensions between the header and the values are skipped.
      n = Math.max(n, Math.min(chunk.length, start - at));
      while (n < chunk.length) {
        const take = Math.min(chunk.length - n, slice.length - filled);
        slice.set(chunk.subarray(n, n + take), filled);
        filled += take;
        n += take;
        if (filled === slice.length) {
          for (let v = 0; v < SLICE; v++) values[v] = view.getFloat32(4 * v, true);
          onSlice(Math.floor(read / SHAPE[2]), read % SHAPE[2], values);
          read++;
          filled = 0;
        }
      }
    } catch (refused) {
      await reader.cancel().catch(damaged);
      throw refused;
    }
    at += chunk.length;
  }
  if (at !== start + DATA_BYTES) throw new Refused({ reason: 'size' });
}

/** Voxel coordinates of a scanner point on the folder's grid: the inverse of its 3 × 3 and shift. */
function scannerToVoxel(voxelToWorld: readonly (readonly number[])[]) {
  const [a, b, c] = voxelToWorld[0]!;
  const [d, e, f] = voxelToWorld[1]!;
  const [g, h, k] = voxelToWorld[2]!;
  const det = a! * (e! * k! - f! * h!) - b! * (d! * k! - f! * g!) + c! * (d! * h! - e! * g!);
  const inverse = [
    [e! * k! - f! * h!, c! * h! - b! * k!, b! * f! - c! * e!],
    [f! * g! - d! * k!, a! * k! - c! * g!, c! * d! - a! * f!],
    [d! * h! - e! * g!, b! * g! - a! * h!, a! * e! - b! * d!],
  ].map((row) => row.map((value) => value / det));
  const shift = [0, 1, 2].map((r) => voxelToWorld[r]![3]!);
  return (p: ArrayLike<number>, out: Float64Array) => {
    const x = p[0]! - shift[0]!,
      y = p[1]! - shift[1]!,
      z = p[2]! - shift[2]!;
    for (let r = 0; r < 3; r++) {
      out[r] = inverse[r]![0]! * x + inverse[r]![1]! * y + inverse[r]![2]! * z;
    }
  };
}

/**
 * Whether a scanner point lies closer than MARGIN_MM to the centre of a voxel the labels name: the
 * margin a published field keeps past the template's brain, measured on this folder's own brain.
 */
function nearBrain(labels: Float32Array, voxelToWorld: readonly (readonly number[])[]) {
  const [n] = GRID;
  const reach = MARGIN_MM;
  const labelled = (x: number, y: number, z: number) =>
    x >= 0 && y >= 0 && z >= 0 && x < n && y < n && z < n && labels[x + n * (y + n * z)]! > 0;
  // Any labelled voxel within `reach` voxels on every axis: a separable running count per line.
  const near = new Uint8Array(labels.length);
  for (let i = 0; i < labels.length; i++) near[i] = labels[i]! > 0 ? 1 : 0;
  const line = new Uint8Array(n);
  for (const stride of [1, n, n * n]) {
    for (let base = 0; base < labels.length; base++) {
      // Each line once, from its first voxel.
      if (Math.floor(base / stride) % n !== 0) continue;
      let count = 0;
      for (let i = 0; i < Math.min(reach, n); i++) count += near[base + i * stride]!;
      for (let i = 0; i < n; i++) {
        if (i + reach < n) count += near[base + (i + reach) * stride]!;
        line[i] = count > 0 ? 1 : 0;
        if (i - reach >= 0) count -= near[base + (i - reach) * stride]!;
      }
      for (let i = 0; i < n; i++) near[base + i * stride] = line[i]!;
    }
  }
  const toVoxel = scannerToVoxel(voxelToWorld);
  const voxel = new Float64Array(3);
  const centre = new Float64Array(3);
  return (p: Float64Array): boolean => {
    toVoxel(p, voxel);
    const [x, y, z] = [Math.round(voxel[0]!), Math.round(voxel[1]!), Math.round(voxel[2]!)];
    if (x < 0 || y < 0 || z < 0 || x >= n || y >= n || z >= n || !near[x + n * (y + n * z)]) {
      return false;
    }
    // Within √3/2 mm of its nearest centre.
    if (labelled(x, y, z)) return true;
    const low = [0, 1, 2].map((axis) => Math.max(0, Math.floor(voxel[axis]! - reach)));
    const high = [0, 1, 2].map((axis) => Math.min(n - 1, Math.ceil(voxel[axis]! + reach)));
    for (let k = low[2]!; k <= high[2]!; k++) {
      for (let j = low[1]!; j <= high[1]!; j++) {
        for (let i = low[0]!; i <= high[0]!; i++) {
          if (!labelled(i, j, k)) continue;
          // As cKDTree measures it: in scanner millimetres from the voxel's centre.
          let distance = 0;
          for (let r = 0; r < 3; r++) {
            const row = voxelToWorld[r]!;
            centre[r] = row[0]! * i + row[1]! * j + row[2]! * k + row[3]!;
            distance += (p[r]! - centre[r]!) ** 2;
          }
          if (distance < reach * reach) return true;
        }
      }
    }
    return false;
  };
}

/** brain_model/layers/coordinate_spaces.py `sides`: 1 left, 2 right, 0 neither. */
const LEFT = new Set([2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 17, 18, 26, 28]);
const RIGHT = new Set([41, 42, 43, 44, 46, 47, 49, 50, 51, 52, 53, 54, 58, 60]);
const sideOf = (code: number) =>
  LEFT.has(code) || (code >= 1000 && code < 2000) ? 1 : RIGHT.has(code) || code >= 2000 ? 2 : 0;

/** The space and its field file, or why the warp was refused. */
export type TemplateSpace =
  | { space: RegisteredSpace; file: ArrayBuffer; refused?: never }
  | { refused: WarpRefusal; space?: never; file?: never };

/**
 * MNI152NLin2009cAsym on the folder's brain from its SynthMorph warp (`WARP_FILE`), given the
 * folder's aparc+aseg on the conformed grid and that grid's voxel-to-scanner matrix. A warp that is
 * not FreeSurfer 8.2's on this grid, or that folds or crosses the hemispheres, is refused and says why.
 */
export async function templateSpace(
  warp: ArrayBuffer,
  labels: Float32Array,
  voxelToWorld: readonly (readonly number[])[],
): Promise<TemplateSpace> {
  try {
    return await buildSpace(warp, labels, voxelToWorld);
  } catch (error) {
    if (error instanceof Refused) return { refused: error.refusal };
    throw error;
  }
}

async function buildSpace(
  warp: ArrayBuffer,
  labels: Float32Array,
  voxelToWorld: readonly (readonly number[])[],
): Promise<TemplateSpace> {
  const [sx, sy, sz] = SHAPE;
  const [nx, ny, nz] = NODES.shape;
  const count = nx * ny * nz;
  // Scanner position of the folder's voxel (0, 0, 0), where filler points.
  const first = [0, 1, 2].map((r) => voxelToWorld[r]![3]!);
  // FreeSurfer's c_ras, the grid's centre voxel in scanner RAS: scanner RAS minus this is surface RAS.
  const half = GRID[0] / 2;
  const centre = [0, 1, 2].map((r) => {
    const [a, b, c, d] = voxelToWorld[r]!;
    return a! * half + b! * half + c! * half + d!;
  });

  // Each node's place on the 1 mm grid, and which slice completes it.
  const at = (axis: number, node: number) => BOX.low[axis]! + NODE_SPACING_MM * node;
  const base = (axis: number, length: number) =>
    Int32Array.from({ length }, (_, node) => Math.floor(at(axis, node)));
  const part = (axis: number, length: number) =>
    Float64Array.from({ length }, (_, node) => at(axis, node) - Math.floor(at(axis, node)));
  const [x0, y0, z0] = [base(0, nx), base(1, ny), base(2, nz)];
  const [fx, fy, fz] = [part(0, nx), part(1, ny), part(2, nz)];
  const planes = new Map<number, number[]>();
  for (let k = 0; k < nz; k++) {
    const last = z0[k]! + (fz[k]! ? 1 : 0);
    planes.set(last, [...(planes.get(last) ?? []), k]);
  }

  const matched = new Uint8Array(sx * sy * sz);
  const warped = new Float64Array(3 * count);
  let previous = new Float64Array(SLICE);
  let current = new Float64Array(SLICE);
  const bilinear = (slice: Float64Array, i: number, j: number) => {
    const a = x0[i]! + sx * y0[j]!;
    const u = fx[i]!,
      v = fy[j]!;
    return (
      (1 - u) * (1 - v) * slice[a]! +
      u * (1 - v) * slice[a + 1]! +
      (1 - u) * v * slice[a + sx]! +
      u * v * slice[a + sx + 1]!
    );
  };
  await readSlices(warp, (component, z, values) => {
    [previous, current] = [current, previous];
    current.set(values);
    const target = first[component]!;
    for (let j = 0; j < sy; j++) {
      for (let i = 0; i < sx; i++) {
        const value = current[i + sx * j]!;
        if (!Number.isFinite(value)) throw new Refused({ reason: 'range' });
        const mm = ORIGIN_MM[component]! + (component === 0 ? i : component === 1 ? j : z);
        if (Math.abs(mm + value - target) <= FILLER_MM) matched[i + sx * (j + sy * z)]!++;
      }
    }
    for (const k of planes.get(z) ?? []) {
      const w = fz[k]!;
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const here = bilinear(current, i, j);
          warped[3 * (i + nx * (j + ny * k)) + component] = w
            ? (1 - w) * bilinear(previous, i, j) + w * here
            : here;
        }
      }
    }
  });

  // Filler exactly outside the box: the warp was written on this folder's grid, and the nodes,
  // all inside the box, read no filler.
  let wrong = 0;
  for (let z = 0; z < sz; z++) {
    for (let y = 0; y < sy; y++) {
      for (let x = 0; x < sx; x++) {
        const inside =
          x >= BOX.low[0] &&
          x <= BOX.high[0] &&
          y >= BOX.low[1] &&
          y <= BOX.high[1] &&
          z >= BOX.low[2] &&
          z <= BOX.high[2];
        if (inside === (matched[x + sx * (y + sy * z)] === 3)) wrong++;
      }
    }
  }
  if (wrong) throw new Refused({ reason: 'crop', voxels: wrong });

  const near = nearBrain(labels, voxelToWorld);
  const toVoxel = scannerToVoxel(voxelToWorld);
  const field = new Int16Array(3 * count).fill(OUTSIDE);
  const landing = new Float64Array(3);
  const voxel = new Float64Array(3);
  const [n] = GRID;
  let carried = 0;
  let sided = 0;
  let agreeing = 0;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const node = i + nx * (j + ny * k);
        const mm = [
          NODES.origin[0] + NODE_SPACING_MM * i,
          NODES.origin[1] + NODE_SPACING_MM * j,
          NODES.origin[2] + NODE_SPACING_MM * k,
        ];
        for (let c = 0; c < 3; c++) landing[c] = mm[c]! + warped[3 * node + c]!;
        if (!near(landing)) continue;
        for (let c = 0; c < 3; c++) {
          const stored = rint((warped[3 * node + c]! - centre[c]!) / UNIT_MM);
          if (Math.abs(stored) >= -OUTSIDE) throw new Refused({ reason: 'range' });
          field[3 * node + c] = stored;
        }
        carried++;
        // The voxel it lands in, a tie to the even one as numpy's rint.
        toVoxel(landing, voxel);
        const [x, y, z] = [rint(voxel[0]!), rint(voxel[1]!), rint(voxel[2]!)];
        if (x < 0 || y < 0 || z < 0 || x >= n || y >= n || z >= n) continue;
        const side = sideOf(labels[x + n * (y + n * z)]!);
        if (!side) continue;
        sided++;
        if ((side === 1) === mm[0]! < 0) agreeing++;
      }
    }
  }

  // The determinant of node → surface RAS at each cell's first node, over cells all eight of whose
  // nodes carry a displacement: no cell may fold.
  let folded = 0;
  let jacobianMin = Infinity;
  const valid = (node: number) => field[3 * node] !== OUTSIDE;
  const step = (from: number, to: number, c: number) =>
    ((field[3 * to + c]! - field[3 * from + c]!) * UNIT_MM) / NODE_SPACING_MM;
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const node = i + nx * (j + ny * k);
        let whole = true;
        for (let corner = 0; corner < 8 && whole; corner++) {
          whole = valid(node + (corner & 1) + nx * (((corner >> 1) & 1) + ny * (corner >> 2)));
        }
        if (!whole) continue;
        const [ex, ey, ez] = [node + 1, node + nx, node + nx * ny];
        const [a, b, c] = [1 + step(node, ex, 0), step(node, ey, 0), step(node, ez, 0)];
        const [d, e, f] = [step(node, ex, 1), 1 + step(node, ey, 1), step(node, ez, 1)];
        const [g, h, l] = [step(node, ex, 2), step(node, ey, 2), 1 + step(node, ez, 2)];
        const det = a * (e * l - f * h) - b * (d * l - f * g) + c * (d * h - e * g);
        if (det <= 0) folded++;
        jacobianMin = Math.min(jacobianMin, det);
      }
    }
  }
  if (folded) throw new Refused({ reason: 'folded', cells: folded });
  const agreement = agreeing / sided;
  if (!(agreement >= HEMISPHERE_AGREEMENT_MIN)) {
    throw new Refused({ reason: 'hemispheres', agreement, mark: HEMISPHERE_AGREEMENT_MIN });
  }

  const bytes = new Uint8Array(field.length * 2);
  const out = new DataView(bytes.buffer);
  for (let v = 0; v < field.length; v++) out.setInt16(2 * v, field[v]!, true);
  const file = await new Response(
    new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')),
  ).arrayBuffer();
  const [ox, oy, oz] = NODES.origin;
  return {
    file,
    space: {
      ...TEMPLATE,
      field: {
        file: FIELD_FILE,
        shape: NODES.shape,
        components: 3,
        dtype: '<i2',
        order: 'F',
        interleaved: true,
        compression: 'gzip',
        byte_length: bytes.byteLength,
        sha256: await sha256Hex(file),
        decoded_sha256: await sha256Hex(bytes),
        node_to_template_mm: [
          [NODE_SPACING_MM, 0, 0, ox],
          [0, NODE_SPACING_MM, 0, oy],
          [0, 0, NODE_SPACING_MM, oz],
          [0, 0, 0, 1],
        ],
        unit_mm: UNIT_MM,
        outside: OUTSIDE,
      },
      registration: {
        source: `${WARP_FILE}, FreeSurfer 8.2’s SynthMorph registration, read from the folder`,
        nodes: carried,
        hemisphere_agreement: Number(agreement.toFixed(4)),
        hemisphere_nodes: sided,
        jacobian_min: Number(jacobianMin.toFixed(3)),
      },
    },
  };
}
