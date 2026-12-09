/** Open a file as a reader's scan in the viewer and compare what it measures with FreeSurfer's
 * reconstruction of the same head: the figures of docs/features/your-scan.md › Validation.
 *
 *   node scripts/scan-agreement.mjs <file> [anatomy] [origin] [--licence <path>] [--json <path>]
 *
 * <file> is a T1-weighted volume, NIfTI or FreeSurfer MGH, of the head a published anatomy was
 * reconstructed from. anatomy is that anatomy, cdmd (the default) or mni152:
 *
 *   node scripts/scan-agreement.mjs data/cdmd/input/sub_013_t1w.nii.gz
 *   node scripts/scan-agreement.mjs public/diffusion/cdmd-sub-013/sub_013_t1w.nii.gz
 *   node scripts/scan-agreement.mjs data/cdmd/mri/orig.mgz
 *   node scripts/scan-agreement.mjs data/mni152/input/tpl-MNI152NLin2009cAsym_res-01_T1w_scale-0.90.nii.gz mni152
 *
 * origin defaults to http://127.0.0.1:5173/, the dev server of this working tree (npm run dev --prefix web).
 * It has to be a dev server: the scan's files are read from the page's memory through
 * web/src/lib/core/assets/local-anatomy.ts, a module a build does not serve. Needs the Playwright Chromium
 * installed for web/ (npx playwright install chromium) and a computer with WebGPU; a scan takes a minute or two.
 *
 * --licence is a FreeSurfer license.txt, which the page keeps as the dialog's "Choose license.txt…" does;
 * without one no surface is fitted, and only the labels are compared. The scan is measured as it first
 * opens, on MindSnap's Desikan-Killiany labels, before the cortex is registered to fsaverage.
 *
 * MindSnap's labels and FreeSurfer's are compared on the conformed 256³ grid. Brainchop centres that grid
 * on the scan, and FreeSurfer centred data/<anatomy>/mri/orig.mgz on its input, so the two grids are one
 * for the input itself and a whole number of voxels apart for a copy moved by whole millimetres. The script
 * reads both centres and shifts by that number, and the labels are compared voxel for voxel. Where the grids
 * lie a fraction of a voxel apart, as for a copy with voxels of 2 mm, each voxel lies over up to eight of the
 * other grid's, and a pair counts as in both by the volume the two voxels share.
 *
 * Dice is 2 |M ∩ F| / (|M| + |F|) for MindSnap's voxels M and FreeSurfer's F. FreeSurfer's volumes are voxel
 * counts of the published aseg.volume, cortical codes counted as each hemisphere's cortex, and its pial
 * areas those of the published manifest's Desikan-Killiany regions and medial wall.
 */
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../web/package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const core = (path) => import(new URL(`../web/src/lib/core/${path}`, import.meta.url).href);
const { readNifti } = await core('user-map/nifti.ts');
const { isMgh, mghToNifti } = await core('user-scan/mgh.ts');
const { ASEG_LABELS, MINDSNAP_CODES, regionId } = await core('user-scan/mindsnap.ts');

const root = fileURLToPath(new URL('../', import.meta.url));
const USAGE = 'usage: node scripts/scan-agreement.mjs <file> [anatomy] [origin] [--licence <path>] [--json <path>]';
const args = process.argv.slice(2);
/** The path after a named option, taken out of the arguments, or null where the option is not given. */
function option(name) {
  const at = args.indexOf(name);
  if (at < 0) return null;
  const [, path] = args.splice(at, 2);
  if (!path) {
    console.error(USAGE);
    process.exit(2);
  }
  return path;
}
const licencePath = option('--licence');
const jsonPath = option('--json');
const [file, anatomy = 'cdmd', origin = 'http://127.0.0.1:5173/'] = args;
if (!file) {
  console.error(USAGE);
  process.exit(2);
}

// The GPU backend of each platform, as scripts/figures.mjs chooses it; set PLANUM_ANGLE to use another.
const ANGLE = process.env.PLANUM_ANGLE ?? { darwin: 'metal', win32: 'd3d11' }[process.platform] ?? 'gl';
// The aseg structures the scan draws: MindSnap's aseg classes without cerebral white matter and CSF.
const STRUCTURES = [...ASEG_LABELS.keys()].filter(regionId);
// MindSnap's classes without its background, as scan.ts `checkLabels` counts them.
const CLASSES = MINDSNAP_CODES.filter(Boolean);
// How far from a whole number of voxels two grids may lie and still be taken as that number apart, mm.
const GRID_TOLERANCE = 0.05;

/** The world position of a volume's centre, voxel shape / 2, as Brainchop and FreeSurfer centre their grids. */
async function centreOf(path) {
  const bytes = await readFile(path);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const { shape, voxelToWorld } = await readNifti(isMgh(basename(path)) ? await mghToNifti(buffer) : buffer);
  return voxelToWorld.slice(0, 3).map((row) => row.slice(0, 3).reduce((sum, value, axis) => sum + value * shape[axis] / 2, row[3]));
}

const scanCentre = await centreOf(resolve(file));
const referenceCentre = await centreOf(resolve(root, 'data', anatomy, 'mri/orig.mgz'));
const apart = scanCentre.map((value, axis) => value - referenceCentre[axis]);
// The whole voxels from the reference's grid to the scan's, and the fraction of a voxel left over, 0 to 1.
const shift = apart.map((value) => (Math.abs(value - Math.round(value)) <= GRID_TOLERANCE ? Math.round(value) : Math.floor(value)));
const fraction = apart.map((value, axis) => (Math.abs(value - shift[axis]) <= GRID_TOLERANCE ? 0 : value - shift[axis]));
const aligned = fraction.every((value) => value === 0);

const browser = await chromium.launch({ channel: 'chromium', args: [`--use-angle=${ANGLE}`, '--enable-gpu', '--ignore-gpu-blocklist'] });
let result;
// The page's console errors: where the fit fails on the device, they say why.
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 }, locale: 'en-GB' });
  await context.addInitScript(() => localStorage.setItem('planum.guide', 'seen'));
  if (licencePath) {
    await context.addInitScript((text) => localStorage.setItem('planum.freesurfer-licence', text), await readFile(resolve(licencePath), 'utf8'));
  }
  const page = await context.newPage();
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${origin}#anatomy=${anatomy}&lang=en`);
  await page.waitForFunction(() => document.querySelector('#app')?.dataset.status === 'ready', undefined, { timeout: 300_000 });
  await page.locator('.data-toggle').first().click();
  await page.getByRole('button', { name: 'Open your scan…', exact: true }).first().click();
  await page.locator('dialog[open] input[type=file]').first().setInputFiles(resolve(file));
  // The scan opens, and the Subject summary names it, or the dialog says why it did not.
  const outcome = await page.waitForFunction(() => {
    const subject = document.querySelector('.data-summary [data-part="subject"] .data-summary-value')?.textContent.trim();
    if (subject === 'Your scan' && document.querySelector('#app')?.dataset.status === 'ready' && !document.querySelector('dialog[open]')) return 'opened';
    const refused = document.querySelector('dialog[open] .scan-error');
    return refused ? refused.textContent.trim().replace(/\s+/g, ' ') : false;
  }, undefined, { timeout: 900_000, polling: 500 });
  const state = await outcome.jsonValue();
  if (state !== 'opened') throw new Error(state);
  result = await page.evaluate(measure, { anatomy, shift, fraction, classes: CLASSES });
} finally {
  await browser.close();
}

/**
 * In the page: the scan's own files, read from memory, against the published anatomy's. `shift` is the
 * whole number of voxels, in surface RAS, from the reference's grid to the scan's, and `fraction` the part
 * of a voxel the scan's grid lies beyond it on each axis.
 */
async function measure({ anatomy, shift, fraction, classes }) {
  const local = await import('/src/lib/core/assets/local-anatomy.ts');
  const base = new URL('/models/your-scan/', location.href);
  const mine = (name) => {
    const bytes = local.localFile(new URL(name, base));
    if (!bytes) throw new Error(`The scan has no file ${name}`);
    return bytes;
  };
  const theirs = async (name) => {
    const response = await fetch(`/models/${anatomy}/${name}`);
    if (!response.ok) throw new Error(`models/${anatomy}/${name}: HTTP ${response.status}`);
    return response.arrayBuffer();
  };
  const gunzip = async (bytes) => {
    const head = new Uint8Array(bytes, 0, 2);
    if (head[0] !== 0x1f || head[1] !== 0x8b) return bytes;
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  };
  const json = (bytes) => JSON.parse(new TextDecoder().decode(bytes));
  const N = 256;
  // A record's cropped volume on the whole conformed grid of the reference, moved by `by` voxels of surface RAS.
  const whole = async (record, bytes, Type, by = [0, 0, 0]) => {
    const data = new (record.dtype === '|u1' ? Uint8Array : Uint16Array)(await gunzip(bytes));
    const [sx, sy, sz] = record.shape;
    // Voxel (i, j, k) lies at surface RAS (−i, k, −j) + the record's translation: the conformed LIA axes.
    const t = record.voxel_to_surface_ras_mm.map((row) => row[3]);
    const [ci, cj, ck] = [N / 2 - (t[0] + by[0]), N / 2 - (t[2] + by[2]), t[1] + by[1] + N / 2].map(Math.round);
    const full = new Type(N * N * N);
    let at = 0;
    for (let k = 0; k < sz; k++) for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++, at++) {
      const [x, y, z] = [ci + i, cj + j, ck + k];
      if (x >= 0 && x < N && y >= 0 && y < N && z >= 0 && z < N) full[x + N * (y + N * z)] = data[at];
    }
    return full;
  };
  // The voxels of b that a voxel of a lies over, as steps in the flat index, each with the share of the voxel
  // over it. The scan's voxel lies `fraction` of a voxel toward +R, +A and +S of the reference's at its index:
  // toward the index before it along x and y, and after it along z.
  const [fx, fz, fy] = fraction;
  const along = (part, step) => (part ? [[0, 1 - part], [step, part]] : [[0, 1]]);
  const over = along(fx, -1).flatMap(([i, wi]) => along(fy, -N).flatMap(([j, wj]) => along(fz, N * N).map(([k, wk]) => [i + j + k, wi * wj * wk])));
  // Voxels of each label in a and in b, and the volume in both, a's and b's labels made comparable by `key`.
  const overlap = (a, b, keyA, keyB) => {
    const counts = new Map();
    const of = (key) => counts.get(key) ?? counts.set(key, [0, 0, 0]).get(key);
    for (let n = 0; n < a.length; n++) {
      const [x, y] = [keyA(a[n]), keyB(b[n])];
      if (x) of(x)[0]++;
      if (y) of(y)[1]++;
      if (x) for (const [step, share] of over) if (keyB(b[n + step]) === x) of(x)[2] += share;
    }
    return Object.fromEntries([...counts].map(([key, [m, f, both]]) => [key, { mindsnap: m, freesurfer: f, dice: m + f ? (2 * both) / (m + f) : null }]));
  };

  const statistics = json(mine('statistics.json'));
  const manifest = json(mine('manifest.json'));
  const pick = ({ id, label, kind, hemisphere, atlas, source_label_id, segmentation_volume_mm3, surface_area_mm2 }) =>
    ({ id, label, kind, hemisphere, atlas, source_label_id, segmentation_volume_mm3, surface_area_mm2 });
  const reference = json(await theirs('manifest.json'));
  const volumes = json(mine('volumes.json'));
  const held = new Set(new Uint16Array(await gunzip(mine('aseg.volume'))));
  const result = {
    statistics,
    // How many of MindSnap's classes the scan's labels hold.
    classes: classes.filter((code) => held.has(code)).length,
    reconstruction: manifest.anatomy.reconstruction,
    regions: manifest.regions.map(pick),
    // FreeSurfer's pial mesh of the same head, by Desikan-Killiany region and medial wall.
    referenceRegions: reference.regions.filter(({ atlas }) => atlas === 'desikan').map(pick),
    referenceReconstruction: reference.anatomy.reconstruction,
  };
  const referenceVolumes = json(await theirs('volumes.json'));
  const cortex = (code) => (code >= 1000 && code < 2000 ? 3 : code >= 2000 && code < 3000 ? 42 : code);
  const M = await whole(volumes.segmentation, mine('aseg.volume'), Uint16Array, shift);
  const F = await whole(referenceVolumes.segmentation, await theirs('aseg.volume'), Uint16Array);
  result.aseg = overlap(M, F, cortex, cortex);

  // The Desikan-Killiany parcels: MindSnap's against FreeSurfer's surface parcellation carried into the ribbon.
  const tissues = json(mine('tissue-labels.json')).atlases.desikan;
  const referenceTissues = json(await theirs('tissue-labels.json')).atlases.desikan;
  const parcel = (labels) => {
    const keys = labels.map(({ kind, hemisphere, source_label_id, name }) => (kind === 'cortex' ? `${hemisphere}:${source_label_id}:${name}` : 0));
    return (value) => keys[value];
  };
  result.desikan = overlap(
    await whole(tissues, mine('tissues-desikan.volume'), Uint16Array, shift),
    await whole(referenceTissues, await theirs('tissues-desikan.volume'), Uint16Array),
    parcel(tissues.labels), parcel(referenceTissues.labels),
  );

  if (over.length > 1) return result;
  // The scan as Planum conformed it against FreeSurfer's orig.mgz, inside FreeSurfer's labels: where the
  // two are one T1 on one grid, they differ only by how each was scaled to bytes.
  const scan = await whole(volumes.mri, mine('mri.volume'), Uint8Array, shift);
  const orig = await whole(referenceVolumes.mri, await theirs('mri.volume'), Uint8Array);
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, absolute = 0;
  for (let v = 0; v < F.length; v++) {
    if (!F[v]) continue;
    const [x, y] = [scan[v], orig[v]];
    n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; absolute += Math.abs(x - y);
  }
  result.t1 = { voxels: n, correlation: (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy)), mean_absolute_difference: absolute / n };
  return result;
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const whole = (value) => Math.round(value).toLocaleString('en-US');
const percent = (value, digits = 1) => `${value < 0 ? '−' : '+'}${Math.abs(100 * value).toFixed(digits)}%`;
const range = (values) => `${median(values).toFixed(3)} (${Math.min(...values).toFixed(3)}–${Math.max(...values).toFixed(3)})`;

const { statistics, regions, referenceRegions, aseg, desikan, t1 } = result;
const { input, seconds, surfaces, cortex } = statistics;
console.log(`${input.file}: ${input.shape.join(' × ')} voxels of ${input.voxel_mm.map((mm) => +mm.toFixed(3)).join(' × ')} mm, against ${anatomy} (${result.referenceReconstruction})`);
console.log(`  ${result.reconstruction}; cortex ${cortex}; ${result.classes} of MindSnap's ${CLASSES.length} classes labelled`);
if (cortex === 'fit-failed') {
  // The error that stopped the fit, as the scan logged it (scan.ts), without the page's unrelated ones.
  const cause = errors.find((text) => /onnx|OrtRun|WebGPU|Device|GPU/i.test(text)) ?? 'no console error names it';
  console.log(`  the fit failed: ${cause.split('\n')[0].slice(0, 300)}`);
}
console.log(`  time: reading and segmentation ${seconds.segmentation.toFixed(0)} s, surfaces ${seconds.surfaces === null ? 'not fitted' : `${seconds.surfaces.toFixed(0)} s`}, building ${seconds.building.toFixed(0)} s`);
console.log(aligned
  ? `  grids: the scan's conformed grid is FreeSurfer's${shift.some(Boolean) ? `, moved by (${shift.join(', ')}) voxels of surface RAS` : ''} (centres ${Math.hypot(...apart.map((value, axis) => value - shift[axis])).toFixed(3)} mm from a whole number of voxels apart)`
  : `  grids: the scan's centre lies (${apart.map((value) => value.toFixed(2)).join(', ')}) mm from FreeSurfer's, a fraction of a voxel: labels are compared by the volume their voxels share`);

if (t1) console.log(`  T1 inside FreeSurfer's labels: r = ${t1.correlation.toFixed(4)}, mean absolute difference ${t1.mean_absolute_difference.toFixed(1)} of 255, over ${whole(t1.voxels)} voxels`);
const row = (code, name) => {
  const { mindsnap = 0, freesurfer = 0, dice = null } = aseg[code] ?? {};
  return `    ${String(code).padStart(4)}  ${name.padEnd(30)} ${whole(freesurfer).padStart(9)} ${whole(mindsnap).padStart(9)}   ${dice === null ? '  —' : dice.toFixed(3)}`;
};
console.log(`\n  code  structure                      FreeSurfer  MindSnap   Dice   (mm³)`);
for (const code of STRUCTURES) console.log(row(code, ASEG_LABELS.get(code).name));
for (const [code, name] of [[2, 'Left-Cerebral-White-Matter'], [41, 'Right-Cerebral-White-Matter'], [3, 'Left-Cerebral-Cortex, all parcels'], [42, 'Right-Cerebral-Cortex, all parcels']]) console.log(row(code, name));
const drawn = STRUCTURES.map((code) => aseg[code]).filter((entry) => entry?.mindsnap && entry.freesurfer);
const difference = drawn.map(({ mindsnap, freesurfer }) => (mindsnap - freesurfer) / freesurfer);
console.log(`\n  ${drawn.length} of ${STRUCTURES.length} structures in both: median Dice ${range(drawn.map(({ dice }) => dice))}`);
console.log(`  MindSnap's volume is below FreeSurfer's for ${difference.filter((value) => value < 0).length}; median difference ${percent(median(difference))}`);
const parcels = Object.entries(desikan).filter(([, { mindsnap, freesurfer }]) => mindsnap && freesurfer).sort(([, a], [, b]) => a.dice - b.dice);
const named = ([key, { dice }]) => `${key.split(':')[2]}, ${key.split(':')[0]} (${dice.toFixed(3)})`;
console.log(`  ${parcels.length} Desikan-Killiany labels in both: median Dice ${range(parcels.map(([, { dice }]) => dice))}`);
console.log(`    lowest: ${parcels.slice(0, 3).map(named).join('; ')}; highest: ${named(parcels.at(-1))}`);

const SIDES = ['left', 'right'];
// FreeSurfer's pial area of a hemisphere: its Desikan-Killiany regions and its medial wall.
const pial = Object.fromEntries(SIDES.map((side) => [side, referenceRegions.filter(({ hemisphere }) => hemisphere === side).reduce((sum, { surface_area_mm2 }) => sum + (surface_area_mm2 ?? 0), 0)]));
console.log(`\n  pial surface, FreeSurfer (mm²): ${SIDES.map((side) => `${side} ${whole(pial[side])}`).join(', ')}`);
if (surfaces) {
  console.log(`  white surface, TopoFit (mm²): ${SIDES.map((side) => `${side} ${whole(surfaces[side].white_mm2)}`).join(', ')}`);
  console.log(`  pial surface, TopoFit (mm²): ${SIDES.map((side) => `${side} ${whole(surfaces[side].pial_mm2)} (${percent((surfaces[side].pial_mm2 - pial[side]) / pial[side])})`).join(', ')}`);
  // The share of each fitted pial surface on which no label was found, as statistics.ts `unparcelledShare`.
  const unparcelled = (side) => regions.filter(({ atlas, kind, hemisphere }) => atlas === 'desikan' && kind === 'non-region' && hemisphere === side).reduce((sum, { surface_area_mm2 }) => sum + (surface_area_mm2 ?? 0), 0) / surfaces[side].pial_mm2;
  console.log(`  pial surface without a parcel: ${SIDES.map((side) => `${side} ${(100 * unparcelled(side)).toFixed(1)}%`).join(', ')}`);
  const theirs = new Map(referenceRegions.filter(({ kind }) => kind === 'cortex').map((region) => [region.id, region]));
  const areas = regions
    .filter(({ kind, atlas, id }) => kind === 'cortex' && atlas === 'desikan' && theirs.get(id)?.surface_area_mm2)
    .map(({ id, label, surface_area_mm2 }) => ({ label, difference: (surface_area_mm2 - theirs.get(id).surface_area_mm2) / theirs.get(id).surface_area_mm2 }))
    .sort((a, b) => a.difference - b.difference);
  const each = ({ label, difference }) => `${label} (${percent(difference, 0)})`;
  console.log(`  pial area of ${areas.length} Desikan-Killiany regions against FreeSurfer's parcels: median ${percent(median(areas.map(({ difference }) => difference)))}, median absolute ${(100 * median(areas.map(({ difference }) => Math.abs(difference)))).toFixed(1)}%`);
  console.log(`    lowest: ${areas.slice(0, 3).map(each).join('; ')}; highest: ${areas.slice(-3).reverse().map(each).join('; ')}`);
} else {
  console.log('  no surface was fitted: the cortex is meshed from the labels, and no area is measured on it');
}

if (jsonPath) {
  await writeFile(jsonPath, JSON.stringify({ file: input.file, anatomy, origin, grids: { apart_mm: apart, shift_voxels: shift, fraction_of_voxel: fraction }, ...result }, null, 1));
  console.log(`\n  everything measured is in ${jsonPath}`);
}
