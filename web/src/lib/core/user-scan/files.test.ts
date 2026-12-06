import { readFile } from 'node:fs/promises';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Box3, Mesh, Vector3 } from 'three';
import { BrainAtlas } from '../../engine/model/brain-atlas.ts';
import { readManifest } from '../../engine/model/test-support.ts';
import { loadVolume, type VolumeFile } from '../../engine/slices/volume.ts';
import { SCAN_ANATOMY, serveLocalAnatomy } from '../assets/local-anatomy.ts';
import { buildAnatomy, GRID, type AtlasLayers } from './anatomy.ts';
import { FSAVERAGE_ATLASES, type AtlasLabels } from './fsaverage/read.ts';
import { scanFiles, type Companion, type ScanSources } from './files.ts';
import type { ScanStatistics } from './statistics.ts';
import type { Hemisphere } from './topofit/preprocess.ts';
import type { TopoFitSurfaces } from './topofit/surfaces.ts';

const ORIGIN = 'https://planum.test/';
const BASE = new URL(`models/${SCAN_ANATOMY}/`, ORIGIN);
const [NX, NY] = GRID;

/**
 * Two hemispheres on the conformed grid: a white-matter ball in a cortex shell split front and back
 * between two Desikan parcels, around a thalamus. Left is i > 128, front k > 128.
 */
function syntheticScan() {
  const codes = new Uint16Array(GRID[0] * GRID[1] * GRID[2]);
  const t1 = new Uint8Array(codes.length);
  const hemispheres = [
    { centre: 168, white: 2, thalamus: 10, cortex: 1000 },
    { centre: 88, white: 41, thalamus: 49, cortex: 2000 },
  ];
  for (const { centre, white, thalamus, cortex } of hemispheres) {
    for (let k = 100; k < 156; k++)
      for (let j = 100; j < 156; j++)
        for (let i = centre - 28; i < centre + 28; i++) {
          const r = Math.hypot(i - centre, j - 128, k - 128);
          const at = i + NX * (j + NY * k);
          if (r <= 6) [codes[at], t1[at]] = [thalamus, 120];
          else if (r <= 18) [codes[at], t1[at]] = [white, 144];
          else if (r <= 23) [codes[at], t1[at]] = [cortex + (k >= 128 ? 28 : 11), 96];
        }
  }
  return { codes, t1 };
}

/** A unit sphere: the icosahedron's faces split in four `levels` times. */
function icosphere(levels: number) {
  const g = (1 + Math.sqrt(5)) / 2;
  const vertices = [
    [-1, g, 0],
    [1, g, 0],
    [-1, -g, 0],
    [1, -g, 0],
    [0, -1, g],
    [0, 1, g],
    [0, -1, -g],
    [0, 1, -g],
    [g, 0, -1],
    [g, 0, 1],
    [-g, 0, -1],
    [-g, 0, 1],
  ].map((v) => v.map((x) => x / Math.hypot(...v)));
  let faces = [
    0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1,
    8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
  ];
  for (let level = 0; level < levels; level++) {
    const middle = new Map<string, number>();
    const split = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!middle.has(key)) {
        const m = vertices[a]!.map((x, k) => x + vertices[b]![k]!);
        vertices.push(m.map((x) => x / Math.hypot(...m)));
        middle.set(key, vertices.length - 1);
      }
      return middle.get(key)!;
    };
    faces = faces.flatMap((_, f) => {
      if (f % 3) return [];
      const [a, b, c] = faces.slice(f, f + 3) as [number, number, number];
      const [ab, bc, ca] = [split(a, b), split(b, c), split(c, a)];
      return [a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca];
    });
  }
  return { vertices, faces: Uint32Array.from(faces) };
}

const readJson = async <T>(file: string) =>
  JSON.parse(
    await readFile(new URL(`../../../../../public/models/cdmd/${file}`, import.meta.url), 'utf8'),
  ) as T;

const decoded = <T>(files: Map<string, ArrayBuffer>, file: string) =>
  JSON.parse(new TextDecoder().decode(files.get(file))) as T;
let files: Map<string, ArrayBuffer>;
const json = <T>(file: string) => decoded<T>(files, file);

const STATISTICS: ScanStatistics = {
  schema_version: 1,
  input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1.2] },
  cortex: 'no-webgpu',
  seconds: { segmentation: 30, surfaces: null, registration: null, building: 4 },
  surfaces: null,
  registration: null,
};
// A fitted scan whose right hemisphere left a fold, which no test scan did.
const FOLDED: ScanStatistics = {
  ...STATISTICS,
  cortex: 'fitted',
  surfaces: {
    left: { white_mm2: 80_000, pial_mm2: 190_000, vertices: 642 },
    right: { white_mm2: 81_000, pial_mm2: 191_000, vertices: 642 },
  },
  registration: {
    left: { distance_error_percent: 18, folds: 0 },
    right: { distance_error_percent: 18, folds: 1 },
  },
};

/** The companions a scan reads from the default anatomy, CDMD here. */
async function companions(): Promise<Omit<ScanSources, 'codes' | 't1' | 'anatomy'>> {
  const manifest = await readManifest('cdmd');
  const companion = async (entry: { file: string }): Promise<Companion<never>> => ({
    entry,
    data: await readJson<never>(entry.file),
  });
  return {
    appearance: manifest.appearance as never,
    domains: await companion(manifest.neuropsych_domains!),
    disorders: await companion(manifest.disorder_effects!),
    segmentation: 'Synthetic labels',
    statistics: () => STATISTICS,
  };
}

const serve = (built: Map<string, ArrayBuffer>) => {
  const entry = { id: SCAN_ANATOMY, label: 'Your scan', manifest: `${SCAN_ANATOMY}/manifest.json` };
  serveLocalAnatomy(entry as never, BASE, built);
};

// The model resolves its manifest against the page; the config unstubs globals before each test.
beforeEach(() => vi.stubGlobal('location', new URL(ORIGIN)));

beforeAll(async () => {
  const { codes, t1 } = syntheticScan();
  files = await scanFiles({ codes, t1, anatomy: buildAnatomy(codes, t1), ...(await companions()) });
  serve(files);
}, 60_000);

describe('the scan anatomy', () => {
  it('loads through the model as a published anatomy does, every region drawn where it lies', async () => {
    const atlas = await BrainAtlas.load(new URL('manifest.json', BASE), 'desikan');
    try {
      const drawn = new Map<string, Mesh>();
      atlas.group.traverse((object) => {
        if (object instanceof Mesh && object.userData['region_id']) {
          drawn.set(object.userData['region_id'] as string, object);
        }
      });
      expect([...drawn.keys()].sort()).toEqual([
        'aseg:left:10',
        'aseg:right:49',
        'desikan:left:11',
        'desikan:left:28',
        'desikan:right:11',
        'desikan:right:28',
      ]);
      for (const [id, mesh] of drawn) {
        const region = atlas.regions.get(id)!;
        for (const key of ['label', 'hemisphere', 'atlas', 'source_label_id', 'kind'] as const) {
          expect(mesh.userData[key], `${id} ${key}`).toBe(region[key]);
        }
      }
      // World metres: x right, y superior, z posterior. The left thalamus sits 40 mm left of centre.
      const centre = new Box3().setFromObject(drawn.get('aseg:left:10')!).getCenter(new Vector3());
      expect(centre.x).toBeCloseTo(-0.04, 3);
      expect(centre.y).toBeCloseTo(0, 3);
      expect(centre.z).toBeCloseTo(0, 3);
      const front = new Box3()
        .setFromObject(drawn.get('desikan:right:28')!)
        .getCenter(new Vector3());
      expect(front.x).toBeGreaterThan(0.03);
      expect(front.z).toBeLessThan(-0.005);
      expect(atlas.regions.get('aseg:left:10')!.centroid_ras_mm).toEqual([-40, 0, 0]);
      expect(atlas.domains, 'the domain partition validated').not.toBeNull();
      expect(atlas.domains!.region_atlases).toEqual([]);
      expect(atlas.domains!.share_atlases).toEqual(['desikan']);
      expect(atlas.disorders!.regions.every((id) => drawn.has(id))).toBe(true);
    } finally {
      atlas.dispose();
    }
  });

  it('serves the MRI, segmentation and cut volumes their metadata names', async () => {
    const volumes = json<{ mri: VolumeFile; segmentation: VolumeFile }>('volumes.json');
    const tissues = json<{ atlases: { desikan: VolumeFile & { labels: { name: string }[] } } }>(
      'tissue-labels.json',
    );
    const [mri, segmentation, cut] = await Promise.all([
      loadVolume(volumes.mri, BASE),
      loadVolume(volumes.segmentation, BASE),
      loadVolume(tissues.atlases.desikan, BASE),
    ]);
    // The same surface RAS point in each: the left thalamus centre, then the right frontal cortex.
    const at = (volume: typeof mri, ras: [number, number, number]) => {
      const [i, j, k] = volume.voxel(ras).map(Math.round) as [number, number, number];
      return volume.data[i + volume.shape[0] * (j + volume.shape[1] * k)];
    };
    expect(at(mri, [-40, 0, 0])).toBe(120);
    expect(at(segmentation, [-40, 0, 0])).toBe(10);
    expect(at(segmentation, [-40, 20, 0])).toBe(1028);
    const { labels } = tissues.atlases.desikan;
    expect(labels[at(cut, [40, 20, 0])!]!.name).toBe('superiorfrontal');
    expect(labels[at(cut, [-40, 0, 0])!]!.name).toBe('Left-Thalamus-Proper');
  });

  it('names its statistics file in the manifest, which carries the record asked for', () => {
    const { scan_statistics, solid_envelopes } = json<{
      scan_statistics: { file: string; outside_tested: boolean; cortex: string };
      solid_envelopes: { source: string };
    }>('manifest.json');
    expect(json(scan_statistics.file)).toEqual(STATISTICS);
    expect(scan_statistics.outside_tested).toBe(false);
    // The Subject list reads how the cortex was made from the manifest, without the record.
    expect(scan_statistics.cortex).toBe('no-webgpu');
    expect(solid_envelopes.source).toMatch(/^Marching cubes/);
  });
});

describe('a scan with fitted surfaces', () => {
  /**
   * fsaverage's atlases on each hemisphere's shell, as CDMD records them: per atlas, its last
   * region on the front, its first behind, and its first non-region on the medial side. Schaefer's
   * front is a Default parcel, its back a visual one.
   */
  let fitted: Map<string, ArrayBuffer>;
  let picks: Record<string, { front: string; back: string; medial: string; wall: string }>;
  const SIDE = { lh: 'left', rh: 'right' } as const;

  beforeAll(async () => {
    const { codes, t1 } = syntheticScan();
    const manifest = await readManifest('cdmd');
    const { vertices, faces } = icosphere(3);
    const surfaces = {} as TopoFitSurfaces;
    const labels = {} as Record<Hemisphere, AtlasLabels>;
    picks = {};
    for (const [hemi, side] of Object.entries(SIDE) as [Hemisphere, 'left' | 'right'][]) {
      const centre = side === 'left' ? -40 : 40;
      const shell = (radius: number) =>
        Float32Array.from(
          vertices.flatMap(([x, y, z]) => [centre + radius * x!, radius * y!, radius * z!]),
        );
      surfaces[hemi] = { white: shell(18.5), pial: shell(23), faces };
      labels[hemi] = Object.fromEntries(
        FSAVERAGE_ATLASES.map((atlas) => {
          const own = manifest.regions.filter((r) => r.atlas === atlas && r.hemisphere === side);
          const cortex = own.filter((r) => r.kind === 'cortex');
          const [back, front] = [cortex[0]!, cortex.at(-1)!];
          const medial = own.find((r) => r.kind !== 'cortex')!;
          picks[`${atlas}:${side}`] = {
            front: front.id,
            back: back.id,
            medial: medial.id,
            wall: medial.source_name!,
          };
          return [
            atlas,
            Int16Array.from(vertices, ([x, y]) =>
              (side === 'left' ? x! : -x!) > 0.8
                ? medial.source_label_id!
                : y! > 0
                  ? front.source_label_id!
                  : back.source_label_id!,
            ),
          ];
        }),
      ) as AtlasLabels;
    }
    const layers: AtlasLayers = {
      labels,
      atlases: manifest.atlases.map(({ id, label, citation, annotation, license_file }) => ({
        id,
        label,
        citation,
        annotation,
        license_file,
      })),
      regions: manifest.regions,
      networks: (await readJson<{ networks: AtlasLayers['networks'] }>('manifest.json')).networks,
    };
    fitted = await scanFiles({
      codes,
      t1,
      anatomy: buildAnatomy(codes, t1, surfaces, layers),
      ...(await companions()),
      statistics: () => FOLDED,
    });
    serve(fitted);
  }, 60_000);

  it('warns in its manifest when the registration went past the test scans, and names TopoFit’s envelopes', () => {
    const { scan_statistics, solid_envelopes } = decoded<{
      scan_statistics: { outside_tested: boolean; cortex: string };
      solid_envelopes: { source: string };
    }>(fitted, 'manifest.json');
    expect(scan_statistics.outside_tested).toBe(true);
    expect(scan_statistics.cortex).toBe('fitted');
    expect(solid_envelopes.source).toBe('TopoFit’s pial and white surfaces of each hemisphere');
  });

  it('publishes each atlas in the default anatomy’s order, with its networks and domain tables', async () => {
    const manifest = decoded<{ atlases: { id: string }[]; networks: { id: string } }>(
      fitted,
      'manifest.json',
    );
    expect(manifest.atlases.map(({ id }) => id)).toEqual([
      'destrieux',
      'hcp-mmp',
      'julich',
      'schaefer',
      'desikan',
    ]);
    expect(manifest.networks.id).toBe('yeo7');
    const atlas = await BrainAtlas.load(new URL('manifest.json', BASE), 'hcp-mmp');
    try {
      const drawn = new Map<string, Mesh>();
      atlas.group.traverse((object) => {
        if (object instanceof Mesh && object.userData['region_id']) {
          drawn.set(object.userData['region_id'] as string, object);
        }
      });
      const right = picks['hcp-mmp:right']!;
      for (const side of ['left', 'right']) {
        const { front, back, medial } = picks[`hcp-mmp:${side}`]!;
        for (const id of [front, back, medial]) expect(drawn.has(id), id).toBe(true);
      }
      // Shares of the parcel's own vertices, read from Schaefer's names.
      expect(atlas.regions.get(right.front)!.networks).toEqual([
        { network: 'Default', fraction: 1 },
      ]);
      expect(atlas.regions.get(right.back)!.networks).toEqual([{ network: 'Vis', fraction: 1 }]);
      expect(atlas.regions.get(right.medial)!.networks).toEqual([]);
      expect(drawn.get(right.front)!.geometry.getAttribute('_network')).toBeDefined();
      // Placed on its ribbon voxels, whose centres sit on whole millimetres.
      const { centroid_ras_mm, anchor_ras_mm } = atlas.regions.get(right.front)!;
      const [r, a, sup] = centroid_ras_mm!;
      expect(Math.hypot(r - 40, a, sup)).toBeLessThan(23);
      expect(a).toBeGreaterThan(10);
      expect(anchor_ras_mm!.every(Number.isInteger)).toBe(true);
      expect(atlas.regions.get(right.medial)!.centroid_ras_mm).toBeUndefined();
      expect(atlas.domains!.region_atlases).toEqual(['julich', 'schaefer']);
      expect(Object.keys(atlas.domains!.regions).some((id) => id.startsWith('hcp-mmp:'))).toBe(
        true,
      );
    } finally {
      atlas.dispose();
    }
  });

  it('labels each cut’s cortical voxels by their nearest surface vertex, in CDMD’s colours', async () => {
    type Table = VolumeFile & {
      labels: { name: string; color: number[]; region_id: string | null }[];
    };
    const tissues = decoded<{ atlases: Record<string, Table> }>(fitted, 'tissue-labels.json');
    const cdmd = await readJson<{ atlases: Record<string, Table> }>('tissue-labels.json');
    for (const id of FSAVERAGE_ATLASES) {
      const { labels } = tissues.atlases[id]!;
      const cut = await loadVolume(tissues.atlases[id]!, BASE);
      const at = (ras: [number, number, number]) => {
        const [i, j, k] = cut.voxel(ras).map(Math.round) as [number, number, number];
        return labels[cut.data[i + cut.shape[0] * (j + cut.shape[1] * k)]!]!;
      };
      const { front, back, wall: wallName } = picks[`${id}:right`]!;
      expect(at([40, 20, 0]).region_id, id).toBe(front);
      expect(at([40, -20, 0]).region_id, id).toBe(back);
      const wall = at([20, 0, 0]);
      expect(wall.region_id, id).toBeNull();
      expect(wall.name, id).toBe(wallName);
      expect(at([-40, 0, 0]).name).toBe('Left-Thalamus-Proper');
      const colours = new Map(cdmd.atlases[id]!.labels.map((l) => [l.region_id, l.color]));
      for (const { region_id, color } of labels.filter(({ region_id }) => region_id)) {
        expect(color, region_id!).toEqual(colours.get(region_id));
      }
    }
  });
});
