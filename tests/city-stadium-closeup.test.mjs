// 体育场近景：贴地时草皮降到路面并压暗，俯瞰时与原画面一致。
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera } from 'three';
import { buildStadium } from '../src/world/city-stadium.js';

function setup(t) {
  const context = new Proxy({ measureText: () => ({ width: 90 }), createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) },
    { get: (target, key) => target[key] ?? (() => {}), set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => { delete globalThis.document; });
  const stadium = buildStadium();
  stadium.group.position.y = .25;
  stadium.group.updateMatrixWorld(true);
  const grass = [];
  stadium.group.traverse(o => { if (o.isMesh && Object.hasOwn(o, 'onBeforeRender') && o.material.isMeshBasicMaterial) grass.push(o); });
  const view = y => { const camera = new PerspectiveCamera(); camera.position.y = y; for (const o of grass) o.onBeforeRender(null, null, camera); return grass.map(o => o.matrixWorld.elements[13] - .25).sort((a, b) => b - a); };
  return { grass, view };
}

test('草皮贴地时降到路面高度，升空后恢复，反复切换不漂移', t => {
  const { grass, view } = setup(t);
  assert.equal(grass.length, 2, '草皮和外圈各一块');
  const near = (actual, expected) => actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < 1e-6, value + ' 应为 ' + expected[i]));
  near(view(400), [1.6, 1]); near(view(4), [.62, .57]); near(view(400), [1.6, 1]); near(view(4), [.62, .57]);
});

test('草皮近景着色能插入 three 的标准片元', t => {
  const { grass } = setup(t), material = grass.find(o => o.material.map).material;
  const shader = { uniforms: {}, vertexShader: 'void main() {\n}', fragmentShader: 'void main() {\n#include <map_fragment>\n}' };
  material.onBeforeCompile(shader);
  assert.ok(shader.uniforms.uPitchLow && shader.vertexShader.includes('vPitch = position.xy') && shader.fragmentShader.includes('uPitchLow > .001'));
});
