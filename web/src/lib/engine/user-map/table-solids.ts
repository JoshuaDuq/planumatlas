import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import type { MeshBVH } from 'three-mesh-bvh';
import type { Region } from '../../types/index.ts';
import type { BrainAtlas } from '../model/brain-atlas.ts';
import { anatomicalMatrixWorld } from '../model/explode.ts';
import { copyGeometry } from '../model/geometry-jobs.ts';
import type { GeometryCopy } from '../model/geometry-worker.ts';

/** A closed solid as a worker takes it: its triangles copied, and where the anatomy has it. */
export interface SolidCopy extends GeometryCopy {
  /** The anatomical world matrix (`Matrix4.elements`), however the explode draws the solid. */
  matrix: number[];
}

export function copySolid(solid: Mesh): SolidCopy {
  return { ...copyGeometry(solid.geometry), matrix: anatomicalMatrixWorld(solid).elements.slice() };
}

/** The solid again, with the BVH the page builds for it (`indirect`), for `regionPoints` off the page. */
export function solidFrom(
  { matrix, position, index, drawRange, groups }: SolidCopy,
  Tree: typeof MeshBVH,
): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  if (index) geometry.setIndex(new BufferAttribute(index, 1));
  geometry.setDrawRange(drawRange.start, drawRange.count);
  for (const { start, count, materialIndex } of groups)
    geometry.addGroup(start, count, materialIndex);
  geometry.boundsTree = new Tree(geometry, { indirect: true });
  const solid = new Mesh(geometry);
  solid.matrixAutoUpdate = false;
  solid.matrix.fromArray(matrix);
  solid.matrixWorldNeedsUpdate = true;
  return solid;
}

/**
 * The table's rows in the manifest's order, each with its solids copied: every parcel of the shown
 * atlas, with its ribbon solid, and every structure of the shown level, with its meshes.
 */
export function tableRows(
  atlas: Pick<BrainAtlas, 'layers' | 'manifest' | 'settings'>,
  wedges: readonly Mesh[],
): { regions: Region[]; solids: SolidCopy[][]; transfer: ArrayBuffer[] } {
  const id = atlas.settings.atlas;
  const byRegion = new Map<string, Mesh[]>();
  const structures = (atlas.layers.get(atlas.settings.detail)?.meshes ?? []).filter(
    ({ userData }) => userData['kind'] === 'structure',
  );
  for (const solid of [...structures, ...wedges]) {
    const region = solid.userData['region_id'] as string;
    byRegion.set(region, [...(byRegion.get(region) ?? []), solid]);
  }
  // The medial wall has a ribbon solid but is no region of the atlas.
  const regions = atlas.manifest.regions.filter(
    ({ id: region, kind, atlas: of }) =>
      (kind === 'structure' && byRegion.has(region)) || (kind === 'cortex' && of === id),
  );
  const solids = regions.map((region) => (byRegion.get(region.id) ?? []).map(copySolid));
  const transfer = solids
    .flat()
    .flatMap(({ position, index }) =>
      index ? [position.buffer, index.buffer] : [position.buffer],
    ) as ArrayBuffer[];
  return { regions, solids, transfer };
}
