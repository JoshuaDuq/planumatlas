import assert from 'node:assert/strict';
import { test } from 'vitest';
import { AssetError } from '../assets/published-assets.ts';
import { diffusionError } from '../i18n/diffusion.ts';
import { isIndependentTractReference } from './presentation.ts';
import { DiffusionInputError, diffusionErrorCode, TractLoadError } from './validation.ts';

test('a diffusion failure is worded from its code, in both languages, never from its English message', () => {
  const failures: [Error, string][] = [
    [
      new AssetError('asset-fetch', 'Asset request failed: HTTP 503', { status: 503 }),
      'asset-fetch',
    ],
    [new AssetError('asset-updated', 'Published file changed'), 'asset-updated'],
    [
      new DiffusionInputError('units', 'The NIfTI spatial units must explicitly be millimeters.'),
      'invalid-data',
    ],
    [new RangeError('Brain opacity must be between 0 and 1.'), 'failed'],
  ];
  for (const [error, code] of failures) {
    assert.equal(diffusionErrorCode(error), code);
    for (const lang of ['en', 'fr']) {
      const text = diffusionError(lang, diffusionErrorCode(error));
      assert.ok(text && !text.includes(error.message), `${lang} ${code}`);
    }
  }
  assert.notEqual(
    diffusionError('en', diffusionErrorCode(failures[0][0])),
    diffusionError('fr', diffusionErrorCode(failures[0][0])),
  );
});

test('only a tract exploration of another subject than the anatomy’s is independent', () => {
  assert.equal(isIndependentTractReference({ explorer: 'anatomy' }), false);
  assert.equal(
    isIndependentTractReference({
      explorer: 'diffusion',
      anatomy: 'cdmd',
      referenceAnatomy: 'cdmd',
    }),
    false,
  );
  assert.equal(
    isIndependentTractReference({
      explorer: 'diffusion',
      anatomy: 'aomic',
      referenceAnatomy: 'cdmd',
    }),
    true,
  );
  assert.throws(
    () => isIndependentTractReference({ explorer: 'diffusion', anatomy: 'cdmd' }),
    /identify the anatomy/,
  );
});

test('CAT-63 · a tracts failure is shown by one of four codes', () => {
  const withCode = (code: unknown) => ({ code });
  const cases: [unknown, string][] = [
    [withCode('asset-fetch'), 'asset-fetch'],
    [Object.assign(new Error('x'), { code: 'asset-fetch' }), 'asset-fetch'],
    [withCode('asset-updated'), 'asset-updated'],
    [new AssetError('asset-updated', 'x'), 'asset-updated'],
    [new DiffusionInputError('empty', 'x'), 'invalid-data'],
    [new RangeError('x'), 'failed'],
    [new Error('x'), 'failed'],
    [null, 'failed'],
    [undefined, 'failed'],
    ['asset-fetch', 'failed'],
    ...['empty', 'other', 3, null, undefined].map((code): [unknown, string] => [
      withCode(code),
      'failed',
    ]),
  ];
  for (const [error, expected] of cases) assert.equal(diffusionErrorCode(error), expected);
});

test('CAT-74 · bundles that failed together are explained by an updated site first, else by the first failure', () => {
  const coded = (code: string) => Object.assign(new Error(code), { code });
  const failures = (...errors: Error[]) =>
    new TractLoadError(errors.map((error, at) => ({ id: `bundle-${at}`, error })));
  const mixed = failures(coded('asset-fetch'), coded('asset-updated'));
  assert.deepEqual(mixed.ids, ['bundle-0', 'bundle-1']);
  assert.equal(mixed.code, 'asset-updated');
  assert.equal(diffusionErrorCode(mixed), 'asset-updated');
  const unreadable = new DiffusionInputError('empty', 'no data');
  assert.equal(diffusionErrorCode(failures(unreadable, coded('asset-fetch'))), 'invalid-data');
});

test('CAT-64 · an explorer other than diffusion is never an independent reference, whatever the subjects', () => {
  for (const explorer of ['anatomy', 'functions', 'deficits', 'circuits'] as const) {
    for (const anatomy of ['cdmd', 'aomic', '', null, undefined]) {
      assert.equal(
        isIndependentTractReference({ explorer, anatomy, referenceAnatomy: 'cdmd' }),
        false,
      );
    }
  }
});

test('CAT-64 · tract exploration with the anatomy or the reference missing or empty fails', () => {
  for (const missing of ['', null, undefined]) {
    for (const state of [
      { explorer: 'diffusion' as const, anatomy: missing, referenceAnatomy: 'cdmd' },
      { explorer: 'diffusion' as const, anatomy: 'cdmd', referenceAnatomy: missing },
    ]) {
      assert.throws(() => isIndependentTractReference(state), {
        message: 'Tract exploration must identify the anatomy and reference subject.',
      });
    }
  }
});
