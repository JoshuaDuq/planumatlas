/** The container of a binary glTF 2.0 file, as the site serves and rebuilds them. */
const GLB_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

/** The chunks of a GLB, as views of it. */
export function glbChunks(glb: Uint8Array): { json: Uint8Array; bin: Uint8Array } {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC || view.getUint32(4, true) !== 2) {
    throw new Error('Not a glTF 2.0 binary.');
  }
  let json: Uint8Array | null = null;
  let bin: Uint8Array = new Uint8Array(0);
  for (let at = 12; at < glb.byteLength;) {
    const length = view.getUint32(at, true);
    const chunk = glb.subarray(at + 8, at + 8 + length);
    const type = view.getUint32(at + 4, true);
    if (type === JSON_CHUNK) json = chunk;
    else if (type === BIN_CHUNK) bin = chunk;
    at += 8 + length;
  }
  if (!json) throw new Error('The GLB has no JSON chunk.');
  return { json, bin };
}

export const parseJson = <T>(json: Uint8Array): T =>
  JSON.parse(new TextDecoder().decode(json)) as T;

/** A GLB of this JSON text and a binary chunk of `binLength` zeros, returned as a view to fill in. */
export function emptyGlb(
  text: Uint8Array,
  binLength: number,
): { glb: Uint8Array<ArrayBuffer>; bin: Uint8Array } {
  const jsonLength = text.length + (-text.length & 3);
  const bodyLength = binLength + (-binLength & 3);
  const glb = new Uint8Array(12 + 8 + jsonLength + 8 + bodyLength);
  const view = new DataView(glb.buffer);
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, glb.length, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, JSON_CHUNK, true);
  glb.fill(0x20, 20, 20 + jsonLength).set(text, 20);
  view.setUint32(20 + jsonLength, bodyLength, true);
  view.setUint32(24 + jsonLength, BIN_CHUNK, true);
  return { glb, bin: glb.subarray(28 + jsonLength, 28 + jsonLength + binLength) };
}

export function writeGlb(gltf: object, bin: Uint8Array): Uint8Array {
  const { glb, bin: body } = emptyGlb(new TextEncoder().encode(JSON.stringify(gltf)), bin.length);
  body.set(bin);
  return glb;
}
