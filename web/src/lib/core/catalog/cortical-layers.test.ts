import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Region } from '../../types/index.ts';
import { cellsOf, validateCorticalLayers, type CorticalLayers } from './cortical-layers.ts';
import { asRegion } from './test-support.ts';

const regions = new Map<string, Region>([
  ['julich:left:4', asRegion({ atlas: 'julich', kind: 'cortex' })],
  ['julich:left:0', asRegion({ atlas: 'julich', kind: 'non-region' })],
  ['hcp-mmp:left:8', asRegion({ atlas: 'hcp-mmp', kind: 'cortex' })],
]);
const data = (): CorticalLayers => ({
  id: 'cortical-layers',
  layers: ['I', 'II', 'III', 'IV', 'V', 'VI'],
  cells: {
    datasets: [
      {
        key: 'Motor_4a',
        area: 'Area 4a (PreCG)',
        doi: 'https://doi.org/d',
        patches: 9,
        mean: [30.5, 79.5, 50.3, 49.9, 45.8, 43.8],
        sd: [9.5, 23.7, 12.3, 24.5, 8.7, 7.9],
      },
    ],
    regions: { 'julich:left:4': 'Motor_4a' },
  },
});

test('INSP-58 · a Julich-Brain area reads the cells counted in it; any other region reads none', () => {
  const layers = validateCorticalLayers(data(), regions);
  assert.equal(cellsOf(layers, 'julich:left:4')!.area, 'Area 4a (PreCG)');
  assert.equal(cellsOf(layers, 'hcp-mmp:left:8'), null);
  assert.equal(cellsOf(null, 'julich:left:4'), null);
});

test('INSP-58 · the file is refused when it names no Julich-Brain area or lacks six densities', () => {
  const broken: ((value: CorticalLayers) => void)[] = [
    (value) => value.layers.reverse(),
    (value) => (value.cells.regions['hcp-mmp:left:8'] = 'Motor_4a'),
    (value) => (value.cells.regions['julich:left:0'] = 'Motor_4a'),
    (value) => (value.cells.regions['julich:left:4'] = 'Area_44'),
    (value) => (value.cells.datasets[0]!.mean = [1, 2, 3]),
    (value) => (value.cells.datasets[0]!.sd[0] = -1),
    (value) => (value.cells.datasets[0]!.patches = 1),
    (value) => (value.cells.datasets[0]!.doi = 'pmid:1'),
    (value) => value.cells.datasets.push(value.cells.datasets[0]!),
  ];
  for (const breaking of broken) {
    const value = data();
    breaking(value);
    assert.throws(
      () => validateCorticalLayers(value, regions),
      /Invalid cortical/,
      breaking.toString(),
    );
  }
});
