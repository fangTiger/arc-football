import assert from 'node:assert/strict';
import test from 'node:test';
import { createQuality } from '../src/render/quality.js';

const run = (quality, fps, seconds, canRise) => { for (let i = 0; i < fps * seconds; i++) quality.watch(1 / fps, canRise); return quality.level; };

test('卡顿两秒只降到中档，持续很久才到低档', () => {
  const quality = createQuality();
  assert.equal(run(quality, 60, 30), 'high');
  assert.equal(run(quality, 30, 1.8), 'high');
  assert.equal(run(quality, 30, .5), 'medium');
  assert.equal(run(quality, 30, 9), 'medium');
  assert.equal(run(quality, 30, 2), 'low');
});

test('恢复流畅后逐级回升，偶尔一帧慢不重新计时', () => {
  const quality = createQuality();
  run(quality, 20, 14);
  assert.equal(quality.level, 'low');
  assert.equal(run(quality, 60, 9), 'low');
  quality.watch(.05);
  assert.equal(run(quality, 60, 3), 'medium');
  assert.equal(run(quality, 60, 21), 'high');
});

test('升档后又卡顿，下次回升要多等一倍时间', () => {
  const quality = createQuality();
  run(quality, 30, 2.5);
  assert.equal(run(quality, 60, 11), 'high');
  assert.equal(run(quality, 30, 2.5), 'medium');
  assert.equal(run(quality, 60, 15), 'medium');
  assert.equal(run(quality, 60, 6), 'high');
});

test('漫游途中不回升，切走页面不算卡顿', () => {
  const quality = createQuality();
  for (let i = 0; i < 5; i++) quality.watch(3);
  assert.equal(quality.level, 'high');
  run(quality, 30, 2.5);
  assert.equal(run(quality, 60, 30, false), 'medium');
  assert.equal(run(quality, 60, 1, true), 'high');
});
