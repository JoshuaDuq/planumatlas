import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import type { Measures } from '../src/scan.ts';
import { crossing, type Plane, PLANES, type Section, STEP_MM } from '../src/section.ts';

export interface Solid {
  id: string;
  /** Vertices in steps of `STEP_MM`. */
  steps: Int16Array;
  index: Uint32Array;
}

const pack = (bytes: Uint8Array) => gzipSync(bytes, { level: 9 }).toString('base64');

/**
 * Writes every whole-millimetre section of the scan to `<plane>/<at>.json`, with the cuts of all
 * the cortical solids. A server then reads one file, and holds neither the scan nor the solids.
 */
export function writePlanes(
  folder: URL,
  { from, size }: Measures['scan'],
  scan: Uint8Array,
  parcels: Uint8Array,
  solids: Solid[],
) {
  rmSync(folder, { recursive: true, force: true });
  const surfaces = solids.map(({ id, steps, index }) => ({
    id,
    points: Float32Array.from(steps, (step) => step * STEP_MM),
    index,
  }));
  let bytes = 0;
  for (const [plane, { normal, across, up }] of Object.entries(PLANES)) {
    mkdirSync(new URL(`${plane}/`, folder), { recursive: true });
    const ends = ([axis, sign]: [number, number]): [number, number] => {
      const [low, high] = [from[axis]!, from[axis]! + size[axis]! - 1];
      return sign > 0 ? [low, high] : [-high, -low];
    };
    const [left, right] = ends(across);
    const [bottom, top] = ends(up);
    for (let at = from[normal]!; at < from[normal]! + size[normal]!; at++) {
      const pixels = new Uint8Array((right - left + 1) * (top - bottom + 1));
      const names = new Uint8Array(pixels.length);
      const voxel = [0, 0, 0];
      voxel[normal] = at - from[normal]!;
      let pixel = 0;
      for (let y = top; y >= bottom; y--) {
        voxel[up[0]] = up[1] * y - from[up[0]]!;
        for (let x = left; x <= right; x++) {
          voxel[across[0]] = across[1] * x - from[across[0]]!;
          const place = voxel[0]! + size[0] * (voxel[1]! + size[1] * voxel[2]!);
          names[pixel] = parcels[place]!;
          pixels[pixel++] = scan[place]!;
        }
      }
      const section: Section = {
        plane: plane as Plane,
        at,
        across: [left, right],
        up: [bottom, top],
        pixels: pack(pixels),
        parcels: pack(names),
        cuts: Object.fromEntries(
          surfaces.map(({ id, points, index }) => {
            const segments = crossing(points, index, plane as Plane, at);
            const steps = Int16Array.from(segments, (mm) => Math.round(mm / STEP_MM));
            return [id, pack(new Uint8Array(steps.buffer))];
          }),
        ),
      };
      const json = JSON.stringify(section);
      bytes += json.length;
      writeFileSync(new URL(`${plane}/${at}.json`, folder), json);
    }
  }
  return bytes;
}
