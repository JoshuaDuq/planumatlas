import { afterAll, expect, test, vi } from 'vitest';
import { BufferGeometry, BufferAttribute, Mesh, MeshPhysicalMaterial } from 'three';
import { Borders } from './borders.ts';
import { addAtlasBorders } from './atlas-borders.ts';

vi.hoisted(() => vi.resetModules());
afterAll(() => {
  vi.resetModules();
});
vi.mock('../../core/assets/published-assets.ts', () => ({ loadOtherAnatomyFiles: async () => {} }));
vi.mock('../../core/assets/asset-cache.ts', () => ({
  fetchAsset: async (url: URL) => {
    if (url.pathname === '/ac') throw new Error('download failed');
    return Uint8Array.of(2, 2).buffer;
  },
}));

test('a failed border download leaves the next cortex the borders still shown', async () => {
  const regions = ['a', 'b', 'c', 'd'].map((atlas) => ({
    atlas,
    id: atlas + ':left:1',
    vertex_count: 1,
    hemisphere: 'left',
  }));
  const surface = (atlas: string) => {
    const geometry = new BufferGeometry().setAttribute(
      'position',
      new BufferAttribute(new Float32Array(3), 3),
    );
    const material = new MeshPhysicalMaterial();
    addAtlasBorders(material);
    const mesh = new Mesh(geometry, material);
    mesh.userData['region_id'] = atlas + ':left:1';
    return mesh;
  };
  const d = surface('d');
  const layers = new Map([
    ['a', { meshes: [surface('a')] }],
    ['d', { meshes: [d] }],
  ]);
  const files = {
    a: { b: { file: 'ab' }, c: { file: 'ac' } },
    d: { b: { file: 'db' }, c: { file: 'dc' } },
  };
  const model = {
    manifest: { regions, atlas_borders: { files } },
    regions: new Map(regions.map((r) => [r.id, r])),
    layers,
    atlas: () => 'a',
    update() {},
    materials: { attachBorders() {} },
  };
  const borders = new Borders(model as never);
  const base = new URL('https://planum.test/');
  await borders.set('b', base);
  await expect(borders.set('c', base)).rejects.toThrow('download failed');
  await borders.follow('d', () => true);
  expect(borders.shown).toBe('b');
  expect(d.userData['borderNames'].overlay).toBe(borders.shown);
});
