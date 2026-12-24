import { expect, it } from 'vitest';
import { asSettings, readModel } from '../../lib/core/catalog/test-support.ts';
import { createCatalog } from '../../lib/core/catalog/catalog.ts';
import type { Language, Manifest, Region } from '../../lib/types/index.ts';
import { indexLabels, findLabels, appendMark, parseSet, setText, type Marks } from './sets.ts';

const cdmd = readModel<Manifest>('cdmd/manifest.json'),
  mni = readModel<Manifest>('mni152/manifest.json');
const a = indexLabels(cdmd),
  b = indexLabels(mni);
const left = 'hcp-mmp:left:1',
  right = 'hcp-mmp:right:1',
  deep = 'aseg:left:17';
const draft: Marks = [
  { region: left, color: 'pink' },
  { region: right, color: 'blue' },
];

it('offers only real labels and a DOI for every source including cuts and supplemental structures', () => {
  for (const [manifest, index] of [
    [cdmd, a],
    [mni, b],
  ] as const) {
    expect([...index.ids.keys()]).toEqual(
      manifest.regions.filter((r) => r.kind !== 'non-region').map((r) => r.id),
    );
    expect(index.entries.every((e) => e.en && e.fr && index.sources.get(e.source)?.length)).toBe(
      true,
    );
    for (const refs of index.sources.values())
      for (const url of refs) expect(url).toMatch(/^https:\/\/doi.org\/10\./);
    expect(index.sources.get('nextbrain')).toContain('https://doi.org/10.1162/imag.a.1244');
    expect(index.sources.get('choi')).toEqual(['https://doi.org/10.1152/jn.00270.2012']);
  }
  expect(a.sources.get('pam50')).toHaveLength(2);
  expect(b.sources.has('pam50')).toBe(false);
});

const settings = asSettings({
  atlas: 'hcp-mmp',
  detail: 'learning',
  cutAtlas: 'hcp-mmp',
  hemisphere: 'both',
  internalVisible: true,
  internalConstituents: new Set(),
  hiddenRegions: new Set(),
  cortexVisible: true,
  cortexOpacity: 1,
  isolatedRegion: null,
});
const { units } = readModel<{ units: Record<string, string> }>('cdmd/neuropsych-domains.json');
const catalog = createCatalog(cdmd, 'en', null, units);
const find = (query: string, side: Region['hemisphere'] | 'all' = 'all', lang: Language = 'en') =>
  findLabels(a, query, side, (q) => catalog.search(q, { ...settings, lang }, Infinity), settings);

it('ranks as the Anatomy search does: a name before the ID numbers and codes that hold it', () => {
  expect(find('area 4', 'left')[0]?.r.id).toBe('hcp-mmp:left:8');
  // A label ID number is no name: only regions named so are listed.
  expect(find('area 4').every((x) => x.r.source_name !== 'L_V2_ROI')).toBe(true);
});

it('offers the structure on screen that holds what is named, first and with the part it matched', () => {
  const [left] = find('hippocampus', 'left');
  expect(left).toMatchObject({ en: 'Hippocampal formation', via: 'Hippocampus' });
  expect(left!.r.atlas).toBe('learning');
  expect(find('amygdala')[0]!.r.atlas).toBe('learning');
  // NextBrain's own source name for the whole is “thalamus”, but the teaching set is on screen.
  expect(find('thalamus')[0]!.r.atlas).toBe('learning');
  // Named itself, it matched through no part.
  expect(find('hippocampal formation', 'left')[0]).not.toHaveProperty('via');
});

it('filters sides, reads accents and French names, and puts a complete ID or source name first', () => {
  const hits = find('noyau caude', 'left', 'fr');
  expect(hits.some((x) => x.r.id === 'learning:left:caudate')).toBe(true);
  expect(hits.every((x) => x.r.hemisphere === 'left')).toBe(true);
  // French names carry a typographic apostrophe; a keyboard types a plain one.
  expect(find("l'insula", 'left', 'fr').length).toBeGreaterThan(0);
  expect(find('aseg:left:4')[0]?.r.id).toBe('aseg:left:4');
  expect(find('L_V1_ROI')[0]?.r.id).toBe(left);
  expect(find(left, 'right')).toEqual([]);
});

it('lists every region with no query, those drawn now first', () => {
  const all = find('');
  expect(all).toHaveLength(a.entries.length);
  expect(all[0]!.r.atlas).toBe('hcp-mmp');
});

it('uses the least held ink in palette order, preserving supplied colours and the original draft', () => {
  expect(parseSet(a, 'L_V1_ROI:pink,\t' + right + '\r\n' + deep, [])).toEqual({
    marks: [...draft, { region: deep, color: 'raspberry' }],
  });
  expect(appendMark(draft, deep)).toEqual([...draft, { region: deep, color: 'raspberry' }]);
  expect(draft).toHaveLength(2);
  expect(() => appendMark(draft, left)).toThrow(RangeError);
});

it('imports a whole exact list or gives the reason and the offending token', () => {
  for (const [item, issue] of [
    ['bankssts', 'ambiguous'],
    ['L_V1_ROI', 'duplicate'],
    ['l_v1_roi', 'unknown'],
    ['destrieux:left:-1', 'unknown'],
    ['choi:left:vis', 'unknown'],
    ['aseg:left:18:grey', 'unknown'],
  ]) {
    expect(parseSet(a, deep + ',' + item, draft)).toEqual({ issue, item });
  }
  expect(parseSet(a, 'choi:left:Vis', [])).toEqual({
    marks: [{ region: 'choi:left:Vis', color: 'blue' }],
  });
  expect(parseSet(a, ' ,\n', [])).toEqual({ issue: 'empty' });
  expect(parseSet(a, 'x'.repeat(16385), [])).toEqual({ issue: 'long' });
});

it('round trips only the anatomy, ordered IDs and colours, ignoring the rest of the view', () => {
  const text = setText('cdmd', draft);
  expect(text).toBe('#anatomy=cdmd&mark=hcp-mmp:left:1:pink,hcp-mmp:right:1:blue');
  expect(parseSet(a, 'https://planumatlas.com/' + text + '&atlas=desikan&lang=fr', [])).toEqual({
    marks: draft,
  });
  expect(parseSet(b, text, [])).toEqual({ issue: 'anatomy' });
  expect(parseSet(a, text + '&anatomy=cdmd', [])).toEqual({ issue: 'anatomy' });
  for (const broken of [
    text + '&mark=' + left + ':green',
    text + ',bad',
    text + ',' + left + ':green',
    text + '\n' + deep,
  ]) {
    expect(parseSet(a, broken, [])).toEqual({ issue: 'link' });
  }
  expect(parseSet(a, '#anatomy=cdmd&mark=L_V1_ROI:green', [])).toEqual({
    issue: 'unknown',
    item: 'L_V1_ROI',
  });
});

it('never discards mixed input before a fragment or after a second link', () => {
  const link = setText('cdmd', [{ region: deep, color: 'green' }]);
  expect(parseSet(a, left + ',' + link, [])).toEqual({ issue: 'link' });
  expect(parseSet(a, link + '&lang=en' + link, [])).toEqual({ issue: 'link' });
});
