// The section bar's words against legacy ui/chrome/sections.js:19-20, 409-527.
import { describe, expect, test } from 'vitest';
import { domainPaint } from '../../lib/core/catalog/neuropsych-domains.ts';
import type { NeuropsychDomains } from '../../lib/core/catalog/neuropsych-domains.ts';
import { readModel } from '../../lib/core/catalog/test-support.ts';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import type { Paint } from '../../lib/types/index.ts';
import { axisEnds, degrees, rangeMessage, sectionSentences } from './section-text.ts';
import type { SentenceInput } from './section-text.ts';

const input = (extra: Partial<SentenceInput> = {}): SentenceInput => ({
  lang: 'en',
  state: { status: 'ready', error: null, cutAtlas: 'destrieux' },
  active: true,
  offset: -12.5,
  mni: false,
  spacing: 1,
  surfaceColor: 'atlas',
  paint: null,
  nextbrain: 'nextbrainSegmented',
  colourAtlases: { cabNp: 'hcp-mmp' },
  failure: null,
  ...extra,
});

describe('the letters at the slider ends', () => {
  test('name each plane negative end first, and the French letters for right and left', () => {
    expect(axisEnds('sagittal', 'en')).toEqual(['L', 'R']);
    expect(axisEnds('sagittal', 'fr')).toEqual(['G', 'D']);
    expect(axisEnds('coronal', 'en')).toEqual(['P', 'A']);
    expect(axisEnds('axial', 'fr')).toEqual(['I', 'S']);
  });

  test('an oblique plane has only a sign at each end', () => {
    expect(axisEnds('oblique', 'en')).toEqual(['−', '+']);
  });
});

test('the out-of-range message states the range in the reader’s notation', () => {
  expect(rangeMessage([-128, 128], 'en')).toBe('Enter a position from −128 to 128\u202fmm.');
  expect(rangeMessage([-73.25, 96.5], 'fr')).toBe(
    'Saisissez une position de −73,2 à 96,5\u202fmm.',
  );
});

test('CUT-6 an oblique range’s message offers endpoints the field accepts, rounded inward', () => {
  // 40° tilt, 45° azimuth: the field takes up to 167.09213303436456 mm, so 167.1 would be refused.
  expect(rangeMessage([-167.09213303436456, 167.09213303436456], 'en')).toBe(
    'Enter a position from −167 to 167\u202fmm.',
  );
});

test('angles are whole degrees, the azimuth signed', () => {
  expect(degrees(30, 'en')).toBe('30°');
  expect(degrees(30, 'en', true)).toBe('+30°');
  expect(degrees(-45, 'fr', true)).toBe('−45°');
});

describe('the status sentence', () => {
  test('says the position, grid and labels; the shown line leaves the position to the slider', () => {
    expect(sectionSentences(input())).toEqual({
      said: 'Tissue cut at −12.5\u202fmm surface RAS, 1\u202fmm grid, native Destrieux labels',
      shown: '1\u202fmm grid, native Destrieux labels, surface RAS coordinates',
    });
  });

  test('is French in French, with the decimal comma', () => {
    const { said } = sectionSentences(input({ lang: 'fr', offset: 3.25, spacing: 0.8 }));
    expect(said).toBe(
      'Coupe tissulaire à +3,25\u202fmm, RAS de surface, grille de 0,8\u202fmm, étiquettes Destrieux natives',
    );
  });

  test('on the MNI template the position is said in its own millimetres', async () => {
    await loadTemplateCopy('mni152');
    expect(sectionSentences(input({ mni: true }))).toEqual({
      said: 'Tissue cut at −12.5\u202fmm MNI, 1\u202fmm grid, native Destrieux labels',
      shown: '1\u202fmm grid, native Destrieux labels, MNI152NLin2009cAsym coordinates',
    });
    expect(sectionSentences(input({ lang: 'fr', mni: true })).said).toContain(
      'Coupe tissulaire à −12,5\u202fmm, MNI, grille',
    );
  });

  test('over the MRI colouring it is an MRI cut on its 1 mm grid', () => {
    expect(sectionSentences(input({ surfaceColor: 'mri' }))).toEqual({
      said: 'MRI cut at −12.5\u202fmm surface RAS, 1\u202fmm source grid, native Destrieux labels',
      shown: 'MRI, 1\u202fmm source grid, native Destrieux labels, surface RAS coordinates',
    });
  });

  test('names NextBrain by how it reached this brain', () => {
    const state = { status: 'ready', error: null, cutAtlas: 'nextbrain' } as const;
    expect(sectionSentences(input({ state })).shown).toMatch(
      /NextBrain labels segmented on this brain, surface RAS coordinates$/,
    );
    expect(sectionSentences(input({ state, nextbrain: 'nextbrainWarped' })).shown).toMatch(
      /warped NextBrain labels, surface RAS coordinates$/,
    );
    expect(sectionSentences(input({ state, nextbrain: 'nextbrainEstimated' })).shown).toMatch(
      /NextBrain labels estimated from the atlas, surface RAS coordinates$/,
    );
  });

  test('ends with what the colours mean on these labels', () => {
    const note = (extra: Partial<SentenceInput>) =>
      sectionSentences(input(extra)).shown.split('; ')[1];
    expect(note({ surfaceColor: 'network' })).toBe('networks by each region’s dominant share');
    expect(note({ surfaceColor: 'cab-np' })).toBe('CAB-NP colours HCP-MMP labels only');
    const hcp = { status: 'ready', error: null, cutAtlas: 'hcp-mmp' } as const;
    expect(note({ surfaceColor: 'cab-np', state: hcp })).toBe(
      'CAB-NP network of each HCP-MMP area',
    );
    expect(note({ surfaceColor: 'atlas' })).toBeUndefined();
  });

  test('says the striatum takes its networks from its own voxels when the anatomy has them', () => {
    const atlases = { cabNp: 'hcp-mmp', striatal: 'choi' };
    expect(sectionSentences(input({ surfaceColor: 'network', colourAtlases: atlases })).shown).toBe(
      '1\u202fmm grid, native Destrieux labels, surface RAS coordinates; networks by each region’s dominant share; striatum by its voxels, paler where less confident (Choi et al. 2012)',
    );
    expect(
      sectionSentences(input({ surfaceColor: 'cab-np', colourAtlases: atlases })).shown,
    ).not.toContain('striatum');
    // The striatal networks' own colouring labels the cut by them, drawn by confidence too.
    const choi = { status: 'ready', error: null, cutAtlas: 'choi' } as const;
    expect(
      sectionSentences(input({ surfaceColor: 'striatal', colourAtlases: atlases, state: choi }))
        .shown,
    ).toBe(
      '1\u202fmm grid, group striatal networks registered onto this brain, surface RAS coordinates; paler where Choi et al. are less confident',
    );
    expect(
      sectionSentences(input({ surfaceColor: 'atlas', colourAtlases: atlases })).shown,
    ).not.toContain('paler');
  });

  test.each([
    ['julich', 'language', 'julich:left:1'],
    ['schaefer', 'language', 'schaefer:left:175'],
    ['hcp-mmp', 'recognition-memory', 'aseg:left:17'],
  ] as const)(
    'the %s cut describes function colours on its own regions',
    (cutAtlas, id, region) => {
      const domains = readModel<NeuropsychDomains>('cdmd/neuropsych-domains.json');
      const paint = domainPaint(domains, id, cutAtlas);
      expect(paint.colors.has(region)).toBe(true);
      const state = { ...input().state, cutAtlas };
      for (const lang of ['en', 'fr'] as const) {
        const { shown, said } = sectionSentences(input({ state, paint, lang }));
        const note =
          lang === 'en'
            ? 'neuropsychological functions by region'
            : 'fonctions neuropsychologiques par région';
        expect(shown).toContain(note);
        expect(said).toContain(note);
      }
    },
  );

  test('under a function’s paint the note is about the functions, never the surface colour', () => {
    const paint = { id: 'function:memory', colors: new Map() } as Paint;
    const shown = sectionSentences(input({ surfaceColor: 'network', paint })).shown;
    expect(shown).toBe(
      '1\u202fmm grid, native Destrieux labels, surface RAS coordinates; neuropsychological functions by region',
    );
  });

  test('a paint over the MRI colouring keeps it an MRI cut', () => {
    const paint = { id: 'function:memory', colors: new Map() } as Paint;
    expect(sectionSentences(input({ surfaceColor: 'mri', paint })).shown).toBe(
      'MRI, 1\u202fmm source grid, native Destrieux labels, surface RAS coordinates; neuropsychological functions by region',
    );
  });

  test('says the anatomy is being prepared, a failure by its code, and the full brain with no cut', () => {
    const loading = { status: 'loading', error: null, cutAtlas: 'destrieux' } as const;
    expect(sectionSentences(input({ state: loading }))).toEqual({
      said: 'Preparing anatomy…',
      shown: 'Preparing anatomy…',
    });
    const failed = { status: 'error', error: 'asset-fetch', cutAtlas: 'destrieux' } as const;
    expect(sectionSentences(input({ state: failed })).said).toMatch(
      /^Could not prepare the section\. /,
    );
    expect(sectionSentences(input({ active: false }))).toEqual({
      said: 'Whole brain, no cut',
      shown: 'Whole brain, no cut',
    });
  });

  test('a failure the bar caught replaces the sentence', () => {
    const { said, shown } = sectionSentences(input({ failure: new RangeError('outside') }));
    expect(said).toBe('Could not prepare the section.');
    expect(shown).toBe(said);
  });

  test('MRI-2 a Linked MRI download that fails on a prepared cut names the MRI, shown and said', () => {
    const error = { code: 'asset-fetch' };
    const en = sectionSentences(input({ failure: error, failureOperation: 'mri' }));
    expect(en.said).toMatch(/^Could not open the linked MRI\. /);
    expect(en.shown).toBe(en.said);
    const fr = sectionSentences(input({ lang: 'fr', failure: error, failureOperation: 'mri' }));
    expect(fr.said).toMatch(/^Impossible d’ouvrir l’IRM liée\. /);
  });
});
