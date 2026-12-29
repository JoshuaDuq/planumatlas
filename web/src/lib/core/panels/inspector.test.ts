import assert from 'node:assert/strict';
import { test } from 'vitest';
import { namesValue, sourceLabel } from './inspector.ts';

test('a source label names its atlas and keeps the ids apart, in the code voice', () => {
  assert.deepEqual(sourceLabel({ atlas: 'destrieux', source_label_id: 16 }, 'en'), {
    atlas: 'Destrieux',
    ids: '16',
    stacked: false,
  });
  assert.deepEqual(
    sourceLabel(
      { atlas: 'learning', source_atlas: 'nextbrain', source_label_ids: [161, 10161] },
      'en',
    ),
    { atlas: 'NextBrain', ids: '161, 10161', stacked: false },
  );
});

test('a list longer than two ids, or a reference without one, takes the line under its label', () => {
  assert.equal(
    sourceLabel({ atlas: 'learning', source_atlas: 'nextbrain', source_label_ids: [1, 2, 3] }, 'en')
      .stacked,
    true,
  );
  const reference = sourceLabel({ atlas: 'pam50' }, 'fr');
  assert.equal(reference.ids, null);
  assert.equal(reference.stacked, true);
});

test('past eight ids the row counts them and keeps the complete list', () => {
  const ids = Array.from({ length: 52 }, (_, index) => index + 100);
  const label = sourceLabel(
    { atlas: 'learning', source_atlas: 'nextbrain', source_label_ids: ids },
    'fr',
  );
  assert.equal(label.atlas, 'NextBrain · 52 étiquettes');
  assert.equal(label.ids, null);
  assert.equal(label.all, ids.join(', '));
});

test('PANEL-18 eight ids are listed, nine are counted and the full list is kept', () => {
  const label = (count: number) =>
    sourceLabel(
      {
        atlas: 'learning',
        source_atlas: 'nextbrain',
        source_label_ids: Array.from({ length: count }, (_, index) => index + 1),
      },
      'en',
    );
  assert.deepEqual(label(8), { atlas: 'NextBrain', ids: '1, 2, 3, 4, 5, 6, 7, 8', stacked: true });
  assert.deepEqual(label(9), {
    atlas: 'NextBrain · 9 labels',
    ids: null,
    stacked: false,
    all: '1, 2, 3, 4, 5, 6, 7, 8, 9',
  });
});

test('INSP-61 a closed section names its first two, then counts them only where it lists more', () => {
  assert.equal(
    namesValue(['Motor functions', 'Language', 'Touch']),
    'Motor functions, Language\u00a0·\u00a03',
  );
  assert.equal(namesValue(['Motor functions', 'Language']), 'Motor functions, Language');
  assert.equal(namesValue(['Language']), 'Language');
  assert.equal(namesValue([]), null);
  assert.equal(namesValue(['Artery, frontal', 'Basilar'], '; '), 'Artery, frontal; Basilar');
});
