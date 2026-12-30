import { describe, expect, it } from 'vitest';
import {
  bodyCodes,
  bodySummary,
  centralStrip,
  languageSummary,
  midThicknessAreas,
  network17Of,
  networkCounts,
} from './group-maps.ts';
import type { BodyMap, Region } from '../../types/index.ts';

const NETWORKS = ['VisCent', 'VisPeri', 'SomMotA', 'TempPar', 'DefaultA'];

describe('network17Of', () => {
  it('numbers the network a Schaefer parcel’s 17-network name gives third, from 1', () => {
    const of = (name?: string) => network17Of({ source_17_network_name: name }, NETWORKS);
    expect(of('17Networks_LH_VisCent_ExStr_2')).toBe(1);
    expect(of('17Networks_RH_DefaultA_pCunPCC_7')).toBe(5);
    // Some parcels have no location between their network and their number.
    expect(of('17Networks_LH_TempPar_6')).toBe(4);
  });

  it('gives the medial wall, which has no such name, no network', () => {
    expect(network17Of({}, NETWORKS)).toBe(0);
  });

  it('refuses a name of another order, and a network the anatomy does not publish', () => {
    expect(() => network17Of({ source_17_network_name: '7Networks_LH_Vis_1' }, NETWORKS)).toThrow(
      '7Networks_LH_Vis_1',
    );
    expect(() =>
      network17Of({ source_17_network_name: '17Networks_LH_ContA_IPS_1' }, NETWORKS),
    ).toThrow('17Networks_LH_ContA_IPS_1');
  });
});

describe('networkCounts', () => {
  it('counts a region’s assigned vertices by network, most first, ties in the published order', () => {
    const field = Uint8Array.of(5, 5, 0, 3, 1, 1, 3, 4, 2);
    expect(networkCounts(field, [0, 1, 2, 3, 4, 5, 6, 7], NETWORKS)).toEqual([
      ['VisCent', 2],
      ['SomMotA', 2],
      ['DefaultA', 2],
      ['TempPar', 1],
    ]);
  });

  it('lists nothing for a region with no assigned vertex', () => {
    expect(networkCounts(Uint8Array.of(0, 0, 3), [0, 1], NETWORKS)).toEqual([]);
  });
});

// Two right triangles over the unit square, the white surface at z = 0 and the pial at z = 2 and twice as wide.
const FACES = Uint32Array.of(0, 1, 2, 0, 2, 3);
const WHITE = Float32Array.of(0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0);
const PIAL = Float32Array.of(0, 0, 2, 2, 0, 2, 2, 2, 2, 0, 2, 2);

describe('midThicknessAreas', () => {
  it('gives each vertex a third of its triangles’ area midway between the surfaces', () => {
    // The mid surface is a square of side 1.5: two triangles of 1.125 mm².
    const areas = midThicknessAreas(WHITE, PIAL, FACES);
    expect([...areas]).toEqual([0.75, 0.375, 0.75, 0.375]);
  });
});

describe('languageSummary', () => {
  const area = Float64Array.of(1, 1, 2, 4);
  it('gives the share of each hemisphere’s cortex area at each floor, its maximum, and the left share', () => {
    const summary = languageSummary(
      {
        // 0.2, 0.6 and 0.098 of the group; the last vertex is off the cortex.
        left: { bytes: Uint8Array.of(51, 153, 25, 0), area, cortex: Uint8Array.of(1, 1, 1, 0) },
        right: { bytes: Uint8Array.of(0, 64, 0, 0), area, cortex: Uint8Array.of(1, 1, 1, 1) },
      },
      255,
    );
    expect(summary.hemispheres.left).toEqual({
      share_at_least: { '0.1': 0.5, '0.25': 0.25, '0.5': 0.25 },
      maximum: 0.6,
    });
    expect(summary.hemispheres.right).toEqual({
      share_at_least: { '0.1': 0.125, '0.25': 0.125, '0.5': 0 },
      maximum: 0.251,
    });
    // Left: (51 + 153 + 2 × 25) / 255 = 0.996; right: 64 / 255 = 0.251.
    expect(summary.left_share).toBe(0.799);
  });

  it('gives no left share beside a lesion, and each hemisphere’s figures over the cortex left', () => {
    const hemisphere = { bytes: Uint8Array.of(51, 153), area: Float64Array.of(1, 1) };
    // The lesion takes the left hemisphere's second vertex.
    const { left_share, hemispheres } = languageSummary(
      {
        left: { ...hemisphere, cortex: Uint8Array.of(1, 0) },
        right: { ...hemisphere, cortex: Uint8Array.of(1, 1) },
      },
      255,
      true,
    );
    expect(left_share).toBeNull();
    expect(hemispheres.left).toEqual({
      share_at_least: { '0.1': 1, '0.25': 0, '0.5': 0 },
      maximum: 0.2,
    });
  });

  it('refuses a hemisphere whose bytes, areas and cortex differ in length', () => {
    const one = { bytes: Uint8Array.of(1), area: Float64Array.of(1), cortex: Uint8Array.of(1) };
    expect(() =>
      languageSummary({ left: one, right: { ...one, area: Float64Array.of(1, 1) } }, 255),
    ).toThrow('right');
  });
});

describe('centralStrip', () => {
  const region = (atlas: string, hemisphere: string, name: string, label: number) =>
    ({ atlas, hemisphere, source_name: name, source_label_id: label }) as Region;
  const regions = [
    region('destrieux', 'left', 'G_precentral', 29),
    region('destrieux', 'left', 'S_central', 45),
    region('destrieux', 'left', 'G_cuneus', 11),
    region('destrieux', 'right', 'G_precentral', 45),
    region('desikan', 'right', 'S_central', 11),
  ];
  const labels = Int16Array.of(29, 45, 11, 29, -1);

  it('marks the cortex vertices one hemisphere’s Destrieux labels as the strip', () => {
    // The fourth vertex carries a strip label outside the cortex.
    const cortex = [1, 1, 1, 0, 0];
    expect([
      ...centralStrip(regions, 'left', ['G_precentral', 'S_central'], labels, cortex),
    ]).toEqual([1, 1, 0, 0, 0]);
    // The right precentral gyrus is label 45 there.
    expect([...centralStrip(regions, 'right', ['G_precentral'], labels, cortex)]).toEqual([
      0, 1, 0, 0, 0,
    ]);
  });

  it('refuses a strip Destrieux does not label whole', () => {
    expect(() =>
      centralStrip(regions, 'right', ['G_precentral', 'S_central'], labels, [1, 1, 1, 1, 1]),
    ).toThrow('central strip on the right');
  });
});

// fsaverage's byte: the winning part in the low two bits, then a bit per part above the floor.
const FOOT = 1 | (1 << 2);
const HAND = 2 | (1 << 3);
const TONGUE = 3 | (1 << 4);

describe('bodyCodes', () => {
  it('gives the winning part on the strip and none off it', () => {
    const bytes = Uint8Array.of(FOOT, HAND | (1 << 2), TONGUE, HAND, 1 << 3, 0);
    expect([...bodyCodes(bytes, [1, 1, 1, 0, 1, 1])]).toEqual([1, 2, 3, 0, 0, 0]);
  });

  it('refuses a strip of another surface', () => {
    expect(() => bodyCodes(Uint8Array.of(FOOT, HAND), [1])).toThrow('differ in their vertices');
  });
});

describe('bodySummary', () => {
  const PARTS: BodyMap['parts'] = [
    { code: 1, id: 'foot' },
    { code: 2, id: 'hand' },
    { code: 3, id: 'tongue' },
  ];
  // Six cortex vertices and the medial wall's one; the first four are the strip.
  const hemisphere = {
    // The second vertex's foot also reaches the floor under the hand; the fourth holds no part.
    bytes: Uint8Array.of(FOOT, HAND | (1 << 2), TONGUE, 0, FOOT, 1 << 3, HAND),
    area: Float64Array.of(1, 2, 4, 1, 3, 6, 100),
    cortex: [1, 1, 1, 1, 1, 1, 0],
    strip: [1, 1, 1, 1, 0, 0, 0],
  };

  it('gives the strip’s area, its assigned share, each part’s area and its share off the strip', () => {
    expect(bodySummary(hemisphere, PARTS)).toEqual({
      strip_mm2: 8,
      assigned_share: 0.875,
      area_mm2: { foot: 1, hand: 2, tongue: 4 },
      // Foot: 3 off the strip of 1 + 2 + 3 above the floor; hand: 6 of 2 + 6; the medial wall counts for neither.
      off_strip_share: { foot: 0.5, hand: 0.75, tongue: 0 },
    });
  });

  it('gives a part a lesion takes no area, and no share of nothing', () => {
    // The lesion takes the tongue's only vertex: it is off the cortex and the strip.
    const spared = [1, 1, 0, 1, 1, 1, 0];
    const taken = { ...hemisphere, cortex: spared, strip: [1, 1, 0, 1, 0, 0, 0] };
    expect(bodySummary(taken, PARTS, true)).toEqual({
      strip_mm2: 4,
      assigned_share: 0.75,
      area_mm2: { foot: 1, hand: 2, tongue: 0 },
      off_strip_share: { foot: 0.5, hand: 0.75, tongue: null },
    });
    // It takes the whole strip: the foot and the hand reach the floor off it alone.
    const none = [0, 0, 0, 0, 0, 0, 0];
    const offStrip = { ...hemisphere, cortex: [0, 0, 0, 0, 1, 1, 0], strip: none };
    expect(bodySummary(offStrip, PARTS, true)).toEqual({
      strip_mm2: 0,
      assigned_share: null,
      area_mm2: { foot: 0, hand: 0, tongue: 0 },
      off_strip_share: { foot: 1, hand: 1, tongue: null },
    });
    expect(() => bodySummary(taken, PARTS)).toThrow('No tongue territory');
  });

  it('refuses a strip no vertex of a part wins, and inputs of different surfaces', () => {
    expect(() =>
      bodySummary({ ...hemisphere, bytes: hemisphere.bytes.with(2, HAND) }, PARTS),
    ).toThrow('No tongue territory');
    expect(() => bodySummary({ ...hemisphere, strip: [1, 1, 1] }, PARTS)).toThrow(
      'differ in their vertices',
    );
  });
});
