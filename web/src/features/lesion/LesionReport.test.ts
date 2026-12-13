import { render } from 'svelte/server';
import { expect, test } from 'vitest';
import { sharePercent } from '../../lib/core/lesion/report.ts';
import type { LesionStore } from '../../lib/state/lesion.svelte.ts';
import LesionReport from './LesionReport.svelte';

// MNI152, a 3 mm sphere at surface RAS (−20, −41, −48).
function report(lang: 'en' | 'fr') {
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
      },
    },
    selectedTract: null,
    bundles: [],
    counted: { status: 'idle' },
    profile: [],
    findings: { shown: [], slight: [] },
  } as unknown as LesionStore;
  return render(LesionReport, {
    props: {
      lesion,
      lang,
      deficitsFirst: false,
      atlases: [{ id: 'destrieux', name: 'Destrieux' }],
      label: (id: string) => {
        if (id === 'aseg:left:7')
          return lang === 'fr' ? 'Substance blanche cérébelleuse' : 'Cerebellar white matter';
        return lang === 'fr' ? 'Cortex cérébelleux' : 'Cerebellar cortex';
      },
      bundleName: String,
      functionName: String,
      groupName: String,
      deficitName: String,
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

test('a lesion row names the side of the measured structure', () => {
  expect(report('en')).toContain('Cerebellar cortex · left 18\u202fmm³');
  expect(report('fr')).toContain('Cortex cérébelleux · gauche 18\u202fmm³');
});

test('a positive tissue volume below one tenth of a cm³ is not displayed as zero', () => {
  expect(report('en')).toContain('Cerebellar cortex <0.1');
  expect(report('fr')).toContain('Cortex cérébelleux <0,1');
});

test('a small positive regional share remains distinct from zero', () => {
  expect(sharePercent(18 / 52793, 'en')).toBe('<0.1%');
  expect(sharePercent(18 / 52793, 'fr')).toBe('<0,1\u202f%');
  expect(sharePercent(0, 'en')).toBe('0%');
  expect(sharePercent(0.001, 'en')).toBe('0.1%');
  expect(sharePercent(0.25, 'fr')).toBe('25\u202f%');
});
