import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  PerspectiveCamera,
  Scene,
  Vector2,
  type Object3D,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { paintOutlineEdges, sameMeshSet } from './outline-edges.ts';

test('the same meshes match in either order', () => {
  const a = { id: 'a' } as unknown as Object3D;
  const b = { id: 'b' } as unknown as Object3D;
  assert.equal(sameMeshSet([a, b], [b, a]), true);
  assert.equal(sameMeshSet([a], [a]), true);
  assert.equal(sameMeshSet([], []), true);
});

test('a different mesh or a different count does not match', () => {
  const a = { id: 'a' } as unknown as Object3D;
  const b = { id: 'b' } as unknown as Object3D;
  assert.equal(sameMeshSet([a], [b]), false);
  assert.equal(sameMeshSet([a, b], [a]), false);
  assert.equal(sameMeshSet([a], []), false);
});

function edgeFixture() {
  const stencil: boolean[] = [];
  const targets: WebGLRenderTarget[] = [];
  const pass = new OutlinePass(new Vector2(64, 64), new Scene(), new PerspectiveCamera());
  const quad = (pass as unknown as { _fsQuad: { render(): void } })._fsQuad;
  quad.render = () => {};
  const renderer = {
    autoClear: true,
    state: { buffers: { stencil: { setTest: (on: boolean) => stencil.push(on) } } },
    getClearColor: () => {},
    getClearAlpha: () => 1,
    setClearColor: () => {},
    setRenderTarget: (target: WebGLRenderTarget) => targets.push(target),
    clear: () => {},
  } as unknown as WebGLRenderer;
  return { pass, quad, renderer, stencil, targets };
}

test('the core reuses the downsampled mask and blurs the glow only when it contributes', () => {
  for (const glow of [0, 0.5]) {
    const { pass, renderer, targets } = edgeFixture();
    pass.edgeGlow = glow;
    const image = pass.renderTargetMaskBuffer.clone();
    paintOutlineEdges(pass, pass.renderTargetMaskBuffer.texture, renderer, image, false);
    assert.deepEqual(targets, [
      pass.renderTargetEdgeBuffer1,
      pass.renderTargetBlurBuffer1,
      pass.renderTargetEdgeBuffer1,
      ...(glow ? [pass.renderTargetBlurBuffer2, pass.renderTargetEdgeBuffer2] : []),
      image,
    ]);
  }
});

test('the stencil test is restored when drawing the edges throws', () => {
  const { pass, quad, renderer, stencil } = edgeFixture();
  quad.render = () => {
    throw new Error('GPU lost');
  };
  const target = pass.renderTargetMaskBuffer;
  assert.throws(() => paintOutlineEdges(pass, target.texture, renderer, target, true), /GPU lost/);
  assert.deepEqual(stencil, [false, true]);
  assert.equal(renderer.autoClear, true);
});
