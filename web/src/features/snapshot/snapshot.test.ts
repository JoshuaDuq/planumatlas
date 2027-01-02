// The caption, how it packs and shortens, and the bottom line.
import { expect, test } from 'vitest';
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import { readModel } from '../../lib/core/catalog/test-support.ts';
import { SURFACE_COLORS, VIEW_NAMES } from '../../lib/types/constants.ts';
import type { Manifest, SurfaceColor } from '../../lib/types/index.ts';
import type { LabelMark } from './markings.ts';
import {
  SEPARATOR,
  drawnFacts,
  ellipsize,
  packFacts,
  settleLabels,
  snapshotCaption,
} from './snapshot.ts';
import type { CaptionLine } from './snapshot.ts';

const words = (lines: CaptionLine[]) =>
  lines.map((line) => line.map((runs) => runs.map((run) => run.text).join('')).join(SEPARATOR));

test('the caption names the subject, then atlas, colouring and internal anatomy as the masthead does', () => {
  const lines = snapshotCaption('en', {
    subject: 'SNAIL subj_1',
    atlas: 'destrieux',
    surfaceColor: 'tissue',
    detail: 'learning',
    view: 'anterior',
  });
  expect(words(lines)).toEqual([
    'SNAIL subj_1',
    'Destrieux · Tissue · Teaching set',
    'Anterior view',
  ]);
  expect(lines[0]![0]![0]!.strong).toBe(true);
});

test('a cortex drawn on a deeper surface than the pial says which, once, map or not', () => {
  const caption = (lang: 'en' | 'fr', cortexSurface: 'pial' | 'mid' | 'white') =>
    words(
      snapshotCaption(lang, {
        subject: 'S',
        atlas: 'destrieux',
        surfaceColor: 'tissue',
        cortexSurface,
        overlays: [{ title: 'zstat1', details: ['opacity 60%'] }],
      }),
    );
  expect(caption('en', 'white')).toEqual([
    'S',
    'Destrieux · Tissue · Cortex on the white surface',
    'zstat1 · opacity 60%',
  ]);
  expect(caption('fr', 'mid')[1]).toContain('mi-épaisseur');
  expect(caption('en', 'pial')[1]).toBe('Destrieux · Tissue');
});

test('a brain drawn at another size than its own says so beside its name', async () => {
  await loadTemplateCopy('mni152');
  const caption = (lang: 'en' | 'fr') =>
    words(
      snapshotCaption(lang, {
        subject: 'MNI template (ICBM 152 2009c)',
        drawnScale: 0.9,
        view: null,
      }),
    )[0];
  expect(caption('en')).toBe('MNI template (ICBM 152 2009c) · Drawn at 0.9 of its size');
  expect(caption('fr')).toBe('MNI template (ICBM 152 2009c) · Dessiné à 0,9 de sa taille');
});

test('a selected region is named on its own line, in each language', () => {
  const facts = {
    subject: 'S',
    atlas: 'destrieux',
    view: 'left',
    selection: 'Precentral gyrus, left',
  } as const;
  expect(words(snapshotCaption('en', facts)).at(-1)).toBe('Selected: Precentral gyrus, left');
  expect(words(snapshotCaption('fr', facts)).at(-1)).toBe(
    'Sélection\u202f: Precentral gyrus, left',
  );
});

test('what the stage shows is named after the section, its title in bold, before the selection', () => {
  const lines = snapshotCaption('en', {
    subject: 'S',
    view: 'left',
    selection: 'LGN, left',
    shown: [{ title: 'Visual pathway', details: ['1 Retina', '2 LGN'] }],
  });
  expect(words(lines)).toEqual([
    'S',
    'Left view',
    'Visual pathway · 1 Retina · 2 LGN',
    'Selected: LGN, left',
  ]);
  expect(lines[2]!.map((runs) => Boolean(runs[0]!.strong))).toEqual([true, false, false]);
});

test('a cut replaces the view with the section and its signed position, kept with its unit', () => {
  const lines = snapshotCaption('fr', {
    subject: 'SNAIL subj_1',
    atlas: 'hcp-mmp',
    surfaceColor: 'network',
    detail: null,
    view: 'oblique',
    section: { plane: 'coronal', offset: -12.34, tilt: 30, azimuth: 30 },
  });
  expect(lines).toHaveLength(3);
  expect(words(lines)[2]).toBe('Coupe coronale · −12,3\u202fmm, RAS\u00a0de\u00a0surface');
  // One numeric voice: the caption's figures are set in the UI face, as on screen.
  expect(lines.flat(2).some((run) => 'mono' in run)).toBe(false);
});

test('FIG-4: an applied exact entry keeps its digits; a position from the geometry keeps one decimal', () => {
  const caption = (lang: 'en' | 'fr', exactOffset?: number) =>
    words(
      snapshotCaption(lang, {
        subject: 'S',
        section: { plane: 'coronal', offset: 18.75, tilt: 0, azimuth: 0, exactOffset },
      }),
    )[1];
  expect(caption('en', 18.75)).toBe('Coronal section · +18.75\u202fmm surface\u00a0RAS');
  expect(caption('fr', 18.75)).toBe('Coupe coronale · +18,75\u202fmm, RAS\u00a0de\u00a0surface');
  expect(caption('en')).toBe('Coronal section · +18.8\u202fmm surface\u00a0RAS');
});

test('a section of the MNI template gives its position in MNI millimetres', async () => {
  await loadTemplateCopy('mni152');
  const caption = (lang: 'en' | 'fr') =>
    words(
      snapshotCaption(lang, {
        subject: 'S',
        section: { plane: 'coronal', offset: -18.6, tilt: 0, azimuth: 0, mni: true },
      }),
    )[1];
  expect(caption('en')).toBe('Coronal section · −18.6\u202fmm MNI');
  expect(caption('fr')).toBe('Coupe coronale · −18,6\u202fmm, MNI');
});

test('an oblique section carries its tilt and azimuth', () => {
  const [, , section] = snapshotCaption('en', {
    subject: 'S',
    atlas: 'destrieux',
    surfaceColor: 'atlas',
    section: { plane: 'oblique', offset: 0, tilt: 30, azimuth: -45 },
  });
  expect(words([section!])[0]).toBe(
    'Oblique section · 0.0\u202fmm surface\u00a0RAS · Tilt 30° · Azimuth −45°',
  );
});

test('the tract reference is named alone, and a camera off every preset names no view', () => {
  const lines = snapshotCaption('en', { reference: 'HCP tract reference', view: null });
  expect(words(lines)).toEqual(['HCP tract reference']);
});

test('the French view agrees with « vue »', () => {
  const [, , view] = snapshotCaption('fr', {
    subject: 'S',
    atlas: 'destrieux',
    surfaceColor: 'mri',
    view: 'posterior',
  });
  expect(words([view!])[0]).toBe('Vue postérieure');
});

test('a narrow image breaks a caption line between its facts, never inside one', () => {
  // Destrieux · Regions · Teaching set at 10px a character, a 3-character separator.
  expect(packFacts([90, 70, 120], 30, 400)).toEqual([[0, 1, 2]]);
  expect(packFacts([90, 70, 120], 30, 200)).toEqual([[0, 1], [2]]);
  expect(packFacts([90, 70, 120], 30, 100)).toEqual([[0], [1], [2]]);
  // A fact wider than the room still gets a line of its own, to be shortened there.
  expect(packFacts([300, 70], 30, 100)).toEqual([[0], [1]]);
});

test('a line too long for its room keeps its start and ends in an ellipsis', () => {
  const measure = (text: string) => text.length * 10;
  expect(ellipsize('Destrieux', 200, measure)).toBe('Destrieux');
  expect(ellipsize('Destrieux · Tissue', 100, measure)).toBe('Destrieux…');
  expect(measure(ellipsize('Destrieux · Tissue', 100, measure))).toBeLessThanOrEqual(100);
  expect(ellipsize('Destrieux', 5, measure)).toBe('…');
});

test('SNAP-01: a missing atlas and detail leave only the subject and colouring, and an empty subject has no line', () => {
  expect(
    words(
      snapshotCaption('en', {
        subject: 'S',
        atlas: null,
        surfaceColor: 'tissue',
        detail: null,
        view: null,
      }),
    ),
  ).toEqual(['S', 'Tissue']);
  const lines = snapshotCaption('en', {
    subject: '',
    atlas: 'destrieux',
    surfaceColor: 'atlas',
    detail: 'nextbrain',
    view: 'left',
  });
  expect(lines).toHaveLength(2);
  expect(words(lines)[0]).toMatch(/^Destrieux · Regions · /);
  expect(words(lines)[1]).toBe('Left view');
});

test('SNAP-03: an axial section at +4 reads its plane and signed position', () => {
  const [, , section] = snapshotCaption('en', {
    subject: 'S',
    atlas: 'destrieux',
    surfaceColor: 'atlas',
    section: { plane: 'axial', offset: 4, tilt: 0, azimuth: 0 },
  });
  expect(section!.map((runs) => runs.map((run) => run.text).join(''))).toEqual([
    'Axial section',
    '+4.0 mm surface\u00a0RAS',
  ]);
});

test('SNAP-04: the reference with a held view names both, in bold, and no subject or labels', () => {
  const lines = snapshotCaption('en', { reference: 'HCP tract reference', view: 'left' });
  expect(words(lines)).toEqual(['HCP tract reference', 'Left view']);
  expect(lines[0]![0]![0]!.strong).toBe(true);
});

const FACTS = { subject: 'CDMD sub_013', atlas: 'hcp-mmp', detail: 'learning' } as const;

test('a Circuits map names the colours in place of the tissue beneath it', () => {
  for (const [circuitMap, en, fr] of [
    ['visual-field', 'Visual field map', 'Carte du champ visuel'],
    ['body-map', 'Body map', 'Carte du corps'],
    ['language-network', 'Language network', 'Réseau du langage'],
  ] as const) {
    const facts = { ...FACTS, surfaceColor: 'tissue', circuitMap } as const;
    expect(words(snapshotCaption('en', facts))[1]).toBe(`HCP-MMP · ${en} · Teaching set`);
    expect(words(snapshotCaption('fr', facts))[1]).toBe(`HCP-MMP · ${fr} · Ensemble pédagogique`);
  }
});

test('a painted map replaces the hidden colour in the caption, retaining a visible MRI', () => {
  const facts = { ...FACTS, surfaceColor: 'sulc', paintTitle: 'Language' } as const;
  expect(words(snapshotCaption('en', facts))[1]).toBe('HCP-MMP · Language · Teaching set');
  expect(
    words(snapshotCaption('fr', { ...facts, surfaceColor: 'mri', paintTitle: 'Langage' }))[1],
  ).toBe('HCP-MMP · IRM T1 · Langage · Ensemble pédagogique');
  const highlights = { title: 'Your highlights', details: ['Cuneus, right'] };
  expect(
    words(snapshotCaption('en', { ...facts, paintTitle: highlights.title, highlights })),
  ).toEqual(['CDMD sub_013', 'HCP-MMP · Teaching set', 'Your highlights · Cuneus, right']);
});

test('SNAP-05: every colouring has its words in English and French', () => {
  const table = {
    en: {
      tissue: 'Tissue',
      mri: 'T1 MRI',
      lobe: 'Lobes',
      atlas: 'Regions',
      'lobe-regions': 'Regions by lobe',
      network: 'Yeo 7 networks',
      'network-17': 'Yeo 17 networks',
      'cab-np': 'CAB-NP networks',
      functional: 'Functional divisions',
      territory: 'Arterial territories',
      striatal: 'Striatal networks',
      cerebellar: 'Cerebellar functions',
      thickness: 'Cortical thickness',
      sulc: 'Sulcal depth',
    },
    fr: {
      tissue: 'Tissu',
      mri: 'IRM T1',
      lobe: 'Lobes',
      atlas: 'Régions',
      'lobe-regions': 'Régions par lobe',
      network: 'Réseaux Yeo 7',
      'network-17': 'Réseaux Yeo 17',
      'cab-np': 'Réseaux CAB-NP',
      functional: 'Divisions fonctionnelles',
      territory: 'Territoires artériels',
      striatal: 'Réseaux striataux',
      cerebellar: 'Fonctions cérébelleuses',
      thickness: 'Épaisseur corticale',
      sulc: 'Profondeur sulcale',
    },
  } as const;
  const teaching = { en: 'Teaching set', fr: 'Ensemble pédagogique' };
  for (const lang of ['en', 'fr'] as const) {
    for (const surfaceColor of SURFACE_COLORS) {
      expect(
        words(snapshotCaption(lang, { ...FACTS, surfaceColor })),
        `${lang} ${surfaceColor}`,
      ).toEqual(['CDMD sub_013', `HCP-MMP · ${table[lang][surfaceColor]} · ${teaching[lang]}`]);
    }
  }
});

test('SNAP-05: every named view has its words in English and French', () => {
  const table = {
    en: {
      oblique: 'Oblique view',
      left: 'Left view',
      right: 'Right view',
      anterior: 'Anterior view',
      posterior: 'Posterior view',
      superior: 'Superior view',
      inferior: 'Inferior view',
    },
    fr: {
      oblique: 'Vue oblique',
      left: 'Vue gauche',
      right: 'Vue droite',
      anterior: 'Vue antérieure',
      posterior: 'Vue postérieure',
      superior: 'Vue supérieure',
      inferior: 'Vue inférieure',
    },
  } as const;
  for (const lang of ['en', 'fr'] as const) {
    for (const view of VIEW_NAMES) {
      expect(words(snapshotCaption(lang, { subject: 'X', view }))[1], `${lang} ${view}`).toBe(
        table[lang][view],
      );
    }
  }
});

test('SNAP-05: every plane has its words and signed position in English and French', () => {
  const planes = [
    [
      'sagittal',
      12.34,
      'Sagittal section · +12.3 mm surface\u00a0RAS',
      'Coupe sagittale · +12,3 mm, RAS\u00a0de\u00a0surface',
    ],
    [
      'coronal',
      -0.04,
      'Coronal section · 0.0 mm surface\u00a0RAS',
      'Coupe coronale · 0,0 mm, RAS\u00a0de\u00a0surface',
    ],
    [
      'axial',
      5,
      'Axial section · +5.0 mm surface\u00a0RAS',
      'Coupe axiale · +5,0 mm, RAS\u00a0de\u00a0surface',
    ],
    [
      'oblique',
      -7.5,
      'Oblique section · −7.5 mm surface\u00a0RAS · Tilt 30° · Azimuth −45°',
      'Coupe oblique · −7,5 mm, RAS\u00a0de\u00a0surface · Inclinaison 30° · Azimut −45°',
    ],
  ] as const;
  for (const [plane, offset, en, fr] of planes) {
    const section = { plane, offset, tilt: 30, azimuth: -45 };
    expect(words(snapshotCaption('en', { subject: 'X', section }))[1]).toBe(en);
    expect(words(snapshotCaption('fr', { subject: 'X', section }))[1]).toBe(fr);
  }
});

/** A fixed-seed generator, so the sweeps below repeat. */
function seeded(seed: number) {
  let state = seed;
  return (max: number) => ((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32) * max;
}

test('SNAP-06: packed lines keep the facts in order and exceed the room only with one fact', () => {
  const random = seeded(20261026);
  for (let i = 0; i < 300; i++) {
    const widths = Array.from(
      { length: 1 + Math.floor(random(6)) },
      () => Math.round(random(30)) * 10,
    );
    const separator = Math.round(random(3)) * 10;
    const room = Math.round(random(60)) * 10;
    const lines = packFacts(widths, separator, room);
    expect(lines.flat()).toEqual(widths.map((_, index) => index));
    for (const line of lines) {
      const used =
        line.reduce((sum, index) => sum + widths[index]!, 0) + separator * (line.length - 1);
      if (line.length > 1) expect(used).toBeLessThanOrEqual(room);
    }
  }
});

test('SNAP-07: a shortened run is a trimmed prefix plus an ellipsis that fits, or the ellipsis alone', () => {
  const measure = (text: string) =>
    [...text].reduce((sum, c) => sum + 5 + (c.charCodeAt(0) % 7), 0);
  const full = 'Destrieux · Tissue · Teaching set · Coupe coronale';
  const random = seeded(20261026);
  for (let i = 0; i < 300; i++) {
    const text = full.slice(0, random(full.length + 1));
    const width = random(300);
    const result = ellipsize(text, width, measure);
    if (result === text) {
      expect(measure(text)).toBeLessThanOrEqual(width);
    } else if (result === '…') {
      expect(text.length).toBeGreaterThan(0);
    } else {
      expect(result.endsWith('…')).toBe(true);
      const prefix = result.slice(0, -1);
      expect(text.startsWith(prefix)).toBe(true);
      expect(prefix).toBe(prefix.trimEnd());
      expect(measure(result)).toBeLessThanOrEqual(width);
    }
  }
});

test('SNAP-06: a fact that fills the room exactly stays on the line', () => {
  expect(packFacts([90, 70], 30, 190)).toEqual([[0, 1]]);
  expect(packFacts([90, 70], 30, 189)).toEqual([[0], [1]]);
});

/** A landmark label of one line whose box starts 4 px right of its dot and sits above it. */
function label(x: number, y: number): LabelMark {
  return {
    box: { x: x + 4, y: y - 20, width: 100, height: 24 },
    dot: { x, y, color: '#fff' },
    leader: null,
    leaderColor: '#aaa',
    lines: [{ text: 'Putamen', x: x + 8, y: y - 8, color: '#fff', font: '500 14px sans-serif' }],
  };
}

const meets = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) &&
  Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y);

test('a label clear of the image’s caption and scale bar stays where the stage drew it', () => {
  const clear = label(200, 200);
  const scaleBar = { x: 500, y: 560, width: 120, height: 16 };
  expect(settleLabels([clear], [scaleBar], { x: 0, y: 0, width: 640, height: 600 })).toEqual([
    clear,
  ]);
});

test('a label under the image’s scale bar is placed again round its dot, clear of it and of the other labels', () => {
  const scaleBar = { x: 500, y: 560, width: 120, height: 16 };
  const under = label(510, 580);
  const beside = label(300, 560);
  const [moved, kept] = settleLabels([under, beside], [scaleBar], {
    x: 0,
    y: 0,
    width: 640,
    height: 600,
  });
  expect(kept).toBe(beside);
  expect(moved!.dot).toEqual(under.dot);
  expect(meets(moved!.box, scaleBar)).toBe(false);
  expect(meets(moved!.box, beside.box)).toBe(false);
  // Its words move with its box, and a leader joins it to the dot where it stands off.
  const [dx, dy] = [moved!.box.x - under.box.x, moved!.box.y - under.box.y];
  expect(moved!.lines[0]).toMatchObject({ x: under.lines[0]!.x + dx, y: under.lines[0]!.y + dy });
  if (moved!.leader) {
    expect(moved!.leader.x).toBeGreaterThanOrEqual(moved!.box.x);
    expect(moved!.leader.x).toBeLessThanOrEqual(moved!.box.x + moved!.box.width);
  }
});

test('SNAP-22 the reader’s highlights take a line of their own, titled in bold, and none over the tract reference', () => {
  const highlights = {
    title: 'Your highlights',
    details: ['the reader’s own marks, not data', 'Precentral gyrus, left', 'Cuneus, right'],
  };
  const lines = snapshotCaption('en', {
    subject: 'S',
    atlas: 'destrieux',
    view: 'left',
    selection: 'Cuneus, right',
    highlights,
  });
  expect(words(lines).slice(-2)).toEqual([
    'Selected: Cuneus, right',
    'Your highlights · the reader’s own marks, not data · Precentral gyrus, left · Cuneus, right',
  ]);
  expect(lines.at(-1)![0]![0]!.strong).toBe(true);
  expect(lines.at(-1)![1]![0]!.strong).toBeUndefined();
  expect(words(snapshotCaption('en', { reference: 'HCP842 tracts', highlights }))).toEqual([
    'HCP842 tracts',
  ]);
});

const { regions } = readModel<Manifest>('cdmd/manifest.json');
const drawn = (changes: Partial<Parameters<typeof drawnFacts>[1]> = {}, colour?: SurfaceColor) =>
  drawnFacts(
    regions,
    {
      atlas: 'destrieux',
      detail: 'nextbrain',
      internalSystem: null,
      internalConstituents: new Set(),
      cutAtlas: 'nextbrain',
      cutActive: false,
      hemisphere: 'both',
      cortexVisible: true,
      cortexOpacity: 1,
      internalVisible: true,
      spinalCordVisible: false,
      surfaceColor: colour ?? 'atlas',
      hiddenRegions: new Set(),
      isolatedRegion: null,
      exploded: false,
      ...changes,
    },
    colour ?? 'atlas',
  );

test('SNAP-24 the caption names the atlas only while cortex is drawn, cut or not, and the level only while a structure is', () => {
  expect(drawn()).toEqual({
    atlas: 'destrieux',
    detail: 'nextbrain',
    surfaceColor: 'atlas',
    exploded: false,
    removed: 0,
    cord: false,
  });
  for (const hidden of [{ cortexVisible: false }, { cortexOpacity: 0 }]) {
    for (const cut of [{}, { cutActive: true }]) {
      expect(drawn({ ...hidden, ...cut }).atlas, JSON.stringify({ ...hidden, ...cut })).toBeNull();
      expect(drawn({ ...hidden, ...cut }).detail).toBe('nextbrain');
    }
  }
  expect(drawn({ internalVisible: false })).toMatchObject({ atlas: 'destrieux', detail: null });
  const thalamus = regions.find(({ id }) => id === 'aseg:left:10')!.id;
  expect(drawn({ detail: 'aseg', isolatedRegion: thalamus })).toMatchObject({
    atlas: null,
    detail: 'aseg',
  });
  expect(drawn({ isolatedRegion: 'destrieux:left:14' })).toMatchObject({
    atlas: 'destrieux',
    detail: null,
  });
});

test('SNAP-25 a colouring of the cortex alone is not named while the cortex is hidden: the structures show tissue', () => {
  const hidden = { cortexVisible: false };
  for (const colour of ['network', 'network-17', 'cab-np', 'lobe', 'thickness', 'sulc'] as const) {
    expect(drawn(hidden, colour).surfaceColor, colour).toBe('tissue');
    expect(drawn({}, colour).surfaceColor, colour).toBe(colour);
  }
  // A cut draws the striatum's networks beside Yeo's 7.
  expect(drawn({ ...hidden, cutActive: true }, 'network').surfaceColor).toBe('network');
  expect(drawn({ ...hidden, cutActive: true }, 'network-17').surfaceColor).toBe('tissue');
  // Each of these colours a structure or a cut through one.
  for (const colour of [
    'atlas',
    'lobe-regions',
    'mri',
    'tissue',
    'territory',
    'striatal',
    'cerebellar',
  ] as const) {
    expect(drawn(hidden, colour).surfaceColor, colour).toBe(colour);
  }
});

test('SNAP-26 the facts count the regions the reader has hidden that the view would draw, and say when the cord is drawn', () => {
  const hiddenRegions = new Set(['destrieux:left:14', 'destrieux:left:15', 'hcp-mmp:left:1']);
  expect(drawn({ hiddenRegions }).removed).toBe(2);
  expect(drawn({ hiddenRegions, cortexVisible: false }).removed).toBe(0);
  expect(drawn({ hiddenRegions, isolatedRegion: 'destrieux:left:13' }).removed).toBe(0);
  expect(drawn({ spinalCordVisible: true }).cord).toBe(true);
  expect(drawn({ spinalCordVisible: true, internalVisible: false }).cord).toBe(false);
  expect(drawn({ exploded: true }).exploded).toBe(true);
});

test('SNAP-27 the view or section line says what changes the picture: exploded, parts hidden, the template cord', () => {
  const facts = { ...FACTS, exploded: true, removed: 3, cord: true };
  const line = (lang: 'en' | 'fr', more: object) =>
    words(snapshotCaption(lang, { ...facts, ...more })).at(-1);
  expect(line('en', { view: 'left' })).toBe(
    'Left view · Exploded view · 3 parts hidden · Spinal cord: PAM50 template',
  );
  expect(line('fr', { view: 'left' })).toBe(
    'Vue gauche · Vue éclatée · 3 parties masquées · Moelle épinière\u202f: gabarit PAM50',
  );
  const section = { plane: 'axial', offset: 4, tilt: 0, azimuth: 0 } as const;
  expect(line('en', { section, exploded: false, cord: false, removed: 1 })).toBe(
    'Axial section · +4.0\u202fmm surface\u00a0RAS · 1 part hidden',
  );
  expect(line('en', { view: null })).toBe(
    'Exploded view · 3 parts hidden · Spinal cord: PAM50 template',
  );
  expect(words(snapshotCaption('en', { ...facts, view: 'left', reference: 'Tracts' }))).toEqual([
    'Tracts',
    'Left view',
  ]);
});
