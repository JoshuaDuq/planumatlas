import { ScanError } from '../scan-failure.ts';
import type { Lines } from './lines.ts';

/**
 * An MRtrix .tck file (mrtrix.readthedocs.io, "Tracks file format"): a text header ending in END,
 * then float triplets in scanner millimetres. A NaN triplet ends a streamline, an infinite one the file.
 */
export function readTck(buffer: ArrayBuffer): Lines {
  const bytes = new Uint8Array(buffer);
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 65536)));
  if (!head.startsWith('mrtrix tracks')) throw new ScanError('tractFile');
  const end = head.search(/^END$/m);
  if (end < 0) throw new ScanError('tractFile');
  const field = (name: string) =>
    new RegExp(`^${name}:\\s*(.+)$`, 'm').exec(head.slice(0, end))?.[1]?.trim();
  const datatype = field('datatype');
  const offset = Number(/^\.\s+(\d+)$/.exec(field('file') ?? '')?.[1]);
  if (
    (datatype !== 'Float32LE' && datatype !== 'Float32BE') ||
    !Number.isInteger(offset) ||
    offset > buffer.byteLength
  )
    throw new ScanError('tractFile');
  const little = datatype === 'Float32LE';
  const view = new DataView(buffer, offset);
  const triplets = Math.floor(view.byteLength / 12);
  const points = new Float32Array(triplets * 3);
  const offsets = [0];
  let kept = 0;
  for (let triplet = 0; triplet < triplets; triplet++) {
    const x = view.getFloat32(triplet * 12, little);
    const y = view.getFloat32(triplet * 12 + 4, little);
    const z = view.getFloat32(triplet * 12 + 8, little);
    if (Number.isNaN(x)) {
      if (kept > offsets[offsets.length - 1]!) offsets.push(kept);
      continue;
    }
    if (!Number.isFinite(x)) break;
    if (!Number.isFinite(y) || !Number.isFinite(z)) throw new ScanError('tractFile');
    points.set([x, y, z], kept * 3);
    kept++;
  }
  if (kept > offsets[offsets.length - 1]!) offsets.push(kept);
  return { points: points.slice(0, kept * 3), offsets: Uint32Array.from(offsets) };
}
