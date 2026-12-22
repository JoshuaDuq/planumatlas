import { describe, expect, test, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import type { Region } from '../../types/index.ts';
import { rasToWorld } from '../slices/coordinates.ts';
import { inSight, nearestHit, raycastWithBvh, seenAt } from './picking.ts';
import { freshMatrices } from './ray-batch.ts';
import type { AtlasMesh } from './layers.ts';
import type { StageHit } from './picking.ts';

const region = (id: string): Region => ({ id, label: id, hemisphere: 'left', kind: 'structure' });
const regions = new Map(['a', 'b'].map((id) => [id, region(id)]));
const meshOf = (id: string) => {
  const mesh = new Mesh() as unknown as AtlasMesh;
  mesh.userData = { region_id: id };
  return mesh;
};

describe('inSight', () => {
  // The camera 0.5 m along +z looks at the origin, where the name stands.
  const camera = new PerspectiveCamera();
  camera.position.set(0, 0, 0.5);
  camera.lookAt(0, 0, 0);
  const point: [number, number, number] = [0, 0, 0];
  const at = rasToWorld(point);
  const reach = at.distanceTo(new Vector3(0, 0, 0.5));
  /** Whether a's name stands in sight when the first thing its ray meets is `hit`, at its point unless said. */
  const sees = (hit: Partial<StageHit>, distance = reach) =>
    inSight([{ id: 'a', point }], {
      regions,
      meshes: [meshOf('a'), meshOf('b')],
      camera,
      size: { width: 100, height: 100 },
      intersect: () => ({ point: at, distance, ...hit }) as StageHit,
    })[0];

  test('a name meeting its own region is in sight; one behind something nearer is not', () => {
    expect(sees({ object: meshOf('a') })).toBe(true);
    expect(sees({ region: regions.get('a')! })).toBe(true);
    expect(sees({ object: meshOf('b') }, reach / 2)).toBe(false);
  });

  test('a surface met at the point is in sight whichever region’s triangle the ray meets; a cut face is not', () => {
    // The edge two regions share.
    expect(sees({ object: meshOf('b') })).toBe(true);
    // A cut moved along its normal: the face at the carried point now shows another region, or none.
    expect(sees({ region: regions.get('b')! })).toBe(false);
    expect(sees({ region: null })).toBe(false);
  });
});

describe('nearestHit', () => {
  // Two unit cubes on the ray's line: the near one from 0.5 to 1.5 along it, the far one from 2.5 to 3.5.
  const staged = () => {
    const raycast = raycastWithBvh({ MeshBVH, acceleratedRaycast } as never);
    const meshes = [-1, -3].map((z) => {
      const mesh = new Mesh(new BoxGeometry(1, 1, 1)) as unknown as AtlasMesh;
      mesh.position.set(0, 0, z);
      mesh.updateMatrixWorld();
      mesh.raycast = raycast;
      return mesh;
    }) as [AtlasMesh, AtlasMesh];
    const raycaster = new Raycaster(new Vector3(0, 0, 0), new Vector3(0, 0, -1));
    raycaster.firstHitOnly = true;
    const indexed = () => meshes.map((mesh) => Boolean(mesh.geometry.boundsTree));
    return { meshes, raycaster, indexed };
  };

  test('the nearest mesh answers, and the one behind its hit is not walked', () => {
    const { meshes, raycaster, indexed } = staged();
    const hit = nearestHit(raycaster, [meshes[1], meshes[0]], []);
    expect(hit?.object).toBe(meshes[0]);
    expect(hit?.distance).toBeCloseTo(0.5);
    expect(indexed()).toEqual([true, false]);
  });

  test('a ray that stops short of a mesh neither walks it nor builds its BVH', () => {
    const { meshes, raycaster, indexed } = staged();
    raycaster.far = 0.4;
    expect(nearestHit(raycaster, meshes, [])).toBeNull();
    expect(indexed()).toEqual([false, false]);

    // Past the near cube's far side and short of the far cube: the near one alone is walked.
    raycaster.set(new Vector3(0, 0, -1.6), new Vector3(0, 0, -1));
    raycaster.far = 0.5;
    expect(nearestHit(raycaster, meshes, [])).toBeNull();
    expect(indexed()).toEqual([false, false]);
  });

  test('a ray that reaches a mesh finds what a ray without the limit finds within it', () => {
    for (const far of [0.5, 0.6, 2, 2.5, 3, 10]) {
      const { meshes, raycaster } = staged();
      raycaster.far = far;
      const hit = nearestHit(raycaster, meshes, []);
      expect(hit?.object).toBe(meshes[0]);
      expect(hit?.distance).toBeCloseTo(0.5);
    }
    // A ray that starts inside a mesh's box has reached it, however short: that mesh is walked.
    const { meshes, raycaster, indexed } = staged();
    raycaster.set(new Vector3(0, 0, -1), new Vector3(0, 0, -1));
    raycaster.far = 0.1;
    expect(nearestHit(raycaster, meshes, [])).toBeNull();
    expect(indexed()).toEqual([true, false]);
  });
});

describe('a batch of rays', () => {
  // A cube 0.2 m wide, seen from 0.5 m along +z on a stage of 100 × 100.
  const staged = () => {
    const mesh = new Mesh(new BoxGeometry(0.2, 0.2, 0.2)) as unknown as AtlasMesh;
    mesh.userData = { region_id: 'a' };
    const group = new Group().add(mesh);
    const camera = new PerspectiveCamera();
    camera.position.set(0, 0, 0.5);
    const walks = vi.spyOn(group, 'updateMatrixWorld');
    const look = (points: { x: number; y: number }[]) =>
      seenAt(points, {
        regions,
        camera,
        size: { width: 100, height: 100 },
        intersect: (raycaster) => {
          freshMatrices(group);
          return nearestHit(raycaster, [mesh], []);
        },
      }).map((seen) => seen?.id ?? null);
    return { mesh, group, look, walks };
  };
  const centre = { x: 50, y: 50 };
  const corner = { x: 2, y: 2 };

  test('works out the matrices once, and each ray still answers for itself', () => {
    const { look, walks } = staged();
    expect(look([centre, corner, centre])).toEqual(['a', null, 'a']);
    expect(walks).toHaveBeenCalledTimes(1);
  });

  test('finds what moved since the batch before', () => {
    const { mesh, look } = staged();
    expect(look([centre, corner])).toEqual(['a', null]);
    mesh.position.set(1, 0, 0);
    expect(look([centre, corner])).toEqual([null, null]);
  });

  test('ends with its last ray, though one failed: a ray cast alone finds what moved', () => {
    const { group, walks } = staged();
    expect(() =>
      inSight([{ id: 'unknown', point: [0, 0, 0] }], {
        regions,
        meshes: [],
        camera: new PerspectiveCamera(),
        size: { width: 100, height: 100 },
        intersect: () => null,
      }),
    ).toThrow('Unknown region');
    freshMatrices(group);
    freshMatrices(group);
    expect(walks).toHaveBeenCalledTimes(2);
  });
});
