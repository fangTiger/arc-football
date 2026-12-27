// 加载提速：等价改写的计算必须与逐项计算的结果一致，路缘图瘦身不能改变画面。
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../src/world/kit.js';
import { nearLine, roadsNear } from '../src/world/world.js';
import { cutRoad, inPolygon, segmentsOf } from '../src/world/road-topology.js';
import { lightGeometry } from '../src/season/xmas/light-geometry.js';
import { loadDistricts } from '../src/world/roam/streets/districts.js';
import { compareKerb, slimKerb } from '../tools/street-kit/slim-kerb.mjs';

const roll = rng(11), spot = size => [(roll() - .5) * size, (roll() - .5) * size];
const wander = count => { let [x, z] = spot(1600); return Array.from({ length: count }, () => [x += (roll() - .5) * 90, z += (roll() - .5) * 90]); };
const gap = (points, x, z) => Math.min(...points.slice(1).map(([bx, bz], i) => {
  const [ax, az] = points[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}));

test('分段外框和方格索引与逐段计算结果相同', () => {
  const roads = Array.from({ length: 40 }, (_, i) => ({ w: 6 + i % 5 * 3, pts: wander(2 + i * 2) })), near = roadsNear(roads);
  let hits = 0;
  for (let n = 0; n < 1500; n++) {
    const [x, z] = spot(2000), radius = [.4, 6, 30, 95][n % 4];
    const each = roads.map(({ pts, w }) => gap(pts, x, z) < w / 2 + radius);
    roads.forEach(({ pts, w }, i) => assert.equal(nearLine(pts, x, z, w / 2 + radius), each[i]));
    assert.equal(near(x, z, radius), each.some(Boolean));
    hits += each.some(Boolean);
  }
  assert.ok(hits > 200 && hits < 1400, '命中和未命中都要覆盖到');
  assert.equal(nearLine([], 0, 0, 5), false);
});

test('多边形外的点直接排除，裁路结果不变', () => {
  const square = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
  assert.deepEqual([[5, 5], [-1, 5], [11, 5], [5, -1], [5, 11]].map(([x, z]) => inPolygon(square, x, z)), [true, false, false, false, false]);
  assert.deepEqual(cutRoad([[-5, 5], [15, 5]], segmentsOf(square), (x, z) => !inPolygon(square, x, z)), [[[-5, 5], [0, 5]], [[10, 5], [15, 5]]]);
});

test('灯饰顶点逐个写入，扩容后不丢不乱', () => {
  const batch = lightGeometry(), count = 3000;
  for (let i = 0; i < count; i++) batch.triangle([[i, 1, 2], [i, 3, 4], [i, 5, 6]], [.1, .2, .3], [i % 4, 7, 8, 9]);
  const { position, aTint, aLight } = batch.mesh().attributes;
  assert.deepEqual([position.count, aTint.count, aLight.count], [count * 3, count * 3, count * 3]);
  assert.deepEqual([position.getX(8999), position.getY(8999), position.getZ(8999), aLight.getX(8999), aLight.getW(8999)], [2999, 5, 6, 2999 % 4, 9]);
});

test('路缘图瘦身后，着色器得出的结果不变', () => {
  const size = 256, span = .25, pixels = Buffer.alloc(size * size * 4), code = metres => Math.round((.5 + Math.max(-8, Math.min(8, metres)) / 16) * 255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const road = Math.abs(x * span - 14) - 5, lot = Math.max(Math.abs(x * span - 48) - 6, Math.abs(y * span - 30) - 9);
    pixels.set([code(road), code(20 - y * span), code(lot), 255], (y * size + x) * 4);
  }
  const slim = slimKerb(pixels, size * size, span);
  for (const wide of [.05, .5, 1]) assert.ok(compareKerb(pixels, slim, size, 1e5, wide).worst < 1e-6, '过渡宽度 ' + wide);
  assert.ok(new Set(slim).size < new Set(pixels).size, '用不到的数值应当收平');
});

const plan = r => ({ fingerprint: 'a', area: { x: 0, z: 0, r }, buildings: [], lamps: [], trees: [], props: [], cars: [], lines: [], crowd: { walks: [], stands: [] } });
const reader = (asked, broken = () => false) => ({
  json: async name => { if (broken(name)) throw new Error('缺少 ' + name); return name.endsWith('ground.json') ? { fingerprint: 'a' } : plan(name.startsWith('city/') ? 2350 : 400); },
  bytes: async () => new ArrayBuffer(8), image: async name => { asked.push(name); if (broken(name)) throw new Error('缺少 ' + name); return { name }; },
});

test('进漫游只等中心区和外城的地面图，其余城区之后再补', async () => {
  const asked = [], found = await loadDistricts(reader(asked));
  assert.deepEqual(asked.map(name => name.split('/')[0]).sort(), ['city', 'city', 'mid', 'mid']);
  assert.deepEqual(found.map(({ id, light }) => [id, Boolean(light)]), [['cbd', false], ['mkt', false], ['civ', false], ['mid', true], ['city', true]]);
  await found[1].finish();
  assert.deepEqual([found[1].light.name, found[1].kerb.name], ['mkt/ground-light.webp', 'mkt/kerb.webp']);
});

test('外城缺失时没有图可以顶替，其余城区的地面图全部等齐', async context => {
  context.mock.method(console, 'warn', () => {});
  const found = await loadDistricts(reader([], name => name === 'city/plan.json' || name === 'mkt/kerb.webp'));
  assert.deepEqual(found.map(({ id, light }) => [id, Boolean(light)]), [['cbd', true], ['civ', true], ['mid', true]]);
});
