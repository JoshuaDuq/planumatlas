import { expect, test } from 'vitest';
import {
  BufferAttribute,
  Color,
  DataTexture,
  DataUtils,
  DirectionalLight,
  DoubleSide,
  FloatType,
  HalfFloatType,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  SRGBColorSpace,
  Scene,
  UnsignedByteType,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import type { BufferGeometry, Material, WebGLProgramParametersWithUniforms } from 'three';
import { arterial_territories, networks } from '../../../../test/fixtures/cdmd-manifest.json';
import { SULC_RAMP, sulcExtent } from '../../core/catalog/sulcal-depth.ts';
import type { Region, Rgb } from '../../types/index.ts';
import { attachNetworks17 } from '../model/networks-17.ts';
import { addBorderFeather, createFeatherPalette } from './border-material.ts';
import { createAnatomicalMaterial } from './materials.ts';
import type { AnatomicalUserData, SurfacePalettes } from './materials.ts';
import { networkPalette, paletteTexture } from './network-colors.ts';
import { appearance } from './test-support.ts';

// Real WebGL: the colour a vertex receives is what the vertex stage looks up, so only a drawn frame can
// show that the palette texture draws what the per-vertex float attribute it replaced drew.
const SHADER_COMPILE_TIMEOUT_MS = 60_000;
const SIZE = 48;

const NETWORK_COLORS = networks.networks.map(
  (name) => networks.colors[name as keyof typeof networks.colors] as unknown as Rgb,
);
const TERRITORY_COLORS = arterial_territories.territories.map(
  ({ color }) => color as unknown as Rgb,
);

/** Linear float colours, one per vertex, as the removed `paletteColors` built the attribute. */
function attributeColors(indices: ArrayLike<number>, colors: readonly Rgb[]): Float32Array {
  const palette = colors.map(([red, green, blue]) =>
    new Color().setRGB(red / 255, green / 255, blue / 255, SRGBColorSpace),
  );
  const values = new Float32Array(indices.length * 4);
  for (let vertex = 0; vertex < indices.length; vertex += 1) {
    const color = palette[Math.round(indices[vertex]!) - 1];
    if (color) values.set([color.r, color.g, color.b, 1], vertex * 4);
  }
  return values;
}

/** The same palette in bytes: what an RGBA8 texture would hold. */
function bytePalette(texture: DataTexture): DataTexture {
  const floats = texture.image.data as Float32Array;
  const bytes = Uint8Array.from(floats, (value) => Math.round(value * 255));
  const palette = new DataTexture(bytes, floats.length / 4, 1, RGBAFormat, UnsignedByteType);
  palette.needsUpdate = true;
  return palette;
}

/**
 * A patch of cortex 24 vertices a side whose indices change from vertex to vertex, so every triangle
 * blends two or three colours, and which also holds 0 and indices past the palette (none).
 */
function cortex(): BufferGeometry {
  const geometry = new PlaneGeometry(0.01, 0.01, 23, 23);
  const count = geometry.getAttribute('position').count;
  const field = (value: (vertex: number) => number) =>
    new BufferAttribute(
      Float32Array.from({ length: count }, (_, vertex) => value(vertex)),
      1,
    );
  geometry.setAttribute(
    '_sulc',
    field((vertex) => 0.5 + 0.4 * Math.sin(vertex * 0.37)),
  );
  geometry.setAttribute(
    '_openness',
    field((vertex) => 0.5 + 0.4 * Math.cos(vertex * 0.21)),
  );
  geometry.setAttribute(
    '_t1',
    field((vertex) => 0.5 + 0.3 * Math.sin(vertex * 0.11)),
  );
  const index = (modulus: number, step: number) =>
    new BufferAttribute(
      Uint8Array.from({ length: count }, (_, vertex) => (vertex * step) % modulus),
      1,
    );
  geometry.setAttribute('_network', index(NETWORK_COLORS.length + 3, 5));
  geometry.setAttribute('_territory', index(TERRITORY_COLORS.length + 1, 7));
  return geometry;
}

const FIELDS = {
  network: { field: '_network', sampler: 'networkPalette', colors: NETWORK_COLORS },
  territory: { field: '_territory', sampler: 'territoryPalette', colors: TERRITORY_COLORS },
} as const;

type Mode = keyof typeof FIELDS;

function surface(geometry: BufferGeometry, mode: Mode, palettes: SurfacePalettes, mix: number) {
  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({ color: '#8a7f78', roughness: 0.6, side: DoubleSide }),
  );
  const material = createAnatomicalMaterial(
    mesh,
    { id: 'r', kind: 'cortex' } as Region,
    appearance,
    null,
    undefined,
    palettes,
  );
  const userData = material.userData as AnatomicalUserData;
  userData.tissueVariation.value = 0;
  (mode === 'network' ? userData.networkMix : userData.territoryMix)!.value = mix;
  return material;
}

/** The material as it drew before: each vertex's colour read from a float attribute, not looked up. */
function fromAttribute(material: Material, geometry: BufferGeometry, mode: Mode): void {
  const { field, sampler, colors } = FIELDS[mode];
  geometry.setAttribute(
    `${field}Color`,
    new BufferAttribute(attributeColors(geometry.getAttribute(field).array, colors), 4),
  );
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
    compile.call(material, shader, renderer);
    const lookup = `texelFetch(${sampler}, ivec2(int(${field} + 0.5), 0), 0)`;
    expect(shader.vertexShader).toContain(lookup);
    shader.vertexShader = `attribute vec4 ${field}Color;
${shader.vertexShader.replace(lookup, `${field}Color`)}`;
  };
  material.customProgramCacheKey = () => `${key}-attribute`;
}

/**
 * Every pixel of the patch, lit by one light, in linear float. With `samples`, an MSAA frame
 * resolved from half floats, as the stage draws (renderer.ts).
 */
function draw(geometry: BufferGeometry, material: Material, samples = 0): Float32Array {
  const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') });
  const scene = new Scene();
  scene.add(new Mesh(geometry, material));
  const light = new DirectionalLight(0xffffff, Math.PI);
  light.position.set(0.3, 0.4, 1);
  scene.add(light);
  const camera = new OrthographicCamera(-0.005, 0.005, 0.005, -0.005, 0.001, 1);
  camera.position.z = 0.1;
  const target = new WebGLRenderTarget(
    SIZE,
    SIZE,
    samples ? { type: HalfFloatType, samples } : { type: FloatType },
  );
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  let pixels = new Float32Array(SIZE * SIZE * 4);
  if (samples) {
    const halves = new Uint16Array(pixels.length);
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, halves);
    pixels = Float32Array.from(halves, (half) => DataUtils.fromHalfFloat(half));
  } else {
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
  }
  target.dispose();
  material.dispose();
  renderer.dispose();
  // dispose() keeps the context; a live one counts against the browser's cap (scene.ts).
  renderer.forceContextLoss();
  return pixels;
}

const largestDifference = (a: Float32Array, b: Float32Array) =>
  a.reduce((largest, value, at) => Math.max(largest, Math.abs(value - b[at]!)), 0);

const distinctColours = (pixels: Float32Array) =>
  new Set(Array.from({ length: SIZE * SIZE }, (_, at) => pixels.slice(at * 4, at * 4 + 3).join()))
    .size;

for (const mode of ['network', 'territory'] as const) {
  test(
    `SHADER-08 the ${mode} palette texture draws every pixel the per-vertex float colours drew`,
    { timeout: SHADER_COMPILE_TIMEOUT_MS },
    () => {
      const palettes = {
        network: networkPalette(networks as never),
        territory: paletteTexture(TERRITORY_COLORS),
        thickness: null,
        network17: null,
        circuitMap: null,
      };
      const geometry = cortex();
      const looked = draw(geometry, surface(geometry, mode, palettes, 1));
      const before = surface(geometry, mode, palettes, 1);
      fromAttribute(before, geometry, mode);
      const carried = draw(geometry, before);
      // Bit for bit: the texture holds the float32 values the attribute held.
      expect(largestDifference(looked, carried)).toBe(0);
      // The colours are drawn, and many of them: the comparison is not of two blank frames.
      const plain = draw(geometry, surface(geometry, mode, palettes, 0));
      expect(largestDifference(looked, plain)).toBeGreaterThan(0.05);
      expect(distinctColours(looked)).toBeGreaterThan(100);
      // A byte per channel would round the linear colours and move the pixels.
      const bytes = { ...palettes, [mode]: bytePalette(palettes[mode]) };
      expect(
        largestDifference(draw(geometry, surface(geometry, mode, bytes, 1)), carried),
      ).toBeGreaterThan(0);
      palettes.network.dispose();
      palettes.territory.dispose();
      geometry.dispose();
    },
  );
}

test(
  'the 17 networks’ bytes draw every pixel the per-vertex network attribute draws, and nothing while they are off',
  { timeout: SHADER_COMPILE_TIMEOUT_MS },
  () => {
    const geometry = cortex();
    const indices = geometry.getAttribute('_network').array as Uint8Array;
    const region = {
      id: 'r',
      kind: 'cortex',
      atlas: 'a',
      vertex_count: indices.length,
    } as Region;
    // One palette for both routes: the seven published colours, by the same indices.
    const palette = networkPalette(networks as never);
    const none = {
      network: null,
      territory: null,
      thickness: null,
      network17: null,
      circuitMap: null,
    };
    const dressed = (palettes: SurfacePalettes) => {
      const mesh = new Mesh(
        geometry,
        new MeshStandardMaterial({ color: '#8a7f78', roughness: 0.6, side: DoubleSide }),
      );
      mesh.userData['region_id'] = region.id;
      const material = createAnatomicalMaterial(
        mesh,
        region,
        appearance,
        null,
        undefined,
        palettes,
      );
      (material.userData as AnatomicalUserData).tissueVariation.value = 0;
      return Object.assign(mesh, { material });
    };
    const byAttribute = dressed({ ...none, network: palette });
    (byAttribute.material.userData as AnatomicalUserData).networkMix!.value = 1;
    const byBytes = dressed({ ...none, network17: palette });
    attachNetworks17({ meshes: [byBytes as never] }, indices, [region], 'a', 255);
    (byBytes.material.userData as AnatomicalUserData).network17Mix!.value = 1;

    const carried = draw(geometry, byAttribute.material);
    // Bit for bit: a byte read by vertex index looks up the colour the attribute's index looked up.
    expect(largestDifference(draw(geometry, byBytes.material), carried)).toBe(0);
    expect(distinctColours(carried)).toBeGreaterThan(100);

    // Off, or before its bytes are in, the slot draws nothing: the surface is the one without it.
    const plain = draw(geometry, dressed(none).material);
    const off = dressed({ ...none, network17: palette });
    attachNetworks17({ meshes: [off as never] }, indices, [region], 'a', 255);
    expect(largestDifference(draw(geometry, off.material), plain)).toBe(0);
    const waiting = dressed({ ...none, network17: palette });
    (waiting.material.userData as AnatomicalUserData).network17Mix!.value = 1;
    expect(largestDifference(draw(geometry, waiting.material), plain)).toBe(0);
    // And the seven's colouring is drawn the same beside the slot as without it.
    const both = dressed({ ...none, network: palette, network17: palette });
    (both.material.userData as AnatomicalUserData).networkMix!.value = 1;
    expect(largestDifference(draw(geometry, both.material), carried)).toBe(0);
    palette.dispose();
    geometry.dispose();
  },
);

/**
 * Columns 0.06 px wide on the frame, narrower than 4× MSAA's samples are apart: border triangles
 * seen edge-on or from afar. At 0.44 px neither SwiftShader nor an Apple GPU extrapolated.
 */
const COLUMNS = 1000;

/**
 * A flat patch past the frame's edges whose vertices alternate between `pair`'s values column by
 * column, in `field` when one is named: every triangle crosses from one colour to the other.
 */
function striped(pair: readonly [number[], number[]], field?: string) {
  const geometry = new PlaneGeometry(0.012, 0.012, COLUMNS, 1);
  const count = geometry.getAttribute('position').count;
  const constant = (value: number) => new BufferAttribute(new Float32Array(count).fill(value), 1);
  geometry.setAttribute('_sulc', constant(0.5));
  geometry.setAttribute('_openness', constant(0.8));
  geometry.setAttribute('_t1', constant(0.5));
  const values = Array.from({ length: count }, (_, vertex) => pair[(vertex % (COLUMNS + 1)) % 2]!);
  if (field) {
    geometry.setAttribute(
      field,
      new BufferAttribute(Float32Array.from(values.flat()), pair[0].length),
    );
  }
  return { geometry, values };
}

test(
  'SHADER-37 under MSAA every colour looked up per vertex stays between the two that meet: no speck on a border',
  { timeout: SHADER_COMPILE_TIMEOUT_MS },
  () => {
    const network = networkPalette(networks as never);
    const territory = paletteTexture(TERRITORY_COLORS);
    // The feather's two slots hold the first and last networks' colours, as a parcel's are written.
    const feather = createFeatherPalette(2);
    const linear = ([red, green, blue]: Rgb) =>
      new Color().setRGB(red / 255, green / 255, blue / 255, SRGBColorSpace).toArray();
    (feather.image.data as Float32Array).set([
      ...linear(NETWORK_COLORS[0]!),
      1,
      ...linear(NETWORK_COLORS.at(-1)!),
      1,
    ]);
    feather.needsUpdate = true;
    const none: SurfacePalettes = {
      network: null,
      territory: null,
      thickness: null,
      network17: null,
      circuitMap: null,
    };
    const tissue = (geometry: BufferGeometry, palettes: SurfacePalettes) => {
      const region = {
        id: 'r',
        kind: 'cortex',
        atlas: 'a',
        vertex_count: geometry.getAttribute('position').count,
      } as Region;
      const mesh = new Mesh(
        geometry,
        new MeshStandardMaterial({ color: '#8a7f78', roughness: 0.6, side: DoubleSide }),
      );
      mesh.userData['region_id'] = region.id;
      const material = createAnatomicalMaterial(
        mesh,
        region,
        appearance,
        null,
        undefined,
        palettes,
      );
      const userData = material.userData as AnatomicalUserData;
      userData.tissueVariation.value = 0;
      return { mesh: Object.assign(mesh, { material }), region, userData };
    };
    // Every route a looked-up colour takes to the surface: the two values whose colours meet, and the
    // patch dressed with them alternating column by column.
    const routes: Record<
      string,
      { ends: [number, number]; dress: (a: number, b: number) => Mesh }
    > = {
      networks: {
        ends: [1, NETWORK_COLORS.length],
        dress: (a, b) => {
          const { geometry } = striped([[a], [b]], '_network');
          const { mesh, userData } = tissue(geometry, { ...none, network });
          userData.networkMix!.value = 1;
          return mesh;
        },
      },
      territories: {
        ends: [1, TERRITORY_COLORS.length],
        dress: (a, b) => {
          const { geometry } = striped([[a], [b]], '_territory');
          const { mesh, userData } = tissue(geometry, { ...none, territory });
          userData.territoryMix!.value = 1;
          return mesh;
        },
      },
      // Through the varying thickness and the circuit maps share.
      '17 networks': {
        ends: [1, NETWORK_COLORS.length],
        dress: (a, b) => {
          const { geometry, values } = striped([[a], [b]]);
          const { mesh, region, userData } = tissue(geometry, { ...none, network17: network });
          const codes = Uint8Array.from(values.flat());
          attachNetworks17({ meshes: [mesh as never] }, codes, [region], 'a', 255);
          userData.network17Mix!.value = 1;
          return mesh;
        },
      },
      // A slot at full weight, so the parcel's own colour is mixed out.
      'border feather': {
        ends: [0, 1],
        dress: (a, b) => {
          const { geometry } = striped(
            [
              [a, 1, 0, 0],
              [b, 1, 0, 0],
            ],
            '_feather',
          );
          const { mesh } = tissue(geometry, none);
          addBorderFeather(mesh.material, feather, false);
          return mesh;
        },
      },
    };
    for (const [route, { ends, dress }] of Object.entries(routes)) {
      const frame = (a: number, b: number) => {
        const mesh = dress(a, b);
        const pixels = draw(mesh.geometry, mesh.material as Material, 4);
        mesh.geometry.dispose();
        return pixels;
      };
      // Each colour drawn alone bounds, channel by channel, what the two may draw together.
      const alone = ends.map((value) => frame(value, value));
      const low = [Infinity, Infinity, Infinity];
      const high = [-Infinity, -Infinity, -Infinity];
      for (const pixels of alone) {
        pixels.forEach((value, at) => {
          if (at % 4 === 3) return;
          low[at % 4] = Math.min(low[at % 4]!, value);
          high[at % 4] = Math.max(high[at % 4]!, value);
        });
      }
      const together = frame(...ends);
      const overshoot = together.reduce(
        (largest, value, at) =>
          at % 4 === 3 ? largest : Math.max(largest, low[at % 4]! - value, value - high[at % 4]!),
        0,
      );
      // Half floats: a few units in the last place. Extrapolated, 0.5 to 1.2.
      expect(overshoot, route).toBeLessThan(2e-3);
      // Both colours are drawn, blended: the patch is neither alone.
      for (const pixels of alone) {
        expect(largestDifference(together, pixels), route).toBeGreaterThan(0.05);
      }
    }
    network.dispose();
    territory.dispose();
    feather.dispose();
  },
);

/** A flat patch whose every vertex lies `depth` mm from its hemisphere's mean, as the build encodes it. */
function patchAt(depth: number): BufferGeometry {
  const geometry = new PlaneGeometry(0.01, 0.01, 1, 1);
  const [low, high] = appearance.field_ranges!['_SULC']!;
  const constant = (value: number) => new BufferAttribute(new Float32Array(4).fill(value), 1);
  geometry.setAttribute('_sulc', constant((depth - low) / (high - low)));
  geometry.setAttribute('_openness', constant(0.8));
  geometry.setAttribute('_t1', constant(0.5));
  return geometry;
}

/** The key's colour at `share` of the way along it: its sRGB stops interpolated, as a CSS gradient does. */
function keyColour(share: number): Color {
  const at = Math.min(1, Math.max(0, share)) * (SULC_RAMP.length - 1);
  const low = Math.min(Math.floor(at), SULC_RAMP.length - 2);
  const [red, green, blue] = [0, 1, 2].map(
    (channel) =>
      (SULC_RAMP[low]![channel]! * (low + 1 - at) + SULC_RAMP[low + 1]![channel]! * (at - low)) /
      255,
  ) as [number, number, number];
  return new Color().setRGB(red, green, blue, SRGBColorSpace);
}

function sulcSurface(geometry: BufferGeometry, mix: number, colour?: Color) {
  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({ color: '#8a7f78', roughness: 0.6, side: DoubleSide }),
  );
  const material = createAnatomicalMaterial(
    mesh,
    { id: 'r', kind: 'cortex' } as Region,
    appearance,
  );
  const userData = material.userData as AnatomicalUserData;
  userData.tissueVariation.value = 0;
  userData.sulcMix!.value = mix;
  if (colour) material.color.copy(colour);
  return material;
}

test(
  'SULC-01 the cortex draws each depth in the key’s colour for it: blue crowns, red sulci, clamped at the ends',
  { timeout: SHADER_COMPILE_TIMEOUT_MS },
  () => {
    const extent = sulcExtent(appearance.field_ranges)!;
    // CDMD's published depths run from −14.0 to 17.4 mm, so the key spans ±18 mm.
    expect(extent).toBe(18);
    const drawn = new Map<number, Float32Array>();
    // A crown at the key's end, a stop exactly (0, the centre), between two stops, and past the end.
    for (const depth of [-extent, -5.3, 0, 6.66, 2 * extent]) {
      const geometry = patchAt(depth);
      const coloured = draw(geometry, sulcSurface(geometry, 1));
      // The same lighting over a surface painted the key's colour: only the colour lookup differs.
      const expected = draw(
        geometry,
        sulcSurface(geometry, 0, keyColour(0.5 + depth / (2 * extent))),
      );
      expect(largestDifference(coloured, expected), `${depth} mm`).toBeLessThan(1e-3);
      drawn.set(depth, coloured);
      geometry.dispose();
    }
    // Sulci (positive) are red, crowns blue; past the end holds the end's colour.
    const [red, , blue] = drawn.get(2 * extent)!;
    expect(red).toBeGreaterThan(5 * blue!);
    const [crownRed, , crownBlue] = drawn.get(-extent)!;
    expect(crownBlue).toBeGreaterThan(3 * crownRed!);
  },
);
