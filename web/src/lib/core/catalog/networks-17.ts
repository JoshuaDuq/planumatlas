import type { Networks17, Region } from '../../types/index.ts';

/**
 * Each region's shares of Yeo's 17 networks, largest first, as `Region.networks` holds the seven's:
 * `networksOf` and `dominantNetwork` read either.
 */
export type Networks17Shares = ReadonlyMap<string, NonNullable<Region['networks']>>;

/**
 * The published counts file (`networks-17.json`): every entry a published region with its assigned
 * samples in each published network, most first. A share is a count over the region's total, the
 * unassigned left out, as the seven's shares are.
 */
export function readNetworks17Shares(
  value: unknown,
  regions: ReadonlyMap<string, Region>,
  { networks }: Pick<Networks17, 'networks'>,
): Networks17Shares {
  const entries = (value as { regions?: unknown } | null)?.regions;
  if (!entries || typeof entries !== 'object')
    throw new Error('No 17-network counts are published.');
  const shares = new Map<string, NonNullable<Region['networks']>>();
  for (const [id, counts] of Object.entries(entries)) {
    if (!regions.has(id)) throw new Error(`${id} is not a published region.`);
    if (!Array.isArray(counts) || !counts.length) throw new Error(`${id} has no network counts.`);
    let total = 0;
    let previous = Infinity;
    const seen = new Set<string>();
    for (const pair of counts as unknown[]) {
      const [network, count] = Array.isArray(pair) && pair.length === 2 ? pair : [];
      if (
        !networks.includes(network) ||
        seen.has(network) ||
        !Number.isInteger(count) ||
        count < 1 ||
        count > previous
      )
        throw new Error(`${id} has an invalid network count.`);
      seen.add(network);
      previous = count;
      total += count;
    }
    shares.set(
      id,
      (counts as [string, number][]).map(([network, count]) => ({
        network,
        fraction: count / total,
      })),
    );
  }
  return shares;
}
