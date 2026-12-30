import { createHash } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Box3, Mesh, Vector3 } from 'three';
import { BrainAtlas } from '../../engine/model/brain-atlas.ts';
import { cutAtEdges } from '../../engine/model/layers.ts';
import { readManifest } from '../../engine/model/test-support.ts';
import { BrainSections } from '../../engine/slices/sections.ts';
import { loadVolume, type VolumeFile } from '../../engine/slices/volume.ts';
import { tableRows } from '../../engine/user-map/table-solids.ts';
import { SCAN_ANATOMY, serveLocalAnatomy } from '../assets/local-anatomy.ts';
import { en as statisticsEn } from '../i18n/areas/statistics.ts';
import {
  buildAnatomy,
  GRID,
  NEUTRAL_SHADING,
  scanCortices,
  shadeCortex,
  shadedAnatomy,
  type AtlasLayers,
  type ScanAtlas,
} from './anatomy.ts';
import { FSAVERAGE_ATLASES, type AtlasLabels } from './fsaverage/read.ts';
import { annotationName } from './annotation.ts';
import { stubOcclusionWorkers } from './occlusion-test-support.ts';
import { annotationNames } from './annotation-test-support.ts';
import { EXPORT_LABELS, EXPORT_T1, scanExport } from './export.ts';
import { readScan } from './scan.ts';
import { mghToNifti } from './mgh.ts';
import {
  PROVENANCE_FILE,
  PROVENANCE_SCHEMA,
  vertexSurfaceFile,
  type ScanProvenance,
} from './provenance.ts';
import { version } from '../../../../package.json';
import { scanFiles, wholeFiles, type ScanSources } from './files.ts';
import {
  companions,
  glbField,
  GRID_TO_SCANNER,
  icosphere,
  readJson,
  syntheticScan,
} from './files-test-support.ts';
import { readGlb } from './glb.ts';
import type { ScanQuality } from './quality.ts';
import { GROUP_TABLES } from './tables.ts';
import type {
  BodyMap,
  CoordinateSpaces,
  CorticalThickness,
  LanguageNetwork,
  ManifestAtlas,
  Networks17,
  Region,
} from '../../types/index.ts';
import { readNetworks17Shares } from '../catalog/networks-17.ts';
import { validateStimulationFtract } from '../catalog/stimulation-ftract.ts';
import type { StimulationFtract } from '../catalog/stimulation-ftract.ts';
import { validateCorticalLayers, type CorticalLayers } from '../catalog/cortical-layers.ts';
import { partnersOf, type FunctionalConnectivity } from '../catalog/functional-connectivity.ts';
import type { FunctionalRegions } from '../catalog/functional-regions.ts';
import type { NeurosynthTerms } from '../catalog/neuropsych-domains.ts';
import type { CabNpPartition } from '../catalog/networks.ts';
import type { StimulationResponses } from '../catalog/stimulation-responses.ts';
import { UNSTATED, nativeSpace, placeNative, readIn, scannerSpace } from '../coordinates/spaces.ts';
import { carryVolume } from '../user-map/carry.ts';
import { nativeInverse } from '../user-map/inverse-field.ts';
import { readNifti } from '../user-map/nifti.ts';
import { readSurface } from './register/surface-file.ts';
import {
  STATISTICS_FILE,
  VERTEX_SULC_FILE,
  VERTEX_THICKNESS_FILE,
  vertexLabelsFile,
  type ScanStatistics,
} from './statistics.ts';
import { readZip } from './zip-test-support.ts';
import type { Hemisphere } from './topofit/preprocess.ts';
import type { TopoFitSurfaces } from './topofit/surfaces.ts';

const ORIGIN = 'https://planum.test/';
const BASE = new URL(`models/${SCAN_ANATOMY}/`, ORIGIN);

const decoded = <T>(files: Map<string, ArrayBuffer>, file: string) =>
  JSON.parse(new TextDecoder().decode(files.get(file))) as T;
let files: Map<string, ArrayBuffer>;
const json = <T>(file: string) => decoded<T>(files, file);

const STATISTICS: Omit<ScanStatistics, 'quality'> = {
  schema_version: 1,
  input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1.2] },
  white_to_cortex: 1.5,
  cortex: 'no-webgpu',
  seconds: { segmentation: 30, surfaces: null, registration: null, building: 4 },
  surfaces: null,
  unparcelled: null,
  thickness: null,
  registration: null,
  volumes: {},
  gray_volumes: null,
  surface_measures: null,
};
// A fitted scan whose right hemisphere left a fold, which no test scan did.
const FOLDED: Omit<ScanStatistics, 'quality'> = {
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

// A cortex meshed from the labels: no surface to read the contrast along, none before correction.
const QUALITY: ScanQuality = {
  contrast: { absent: 'meshed' },
  cnr: { absent: 'scan' },
  wm_snr: { absent: 'scan' },
  euler: { absent: 'meshed' },
  defects: { absent: 'meshed' },
};

/** A scan's files of its first view and of its measures, as one. */
const built = async (sources: ScanSources) =>
  wholeFiles(await scanFiles(sources), { quality: QUALITY });

/** What a scan is built from beside its labels: CDMD's companions, and this test's own records. */
const sources = async (): Promise<Omit<ScanSources, 'codes' | 't1' | 'anatomy'>> => ({
  ...(await companions()),
  voxelToWorld: GRID_TO_SCANNER,
  segmentation: 'Synthetic labels',
  statistics: () => STATISTICS,
});

const gunzipped = (bytes: Uint8Array) =>
  new Response(
    new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer();

const serve = (built: Map<string, ArrayBuffer>) => {
  const entry = { id: SCAN_ANATOMY, label: 'Your scan', manifest: `${SCAN_ANATOMY}/manifest.json` };
  serveLocalAnatomy(entry as never, BASE, built);
};

// The model resolves its manifest against the page; the config unstubs globals before each test.
beforeEach(() => vi.stubGlobal('location', new URL(ORIGIN)));

beforeAll(async () => {
  const { codes, t1 } = syntheticScan();
  files = await built({ codes, t1, anatomy: buildAnatomy(codes, t1), ...(await sources()) });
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
      // A function's profile names each lesion check's parcels: none the scan lacks is kept, and
      // the checks that list no parcel are.
      const checks = Object.values(
        atlas.domains!.lesion_checks as Record<string, { mappings: { region: string }[] }[]>,
      ).flat();
      expect(
        checks.flatMap(({ mappings }) => mappings).every(({ region }) => drawn.has(region)),
      ).toBe(true);
      expect(checks.filter(({ mappings }) => mappings.length === 0)).toHaveLength(3);
      // Attention's five checks all name Destrieux parcels, which this scan does not carry.
      expect(atlas.domains!.lesion_checks['attention']).toEqual([]);
      expect(
        (atlas.domains!['lesion_checks_elsewhere'] as Record<string, number>)['attention'],
      ).toBe(5);
      expect(atlas.disorders!.regions.every((id) => drawn.has(id))).toBe(true);
    } finally {
      atlas.dispose();
    }
  });

  it('carries no sulcal depth on a cortex meshed from the labels: no range, and the neutral value', async () => {
    expect(json<{ appearance: object }>('manifest.json').appearance).not.toHaveProperty(
      'field_ranges',
    );
    expect(files.has(VERTEX_SULC_FILE)).toBe(false);
    const atlas = await BrainAtlas.load(new URL('manifest.json', BASE), 'desikan');
    try {
      const depths = new Set<number>();
      atlas.group.traverse((object) => {
        if (!(object instanceof Mesh) || !object.geometry.hasAttribute('_sulc')) return;
        for (const value of object.geometry.getAttribute('_sulc').array) depths.add(value);
      });
      expect([...depths]).toEqual([NEUTRAL_SHADING.sulc]);
    } finally {
      atlas.dispose();
    }
  });

  it('shades a cortex by the openness cast on its pial surfaces, and is fully open without one', async () => {
    const { codes, t1 } = syntheticScan();
    const anatomy = buildAnatomy(codes, t1);
    // World metres, y superior: more open higher up, and the right hemisphere more than the left.
    const opennessAt = (side: number, y: number) => Math.fround(0.4 + 5 * y + 0.2 * side);
    shadeCortex(
      anatomy,
      scanCortices(codes, t1).map(({ pial: { positions } }, side) =>
        Float32Array.from({ length: positions.length / 3 }, (_, v) =>
          opennessAt(side, positions[v * 3 + 1]!),
        ),
      ),
    );
    const shaded = await built({ codes, t1, anatomy, ...(await sources()) });
    const shares = (built: Map<string, ArrayBuffer>) =>
      glbField(built.get('cortex-desikan.glb')!, '_OPENNESS');
    // Both hemispheres' parcels, and enough vertices to span the field.
    expect(shares(shaded).map(({ name }) => name.split(':')[1])).toEqual(
      expect.arrayContaining(['left', 'right']),
    );
    expect(new Set(shares(shaded).flatMap(({ values }) => [...values])).size).toBeGreaterThan(100);
    for (const { name, positions, values } of shares(shaded))
      values.forEach((share, v) =>
        expect(share).toBe(opennessAt(name.includes(':right:') ? 1 : 0, positions[v * 3 + 1]!)),
      );
    expect(new Set(shares(files).flatMap(({ values }) => [...values]))).toEqual(
      new Set([NEUTRAL_SHADING.openness]),
    );
  });

  it('casts each pial surface with the occlusion given, and shades the cortex it builds', async () => {
    const { codes, t1 } = syntheticScan();
    const occlusion = { radius_mm: 10, direction_count: 256 };
    const pials = scanCortices(codes, t1).map(({ pial }) => pial);
    const casts = stubOcclusionWorkers(({ surfaces, first, stride }) => ({
      openness: surfaces.map(({ positions }, side) => {
        const count = Math.ceil(Math.max(positions.length / 3 - first, 0) / stride);
        return new Float32Array(count).fill(0.25 + 0.5 * side);
      }),
    }));
    try {
      const anatomy = await shadedAnatomy(codes, t1, occlusion);
      expect(casts.jobs.length).toBeGreaterThanOrEqual(1);
      for (const job of casts.jobs) {
        expect(job.occlusion).toEqual(occlusion);
        expect(job.surfaces).toEqual(pials);
      }
      const shares = anatomy.atlases[0]!.meshes.map(
        ({ region, attributes }) =>
          [region.hemisphere, [...new Set(attributes!['_OPENNESS'])]] as const,
      );
      expect(new Set(shares.map(([side]) => side))).toEqual(new Set(['left', 'right']));
      for (const [side, values] of shares) expect(values).toEqual([side === 'left' ? 0.25 : 0.75]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('refuses an openness that is not one share per vertex of each pial surface', () => {
    const { codes, t1 } = syntheticScan();
    const anatomy = buildAnatomy(codes, t1);
    const counts = scanCortices(codes, t1).map(({ pial }) => pial.positions.length / 3);
    const open = () => counts.map((count) => new Float32Array(count).fill(0.5));
    expect(() => shadeCortex(anatomy, open())).not.toThrow();
    expect(() => shadeCortex(anatomy, [open()[0]!])).toThrow(
      'right: the openness does not hold a value per vertex',
    );
    expect(() => shadeCortex(anatomy, [open()[0]!.subarray(1), open()[1]!])).toThrow(
      'left: the openness does not hold a value per vertex',
    );
    for (const bad of [NaN, -0.01, 1.01])
      expect(() => shadeCortex(anatomy, [open()[0]!, open()[1]!.fill(bad, 3, 4)])).toThrow(
        'right: the openness is not a share',
      );
    expect(() =>
      shadeCortex(anatomy, [open()[0]!.fill(0, 3, 4), open()[1]!.fill(1)]),
    ).not.toThrow();
  });

  it('carries the group tables that name its regions, and no other', async () => {
    const manifest = json<Record<string, { file: string } | undefined>>('manifest.json');
    // Its thalami are stimulated structures; it has no other atlas, and no Yeo networks.
    expect(GROUP_TABLES.filter((key) => manifest[key])).toEqual(['stimulation_responses']);
    const stimulation = json<StimulationResponses>(manifest['stimulation_responses']!.file);
    expect(Object.keys(stimulation.regions)).toEqual(['aseg:left:10', 'aseg:right:49']);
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
    expect(json(scan_statistics.file)).toEqual({ ...STATISTICS, quality: QUALITY });
    // A cortex without fsaverage's atlases carries no group map.
    const maps = json<{ networks_17?: unknown; language_network?: unknown; body_map?: unknown }>(
      'manifest.json',
    );
    expect(maps.networks_17).toBeUndefined();
    expect(maps.language_network).toBeUndefined();
    expect(maps.body_map).toBeUndefined();
    expect(files.has('body-map-desikan.field')).toBe(false);
    expect(files.has('networks-17.json')).toBe(false);
    expect(files.has('language-network.volume')).toBe(false);
    // Its pial and white surfaces do not share vertices, so no map is read between them.
    const own = json<{ coordinate_spaces?: unknown; atlases: ManifestAtlas[] }>('manifest.json');
    expect(own.coordinate_spaces).toBeUndefined();
    expect(own.atlases.map(({ native_vertices }) => native_vertices)).toEqual([undefined]);
    // Its parcels are whole triangles, so their borders blend and are not smoothed.
    expect(cutAtEdges(own, 'desikan')).toBe(false);
    expect(files.has('cortex-desikan.vertices')).toBe(false);
    // A cortex meshed from the labels has no thickness.
    expect(
      json<{ cortical_thickness?: unknown }>('manifest.json').cortical_thickness,
    ).toBeUndefined();
    expect(files.has('cortical-thickness.json')).toBe(false);
    expect(scan_statistics.outside_tested).toBe(false);
    // The Subject list reads how the cortex was made from the manifest, without the record.
    expect(scan_statistics.cortex).toBe('no-webgpu');
    expect(solid_envelopes.source).toMatch(/^Marching cubes/);
  });
});

describe('the export of a scan without fitted surfaces', () => {
  it('holds the scan and its labels on the whole conformed grid, placed on the scan, and no surface', async () => {
    const { bytes } = await scanExport(files, new Date(2026, 11, 8));
    const entries = readZip(bytes);
    // A T1's figures are estimates: its archive holds what reopening needs, and no table of them.
    expect(entries.map(({ name }) => name)).toEqual(
      ['README.txt', PROVENANCE_FILE, EXPORT_T1, EXPORT_LABELS].map(
        (name) => `sub-01_T1w-planum/${name}`,
      ),
    );
    const [readmeFile, provenanceFile, origFile, labelsFile] = entries.map(
      ({ bytes }) => bytes,
    ) as Uint8Array[];
    const readme = new TextDecoder().decode(readmeFile);
    expect(readme).toContain('Exported: 2026-12-08');
    expect(readme).not.toMatch(/csv/i);
    expect(readme).toContain('Estimated in a browser by a research method.');
    const running = readme.replaceAll('\n', ' ');
    expect(running).toContain(statisticsEn.unoutlined);
    expect(running).toContain(statisticsEn.asymmetry);
    expect(readme).toContain('Planum opens it again from Open your scan');
    expect(readme).not.toContain('surf/');
    const { codes, t1 } = syntheticScan();
    const labelBytes = labelsFile.slice().buffer;
    const labels = await readNifti(labelBytes);
    expect(labels.intent).toBe(1002);
    await expect(readScan(labelBytes)).rejects.toMatchObject({ code: 'mapIntent' });
    expect(labels.shape).toEqual(GRID);
    expect(labels.voxelToWorld).toEqual(GRID_TO_SCANNER);
    const values = labels.volumes[0]!;
    expect(values.length).toBe(codes.length);
    let differing = 0;
    for (let n = 0; n < codes.length; n++) differing += Number(values[n] !== codes[n]);
    expect(differing).toBe(0);
    // 16-bit integers, with an sform and no qform.
    const header = new DataView(await gunzipped(labelsFile));
    expect([
      header.getInt16(70, true),
      header.getInt16(252, true),
      header.getInt16(254, true),
    ]).toEqual([4, 0, 1]);
    // The scan's bytes as a gzipped MGH volume of unsigned bytes on the same grid.
    const mgh = await gunzipped(origFile);
    const view = new DataView(mgh);
    expect([0, 4, 8, 12, 16, 20].map((at) => view.getInt32(at))).toEqual([1, 256, 256, 256, 1, 0]);
    // TR, flip angle, TE and TI unknown, and the grid's field of view, as recon-all's orig.mgz has it.
    const footer = [4, 3, 2, 1, 0].map((n) => view.getFloat32(mgh.byteLength - 4 * (n + 1)));
    expect(footer).toEqual([0, 0, 0, 0, 256]);
    const orig = await readNifti(await mghToNifti(mgh));
    orig.voxelToWorld.forEach((row, r) =>
      row.forEach((value, c) => expect(value).toBeCloseTo(GRID_TO_SCANNER[r]![c]!, 5)),
    );
    expect(orig.volumes[0]!.every((value, n) => value === t1[n])).toBe(true);
    // The provenance the anatomy was built with, stamped with the export.
    const provenance = JSON.parse(new TextDecoder().decode(provenanceFile)) as ScanProvenance;
    const { exported, ...built } = provenance;
    expect(exported).toEqual({
      date: '2026-12-08',
      planum: version,
      sha256: {
        [EXPORT_T1]: createHash('sha256').update(origFile).digest('hex'),
        [EXPORT_LABELS]: createHash('sha256').update(labelsFile).digest('hex'),
      },
    });
    expect(built).toEqual(json<ScanProvenance>(PROVENANCE_FILE));
  });
});

describe('a scan with fitted surfaces', () => {
  /**
   * fsaverage's atlases on each hemisphere's shell, as CDMD records them: per atlas, its last
   * region on the front, its first behind, and its first non-region on the medial side. Schaefer's
   * front is a Default parcel, its back a visual one.
   */
  let fitted: Map<string, ArrayBuffer>;
  let surfaces: TopoFitSurfaces;
  let layers: AtlasLayers;
  let picks: Record<string, { front: string; back: string; medial: string; wall: string }>;
  /** fsaverage's body byte of a part: its code, and its own bit above the floor. */
  const bodyByte = (z: number) => {
    const code = z > 0.3 ? 1 : z < -0.3 ? 3 : 2;
    return code | (1 << (1 + code));
  };
  const SIDE = { lh: 'left', rh: 'right' } as const;
  /** The fixture's sulcal depth where the pial surface is `superior` mm high: half of it, 3 mm lower on the right. */
  const sulcAt = (side: 'left' | 'right', superior: number) =>
    0.5 * superior - (side === 'right' ? 3 : 0);
  /** The surfaces as TopoFit leaves them, before the registration measured their depth and sphere. */
  const unregistered = (): TopoFitSurfaces => {
    const { sulc: _left, sphere: _leftSphere, ...lh } = surfaces.lh;
    const { sulc: _right, sphere: _rightSphere, ...rh } = surfaces.rh;
    return { lh, rh };
  };

  beforeAll(async () => {
    const { codes, t1 } = syntheticScan();
    const manifest = await readManifest('cdmd');
    const { vertices, faces } = icosphere(3);
    surfaces = {} as TopoFitSurfaces;
    const labels = {} as Record<Hemisphere, AtlasLabels>;
    const published = await readJson<{
      networks: AtlasLayers['networks'];
      networks_17: AtlasLayers['networks17'];
      language_network: AtlasLayers['languageNetwork'];
      body_map: AtlasLayers['bodyMap'];
    }>('manifest.json');
    picks = {};
    for (const [hemi, side] of Object.entries(SIDE) as [Hemisphere, 'left' | 'right'][]) {
      const centre = side === 'left' ? -40 : 40;
      const shell = (radius: number) =>
        Float32Array.from(
          vertices.flatMap(([x, y, z]) => [centre + radius * x!, radius * y!, radius * z!]),
        );
      surfaces[hemi] = {
        white: shell(18.5),
        pial: shell(23),
        faces,
        sulc: Float32Array.from(vertices, ([, , z]) => sulcAt(side, 23 * z!)),
        sphere: Float32Array.from(vertices.flat(), (x) => 100 * x!),
      };
      labels[hemi] = Object.fromEntries(
        FSAVERAGE_ATLASES.map((atlas) => {
          const own = manifest.regions.filter((r) => r.atlas === atlas && r.hemisphere === side);
          const cortex = own.filter((r) => r.kind === 'cortex');
          // Destrieux's front half is the precentral gyrus, a label of the body map's strip, and
          // Julich-Brain's back half the primary visual area, one of the twelve with cell counts.
          const [back, front] = [
            atlas === 'julich'
              ? cortex.find((r) => r.source_name === 'Area hOc1 (V1, 17, CalcS)')!
              : cortex[0]!,
            atlas === 'destrieux'
              ? cortex.find((r) => r.source_name === 'G_precentral')!
              : cortex.at(-1)!,
          ];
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
    layers = {
      labels,
      // 0.8 of LanA's group at every left vertex and 0.2 at every right one, the medial wall's included.
      language: {
        lh: new Uint8Array(vertices.length).fill(204),
        rh: new Uint8Array(vertices.length).fill(51),
      },
      // The foot wins above z 0.3, the tongue below -0.3 and the hand between, at every left vertex;
      // on the right the bands are upside down, and only where y > 0, the strip's half.
      body: {
        lh: Uint8Array.from(vertices, ([, , z]) => bodyByte(z!)),
        rh: Uint8Array.from(vertices, ([, y, z]) => (y! > 0 ? bodyByte(-z!) : 0)),
      },
      atlases: manifest.atlases.map(({ id, label, citation, annotation, license_file }) => ({
        id,
        label,
        citation,
        annotation,
        license_file,
      })),
      regions: manifest.regions,
      networks: published.networks,
      networks17: published.networks_17,
      languageNetwork: published.language_network,
      bodyMap: published.body_map,
    };
    fitted = await built({
      codes,
      t1,
      anatomy: buildAnatomy(codes, t1, surfaces, layers),
      surfaces,
      ...(await sources()),
      statistics: () => FOLDED,
    });
    serve(fitted);
  }, 60_000);

  it('keeps the surfaces it was built on vertex for vertex, and how it was made', () => {
    for (const surface of ['white', 'pial', 'sphere'] as const) {
      expect([...new Float32Array(fitted.get(vertexSurfaceFile(surface))!)], surface).toEqual([
        ...surfaces.lh[surface]!,
        ...surfaces.rh[surface]!,
      ]);
    }
    const provenance = decoded<ScanProvenance>(fitted, PROVENANCE_FILE);
    expect(provenance).toMatchObject({
      schema_version: PROVENANCE_SCHEMA,
      planum: version,
      input: FOLDED.input,
      cortex: 'fitted',
      made_by: 'Synthetic labels',
      grid: { shape: GRID, voxel_mm: [1, 1, 1], orientation: 'LIA', vox2ras: GRID_TO_SCANNER },
      seconds: FOLDED.seconds,
      registration: FOLDED.registration,
      // The fold left on the right is outside the test scans', as the sheet cautions.
      cautions: ['registration-outside-tested'],
      browser: { user_agent: navigator.userAgent, webgpu: null },
    });
    // Each atlas the scan shows, with where its labels come from.
    expect(provenance.atlases.map(({ id }) => id)).toEqual(
      decoded<{ atlases: { id: string }[] }>(fitted, 'manifest.json').atlases.map(({ id }) => id),
    );
    expect(provenance.steps.map(({ step }) => step)).toEqual([
      'segmentation',
      'surfaces',
      'registration',
    ]);
    expect(provenance.steps[2]).toMatchObject({
      commands: expect.arrayContaining([
        'mris_remesh --edge-len 0.9 -i lh.fitted -o lh.white',
      ]) as unknown,
      sulcal_depth: expect.arrayContaining([
        'mris_remesh --edge-len 0.75 -i lh.fitted -o lh.white',
      ]) as unknown,
    });
    // A scan meshed from the labels ran the segmentation alone, and keeps no surface.
    expect(json<ScanProvenance>(PROVENANCE_FILE).steps.map(({ step }) => step)).toEqual([
      'segmentation',
    ]);
    expect(files.has(vertexSurfaceFile('white'))).toBe(false);
  });

  it('exports a FreeSurfer subject folder: its scan, labels, surfaces, sphere.reg, thickness, depth, atlases and cortex, placed on the scan', async () => {
    const { name, bytes } = await scanExport(fitted, new Date(2026, 11, 8));
    expect(name).toBe('sub-01_T1w-planum.zip');
    const entries = new Map(readZip(bytes).map((entry) => [entry.name, entry.bytes]));
    const folder = 'sub-01_T1w-planum/';
    const both = (file: string) => [`lh.${file}`, `rh.${file}`];
    expect([...entries.keys()]).toEqual(
      [
        'README.txt',
        PROVENANCE_FILE,
        EXPORT_T1,
        EXPORT_LABELS,
        ...['white', 'pial', 'sphere.reg', 'thickness', 'sulc']
          .flatMap(both)
          .map((f) => `surf/${f}`),
        // The atlases in the scan's own order.
        ...[
          'aparc.a2009s',
          'HCPMMP1',
          'JulichBrain3.1',
          'Schaefer2018_400Parcels_7Networks_order',
          'aparc',
        ].flatMap((annotation) => both(`${annotation}.annot`).map((f) => `label/${f}`)),
        ...both('cortex.label').map((f) => `label/${f}`),
      ].map((file) => folder + file),
    );
    for (const hemi of ['lh', 'rh'] as const) {
      for (const [file, surface] of [
        ['white', 'white'],
        ['pial', 'pial'],
        ['sphere.reg', 'sphere'],
      ] as const) {
        const bytes = entries.get(`${folder}surf/${hemi}.${file}`)!;
        const { vertices, faces } = readSurface(bytes);
        // The surface RAS millimetres the anatomy was built on, to the bit.
        expect([...vertices], `${hemi}.${file}`).toEqual([...surfaces[hemi][surface]!]);
        expect([...faces]).toEqual([...surfaces[hemi].faces]);
        // The grid's centre on the scan, which places the surface in scanner RAS, and its volume.
        const geometry = new TextDecoder().decode(bytes.subarray(-200));
        expect(geometry).toMatch(/\ncras {3}= 3 -4 5\n$/);
        expect(geometry).toContain(`filename = ../${EXPORT_T1}\n`);
      }
    }
    const { vertices: sphere, faces } = icosphere(3);
    const { regions } = decoded<{ regions: Region[] }>(fitted, 'manifest.json');
    const named = (id: string) => regions.find((region) => region.id === id)!.source_name!;
    for (const [hemi, side] of Object.entries(SIDE)) {
      // A value per vertex after the counts: the shells lie 4.5 mm apart everywhere.
      const thickness = entries.get(`${folder}surf/${hemi}.thickness`)!;
      const view = new DataView(thickness.buffer, thickness.byteOffset, thickness.byteLength);
      expect([view.getInt32(3), view.getInt32(7)]).toEqual([sphere.length, faces.length / 3]);
      const values = sphere.map((_, vertex) => view.getFloat32(15 + 4 * vertex));
      expect(Math.max(...values.map((value) => Math.abs(value - 4.5)))).toBeLessThan(1e-3);
      // The depth the registration measured at each fitted vertex.
      const sulc = entries.get(`${folder}surf/${hemi}.sulc`)!;
      const depths = new DataView(sulc.buffer, sulc.byteOffset, sulc.byteLength);
      expect([depths.getInt32(3), depths.getInt32(7)]).toEqual([sphere.length, faces.length / 3]);
      expect(sphere.map((_, vertex) => depths.getFloat32(15 + 4 * vertex))).toEqual([
        ...surfaces[hemi as Hemisphere].sulc!,
      ]);
      // Each vertex names the region the fixture gave it, in the atlas's own names.
      for (const atlas of FSAVERAGE_ATLASES) {
        const { front, back, wall } = picks[`${atlas}:${side}`]!;
        const file = entries.get(`${folder}label/${hemi}.${annotationName(atlas)}.annot`)!;
        expect(annotationNames(file), `${atlas} ${hemi}`).toEqual(
          sphere.map(([x, y]) =>
            (side === 'left' ? x! : -x!) > 0.8
              ? // The unlabelled surface has no entry.
                wall === 'Unknown'
                ? null
                : wall
              : named(y! > 0 ? front : back),
          ),
        );
      }
      // The cortex: every vertex but the medial side's, which Desikan-Killiany labels no region.
      const [header, count, ...rows] = new TextDecoder()
        .decode(entries.get(`${folder}label/${hemi}.cortex.label`))
        .trimEnd()
        .split('\n');
      expect(header).toBe('#!ascii label , from subject vox2ras=TkReg');
      const cortex = [...sphere.keys()].filter(
        (v) => (side === 'left' ? sphere[v]![0]! : -sphere[v]![0]!) <= 0.8,
      );
      expect(Number(count)).toBe(cortex.length);
      const white = surfaces[hemi as Hemisphere].white;
      expect(rows).toEqual(
        cortex.map(
          (v) =>
            `${v}  ${[0, 1, 2].map((k) => white[v * 3 + k]!.toFixed(3)).join('  ')} 0.0000000000`,
        ),
      );
    }
    const readme = new TextDecoder().decode(entries.get(`${folder}README.txt`));
    expect(readme).toContain('Source file: sub-01_T1w.nii.gz');
    expect(readme).toContain('surf/lh.white, surf/rh.white, surf/lh.pial, surf/rh.pial');
    expect(readme).toContain('642 vertices each');
    expect(readme).toContain('surf/lh.sphere.reg, surf/rh.sphere.reg\n  Each white-surface vertex');
    expect(readme).toContain(
      "surf/lh.sulc, surf/rh.sulc\n  FreeSurfer's sulcal depth at each vertex",
    );
    expect(readme).toContain('label/lh.aparc.a2009s.annot, label/rh.aparc.a2009s.annot');
    expect(readme).toContain('carried from fsaverage');
    expect(readme).toContain('label/lh.cortex.label, label/rh.cortex.label\n  The cortex');
    expect(readme).toContain('Planum opens it again');
  });

  it('records the share of each pial surface without a parcel of the segmentation, and keeps it once fsaverage’s atlases are read', async () => {
    const { codes, t1 } = syntheticScan();
    // The segmentation labels no cortex on one half of each surface.
    for (let at = 0; at < codes.length; at++) {
      if (codes[at]! >= 1000 && Math.floor(at / GRID[0]) % GRID[1] < 128) codes[at] = 0;
    }
    const withAnatomy = async (
      given: TopoFitSurfaces,
      layers?: Parameters<typeof buildAnatomy>[3],
    ) =>
      built({
        codes,
        t1,
        anatomy: buildAnatomy(codes, t1, given, layers),
        surfaces: given,
        ...(await sources()),
        statistics: () => FOLDED,
      });
    const first = await withAnatomy(unregistered());
    const { unparcelled } = decoded<ScanStatistics>(first, STATISTICS_FILE);
    const desikan = decoded<{ regions: Region[] }>(first, 'manifest.json').regions.filter(
      ({ atlas }) => atlas === 'desikan',
    );
    for (const side of ['left', 'right'] as const) {
      const area = (kept: (region: Region) => boolean) =>
        desikan
          .filter((region) => region.hemisphere === side && kept(region))
          .reduce((sum, region) => sum + region.surface_area_mm2!, 0);
      const share = area(({ kind }) => kind === 'non-region') / area(() => true);
      expect(share).toBeGreaterThan(0.3);
      expect(unparcelled![side]).toBeCloseTo(share, 6);
    }
    // Registered, Desikan-Killiany is fsaverage's and its medial wall another surface.
    const registered = await withAnatomy(surfaces, layers);
    expect(decoded<ScanStatistics>(registered, STATISTICS_FILE).unparcelled).toEqual(unparcelled);
    // A cortex meshed from the labels has no surface to compare them with.
    expect(json<ScanStatistics>(STATISTICS_FILE).unparcelled).toBeNull();
  });

  it('before the registration, exports MindSnap’s Desikan-Killiany parcel at each vertex', async () => {
    const { codes, t1 } = syntheticScan();
    const first = await built({
      codes,
      t1,
      anatomy: buildAnatomy(codes, t1, unregistered()),
      surfaces: unregistered(),
      ...(await sources()),
      statistics: () => ({ ...FOLDED, registration: null }),
    });
    // The depth comes with the registration: none is published or exported before it.
    expect(decoded<{ appearance: object }>(first, 'manifest.json').appearance).not.toHaveProperty(
      'field_ranges',
    );
    expect(first.has(VERTEX_SULC_FILE)).toBe(false);
    const entries = new Map(
      readZip((await scanExport(first, new Date(2026, 11, 8))).bytes).map((entry) => [
        entry.name,
        entry.bytes,
      ]),
    );
    expect(
      [...entries.keys()].filter((name) => name.endsWith('.sulc') || name.endsWith('.sphere.reg')),
    ).toEqual([]);
    const annotations = [...entries.keys()].filter((name) => name.endsWith('.annot'));
    expect(annotations).toEqual(
      ['lh', 'rh'].map((hemi) => `sub-01_T1w-planum/label/${hemi}.aparc.annot`),
    );
    const { vertices: sphere } = icosphere(3);
    for (const file of annotations) {
      // The synthetic cortex is superior frontal in front and lateral occipital behind.
      const names = annotationNames(entries.get(file)!);
      sphere.forEach(([, anterior], vertex) => {
        if (Math.abs(anterior!) * 18.5 < 1.5) return;
        expect(names[vertex], `${file} ${vertex}`).toBe(
          anterior! > 0 ? 'superiorfrontal' : 'lateraloccipital',
        );
      });
    }
    expect(new TextDecoder().decode(entries.get('sub-01_T1w-planum/README.txt'))).toContain(
      'MindSnap’s Desikan-Killiany label at each vertex'.replace('’', "'"),
    );
  }, 60_000);

  it('opens on the files it draws; its measures give the statistics, the ribbon labels and the spaces', async () => {
    const { codes, t1 } = syntheticScan();
    const anatomy = buildAnatomy(codes, t1, unregistered());
    const build = await scanFiles({
      codes,
      t1,
      anatomy,
      surfaces: unregistered(),
      ...(await sources()),
      statistics: () => ({ ...FOLDED, registration: null }),
    });
    const manifest = decoded<{ atlases: ManifestAtlas[]; coordinate_spaces: object }>(
      build.files,
      'manifest.json',
    );
    const ribbons = manifest.atlases.map(
      ({ ribbon_labels }) => (ribbon_labels as { file: string }).file,
    );
    expect(ribbons).toHaveLength(anatomy.atlases.length);
    for (const file of [STATISTICS_FILE, ...ribbons]) expect(build.files.has(file)).toBe(false);
    // Without a template, the manifest of the first view stands.
    const measures = build.measure({ quality: QUALITY });
    expect([...measures.keys()].sort()).toEqual([STATISTICS_FILE, ...ribbons].sort());
    const statistics = decoded<ScanStatistics>(measures, STATISTICS_FILE);
    expect(statistics.quality).toEqual(QUALITY);
    expect(Object.keys(statistics.surface_measures!)).toHaveLength(
      anatomy.atlases.flatMap(({ meshes }) => meshes.filter(({ thickness }) => thickness?.vertices))
        .length,
    );
    // A template refused changes the manifest in its coordinate spaces alone.
    const refused = { reason: 'folded', cells: 3 } as const;
    const spaced = build.measure({ quality: QUALITY, template: { refused } });
    const { coordinate_spaces: first, ...drawn } = manifest;
    const { coordinate_spaces, ...rest } = decoded<typeof manifest>(spaced, 'manifest.json');
    expect(rest).toEqual(drawn);
    expect(coordinate_spaces).toEqual({ ...first, warp_refused: refused });
    // The labels are checked against the parcels drawn as they are given.
    const [{ entry, vertexLabels }] = anatomy.atlases as [ScanAtlas];
    vertexLabels!.left.reverse();
    expect(() => build.measure({ quality: QUALITY })).toThrow(
      `${entry.id}: the left labels do not cut the parcels drawn`,
    );
  });

  it('before the registration, labels each vertex with MindSnap’s Desikan-Killiany parcel for its solids', async () => {
    const { codes, t1 } = syntheticScan();
    const first = await built({
      codes,
      t1,
      anatomy: buildAnatomy(codes, t1, unregistered()),
      surfaces: unregistered(),
      ...(await sources()),
      statistics: () => ({ ...FOLDED, registration: null }),
    });
    const [{ ribbon_labels }] = decoded<{ atlases: ManifestAtlas[] }>(first, 'manifest.json')
      .atlases as [ManifestAtlas];
    const record = ribbon_labels as {
      file: string;
      vertex_counts: Record<'left' | 'right', number>;
      region_ids: string[];
    };
    const labels = new Uint16Array(first.get(record.file)!);
    const { vertices: sphere } = icosphere(3);
    expect(record.vertex_counts).toEqual({ left: sphere.length, right: sphere.length });
    (['left', 'right'] as const).forEach((side, s) => {
      // The synthetic cortex is superior frontal (28) in front and lateral occipital (11) behind.
      sphere.forEach(([, anterior], vertex) => {
        if (Math.abs(anterior!) * 18.5 < 1.5) return;
        expect(record.region_ids[labels[s * sphere.length + vertex]!], `${side} ${vertex}`).toBe(
          `desikan:${side}:${anterior! > 0 ? 28 : 11}`,
        );
      });
    });
  }, 60_000);

  it('publishes the scanner’s space as its own, placed by the grid’s centre on the scan', () => {
    const { coordinate_spaces: spaces } = decoded<{ coordinate_spaces: CoordinateSpaces }>(
      fitted,
      'manifest.json',
    );
    const own = scannerSpace(spaces)!;
    expect(own.id).toBe('scanner');
    expect(readIn(spaces, UNSTATED)).toBe(own);
    expect(nativeSpace(spaces)).toBeNull();
    const native = own.native!;
    // The grid's centre lies at (3, −4, 5) mm of scanner RAS, the origin of surface RAS.
    expect(native.scale).toBe(1);
    expect(placeNative(native, [3, -4, 5])).toEqual([0, 0, 0]);
    expect(placeNative(native, [-37, 16, 5])).toEqual([-40, 20, 0]);
    // Voxel (i, j, k) lies at surface RAS (128 − i, k − 128, 128 − j); the labelled ones, 4 mm wider.
    const { codes } = syntheticScan();
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    codes.forEach((code, n) => {
      if (!code) return;
      const [i, j, k] = [n % 256, Math.floor(n / 256) % 256, Math.floor(n / 65536)];
      [128 - i, k - 128, 128 - j].forEach((value, axis) => {
        low[axis] = Math.min(low[axis]!, value - 4);
        high[axis] = Math.max(high[axis]!, value + 4);
      });
    });
    expect(native.bounds_ras_mm).toEqual([low, high]);
    expect(placeNative(native, [3 + high[0]! + 1, -4, 5])).toBeNull();
  });

  it('lists each parcel vertex’s surface vertex, and a map in scanner millimetres is read there', () => {
    const { atlases, regions, coordinate_spaces } = decoded<{
      atlases: ManifestAtlas[];
      regions: Region[];
      coordinate_spaces: CoordinateSpaces;
    }>(fitted, 'manifest.json');
    const envelopes = new Map(
      readGlb(fitted.get('tissue-envelopes.glb')!).map(({ name, positions }) => [name, positions]),
    );
    const hemisphere = new Map(
      regions.map(({ id, hemisphere }) => [id, hemisphere as 'left' | 'right']),
    );
    // Surface RAS millimetres from the files' metres: (x, −z, y).
    const ras = (positions: Float32Array) =>
      positions.map((_, n) =>
        n % 3 === 0
          ? positions[n]! * 1000
          : n % 3 === 1
            ? -positions[n + 1]! * 1000
            : positions[n - 1]! * 1000,
      );
    const cortex = Object.fromEntries(
      (['left', 'right'] as const).map((side) => [
        side,
        { pial: ras(envelopes.get(`${side}:pial`)!), white: ras(envelopes.get(`${side}:white`)!) },
      ]),
    ) as Parameters<typeof carryVolume>[2];
    // A map of scanner x on a 4 mm grid over the brain, its first voxel at scanner (−77, −64, −55).
    const shape: [number, number, number] = [41, 31, 31];
    const map = {
      shape,
      voxelToWorld: [
        [4, 0, 0, -77],
        [0, 4, 0, -64],
        [0, 0, 4, -55],
        [0, 0, 0, 1],
      ],
      intent: 0,
      description: '',
      data: Float32Array.from(
        { length: shape[0] * shape[1] * shape[2] },
        (_, n) => 4 * (n % shape[0]) - 77,
      ),
    };
    const carried = carryVolume(
      map,
      nativeInverse(scannerSpace(coordinate_spaces)!.native!),
      cortex,
    );
    for (const { id, native_vertices: record } of atlases) {
      const listed = new Uint32Array(fitted.get(record!.file)!);
      expect(record!.file, id).toBe(`cortex-${id}.vertices`);
      expect(cutAtEdges({ atlases }, id)).toBe(false);
      expect(listed.length, id).toBe(record!.vertex_count);
      let at = 0;
      for (const { name, positions } of readGlb(fitted.get(`cortex-${id}.glb`)!)) {
        const side = hemisphere.get(name)!;
        const pial = envelopes.get(`${side}:pial`)!;
        for (let v = 0; v < positions.length / 3; v++, at++) {
          const vertex = listed[at]!;
          expect([...pial.subarray(3 * vertex, 3 * vertex + 3)], `${name} ${v}`).toEqual([
            ...positions.subarray(3 * v, 3 * v + 3),
          ]);
          // Scanner x is surface RAS x and 3 mm, at the middle of the vertex's 10 depths.
          const middle = (cortex[side].pial[3 * vertex]! + cortex[side].white[3 * vertex]!) / 2;
          expect(carried.cortex[side][vertex]).toBeCloseTo(middle + 3, 3);
        }
      }
      expect(at, id).toBe(listed.length);
    }
  });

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

  it('cuts each parcel’s solid from its labels on the fitted surfaces, and none for the medial wall', async () => {
    const atlas = await BrainAtlas.load(new URL('manifest.json', BASE), 'hcp-mmp');
    try {
      const wedges = await atlas.ensureRibbonWedges('hcp-mmp', BASE);
      const { regions, solids } = tableRows(atlas, wedges);
      const rows = regions.flatMap(({ id, kind }, row) =>
        kind === 'cortex' ? [[id, solids[row]!.length] as const] : [],
      );
      const centre = (id: string) =>
        new Box3()
          .setFromBufferAttribute(
            wedges
              .find((wedge) => wedge.userData['region_id'] === id)!
              .geometry.getAttribute('position') as never,
          )
          .getCenter(new Vector3());
      const parcels: string[] = [];
      for (const side of ['left', 'right'] as const) {
        const { front, back, medial } = picks[`hcp-mmp:${side}`]!;
        parcels.push(front, back);
        // World metres: x right, z posterior.
        for (const [id, anterior] of [
          [front, true],
          [back, false],
        ] as const) {
          expect(Math.sign(centre(id).x), id).toBe(side === 'left' ? -1 : 1);
          expect(centre(id).z < 0, id).toBe(anterior);
        }
        // The medial wall has its solid, 40 mm from the midline less the shell's 23 mm.
        expect(Math.abs(centre(medial).x)).toBeLessThan(0.025);
        expect(rows.map(([id]) => id)).not.toContain(medial);
      }
      // Every parcel drawn is a row with a solid.
      expect(rows.map(([id]) => id).sort()).toEqual(parcels.sort());
      expect(rows.every(([, count]) => count === 1)).toBe(true);
    } finally {
      atlas.dispose();
    }
  });

  it('caps its cuts from its label volumes, not from its parcel solids', async () => {
    const atlas = await BrainAtlas.load(new URL('manifest.json', BASE), 'hcp-mmp');
    const sections = new BrainSections(atlas, new URL('volumes.json', BASE));
    try {
      await sections.setMode('coronal');
      const capped = sections.tissues.solids.solids.map(({ source }) => source.userData['kind']);
      expect(capped.length).toBeGreaterThan(0);
      expect(capped).not.toContain('ribbon');
      expect(atlas.ribbonWedges.size).toBe(0);
    } finally {
      sections.dispose();
      atlas.dispose();
    }
  });

  it('carries every group table on the areas it draws, as the model checks them', async () => {
    const manifest = decoded<Record<string, { file: string } | undefined>>(fitted, 'manifest.json');
    expect(GROUP_TABLES.filter((key) => manifest[key])).toEqual([...GROUP_TABLES]);
    // The model refuses a table that names a region it does not hold.
    const atlas = await BrainAtlas.load(new URL('manifest.json', BASE), 'hcp-mmp');
    try {
      const { front, back } = picks['hcp-mmp:right']!;
      const cabNp = await readJson<CabNpPartition>('cab-np.json');
      expect(atlas.cabNp!.regions).toEqual(
        Object.fromEntries(
          ['left', 'right'].flatMap((side) =>
            Object.values(picks[`hcp-mmp:${side}`]!)
              .filter((id) => cabNp.regions[id])
              .map((id) => [id, cabNp.regions[id]]),
          ),
        ),
      );
      expect(atlas.cabNp!.regions[front]).toBe(cabNp.regions[front]);
      expect(atlas.functionalRegions!.regions.sections[back]).toBe(
        (await readJson<FunctionalRegions>('functional-regions.json')).regions.sections[back],
      );

      // A term keeps the areas of the scan it reached, by region and not by its published index.
      const published = await readJson<NeurosynthTerms>('neurosynth-terms.json');
      const search = atlas.domains!.search!;
      expect(search.terms.size).toBeGreaterThan(0);
      expect(search.terms.size).toBeLessThan(published.terms.length);
      for (const record of search.terms.values()) {
        const [, , , reached] = published.terms.find(([term]) => term === record.term)!;
        expect(record.areas, record.term).toEqual(
          reached
            .map(([index, z]) => ({ region: published.regions[index]!, z }))
            .filter(({ region }) => atlas.regions.has(region)),
        );
      }
      expect(search.atlases).toEqual(['julich', 'schaefer']);

      // Two of Julich-Brain's areas on each side: their pairs keep the published correlations.
      const connectivity = await readJson<FunctionalConnectivity>('functional-connectivity.json');
      const areas = atlas.connectivity!.atlases['julich']!.regions;
      expect([...areas].sort()).toEqual(
        ['left', 'right']
          .flatMap((side) => [picks[`julich:${side}`]!.front, picks[`julich:${side}`]!.back])
          .sort(),
      );
      for (const seed of areas) {
        const expected = partnersOf(connectivity, seed).filter(({ region }) =>
          areas.includes(region),
        );
        expect(partnersOf(atlas.connectivity!, seed), seed).toEqual(expected);
      }

      // F-TRACT's parcels take the scan's areas of the same name, and the rest take none.
      const ftract = decoded<StimulationFtract>(fitted, manifest['stimulation_ftract']!.file);
      expect(() => validateStimulationFtract(ftract, atlas.regions)).not.toThrow();
      const placed = ftract.parcels.filter(({ region }) => region !== null);
      expect(placed.map(({ region }) => region).sort()).toEqual(
        [picks['julich:left']!.back, picks['julich:right']!.back].sort(),
      );
      expect(
        ftract.parcels.every(({ region, area }) => (region === null) === (area === null)),
      ).toBe(true);
      expect(Object.keys(atlas.receptors!.regions).every((id) => atlas.regions.has(id))).toBe(true);

      expect(decoded(fitted, manifest['network_matrix']!.file)).toEqual(
        await readJson('network-connectivity.json'),
      );
      const layers = decoded<CorticalLayers>(fitted, manifest['cortical_layers']!.file);
      expect(Object.keys(layers.cells.regions)).toEqual([
        picks['julich:left']!.back,
        picks['julich:right']!.back,
      ]);
      expect(() => validateCorticalLayers(layers, atlas.regions)).not.toThrow();
    } finally {
      atlas.dispose();
    }
  });

  it('publishes the sulcal depth its surfaces carry: its span, and each parcel vertex’s depth as the viewer decodes it', async () => {
    const { appearance } = decoded<{
      appearance: { field_ranges: { _SULC: [number, number] }; folds: object };
    }>(fitted, 'manifest.json');
    // Lowest at the foot of the right hemisphere, highest at the top of the left.
    const [low, high] = [sulcAt('right', -23), sulcAt('left', 23)];
    expect(appearance.field_ranges).toEqual({ _SULC: [low, high] });
    expect(appearance.folds).toBeDefined();
    const atlas = await BrainAtlas.load(new URL('manifest.json', BASE), 'hcp-mmp');
    try {
      let checked = 0;
      atlas.group.traverse((object) => {
        const id = object.userData['region_id'] as string | undefined;
        if (!(object instanceof Mesh) || !id?.startsWith('hcp-mmp:')) return;
        const side = id.includes(':left:') ? 'left' : 'right';
        const position = object.geometry.getAttribute('position');
        const depth = object.geometry.getAttribute('_sulc');
        for (let v = 0; v < position.count; v++, checked++) {
          // Metres, y superior: the vertex's height on the pial surface.
          expect(low + depth.getX(v) * (high - low)).toBeCloseTo(
            sulcAt(side, position.getY(v) * 1000),
            3,
          );
        }
      });
      // Every vertex of both hemispheres at least once.
      expect(checked).toBeGreaterThanOrEqual(2 * 642);
    } finally {
      atlas.dispose();
    }
  });

  it('refuses a sulcal depth that one hemisphere lacks, that is not one per vertex, not finite or flat', () => {
    const { codes, t1 } = syntheticScan();
    const withLeft = (sulc: Float32Array | null): TopoFitSurfaces => ({
      lh: sulc ? { ...surfaces.lh, sulc } : unregistered().lh,
      rh: surfaces.rh,
    });
    const flat = new Float32Array(642).fill(2);
    expect(() => buildAnatomy(codes, t1, withLeft(null))).toThrow(
      'lh: the sulcal depth does not hold a value per vertex',
    );
    expect(() => buildAnatomy(codes, t1, withLeft(flat.subarray(1)))).toThrow(
      'lh: the sulcal depth does not hold a value per vertex',
    );
    expect(() => buildAnatomy(codes, t1, withLeft(flat.map((v, n) => (n ? v : NaN))))).toThrow(
      'lh: the sulcal depth is not finite',
    );
    expect(() =>
      buildAnatomy(codes, t1, {
        lh: { ...surfaces.lh, sulc: flat },
        rh: { ...surfaces.rh, sulc: flat },
      }),
    ).toThrow('The sulcal depth does not vary');
  });

  it('publishes the thickness between its surfaces: a byte per vertex of each atlas, and each cortical region’s mean', async () => {
    const { cortical_thickness: record, regions } = decoded<{
      cortical_thickness: CorticalThickness;
      regions: Region[];
    }>(fitted, 'manifest.json');
    // The shells are 18.5 and 23 mm in radius, with cortex labelled between them everywhere.
    // 4.5 mm in 32-bit floats falls a hair to either side, and the key's ends go out to the half millimetre.
    expect(record.display_range_mm).toEqual([4, 5]);
    expect(record.measured_vertices).toEqual({ left: 642, right: 642 });
    for (const id of FSAVERAGE_ATLASES) {
      const bytes = new Uint8Array(fitted.get(record.files[id]!.file)!);
      expect(bytes.length, id).toBe(record.files[id]!.vertex_count);
      // 4.5 mm is byte 229.5 of 255 over 5 mm.
      expect([...new Set(bytes)].sort(), id).toEqual([229, 230]);
    }
    const { thickness } = decoded<ScanStatistics>(fitted, 'statistics.json');
    expect(thickness!.hemispheres).toEqual({ left: 4.5, right: 4.5 });
    expect(decoded(fitted, record.file)).toEqual({ regions: thickness!.regions });
    const { front, medial } = picks['hcp-mmp:right']!;
    expect(thickness!.regions[front]).toEqual([4.5, 0]);
    // The atlas's medial wall is no cortical region, and takes no mean.
    expect(thickness!.regions[medial]).toBeUndefined();
    const drawn = regions.filter(({ kind }) => kind === 'cortex').map(({ id }) => id);
    expect(Object.keys(thickness!.regions).sort()).toEqual(drawn.sort());
    // A scan's regional grey-matter volumes were too far from FreeSurfer's to be given.
    const statistics = decoded<ScanStatistics>(fitted, 'statistics.json');
    expect(statistics.gray_volumes).toBeNull();
    // Of aparc.stats's other columns, its regions give the white surface's area alone.
    expect(Object.keys(statistics.surface_measures!).sort()).toEqual(drawn.sort());
    expect(
      new Set(
        Object.values(statistics.surface_measures!).flatMap((columns) => Object.keys(columns)),
      ),
    ).toEqual(new Set(['SurfArea']));
    // SurfArea is the white shell's: a third of each white triangle to each of the region's vertices.
    const code = regions.find(({ id }) => id === front)!.source_label_id!;
    const label = layers.labels.rh['hcp-mmp'];
    const { white, faces } = surfaces.rh;
    let area = 0;
    for (let f = 0; f < faces.length; f += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => faces[f + k]! * 3);
      const u = [0, 1, 2].map((k) => white[b! + k]! - white[a! + k]!);
      const w = [0, 1, 2].map((k) => white[c! + k]! - white[a! + k]!);
      const cross = Math.hypot(
        u[1]! * w[2]! - u[2]! * w[1]!,
        u[2]! * w[0]! - u[0]! * w[2]!,
        u[0]! * w[1]! - u[1]! * w[0]!,
      );
      const own = [a!, b!, c!].filter((corner) => label[corner / 3] === code).length;
      area += (cross / 6) * own;
    }
    expect(statistics.surface_measures![front]!.SurfArea).toBeCloseTo(area, 1);
    // The model attaches the bytes as it does a published anatomy's.
    const atlas = await BrainAtlas.load(new URL('manifest.json', BASE), 'hcp-mmp');
    try {
      await atlas.ensureThickness('hcp-mmp', BASE);
      expect(atlas.carriesThickness('hcp-mmp')).toBe(true);
    } finally {
      atlas.dispose();
    }
  });

  it('publishes Yeo’s 17 networks: a byte per vertex of each atlas, and each region’s counts', async () => {
    const { networks_17: record, regions } = decoded<{
      networks_17: Networks17;
      regions: Region[];
    }>(fitted, 'manifest.json');
    expect(record.id).toBe('yeo17');
    expect(record.encoding).toEqual({ unassigned: 0 });
    // Schaefer's back parcel is DorsAttnA (5) and its front one DefaultA (16) on the left, ContC (11) on the right.
    for (const id of FSAVERAGE_ATLASES) {
      const bytes = new Uint8Array(fitted.get(record.files[id]!.file)!);
      expect(bytes.length, id).toBe(record.files[id]!.vertex_count);
      expect(
        [...new Set(bytes)].sort((a, b) => a - b),
        id,
      ).toEqual([0, 5, 11, 16]);
    }
    const counts = decoded<{ regions: Record<string, [string, number][]> }>(fitted, record.file);
    const left = picks['hcp-mmp:left']!;
    const right = picks['hcp-mmp:right']!;
    const vertices = (id: string) =>
      regions.find((region) => region.id === id)!.source_vertex_count;
    expect(counts.regions[left.front]).toEqual([['DefaultA', vertices(left.front)]]);
    expect(counts.regions[right.front]).toEqual([['ContC', vertices(right.front)]]);
    expect(counts.regions[right.back]).toEqual([['DorsAttnA', vertices(right.back)]]);
    // A region with no assigned vertex is left out.
    expect(counts.regions[right.medial]).toBeUndefined();
    const assigned = (side: string) =>
      regions
        .filter(
          ({ atlas, hemisphere, kind }) =>
            atlas === 'schaefer' && hemisphere === side && kind === 'cortex',
        )
        .reduce((sum, region) => sum + region.source_vertex_count!, 0);
    expect(record.assigned_vertices).toEqual({ left: assigned('left'), right: assigned('right') });
    // The viewer reads the counts and attaches the bytes as it does a published anatomy's.
    const shares = readNetworks17Shares(
      counts,
      new Map(regions.map((region) => [region.id, region])),
      record,
    );
    expect(shares.get(left.front)).toEqual([{ network: 'DefaultA', fraction: 1 }]);
    const atlas = await BrainAtlas.load(new URL('manifest.json', BASE), 'hcp-mmp');
    try {
      await atlas.ensureNetworks17('hcp-mmp', BASE);
      expect(atlas.networks17!.shares.get(right.back)).toEqual([
        { network: 'DorsAttnA', fraction: 1 },
      ]);
    } finally {
      atlas.dispose();
    }
  });

  it('publishes the language network: a byte per vertex of each atlas, its figures, and its cut', async () => {
    const { language_network: record } = decoded<{ language_network: LanguageNetwork }>(
      fitted,
      'manifest.json',
    );
    expect(record.people).toBe(804);
    expect(record.display).toEqual([0.1, 0.9]);
    // Every cortex vertex holds its side's value, and the medial wall none.
    expect(record.hemispheres).toEqual({
      left: { share_at_least: { '0.1': 1, '0.25': 1, '0.5': 1 }, maximum: 0.8 },
      right: { share_at_least: { '0.1': 1, '0.25': 0, '0.5': 0 }, maximum: 0.2 },
    });
    expect(record.left_share).toBe(0.8);
    for (const id of FSAVERAGE_ATLASES) {
      const bytes = new Uint8Array(fitted.get(record.files[id]!.file)!);
      expect(bytes.length, id).toBe(record.files[id]!.vertex_count);
      expect(
        [...new Set(bytes)].sort((a, b) => a - b),
        id,
      ).toEqual([0, 51, 204]);
    }
    const volume = await loadVolume(record.volume, BASE);
    const at = (ras: [number, number, number]) => {
      const [i, j, k] = volume.voxel(ras).map(Math.round) as [number, number, number];
      return volume.data[i + volume.shape[0] * (j + volume.shape[1] * k)];
    };
    expect(at([-40, 20, 0])).toBe(204);
    expect(at([40, 20, 0])).toBe(51);
    // Cortex beside the medial wall's vertices, the white matter and the thalamus take none.
    expect(at([-20, 0, 0])).toBe(0);
    expect(at([-40, 10, 0])).toBe(0);
    expect(at([-40, 0, 0])).toBe(0);
    const atlas = await BrainAtlas.load(new URL('manifest.json', BASE), 'hcp-mmp');
    try {
      await atlas.showCircuitMap('language', 'all', BASE);
      expect(atlas.circuitMap).toBe('language');
    } finally {
      atlas.dispose();
    }
  });

  it('publishes the body map: a code per vertex of each atlas on the strip, and its areas', async () => {
    const { body_map: record } = decoded<{ body_map: BodyMap }>(fitted, 'manifest.json');
    expect(record.people).toBe(486);
    expect(record.parts.map(({ id }) => id)).toEqual(['foot', 'hand', 'tongue']);
    expect(record.method).toContain('G_and_S_paracentral or G_and_S_subcentral');
    for (const id of FSAVERAGE_ATLASES) {
      const bytes = new Uint8Array(fitted.get(record.files[id]!.file)!);
      expect(bytes.length, id).toBe(record.files[id]!.vertex_count);
      expect(
        [...new Set(bytes)].sort((a, b) => a - b),
        id,
      ).toEqual([0, 1, 2, 3]);
    }
    // Each vertex of each atlas's meshes holds its band's part on the strip, the front half outside
    // the medial cap that Destrieux labels the precentral gyrus, and none elsewhere.
    const envelopes = readGlb(fitted.get('tissue-envelopes.glb')!);
    const { vertices } = icosphere(3);
    const at = (positions: Float32Array, v: number) => positions.subarray(v * 3, v * 3 + 3).join();
    const expected = new Map<string, number>();
    for (const side of ['left', 'right'] as const) {
      const { positions } = envelopes.find(({ name }) => name === `${side}:pial`)!;
      vertices.forEach(([x, y, z], v) => {
        const strip = y! > 0 && (side === 'left' ? x! : -x!) <= 0.8;
        expected.set(at(positions, v), strip ? bodyByte(side === 'left' ? z! : -z!) & 3 : 0);
      });
    }
    for (const id of FSAVERAGE_ATLASES) {
      const codes = new Uint8Array(fitted.get(record.files[id]!.file)!);
      const drawn = readGlb(fitted.get(`cortex-${id}.glb`)!).flatMap(({ positions }) =>
        Array.from({ length: positions.length / 3 }, (_, v) => expected.get(at(positions, v))),
      );
      expect([...codes], id).toEqual(drawn);
    }
    const { left, right } = record.hemispheres;
    expect([left.moves, right.moves]).toEqual(['right', 'left']);
    for (const side of [left, right]) {
      // The strip is the front half of the cortex outside the medial cap, a tenth of the sphere, midway
      // between the shells (radius 20.75 mm): 0.45 · 4π · 20.75².
      expect(side.strip_mm2 / 2434.8).toBeCloseTo(1, 1);
      expect(side.assigned_share).toBe(1);
      const { foot, hand, tongue } = side.area_mm2;
      expect(foot + hand + tongue).toBeCloseTo(side.strip_mm2, 0);
      // The foot's and the tongue's caps are each 0.35 of the sphere's height, the hand's band 0.3.
      expect(foot / hand).toBeCloseTo(0.35 / 0.3, 0);
      expect(tongue / foot).toBeCloseTo(1, 1);
    }
    // On the left each part reaches the floor on the back half too; on the right nowhere off the strip.
    for (const share of Object.values(left.off_strip_share)) expect(share).toBeCloseTo(0.5, 1);
    expect(right.off_strip_share).toEqual({ foot: 0, hand: 0, tongue: 0 });
    const atlas = await BrainAtlas.load(new URL('manifest.json', BASE), 'hcp-mmp');
    try {
      await atlas.showCircuitMap('body', 'foot', BASE);
      expect(atlas.circuitMap).toBe('body');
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

  describe('with an outlined lesion', () => {
    // The left hemisphere's labelled voxels 13 mm or more in front of its centre.
    const lesioned = () => {
      const scan = syntheticScan();
      const lesion: [number, number, number][] = [];
      for (let v = 0; v < scan.codes.length; v++) {
        const [i, j, k] = [v % GRID[0], ((v / GRID[0]) | 0) % GRID[1], (v / GRID[0] / GRID[1]) | 0];
        if (!scan.codes[v] || i <= 128 || k < 141) continue;
        scan.codes[v] = 25;
        lesion.push([i, j, k]);
      }
      return { ...scan, lesion };
    };
    /** Each left vertex's distance from the lesion, voxel to voxel at mid-thickness: 0 inside it. */
    const distances = (lesion: [number, number, number][]) => {
      const { white, pial } = surfaces.lh;
      return Array.from({ length: white.length / 3 }, (_, v) => {
        const [r, a, s] = [0, 1, 2].map((c) => (white[v * 3 + c]! + pial[v * 3 + c]!) / 2);
        const at = [128 - r!, 128 - s!, 128 + a!].map(Math.round);
        return lesion.reduce(
          (least, voxel) => Math.min(least, Math.hypot(...voxel.map((n, axis) => n - at[axis]!))),
          Infinity,
        );
      });
    };
    const LESION = {
      from: 'suggestion',
      volumes_mm3: { left: 1, right: 0 },
      filled: true,
      mirrored_in_lesion: 0,
    } as const;

    it('files it as a structure, and leaves its vertices unlabelled and without a thickness', async () => {
      const { codes, t1, lesion } = lesioned();
      // A putamen on the front of the lesion, outside the cortex.
      const [fi, fj, fk] = lesion.reduce((front, voxel) => (voxel[2] > front[2] ? voxel : front));
      for (let n = 0; n < 343; n++) {
        const at = [fi + (n % 7), fj + (((n / 7) | 0) % 7), fk + 1 + ((n / 49) | 0)];
        codes[at[0]! + GRID[0] * (at[1]! + GRID[1] * at[2]!)] = 12;
      }
      const scan = await built({
        codes,
        t1,
        anatomy: buildAnatomy(codes, t1, unregistered()),
        surfaces: unregistered(),
        ...(await sources()),
        statistics: () => ({
          ...FOLDED,
          registration: null,
          seconds: { ...FOLDED.seconds, lesion: 9 },
          lesion: { ...LESION, filled: false },
        }),
      });
      const fromLesion = distances(lesion);
      const inside = fromLesion.filter((mm) => !mm).length;
      expect(inside).toBeGreaterThan(50);
      const count = fromLesion.length;
      const labels = new Int16Array(scan.get(vertexLabelsFile('desikan'))!);
      expect([...labels.subarray(0, count)].map((label) => label === -1)).toEqual(
        fromLesion.map((mm) => mm === 0),
      );
      expect(Math.min(...labels.subarray(count))).toBeGreaterThan(0);
      const thickness = new Float32Array(scan.get(VERTEX_THICKNESS_FILE)!);
      expect([...thickness.subarray(0, count)].map((mm) => mm > 0)).toEqual(
        fromLesion.map((mm) => mm >= 10),
      );
      expect(thickness.subarray(count).every((mm) => mm > 0)).toBe(true);

      const manifest = decoded<{
        regions: Region[];
        scan_statistics: { lesion?: string; review?: boolean };
      }>(scan, 'manifest.json');
      expect(manifest.scan_statistics).toMatchObject({ lesion: 'suggestion', review: true });
      expect(JSON.stringify(manifest)).not.toContain('with its lesion filled');
      expect(manifest.regions.find(({ id }) => id === 'aseg:left:25')).toMatchObject({
        source_name: 'Left-Lesion',
        segmentation_volume_mm3: lesion.length,
      });
      // Parcel 11 lies wholly behind the hemisphere's centre, 13 mm from the lesion, as the thalamus is 7 mm.
      expect(
        manifest.regions.flatMap(({ id, lesion: reach }) => (reach ? [[id, reach]] : [])),
      ).toEqual([
        ['desikan:left:28', 'touches'],
        ['aseg:left:12', 'touches'],
      ]);
      expect(
        manifest.regions
          .filter(({ atlas, hemisphere }) => atlas === 'desikan' && hemisphere === 'left')
          .map(({ id }) => id)
          .sort(),
      ).toEqual(['desikan:left:11', 'desikan:left:28']);
      const { labels: names } = decoded<{ labels: Record<string, { name: string }> }>(
        scan,
        'volumes.json',
      );
      expect(names['25']!.name).toBe('Left-Lesion');
      // The cut names its voxels; the right lesion, which this scan has none of, is not in its table.
      type Table = VolumeFile & { labels: { name: string; region_id: string | null }[] };
      const table = (of: Map<string, ArrayBuffer>) =>
        decoded<{ atlases: { desikan: Table } }>(of, 'tissue-labels.json').atlases.desikan;
      const listed = (of: Map<string, ArrayBuffer>) =>
        table(of).labels.filter(({ name }) => name.endsWith('Lesion'));
      expect(listed(scan)).toEqual([
        expect.objectContaining({ name: 'Left-Lesion', region_id: 'aseg:left:25' }),
      ]);
      expect(listed(files)).toEqual([]);
      try {
        serve(scan);
        const cut = await loadVolume(table(scan), BASE);
        const [i, j, k] = cut.voxel([-40, 15, 0]).map(Math.round) as [number, number, number];
        const value = cut.data[i + cut.shape[0] * (j + cut.shape[1] * k)]!;
        expect(table(scan).labels[value]!.name).toBe('Left-Lesion');
      } finally {
        serve(fitted);
      }
    }, 60_000);

    it('says in the maps’ and the thickness’s records what the lesion leaves out', async () => {
      const { codes, t1 } = lesioned();
      const scan = await built({
        codes,
        t1,
        anatomy: buildAnatomy(codes, t1, surfaces, layers),
        surfaces,
        ...(await sources()),
        statistics: () => ({
          ...FOLDED,
          seconds: { ...FOLDED.seconds, lesion: 9 },
          lesion: LESION,
        }),
      });
      type Records = {
        language_network: LanguageNetwork;
        body_map: BodyMap;
        cortical_thickness: CorticalThickness;
      };
      const [without, records] = [fitted, scan].map((of) => decoded<Records>(of, 'manifest.json'));
      const maps = ({ language_network, body_map }: Records) => [language_network, body_map];
      for (const map of maps(records!)) {
        expect(map.lesion).toBe(true);
        expect(map.method).toContain('the cortex a lesion takes');
      }
      expect(records!.language_network.left_share).toBeNull();
      expect(records!.language_network.method).toContain('so no left share is given');
      const onFilled = 'fitted to it with its lesion filled';
      expect(records!.cortical_thickness.method).toContain(
        'a vertex with no cortical label between the surfaces, in the lesion or within 10 mm of it is unmeasured',
      );
      expect(records!.cortical_thickness.source).toBe(
        `TopoFit’s white and pial surfaces of this scan, ${onFilled}`,
      );
      expect(JSON.stringify(records)).toContain(
        `TopoFit’s pial and white surfaces of each hemisphere, ${onFilled}`,
      );
      // Without one, nothing is said of it.
      for (const map of maps(without!)) {
        expect(map).not.toHaveProperty('lesion');
        expect(map.method).not.toContain('lesion');
        expect(map.method).toContain('Areas are on the mid-thickness surface');
      }
      expect(without!.language_network.left_share).toEqual(expect.any(Number));
      expect(without!.language_network.method).toContain(
        'and the left share is the left hemisphere’s part of the value summed over cortex area. The checks',
      );
      expect(without!.cortical_thickness.method).toContain(
        'a vertex with no cortical label between the surfaces is unmeasured. Each region',
      );
      expect(without!.cortical_thickness.source).toBe(
        'TopoFit’s white and pial surfaces of this scan',
      );
      expect(JSON.stringify(without)).not.toContain(onFilled);
    }, 60_000);

    it('keeps the cortex maps whole beside a lesion that takes none of the cortex', async () => {
      const { codes, t1 } = syntheticScan();
      const scan = await built({
        codes,
        t1,
        anatomy: buildAnatomy(codes, t1, surfaces, layers),
        surfaces,
        ...(await sources()),
        statistics: () => ({ ...FOLDED, lesion: LESION }),
      });
      const { language_network, body_map } = decoded<{
        language_network: LanguageNetwork;
        body_map: BodyMap;
      }>(scan, 'manifest.json')!;
      expect(language_network.left_share).toEqual(expect.any(Number));
      expect(language_network.method).toContain('the left share is the left hemisphere’s part');
      for (const map of [language_network, body_map]) {
        expect(map).not.toHaveProperty('lesion');
        expect(map.method).not.toContain('lesion');
      }
    }, 60_000);

    it('keeps fsaverage’s atlases and maps out of it, and labels no cortex from its vertices', () => {
      const { codes, t1, lesion } = lesioned();
      const { atlases, inLesion, maps } = buildAnatomy(codes, t1, surfaces, layers);
      const fromLesion = distances(lesion);
      expect([...inLesion!.left].map(Boolean)).toEqual(fromLesion.map((mm) => mm === 0));
      expect(inLesion!.right.some(Boolean)).toBe(false);
      expect(atlases).toHaveLength(FSAVERAGE_ATLASES.length);
      // The left hemisphere's share would compare an open cortex with a whole one.
      expect(maps!.language.left_share).toBeNull();
      for (const { entry, meshes, vertexLabels } of atlases) {
        const given = layers.labels.lh[entry.id as (typeof FSAVERAGE_ATLASES)[number]];
        expect([...vertexLabels!.left], entry.id).toEqual(
          [...given].map((label, v) => (fromLesion[v] ? label : -2)),
        );
        // The fixture gives every vertex a value; Desikan-Killiany's medial wall takes none.
        const wall = layers.regions.find(({ id }) => id === picks['desikan:left']!.medial)!;
        for (const { region, native, maps } of meshes) {
          if (region.hemisphere !== 'left') continue;
          expect(region.source_vertex_count, region.id).toBe(
            given.filter((label, v) => fromLesion[v] && label === region.source_label_id).length,
          );
          native!.forEach((vertex, n) => {
            const valued =
              fromLesion[vertex]! > 0 && layers.labels.lh.desikan[vertex] !== wall.source_label_id;
            expect(maps!.language[n], `${region.id} ${vertex}`).toBe(valued ? 204 : 0);
            if (!fromLesion[vertex]) expect([maps!.networks17[n], maps!.body[n]]).toEqual([0, 0]);
          });
        }
      }
      // Each left cortical voxel whose nearest vertex the lesion takes: the nearest one outside it.
      const { ribbon } = atlases.find(({ entry }) => entry.id === 'desikan')!;
      const { white, pial } = surfaces.lh;
      let checked = 0;
      ribbon!.voxels.forEach((voxel, n) => {
        const [i, j, k] = [
          voxel % GRID[0],
          ((voxel / GRID[0]) | 0) % GRID[1],
          (voxel / GRID[0] / GRID[1]) | 0,
        ];
        if (i <= 128 || k < 137) return;
        const point = [128 - i, k - 128, 128 - j];
        const apart = [white, pial].flatMap((surface) =>
          fromLesion.map((mm, v) => ({
            taken: mm === 0,
            label: layers.labels.lh.desikan[v]!,
            mm: Math.hypot(...point.map((value, c) => value - surface[v * 3 + c]!)),
          })),
        );
        const nearest = (among: typeof apart) =>
          among.reduce((best, one) => (one.mm < best.mm ? one : best));
        if (!nearest(apart).taken) return;
        checked++;
        const outside = apart.filter(({ taken }) => !taken);
        const least = nearest(outside).mm;
        const labels = outside.filter(({ mm }) => mm - least < 1e-4).map(({ label }) => label);
        expect(labels, `${i} ${j} ${k}`).toContain(
          ribbon!.labels[ribbon!.values[n]!]!.source_label_id,
        );
      });
      expect(checked).toBeGreaterThan(50);
    }, 60_000);
  });
});
