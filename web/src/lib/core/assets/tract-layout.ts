// The layout the site serves its tract files in. A TRK body interleaves float32 coordinates, which
// gzip hardly shrinks. Here each coordinate is its distance, in float32 steps, from the straight
// continuation of its streamline, one byte plane at a time. The build writes it (build/tract-files.ts)
// and the reader puts the TRK's own bytes back.
//
//   0  "PLTRACT1"
//   8  uint32 streamlines L, uint32 points N
//  16  the TRK header, 1000 bytes
//      point counts as uint16: L low bytes, L high bytes
//      x, then y, then z: N first (lowest) bytes, N second, N third, N fourth

/** "PLTR" and "ACT1" as big-endian words. */
const MAGIC = [0x504c5452, 0x41435431] as const;
const TRK_HEADER = 1000;
const HEADER = 16 + TRK_HEADER;
const INT32_SIGN = 31;

/** The name the site serves a published tract file under: what it holds is no longer a TRK file. */
export const servedTract = (file: string): string => file.replace(/\.trk\.gz$/, '.tract.gz');

const layoutSize = (lines: number, points: number) => HEADER + 2 * lines + 12 * points;

/** A float32 and its bits. */
const value = new Float32Array(1);
const bits = new Int32Array(value.buffer);

/** Float bits as integers one step apart from float to float, through zero; its own inverse. */
const ordered = (word: number) => word ^ ((word >> INT32_SIGN) >>> 1);

/** Where a streamline's next coordinate lies if it goes straight on, in `ordered` steps. */
function straightOn(last: number, before: number, point: number): number {
  value[0] = point > 1 ? 2 * last - before : last;
  return ordered(bits[0]!);
}

/** One axis of one streamline: `n` values from `word`, three words apart. */
function restoreAxis(
  planes: Uint8Array,
  at: number,
  points: number,
  words: Int32Array,
  values: Float32Array,
  word: number,
  n: number,
): void {
  let last = 0;
  let before = 0;
  for (let point = 0; point < n; point++, at++, word += 3) {
    const zigzag =
      planes[at]! |
      (planes[at + points]! << 8) |
      (planes[at + 2 * points]! << 16) |
      (planes[at + 3 * points]! << 24);
    const step = (zigzag >>> 1) ^ -(zigzag & 1);
    words[word] = ordered((straightOn(last, before, point) + step) | 0);
    before = last;
    last = values[word]!;
  }
}

export function isTractLayout(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 8) return false;
  const view = new DataView(buffer);
  return view.getUint32(0) === MAGIC[0] && view.getUint32(4) === MAGIC[1];
}

/** The TRK file `tractLayout` was given, byte for byte. */
export function restoreTrk(buffer: ArrayBuffer): ArrayBuffer {
  if (buffer.byteLength < HEADER) throw new Error('The tract file ends inside its header.');
  const view = new DataView(buffer);
  const lines = view.getUint32(8, true);
  const points = view.getUint32(12, true);
  if (buffer.byteLength !== layoutSize(lines, points)) {
    throw new Error('The tract file does not hold the streamlines its header counts.');
  }
  const counts = new Uint8Array(buffer, HEADER, 2 * lines);
  const planes = new Uint8Array(buffer, HEADER + 2 * lines);
  const trk = new ArrayBuffer(TRK_HEADER + 4 * lines + 12 * points);
  new Uint8Array(trk).set(new Uint8Array(buffer, 16, TRK_HEADER));
  const words = new Int32Array(trk, TRK_HEADER);
  const values = new Float32Array(trk, TRK_HEADER);
  let word = 0;
  let first = 0;
  for (let line = 0; line < lines; line++) {
    const n = counts[line]! | (counts[line + lines]! << 8);
    words[word++] = n;
    for (let axis = 0; axis < 3; axis++) {
      restoreAxis(planes, 4 * axis * points + first, points, words, values, word + axis, n);
    }
    word += 3 * n;
    first += n;
  }
  return trk;
}

/** A little-endian TRK file of bare streamlines, as the pipeline writes them, in the served layout. */
export function tractLayout(trk: ArrayBuffer): Uint8Array<ArrayBuffer> {
  const header = new DataView(trk);
  if (header.getInt32(996, true) !== TRK_HEADER) throw new Error('Not a little-endian TRK file.');
  if (header.getInt16(36, true) || header.getInt16(238, true)) {
    throw new Error('A served TRK file holds points alone, without scalars or properties.');
  }
  const words = new Int32Array(trk, TRK_HEADER);
  const values = new Float32Array(trk, TRK_HEADER);
  const counts: number[] = [];
  let points = 0;
  for (let word = 0; word < words.length; word += 1 + 3 * words[word]!) {
    const n = words[word]!;
    if (n < 1 || n > 0xffff) throw new Error(`A streamline has ${n} points.`);
    counts.push(n);
    points += n;
  }
  const lines = counts.length;
  const layout = new Uint8Array(layoutSize(lines, points));
  const view = new DataView(layout.buffer);
  view.setUint32(0, MAGIC[0]);
  view.setUint32(4, MAGIC[1]);
  view.setUint32(8, lines, true);
  view.setUint32(12, points, true);
  layout.set(new Uint8Array(trk, 0, TRK_HEADER), 16);
  counts.forEach((n, line) => {
    layout[HEADER + line] = n;
    layout[HEADER + lines + line] = n >> 8;
  });
  const planes = layout.subarray(HEADER + 2 * lines);
  let word = 0;
  let first = 0;
  for (const n of counts) {
    word++;
    for (let axis = 0; axis < 3; axis++) {
      let last = 0;
      let before = 0;
      for (let point = 0; point < n; point++) {
        const from = word + axis + 3 * point;
        if (!Number.isFinite(values[from])) throw new Error('A coordinate is not finite.');
        const step = (ordered(words[from]!) - straightOn(last, before, point)) | 0;
        const zigzag = (step << 1) ^ (step >> INT32_SIGN);
        const at = 4 * axis * points + first + point;
        for (let byte = 0; byte < 4; byte++) planes[at + byte * points] = zigzag >>> (8 * byte);
        before = last;
        last = values[from]!;
      }
    }
    word += 3 * n;
    first += n;
  }
  return layout;
}
