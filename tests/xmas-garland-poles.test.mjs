import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { LAYOUT } from '../src/world/catalog.js';
import { cityDecorations, lampShoulder, POLE, TILE } from '../src/season/xmas/light-geometry.js';
import { garlandReach } from '../src/season/xmas/lights.js';

// 集市区里一条沿 x 方向的直路，单侧三盏灯
const X = 900, Z = 60;
const apartments = { ...LAYOUT.find(({ id }) => id === 'apartments'), group: new Group() };
apartments.group.position.z = -900; // 公寓窗饰挪出统计范围
const road = { zone: 'city', name: 'test', cls: 2, w: 12, pts: [[X - 40, Z], [X + 40, Z]] };
const lamps = [-20, 0, 20].flatMap(x => [X + x, 9, Z + 4.5, 1, 1, 1, 5]);
const build = open => cityDecorations({ lamps, lots: [], lampRanges: [{ road, start: 0, end: lamps.length, sides: 1 }] },
  apartments, open);
const corners = parts => parts.flatMap(({ tiles }) => tiles).flatMap(({ batch }) => {
  const { array } = batch.mesh().attributes.position, points = [];
  for (let i = 0; i < array.length; i += 3) if (Math.abs(array[i] - X) < 21 && Math.abs(array[i + 2] - Z - 4.5 - POLE) < 1.2 && array[i + 1] > 2) points.push(array[i] - X);
  return points;
});

test('灯杆在灯头朝路外的一侧', () => {
  const [nx, nz] = lampShoulder(road, X, Z + 4.5);
  assert.ok(Math.abs(nx) < 1e-6 && Math.abs(nz - 1) < 1e-6);
});

test('彩带连着灯杆，没有灯杆的地方不挂', () => {
  const all = corners(build(() => true)), none = corners(build(() => false)), half = corners(build(x => x < X + 10));
  assert.ok(all.some(x => x < -5) && all.some(x => x > 5), '两段彩带都挂在灯杆连线上');
  assert.equal(none.length, 0, '全部没有灯杆时不留装饰');
  assert.ok(half.some(x => x < -5), '两端都有灯杆的一段保留');
  assert.ok(!half.some(x => x > 2), '缺一端灯杆的一段不挂');
});

test('近景彩带按块划分，远景光点每个城区合成一批', () => {
  const market = build(() => true).find(({ id }) => id === 'market');
  assert.ok(market.tiles.length >= 1);
  assert.ok(market.tiles.every(({ center: [x, z] }) => Math.abs(x - X) <= TILE && Math.abs(z - Z) <= TILE));
  assert.ok(market.far.points().attributes.position.count > 0, '光点并入城区批次');
  assert.ok(market.tiles.every(({ batch }) => batch.points().attributes.position.count === 0), '分块里不重复光点');
});

test('彩带网格的显示距离随镜头升高放宽', () => {
  assert.ok(garlandReach(3) < 430, '贴地漫游只画附近');
  assert.equal(garlandReach(400), 1100, '俯瞰场所时整片可见');
  assert.ok(garlandReach(150) > garlandReach(60), '升空过程连续放宽');
});
