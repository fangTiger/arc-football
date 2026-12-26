import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { CustomBlending, LessEqualCompare, MaxEquation, NoBlending, OneFactor, RedFormat } from 'three';
import { nearestLamps } from '../src/world/roam/streets/beams.js';
import { lightenOutput } from '../src/world/roam/streets/output.js';
import { SHOPS, facadeParts, roadGap } from '../src/world/roam/streets/placement.js';
import { lampPairs } from '../src/world/roam/streets/districts.js';
import { cableItems, planWear } from '../src/world/roam/streets/wear.js';

const plan = JSON.parse(await readFile(new URL('../public/assets/street/plan.json', import.meta.url)));
const wear = { ...planWear(plan, facadeParts), cable: cableItems(lampPairs(plan.lamps)) };

test('做旧零件的位置每次相同，数量在绘制预算内', () => {
  assert.ok(JSON.stringify({ ...planWear(plan, facadeParts), cable: cableItems(lampPairs(plan.lamps)) }) === JSON.stringify(wear), '两次结果不同');
  for (const name of ['ac', 'escape', 'pipe', 'cable', 'decal']) assert.ok(wear[name].length > 10, name + ' 过少');
  // 按面积折算：半径 200 米的街区约 200 架消防梯、900 台空调外机、1200 张贴花
  const areas = (plan.area.r / 200) ** 2;
  assert.ok(wear.escape.length < 200 * areas && wear.ac.length < 900 * areas && wear.decal.length < 1200 * areas, '零件过多');
  assert.ok(Object.values(wear).flat().every(item => item.slice(0, 7).every(Number.isFinite)), '出现无效坐标');
});

test('井盖和补丁都落在道路上，外机不挂到首层店铺', () => {
  const lines = plan.lines.flatMap(({ w, points }) => points.slice(1).map((b, i) => ({ a: points[i], b, w })));
  const onRoad = wear.decal.filter(([, , , , , , , [kind, upright]]) => !upright && [0, 2].includes(kind));
  assert.ok(onRoad.length > 20);
  for (const [x, , z] of onRoad) assert.ok(Math.min(...lines.map(line => roadGap(x, z, line))) < 0, `贴花离开道路：${x},${z}`);
  assert.ok(wear.ac.every(([, y]) => y > 5.3 && y < 34));
});

test('海报和涂鸦只贴在关门的店面上', () => {
  const closed = plan.buildings.flatMap(({ shops }) => shops).filter(({ name }) => name < 0);
  for (const [x, , z, , , , , [, upright]] of wear.decal) {
    if (upright) assert.ok(closed.some(shop => Math.hypot(shop.x - x, shop.z - z) < shop.width / 2), '海报贴到了营业店铺');
  }
});

test('每家店都有自己的主色和灯色，相邻店名不重色', () => {
  for (const [i, { wall, light }] of SHOPS.entries()) {
    assert.match(wall, /^#[0-9a-f]{6}$/);
    assert.match(light, /^#[0-9a-f]{6}$/);
    assert.notEqual(wall, SHOPS[(i + 1) % SHOPS.length].wall);
  }
});

test('影子取最近的两盏路灯，按灯头位置计算', () => {
  const lamps = [{ x: 0, z: 0, yaw: 0 }, { x: 20, z: 0, yaw: 0 }, { x: 60, z: 0, yaw: 0 }];
  assert.deepEqual(nearestLamps(lamps, 18, 0), [20, 2.65, 0, 2.65]);
  assert.ok(nearestLamps([], 0, 0).every(value => value > 1000), '没有灯时应给远处坐标');
});

test('离开漫游后，后期输出步骤完全还原', () => {
  class Pass { render() {} }
  const output = Object.assign(new Pass(), { uniforms: { toneMappingExposure: {} } }), grade = new Pass();
  const restore = lightenOutput({ composer: { passes: [new Pass(), output, grade] }, grade });
  assert.ok(Object.hasOwn(output, 'render') && Object.hasOwn(grade, 'render'));
  restore();
  assert.ok(!Object.hasOwn(output, 'render') && !Object.hasOwn(grade, 'render'));
  assert.ok(lightenOutput({ composer: { passes: [new Pass(), grade] }, grade }) === null, '后期链不符时应放弃接管');
});

test('光影模块里直接写出的常量与 three.js 一致', async () => {
  const source = await readFile(new URL('../src/world/roam/streets/beams.js', import.meta.url), 'utf8');
  const value = name => Number(source.match(new RegExp(name + ' = (\\d+)'))[1]);
  for (const [name, expected] of Object.entries({ RED_FORMAT: RedFormat, LESS_EQUAL: LessEqualCompare, NO_BLENDING: NoBlending, CUSTOM_BLENDING: CustomBlending, MAX_EQUATION: MaxEquation, ONE_FACTOR: OneFactor })) {
    assert.equal(value(name), expected, name);
  }
});
