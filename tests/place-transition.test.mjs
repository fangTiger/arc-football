import test from 'node:test';
import assert from 'node:assert/strict';
import { same } from './helpers/same.mjs';
import { Scene, PerspectiveCamera, WebGLRenderTarget } from "three";
import { DualPass } from "../src/render/dual-pass.js";
import { stadiumMix } from '../src/place/transition.js';

test('进场先交接碗口，后交接看台外缘', () => {
  assert.deepEqual(stadiumMix(.45), [0, 0]);
  assert.deepEqual(stadiumMix(.58), [1, 0]);
  assert.deepEqual(stadiumMix(.84), [1, 0]);
  assert.deepEqual(stadiumMix(.97), [1, 1]);
});

test('进场第一段只绘制城市，仍使用半分辨率目标', () => {
  const pass = new DualPass(.5);
  const a = new Scene(), b = new Scene(), camera = new PerspectiveCamera(), output = new WebGLRenderTarget(320, 160);
  pass.setSize(320, 160);
  pass.setViews(a, camera, b, camera);
  pass.setMix(0);
  const draws = [];
  let target;
  pass.render({
    autoClear: true, setRenderTarget(value) { target = value; }, clear() {},
    render(scene) { draws.push([scene, target]); },
  }, null, output);
  assert.equal(draws.length, 2);
  same(draws[0], [a, pass.a], '第一帧应绘制起点场景');
  assert.equal(pass.a.width, 160);
  assert.equal(pass.a.height, 80);
  same(draws[1][1], output, '第二次绘制应输出到目标');
  pass.dispose();
  output.dispose();
});
