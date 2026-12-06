import { describe, expect, it } from 'vitest';
import { VOXEL_TO_SURFACE } from './anatomy.ts';
import { ScanError } from './scan-error.ts';
import { checkPlacement, surfaceAreas } from './scan.ts';

// A right triangle with 10 mm legs (50 mm²) as the white surface, scaled 2× (200 mm²) as the pial.
const white = Float32Array.of(0, 0, 0, 10, 0, 0, 0, 10, 0);
const hemisphere = { white, pial: white.map((value) => value * 2), faces: Uint32Array.of(0, 1, 2) };

describe('surfaceAreas', () => {
  it('measures TopoFit’s millimetre surfaces in mm²', () => {
    expect(surfaceAreas({ lh: hemisphere, rh: hemisphere }).left).toEqual({
      white_mm2: 50,
      pial_mm2: 200,
      vertices: 3,
    });
  });
});

describe('checkPlacement', () => {
  // A sagittal scan whose centre, (176, 256, 256) / 2 voxels, lies at (10, -20, 30) mm.
  const scan = {
    shape: [176, 256, 256] as [number, number, number],
    voxelToWorld: [
      [0, 0, -1, 138],
      [-1, 0, 0, 68],
      [0, -1.2, 0, 183.6],
      [0, 0, 0, 1],
    ],
  };
  // The conformed grid brainchop centres on a point.
  const labels = (centre: number[]) =>
    VOXEL_TO_SURFACE.map((row, axis) =>
      axis < 3 ? [...row.slice(0, 3), row[3] + centre[axis]!] : [...row],
    );

  it('passes labels centred on the scan', () => {
    expect(() => checkPlacement(scan, labels([10, -20, 30]))).not.toThrow();
  });

  it('stops labels centred elsewhere, as a qform apart from the sform places them', () => {
    expect(() => checkPlacement(scan, labels([10, -20, 31]))).toThrow(
      expect.objectContaining({ constructor: ScanError, code: 'placement' }),
    );
  });
});
