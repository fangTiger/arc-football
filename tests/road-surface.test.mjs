import assert from 'node:assert/strict';
import test from 'node:test';
import { roadJunctions } from '../src/world/road-surface.js';

const road = (pts, w = 12, y) => ({ pts, w, cls: 2, y });

test('十字口四条进路各有斑马线，横跨路口的中心线区间留空', () => {
  const main = road([[-70, 0], [0, 0], [70, 0]], 18);
  const street = road([[0, -60], [0, 60]], 10);
  const { routes, crossings } = roadJunctions([main, street]);
  assert.equal(crossings.length, 4);
  assert.ok(routes.get(main).closed.some(([a, b]) => a < 70 && b > 70));
  assert.ok(routes.get(street).closed.some(([a, b]) => a < 60 && b > 60));
  assert.ok(crossings.every(({ point }) => Math.hypot(...point) > 4));
});

test('丁字口只有三条进路，跨线高架不生成地面斑马线', () => {
  const main = road([[-65, 0], [65, 0]]);
  const branch = road([[0, 65], [0, 0]]);
  const deck = road([[30, -65], [30, 65]], 12, [8, 8]);
  const { routes, crossings } = roadJunctions([main, branch, deck]);
  assert.equal(crossings.length, 3);
  assert.equal(routes.get(main).closed.length, 1);
  assert.ok(!routes.has(deck));
});

test('斜交路口按另一侧路宽的投影退出，斑马线不贴进交叉点', () => {
  const main = road([[-85, 0], [85, 0]], 18);
  const branch = road([[-60, -30], [60, 30]], 12);
  const { routes, crossings } = roadJunctions([main, branch]);
  assert.equal(crossings.length, 4);
  const [from, to] = routes.get(main).closed[0];
  assert.ok(from < 72 && to > 98);
});
