import { describe, expect, it } from 'vitest';
import { eachPiece } from './pieces.ts';

describe('eachPiece', () => {
  it('joins voxels that share a face, and neither an edge nor the end of a row with the next', () => {
    const mask = new Uint8Array(4 * 3 * 3);
    const at = (x: number, y: number, z: number) => x + 4 * (y + 3 * z);
    // A piece along each axis, a voxel across an edge from it, and one after the end of its row.
    const joined = [at(2, 0, 0), at(3, 0, 0), at(3, 0, 1), at(3, 1, 1)];
    const apart = [at(0, 1, 0), at(2, 2, 1)];
    for (const v of [...joined, ...apart]) mask[v] = 1;
    const pieces: number[][] = [];
    eachPiece(mask, [4, 3, 3], (piece) => pieces.push([...piece].sort((a, b) => a - b)));
    expect(pieces).toEqual([joined, ...apart.map((v) => [v])]);
  });
});
