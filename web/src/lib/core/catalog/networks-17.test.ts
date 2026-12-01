// The published 17-network counts (`networks-17.json`) as the app reads them.
import { describe, expect, test } from 'vitest';
import type { Manifest, Region } from '../../types/index.ts';
import { dominantNetwork, network17Name, networksOf } from './networks.ts';
import { readNetworks17Shares } from './networks-17.ts';
import { anatomies, readModel } from './test-support.ts';

const region = (id: string) => ({ id }) as Region;
const regions = new Map(['a', 'b'].map((id) => [id, region(id)]));
const record = { networks: ['VisCent', 'DorsAttnA', 'TempPar'] };
const read = (entries: unknown) => readNetworks17Shares({ regions: entries }, regions, record);

describe('readNetworks17Shares', () => {
  test('a region’s shares are its counts over their total, most first, as the seven’s shares are held', () => {
    const shares = read({
      a: [
        ['DorsAttnA', 6],
        ['VisCent', 3],
        ['TempPar', 1],
      ],
      b: [['TempPar', 7]],
    });
    expect(shares.get('a')).toEqual([
      { network: 'DorsAttnA', fraction: 0.6 },
      { network: 'VisCent', fraction: 0.3 },
      { network: 'TempPar', fraction: 0.1 },
    ]);
    expect(shares.get('b')).toEqual([{ network: 'TempPar', fraction: 1 }]);
    // The readers of the seven's shares read these: the threshold hides without rescaling.
    expect(networksOf({ networks: shares.get('a') }, 0.2).map(({ network }) => network)).toEqual([
      'DorsAttnA',
      'VisCent',
    ]);
    expect(dominantNetwork({ networks: shares.get('a') })).toBe('DorsAttnA');
    expect(dominantNetwork({ networks: shares.get('missing') })).toBeNull();
  });

  test.each([
    ['no regions', undefined, /No 17-network counts/],
    ['a region that is not published', { c: [['VisCent', 1]] }, /c is not a published region/],
    ['a region without counts', { a: [] }, /a has no network counts/],
    ['a network that is not published', { a: [['Default', 1]] }, /a has an invalid network count/],
    [
      'a network counted twice',
      {
        a: [
          ['VisCent', 2],
          ['VisCent', 1],
        ],
      },
      /invalid network count/,
    ],
    ['a count of none', { a: [['VisCent', 0]] }, /invalid network count/],
    ['a count that is not whole', { a: [['VisCent', 1.5]] }, /invalid network count/],
    [
      'counts that are not most first',
      {
        a: [
          ['VisCent', 1],
          ['TempPar', 2],
        ],
      },
      /invalid network count/,
    ],
    ['a count without its network', { a: [[3]] }, /invalid network count/],
  ])('refuses %s', (_, entries, message) => {
    expect(() => read(entries)).toThrow(message);
  });
});

describe.each(anatomies.anatomies.map(({ id }) => id))('the published 17 networks of %s', (id) => {
  const manifest = readModel<Manifest>(`${id}/manifest.json`);
  const record = manifest.networks_17!;
  const published = new Map(manifest.regions.map((entry) => [entry.id, entry]));
  const shares = readNetworks17Shares(readModel(`${id}/${record.file}`), published, record);

  test('seventeen networks in Yeo’s numbering, each with a colour and a name in both languages', () => {
    expect(record.networks).toHaveLength(17);
    expect(record.networks.slice(0, 2)).toEqual(['VisCent', 'VisPeri']);
    expect(record.networks[13]).toBe('TempPar');
    for (const network of record.networks) {
      expect(record.colors[network], network).toHaveLength(3);
      expect(network17Name(network, 'en'), network).toBeTruthy();
      expect(network17Name(network, 'fr'), network).toBeTruthy();
    }
    expect(network17Name('DefaultA', 'en')).toBe('Default mode A');
    expect(network17Name('ContC', 'fr')).toBe('Contrôle frontopariétal C');
    expect(network17Name('TempPar', 'fr')).toBe('Temporo-pariétal');
    expect(network17Name('Default')).toBeNull();
  });

  test('a file of bytes for every cortical atlas, one per vertex of its regions', () => {
    for (const atlas of manifest.atlases) {
      const vertices = manifest.regions
        .filter((entry) => entry.atlas === atlas.id)
        .reduce((sum, entry) => sum + (entry.vertex_count ?? 0), 0);
      expect(record.files[atlas.id]!.vertex_count, atlas.id).toBe(vertices);
    }
  });

  test('every region the seven are shared out over has shares of the 17, and no other region', () => {
    const shared = manifest.regions
      .filter((entry) => entry.networks?.length && entry.atlas !== 'choi')
      .map((entry) => entry.id);
    expect([...shares.keys()].sort()).toEqual(shared.sort());
  });

  test('each Schaefer parcel lies whole in the network its 17-network name carries', () => {
    const parcels = manifest.regions.filter(
      (entry) => entry.atlas === 'schaefer' && entry.kind === 'cortex',
    );
    expect(parcels).toHaveLength(400);
    let renamed = 0;
    for (const parcel of parcels) {
      const [, , key] = parcel.source_17_network_name!.split('_');
      expect(shares.get(parcel.id), parcel.id).toEqual([{ network: key, fraction: 1 }]);
      // The parcel's one network of the seven, which its 17-network is not always named after.
      if (!key!.startsWith(parcel.networks![0]!.network)) renamed += 1;
    }
    expect(renamed).toBe(
      record.pairing.named_after_another_network + record.pairing.named_after_none,
    );
    expect(record.pairing).toEqual({
      parcels: 400,
      named_after_another_network: 52,
      named_after_none: 16,
    });
  });
});
