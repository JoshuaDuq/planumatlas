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
//
// The template's streamlines were resampled from an atlas whose vertices lie on a 1/32 mm grid. Its
// files hold those vertices instead (scripts/prepare_diffusion_mni152.py), and the reader resamples
// them as the script did, to the same bits: float64 arithmetic is the same everywhere.
//
//   0  "PLTRACT2"
//   8  uint32 streamlines L, uint32 vertices N
//  16  the TRK header, 1000 bytes
// 1016  float64 grid steps per mm, scale, resampling step in mm
// 1040  float32 x, y, z from RAS to the TRK's coordinates; uint32 points of the TRK
//      vertex counts as uint16: L low bytes, L high bytes
//      x, then y, then z: N low bytes, N high bytes of each line's first vertex, its first step,
//      then the change from step to step, zigzag, in grid steps

/** "PLTR" and "ACT1" as big-endian words. */
const MAGIC = [0x504c5452, 0x41435431] as const;
/** "ACT2" */
const VERTICES = 0x41435432;
const TRK_HEADER = 1000;
const HEADER = 16 + TRK_HEADER;
const VERTEX_HEADER = HEADER + 40;
const INT32_SIGN = 31;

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
  const version = view.getUint32(4);
  return view.getUint32(0) === MAGIC[0] && (version === MAGIC[1] || version === VERTICES);
}

/** Python's `round`: a half goes to the even number. */
function roundHalfEven(value: number): number {
  const up = Math.round(value);
  return up - value === 0.5 && up % 2 ? up - 1 : up;
}

/** `resample` of scripts/prepare_diffusion_cdmd.py over every streamline, in NumPy's order of operations. */
function resampleVertices(buffer: ArrayBuffer): ArrayBuffer {
  if (buffer.byteLength < VERTEX_HEADER) throw new Error('The tract file ends inside its header.');
  const view = new DataView(buffer);
  const lines = view.getUint32(8, true);
  const vertices = view.getUint32(12, true);
  if (buffer.byteLength !== VERTEX_HEADER + 2 * lines + 6 * vertices) {
    throw new Error('The tract file does not hold the streamlines its header counts.');
  }
  const [grid, scale, spacing] = [0, 8, 16].map((at) => view.getFloat64(HEADER + at, true));
  const origin = [24, 28, 32].map((at) => view.getFloat32(HEADER + at, true));
  const points = view.getUint32(HEADER + 36, true);
  const counts = new Uint8Array(buffer, VERTEX_HEADER, 2 * lines);
  const planes = new Uint8Array(buffer, VERTEX_HEADER + 2 * lines);
  const trk = new ArrayBuffer(TRK_HEADER + 4 * lines + 12 * points);
  new Uint8Array(trk).set(new Uint8Array(buffer, 16, TRK_HEADER));
  const words = new Int32Array(trk, TRK_HEADER);
  const values = new Float32Array(trk, TRK_HEADER);
  // One streamline at a time: its vertices in mm, axis after axis, and the arc length up to each.
  const mm = [0, 1, 2].map(() => new Float64Array(0xffff));
  const [x, y, z] = mm as [Float64Array, Float64Array, Float64Array];
  const arc = new Float64Array(0xffff);
  let word = 0;
  let first = 0;
  for (let line = 0; line < lines; line++) {
    const n = counts[line]! | (counts[line + lines]! << 8);
    for (let axis = 0; axis < 3; axis++) {
      const along = mm[axis]!;
      let at = 2 * axis * vertices + first;
      let place = 0;
      let step = 0;
      for (let vertex = 0; vertex < n; vertex++, at++) {
        const zigzag = planes[at]! | (planes[at + vertices]! << 8);
        const change = (zigzag >>> 1) ^ -(zigzag & 1);
        step = vertex > 1 ? step + change : change;
        place += step;
        along[vertex] = (place / grid!) * scale!;
      }
    }
    for (let vertex = 1; vertex < n; vertex++) {
      const dx = x[vertex]! - x[vertex - 1]!;
      const dy = y[vertex]! - y[vertex - 1]!;
      const dz = z[vertex]! - z[vertex - 1]!;
      arc[vertex] = arc[vertex - 1]! + Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    const last = n - 1;
    const length = arc[last]!;
    const count = Math.max(2, roundHalfEven(length / spacing!) + 1);
    const between = length / (count - 1);
    words[word++] = count;
    let vertex = 0;
    for (let point = 0; point < count; point++) {
      const target = point === count - 1 ? length : point * between;
      while (vertex < last && arc[vertex + 1]! <= target) vertex++;
      for (let axis = 0; axis < 3; axis++) {
        const along = mm[axis]!;
        let at = along[vertex]!;
        if (vertex < last) {
          const slope = (along[vertex + 1]! - at) / (arc[vertex + 1]! - arc[vertex]!);
          at = slope * (target - arc[vertex]!) + at;
        }
        values[word++] = Math.fround(at) + origin[axis]!;
      }
    }
    first += n;
  }
  if (word !== words.length) throw new Error('The tract file does not hold the points it counts.');
  return trk;
}

/** The published TRK file a served one was made from, byte for byte. */
export function restoreTrk(buffer: ArrayBuffer): ArrayBuffer {
  if (buffer.byteLength < HEADER) throw new Error('The tract file ends inside its header.');
  const view = new DataView(buffer);
  if (view.getUint32(4) === VERTICES) return resampleVertices(buffer);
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
