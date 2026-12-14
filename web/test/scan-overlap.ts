// scripts/scan-agreement.mjs runs this in the dev server's page, outside the shipped viewer.
import type { CutLabel } from '../src/lib/core/user-scan/anatomy.ts';
import { DESIKAN_LABELS } from '../src/lib/core/user-scan/mindsnap.ts';

type Label = string | number;
type Key = (code: number) => Label;
type Counts = { mindsnap: number; freesurfer: number; both: number };

/** The 34 named parcels per side. The ribbon also contains unassigned cortex. */
export function desikanParcel({
  kind,
  hemisphere,
  source_label_id,
  name,
}: Pick<CutLabel, 'kind' | 'hemisphere' | 'source_label_id' | 'name'>): Label {
  return kind === 'cortex' && DESIKAN_LABELS.get(source_label_id)?.name === name
    ? `${hemisphere}:${source_label_id}:${name}`
    : 0;
}

/** Dice on two cubic 1 mm LIA grids, weighted by the volume of each intersecting voxel pair. */
export function scanOverlap(
  scan: Uint16Array,
  reference: Uint16Array,
  scanKey: Key,
  referenceKey: Key,
  offsetRas: readonly number[],
  size: number,
) {
  if (scan.length !== size ** 3 || reference.length !== scan.length)
    throw new Error('Expected two complete conformed grids');
  if (offsetRas.length !== 3 || !offsetRas.every(Number.isFinite))
    throw new Error('Expected a finite RAS offset');
  // Scanner RAS to LIA. A non-integer offset splits the voxel between two neighbours.
  const steps = (offset: number): [number, number][] => {
    const low = Math.floor(offset);
    const fraction = offset - low;
    if (!fraction) return [[low, 1]];
    return [
      [low, 1 - fraction],
      [low + 1, fraction],
    ];
  };
  const offsets = steps(-offsetRas[0]!).flatMap(([i, wi]) =>
    steps(-offsetRas[2]!).flatMap(([j, wj]) =>
      steps(offsetRas[1]!).map(([k, wk]) => ({ i, j, k, share: wi * wj * wk })),
    ),
  );
  const counts = new Map<Label, Counts>();
  const of = (key: Label) => {
    let entry = counts.get(key);
    if (!entry) {
      entry = { mindsnap: 0, freesurfer: 0, both: 0 };
      counts.set(key, entry);
    }
    return entry;
  };
  const inside = (v: number) => v >= 0 && v < size;
  for (let n = 0; n < scan.length; n++) {
    const a = scanKey(scan[n]!);
    const b = referenceKey(reference[n]!);
    if (b) of(b).freesurfer++;
    if (!a) continue;
    const entry = of(a);
    entry.mindsnap++;
    const x = n % size;
    const y = Math.floor(n / size) % size;
    const z = Math.floor(n / (size * size));
    for (const { i, j, k, share } of offsets) {
      if (!inside(x + i) || !inside(y + j) || !inside(z + k)) continue;
      const other = n + i + size * (j + size * k);
      if (referenceKey(reference[other]!) === a) entry.both += share;
    }
  }
  return Object.fromEntries(
    [...counts].map(([key, { mindsnap, freesurfer, both }]) => [
      key,
      { mindsnap, freesurfer, dice: (2 * both) / (mindsnap + freesurfer) },
    ]),
  );
}
