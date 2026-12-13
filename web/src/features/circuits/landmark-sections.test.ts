import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readRepoYaml } from '../../../test/repo.ts';
import type { Manifest, MprPlane, PlaneFrame, Vec3 } from '../../lib/types/index.ts';
import { createCircuitCatalog, type CircuitData } from '../../lib/core/learning/catalog.ts';
import { readModel } from '../../lib/core/catalog/test-support.ts';
import { ownTractIds } from '../../lib/core/diffusion/catalogs.ts';
import { createEngineSections } from '../../lib/engine/adapters.ts';
import type { BrainSections } from '../../lib/engine/slices/sections.ts';
import { Volume } from '../../lib/engine/slices/volume.ts';
import {
  landmarks,
  plate,
  reading,
  markAt,
  moveMark,
  results,
  views,
  type Plate,
} from './landmark-sections.ts';

const records = readRepoYaml<CircuitData>('data/circuits.yaml');
const published = ['cdmd', 'mni152'].map((id) => {
  const m = readModel<Manifest>(id + '/manifest.json');
  const tours = createCircuitCatalog(
    records,
    m,
    records.circuits.map((c) => c.deficit),
    ownTractIds(id),
    id === 'cdmd',
  );
  const volumes = readModel<{
    display: { field_of_view_mm: number };
    mri: { shape: number[]; voxel_to_surface_ras_mm: number[][] };
  }>(id + '/' + m.volumes!.file);
  return { m, tours, volumes };
});
const { m, tours } = published[0]!;
const base = landmarks(tours.get('vision'), m, 256);
function engine(plane: MprPlane = 'axial', reverse = false, volumes: unknown = null) {
  const sections = {
    volumes,
    state: { mode: plane, reverse, crosshair: [14, 27, -12], overlay: true },
  };
  return createEngineSections(
    sections as unknown as BrainSections,
    async () => {},
    () => {},
  );
}
function close(a: number, b: number) {
  assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b);
}

test('all bundled brain landmarks fit the actual T1 grids, retaining tour indices and excluding PAM50', () => {
  for (const { m, tours, volumes } of published) {
    assert.deepEqual(volumes.mri.shape, [256, 256, 256]);
    assert.deepEqual(volumes.mri.voxel_to_surface_ras_mm, [
      [-1, 0, 0, 128],
      [0, 0, 1, -128],
      [0, -1, 0, 128],
      [0, 0, 0, 1],
    ]);
    assert.equal(tours.all.length, m.anatomy.id === 'cdmd' ? 43 : 39);
    let omitted = 0;
    for (const circuit of tours.all) {
      const series = landmarks(circuit, m, volumes.display.field_of_view_mm);
      omitted += series.omitted;
      assert.deepEqual(
        series.items.map((x) => x.index),
        circuit.steps
          .map((_, i) => i)
          .filter((i) => !circuit.steps[i]!.region.startsWith('pam50:')),
      );
      for (const item of series.items) {
        assert.equal(item.step, circuit.steps[item.index]);
        assert.deepEqual(item.point, item.region.anchor_ras_mm);
        const [r, a, s] = item.point;
        assert.ok([128 - r, 128 - s, 128 + a].every((i) => i >= 0 && i <= 255));
      }
    }
    assert.equal(omitted, m.anatomy.id === 'cdmd' ? 5 : 0);
  }
});
test('the tour and alternate planes retain the same landmark and reverse consistently with linked MRI', () => {
  for (const item of base.items)
    for (const view of views)
      for (const reverse of [false, true]) {
        const expected = view === 'tour' ? item.step.plane : view;
        const sections = engine(expected, reverse);
        const p = plate(item, view, false, base.field, sections.mprFrame);
        assert.equal(p.plane, expected);
        assert.equal(p.width, 256);
        const [r, a, s] = item.point;
        const [horizontal, vertical] =
          expected === 'axial' ? [r, a] : expected === 'sagittal' ? [a, s] : [-r, s];
        close(p.marker[0], 0.5 + (horizontal * (reverse ? -1 : 1)) / 256);
        close(p.marker[1], 0.5 - vertical / 256);
        assert.equal(reading(p, p.marker)!.distance, 0);
        assert.deepEqual(sections.state.crosshair, [14, 27, -12]);
      }
});
test('detail halves the field and moves the in-plane centre to the same point', () => {
  const item = base.items[0]!;
  const p = plate(item, 'coronal', true, base.field, engine().mprFrame);
  assert.equal(p.width, 128);
  assert.deepEqual(p.marker, [0.5, 0.5]);
  assert.deepEqual(p.frame.center, item.point);
  assert.deepEqual(reading(p, [0.5, 0.5])!.point, item.point);
});
test('keyboard steps are physical millimetres, stay inside the field and ignore other keys', () => {
  const mid: [number, number] = [0.5, 0.5];
  assert.deepEqual(moveMark(undefined, 'ArrowDown', false, 256), [0.5, 0.5 + 1 / 256]);
  assert.deepEqual(moveMark(mid, 'ArrowUp', true, 256), [0.5, 0.5 - 5 / 256]);
  assert.deepEqual(moveMark(mid, 'ArrowRight', false, 128), [0.5 + 1 / 128, 0.5]);
  assert.deepEqual(moveMark([0, 0.8], 'ArrowLeft', true, 256), [0, 0.8]);
  assert.equal(moveMark(mid, 'Tab', true, 256), null);
  assert.deepEqual(markAt(1.2, -0.2), [1, 0]);
  assert.throws(() => markAt(NaN, 0));
});
test('feedback measures the in-plane error on the original scale and leaves skipped markers unscored', () => {
  const panels = base.items.map((item) => plate(item, 'coronal', false, 256, engine().mprFrame));
  const [a, b] = panels as [Plate, Plate, ...Plate[]];
  assert.deepEqual(results(panels, {}), { placed: 0, mean: null });
  const off = markAt(a.marker[0] + 3 / 256, a.marker[1] + 4 / 256);
  const mark = reading(a, off)!;
  close(mark.distance, 5);
  close(mark.point[0], a.point[0] - 3);
  close(mark.point[1], a.point[1]);
  close(mark.point[2], a.point[2] - 4);
  const score = results(panels, { [a.step.id]: off, [b.step.id]: b.marker });
  assert.equal(score.placed, 2);
  close(score.mean!, 2.5);
});
test('reject unknown sources and anchors beyond the scan and use the appropriate primary records', () => {
  const route = tours.get('vision'),
    r = base.items[0]!.region;
  for (const patch of [
    { source_atlas: 'unknown' },
    { anchor_ras_mm: [0, 129, 0] as [number, number, number] },
    { source_name: 'incorrect' },
  ]) {
    assert.throws(
      () =>
        landmarks(
          route,
          { ...m, regions: m.regions.map((x) => (x.id === r.id ? { ...x, ...patch } : x)) },
          256,
        ),
      /Unsupported/,
    );
  }
  assert.equal(base.hcp, true);
  assert.ok(base.urls.includes('https://doi.org/10.1038/nature18933'));
  assert.ok(base.urls.includes('https://doi.org/10.1038/s41586-025-09708-2'));
  assert.ok(
    landmarks(tours.get('cerebellar'), m, 256).urls.includes(
      'https://doi.org/10.1016/j.neuroimage.2022.119703',
    ),
  );
});
test('T1 preview uses the published window at pixel centres without the active overlay or selection', () => {
  const meta = {
    shape: [4, 4, 4],
    order: 'F',
    voxel_to_surface_ras_mm: [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ],
  };
  const data = new Uint8Array(64);
  for (let i = 0; i < 64; i++) data[i] = i;
  const labels = new Uint16Array(64).fill(1);
  labels[19] = 0; // A T1 voxel without an aseg label must stay visible.
  const mri = new Volume(meta, data),
    segmentation = new Volume(meta, labels);
  const volumes = {
    mri,
    segmentation,
    metadata: {
      display: { window_center: 127.5, window_width: 255 },
      labels: { 1: { color: [255, 0, 0] } },
    },
    selection: { volume: segmentation, codes: new Set([1]), colour: [0, 255, 0] },
  };
  const e = engine('axial', false, volumes);
  const center: Vec3 = [1.5, 1.5, 1];
  const frame: PlaneFrame = { ...e.mprFrame('axial'), center };
  const pixels = e.t1Preview(frame, 4, 4);
  assert.equal(pixels.length, 4 * 4 * 4);
  assert.deepEqual(Array.from(pixels.slice(0, 4)), [28, 28, 28, 255]);
  assert.deepEqual(Array.from(pixels.slice(-4)), [19, 19, 19, 255]);
  assert.throws(() => engine().t1Preview(frame, 4, 4), /not loaded/);
});
