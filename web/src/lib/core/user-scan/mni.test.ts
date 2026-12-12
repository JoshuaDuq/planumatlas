import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readRepoYaml } from '../../../../test/repo.ts';
import { createField } from '../coordinates/field.ts';
import { GRID, VOXEL_TO_SURFACE } from './anatomy.ts';
import { gzipped, warpBytes, warpHeader } from './mni-test-support.ts';
import {
  HEMISPHERE_AGREEMENT_MIN,
  MARGIN_MM,
  NODES,
  NODE_SPACING_MM,
  TEMPLATE,
  templateSpace,
  type TemplateSpace,
} from './mni.ts';

// The folder: FreeSurfer's conformed grid with c_ras (3, −4, 5), and a brain that is a box of
// voxels, its left half (surface x ≤ 0) labelled as left cortex and its right as right cortex.
const CENTRE = [3, -4, 5];
const VOXEL_TO_WORLD = VOXEL_TO_SURFACE.map((row, r) =>
  r < 3 ? [row[0]!, row[1]!, row[2]!, row[3]! + CENTRE[r]!] : [...row],
);
const FIRST = VOXEL_TO_WORLD.slice(0, 3).map((row) => row[3]!);
const BRAIN = { low: [80, 68, 60], high: [176, 188, 190] };
const [N] = GRID;

function brain(mirrored = false): Float32Array {
  const labels = new Float32Array(N * N * N);
  for (let k = BRAIN.low[2]!; k <= BRAIN.high[2]!; k++) {
    for (let j = BRAIN.low[1]!; j <= BRAIN.high[1]!; j++) {
      for (let i = BRAIN.low[0]!; i <= BRAIN.high[0]!; i++) {
        labels[i + N * (j + N * k)] = i >= 128 !== mirrored ? 3 : 42;
      }
    }
  }
  return labels;
}

// The registration: surface RAS = A·m + t, its determinant 1.0959.
const A = [
  [1.1, 0, 0.01],
  [0.02, 0.95, 0.03],
  [0, 0.04, 1.05],
];
const T = [0, -3, 4];
const surfaceOf = (m: readonly number[]) =>
  A.map((row, r) => row[0]! * m[0]! + row[1]! * m[1]! + row[2]! * m[2]! + T[r]!);
const affine = (m: readonly number[], out: number[]) =>
  surfaceOf(m).forEach((value, r) => (out[r] = value + CENTRE[r]!));

/** The squared distance from a surface RAS point to the brain's nearest voxel centre. */
function toBrain(surface: readonly number[]) {
  const voxel = [128 - surface[0]!, 128 - surface[2]!, surface[1]! + 128];
  return voxel.reduce((sum, v, axis) => {
    const nearest = Math.min(Math.max(Math.round(v), BRAIN.low[axis]!), BRAIN.high[axis]!);
    return sum + (v - nearest) ** 2;
  }, 0);
}

const sha256 = (bytes: ArrayBuffer | Uint8Array) =>
  createHash('sha256').update(new Uint8Array(bytes)).digest('hex');
const decoded = (file: ArrayBuffer) => {
  const bytes = gunzipSync(new Uint8Array(file));
  return new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
};
const nodeMm = (node: number) => {
  const [nx, ny] = NODES.shape;
  const index = [node % nx, Math.floor(node / nx) % ny, Math.floor(node / (nx * ny))];
  return index.map((i, axis) => NODES.origin[axis]! + NODE_SPACING_MM * i);
};

describe('MNI152NLin2009cAsym from a FreeSurfer folder’s SynthMorph warp', () => {
  let warp: ArrayBuffer;
  let built: TemplateSpace;

  beforeAll(async () => {
    warp = gzipped(warpBytes(affine, FIRST));
    built = await templateSpace(warp, brain(), VOXEL_TO_WORLD);
  }, 60_000);

  it('is the template config/coordinate-spaces.yaml publishes, on its grid and margin', () => {
    const config = readRepoYaml<{
      grid_spacing_mm: number;
      mask_margin_mm: number;
      acceptance: { hemisphere_agreement_min: number };
      spaces: Record<string, unknown>[];
    }>('config/coordinate-spaces.yaml');
    const published = config.spaces.find(({ id }) => id === TEMPLATE.id)!;
    expect(Object.fromEntries(Object.keys(TEMPLATE).map((key) => [key, published[key]]))).toEqual(
      TEMPLATE,
    );
    expect([NODE_SPACING_MM, MARGIN_MM, HEMISPHERE_AGREEMENT_MIN]).toEqual([
      config.grid_spacing_mm,
      config.mask_margin_mm,
      config.acceptance.hemisphere_agreement_min,
    ]);
  });

  it('publishes the field as the published anatomies do, its checksums those of its file', () => {
    const { space, file } = built;
    expect(space!.field).toMatchObject({
      file: 'coordinates-mni152nlin2009casym.field',
      shape: [101, 126, 108],
      dtype: '<i2',
      order: 'F',
      interleaved: true,
      compression: 'gzip',
      byte_length: 101 * 126 * 108 * 3 * 2,
      sha256: sha256(file!),
      decoded_sha256: sha256(gunzipSync(new Uint8Array(file!))),
      node_to_template_mm: [
        [1.5, 0, 0, -76],
        [0, 1.5, 0, -112],
        [0, 0, 1.5, -76],
        [0, 0, 0, 1],
      ],
      unit_mm: 0.01,
      outside: -32768,
    });
  });

  it('carries a node exactly where it lands closer than 4 mm to the brain, by the warp’s displacement', () => {
    const data = decoded(built.file!);
    let carried = 0;
    let wrong = 0;
    let worst = 0;
    for (let node = 0; node < data.length / 3; node++) {
      const m = nodeMm(node);
      const surface = surfaceOf(m);
      const distance = toBrain(surface);
      // Closer to the margin than the warp's float32 values resolve.
      if (Math.abs(distance - 16) < 1e-3) continue;
      const near = distance < 16;
      if (near !== (data[3 * node] !== -32768)) wrong++;
      if (!near) continue;
      carried++;
      // Hundredths of a millimetre from the node to where it lands, rounded.
      for (let c = 0; c < 3; c++) {
        worst = Math.max(worst, Math.abs(data[3 * node + c]! - (surface[c]! - m[c]!) / 0.01));
      }
    }
    expect(wrong).toBe(0);
    expect(worst).toBeLessThan(0.501);
    expect(Math.abs((built.space!.registration['nodes'] as number) - carried)).toBeLessThan(50);
    expect(carried).toBeGreaterThan(400_000);
  });

  it('places a coordinate where the registration puts it, and refuses one beyond the brain', () => {
    const field = createField(built.space!.field, decoded(built.file!));
    for (const point of [
      [10, -20, 30],
      [-41.3, 22.7, 5.9],
      [0, 0, 0],
    ]) {
      const placed = field.map(point as [number, number, number])!;
      expect(
        Math.hypot(...placed.map((value, axis) => value - surfaceOf(point)[axis]!)),
      ).toBeLessThan(0.01);
    }
    expect(field.map([70, 0, 0])).toBeNull();
    expect(field.map([0, 0, 80])).toBeNull();
  });

  it('records the registration: hemispheres agreeing at the nodes, and its smallest cell', () => {
    const registration = built.space!.registration;
    expect(registration['hemisphere_agreement']).toBeGreaterThan(0.98);
    expect(registration['hemisphere_agreement']).toBeLessThan(1);
    expect(registration['jacobian_min']).toBeCloseTo(1.0959, 1);
    expect(registration['source']).toContain(
      'mri/transforms/synthmorph.1.0mm.1.0mm/warp.to.mni152.1.0mm.1.0mm.nii.gz',
    );
  });

  it('refuses a registration that crosses the hemispheres, with the agreement it reached', async () => {
    const crossed = await templateSpace(warp, brain(true), VOXEL_TO_WORLD);
    expect(crossed.refused?.reason).toBe('hemispheres');
    const agreement = (crossed.refused as { agreement: number }).agreement;
    expect(agreement + (built.space!.registration['hemisphere_agreement'] as number)).toBeCloseTo(
      1,
      4,
    );
  });

  it('refuses a warp written on another folder’s grid: its filler points elsewhere', async () => {
    const moved = VOXEL_TO_WORLD.map((row, r) =>
      r === 0 ? [...row.slice(0, 3), row[3]! + 1] : row,
    );
    const box = 152 * 189 * 162;
    expect(await templateSpace(warp, brain(), moved)).toEqual({
      refused: { reason: 'crop', voxels: 193 * 229 * 193 - box },
    });
  });

  it('refuses a warp that folds', async () => {
    // Along x, near x = 20 mm, the registration runs backwards.
    const folding = (m: readonly number[], out: number[]) => {
      affine(m, out);
      out[0]! -= 2.5 * (m[0]! - 20) * Math.exp(-(((m[0]! - 20) / 3) ** 2));
    };
    const refused = (
      await templateSpace(gzipped(warpBytes(folding, FIRST)), brain(), VOXEL_TO_WORLD)
    ).refused as { reason: string; cells: number };
    expect(refused.reason).toBe('folded');
    expect(refused.cells).toBeGreaterThan(0);
  });

  it.each([
    ['intent_code', 68, 0],
    ['xyzt_units', 123, 1],
    ['dim', 42, 192],
    ['srow', 292, -95],
  ])('refuses a header whose %s is not FreeSurfer 8.2’s', async (field, at, value) => {
    const header = warpHeader();
    const view = new DataView(header.buffer);
    if (field === 'srow') view.setFloat32(at, value, true);
    else view.setInt16(at, value, true);
    expect(await templateSpace(gzipped(header), brain(), VOXEL_TO_WORLD)).toEqual({
      refused: { reason: 'header', field },
    });
  });

  it('refuses a cut gzip, values past or short of the header’s length, and a value that is not finite', async () => {
    expect(
      await templateSpace(warp.slice(0, warp.byteLength / 2), brain(), VOXEL_TO_WORLD),
    ).toEqual({
      refused: { reason: 'gzip' },
    });
    const whole = warpBytes(affine, FIRST);
    const longer = new Uint8Array(whole.length + 4);
    longer.set(whole);
    for (const bytes of [longer, whole.subarray(0, whole.length - 4)]) {
      expect(await templateSpace(gzipped(bytes), brain(), VOXEL_TO_WORLD)).toEqual({
        refused: { reason: 'size' },
      });
    }
    new DataView(whole.buffer).setFloat32(352 + 4 * 1000, Number.NaN, true);
    expect(await templateSpace(gzipped(whole), brain(), VOXEL_TO_WORLD)).toEqual({
      refused: { reason: 'range' },
    });
  });
});
