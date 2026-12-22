// The chip's words (app.js:1694-1717): the region, the network, the functions and the side.
import { describe, expect, test } from 'vitest';
import type { CabNpPartition } from '../../lib/core/catalog/networks.ts';
import {
  domainPaint,
  validateNeuropsychDomains,
} from '../../lib/core/catalog/neuropsych-domains.ts';
import type { NeuropsychDomains } from '../../lib/core/catalog/neuropsych-domains.ts';
import { labelOf } from '../../lib/core/catalog/labels.ts';
import { anatomies, readModel } from '../../lib/core/catalog/test-support.ts';
import type { Language, Paint, Region } from '../../lib/types/index.ts';
import { hoverText } from './hover-text.ts';
import type { HoverSources, HoverView } from './hover-text.ts';

const region = (id: string, extra: Partial<Region> = {}) =>
  ({ id, label: `raw ${id}`, hemisphere: 'left', kind: 'cortex', ...extra }) as Region;

const functionPaint = { id: 'function:all', colors: new Map() } as Paint;

const view = (extra: Partial<HoverView> = {}): HoverView => ({
  lang: 'en',
  surfaceColor: 'atlas',
  paint: null,
  selectedFunction: null,
  ...extra,
});

const cabNp = { regions: { a: 'Visual1' } } as unknown as CabNpPartition;

const domains = {
  domains: [
    { id: 'attention', name: 'Attention', name_fr: 'Attention fr', overview: true },
    { id: 'language', name: 'Language', name_fr: 'Langage', overview: true },
    { id: 'memory', name: 'Memory', name_fr: 'Mémoire', overview: false },
  ],
  regions: {
    a: [
      { domain: 'language', z: 5 },
      { domain: 'attention', z: 4, association: 4 },
      { domain: 'memory', z: 3 },
    ],
    b: [
      { domain: 'language', z: 4 },
      { domain: 'memory', z: 3 },
    ],
  },
  // A teaching unit carrying area a's score.
  units: { u: 'a' },
  search: {
    terms: new Map([
      ['term:reading', { id: 'term:reading', term: 'reading', areas: [{ region: 'a', z: 3 }] }],
    ]),
  },
} as unknown as NeuropsychDomains;

const sources = (extra: Partial<HoverSources> = {}): HoverSources => ({
  regions: new Map(),
  cabNp,
  domains,
  catalogName: (id) => ({ a: 'Area A' })[id],
  canSelect: () => true,
  ...extra,
});

describe('hoverText', () => {
  test("BORDER-10 with another atlas's borders drawn, each atlas names its region where the pointer is, in both languages; unlabelled cortex says so", () => {
    const published = new Map(
      readModel<{ regions: Region[] }>(`${anatomies.default}/manifest.json`).regions.map(
        (entry) => [entry.id, entry],
      ),
    );
    const named = (lang: Language) =>
      sources({ catalogName: (id) => labelOf(published.get(id)!, lang)!.name });
    const gyrus = published.get('destrieux:left:29')!;
    const words = (lang: Language, borders: string | null) =>
      hoverText(gyrus, view({ lang }), named(lang), {
        borders: borders === null ? null : published.get(borders)!,
      });
    expect(words('en', 'hcp-mmp:left:8')).toBe('Destrieux: Precentral gyrus · HCP-MMP: 4 · Left');
    expect(words('fr', 'hcp-mmp:left:8')).toBe(
      'Destrieux\u202f: Gyrus précentral · HCP-MMP\u202f: 4 · Gauche',
    );
    // A gap map of Julich-Brain's is cortex it has not mapped: named as every unlabelled point is.
    expect(words('en', 'julich:left:135')).toBe(
      'Destrieux: Precentral gyrus · Julich-Brain: Unlabelled · Left',
    );
    expect(words('fr', 'julich:left:135')).toBe(
      'Destrieux\u202f: Gyrus précentral · Julich-Brain\u202f: Non étiqueté · Gauche',
    );
    // Without borders, the shown atlas's name alone.
    expect(words('en', null)).toBe('Precentral gyrus · Left');
  });

  test('a cortex coloured by a measure adds its value at the point, a depth with its sign', () => {
    const at = (kind: 'thickness' | 'sulc', mm: number, lang: Language = 'en') =>
      hoverText(region('a'), view({ surfaceColor: kind, lang }), sources(), {
        measure: { kind, mm },
      });
    expect(at('thickness', 2.86)).toBe('Area A · Left · 2.9\u202fmm');
    expect(at('sulc', 7.24)).toBe('Area A · Left · +7.2\u202fmm');
    expect(at('sulc', -5.2, 'fr')).toBe('Area A · Gauche · \u22125,2\u202fmm');
  });

  test('the catalog name and the capitalised side, joined by a middle dot', () => {
    expect(hoverText(region('a'), view(), sources())).toBe('Area A · Left');
    expect(hoverText(region('a', { hemisphere: 'midline' }), view(), sources())).toBe(
      'Area A · Midline',
    );
  });

  test('a region the catalog does not name keeps its own label', () => {
    expect(hoverText(region('x'), view(), sources())).toBe('raw x · Left');
  });

  test('the side is worded in French', () => {
    expect(hoverText(region('a'), view({ lang: 'fr' }), sources())).toBe('Area A · Gauche');
  });

  test('a region the model will not select has no chip', () => {
    expect(hoverText(region('a'), view(), sources({ canSelect: () => false }))).toBeNull();
  });

  test('CAB-NP names its network for every area', () => {
    const cab = view({ surfaceColor: 'cab-np' });
    expect(hoverText(region('a'), cab, sources())).toBe('Area A · Primary visual · Left');
    expect(hoverText(region('zz'), cab, sources())).toBe('raw zz · Left');
  });

  test('Yeo 7 names a network only where all its assigned vertices share one', () => {
    const one = region('a', { networks: [{ network: 'Vis', fraction: 1 }] });
    const two = region('a', {
      networks: [
        { network: 'Vis', fraction: 0.5 },
        { network: 'Default', fraction: 0.5 },
      ],
    });
    const yeo = view({ surfaceColor: 'network' });
    expect(hoverText(one, yeo, sources({ regions: new Map([['a', one]]) }))).toBe(
      'Area A · Visual · Left',
    );
    expect(hoverText(two, yeo, sources({ regions: new Map([['a', two]]) }))).toBe('Area A · Left');
  });

  test('Yeo 17 names a network only where all its assigned vertices share one, once the shares are in', () => {
    const yeo17 = view({ surfaceColor: 'network-17' });
    // A Visual parcel of the seven that lies in Dorsal attention A of the seventeen.
    const a = region('a', { networks: [{ network: 'Vis', fraction: 1 }] });
    const whole = new Map([['a', [{ network: 'DorsAttnA', fraction: 1 }]]]);
    const split = new Map([
      [
        'a',
        [
          { network: 'DorsAttnA', fraction: 0.6 },
          { network: 'VisCent', fraction: 0.4 },
        ],
      ],
    ]);
    const regions = new Map([['a', a]]);
    expect(hoverText(a, yeo17, sources({ regions, networks17: whole }))).toBe(
      'Area A · Dorsal attention A · Left',
    );
    expect(hoverText(a, { ...yeo17, lang: 'fr' }, sources({ regions, networks17: whole }))).toBe(
      'Area A · Attention dorsale A · Gauche',
    );
    expect(hoverText(a, yeo17, sources({ regions, networks17: split }))).toBe('Area A · Left');
    // Not the seven's network while the seventeen's shares are still downloading.
    expect(hoverText(a, yeo17, sources({ regions, networks17: null }))).toBe('Area A · Left');
    // And not the seventeen's under the seven's colouring.
    expect(
      hoverText(a, view({ surfaceColor: 'network' }), sources({ regions, networks17: whole })),
    ).toBe('Area A · Visual · Left');
  });

  test('while the functions are painted: the one function the overview draws the area as, where it draws one', () => {
    const painted = view({ paint: functionPaint, selectedFunction: 'all' });
    expect(hoverText(region('a'), painted, sources())).toBe('Area A · Attention · Left');
    expect(hoverText(region('b'), painted, sources())).toBe('raw b · Left');
    expect(hoverText(region('u'), painted, sources())).toBe('raw u · Attention · Left');
  });

  test('one function shown alone names it where the area reaches it', () => {
    const memory = view({ paint: functionPaint, selectedFunction: 'memory' });
    expect(hoverText(region('b'), memory, sources())).toBe('raw b · Memory · Left');
    expect(hoverText(region('a'), view({ ...memory, lang: 'fr' }), sources())).toBe(
      'Area A · Mémoire · Gauche',
    );
  });

  test('a searched term is named only on the areas it carries', () => {
    const term = view({ paint: functionPaint, selectedFunction: 'term:reading' });
    expect(hoverText(region('a'), term, sources())).toBe('Area A · reading · Left');
    expect(hoverText(region('b'), term, sources())).toBe('raw b · Left');
    expect(hoverText(region('u'), term, sources())).toBe('raw u · reading · Left');
  });

  test('a searched term names the painted areas of both other scored atlases', () => {
    const { regions } = readModel<{ regions: Region[] }>('cdmd/manifest.json');
    const byId = new Map(regions.map((area) => [area.id, area]));
    const scores = validateNeuropsychDomains(
      readModel('cdmd/neuropsych-domains.json'),
      byId,
      readModel('cdmd/neurosynth-terms.json'),
    );
    const selectedFunction = 'term:acoustic';
    for (const id of ['julich:left:12', 'schaefer:left:33']) {
      const area = byId.get(id)!;
      const paint = domainPaint(scores, selectedFunction, area.atlas);
      expect(paint.colors.has(id)).toBe(true);
      const text = hoverText(area, view({ paint, selectedFunction }), sources({ domains: scores }));
      expect(text).toContain(' · acoustic · Left');
    }
  });

  test('a comparison names those of its functions that reach the area, in the comparison’s order', () => {
    const compared = view({ paint: functionPaint, selectedFunction: 'compare:memory,attention' });
    expect(hoverText(region('a'), compared, sources())).toBe('Area A · Memory, Attention · Left');
    expect(hoverText(region('b'), compared, sources())).toBe('raw b · Memory · Left');
    expect(hoverText(region('u'), compared, sources())).toBe('raw u · Memory, Attention · Left');
  });

  test('a deficit paint names no function', () => {
    const deficit = view({ paint: { id: 'deficit:aphasia', colors: new Map() } as Paint });
    expect(hoverText(region('a'), deficit, sources())).toBe('Area A · Left');
  });

  test('a function painted without published domains fails fast', () => {
    expect(() =>
      hoverText(region('a'), view({ paint: functionPaint }), sources({ domains: null })),
    ).toThrow('no domains');
  });
});
