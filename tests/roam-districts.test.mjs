import assert from 'node:assert/strict';
import test from 'node:test';
import { districtGap, loadDistricts, mergePlans, pickDistrict, splitPlan } from '../src/world/roam/streets/districts.js';

const areas = [{ x: 0, z: 0, r: 100 }, { x: 600, z: 0, r: 80 }];
const plan = (name, mark = 'a') => ({ fingerprint: mark, area: { x: 0, z: 0, r: 1 }, buildings: [name], lamps: [name], trees: [], props: [], cars: [], lines: [], crowd: { walks: [name], stands: [] } });
const reader = files => ({
  json: async name => { if (!files[name]) throw new Error('缺少 ' + name); return files[name]; },
  bytes: async () => new ArrayBuffer(8), image: async name => ({ name }),
});

test('镜头离哪个城区近就用哪个城区，交界处不来回切换', () => {
  assert.ok(districtGap(areas[0], 60, 0) === -40, '范围内距离为负');
  assert.equal(pickDistrict(areas, 0, 550, 0), 1);
  // 两区正中：保持现有选择
  assert.equal(pickDistrict(areas, 0, 312, 0), 0);
  assert.equal(pickDistrict(areas, 1, 308, 0), 1);
});

test('有外城时，走进城区 70 米才换细图，退到离边界 40 米以内换回', () => {
  const all = [...areas, { x: 0, z: 0, r: 2000 }];
  assert.equal(pickDistrict(all, 2, 60, 0), 2);
  assert.equal(pickDistrict(all, 2, 25, 0), 0);
  assert.equal(pickDistrict(all, 0, 55, 0), 0, '在细图里多留一段');
  assert.equal(pickDistrict(all, 0, 65, 0), 2);
  assert.equal(pickDistrict(all, 1, 1500, 0), 2);
});

test('按方格切开计划，每样东西只落在一格', () => {
  const at = (x, z) => ({ x, z }), portions = splitPlan({ buildings: [at(10, 10), at(100, 10)], lamps: [at(-5, 3)], trees: [], props: [], lines: [{ w: 8, points: [[0, 0], [12, 0], [170, 0]] }] }, [[95, 9, 1]], 90);
  assert.deepEqual([...portions.keys()].sort(), ['-1,0', '0,0', '1,0']);
  const sum = key => [...portions.values()].reduce((count, item) => count + item[key].length, 0);
  assert.deepEqual(['buildings', 'lamps', 'lines', 'cables'].map(sum), [2, 1, 2, 1]);
});

test('合并计划保持次序，内容不丢', () => {
  const all = mergePlans([plan('甲'), plan('乙')]);
  assert.deepEqual([all.buildings, all.crowd.walks, all.areas.length], [['甲', '乙'], ['甲', '乙'], 2]);
});

test('其他城区缺素材时只跳过该城区，金融区缺素材时整体失败', async context => {
  const warn = context.mock.method(console, 'warn', () => {});
  const cbd = { 'plan.json': plan('金'), 'ground.json': { fingerprint: 'a' } };
  const found = await loadDistricts(reader({ ...cbd, 'mkt/plan.json': plan('市'), 'mkt/ground.json': { fingerprint: '旧' } }));
  assert.deepEqual(found.map(({ id }) => id), ['cbd']);
  assert.equal(warn.mock.callCount(), 4, '市集、市政区、中心区、外城各提示一次');
  await assert.rejects(loadDistricts(reader({})), /缺少/);
});
