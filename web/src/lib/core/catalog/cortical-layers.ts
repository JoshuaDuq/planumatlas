import type { Region } from '../../types/index.ts';

/** The six cortical layers, from the pial surface in. */
export const LAYERS = ['I', 'II', 'III', 'IV', 'V', 'VI'] as const;

/**
 * Cell densities by cortical layer in BigBrain, one post-mortem brain (`manifest.cortical_layers` file).
 * EBRAINS counted the cells in image patches of twelve Julich-Brain areas, their layers drawn by hand;
 * an area's densities reach its region by name.
 */
export interface CorticalLayers {
  id: 'cortical-layers';
  layers: string[];
  cells: {
    datasets: CellDataset[];
    /** Region id to the dataset measured in its Julich-Brain area. */
    regions: Record<string, string>;
  };
}

export interface CellDataset {
  key: string;
  /** The Julich-Brain area the patches were cut from. */
  area: string;
  doi: string;
  patches: number;
  /** Cells per (0.1 mm)³ in each layer: the mean and SD over the patches. */
  mean: number[];
  sd: number[];
}

const sixDensities = (values: unknown) =>
  Array.isArray(values) &&
  values.length === LAYERS.length &&
  values.every((value) => typeof value === 'number' && value >= 0);

/** The published file, checked against the regions it names: each a cortical area of Julich-Brain. */
export function validateCorticalLayers(
  data: CorticalLayers,
  regions: ReadonlyMap<string, Region>,
): CorticalLayers {
  if (data?.id !== 'cortical-layers' || data.layers?.join() !== LAYERS.join()) {
    throw new Error('Invalid cortical layers.');
  }
  const { datasets, regions: areas } = data.cells;
  const keys = new Set(datasets.map((dataset) => dataset.key));
  const area = (id: string) => {
    const region = regions.get(id);
    return region?.kind === 'cortex' && region.atlas === 'julich';
  };
  if (
    keys.size !== datasets.length ||
    datasets.some(
      (dataset) =>
        !dataset.doi.startsWith('https://doi.org/') ||
        !(dataset.patches >= 2) ||
        !sixDensities(dataset.mean) ||
        !sixDensities(dataset.sd),
    ) ||
    Object.entries(areas).some(([id, key]) => !keys.has(key) || !area(id))
  ) {
    throw new Error('Invalid cortical cell counts.');
  }
  return data;
}

/** The cell counts measured in a region's Julich-Brain area, or null. */
export function cellsOf(data: CorticalLayers | null, regionId: string): CellDataset | null {
  const key = data?.cells.regions[regionId];
  return key ? data!.cells.datasets.find((dataset) => dataset.key === key)! : null;
}
