import assert from 'node:assert/strict';
import test from 'node:test';
import { kerbMiles, kerbMiters } from '../src/world/roam/streets/placement.js';

test('乱序的路缘线段按首尾相接累计里程', () => {
  // 一条折线（三段，乱序）和一个闭合方环
  const points = new Uint16Array([10, 0, 10, 5, 0, 0, 10, 0, 10, 5, 30, 5, 100, 100, 110, 100, 110, 110, 100, 110, 110, 100, 110, 110, 100, 110, 100, 100]);
  assert.deepEqual([...kerbMiles(points, 2)], [20, 0, 30, 0, 40, 20, 60]);
});

test('路缘内沿在转角处斜接，相邻两段落在同一点', () => {
  // 直角折线：两段的共用端点应沿对角线偏移根号二倍；直线接续处不变
  const [first, second, third] = kerbMiters(new Uint16Array([0, 0, 10, 0, 10, 0, 10, 10, 10, 10, 10, 20]));
  assert.deepEqual(first[1], second[0]);
  assert.ok(Math.abs(Math.hypot(...first[1]) - Math.SQRT2) < 1e-9);
  assert.deepEqual(second[1].map(Math.round), [-1, 0]);
  assert.deepEqual(second[1], third[0]);
  assert.deepEqual(first[0].map(v => v + 0), [0, 1]);
});
