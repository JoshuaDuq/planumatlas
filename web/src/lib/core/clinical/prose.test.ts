import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { readRepoYaml } from '../../../../test/repo.ts';
import { splitClinicalData, validateClinicalProse } from './prose.ts';
import type { AuthoredClinicalData } from './types.ts';

const authored = readRepoYaml<AuthoredClinicalData>('data/neuropsychology.yaml');
const split = () => structuredClone(splitClinicalData(authored));

describe('CAT-44 · the clinical records in two parts', () => {
  test('the index and the prose put back together are the authored records', () => {
    const { index, prose } = split();
    assert.ok(index.associations.length && index.references.length);
    assert.deepEqual(
      {
        ...index,
        associations: index.associations.map((a) => ({ ...a, ...prose.associations[a.id] })),
        references: index.references.map((r) => ({ ...r, ...prose.references[r.id] })),
      },
      authored,
    );
  });

  test('no text is left behind in the index', () => {
    const { index } = split();
    for (const record of index.associations)
      for (const field of ['finding', 'limitation', 'mapping_note'])
        assert.ok(!(field in record), `${record.id}: ${field}`);
    for (const record of index.references)
      for (const field of ['title', 'authors', 'journal', 'population', 'corrections'])
        assert.ok(!(field in record), `${record.id}: ${field}`);
  });

  test('the prose of another version of the records is refused', () => {
    const { index, prose } = split();
    assert.doesNotThrow(() => validateClinicalProse(prose, index));
    for (const kind of ['associations', 'references'] as const) {
      const { id } = index[kind][0]!;
      const { [id]: _, ...rest } = prose[kind];
      assert.throws(() => validateClinicalProse({ ...prose, [kind]: rest }, index), {
        message: `Invalid clinical catalog: ${id}: no text`,
      });
      const added = { ...prose[kind], renamed: prose[kind][id] };
      assert.throws(() => validateClinicalProse({ ...prose, [kind]: added } as never, index), {
        message: `Invalid clinical catalog: text of unknown ${kind}: renamed`,
      });
    }
  });
});
