import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseShopFace, planVerge } from '../src/world/roam/shops.js';

const street = (a, b, w = 12) => ({ a, b, w, cls: 1 });

test('普通楼以临街的真实外墙为店面，另一侧若更远就让给近街', () => {
  const lot = { x: 0, z: 15, w: 15, d: 10, h: 17, rot: 0 };
  const face = chooseShopFace(lot, [street([-40, 36], [40, 36]), street([-40, 0], [40, 0])]);
  assert.ok(face);
  assert.ok(Math.abs(face.x) < .001 && Math.abs(face.z - 10) < .001);
  assert.ok(face.nz < -.999 && face.gap > 3 && face.gap < 5);
  assert.ok(!chooseShopFace({ ...lot, z: 90 }, [street([-40, 0], [40, 0])]));
});

test('街边铺装跳过楼脚、地点入口和别的道路', () => {
  const road = street([-40, 0], [40, 0]);
  const crossing = street([0, -40], [0, 40]);
  const surfaces = planVerge(road, [0, 0], 12, [road, crossing], (x, z) => !(z < -8 && x < 20));
  assert.equal(surfaces.length, 0);
  const accepted = planVerge(road, [24, 0], 12, [road, crossing], () => true);
  assert.ok(accepted.some(s => s.z > 8));
  assert.ok(accepted.some(s => s.z < -8));
});
