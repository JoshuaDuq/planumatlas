// The layout the site serves the stroke-case masks in. The published file holds (start, length) runs of
// voxels as uint32, and a start seldom repeats, so gzip finds little in it. Here a start is its distance
// from the end of the run before it, and the values are written one byte plane at a time, lowest first.
// The build writes it (build/stroke-masks.ts) and `restoreRuns` gives the published bytes back.

export function restoreRuns(layout: ArrayBuffer): ArrayBuffer {
  if (layout.byteLength % 8) throw new Error('The masks do not hold whole runs.');
  const planes = new Uint8Array(layout);
  const runs = new Uint32Array(planes.length / 4);
  const { length } = runs;
  const value = (at: number) =>
    planes[at]! |
    (planes[at + length]! << 8) |
    (planes[at + 2 * length]! << 16) |
    (planes[at + 3 * length]! << 24);
  let end = 0;
  for (let at = 0; at < length; at += 2) {
    runs[at] = end + value(at);
    runs[at + 1] = value(at + 1);
    end = runs[at]! + runs[at + 1]!;
  }
  return runs.buffer;
}
