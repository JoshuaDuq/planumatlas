import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { decodeState } from '../../web/src/lib/core/state/url-state.ts';
import type { Catalogue } from '../src/regions.ts';
import { colorOf, passes, readTracts } from '../src/tracts.ts';
import { read } from '../src/disk.ts';
import { createHttpApp } from '../src/http.ts';
import { centerOf, levelCenterOf } from '../src/scan.ts';
import { areaOf, type Section, STEP_MM, surrounds } from '../src/section.ts';
import { createServer, type Shown, TRACT_NAMES } from '../src/server.ts';
import {
  cortexAt,
  definitions,
  models,
  onTemplate,
  streamlines,
  sulcusAt,
  tractFiles,
  volume,
  whole,
} from './published.ts';

const dist = new URL('../dist/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', models), 'utf8'));
const published = new Set(manifest.regions.map(({ id }: { id: string }) => id));
const { regions, parcels: numbered, tracts }: Catalogue = JSON.parse(
  readFileSync(new URL('regions.json', dist), 'utf8'),
);
const drawn = readTracts(
  new Uint8Array(gunzipSync(readFileSync(new URL('tracts.gz', dist)))).buffer,
  tracts,
);

const client = new Client({ name: 'test', version: '0.0.0' });
const [ours, theirs] = InMemoryTransport.createLinkedPair();
await Promise.all([createServer(read).connect(theirs), client.connect(ours)]);

async function ask(names: string | string[], rest: Record<string, string> = {}) {
  const args = { regions: [names].flat(), ...rest };
  const result = await client.callTool({
    name: 'show_brain_regions',
    arguments: args,
  });
  const content = result.content as { text: string }[];
  return {
    isError: result.isError,
    texts: content.map(({ text }) => text),
    shown: result.structuredContent as unknown as Shown,
    section: result._meta?.section as Section | undefined,
  };
}

/** Bounds of every mesh in mm, from the glTF header alone. */
function bounds(file: URL) {
  const raw = readFileSync(file);
  const bytes = file.pathname.endsWith('.gz') ? gunzipSync(raw) : raw;
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  return new Map<string, number[]>(
    gltf.nodes
      .filter((node: any) => node.mesh !== undefined)
      .map((node: any) => {
        const primitive = gltf.meshes[node.mesh].primitives[0];
        const { min, max } = gltf.accessors[primitive.attributes.POSITION];
        const scale = node.scale?.[0] ?? 1;
        return [node.name, [...min, ...max].map((value) => value * scale * 1000)];
      }),
  );
}

const publishedBounds = bounds(new URL('learning.glb', models));
/** From the model's metres to the right, up and back, to R, A, S millimetres. */
function scanBounds(id: string) {
  const [x0, y0, z0, x1, y1, z1] = publishedBounds.get(id) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return { min: [x0, -z1, y0], max: [x1, -z0, y1] };
}

const parcels = manifest.regions.filter(
  ({ atlas, kind, hemisphere }: any) =>
    atlas === 'desikan' && kind === 'cortex' && hemisphere === 'left',
);
const members = (shown: Shown) => shown.regions.map((region) => region.members.toSorted());

test('all 34 Desikan-Killiany regions are offered, and no name belongs to two regions', async () => {
  const offered = regions
    .filter(({ cortical, members }) => cortical && members.left.length === 1)
    .flatMap(({ members }) => members.left)
    .filter((id) => id.startsWith('desikan:'));
  assert.deepEqual(offered.toSorted(), parcels.map(({ id }: any) => id).toSorted());
  for (const region of regions) {
    for (const name of [region.id, region.name.en, region.name.fr, ...region.aliases]) {
      assert.equal((await ask(name)).shown?.regions[0]!.name, region.name.en, name);
    }
  }
});

test('a plural or a side in a name asks for the same structure', async () => {
  for (const [name, id, sides] of [
    ['hippocampi', 'hippocampus', ['left', 'right']],
    ['nucleus accumbens', 'accumbens', ['left', 'right']],
    ['accumbens', 'accumbens', ['left', 'right']],
    ['the amygdalae', 'amygdala', ['left', 'right']],
    ['thalami', 'thalamus', ['left', 'right']],
    ['fornices', 'fornix', ['left', 'right']],
    ['red nuclei', 'red-nucleus', ['left', 'right']],
    ['noyaux rouges', 'red-nucleus', ['left', 'right']],
    ['corticospinal tracts', 'corticospinal-tract', ['left', 'right']],
    ['right hippocampus', 'hippocampus', ['right']],
    ['l’hippocampe gauche', 'hippocampus', ['left']],
    ['right temporal lobe', 'temporal-lobe', ['right']],
    ['left/right hippocampus', 'hippocampus', ['left', 'right']],
  ] as const) {
    const { shown } = await ask(name);
    const { members } = regions.find((region) => region.id === id)!;
    assert.deepEqual(shown?.sides, sides, name);
    assert.deepEqual(
      shown.regions[0]!.members.toSorted(),
      sides.flatMap((side) => members[side]).toSorted(),
      name,
    );
  }
  const two = await ask(['left hippocampus', 'right amygdala']);
  assert.deepEqual(two.shown.sides, ['left', 'right']);
  // The side of a name that is refused is not one that was drawn.
  const beside = await ask(['left hippocampus', 'right habenula']);
  assert.deepEqual(beside.shown.sides, ['left']);
  const other = await ask('right hippocampus', { hemisphere: 'left' });
  assert.deepEqual(other.shown.sides, ['left', 'right']);
  for (const name of ['cerebellar peduncles', 'gyrus droit', 'left']) {
    assert.equal((await ask(name)).isError, true, name);
  }
});

test('every structure Planum teaches is drawn, and every one but a source’s own cut has its name', () => {
  const taught = manifest.regions.filter(({ atlas }: any) => atlas === 'learning');
  const units = ({ members }: Catalogue['regions'][number]) => Object.values(members).flat();
  const drawn = new Set(regions.flatMap(units));
  assert.deepEqual(
    taught.filter(({ id }: any) => !drawn.has(id)),
    [],
  );
  const own = new Set(
    regions
      .filter(({ members }) => members.left.length + members.midline.length === 1)
      .flatMap(units),
  );
  const unnamed = taught.filter(({ id }: any) => !own.has(id));
  assert.deepEqual(
    [...new Set(unnamed.map(({ display_names }: any) => display_names.en))],
    ['Midbrain territory', 'Medullary territory', 'Caudal medulla'],
  );
});

test('the four lobes, the cingulate cortex and the insula share out the cortex', () => {
  const lobes = regions.filter(({ id }) => /-lobe$|^cingulate-cortex$|^insula$/.test(id));
  assert.equal(lobes.length, 6);
  const shared = lobes.flatMap(({ members }) => members.left);
  assert.deepEqual(shared.toSorted(), parcels.map(({ id }: any) => id).toSorted());
});

test('a name the atlas does not draw is refused, never answered with a near one', async () => {
  const absent = ['Broca’s area', 'M1', 'hippocampu', 'nucleus accumbens core', ''];
  for (const name of [
    ...absent,
    'angular gyrus',
    'prefrontal cortex',
    'inferior colliculus',
    'medial geniculate nucleus',
    'nucleus basalis of Meynert',
    'splenium',
    'septal nuclei',
    // Labelled in part, or too small to be drawn.
    'lateral sulcus',
    'cingulate sulcus',
    'raphe nuclei',
    'pineal gland',
    'habenula',
    'basal nucleus',
    'basal nuclei',
    'constructor',
    'bed nucleus',
  ]) {
    const alone = await ask(name);
    assert.equal(alone.isError, true, name);
    assert.equal(alone.shown, undefined);
    assert.ok(alone.texts[0]!.includes(`“${name}”`));
    assert.match(alone.texts[1]!, /Hippocampal formation/);

    const beside = await ask(['thalamus', name]);
    assert.deepEqual(
      beside.shown.regions.map((region) => region.name),
      ['Thalamus'],
    );
    assert.deepEqual(beside.shown.missing, [name]);
    assert.match(beside.texts[0]!, /Not drawn/);
  }
  assert.deepEqual((await ask('thalamus')).shown.missing, []);
  assert.deepEqual((await ask(['M1', 'thalamus', 'M1'])).shown.missing, ['M1']);
  assert.equal((await ask('a'.repeat(201))).isError, true);
});

test('spaces, hyphens, digits and endings do not tell two names apart', async () => {
  for (const [name, id] of [
    ['pre-central gyrus', 'precentral'],
    ['parietooccipital sulcus', 'parieto-occipital-sulcus'],
    ['faisceau cortico-spinal', 'corticospinal-tract'],
    ['lobes frontaux', 'frontal-lobe'],
    ['Heschls gyrus', 'transversetemporal'],
    ['crus 1', 'crus-i'],
    ['lobules 1-4', 'lobules-i-iv'],
    ['SLF2', 'superior-longitudinal-fasciculus-ii'],
  ] as const) {
    assert.deepEqual((await ask(name)).shown?.regions, (await ask(id)).shown.regions, name);
  }
});

test('groups are exactly their parts', async () => {
  const cases: [string, string[]][] = [
    ['lenticular nucleus', ['pallidum-external', 'pallidum-internal', 'putamen']],
    ['striatum', ['accumbens', 'caudate', 'putamen']],
  ];
  for (const [name, units] of cases) {
    const { shown } = await ask(name, { hemisphere: 'left' });
    assert.deepEqual(members(shown), [units.map((unit) => `learning:left:${unit}`)]);
  }
});

test('a cortical region answers to its short name and to either ending', async () => {
  for (const name of ['lateral occipital', 'lateral occipital gyrus', 'lateral occipital cortex']) {
    const { shown } = await ask(name);
    assert.equal(shown.regions[0]!.name, 'Lateral occipital cortex');
    assert.deepEqual(members(shown), [['desikan:left:11']]);
  }
});

test('a conversation in any language gets a picture, in French only for French', async () => {
  for (const [language, written] of [
    ['es', 'en'],
    ['zh-Hans', 'en'],
    ['Arabic', 'en'],
    ['fr-CA', 'fr'],
    ['FR', 'fr'],
    ['fr_CA', 'fr'],
    ['fra', 'fr'],
    ['French', 'fr'],
    ['français', 'fr'],
    // Western Frisian.
    ['fry', 'en'],
  ] as const) {
    const { isError, shown } = await ask('hippocampus', { language });
    assert.ok(!isError, language);
    assert.equal(shown.language, written, language);
  }
});

test('hemisphere and language are the ones asked for', async () => {
  const right = await ask('the Precentral Gyrus', { hemisphere: 'right' });
  assert.deepEqual(members(right.shown), [['desikan:right:24']]);
  const french = await ask('l’hippocampe', { language: 'fr' });
  assert.equal(french.shown.regions[0]!.name, 'Formation hippocampique');
  assert.deepEqual(members(french.shown), [
    ['learning:left:hippocampus', 'learning:right:hippocampus'],
  ]);
  const midline = await ask('corpus callosum', { hemisphere: 'left' });
  assert.equal(midline.shown.regions[0]!.midline, true);
});

test('structures keep the order asked for, and a part is drawn over its whole', async () => {
  const pair = await ask(['temporal lobe', 'fusiform gyrus']);
  const [lobe, fusiform] = members(pair.shown);
  assert.deepEqual(fusiform, ['desikan:left:7']);
  assert.equal(lobe!.length, 8);
  assert.ok(!lobe!.includes('desikan:left:7'));
  assert.match(pair.texts[0]!, /Temporal lobe, in blue[^]*Fusiform gyrus, in raspberry/);
  assert.match(pair.shown.link, /desikan:left:7:raspberry/);

  const parts = ['rostralanteriorcingulate', 'caudalanteriorcingulate'];
  const covered = await ask(['anterior cingulate cortex', ...parts]);
  assert.equal(covered.isError, true);
  assert.match(covered.texts[0]!, /^Anterior cingulate cortex:/);
});

test('four structures are drawn together, and a fifth is refused', async () => {
  const lobes = ['frontal lobe', 'parietal lobe', 'temporal lobe', 'occipital lobe'];
  const { shown, texts } = await ask(lobes);
  assert.equal(shown.regions.length, 4);
  assert.match(texts[0]!, /Occipital lobe, in violet/);
  // Too many gyri to highlight one by one, so the link opens Planum's own lobe colours.
  assert.equal(decodeState(new URL(shown.link).hash).state.surfaceColor, 'lobe');
  assert.equal((await ask([...lobes, 'insula'])).isError, true);
});

test('surface cortex is drawn solid, from where the asked regions show', async () => {
  const lobes = ['frontal lobe', 'occipital lobe'];
  const cases: [string[], string, string, boolean][] = [
    [lobes, 'left', 'lateral', false],
    [lobes, 'both', 'raised', false],
    [['fusiform gyrus'], 'both', 'inferior', true],
    [['precuneus'], 'right', 'medial', false],
    [['superior frontal gyrus', 'precentral gyrus'], 'left', 'raised', false],
    [['superior frontal gyrus'], 'both', 'raised', false],
    [['precuneus'], 'both', 'oblique', true],
    [['insula'], 'left', 'lateral', true],
    [['pericalcarine cortex'], 'left', 'medial', true],
    [['parahippocampal gyrus'], 'left', 'inferior', true],
    [['entorhinal cortex'], 'left', 'inferior', false],
    [['frontal pole', 'precentral gyrus'], 'left', 'oblique', false],
    [['hippocampus'], 'left', 'oblique', true],
    [['hippocampus', 'amygdala'], 'both', 'low', true],
    [['hippocampus', 'insula'], 'both', 'oblique', true],
  ];
  for (const [names, hemisphere, view, seeThrough] of cases) {
    const { shown } = await ask(names, { hemisphere });
    assert.deepEqual([shown.view, shown.seeThrough], [view, seeThrough], `${names} ${hemisphere}`);
  }
});

test('Planum reads every link and publishes what it names', async () => {
  const structures = regions.filter(({ tract }) => !tract);
  const sets = [...structures.map(({ id }) => [id]), ['hippocampus', 'amygdala', 'fornix']];
  for (const set of sets) {
    for (const hemisphere of ['left', 'both']) {
      const { shown } = await ask(set, { hemisphere });
      const { state, rejected } = decodeState(new URL(shown.link).hash);
      assert.deepEqual(rejected, [], set[0]);
      const named = [state.selectedRegion, ...(state.highlights ?? []).map(({ region }) => region)];
      const ids = named.filter(Boolean);
      // These have more parts than a link can highlight.
      if (!['cerebellum', 'cerebral-cortex'].includes(set[0]!)) assert.ok(ids.length, set[0]);
      for (const id of ids) assert.ok(published.has(id), `${set[0]}: ${id}`);
    }
  }
});

test('each light mesh fills the bounds of the published one to 1 mm', () => {
  const originals = new Map([
    ...bounds(new URL('cortex-desikan.glb', models)),
    ...bounds(new URL('learning.glb', models)),
    ...bounds(new URL('cortex-destrieux.glb', models)),
    ...bounds(new URL('arousal-nuclei.glb', models)),
  ]);
  const light = bounds(new URL('scene.glb.gz', dist));
  const structures = regions.filter(({ tract }) => !tract);
  for (const id of structures.flatMap(({ members }) => Object.values(members).flat())) {
    const expected = originals.get(id)!;
    light.get(id)!.forEach((value, index) => {
      assert.ok(
        Math.abs(value - expected[index]!) <= 1.01,
        `${id}: ${value} for ${expected[index]}`,
      );
    });
  }
});

test('no light mesh of a structure loses or gains more than 2% of the published volume', async () => {
  const { meshes } = JSON.parse(readFileSync(new URL('sections.json', dist), 'utf8'));
  const io = new NodeIO().registerExtensions([KHRMeshQuantization]);
  const document = await io.read(new URL('learning.glb', models).pathname);
  for (const node of document.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    const primitive = node.getMesh()!.listPrimitives()[0]!;
    const positions = primitive.getAttribute('POSITION')!;
    const index = primitive.getIndices()!.getArray()!;
    let six = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => positions.getElement(index[i + k]!, [0, 0, 0])) as [
        number[],
        number[],
        number[],
      ];
      for (const axis of [0, 1, 2]) {
        const [next, last] = [(axis + 1) % 3, (axis + 2) % 3];
        six += a[axis]! * (b[next]! * c[last]! - b[last]! * c[next]!);
      }
    }
    const [metres] = node.getWorldScale();
    const published = Math.abs(six / 6) * (metres * 1000) ** 3;
    const { volume } = meshes[node.getName()];
    // Written in whole mm³.
    assert.ok(
      Math.abs(volume - published) <= 0.02 * published + 0.5,
      `${node.getName()}: ${volume} mm³ for ${published}`,
    );
  }
});

const volumes = JSON.parse(readFileSync(new URL('volumes.json', models), 'utf8'));

test('a section is the published scan, the scanned person’s right at the left', async () => {
  const scan = volume(volumes.mri);
  const { window_center: middle, window_width: width } = volumes.display;
  const cases = [
    {
      ask: 'corpus callosum',
      plane: 'sagittal',
      ras: (x: number, y: number, at: number) => [at, -x, y],
    },
    {
      ask: 'hippocampus',
      plane: 'axial',
      ras: (x: number, y: number, at: number) => [-x, y, at],
    },
    {
      ask: ['thalamus', 'caudate', 'hippocampus', 'amygdala'],
      plane: 'coronal',
      ras: (x: number, y: number, at: number) => [-x, at, y],
    },
  ];
  for (const { ask: names, plane, ras } of cases) {
    const { section, shown } = await ask(names);
    assert.equal(section!.plane, plane);
    assert.equal(shown.section!.plane, plane);
    const { across, up, at } = section!;
    const pixels = gunzipSync(Buffer.from(section!.pixels, 'base64'));
    const columns = across[1] - across[0] + 1;
    assert.equal(pixels.length, columns * (up[1] - up[0] + 1));
    for (let pixel = 0; pixel < pixels.length; pixel += 97) {
      const x = across[0] + (pixel % columns);
      const y = up[1] - Math.floor(pixel / columns);
      const grey = ((scan.read(ras(x, y, at)) - middle) / width + 0.5) * 255;
      assert.ok(
        Math.abs(pixels[pixel]! - Math.max(0, Math.min(255, grey))) <= 1,
        `${plane} ${x} ${y}`,
      );
    }
  }
});

test('structures are measured where the label volume has them', () => {
  const { data, shape, affine } = volume(volumes.segmentation);
  for (const [mesh, label] of [
    ['learning:ventricles-left', [4, 5]],
    ['learning:ventricles-right', [43, 44]],
  ] as const) {
    const sum = [0, 0, 0];
    let count = 0;
    data.forEach((value, index) => {
      if (!(label as readonly number[]).includes(value)) return;
      const voxel = [
        index % shape[0],
        Math.floor(index / shape[0]) % shape[1],
        Math.floor(index / shape[0] / shape[1]),
        1,
      ];
      for (const row of [0, 1, 2]) {
        sum[row]! += voxel.reduce((total, at, column) => total + affine[row][column] * at, 0);
      }
      count++;
    });
    centerOf([mesh]).forEach((mm, axis) =>
      assert.ok(Math.abs(mm - sum[axis]! / count) < 1, `${mesh} axis ${axis}: ${mm}`),
    );
  }
});

test('cortex on a section is where the published labels have it', async () => {
  const { section, shown } = await ask(['precentral gyrus', 'postcentral gyrus'], {
    hemisphere: 'left',
  });
  const { across, up, at, plane, cuts } = section!;
  const columns = across[1] - across[0] + 1;
  const names = gunzipSync(Buffer.from(section!.parcels, 'base64'));
  for (const id of members(shown).flat()) {
    const steps = new Int16Array(
      new Uint8Array(gunzipSync(Buffer.from(cuts[id]!, 'base64'))).buffer,
    );
    const outline = Array.from(steps, (step) => step * STEP_MM);
    let [voxels, inside] = [0, 0];
    names.forEach((name, pixel) => {
      const x = across[0] + (pixel % columns);
      const y = up[1] - Math.floor(pixel / columns);
      const ras = {
        sagittal: [at, -x, y],
        coronal: [-x, at, y],
        axial: [-x, y, at],
      }[plane];
      const cortex = cortexAt(ras);
      assert.equal(numbered[name - 1], cortex, `${ras}`);
      if (cortex !== id) return;
      voxels++;
      if (surrounds(outline, x, y)) inside++;
    });
    // A millimetre voxel at the edge of a fold may have its centre just outside the surfaces.
    assert.ok(inside / voxels > 0.85, `${id}: ${inside} of ${voxels} voxels`);
    assert.ok(Math.abs(areaOf(outline) / voxels - 1) < 0.1, `${id}: ${areaOf(outline)} mm²`);
  }
});

test('a sulcus on a section is where the Destrieux labels have it', async () => {
  const sulci = regions.filter(({ sources }) => sources.includes('Destrieux'));
  assert.equal(sulci.length, 11);
  for (const { id: name } of sulci) {
    const { section, shown } = await ask(name);
    const { across, up, at, plane, cuts } = section!;
    const outlines = members(shown)[0]!.map((id) =>
      Array.from(
        new Int16Array(new Uint8Array(gunzipSync(Buffer.from(cuts[id]!, 'base64'))).buffer),
        (step) => step * STEP_MM,
      ),
    );
    let [voxels, inside] = [0, 0];
    for (let y = up[0]; y <= up[1]; y++) {
      for (let x = across[0]; x <= across[1]; x++) {
        const ras = { sagittal: [at, -x, y], coronal: [-x, at, y], axial: [-x, y, at] }[plane];
        if (!members(shown)[0]!.includes(sulcusAt(ras) ?? '')) continue;
        voxels++;
        if (outlines.some((outline) => surrounds(outline, x, y))) inside++;
      }
    }
    assert.ok(voxels > 30, `${name}: ${voxels} voxels`);
    assert.ok(inside / voxels > 0.85, `${name}: ${inside} of ${voxels} voxels`);
  }
});

test('the sulci and the nuclei of the brainstem lie where textbooks have them', () => {
  const at = (id: string) => {
    const { members } = regions.find((region) => region.id === id)!;
    return levelCenterOf([...members.left, ...members.midline]);
  };
  const [ahead, up] = [1, 2];
  for (const [axis, lower, middle, higher] of [
    [ahead, 'postcentral', 'central-sulcus', 'precentral'],
    [ahead, 'central-sulcus', 'precentral', 'precentral-sulcus'],
    [ahead, 'postcentral-sulcus', 'postcentral', 'central-sulcus'],
    [up, 'lingual', 'calcarine-sulcus', 'cuneus'],
    [up, 'middletemporal', 'superior-temporal-sulcus', 'supramarginal'],
    [up, 'inferior-temporal-sulcus', 'superior-temporal-sulcus', 'central-sulcus'],
    [up, 'inferior-frontal-sulcus', 'middle-frontal-gyrus', 'superior-frontal-sulcus'],
    // The parieto-occipital sulcus divides the cuneus from the precuneus.
    [ahead, 'cuneus', 'parieto-occipital-sulcus', 'precuneus'],
    // From the pons to the midbrain.
    [up, 'median-raphe', 'dorsal-raphe', 'periaqueductal-grey'],
    [up, 'medulla', 'locus-coeruleus', 'periaqueductal-grey'],
    // The aqueduct's grey is behind the red nucleus.
    [ahead, 'cerebellum', 'periaqueductal-grey', 'red-nucleus'],
  ] as const) {
    const [a, b, c] = [lower, middle, higher].map((id) => at(id)[axis]!) as [
      number,
      number,
      number,
    ];
    assert.ok(a < b && b < c, `${lower} ${a}, ${middle} ${b}, ${higher} ${c}`);
  }
});

test('what would hide another structure is see-through, and only that', async () => {
  const cases: [string[], string[]][] = [
    [['midbrain', 'red nucleus'], ['Midbrain']],
    [['locus coeruleus', 'brainstem'], ['Brainstem']],
    [
      ['precentral gyrus', 'central sulcus', 'postcentral gyrus'],
      ['Precentral gyrus', 'Postcentral gyrus'],
    ],
    [['superior frontal gyrus', 'central sulcus'], []],
    [['hippocampus', 'amygdala'], []],
    [['caudate', 'putamen', 'globus pallidus', 'subthalamic nucleus'], []],
    [['midbrain'], []],
  ];
  for (const [names, open] of cases) {
    const { shown, texts } = await ask(names);
    assert.deepEqual(
      shown.regions.filter((region) => region.open).map(({ name }) => name),
      open,
      names.join(),
    );
    assert.equal(
      texts[0]!.match(/ is see-through too, as it would hide /g)?.length ?? 0,
      open.length,
    );
  }
});

test('a link with a sulcus shows it in the atlas that has it, and says what it leaves out', async () => {
  const { shown, texts } = await ask(['precentral gyrus', 'central sulcus', 'thalamus']);
  const { state, rejected } = decodeState(new URL(shown.link).hash);
  assert.deepEqual(rejected, []);
  assert.equal(state.atlas, 'destrieux');
  assert.deepEqual(state.highlights!.map(({ region }) => region).toSorted(), [
    'destrieux:left:46',
    'destrieux:right:46',
    'learning:left:thalamus',
    'learning:right:thalamus',
  ]);
  assert.match(texts[0]!, /In Planum \([^)]*without the gyri\)/);
  assert.doesNotMatch((await ask('central sulcus')).texts[0]!, /without the gyri/);
});

test('each structure is defined as in the definitions file, and a group or a tract is not', () => {
  // Ids in the file leave the side out, and name one side or both of the shared ones.
  const written = (mesh: string) =>
    definitions.find(
      ({ id, also = [] }: any) =>
        [
          mesh,
          mesh.replace(/:(left|right|midline):/, ':'),
          mesh.replace(/-(left|right)$/, ''),
        ].includes(id) || also.includes(mesh),
    );
  let defined = 0;
  for (const { id, tract, members, definition } of regions) {
    const texts = new Set(Object.values(members).flat().map(written));
    const [only] = texts;
    assert.equal(Boolean(definition), !tract && texts.size === 1, id);
    if (!definition) continue;
    defined++;
    const { text, papers } = whole(only);
    // In the words of a card that draws the regions asked for alone.
    const plain = (words: string) =>
      words
        .replace('are shown separately', 'are not included')
        .replace('is shown separately', 'is not included')
        .replace('sont représentés séparément', 'ne sont pas inclus')
        .replace('sont représentées séparément', 'ne sont pas incluses')
        .replace('est représenté séparément', 'n’est pas inclus')
        .replace('The teaching set includes', 'The region shown includes')
        .replace('L’Ensemble pédagogique inclut', 'La région montrée inclut');
    assert.deepEqual(definition.text, { en: plain(text.en), fr: plain(text.fr) }, id);
    assert.deepEqual(
      definition.sources.map(({ href }) => href),
      papers.map(({ doi }: any) => `https://doi.org/${doi}`),
      id,
    );
  }
  assert.ok(defined > 100, `${defined}`);
});

test('the text says what is on screen', async () => {
  const pair = await ask(['hippocampus', 'amygdala'], { hemisphere: 'left' });
  // Every anatomy text puts the amygdala in front of the hippocampus.
  assert.match(
    pair.texts[0]!,
    /from Hippocampal formation: Amygdala[^.;]*, about \d+ mm farther forward/,
  );
  assert.match(pair.texts[0]!, /scanned person's right side at the left/);

  const left = await ask('precuneus', { hemisphere: 'left' });
  assert.match(
    left.texts[0]!,
    /inner face of the left hemisphere, the front of the brain at the right/,
  );
  const medial = await ask('cingulate cortex', { hemisphere: 'right' });
  assert.equal(medial.section!.plane, 'sagittal');
  assert.doesNotMatch(medial.texts[0]!, /teal line/);
  assert.match(pair.texts[0]!, /teal line/);
});

test('the slider reaches the ends of the structure, and no farther than the scan', async () => {
  const { shown, section } = await ask('hippocampus', { hemisphere: 'left' });
  const [low, high] = shown.section!.reach;
  const { min, max } = scanBounds('learning:left:hippocampus');
  const axis = { sagittal: 0, coronal: 1, axial: 2 }[section!.plane];
  assert.ok(Math.abs(low - min[axis]!) <= 1 && Math.abs(high - max[axis]!) <= 1);
  const read = (at: number) =>
    client.callTool({
      name: 'read_mri_section',
      arguments: { plane: section!.plane, at, members: members(shown).flat() },
    });
  assert.deepEqual((await read(section!.at)).structuredContent, { format: shown.format, section });
  assert.equal((await read(500)).isError, true);
});

test('forward, up and the midline are the brain’s, however the head lay in the scanner', async () => {
  const structures = regions.filter(({ tract }) => !tract);
  const centers = structures.map(({ members }) => {
    const ids = [...members.left, ...members.midline];
    return { level: levelCenterOf(ids), template: onTemplate(centerOf(ids)) };
  });
  for (const [i, one] of centers.entries()) {
    for (const [j, other] of centers.entries()) {
      for (const axis of [0, 1, 2]) {
        const of = (point: number[]) => (axis ? point[axis]! : Math.abs(point[axis]!));
        const said = of(other.level) - of(one.level);
        const there = of(other.template) - of(one.template);
        // The least that is said, and what the registration can tell apart.
        if (Math.abs(said) < 4 || Math.abs(there) < 3) continue;
        assert.ok(
          said * there > 0,
          `${structures[i]!.id}, ${structures[j]!.id}: ${said}, ${there}`,
        );
      }
    }
  }
  const pole = await ask(['cuneus', 'frontal pole']);
  assert.match(pole.texts[0]!, /Frontal pole, about \d+ mm farther forward, \d+ mm lower/);
});

test('only what has a left and a right is said to lie off the midline', async () => {
  const off = await ask(['globus pallidus', 'putamen']);
  assert.match(off.texts[0]!, /Putamen, about [^.;]*farther from the midline/);
  for (const pair of [
    ['third ventricle', 'midbrain'],
    ['thalamus', 'pons'],
    ['corpus callosum', 'cerebellum'],
  ]) {
    const { texts } = await ask(pair);
    const measured = texts[0]!.split('\n').filter((line) => line.startsWith('Centre to centre'));
    assert.equal(measured.length, 1);
    assert.doesNotMatch(measured[0]!, /midline/, `${pair}`);
  }
});

test('a structure is said to be missing from the section only where none of it is drawn', async () => {
  const cortex = regions.filter(({ cortical }) => cortical);
  let [without, slivers] = [0, 0];
  for (const [index, one] of cortex.entries()) {
    for (const step of [3, 11, 20]) {
      const other = cortex[(index + step) % cortex.length]!;
      const { texts, shown, section } = await ask([one.id, other.id], {
        hemisphere: 'left',
      });
      if (!shown) continue;
      const list = /does not cross: ([^.]*)\./.exec(texts[0]!)?.[1]?.split('; ') ?? [];
      for (const [at, { name, members }] of shown.regions.entries()) {
        const outlines = members.map((id) => gunzipSync(Buffer.from(section!.cuts[id]!, 'base64')));
        const drawn = outlines.some(({ length }) => length > 0);
        assert.equal(list.includes(name), !drawn, `${name}, ${at}`);
        if (!drawn) without++;
        else slivers++;
      }
    }
  }
  assert.ok(slivers);
  // A sliver of the lobule is on this one, a twentieth of its widest section.
  const { texts } = await ask(['inferior parietal lobule', 'subthalamic nucleus'], {
    hemisphere: 'left',
  });
  assert.doesNotMatch(texts[0]!, /does not cross/);
});

test('a part common to two structures is named, with its colour', async () => {
  const { texts, shown } = await ask(['striatum', 'lentiform nucleus']);
  assert.match(
    texts[0]!,
    /Common to Striatum and Lentiform nucleus, and drawn in raspberry: Putamen\./,
  );
  assert.deepEqual(shown.shared, [
    {
      parts: ['Putamen'],
      regions: ['Striatum', 'Lentiform nucleus'],
    },
  ]);
  assert.ok(shown.regions[1]!.members.includes('learning:left:putamen'));
  assert.deepEqual((await ask(['striatum', 'putamen'])).shown.shared, []);
});

test('a note speaks of this picture, and a shape is credited to the segmentation it is from', async () => {
  for (const { id, notes, members, sources } of regions) {
    for (const { en, fr } of notes) {
      assert.doesNotMatch(`${en} ${fr}`, /shown separately|représentée?s? séparément/, id);
    }
    const units = [...members.left, ...members.midline];
    const redrawn = manifest.regions.some(
      (unit: any) => units.includes(unit.id) && unit.whole_shape,
    );
    assert.equal(sources.includes('SuperSynth'), redrawn, id);
  }
  assert.match((await ask('fornix')).texts[0]!, /Source: SuperSynth/);
});

test('a section is read only for meshes of the atlas, each once', async () => {
  const read = (members: string[]) =>
    client.callTool({
      name: 'read_mri_section',
      arguments: { plane: 'axial', at: 10, members },
    });
  const once = await read(['desikan:left:24']);
  assert.deepEqual(await read(Array(150).fill('desikan:left:24')), once);
  assert.equal((await read(['desikan:left:999'])).isError, true);
  assert.equal((await read(Array(201).fill('desikan:left:24'))).isError, true);
});

test('an answer of another shape has another format number', async () => {
  // A card in an earlier conversation reads a stored answer only by this number.
  const { shown, section } = await ask(['striatum', 'lentiform nucleus']);
  const [region] = shown.regions;
  const [common] = shown.shared;
  const views = new Set([shown.view]);
  for (const { name } of regions) {
    for (const hemisphere of ['left', 'both']) {
      views.add((await ask(name.en, { hemisphere })).shown.view);
    }
  }
  const keys = [shown, region, common, shown.section, shown.sources, section].map((part) =>
    Object.keys(part!).sort().join(' '),
  );
  const order = createHash('sha256').update(numbered.join()).digest('hex').slice(0, 8);
  assert.deepEqual(
    [shown.format, STEP_MM, [...views].sort().join(' '), ...keys, order],
    [
      1,
      0.01,
      'inferior lateral low medial oblique raised',
      // The client gets the text beside them.
      'byDirection common commonLimits format inBrainstem language link missing noseUp regions section seeThrough shared sides sources subject text view',
      'limits members midline name notes open system',
      'parts regions',
      'plane reach surfaceRasMm',
      'labels streamlines',
      'across at cuts parcels pixels plane up',
      // The order of the regions, which the pixels of a section count.
      'e995da91',
    ],
    'Raise FORMAT in src/section.ts, then record the new shape here.',
  );
});

test('a malformed request is not answered with paths of the server', async () => {
  const http = createHttpApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => http.once('listening', resolve));
  const { port } = http.address() as { port: number };
  const response = await fetch(`http://127.0.0.1:${port}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{',
  });
  http.close();
  assert.equal(response.status, 400);
  assert.doesNotMatch(await response.text(), /node_modules|\.ts/);
});

/** The scan's own midline at the callosum, to the millimetre. */
const midline = Math.round(centerOf(['learning:corpus-callosum-central'])[0]);

const fileOf = (id: string) => `${id.replace('tract:', '')}.trk.gz`;
/** The catalogue's ids and its file names differ in their marks alone, but for the whole callosum. */
const publishedAs = (id: string) =>
  tractFiles
    .map(({ file }: any) => file)
    .find(
      (file: string) =>
        file.replace(/[._]/g, '-') === fileOf(id).replace('cc-1', 'cc').replace(/[._]/g, '-'),
    );

test('every tract Planum publishes is drawn, as an even share of its own streamlines', () => {
  const files = tractFiles.map(({ file }: any) => file).filter((file: string) => /trk/.test(file));
  assert.deepEqual(tracts.map(({ id }) => publishedAs(id)).toSorted(), files.toSorted());
  for (const { id } of tracts) {
    const { points, starts } = drawn.get(id)!;
    const all = streamlines(publishedAs(id));
    const { notes } = regions.find(({ members }) => Object.values(members).flat().includes(id))!;
    // The share is the one the card gives.
    const share = Number(/one in (\d+)/.exec(notes[0]!.en)![1]);
    assert.equal(starts.length - 1, Math.ceil(all.length / share), id);
    for (let line = 0; line + 1 < starts.length; line++) {
      const kept = Array.from({ length: starts[line + 1]! - starts[line]! }, (_, point) => [
        ...points.subarray((starts[line]! + point) * 3, (starts[line]! + point) * 3 + 3),
      ]);
      let step = 0;
      for (const point of all[line * share]!) {
        // Along the line, so that a point is not matched to another stretch of it.
        while (
          step + 2 < kept.length &&
          far(point, kept[step + 1]!, kept[step + 2]!) <= far(point, kept[step]!, kept[step + 1]!)
        )
          step++;
        const off = far(point, kept[step]!, kept[step + 1]!);
        // 0.3 mm of straightening, and up to 0.17 mm of rounding.
        assert.ok(off <= 0.48, `${id}, streamline ${line * share}: ${off} mm`);
      }
    }
  }
});

/** From a point to a straight step. */
function far(point: number[], from: number[], to: number[]) {
  const along = to.map((mm, axis) => mm - from[axis]!);
  const reach = point.map((mm, axis) => mm - from[axis]!);
  const length = along.reduce((sum, mm) => sum + mm * mm, 0);
  const dot = along.reduce((sum, mm, axis) => sum + mm * reach[axis]!, 0);
  const share = length ? Math.max(0, Math.min(1, dot / length)) : 0;
  return Math.hypot(...reach.map((mm, axis) => mm - share * along[axis]!));
}

test('callosal streamlines cross the midline in the published corpus callosum', () => {
  const scan = volume(volumes.segmentation);
  for (const { id } of tracts.filter(({ id }) => /cc-1|callosum/.test(id))) {
    const crossings = passes(drawn.get(id)!, 'sagittal', midline);
    const inside = crossings.filter(({ x, y }) =>
      [-1, 0, 1].some((a) =>
        [-1, 0, 1].some((s) => {
          const label = scan.read([midline, Math.round(-x) + a, Math.round(y) + s]);
          return label >= 251 && label <= 255;
        }),
      ),
    );
    assert.ok(crossings.length >= 100, id);
    assert.ok(
      inside.length / crossings.length > 0.8,
      `${id}: ${inside.length} of ${crossings.length}`,
    );
  }
});

test('a tract alone is coloured by direction, and beside others by its key', async () => {
  // R, A, S: left–right red, front–back green, up–down blue, whichever way it runs.
  assert.deepEqual(colorOf([-2, 0, 0]), [1, 0, 0]);
  assert.deepEqual(colorOf([0, -3, 0]), [0, 1, 0]);
  assert.deepEqual(colorOf([0, 0, 4]), [0, 0, 1]);
  const alone = await ask('arcuate fasciculus');
  assert.equal(alone.shown.byDirection, true);
  assert.match(alone.texts[0]!, /red left–right, green front–back, blue up–down/);
  assert.doesNotMatch(alone.texts[0]!, /in blue/);
  const beside = await ask(['arcuate fasciculus', 'thalamus']);
  assert.equal(beside.shown.byDirection, false);
  assert.match(beside.texts[0]!, /Arcuate fasciculus, in blue/);
  assert.equal((await ask('thalamus')).shown.byDirection, false);
});

test('a tract is said to be streamlines, by whom, and is given no centre', async () => {
  const { texts, shown } = await ask(['corticospinal tract', 'thalamus', 'putamen']);
  const [text] = texts as [string];
  assert.match(text, /streamlines that RecoBundles found[^.]*\./);
  assert.match(text, /Source: NextBrain labels and RecoBundles streamlines/);
  assert.match(text, /from Thalamus: Putamen, about/);
  assert.doesNotMatch(text, /from Corticospinal|Corticospinal tract, about/);
  assert.deepEqual(shown.sources, {
    labels: ['NextBrain'],
    streamlines: ['RecoBundles'],
  });
  assert.match((await ask('MCP')).texts[0]!, /Source: TractSeg streamlines from/);
});

test('about one in five corticospinal streamlines run in the back of the pons, as its note says', () => {
  const all = [...streamlines('cst.left.trk.gz'), ...streamlines('cst.right.trk.gz')];
  // 15 mm under the scan's origin, the two groups lie to either side of A = −16 mm.
  const behind = all.filter((line) => {
    const next = line.findIndex(
      (point, step) => step && point[2]! < -15 !== line[step - 1]![2]! < -15,
    );
    return next > 0 && line[next]![1]! < -16;
  });
  assert.ok(Math.abs(behind.length / all.length - 0.2) < 0.03, `${behind.length} of ${all.length}`);
});

test('the description offers tracts by names that are drawn, and is not cut short', async () => {
  const [tool] = (await client.listTools()).tools;
  // Claude Code keeps the first 2,048 bytes.
  assert.ok(Buffer.byteLength(tool!.description!) <= 2048);
  for (const name of TRACT_NAMES) {
    const { shown } = await ask(name);
    assert.ok(
      shown?.regions[0]!.members.every((id) => id.startsWith('tract:')),
      name,
    );
  }
  for (const name of ['optic radiation', 'fasciculus', 'pyramidal tract']) {
    assert.equal((await ask(name)).isError, true, name);
  }
});

test('a long tract is seen from its own side, and its link draws it in Planum', async () => {
  const { shown } = await ask('arcuate fasciculus');
  assert.deepEqual([shown.sides, shown.view], [['left'], 'lateral']);
  const catalogued = readFileSync(
    new URL('../../data/diffusion-cdmd.yaml', import.meta.url),
    'utf8',
  );
  for (const { id, members: own } of regions.filter(({ tract }) => tract)) {
    const { state, rejected } = decodeState(
      new URL((await ask(id, { hemisphere: 'both' })).shown.link).hash,
    );
    assert.deepEqual(rejected, [], id);
    assert.equal(state.explorer, 'diffusion');
    assert.deepEqual(
      state.tracts!.map((each) => `tract:${each}`),
      Object.values(own).flat(),
    );
    for (const each of state.tracts!) assert.match(catalogued, new RegExp(`- id: ${each}\n`));
  }
  const mixed = await ask(['arcuate fasciculus', 'thalamus'], {
    hemisphere: 'left',
  });
  const { state } = decodeState(new URL(mixed.shown.link).hash);
  assert.deepEqual([state.tracts, state.keepTracts], [['af-left'], true]);
  assert.equal(state.selectedRegion, 'learning:left:thalamus');
});

test('a note that holds for several structures is said once', async () => {
  const count = (text: string, part: string) => text.split(part).length - 1;
  const { texts, shown } = await ask(['SLF I', 'SLF II', 'thalamus']);
  for (const part of ['not axons', 'outlines SLF I, II and III differently']) {
    assert.equal(count(texts[0]!, part), 1, part);
    assert.equal(count([...shown.common, ...shown.commonLimits].join(' '), part), 1, part);
    assert.equal(
      count(shown.regions.flatMap(({ notes, limits }) => [...notes, ...limits]).join(' '), part),
      0,
      part,
    );
  }
  assert.equal(count(texts[0]!, 'Shows one in'), 2);
  // Alone, or beside what is no tract, it stays with the tract.
  for (const names of [['SLF I'], ['SLF I', 'thalamus']]) {
    const one = await ask(names);
    assert.deepEqual([...one.shown.common, ...one.shown.commonLimits], []);
    assert.equal(count(one.shown.regions[0]!.limits.join(' '), 'not axons'), 1);
    assert.equal(count(one.texts[0]!, 'not axons'), 1);
  }
});

test('listed names keep apart where a name has a comma', async () => {
  const { texts } = await ask([
    'corpus callosum, mid-anterior',
    'corpus callosum, posterior',
    'splenium',
    'optic radiation',
  ]);
  assert.match(texts[0]!, /no region of that name: splenium; optic radiation\./);
  const beside = await ask(
    ['corpus callosum, mid-anterior', 'occipital lobe', 'transversetemporal', 'optic tract'],
    { hemisphere: 'left' },
  );
  assert.match(
    beside.texts[0]!,
    /does not cross: Corpus callosum, mid-anterior; Transverse temporal gyrus\./,
  );
});

test('a client that gives the model the data alone gives it the description too', async () => {
  const result: any = await client.callTool({
    name: 'show_brain_regions',
    arguments: { regions: ['hippocampus', 'amygdala'] },
  });
  assert.match(result.structuredContent.text, /in blue.*in raspberry.*farther forward/s);
  assert.equal(result.structuredContent.text, result.content[0].text);
});

test('no distance is given between a structure and what it holds', async () => {
  for (const pair of [
    ['midbrain', 'red nucleus'],
    ['striatum', 'lentiform nucleus'],
    ['dentate nucleus', 'cerebellum'],
  ]) {
    assert.doesNotMatch((await ask(pair)).texts[0]!, /Centre to centre/, `${pair}`);
  }
});

test('a name that promises more than its label holds says so, in both languages', () => {
  const said = (id: string) => {
    const { notes, general = [] } = regions.find((region) => region.id === id)!;
    return [...notes, ...general];
  };
  for (const [id, en, fr] of [
    ['posteriorcingulate', /posterior midcingulate/, /moyen postérieur/],
    ['anterior-cingulate-cortex', /anterior midcingulate/, /moyen antérieur/],
    ['temporalpole', /only part of the temporal pole/, /une partie du pôle temporal/],
    ['cerebellum', /deep nuclei are not included/, /noyaux profonds ne sont pas inclus/],
    ['basal-ganglia', /subthalamic nucleus extends above/, /sous-thalamique/],
    ['corpus-callosum', /slab[^.]*5 mm thick/, /tranche[^.]*5 mm/],
    ['middle-cerebellar-peduncle', /start in the pontine nuclei/, /noyaux du pont/],
    ['optic-chiasm', /./, /./],
  ] as const) {
    const notes = said(id);
    assert.ok(
      notes.some((note) => en.test(note.en)),
      id,
    );
    assert.ok(
      notes.some((note) => fr.test(note.fr)),
      id,
    );
  }
});

test('a limit is kept in view and a description is not, whatever sentence it stands in', async () => {
  for (const [name, limit, description] of [
    ['substantia nigra', /too ventral/, /as one structure/],
    ['optic chiasm', /only the back of the chiasm/, /into one midline structure/],
    ['corpus callosum, posterior', /do not follow the borders/, /segmented tissue/],
    ['basal ganglia', /extends above the visible one/, /^Drawn as/],
    ['red nucleus', /covers less than half of the nucleus visible/, /subthalamic nucleus/],
    ['cingulum', /only the dorsal part/, /Shows one in/],
    ['thalamus', /geniculate nuclei are not included/, /selected thalamic labels/],
    ['ventral tegmental area', /4\.5 mm in front/, /between centroids/],
    ['putamen', null, /posteroventral portion/],
  ] as const) {
    const { shown, texts } = await ask(name);
    const [{ limits, notes }] = shown.regions as [any];
    if (limit) assert.match(limits.join(' '), limit, name);
    else assert.deepEqual(limits, [], name);
    assert.doesNotMatch(limits.join(' '), description, name);
    assert.match(notes.join(' '), description, name);
    // The model is told both.
    for (const each of [...limits, ...notes]) assert.ok(texts[0]!.includes(each), name);
  }
});

test('the brainstem is drawn around what lies in it, unless it is asked for itself', async () => {
  for (const [names, around] of [
    [['locus coeruleus'], true],
    [['substantia nigra', 'putamen'], true],
    [['red nucleus', 'midbrain'], false],
    [['basal ganglia'], false],
    [['thalamus'], false],
  ] as const) {
    const { shown, texts } = await ask([...names]);
    assert.equal(shown.inBrainstem, around, `${names}`);
    assert.equal(/brainstem is a grey outline/.test(texts[0]!), around, `${names}`);
  }
});

test('a shape in pieces, or without its vermis, says so in both languages', () => {
  for (const [ids, en, fr] of [
    [['stria-terminalis', 'dorsal-medial-geniculate-nucleus'], /into pieces/, /se fragmente/],
    [['lobule-vi', 'lobule-viib', 'lobule-viiia', 'lobule-viiib'], /vermis/, /vermis/],
  ] as const) {
    for (const id of ids) {
      const { notes } = regions.find((region) => region.id === id)!;
      const limits = notes.filter(({ limit }) => limit);
      assert.ok(
        limits.some((limit) => en.test(limit.en) && fr.test(limit.fr)),
        id,
      );
    }
  }
});

test('a shape that leaves out, or adds, a part of what its name says tells so in view', () => {
  const measured = JSON.parse(readFileSync(new URL('sections.json', dist), 'utf8'));
  const volume = (unit: string) =>
    ['left', 'right'].map(
      (side) =>
        manifest.regions.find(({ id }: any) => id === `learning:${side}:${unit}`)
          .segmentation_volume_mm3,
    );
  const [left, right] = volume('lateral-geniculate').map(Math.round);
  const centers = ['left', 'right'].map(
    (side) => measured.meshes[`learning:${side}:fastigial`].center,
  );
  const apart = Math.round(Math.hypot(...[0, 1, 2].map((k) => centers[0][k] - centers[1][k])));
  for (const [id, en, fr] of [
    ['pons', /leaves out most of the tegmentum/, /exclut la majeure partie du tegmentum/],
    ['brainstem', /leaves out most of the tegmentum/, /exclut la majeure partie du tegmentum/],
    ['midbrain', /leaves out the crura cerebri/, /exclut les crus cerebri/],
    ['brainstem', /leaves out the crura cerebri/, /exclut les crus cerebri/],
    ['medial-septal-nucleus-and-diagonal-band', /Only about a tenth/, /Un dixième seulement/],
    ['medial-septal-nucleus-and-diagonal-band', /lateral septal/, /septal latéral/],
    ['zona-incerta', /probably too high as well/, /probablement trop haute elle aussi/],
    [
      'lateral-geniculate-nucleus',
      RegExp(`${left} mm³ on the left and ${right} mm³ on the right`),
      RegExp(`${left} mm³ à gauche et ${right} mm³ à droite`),
    ],
    ['fastigial-nucleus', /about 45 mm³ per side/, /environ 45 mm³ par côté/],
    ['fastigial-nucleus', RegExp(`about ${apart} mm apart`), RegExp(`environ ${apart} mm`)],
    ['fourth-ventricle', /is the cerebral aqueduct/, /est l’aqueduc cérébral/],
    ['superior-longitudinal-fasciculus', /end in the temporal lobe/, /dans le lobe temporal/],
    ['inferior-longitudinal-fasciculus', /end in the parietal lobe/, /dans le lobe pariétal/],
    ['mammillary-nuclei', /not an outline of the entire/, /non du contour du corps/],
  ] as [string, RegExp, RegExp][]) {
    const { notes, general = [] } = regions.find((region) => region.id === id)!;
    const limits = [...notes, ...general].filter(({ limit }) => limit);
    assert.ok(
      limits.some((limit) => en.test(limit.en) && fr.test(limit.fr)),
      `${id}: ${en}`,
    );
  }
});

test('the mammillary nuclei answer to the name of the body they lie in', async () => {
  for (const name of ['mammillary body', 'Mammillary bodies', 'corps mamillaires']) {
    const { shown } = await ask(name);
    assert.deepEqual(
      shown.regions.map((region) => region.name),
      ['Mammillary nuclei'],
      name,
    );
  }
});

test('a limit is said once for two structures only where it names what it holds for', async () => {
  const both = await ask(['midbrain', 'brainstem']);
  assert.match(both.shown.commonLimits.join(' '), /^In the midbrain, NextBrain leaves out/);
  const [midbrain, brainstem] = both.shown.regions.map(({ limits }) => limits);
  assert.deepEqual(midbrain, []);
  assert.equal(brainstem!.length, 1);
  assert.match(brainstem![0]!, /^In the pons/);
  const pons = await ask(['pons', 'brainstem']);
  assert.match(pons.shown.commonLimits.join(' '), /^In the pons, NextBrain leaves out/);
  assert.match(pons.shown.regions[1]!.limits.join(' '), /^In the midbrain/);
  const pieces = await ask(['stria terminalis', 'dorsal medial geniculate nucleus', 'putamen']);
  assert.deepEqual(pieces.shown.commonLimits, []);
  assert.deepEqual(
    pieces.shown.regions.map(({ limits }) => limits.length),
    // Each breaks into pieces, and is drawn smaller than its label.
    [2, 2, 0],
  );
});

test('a shape at least a tenth smaller than its label says by how much', async () => {
  const { meshes } = JSON.parse(readFileSync(new URL('sections.json', dist), 'utf8'));
  const labels = new Map<string, any>(manifest.regions.map((each: any) => [each.id, each]));
  const said: string[] = [];
  for (const { id, name, members, cortical, tract, notes } of regions) {
    const ids = Object.values(members).flat();
    const note = notes.find(({ en }) => en.includes('% smaller than'));
    // The fornix is not drawn from the label.
    if (cortical || tract || id === 'fornix') {
      assert.equal(note, undefined, id);
      continue;
    }
    const total = (of: (id: string) => number) => ids.reduce((sum, each) => sum + of(each), 0);
    const label = total((each) => labels.get(each).segmentation_volume_mm3);
    const lost = 100 * (1 - total((each) => meshes[each].volume) / label);
    assert.equal(Boolean(note), lost >= 10, `${name.en} lost ${lost.toFixed(1)}%`);
    if (!note) continue;
    said.push(id);
    for (const text of [note.en, note.fr]) {
      const percent = Number(text.match(/(\d+)\s?%/)![1]);
      // The volumes in sections.json are whole cubic millimetres.
      assert.ok(Math.abs(percent - lost) < 3, `${name.en}: ${percent}% said, ${lost.toFixed(1)}%`);
    }
    // Open fissures are left out on purpose; a cut corner is a fault of the drawing.
    assert.equal(Boolean(note.limit), !id.startsWith('vermis'), id);
  }
  assert.ok(said.includes('stria-terminalis') && said.includes('vermis-x'), said.join());

  const { shown, texts } = await ask('stria terminalis');
  assert.match(shown.regions[0]!.limits.join(' '), /about 26% smaller than NextBrain’s label/);
  assert.match(texts[0]!, /about 26% smaller than NextBrain’s label/);
});
