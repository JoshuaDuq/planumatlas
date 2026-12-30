import assert from 'node:assert/strict';
import { MODELS } from '@brainchop/core/mindsnap';
import { test } from 'vitest';
import { readRepoJson } from '../../../../test/repo.ts';
import type { Region } from '../../types/index.ts';
import {
  ASEG_LABELS,
  DESIKAN_LABELS,
  LESION_CODES,
  MINDSNAP_CODES,
  asegLabel,
  describeRegion,
  isLesion,
  regionId,
  unknownRegion,
} from './mindsnap.ts';

const { colormap } = MODELS.mindsnap;
const regions = readRepoJson<{ regions: Region[] }>('public/models/cdmd/manifest.json').regions;
const byId = new Map(regions.map((r) => [r.id, r]));
const asegNames = readRepoJson<{ labels: Record<string, { name: string; color: number[] }> }>(
  'public/models/cdmd/volumes.json',
).labels;
const cortexLabels = readRepoJson<{
  atlases: { desikan: { labels: { region_id: string | null; name: string; color: number[] }[] } };
}>('public/models/cdmd/tissue-labels.json').atlases.desikan.labels;
const plain = (name: string) => name.replace('*', '').replace('-Proper', '');
const FIELDS = ['id', 'label', 'source_name', 'atlas', 'hemisphere', 'source_label_id', 'kind'];
const pick = (region: Region) =>
  Object.fromEntries(FIELDS.map((field) => [field, region[field as keyof Region]]));

test('every mindsnap class is described as CDMD describes the region of the same FreeSurfer name', () => {
  assert.equal(MINDSNAP_CODES.length, colormap.labels.length);
  const undrawn: string[] = [];
  MINDSNAP_CODES.forEach((code, cls) => {
    if (cls === 0) return;
    const name = colormap.labels[cls]!;
    const id = regionId(code);
    if (!id) return void undrawn.push(name);
    const region = byId.get(id);
    assert.ok(region, `${name} → ${id}`);
    assert.deepEqual(pick(describeRegion(code)), pick(region));
    assert.equal(plain(name).replace(/^ctx-[lr]h-/, ''), plain(region.source_name!));
  });
  assert.deepEqual(undrawn, ['Left-Cerebral-White-Matter', 'Right-Cerebral-White-Matter', 'CSF']);
  for (const side of ['left', 'right'] as const) {
    assert.deepEqual(pick(unknownRegion(side)), pick(byId.get(`desikan:${side}:-1`)!));
  }
});

test('mindsnap covers every aseg structure and Desikan parcel CDMD draws', () => {
  const covered = new Set(MINDSNAP_CODES.map(regionId));
  const drawn = regions.filter(
    (r) => r.atlas === 'aseg' || (r.atlas === 'desikan' && r.source_label_id! > 0),
  );
  assert.equal(drawn.length, 32 + 68);
  for (const r of drawn) assert.ok(covered.has(r.id), r.id);
});

test('label names and colours are CDMD’s', () => {
  for (const [code, { name, color }] of ASEG_LABELS) {
    assert.deepEqual({ name, color }, asegNames[code]);
    // brainchop colours aseg as FreeSurferColorLUT does.
    const cls = MINDSNAP_CODES.indexOf(code);
    assert.deepEqual(color, [colormap.R[cls], colormap.G[cls], colormap.B[cls]]);
  }
  // The parcels take aparc's colour table, which colours the temporal pole unlike the LUT brainchop uses.
  for (const [index, { name, color }] of DESIKAN_LABELS) {
    for (const side of ['left', 'right']) {
      const label = cortexLabels.find((l) => l.region_id === `desikan:${side}:${index}`)!;
      assert.deepEqual({ name, color }, { name: label.name, color: label.color });
    }
  }
});

test('a lesion takes FreeSurferColorLUT’s code of its side, a structure of its own that mindsnap never labels', () => {
  assert.deepEqual(LESION_CODES, { left: 25, right: 57 });
  assert.deepEqual(
    [...MINDSNAP_CODES, 25, 57].filter((code) => isLesion(code)),
    [25, 57],
  );
  for (const [code, side, name] of [
    [25, 'left', 'Left-Lesion'],
    [57, 'right', 'Right-Lesion'],
  ] as const) {
    assert.deepEqual(describeRegion(code), {
      id: `aseg:${side}:${code}`,
      label: name.replace('-', ' '),
      source_name: name,
      atlas: 'aseg',
      hemisphere: side,
      source_label_id: code,
      kind: 'structure',
    });
    assert.equal(asegLabel(code)!.name, name);
    // Told apart by its colour from every tissue and parcel drawn beside it.
    for (const { name: other, color } of [...ASEG_LABELS.values(), ...DESIKAN_LABELS.values()])
      assert.notDeepEqual(asegLabel(code)!.color, color, other);
  }
  assert.equal(asegLabel(17), ASEG_LABELS.get(17));
  assert.equal(asegLabel(1028), undefined);
});
