import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import template from './template.json';
import { templateTopology } from './topology.ts';

const digest = (array: Int32Array | Float32Array) =>
  createHash('sha256')
    .update(new Uint8Array(array.buffer, array.byteOffset, array.byteLength))
    .digest('hex')
    .slice(0, 16);

describe('templateTopology', () => {
  const { inputs, levels } = templateTopology(template.base_faces);

  it('grows the template to TopoFit’s 245,762 vertices, a closed surface at every level', () => {
    expect(levels.map(({ nv }) => nv)).toEqual([62, 242, 962, 3842, 15362, 61442, 245762]);
    for (const [r, { nv, faces }] of levels.entries()) {
      const edges = r < 6 ? inputs[`edges_${r}`]!.dims[0]! : (faces.length / 3) * 1.5;
      expect(nv - edges + faces.length / 3).toBe(2);
    }
  });

  // Digests of the tables the browser port checked equal to deepsurfer's own (topofit-port check.mjs).
  it('builds the graph tables deepsurfer built', () => {
    expect(digest(levels[6]!.faces)).toBe('3a573d25fa398ac1');
    expect(digest(inputs.neighbor_table_6!.data)).toBe('c67fc8e2da52029a');
    expect(digest(inputs.pool_table_5!.data)).toBe('23ca282e7c22b8eb');
    expect(digest(inputs.edges_5!.data)).toBe('77228a1f2c4b7296');
    expect(digest(inputs.edge_count_6!.data)).toBe('dea50d3759b72d4a');
  });
});
