// Loaded when the page is first idle: the first view needs none of it.
import { BufferAttribute, BufferGeometry, Group, LineSegments, Matrix4, Mesh, Plane } from 'three';
import type { Material, Object3D } from 'three';
import type { Emitter, EngineEvents } from './api.ts';
import { lineMaterials } from './diffusion/native-viewer.ts';
import type { BrainAtlas } from './model/brain-atlas.ts';
import type { AtlasManifest } from './model/manifest.ts';
import { depthMaterial } from './render/draw-order.ts';
import { LAYER, refreshLayers } from './render/materials.ts';
import { addMriSurfaceAppearance, createMriUniforms } from './render/mri-material.ts';
import { programCopy } from './render/shader-patch.ts';
import type { SolidSections } from './tissues/solid-sections.ts';

/** How many of the cut's program samples are prepared before the page is given a turn. */
const CUT_PROGRAMS_PART = 48;

type Surface = Mesh<BufferGeometry, Material>;
/** One loaded mesh per kind of material the surfaces draw with, by the kind's name. */
type Kinds = ReadonlyMap<string, Surface>;

/** White matter is a kind of its own: it is dressed apart from the structures, whose key it can share. */
export function programKinds({
  layers,
  whiteMatterSurfaces,
}: Pick<BrainAtlas, 'layers' | 'whiteMatterSurfaces'>): Kinds {
  const kinds = new Map<string, Surface>();
  const sources: [string, Surface[]][] = [
    ['layer', [...layers.values()].flatMap((layer) => layer.meshes)],
    ['white-matter', whiteMatterSurfaces?.meshes ?? []],
  ];
  for (const [source, meshes] of sources) {
    for (const mesh of meshes) {
      const { material } = mesh;
      refreshLayers(material);
      const kind = [
        source,
        material.type,
        material.customProgramCacheKey(),
        material.side,
        material.defines?.['PLANUM_LAYERS'],
      ];
      kinds.set(kind.join('|'), mesh);
    }
  }
  return kinds;
}

/** A copy of `mesh`'s material, see-through or not, drawn as it would be: a see-through cortex in one pass (`drawDepthFirst`). */
function seeThroughCopy(mesh: Surface, transparent: boolean): Material {
  const copy = programCopy(mesh.material);
  copy.transparent = transparent;
  copy.forceSinglePass = transparent && Boolean(mesh.userData['cortical']);
  return copy;
}

/**
 * `PLANUM_LAYERS` for each map this brain publishes on a material's cortex, drawn alone; none where one
 * program holds every map (`selectLayers`). The reader's own maps are not known ahead.
 */
function mapLayers({ defines, userData }: Material, manifest: AtlasManifest): number[] {
  if (defines?.['PLANUM_LAYERS'] === undefined) return [];
  const { userMap: _, circuit, visual, ...colours } = LAYER;
  return [
    ...Object.entries(colours)
      .filter(([map]) => userData[`${map}Mix`])
      .map(([, layer]) => layer),
    ...(userData['circuitMap'] ? [circuit] : []),
    ...(manifest.retinotopy ? [visual] : []),
  ];
}

/** A detached mesh whose material compiles one program, named for it: one sent need not be sent again. */
function sample(name: string, geometry: BufferGeometry, material: Material): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  return mesh;
}

/** The depth drawn just before a see-through cortex (`drawDepthFirst`), clipped in a cut. */
function depthSamples(kind: Mesh<BufferGeometry>, clippingPlanes: Plane[] | null): Mesh[] {
  if (!kind.userData['cortical']) return [];
  const material = Object.assign(depthMaterial(), { clippingPlanes });
  return [sample(clippingPlanes ? 'cut depth' : 'depth', kind.geometry, material)];
}

const seeThroughSamples = (kinds: Kinds): Mesh[] =>
  [...kinds].map(([name, kind]) =>
    sample(`see-through ${name}`, kind.geometry, seeThroughCopy(kind, true)),
  );

/**
 * Detached meshes on the loaded geometry, in a copy of each kind of material as Focus draws it
 * (see-through) and, until a scan is attached, as the T1 MRI colour does. Never disposed: disposing a
 * material releases the programs it compiled.
 */
export function openingSamples(
  kinds: Kinds,
  { materials, whiteMatterSurfaces }: Pick<BrainAtlas, 'materials' | 'whiteMatterSurfaces'>,
): Mesh[] {
  if (materials.mri) return seeThroughSamples(kinds);
  const scan = createMriUniforms({
    texture: null,
    worldToVoxel: new Matrix4(),
    volume: { shape: [1, 1, 1] },
  });
  const scanned = [...kinds].map(([name, kind]) => {
    const material = programCopy(kind.material);
    addMriSurfaceAppearance(material, scan, materials.sampleOf(kind, whiteMatterSurfaces));
    return sample(`scanned ${name}`, kind.geometry, material);
  });
  return [...seeThroughSamples(kinds), ...scanned];
}

/** One segment in each of the bundles' materials, uncut. */
function tractSamples(): LineSegments[] {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
  geometry.setAttribute('color', new BufferAttribute(new Uint16Array(6), 3, true));
  return Object.values(lineMaterials([])).map((material) => new LineSegments(geometry, material));
}

/**
 * Each kind of material as Focus draws it and, where the cortex compiles only the map it draws
 * (`selectLayers`), one copy for each published map.
 */
export function surfaceSamples(kinds: Kinds, manifest: AtlasManifest): Mesh[] {
  return [
    ...seeThroughSamples(kinds),
    ...[...kinds].flatMap(([name, kind]) => [
      ...depthSamples(kind, null),
      ...mapLayers(kind.material, manifest).map((layer) => {
        const mapped = programCopy(kind.material);
        mapped.defines!['PLANUM_LAYERS'] = layer;
        return sample(`map ${layer} ${name}`, kind.geometry, mapped);
      }),
    ]),
  ];
}

/**
 * Copies of each kind of material clipped as a cut draws it, opaque and see-through: three compiles a
 * see-through double-sided material as two passes.
 */
export function cutSamples(kinds: Kinds): Mesh[] {
  const planes = [new Plane()];
  return [...kinds].flatMap(([name, kind]) => [
    ...[false, true].map((transparent) => {
      const clipped = seeThroughCopy(kind, transparent);
      clipped.clippingPlanes = planes;
      return sample(`cut ${transparent} ${name}`, kind.geometry, clipped);
    }),
    ...depthSamples(kind, planes),
  ]);
}

/** Compiles programs ahead of the frame that first draws with them. Nothing drawn changes. */
export function createProgramsAhead({
  atlas,
  solids,
  compile,
  on,
  disposed,
}: {
  atlas: Pick<
    BrainAtlas,
    | 'layers'
    | 'whiteMatterSurfaces'
    | 'materials'
    | 'manifest'
    | 'settings'
    | 'addEventListener'
    | 'removeEventListener'
  >;
  solids: Pick<SolidSections, 'programSamples'>;
  compile: (root: Object3D) => Promise<void>;
  on: Emitter<EngineEvents>['on'];
  disposed: () => boolean;
}) {
  let cutSent = false;
  let sent = new Set<string>();
  // A lost context takes its programs with it, and may never report the ones being compiled.
  let loseContext!: () => void;
  let lost = new Promise<void>((resolve) => (loseContext = resolve));
  on('contextLost', () => loseContext());
  on('contextRestored', () => {
    loseContext();
    lost = new Promise((resolve) => (loseContext = resolve));
    cutSent = false;
    sent = new Set();
  });

  const unsent = (samples: Mesh[]) =>
    samples.filter(({ name }) => !sent.has(name) && sent.add(name));
  /** Resolves even when the programs fail: the frame that needs them compiles them then. */
  const send = async (samples: Object3D[]) => {
    try {
      await Promise.race([compile(new Group().add(...samples)), lost]);
    } catch (error) {
      console.warn('Programs could not be compiled ahead:', error);
    }
  };

  /** A first Focus's, T1 MRI colour's and Tracts tab's programs. */
  const opening = async () => {
    if (disposed()) return;
    await send([...unsent(openingSamples(programKinds(atlas), atlas)), ...tractSamples()]);
  };

  let ready = false;
  /**
   * The rest of the surfaces' programs, once the page is ready: the start does not wait on them. One
   * at a time, so the driver compiles what the reader opens meanwhile between two.
   */
  const surfaces = async () => {
    ready = true;
    for (const mesh of unsent(surfaceSamples(programKinds(atlas), atlas.manifest))) {
      if (disposed()) return;
      await send([mesh]);
    }
  };

  const sendCut = async () => {
    if (disposed()) return;
    const samples = unsent(cutSamples(programKinds(atlas)));
    if (!cutSent) samples.push(...solids.programSamples());
    cutSent = true;
    // Every solid brings three materials of its own, some nine hundred in all, and preparing each
    // is a few tenths of a millisecond: sent in one go they held the page for the sum. They go in
    // parts, with the page free to draw and to answer between two.
    const compiled: Promise<void>[] = [];
    for (let at = 0; at < samples.length; at += CUT_PROGRAMS_PART) {
      await new Promise((resolve) => setTimeout(resolve));
      if (disposed()) return;
      compiled.push(send(samples.slice(at, at + CUT_PROGRAMS_PART)));
    }
    await Promise.all(compiled);
  };
  let cuts = Promise.resolve();
  /** Compile the cut's programs not sent yet; resolves once every one sent so far is ready. */
  const cut = () => (cuts = cuts.then(sendCut));

  // Attached with the first T1 MRI colour, the scan gives every surface another program.
  const onChange = () => {
    if (atlas.settings.surfaceColor !== 'mri') return;
    atlas.removeEventListener('change', onChange);
    if (!ready) return;
    const recompile = () => {
      void surfaces();
      if (cutSent) void cut();
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(recompile);
    else setTimeout(recompile, 0);
  };
  atlas.addEventListener('change', onChange);

  return { opening, surfaces, cut };
}

export type ProgramsAhead = ReturnType<typeof createProgramsAhead>;
