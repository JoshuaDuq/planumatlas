// Publishes the tools to public/scan-tools/ with FreeSurfer's terms in each: a comment ahead of
// <tool>.js and a "license" custom section in <tool>.wasm. Copies the folding atlases unmodified.
// Run notice.py first: the terms are NOTICE.txt up to its third-party notices.
//
// usage: node scripts/scan-tools/stamp.mjs <BUILD/out> <freesurfer-home>
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const TOOLS = [
  'mris_remesh',
  'mris_smooth',
  'mris_inflate',
  'mris_curvature',
  'mris_place_surface',
  'mris_sphere',
  'mris_register',
];
const ATLAS = 'folding.atlas.acfb40.noaparc.i12.2016-08-02.tif';
const THIRD_PARTY = 'Third-party software linked into the tools';

const [built, freesurfer] = process.argv.slice(2);
if (!built || !freesurfer) throw new Error('usage: stamp.mjs <BUILD/out> <freesurfer-home>');
const published = resolve(import.meta.dirname, '../../public/scan-tools');
const notice = readFileSync(resolve(published, 'NOTICE.txt'), 'utf8');
const end = notice.indexOf(`\n${THIRD_PARTY}\n`);
if (end < 0) throw new Error(`NOTICE.txt has no "${THIRD_PARTY}" section`);
const terms = `${notice.slice(0, notice.lastIndexOf('\n=', end)).trimEnd()}\n\nThe third-party notices are in NOTICE.txt beside this file.\n`;
if (terms.includes('*/')) throw new Error('The terms would end the comment');

/** LEB128 of a non-negative integer. */
function uleb(value) {
  const bytes = [];
  do {
    let byte = value & 0x7f;
    value >>>= 7;
    if (value) byte |= 0x80;
    bytes.push(byte);
  } while (value);
  return Buffer.from(bytes);
}

/** A WebAssembly custom section (id 0): its name, then the payload. */
function customSection(name, payload) {
  const named = Buffer.concat([uleb(Buffer.byteLength(name)), Buffer.from(name), payload]);
  return Buffer.concat([Buffer.from([0]), uleb(named.length), named]);
}

const text = Buffer.from(terms);
for (const tool of TOOLS) {
  const js = readFileSync(resolve(built, `${tool}.js`), 'utf8');
  writeFileSync(resolve(published, `${tool}.js`), `/*\n${terms}*/\n${js}`);
  const wasm = readFileSync(resolve(built, `${tool}.wasm`));
  writeFileSync(
    resolve(published, `${tool}.wasm`),
    Buffer.concat([wasm, customSection('license', text)]),
  );
}
for (const hemi of ['lh', 'rh']) {
  writeFileSync(
    resolve(published, `${hemi}.${ATLAS}`),
    readFileSync(resolve(freesurfer, 'average', `${hemi}.${ATLAS}`)),
  );
}
