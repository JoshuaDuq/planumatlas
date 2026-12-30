import assert from 'node:assert/strict';
import { Color, SRGBColorSpace, ShaderLib } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import { test } from 'vitest';
import { anatomies, readModel } from '../../core/catalog/test-support.ts';
import { asegLabel, LESION_CODES } from '../../core/user-scan/mindsnap.ts';
import type { Region } from '../../types/index.ts';
import { createAnatomicalMaterial, stageLegible, tissueColor } from './materials.ts';
import type { AnatomicalUserData } from './materials.ts';
import { appearance, corticalMesh, networkPalettes, patchCombinations } from './test-support.ts';

const palette = appearance.tissue;
const region = (fields: object) => fields as Region;

test('SHADER-01 a region is drawn in its tissue class: the declared tissue, then the kind, then the name', () => {
  const colour = (fields: object) => tissueColor(fields, palette);
  assert.equal(colour({ tissue: 'white' }), '#e5dbc5');
  assert.equal(colour({ tissue: 'bogus', kind: 'cortex' }), '#d0ada0');
  assert.equal(colour({ kind: 'non-region' }), '#d0ada0');
  for (const name of ['Left-Lateral-Ventricle', 'Right-Inf-Lat-Vent', '3rd-Ventricle', 'CSF']) {
    assert.equal(colour({ source_name: name }), '#67777c', name);
  }
  for (const name of ['Left-Cerebral-White-Matter', 'CC_Body', 'corpus callosum']) {
    assert.equal(colour({ source_name: name }), '#e5dbc5', name);
  }
  for (const name of [
    'Left-paraventricular_nucleus_of_hypothalamus',
    'Right-periventricular_nucleus__supraoptic_portion',
    'Left-juxtaparaventricular_lateral_hypothalamic_area',
    'Left-Caudate',
    '',
  ]) {
    assert.equal(colour({ source_name: name }), '#b09387', name);
  }
  assert.equal(colour({}), '#b09387');
  assert.equal(colour({ tissue: 'fluid', source_name: 'Central canal' }), '#67777c');
});

test('a lesion keeps its published colour where structures take their tissue’s', () => {
  for (const code of Object.values(LESION_CODES)) {
    const { name, color } = asegLabel(code)!;
    const [r, g, b] = color.map((channel) => channel / 255) as [number, number, number];
    const drawn = new Color(tissueColor({ kind: 'structure', source_name: name }, palette));
    assert.equal(drawn.getHex(), new Color().setRGB(r, g, b, SRGBColorSpace).getHex(), name);
  }
});

test('FreeSurfer white matter hypointensities keep the white matter tint on cuts', () => {
  // Aseg 77, for example at CDMD surface RAS (−17, −67, 6). Label 80 explicitly excludes WM.
  const colour = (source_name: string) => tissueColor({ kind: 'tissue', source_name }, palette);
  assert.equal(colour('WM-hypointensities'), palette.white);
  assert.notEqual(colour('non-WM-hypointensities'), palette.white);
});

test('white matter pathways keep their tissue colour on teaching and NextBrain surfaces and cuts', () => {
  const { regions } = readModel<{ regions: Region[] }>(`${anatomies.default}/manifest.json`);
  const byId = new Map(regions.map((r) => [r.id, r]));
  const pathways = regions.filter(
    (r) => r.atlas === 'learning' && r.system_names?.en === 'White matter pathways',
  );
  assert.ok(pathways.length > 0);
  for (const pathway of pathways) {
    assert.equal(tissueColor(pathway, palette), palette.white, pathway.id);
    for (const id of pathway.constituent_regions!) {
      const part = byId.get(id)!;
      assert.equal(tissueColor(part, palette), palette.white, id);
      if (part.source_published_name) {
        const cut = { source_name: part.source_published_name };
        assert.equal(tissueColor(cut, palette), palette.white, id);
      }
    }
  }
  const nucleus = { source_name: 'Left-bed_nucleus_of_stria_terminalis' };
  assert.equal(tissueColor(nucleus, palette), palette.gray);
});

test('NextBrain fibre pathways outside the teaching set stay white on surfaces and cuts', () => {
  const { regions } = readModel<{ regions: Region[] }>('mni152/manifest.json');
  const pathways = [113, 201, 209, 234, 246, 298, 309, 322, 354, 412, 493];
  const parts = regions.filter(
    (r) => r.atlas === 'nextbrain' && pathways.includes(Number(r.source_label_id) % 10000),
  );
  assert.equal(parts.length, 2 * pathways.length);
  for (const part of parts) {
    assert.equal(tissueColor(part, palette), palette.white, part.id);
    const cut = { source_name: part.source_published_name };
    assert.equal(tissueColor(cut, palette), palette.white, part.id);
  }
  for (const source_name of ['supraoptic_nucleus', 'medial_habenular_nucleus', 'uncal_subiculum']) {
    assert.equal(tissueColor({ source_name }, palette), palette.gray);
  }
});

test('SHADER-02 a surface keeps its published colour and takes the manifest lighting', () => {
  const material = createAnatomicalMaterial(
    corticalMesh(false) as never,
    region({ id: 'r', kind: 'cortex' }),
    appearance,
  );
  assert.equal(material.color.getHexString(), '336699');
  assert.deepEqual(
    [material.roughness, material.ior, material.specularIntensity],
    [0.5, 1.38, 0.6],
  );
  // The physical shader reads `ior` and `specularIntensity` only under PHYSICAL.
  assert.deepEqual(material.defines, { STANDARD: '', PHYSICAL: '' });
});

test('SHADER-03 a cortex without a one-value-per-vertex shading field is refused, a structure needs none', () => {
  const missing = (mutate: (mesh: ReturnType<typeof corticalMesh>) => void, name: string) => {
    const mesh = corticalMesh(false);
    mutate(mesh);
    assert.throws(
      () =>
        createAnatomicalMaterial(mesh as never, region({ id: 'r', kind: 'cortex' }), appearance),
      { message: `Missing source shading attribute ${name}: r` },
    );
  };
  missing((mesh) => mesh.geometry.deleteAttribute('_t1'), '_t1');
  missing(
    (mesh) => mesh.geometry.setAttribute('_sulc', { itemSize: 2, count: 5 } as never),
    '_sulc',
  );
  missing(
    (mesh) => mesh.geometry.setAttribute('_sulc', { itemSize: 1, count: 4 } as never),
    '_sulc',
  );
  const bare = corticalMesh(false);
  for (const name of ['_sulc', '_openness', '_t1']) bare.geometry.deleteAttribute(name);
  const structure = createAnatomicalMaterial(
    bare as never,
    region({ id: 's', kind: 'structure' }),
    appearance,
  );
  assert.equal('tissueVariation' in structure.userData, false);
});

function compile(material: { onBeforeCompile: (shader: never, renderer: never) => void }) {
  const shader = {
    ...ShaderLib.physical,
    uniforms: {},
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader as never, undefined as never);
  return shader.uniforms as Record<string, { value: unknown }>;
}

test('SHADER-04 the shading fields are decoded over the manifest span, and read straight through without one', () => {
  const material = createAnatomicalMaterial(
    corticalMesh(false) as never,
    region({ id: 'r', kind: 'cortex' }),
    appearance,
  );
  const uniforms = compile(material);
  const decode = (name: string, stored: number) => {
    const [low, span] = uniforms[name]!.value as [number, number];
    return stored * span + low;
  };
  const near = (actual: number, expected: number) =>
    assert.ok(Math.abs(actual - expected) < 1e-4, `${actual} ≠ ${expected}`);
  near(decode('sulcDecode', 0.5), 1.6756);
  near(decode('t1Decode', 0.5), 121.1108);
  const { field_ranges: _ranges, ...unranged } = appearance;
  const raw = compile(
    createAnatomicalMaterial(
      corticalMesh(false) as never,
      region({ id: 'r', kind: 'cortex' }),
      unranged,
    ),
  );
  for (const name of ['sulcDecode', 'opennessDecode', 't1Decode']) {
    assert.deepEqual(raw[name]!.value, [0, 1]);
  }
});

test('SHADER-05 the surface starts with the T1 window of the manifest and 0.28 of variation', () => {
  const material = createAnatomicalMaterial(
    corticalMesh(false) as never,
    region({ id: 'r', kind: 'cortex' }),
    appearance,
  );
  const uniforms = compile(material);
  assert.deepEqual(uniforms['t1Range']!.value, [85, 180]);
  assert.equal((material.userData as AnatomicalUserData).tissueVariation.value, 0.28);
});

test('SHADER-07 a surface built with the network layer has a network mix at 0, one without has none', () => {
  const build = (networks: boolean) =>
    createAnatomicalMaterial(
      corticalMesh(networks) as never,
      region({ id: 'r', kind: 'cortex' }),
      appearance,
      null,
      undefined,
      networkPalettes(),
    );
  assert.deepEqual((build(true).userData as AnatomicalUserData).networkMix, { value: 0 });
  assert.equal((build(false).userData as AnatomicalUserData).networkMix, null);
});

test('SHADER-35 two materials with different patch sets never share a program key, and equal ones do', () => {
  const first = patchCombinations();
  assert.equal(first.size, 26);
  const keys = [...first.values()].map((material) => material.customProgramCacheKey());
  // The plain and solid materials differ by the MRI patch and mark alone, so every set needs its own key.
  assert.equal(new Set(keys).size, keys.length, 'keys are pairwise distinct');
  const second = patchCombinations();
  for (const [name, material] of first) {
    assert.equal(second.get(name)!.customProgramCacheKey(), material.customProgramCacheKey(), name);
  }
});

test('SHADER-06 the surface hands the shader the manifest fold ranges and strengths', () => {
  const material = createAnatomicalMaterial(
    corticalMesh(false) as never,
    region({ id: 'r', kind: 'cortex' }),
    appearance,
  );
  const uniforms = compile(material);
  assert.deepEqual(uniforms['opennessRange']!.value, [0.5, 0.95]);
  assert.deepEqual(uniforms['foldRange']!.value, [-0.5, 1.8]);
  assert.deepEqual(uniforms['foldStrength']!.value, [0.52, 0.78, 0.9]);
});

test('SHADER-36 a structure carrying openness is shaded by it over the manifest span, one without is not', () => {
  const structure = (openness: boolean) => {
    const mesh = corticalMesh(false);
    for (const name of ['_sulc', '_t1', ...(openness ? [] : ['_openness'])]) {
      mesh.geometry.deleteAttribute(name);
    }
    return createAnatomicalMaterial(
      mesh as never,
      region({ id: 's', kind: 'structure' }),
      appearance,
    );
  };
  const shaded = compile(structure(true));
  assert.deepEqual(shaded['opennessDecode']!.value, [
    appearance.field_ranges!['_OPENNESS']![0],
    appearance.field_ranges!['_OPENNESS']![1] - appearance.field_ranges!['_OPENNESS']![0],
  ]);
  assert.deepEqual(shaded['opennessRange']!.value, [0.5, 0.95]);
  assert.deepEqual(shaded['foldStrength']!.value, [0.52, 0.78, 0.9]);
  assert.equal('opennessDecode' in compile(structure(false)), false);
  const broken = corticalMesh(false);
  broken.geometry.setAttribute('_openness', { itemSize: 1, count: 4 } as never);
  assert.throws(
    () =>
      createAnatomicalMaterial(broken as never, region({ id: 's', kind: 'structure' }), appearance),
    { message: 'Missing source shading attribute _openness: s' },
  );
});

/** OKLab lightness and hue angle of a linear sRGB colour. */
function lightnessAndHue({ r, g, b }: Color): [number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.atan2(bb, a)];
}

const published = (r: number, g: number, b: number) =>
  new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);

test('a near-black published colour is lifted onto the stage floor, keeping its hue', () => {
  // Destrieux's long insular gyrus, OKLab lightness 0.164.
  const insula = published(23, 10, 10);
  const [before, hue] = lightnessAndHue(insula);
  const [after, lifted] = lightnessAndHue(stageLegible(insula));
  assert.ok(Math.abs(after - (0.3 + (before / 0.45) * 0.15)) < 1e-4, `${after}`);
  assert.ok(Math.abs(lifted - hue) < 1e-3);
});

test('a colour at or above the knee is drawn as published', () => {
  const light = published(220, 180, 140);
  const { r, g, b } = light;
  stageLegible(light);
  assert.deepEqual([light.r, light.g, light.b], [r, g, b]);
});

test('two dark colours keep their order of lightness', () => {
  const [darker] = lightnessAndHue(stageLegible(published(10, 10, 30)));
  const [lighter] = lightnessAndHue(stageLegible(published(40, 40, 60)));
  assert.ok(darker < lighter);
});

test('a saturated dark colour is lifted inside the gamut, giving up chroma, not hue', () => {
  // aseg's posterior corpus callosum, pure dark blue.
  const blue = published(0, 0, 64);
  const [, hue] = lightnessAndHue(blue);
  const shown = stageLegible(blue);
  for (const channel of [shown.r, shown.g, shown.b]) assert.ok(channel >= 0 && channel <= 1);
  const [after, lifted] = lightnessAndHue(shown);
  assert.ok(after > 0.3);
  assert.ok(Math.abs(lifted - hue) < 1e-2, `${lifted} vs ${hue}`);
});
