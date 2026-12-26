import assert from 'node:assert/strict';
import test from 'node:test';
import { kerbMiles } from '../src/world/roam/streets/placement.js';

test('乱序的路缘线段按首尾相接累计里程', () => {
  // 一条折线（三段，乱序）和一个闭合方环
  const points = new Uint16Array([10, 0, 10, 5, 0, 0, 10, 0, 10, 5, 30, 5, 100, 100, 110, 100, 110, 110, 100, 110, 110, 100, 110, 110, 100, 110, 100, 100]);
  assert.deepEqual([...kerbMiles(points, 2)], [20, 0, 30, 0, 40, 20, 60]);
});
