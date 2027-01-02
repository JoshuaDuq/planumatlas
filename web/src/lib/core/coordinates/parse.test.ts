import assert from 'node:assert/strict';
import { test } from 'vitest';
import { formatRas } from '../format.ts';
import { framed } from '../i18n/index.ts';
import { isSurfaceRas, parseCoordinate } from './parse.ts';

test('reads a coordinate however a paper or its table prints it', () => {
  for (const text of [
    '-42, 22, 6',
    '-42 22 6',
    '(-42 22 6)',
    '[-42;22;6]',
    '-42\t22\t6',
    '−42, 22, 6',
    '  ( −42 ,22 , 6 ) ',
    '{-42, +22, 6.}',
  ]) {
    assert.deepEqual(parseCoordinate(text), [-42, 22, 6], text);
  }
  assert.deepEqual(parseCoordinate('-41.5, .25, -6.75'), [-41.5, 0.25, -6.75]);
});

test('reads the French report: decimal commas between semicolons, and a trailing mm', () => {
  assert.deepEqual(parseCoordinate('−42,5 ; 22,5 ; 6,5'), [-42.5, 22.5, 6.5]);
  assert.deepEqual(parseCoordinate('(-42,5;22;6,5) mm'), [-42.5, 22, 6.5]);
  assert.deepEqual(parseCoordinate('-42, 22, 6 mm'), [-42, 22, 6]);
  assert.deepEqual(parseCoordinate('-42, 22, 6mm'), [-42, 22, 6]);
});

test('reads a table row that ends in a semicolon', () => {
  assert.deepEqual(parseCoordinate('−42,5; 22; 6,5;'), [-42.5, 22, 6.5]);
  assert.deepEqual(parseCoordinate('-42 22 6;'), [-42, 22, 6]);
  for (const text of ['-42; 22; 6;;', '-42; 22; 6; 1;', ';']) {
    assert.equal(parseCoordinate(text), null, text);
  }
});

test('a decimal comma cannot supply a missing axis in a semicolon-separated coordinate', () => {
  for (const text of [
    '−42,5 ; ; 6 mm',
    '; 22,5 ; 6',
    '−42 ; 22,5 ;',
    '−42,5 ; 22',
    '-42 ; 22,5',
    '(−42,5 ; 22) mm',
  ]) {
    assert.equal(parseCoordinate(text), null, text);
  }
});

test('refuses anything but exactly three finite numbers', () => {
  for (const text of [
    '',
    '   ',
    '-42, 22',
    '-42, 22, 6, 1',
    '-42,5, 22, 6',
    'x -42 22 6',
    '-42, 22, six',
    '-42, 22, Infinity',
    '-42, 22, NaN',
    '-42, 22, 0x10',
    '-42, 22, 1e3',
    '--42, 22, 6',
    '-, 22, 6',
    '-42,5 ; 22,5',
    '-42,5 ; 22,5 ; 6,5 ; 1',
    '-42,5,1 ; 22 ; 6',
    '-42, 22, 6 cm',
  ]) {
    assert.equal(parseCoordinate(text), null, text);
  }
});

test('a position copied from this brain names surface RAS and is not read as a coordinate', () => {
  for (const [lang, position] of [
    ['en', [-45.2, 22.1, 6]],
    ['fr', [-45.2, 22.1, 6]],
  ] as const) {
    const copied = framed(formatRas(position, lang), lang, false);
    assert.equal(isSurfaceRas(copied), true, copied);
    assert.equal(parseCoordinate(copied), null, copied);
    assert.equal(isSurfaceRas(formatRas(position, lang)), false);
  }
  assert.equal(isSurfaceRas('surface RAS'), false);
});
