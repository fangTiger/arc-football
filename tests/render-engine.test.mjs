import { test } from 'node:test';
import assert from 'node:assert/strict';
import { same } from './helpers/same.mjs';
import { HalfFloatType, Scene, PerspectiveCamera, Texture, WebGLRenderTarget } from 'three';
import { getEngine, lerpGrade, STADIUM_GRADE } from '../src/render/engine.js';
import { DualPass } from '../src/render/dual-pass.js';

test('球场保留原调色参数，调色插值支持黑位、缩放和泛光', () => {
  assert.equal(typeof getEngine, 'function');
  assert.deepEqual(STADIUM_GRADE, {
    exposure: 0.82, bloom: [0.65, 0.55, 0.82], contrast: 1.06, grain: 0.018,
    toe: 0, zoom: 0, vig: 0.62, vigInner: 0.32,
  });
  const target = { exposure: 1, bloom: [1, 0, 0], toe: 0.02, zoom: 1 };
  assert.deepEqual(lerpGrade(STADIUM_GRADE, target, 0), STADIUM_GRADE);
  const { exposure, ...grade } = lerpGrade(STADIUM_GRADE, target, 0.5);
  assert.ok(Math.abs(exposure - 0.91) < 1e-12);
  assert.deepEqual({ ...grade, exposure: STADIUM_GRADE.exposure }, {
    ...STADIUM_GRADE, bloom: [0.825, 0.275, 0.41], toe: 0.01, zoom: 0.5,
  });
});

test('双场景写入独立的半精度目标，遮罩与两侧混合参数交给合成通道', () => {
  const a = new Scene(), b = new Scene(), cameraA = new PerspectiveCamera(), cameraB = new PerspectiveCamera();
  const mask = new Texture(), output = new WebGLRenderTarget(320, 160);
  const pass = new DualPass();
  pass.setSize(320, 160);
  pass.setViews(a, cameraA, b, cameraB);
  pass.setMix(0.8, mask, 0.2);
  const draws = [];
  let target;
  const renderer = {
    autoClear: true, setRenderTarget(value) { target = value; }, clear() {},
    render(scene, camera) { draws.push({ scene, camera, target }); },
  };
  pass.render(renderer, null, output);
  same(draws.slice(0, 2).map(({ scene, camera }) => [scene, camera]), [[a, cameraA], [b, cameraB]], '两个场景应各用自己的相机');
  const [rtA, rtB] = draws.map(draw => draw.target);
  assert.ok(rtA !== rtB, '两个场景应使用不同的渲染目标');
  for (const rt of [rtA, rtB]) {
    assert.equal(rt.texture.type, HalfFloatType);
    assert.equal(rt.width, 320);
    assert.equal(rt.height, 160);
  }
  same(draws[2].target, output, '合成应输出到目标');
  const uniforms = draws[2].scene.material.uniforms;
  same(uniforms.mask.value, mask, '遮罩贴图应传入合成');
  assert.equal(uniforms.inside.value, 0.8);
  assert.equal(uniforms.outside.value, 0.2);
  assert.equal(renderer.autoClear, true);
  draws.length = 0;
  pass.setMix(0);
  pass.render(renderer, null, output);
  same(draws, [{ scene: a, camera: cameraA, target: output }], '单场景应直接绘制到目标');
  pass.dispose();
});

test('外景色温在地图与共用引擎的中性色场景之间淡入淡出', () => {
  const city = { ...STADIUM_GRADE, night: 1 };
  assert.equal(lerpGrade(STADIUM_GRADE, city, .5).night, .5);
  assert.equal(lerpGrade(city, STADIUM_GRADE, .5).night, .5);
  assert.equal(lerpGrade(city, STADIUM_GRADE, 1).night, 0);
});
