/** A FreeSurfer annotation as its bytes say: each vertex's value, and the colour table's entries. */
export function readAnnotation(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const int = () => view.getInt32((at += 4) - 4);
  const count = int();
  const values = Array.from({ length: count }, (_, vertex) => {
    if (int() !== vertex) throw new Error('Vertices out of order');
    return int();
  });
  const [tag, version, size] = [int(), int(), int()];
  if (tag !== 1 || version !== -2) throw new Error('No colour table of version 2');
  const string = () => {
    const length = int();
    const text = new TextDecoder().decode(bytes.subarray(at, at + length - 1));
    if (bytes[at + length - 1] !== 0) throw new Error('A string without its end');
    at += length;
    return text;
  };
  const origin = string();
  const entries = Array.from({ length: int() }, () => ({
    index: int(),
    name: string(),
    rgbt: [int(), int(), int(), int()],
  }));
  if (at !== bytes.length) throw new Error('Bytes after the colour table');
  return { values, size, origin, entries };
}

/** Each vertex's entry name of an annotation; null for the value 0, which is no label (as nibabel reads it). */
export function annotationNames(bytes: Uint8Array): (string | null)[] {
  const { values, entries } = readAnnotation(bytes);
  const names = new Map(
    entries.map(({ name, rgbt: [r, g, b] }) => [r! | (g! << 8) | (b! << 16), name]),
  );
  return values.map((value) => {
    if (!value) return null;
    const name = names.get(value);
    if (name === undefined) throw new Error(`No entry coloured ${value}`);
    return name;
  });
}
