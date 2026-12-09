// The reader's scan: its parcels are laid out from the vertices the scan lists, with the real partition code.
import assert from 'node:assert/strict';
import { afterAll, afterEach, test, vi } from 'vitest';
import { BufferAttribute, BufferGeometry, Mesh, MeshPhysicalMaterial } from 'three';
import type { CarriedMap } from '../../core/user-map/carry.ts';
import type { MapSummary } from '../../core/user-map/display.ts';
import type { BrainAtlas } from '../model/brain-atlas.ts';
import { createUserMapUniforms } from './overlay.ts';
import type { UserMapJob, UserMapReply } from './user-map-worker.ts';
import { createUserMap } from './user-map.ts';

// The unit files share one module cache (isolate: false): import this file's modules afresh under its
// mock, and leave none built on it to the next file.
const served = vi.hoisted(() => {
  vi.resetModules();
  return { vertices: new Uint32Array(0), asked: [] as string[] };
});
afterAll(() => {
  vi.resetModules();
});

vi.mock('../../core/assets/asset-cache.ts', () => ({
  fetchAsset: async (url: URL) => {
    served.asked.push(url.href);
    return served.vertices.slice().buffer;
  },
}));

/** Carries every map as each hemisphere's values, a different one at every surface vertex. */
class FakeWorker {
  static jobs: UserMapJob[] = [];
  onmessage: ((event: { data: UserMapReply }) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  postMessage(job: UserMapJob) {
    FakeWorker.jobs.push(job);
    const map: CarriedMap = {
      grid: { shape: [1, 1, 1], origin: [0, 0, 0], spacing: 1 },
      volume: new Float32Array(2),
      cortex: { left: LEFT_VALUES.slice(), right: RIGHT_VALUES.slice() },
    };
    queueMicrotask(() =>
      this.onmessage!({ data: { token: job.token, map, summary: { volumes: 1 } as MapSummary } }),
    );
  }
  terminate() {}
}

// Five surface vertices a hemisphere, in glTF metres; the fourth has no value in the map.
const PIAL = [0, 0, 0, 0.01, 0, 0, 0, 0.01, 0, 0.01, 0.01, 0, 0.02, 0.01, 0];
const LEFT_VALUES = Float32Array.of(10, 11, 12, Number.NaN, 14);
const RIGHT_VALUES = Float32Array.of(20, 21, 22, 23, 24);
// Each parcel's vertices as the scan lists them: whole triangles, a border vertex in both parcels.
const PARCELS = [
  { region: 'left-a', hemisphere: 'left', vertices: [0, 1, 2] },
  { region: 'left-b', hemisphere: 'left', vertices: [4, 2, 3] },
  { region: 'right-a', hemisphere: 'right', vertices: [0, 1, 2] },
  { region: 'right-b', hemisphere: 'right', vertices: [3, 2, 4] },
];
const LISTED = PARCELS.flatMap(({ vertices }) => vertices);

const geometry = (positions: number[]) => {
  const made = new BufferGeometry();
  made.setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3));
  made.setAttribute(
    'normal',
    new BufferAttribute(new Int16Array(positions.length).fill(32767), 3, true),
  );
  made.setIndex([...Array(positions.length / 3).keys()].slice(0, 3));
  return made;
};

function setup(listed: number[] = LISTED) {
  vi.stubGlobal('Worker', FakeWorker);
  served.vertices = Uint32Array.from(listed);
  served.asked = [];
  const meshes = PARCELS.map(({ region, hemisphere, vertices }) => {
    const material = new MeshPhysicalMaterial();
    material.userData['userMapReady'] = [{ value: false }, { value: false }];
    return Object.assign(
      new Mesh(geometry(vertices.flatMap((v) => PIAL.slice(3 * v, 3 * v + 3))), material),
      { userData: { region_id: region, hemisphere } },
    );
  });
  const layers = new Map([['desikan', { meshes }]]);
  const envelopes = ['left', 'right'].flatMap((hemisphere) =>
    (
      [
        ['pial', 0],
        ['white', 0.002],
      ] as const
    ).map(([boundary, depth]) =>
      Object.assign(new Mesh(geometry(PIAL.map((value, i) => (i % 3 === 2 ? depth : value)))), {
        userData: { hemisphere, boundary },
      }),
    ),
  );
  const atlas = Object.assign(new EventTarget(), {
    userMap: createUserMapUniforms(),
    layers,
    manifest: {
      atlases: [
        {
          id: 'desikan',
          native_vertices: { file: 'cortex-desikan.vertices', vertex_count: LISTED.length },
        },
      ],
      // Region by region in this order, another level's region among them.
      regions: [
        { id: 'aseg:thalamus-left', atlas: 'aseg' },
        ...PARCELS.map(({ region }) => ({ id: region, atlas: 'desikan' })),
      ],
      coordinate_spaces: {
        spaces: [
          {
            id: 'scanner',
            native: {
              scale: 1,
              template_to_surface_ras_mm: [
                [1, 0, 0, -3],
                [0, 1, 0, 4],
                [0, 0, 1, -5],
                [0, 0, 0, 1],
              ],
              bounds_ras_mm: [
                [-10, -10, -10],
                [30, 20, 10],
              ],
              scanner: true,
            },
          },
        ],
        unstated: { reads_as: 'scanner' },
      },
      appearance: { tissue: { cortex: '#808080' } },
    },
    settings: { atlas: 'desikan', cutActive: false },
    ensureEnvelopes: async () => envelopes,
    ensureRibbonWedges: async () => [],
  });
  const userMap = createUserMap({
    atlas: atlas as unknown as BrainAtlas,
    sections: { setUserMaps() {} },
    baseUrl: new URL('https://planum.test/models/your-scan/'),
    invalidate() {},
  });
  return { map: userMap.maps[0]!, meshes };
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeWorker.jobs = [];
});

/** Slot 0's (sum, share) at each vertex of a parcel. */
const drawn = (mesh: Mesh) => {
  const values = mesh.geometry.getAttribute('_user_map').array;
  return Array.from({ length: values.length / 4 }, (_, v) => [values[4 * v], values[4 * v + 1]]);
};

test('a scan’s parcels take the map at the surface vertices the scan lists, with no field', async () => {
  const { map, meshes } = setup();
  await map.load(new ArrayBuffer(4), 'unstated', 0);
  assert.deepEqual(served.asked, ['https://planum.test/models/your-scan/cortex-desikan.vertices']);
  const [job] = FakeWorker.jobs as [Extract<UserMapJob, { kind: 'carry' }>];
  assert.equal(job.space, 'scanner');
  assert.equal(job.native?.scanner, true);
  assert.equal(job.field, undefined);
  // Surface RAS millimetres from glTF metres: (x, −z, y).
  assert.deepEqual(Array.from(job.cortex!.left.pial.slice(3, 6)), [10, -0, 0]);
  assert.deepEqual(Array.from(job.cortex!.left.white.slice(3, 6)), [10, -2, 0]);
  assert.deepEqual(
    meshes.map(drawn),
    [
      [10, 11, 12],
      [14, 12, Number.NaN],
      [20, 21, 22],
      [23, 22, 24],
    ].map((values) => values.map((value) => (Number.isNaN(value) ? [0, 0] : [value, 1]))),
  );
});

test('a file that lists too few vertices, or a vertex that is not the parcel’s, is refused', async () => {
  await assert.rejects(
    setup(LISTED.slice(1)).map.load(new ArrayBuffer(4), 'unstated', 0),
    /cortex-desikan\.vertices does not list every vertex of the desikan cortex/,
  );
  const swapped = LISTED.slice();
  [swapped[3], swapped[4]] = [swapped[4]!, swapped[3]!];
  await assert.rejects(
    setup(swapped).map.load(new ArrayBuffer(4), 'unstated', 0),
    /vertex 0 is not where its native surface puts it/,
  );
});
