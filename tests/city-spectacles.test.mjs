import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { classifySpectacle, createSpectacleSchedule } from '../src/world/spectacle-events.js';
import { createAdaptiveSpectacles } from '../src/world/spectacle-cadence.js';
import { createSpectacleRenderer } from '../src/world/spectacle-render.js';

const event = (kind, amount, extra = {}) => ({ kind, payload: { amount, ...extra } });
const entry = (place, tier) => ({ place, tier, kind: 'mint', payload: { amount: 1e7 } });

test('城市演出按真实数值分级并忽略历史回填', () => {
  for (const [kind, threshold, major, place] of [
    ['usdc.transfer', 30, Infinity, 'stadium'],
    ['mint', 5, 5_000_000, 'mint'],
    ['burn', 5, 5_000_000, 'mint'],
    ['bridge', 25, 2_000_000, 'bridge'],
    ['x402', .002, Infinity, 'vending'],
  ]) {
    assert.equal(classifySpectacle(event(kind, threshold - threshold / 1000)), null);
    const medium = classifySpectacle(event(kind, threshold));
    assert.equal(medium?.tier, 'medium');
    assert.equal(medium?.place, place);
    if (Number.isFinite(major)) assert.equal(classifySpectacle(event(kind, major))?.tier, 'major');
  }
  assert.equal(classifySpectacle(event('whale', 10e6, { amountUsd: 10e6, tier: 'gold' }))?.tier, 'major');
  assert.equal(classifySpectacle(event('fx.settle', 0, { usdcOut: 10_000 }))?.place, 'fx');
  assert.equal(classifySpectacle({ kind: 'goal' })?.place, 'stadium');
  assert.equal(classifySpectacle({ ...event('mint', 5e7), animate: false }), null);
});

test('地图采样只有真实的新部署才点亮公寓，夜市镜像不重复触发', () => {
  const city = createAdaptiveSpectacles();
  const sample = { sampled: true, count: 30, delta: 18, arrivals: 0, blocks: 24 };
  assert.equal(city.sample('apartments', sample, 0), null);
  assert.equal(city.sample('apartments', { ...sample, arrivals: 2 }, 0)?.sample.count, 2);
  assert.equal(city.sample('bazaar', sample, 0)?.tier, 'medium');
  assert.equal(city.sample('exchange', sample, 0), null);
  assert.equal(city.sample('dock', { ...sample, delta: 0 }, 0), null);
});

test('正常节奏保留同一场所冷却，独立限制中档和大档并发', () => {
  const paced = createSpectacleSchedule();
  assert.ok(paced.start(entry('mint', 'medium'), 0));
  assert.equal(paced.start(entry('fx', 'medium'), 7999), null);
  assert.equal(paced.start(entry('mint', 'medium'), 8000), null);
  assert.ok(paced.start(entry('fx', 'medium'), 8000));
  assert.ok(paced.start(entry('bridge', 'major'), 8100));
  assert.equal(paced.start(entry('stadium', 'major'), 43_099), null);
  assert.ok(paced.start(entry('stadium', 'major'), 43_100));

  const schedule = createSpectacleSchedule({ medium: 0, major: 0 });
  for (const tier of ['medium', 'major']) {
    const limit = tier === 'medium' ? 4 : 2;
    for (let i = 0; i < limit; i++) assert.ok(schedule.start(entry(tier + i, tier), 0));
    assert.equal(schedule.start(entry(tier + '超限', tier), 0), null);
  }
  assert.equal(schedule.update(3599).length, 6);
  assert.equal(schedule.update(3600).length, 2);
  assert.equal(schedule.update(6000).length, 0);
  schedule.clear();
  assert.ok(schedule.start(entry('major0', 'major'), 6001));
});

test('普通演出使用固定实例池，低档简化且减少动态效果保持静态', () => {
  const scene = new Scene(), camera = new PerspectiveCamera();
  camera.position.set(100, 300, 1500);
  const base = new Vector3(), places = { mint: { base, at: base.clone().setY(50) } };
  const render = createSpectacleRenderer(scene, places, { bridgeTops: [] });
  const show = { entry: entry('mint', 'major'), at: 0, until: 6000 };
  const pool = scene.children[0];
  const capacity = pool.instanceMatrix.count;
  render.update([show], 1500, camera, {});
  assert.ok(pool.count > 2 && pool.count <= capacity);
  render.update([show], 1500, camera, { low: true });
  assert.equal(pool.count, 1);
  render.update([show], 1000, camera, { reduced: true });
  const first = Array.from(pool.instanceMatrix.array.slice(0, 16));
  render.update([show], 3000, camera, { reduced: true });
  assert.equal(pool.count, 1);
  assert.deepEqual(Array.from(pool.instanceMatrix.array.slice(0, 16)), first);
  for (let i = 0; i < 80; i++) render.update([show], i * 60, camera, {});
  render.clear();
  assert.equal(pool.count, 0);
  assert.equal(scene.children.length, 1);
  assert.equal(pool.instanceMatrix.count, capacity);
  assert.ok(scene.children[0] === pool);
  pool.dispose();
  pool.geometry.dispose();
  pool.material.dispose();
});

test('城市广播在演出期间保留原事件，允许更高优先级接管', async () => {
  const { createBroadcastQueue } = await import('../src/world/broadcast-queue.js');
  const queue = createBroadcastQueue();
  const first = entry('mint', 'medium');
  queue.push({ place: 'fx' }, 0);
  assert.equal(queue.read(0).place, 'fx');
  assert.ok(queue.canHighlight(first, 100));
  queue.highlight(first, 100);
  queue.push({ place: 'mint', kind: 'burn' }, 110);
  assert.equal(queue.read(120).kind, 'mint');
  assert.equal(queue.canHighlight(entry('bridge', 'medium'), 500), false);
  const bridge = entry('bridge', 'major');
  assert.ok(queue.canHighlight(bridge, 600));
  queue.highlight(bridge, 600);
  assert.equal(queue.read(700).place, 'bridge');
  assert.equal(queue.read(6600).kind, 'burn');
});

test('只有上一分钟总额超出已观测纪录才触发体育场大档', async () => {
  const { createVolumeRecord } = await import('../src/world/spectacle-events.js');
  const record = createVolumeRecord();
  const transfer = amount => [event('usdc.transfer', amount)];
  assert.equal(record.update(0, transfer(6e6)), null);
  assert.equal(record.update(30_000, []), null);
  assert.equal(record.update(60_000, transfer(9e6)), null);
  assert.equal(record.update(90_000, []), null);
  const milestone = record.update(120_000, []);
  assert.equal(milestone?.place, 'stadium');
  assert.equal(milestone?.tier, 'major');
  assert.equal(milestone?.payload.amount, 9e6);
  assert.equal(record.update(121_000, []), null);
  record.clear();
  assert.equal(record.update(180_000, transfer(10e6)), null);
});

test('标注短播报复用金额格式、避让面板且同时最多三条', async () => {
  const { broadcastShort } = await import('../src/world/broadcast-text.js');
  const { placeSpectacleNote, visibleSpectacleNotes } = await import('../src/world/spectacle-labels.js');
  const mint = classifySpectacle(event('mint', 8_600_000));
  assert.equal(broadcastShort(mint, 'zh'), '新铸 860 万');
  assert.equal(broadcastShort(mint, 'en'), 'Minted 8.6M');
  const shows = Array.from({ length: 5 }, (_, index) => ({
    at: index * 100, entry: entry('place' + index, index < 2 ? 'major' : 'medium'),
  }));
  assert.deepEqual(visibleSpectacleNotes(shows, 800).map(show => show.entry.place), ['place1', 'place0', 'place4']);
  assert.deepEqual(visibleSpectacleNotes(shows, 3500).map(show => show.entry.place), ['place1', 'place0']);
  assert.equal(visibleSpectacleNotes(shows, 4000).length, 0);

  const pin = { left: 240, right: 330, top: 76, bottom: 104 };
  const panel = { left: 335, right: 480, top: 40, bottom: 270 };
  const first = placeSpectacleNote(pin, 95, 24, [pin, panel], 500, 300);
  assert.ok(first && first.right < pin.left);
  const next = placeSpectacleNote(pin, 95, 24, [pin, panel, first], 500, 300);
  assert.ok(next && next.bottom < pin.top);
});

test('中档地面涟漪扩大，大档三圈伴随加宽光柱和分次喷发', async () => {
  const { Matrix4 } = await import('three');
  const scene = new Scene(), camera = new PerspectiveCamera();
  camera.position.set(1150, 1550, 1800);
  const base = new Vector3(-1070, 0, -230);
  const renderer = createSpectacleRenderer(scene, { mint: { base, at: base.clone().setY(50), clear: 72 } }, { bridgeTops: [] });
  const pool = scene.children[0], matrix = new Matrix4(), scale = new Vector3();
  const sizes = type => {
    const modes = pool.geometry.getAttribute('look');
    const result = [];
    for (let i = 0; i < pool.count; i++) {
      if (modes.getX(i) !== type) continue;
      pool.getMatrixAt(i, matrix);
      scale.setFromMatrixScale(matrix);
      result.push([scale.x, scale.y]);
    }
    return result;
  };
  const medium = { entry: entry('mint', 'medium'), at: 0, until: 3600 };
  renderer.update([medium], 300, camera, {});
  const initial = sizes(4);
  assert.equal(initial.length, 1);
  renderer.update([medium], 2500, camera, {});
  assert.ok(sizes(4)[0][0] > initial[0][0] * 1.6);

  const major = { entry: entry('mint', 'major'), at: 0, until: 6000 };
  renderer.update([major], 1900, camera, {});
  assert.equal(sizes(4).length, 3);
  assert.ok(sizes(0).some(([width, height]) => width >= 212 && height > 780));
  for (const time of [900, 2650, 4550]) {
    renderer.update([major], time, camera, {});
    assert.ok(sizes(3).some(([width, height]) => width >= 11 && height >= 30));
  }
  renderer.update([major], 1900, camera, { reduced: true });
  assert.equal(sizes(4).length, 0);
  assert.equal(sizes(3).length, 0);
  pool.dispose();
  pool.geometry.dispose();
  pool.material.dispose();
});
