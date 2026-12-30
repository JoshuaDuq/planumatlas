// Checks the built site in web/dist (after `npm run build --prefix web`, from the repository
// root): the published data, the chunks, the page's head and the service worker's version map.
// It fails if dist/index.html is absent.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { gunzipSync, gzipSync } from 'node:zlib';
import { coordinateFields } from '../../web/build/coordinate-files.ts';
import { compressGlb, modelLayers } from '../../web/build/meshopt-glb.ts';
import { sharingLevels } from '../../web/build/shared-structures.ts';
import { sharingLayers } from '../../web/build/shared-surface-glb.ts';
import { maskFiles } from '../../web/build/stroke-masks.ts';
import { tractFiles } from '../../web/build/tract-files.ts';
import { MESH_NORMALS } from '../../web/src/lib/core/assets/mesh-normals.ts';
import { restoreRuns } from '../../web/src/lib/core/assets/runs-layout.ts';
import { readSurface, restoreGlb } from '../../web/src/lib/core/assets/shared-surface.ts';
import { spliced } from '../../web/src/lib/core/assets/spliced.ts';
import { servedTract } from '../../web/src/lib/core/assets/served-tract.ts';
import { restoreTrk } from '../../web/src/lib/core/assets/tract-layout.ts';
import { isFieldLayout, restoreField } from '../../web/src/lib/core/coordinates/field-layout.ts';
import { PUBLISHED_TREES } from '../../scripts/published-version.mjs';

const dist = resolve('web/dist');
const published = resolve('public');
const indexPath = resolve(dist, 'index.html');
assert.ok(existsSync(indexPath), `${indexPath} is missing: build the site first`);

// The site is indexed.
const html = readFileSync(indexPath);
const text = html.toString('utf8');
assert.ok(!text.includes('noindex'), 'the page is not marked noindex');

// Three.js core and the BVH index are chunks of their own.
const assets = readdirSync(resolve(dist, 'assets'));
const chunkPath = (name) => {
  const matches = assets.filter((file) => new RegExp(`^${name}-[\\w-]+\\.js$`).test(file));
  assert.equal(matches.length, 1, `exactly one ${name} chunk, found ${matches}`);
  return `assets/${matches[0]}`;
};
const chunk = (name) => readFileSync(resolve(dist, chunkPath(name)), 'utf8');
assert.ok(chunk('three').includes('WebGLRenderer'), 'the three chunk holds WebGLRenderer');
assert.ok(chunk('bvh').includes('MeshBVH'), 'the bvh chunk holds MeshBVH');

// The charset within the first 1024 bytes, the prefetch script ahead of the stylesheet.
assert.ok(
  html.subarray(0, 1024).toString('utf8').includes('<meta charset="UTF-8"'),
  'charset first',
);
const script = text.indexOf('window.__planumAssets');
assert.ok(script > -1, 'the prefetch script is inlined');
assert.ok(script < text.indexOf('rel="stylesheet"'), 'the prefetch script precedes the stylesheet');

// One Content-Security-Policy meta tag in head ahead of every script, listing each inline
// script by the hash of its text as shipped, and no source by wildcard.
const policies = [
  ...text.matchAll(/<meta http-equiv="Content-Security-Policy" content="([^"]*)" \/>/g),
];
assert.equal(policies.length, 1, 'one Content-Security-Policy meta tag');
assert.ok(policies[0].index < text.indexOf('<script'), 'the policy precedes every script');
assert.ok(policies[0].index < text.indexOf('</head>'), 'the policy is in head');
const policy = new Map(
  policies[0][1].split(';').map((directive) => {
    const [name, ...sources] = directive.trim().split(/\s+/);
    return [name, sources];
  }),
);
const scriptSources = policy.get('script-src');
const inlineHashes = [...text.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
  ([, body]) => `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`,
);
assert.ok(inlineHashes.length > 0, 'the page has inline scripts');
assert.deepEqual(
  scriptSources.filter((source) => source.startsWith("'sha256-")).sort(),
  [...inlineHashes].sort(),
  'script-src lists the hash of every inline script, and no other',
);
assert.ok(
  !scriptSources.includes("'unsafe-inline'") && !scriptSources.includes("'unsafe-eval'"),
  'script-src allows no inline script or eval but by hash',
);
for (const [name, sources] of policy) {
  for (const source of sources) assert.ok(!source.includes('*'), `${name} allows ${source}`);
}

// The head map holds models/ versions only.
const head = JSON.parse(text.match(/var versions = (.*);$/m)[1]);
assert.ok(Object.keys(head).length > 0, 'the head map is not empty');
assert.ok(
  Object.keys(head).every((path) => path.startsWith('models/')),
  'the head map is models/ only',
);
assert.ok(!text.includes('__PUBLISHED_VERSIONS__') && !text.includes('__ASSET_BASE__'));

// sw.js beside the bundle, with {base, files, gunzipped} of published files and the
// build's own files it stores at install.
const worker = readFileSync(resolve(dist, 'sw.js'), 'utf8');
assert.ok(worker.includes('planum-models'));
const map = JSON.parse(worker.match(/^const PUBLISHED = (.*);$/m)[1]);
assert.deepEqual(Object.keys(map), ['base', 'files', 'gunzipped', 'shell']);
assert.equal(map.base, '/');
assert.deepEqual(
  map.shell,
  readdirSync(resolve(dist, 'assets'))
    .map((name) => `assets/${name}`)
    .sort(),
  'the worker stores every build file at install',
);
// The surface each anatomy's cortical layers share is the build's own, not a published file, and so is
// the file of the structures two of its detail levels hold.
const sharing = sharingLayers(published);
const surfaces = sharing.map(({ surface }) => surface);
const sharingDetail = sharingLevels(published);
const structures = new Set(sharingDetail.map(({ shared }) => shared));
for (const [path, version] of Object.entries(map.files)) {
  assert.match(version, /^[0-9a-f]{16}$/, path);
  // The site serves the published data itself.
  assert.ok(existsSync(resolve(dist, path)), `${path} is in the built site`);
}
// Every published file is mapped, a tract file by the name it is served under: the keys equal a
// directory walk of the published trees.
const walk = (directory) =>
  readdirSync(resolve(published, directory), {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile())
    .map(
      (entry) =>
        `${directory}/${relative(resolve(published, directory), resolve(entry.parentPath, entry.name)).split(sep).join('/')}`,
    );
const sources = new Map(PUBLISHED_TREES.flatMap(walk).map((path) => [servedTract(path), path]));
assert.deepEqual(Object.keys(map.files).sort(), [...surfaces, ...structures, ...sources.keys()].sort());
// Each version is that of the bytes the site serves: a model layer's compressed
// GLB, which a reader without the decoders must refuse, a cortical layer or an overlap of two atlases
// as what it adds to the surface it shares, from which the published GLB comes back, the stroke-case
// masks, a tract file and a coordinate field in the layout each is served in, from which its published
// contents come back, a JSON file without its indentation, and every other file as published. So is a
// JSON file whose SHA-256 a published file states: the viewer checks its bytes.
const shared = new Set();
for (const { surface, envelopes, atlases, overlaps } of sharing) {
  const decoded = await readSurface(readFileSync(resolve(dist, surface)));
  for (const path of [envelopes, ...atlases, ...overlaps]) {
    const restored = await restoreGlb(readFileSync(resolve(dist, path)), decoded);
    assert.ok(readFileSync(resolve(published, path)).equals(restored), `${path} comes back as published`);
    shared.add(path);
  }
}
// A detail level that shares its structures comes back as the compressed GLB of the published one.
const whole = new Map();
for (const { shared: file, levels } of sharingDetail) {
  const held = readFileSync(resolve(dist, file));
  for (const path of levels) {
    const layer = Buffer.from(spliced(readFileSync(resolve(dist, path)), held));
    const expected = await compressGlb(readFileSync(resolve(published, path)));
    assert.ok(layer.equals(expected), `${path} comes back compressed as published`);
    whole.set(path, layer);
  }
}
const layers = new Set([...surfaces, ...modelLayers(published)].filter((path) => !shared.has(path)));
assert.ok(layers.size > 0, 'the anatomies publish model layers');
const tracts = new Set(tractFiles([...sources.values()]));
assert.ok(tracts.size > 0, 'the anatomies publish tract files');
const masks = new Set(maskFiles(published));
assert.ok(masks.size > 0, 'the anatomies publish stroke-case masks');
const fields = coordinateFields(published);
assert.ok(fields.size > 0, 'the anatomies publish coordinate fields');
const stated = new Set(
  PUBLISHED_TREES.flatMap(walk)
    .filter((path) => path.endsWith('.json'))
    .flatMap((path) => readFileSync(resolve(published, path), 'utf8').match(/[0-9a-f]{64}/g) ?? []),
);
/** Every byte of a JSON text but the whitespace: numbers as written, keys in order, repeated ones too. */
const written = (bytes) => bytes.toString('latin1').replace(/[ \t\r\n]/g, '');
// The app checks what it downloads against the maps the build writes in its chunks.
const code = assets
  .filter((file) => file.endsWith('.js'))
  .map((file) => readFileSync(resolve(dist, 'assets', file), 'utf8'))
  .join('\n');
let compact = 0;
for (const [path, version] of Object.entries(map.files)) {
  const served = readFileSync(resolve(dist, path));
  const sha256 = createHash('sha256').update(served).digest('hex');
  assert.equal(sha256.slice(0, 16), version, `${path} is served as its version names`);
  assert.ok(code.includes(sha256), `the app's own map holds the SHA-256 of ${path}`);
  if (layers.has(path)) {
    const glb = whole.get(path) ?? served;
    const gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));
    for (const extension of ['EXT_meshopt_compression', MESH_NORMALS]) {
      assert.ok(gltf.extensionsRequired.includes(extension), `${path} is served under ${extension}`);
    }
    continue;
  }
  if (shared.has(path) || structures.has(path)) continue;
  const source = sources.get(path);
  const original = readFileSync(resolve(published, source));
  if (tracts.has(source)) {
    const trk = Buffer.from(restoreTrk(new Uint8Array(gunzipSync(served)).buffer));
    assert.ok(trk.equals(gunzipSync(original)), `${path} gives back ${source}`);
    assert.ok(!existsSync(resolve(dist, source)), `${source} is not served too`);
  } else if (masks.has(path)) {
    const runs = Buffer.from(restoreRuns(new Uint8Array(served).buffer));
    assert.ok(runs.equals(original), `${path} comes back as published`);
    assert.ok(!served.equals(original), `${path} is served in the smaller layout`);
  } else if (fields.has(path)) {
    const layout = gunzipSync(served);
    assert.ok(isFieldLayout(layout), `${path} is served in the smaller layout`);
    assert.ok(gunzipSync(original).equals(restoreField(layout)), `${path} gives back its field`);
  } else {
    if (served.equals(original)) continue;
    assert.ok(path.endsWith('.json'), `${path} is served as published`);
    assert.ok(
      !stated.has(createHash('sha256').update(original).digest('hex')),
      `${path} has a stated SHA-256, so it is served as published`,
    );
    assert.equal(
      written(served),
      written(original),
      `${path} keeps every key and value as written`,
    );
    // The whitespace inside a string is part of its value.
    assert.deepEqual(JSON.parse(served), JSON.parse(original), `${path} keeps its values`);
    compact += 1;
  }
}
assert.ok(compact > 0, 'the site serves JSON without its indentation');
for (const [path, version] of Object.entries(map.gunzipped)) {
  assert.ok(path.endsWith('.gz'), path);
  assert.match(version, /^[0-9a-f]{16}$/, path);
}
for (const [path, version] of Object.entries(head)) assert.equal(map.files[path], version, path);

// Byte ceilings on a first visit. Raw bytes for the scripts the browser parses before the
// app runs; gzip, as the host serves it, for everything a cold start downloads before the brain.
const CEILINGS = { entry: 1_374_000, three: 760_000, coldStart: 18_500_000 };
const linked = (pattern) => [...text.matchAll(pattern)].map((match) => match[1]);
const entry = linked(/<script type="module" crossorigin src="\/([^"]+)"/g);
assert.equal(entry.length, 1, `one entry script, found ${entry}`);
// The clinical records are a chunk of their own, which the entry requests as it runs.
const clinical = chunkPath('neuropsychology');
assert.ok(
  readFileSync(resolve(dist, entry[0]), 'utf8').includes(clinical.replace('assets/', './')),
  `the entry requests ${clinical}`,
);
// The findings' text is a file of its own, which that chunk leaves out and the page asks for later.
const prose = assets.filter((file) => /^neuropsychology-prose-[\w-]+\.json$/.test(file));
assert.equal(prose.length, 1, `exactly one file of clinical text, found ${prose}`);
const { parse } = createRequire(resolve('web/package.json'))('yaml');
const authored = parse(readFileSync(resolve('data/neuropsychology.yaml'), 'utf8'));
const { default: index } = await import(pathToFileURL(resolve(dist, clinical)).href);
const words = JSON.parse(readFileSync(resolve(dist, 'assets', prose[0]), 'utf8'));
for (const kind of ['associations', 'references']) {
  const served = index[kind].map((record) => {
    const fields = Object.keys(words[kind][record.id]);
    assert.ok(!fields.some((field) => field in record), `${record.id}: in one part only`);
    return { ...record, ...words[kind][record.id] };
  });
  assert.deepEqual(served, authored[kind], `the ${kind} served are those authored`);
}
// What the head script fetches on a plain visit, read by running it over the built files.
const origin = 'https://planum.invalid';
const prefetched = [];
const page = {
  window: {},
  location: { hash: '', origin },
  URL,
  URLSearchParams,
  WritableStream,
  fetch(url) {
    const path = new URL(url).pathname.slice(1);
    prefetched.push(path);
    return Promise.resolve(new Response(readFileSync(resolve(dist, path))));
  },
};
runInNewContext(text.match(/<script>(window\.__planumAssets[\s\S]*?)<\/script>/)[1], page);
// A request can start once another settles (the index, the cortex): wait until none is added.
for (let known = 0; Object.keys(page.window.__planumAssets).length > known;) {
  known = Object.keys(page.window.__planumAssets).length;
  await Promise.all(Object.values(page.window.__planumAssets));
}
const anatomy = JSON.parse(readFileSync(resolve(dist, 'models/anatomies.json'), 'utf8')).default;
const opened = JSON.parse(readFileSync(resolve(dist, `models/${anatomy}/manifest.json`), 'utf8'));
for (const [layer, entries] of [
  ['cortex', opened.atlases],
  ['detail', opened.detail_levels],
]) {
  assert.ok(
    entries.some(({ file }) => prefetched.includes(`models/${anatomy}/${file}`)),
    `the cold-start set holds a ${layer} GLB of ${anatomy}; the head script fetched ${prefetched}`,
  );
}
const coldStart = [
  ...entry,
  ...linked(/<link rel="modulepreload" crossorigin href="\/([^"]+)"/g),
  ...linked(/<link rel="stylesheet" crossorigin href="\/([^"]+)"/g),
  clinical,
  ...prefetched,
].map((path) => {
  const bytes = readFileSync(resolve(dist, path));
  return { path, raw: bytes.length, gzip: gzipSync(bytes).length };
});
const rawOf = (path) => coldStart.find((file) => file.path === path).raw;
// The entry with the first-party chunks it preloads: the bundler can split a module the entry shares
// with a lazy chunk into one of its own, which takes no byte off the first visit. Three and the BVH
// index are split on purpose (vite.config.ts) and have a ceiling of their own or none.
const vendor = [chunkPath('three'), chunkPath('bvh')];
const preloaded = linked(/<link rel="modulepreload" crossorigin href="\/([^"]+)"/g).filter(
  (path) => !vendor.includes(path),
);
const sizes = {
  entry: [entry[0], ...preloaded].reduce((sum, path) => sum + rawOf(path), 0),
  three: rawOf(chunkPath('three')),
  coldStart: coldStart.reduce((sum, file) => sum + file.gzip, 0),
};
console.table(coldStart);
for (const [budget, ceiling] of Object.entries(CEILINGS)) {
  console.log(`${budget}: ${sizes[budget]} bytes (ceiling ${ceiling})`);
  assert.ok(
    sizes[budget] <= ceiling,
    `${budget} is ${sizes[budget]} bytes, over its ${ceiling}-byte ceiling (BUILD-15): move code out ` +
      `of the first visit (a dynamic import) rather than raising it`,
  );
}

console.log(
  `dist ok: ${Object.keys(map.files).length} published files, ${Object.keys(head).length} in the head map`,
);
