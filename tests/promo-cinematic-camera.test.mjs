import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPromoCamera } from '../src/world/roam/promo-camera.js';

test('常规漫游没有预设，录制预设可切换并且能够复位', () => {
  assert.equal(createPromoCamera(false), null);
  const camera = createPromoCamera(true);
  assert.equal(camera.sample(0, false, false), null);
  assert.equal(camera.select('low'), true);
  assert.equal(camera.select('无效机位'), false);
  assert.equal(camera.preset, 'low');
  assert.ok(camera.sample(0, false, false).height < 3);
  assert.equal(camera.select('side'), true);
  assert.ok(Math.abs(camera.sample(0, false, false).side) > 8);
  assert.equal(camera.select('default'), true);
  assert.equal(camera.sample(0, false, false), null);
});

test('空中机位只对飞行生效，翻滚时环绕角度连续变化', () => {
  const camera = createPromoCamera(true);
  assert.equal(camera.select('orbit'), true);
  assert.equal(camera.sample(0, false, false), null);
  const before = camera.sample(0, true, false).side;
  const rolling = camera.sample(.5, true, true).side;
  assert.ok(Math.abs(rolling - before) > 1);
  assert.equal(camera.select('front'), true);
  assert.equal(camera.sample(0, false, false), null);
  assert.ok(camera.sample(0, true, false).forward > 8);
});
