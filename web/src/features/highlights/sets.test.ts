import { expect, it } from 'vitest';
import { readModel } from '../../lib/core/catalog/test-support.ts';
import type { Manifest } from '../../lib/types/index.ts';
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

it('searches both languages ignoring accents, filters sides and prefers a complete ID', () => {
  const hits = findLabels(a, 'noyau caude', 'left');
  expect(hits.some((x) => x.r.id === 'learning:left:caudate')).toBe(true);
  expect(hits.every((x) => x.r.hemisphere === 'left')).toBe(true);
  expect(findLabels(a, 'Caudate', 'right').some((x) => x.r.id === 'learning:right:caudate')).toBe(
    true,
  );
  // French names carry a typographic apostrophe; a keyboard types a plain one.
  expect(findLabels(a, "l'insula", 'left').length).toBeGreaterThan(0);
  expect(findLabels(a, 'aseg:left:4', 'all')[0]?.r.id).toBe('aseg:left:4');
  expect(findLabels(a, left, 'right')).toEqual([]);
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
