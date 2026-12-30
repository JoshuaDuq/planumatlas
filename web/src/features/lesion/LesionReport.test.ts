import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import mni152 from '../../../../public/models/mni152/manifest.json' with { type: 'json' };
import { loadTemplateCopy } from '../../lib/core/i18n/index.ts';
import { sharePercent } from '../../lib/core/lesion/report.ts';
import type { LesionStore } from '../../lib/state/lesion.svelte.ts';
import type { CoordinateSpaces } from '../../lib/types/index.ts';
import LesionReport from './LesionReport.svelte';

// MNI152, a 3 mm sphere at surface RAS (−20, −41, −48).
function report(lang: 'en' | 'fr', spaces?: CoordinateSpaces) {
  const lesion = {
    sphere: { centre: [-20, -41, -48], radius: 3 },
    measured: {
      status: 'ready',
      measurement: {
        volume: 123,
        tissue: { white: 105, cerebellar: 18, cortex: 0, deep: 0, fluid: 0, outside: 0 },
        regions: new Map([
          ['aseg:left:7', { inside: 105, whole: 15660 }],
          ['aseg:left:8', { inside: 18, whole: 52793 }],
        ]),
        tissueOf: new Map([
          ['aseg:left:7', 'white'],
          ['aseg:left:8', 'cerebellar'],
        ]),
      },
    },
    selectedTract: null,
    bundles: [],
    counted: { status: 'idle' },
    profile: [],
    findings: { shown: [], slight: [] },
    unreachable: { count: 154, total: 478 },
  } as unknown as LesionStore;
  return render(LesionReport, {
    props: {
      lesion,
      spaces,
      lang,
      deficitsFirst: false,
      atlases: [{ id: 'destrieux', name: 'Destrieux' }],
      label: (id: string) => {
        if (id === 'aseg:left:7')
          return lang === 'fr' ? 'Substance blanche cérébelleuse' : 'Cerebellar white matter';
        return lang === 'fr' ? 'Cortex cérébelleux' : 'Cerebellar cortex';
      },
      mostlyCsf: () => false,
      bundleName: String,
      functionName: String,
      groupName: String,
      deficitName: String,
      prose: { state: { status: 'loading' }, load: async () => {} },
      mode: 'lesion',
      onMode() {},
      onFunction() {},
      onDeficit() {},
      onFinding() {},
    },
  })
    .body.replace(/<[^>]*>/g, '')
    .replaceAll('&lt;', '<');
}

test('the centre is in MNI millimetres on the template, in surface RAS on a person', async () => {
  await loadTemplateCopy('mni152');
  const spaces = mni152.coordinate_spaces as unknown as CoordinateSpaces;
  expect(report('en')).toMatch(/Centre −20\.0, −41\.0, −48\.0.mm.* surface\u00a0RAS/s);
  expect(report('en', spaces)).toMatch(/Centre −21\.7, −63\.1, −34\.8.mm.* MNI/s);
  // The radius and the volume above it stay at the drawn size, and a person's need no such line.
  expect(report('en', spaces)).toContain(
    'Radius and volume are at the drawn size, 0.9 and 0.73 of the template’s own.',
  );
  expect(report('fr', spaces)).toContain('soit 0,9 et 0,73 de ceux du gabarit.');
  expect(report('en')).not.toContain('drawn size');
});

test('a lesion row names the side of the measured structure', () => {
  expect(report('en')).toContain('Cerebellar cortex · left 18\u202fmm³');
  expect(report('fr')).toContain('Cortex cérébelleux · gauche 18\u202fmm³');
});

test('a positive tissue volume below one tenth of a cm³ is not displayed as zero', () => {
  expect(report('en')).toContain('Cerebellar cortex <0.1');
  expect(report('fr')).toContain('Cortex cérébelleux <0,1');
});

test('the findings no placement can reach are counted', () => {
  expect(report('en')).toMatch(/154 of 478 findings cannot appear here: .*cerebellar lobules/);
  expect(report('fr')).toMatch(
    /154 constats sur 478 ne peuvent pas apparaître ici.*lobules du cervelet/,
  );
});

test('a small positive regional share remains distinct from zero', () => {
  expect(sharePercent(18 / 52793, 'en')).toBe('<0.1%');
  expect(sharePercent(18 / 52793, 'fr')).toBe('<0,1\u202f%');
  expect(sharePercent(0, 'en')).toBe('0%');
  expect(sharePercent(0.001, 'en')).toBe('0.1%');
  expect(sharePercent(0.25, 'fr')).toBe('25\u202f%');
});
