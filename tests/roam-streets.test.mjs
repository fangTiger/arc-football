import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { facadeParts, facesOf, landGap, lotGap, planStreets, roadGap } from '../src/world/roam/streets/placement.js';
import { financeLayout, fingerprint, publishedPlan, streetScene } from '../tools/street-kit/layout.mjs';
import { DISTRICTS } from '../src/world/roam/streets/districts.js';
import { inSite } from '../src/world/site-footprint.js';

const area = { x: -880, z: -330, r: 200 };
const city = await financeLayout();
const plan = planStreets(city, area);

test('布局导出可重复，指纹随布局改变', async () => {
  assert.equal(fingerprint(await financeLayout()), fingerprint(city));
  assert.notEqual(fingerprint({ ...city, lots: city.lots.slice(1) }), fingerprint(city));
});

for (const [id, folder, name] of DISTRICTS.filter(([id]) => id !== 'city')) test('已发布的街景产物与当前城市布局一致：' + name, async () => {
  const read = async file => JSON.parse(await readFile(new URL('../public/assets/street/' + folder + file, import.meta.url), 'utf8'));
  const [shipped, ground] = [await read('plan.json'), await read('ground.json')], scene = await streetScene(id);
  assert.equal(shipped.fingerprint, ground.fingerprint, '街景计划与地面光照不是同一批');
  assert.ok(JSON.stringify(publishedPlan(scene)) === JSON.stringify(shipped), '城市布局已改动，请按 tools/street-kit/README.md 重新生成街景');
  // 补建楼四角不进水面、运河、道路和场所
  for (const lot of shipped.buildings.filter(({ infill }) => infill)) for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const c = Math.cos(lot.rot), n = Math.sin(lot.rot), x = lot.x + (u * lot.w * c + v * lot.d * n) / 2, z = lot.z + (v * lot.d * c - u * lot.w * n) / 2;
    assert.ok(landGap(scene.coast, x, z, scene.canal) > 5, '补建楼压到水面');
    assert.ok(scene.plan.roads.every(road => roadGap(x, z, road) > 1), '补建楼压到道路');
    assert.ok(!scene.sites.some(site => inSite(site, x, z, 0)), '补建楼压到场所');
  }
  for (const { points } of shipped.crowd.walks) for (const [x, z] of points) assert.ok(landGap(scene.coast, x, z, scene.canal) > 0, '行人走到水面');
});

test('运河算作水面', () => {
  const canal = { w: 40, points: [[0, 0], [100, 0]] };
  assert.ok(landGap([], 50, 10, canal) < 0 && landGap([], 50, 30, canal) === 10);
});

test('体育场广场按椭圆避让，补建楼、树和路灯都在广场外', async () => {
  const canal = { w: 40, points: [], plaza: [170, 130] };
  assert.ok(landGap([], 0, 0, canal) < 0 && Math.abs(landGap([], 180, 0, canal) - 10) < .5 && Math.abs(landGap([], 0, -140, canal) - 10) < .5);
  const { plan: { buildings, trees, lamps }, canal: { plaza: [rx, rz] } } = await streetScene('mid');
  for (const { x, z } of [...buildings, ...trees, ...lamps]) assert.ok(Math.hypot(x / rx, z / rz) > 1, '占用体育场广场');
});

test('同样的布局得到同样的街景计划', () => {
  assert.equal(JSON.stringify(planStreets(city, area)), JSON.stringify(plan));
  assert.ok(plan.buildings.length > 20 && plan.lamps.length > 20 && plan.trees.length > 10);
});

test('原有楼体的位置和尺寸不变，关闭补建后不新增楼', () => {
  const plain = planStreets(city, area, { infill: false });
  assert.ok(plain.buildings.every(({ infill }) => !infill));
  for (const { x, z, w, d, h } of plain.buildings) {
    const podiums = city.heroes.map(hero => ({ x: hero.x, z: hero.z, w: hero.w * 1.7, d: hero.d * 1.5, h: 22.5 }));
    assert.ok([...city.lots, ...city.parts, ...podiums].some(lot => lot.x === x && lot.z === z && lot.w === w && lot.d === d && lot.h === h));
  }
  assert.ok(plan.buildings.length > plain.buildings.length);
});

test('补建店铺不占道路、场所和原有楼体', () => {
  const solid = [...city.lots, ...city.parts.filter(part => part.y < 1)];
  for (const lot of plan.buildings.filter(({ infill }) => infill)) for (const face of facesOf(lot)) {
    assert.ok(plan.roads.every(road => roadGap(face.x, face.z, road) > 4.5), '离路缘过近');
    assert.ok(solid.every(other => lotGap(face.x, face.z, other) > 0), '与原有楼体重叠');
    for (const { x, z, cos, sin, left, right, back, front } of city.sites) {
      const dx = face.x - x, dz = face.z - z, u = dx * cos + dz * sin, v = -dx * sin + dz * cos;
      assert.ok(u < left || u > right || v < back || v > front, '占用场所用地');
    }
  }
});

test('小街车流的路线连续且都落在道路上', () => {
  assert.ok(plan.lines.length > 5);
  for (const { points } of plan.lines) for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i];
    assert.ok(Math.hypot(bx - ax, bz - az) <= 12.01, '路线中断');
    assert.ok(Math.hypot(ax - area.x, az - area.z) < area.r + 70, '超出街景范围');
  }
});

test('店门朝向道路，路灯、树和设施不在车道上', () => {
  const open = plan.buildings.flatMap(({ shops }) => shops).filter(({ name }) => name >= 0);
  const near = open.filter(({ x, z, yaw }) => [6, 12, 18, 23].some(out =>
    plan.roads.some(road => roadGap(x + Math.sin(yaw) * out, z + Math.cos(yaw) * out, road) < 1)));
  assert.ok(near.length / open.length > .9);
  for (const { x, z } of [...plan.lamps, ...plan.trees, ...plan.props]) {
    assert.ok(plan.roads.every(road => roadGap(x, z, road) > .3));
  }
});

test('楼面零件铺满立面且不越出楼体高度', () => {
  for (const building of plan.buildings) {
    const parts = facadeParts(building);
    const visible = building.faces.reduce((sum, face) => sum + (face.hidden ? 0 : face.width), 0);
    assert.equal(parts.cap.reduce((sum, item) => sum + item[4] * 3.2, 0).toFixed(3), visible.toFixed(3));
    for (const item of Object.values(parts).flat()) {
      assert.ok(item[1] <= building.h && lotGap(item[0], item[2], building) < .001);
    }
  }
});
