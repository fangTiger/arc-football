import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { assemble } from '../src/city/assemble.js';
import { classify } from '../src/city/classify.js';
import { REGISTRY } from '../src/city/registry.js';
import { NETS, TRANSFER_TOPIC, USDC } from '../src/config.js';
import { createPeriod } from '../src/venue/period.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/city/x402.json', import.meta.url)));
const [auth, , transfer] = fixture.logs;
const net = NETS.mainnet;
const address = n => '0x' + n.toString(16).padStart(40, '0');
const hash = n => '0x' + n.toString(16).padStart(64, '0');
const stamp = Number(auth.blockTimestamp) * 1000;
const hour = Math.floor(stamp / 3600000) * 3600000;
const sample = { ...assemble([auth, transfer].map(log => classify(log, REGISTRY.mainnet))).events[0] };
const event = (i, payee = address(2), at = hour + 1000) => ({
  ...sample, hash: hash(i), blockTime: at,
  payload: { ...sample.payload, payer: address(1), payee, amount: .0085, priceTag: true },
});

test('授权代付在一号机出货，传递价签、便装配色和交易引用，按 ref 去重', async () => {
  const { createVendingRules, customerAppearance } = await import('../src/venue/vending/rules.js');
  const rules = createVendingRules();
  const result = rules.reduce(rules.initialState, { events: [event(1), event(1)], now: hour + 1000 });
  assert.equal(result.actions.length, 1);
  const [sale] = result.actions;
  assert.equal(sale.machine, 0);
  assert.deepEqual(sale.ref, { tx: hash(1), logIndex: sample.idx });
  assert.ok(sale.reason);
  assert.equal(sale.priceTag, true);
  assert.equal(result.state.machines[0].last.amount, .0085);
  const look = customerAppearance(sale.payer);
  assert.deepEqual(look, customerAppearance(sale.payer.toUpperCase()));
  const colors = ['shirt', 'pants', 'skin', 'hair'];
  assert.equal(new Set(colors.map(part => look[part])).size, colors.length);
  const looks = Array.from({ length: 12 }, (_, i) => customerAppearance(address(i + 0x900)));
  assert.equal(new Set(looks.map(look => JSON.stringify(look))).size, 12);
  assert.equal(new Set(looks.map(look => look.height)).size, 2);
  assert.ok(looks.every(({ height }) => height >= .92 && height <= 1.06));
  assert.equal(rules.initialState.seen.size, 0);
});

test('第五次成为熟客，十次排队，最多六人，五分钟后队伍消失', async () => {
  const { createVendingRules, queueSize, idleMinutes } = await import('../src/venue/vending/rules.js');
  const { reduce, initialState } = createVendingRules();
  const { state, actions } = reduce(initialState, { events: Array.from({ length: 17 }, (_, i) => event(i + 1)), now: hour + 1000 });
  assert.equal(actions[3].regular, false);
  assert.equal(actions[4].regular, true);
  assert.equal(actions[4].visits, 5);
  assert.equal(actions[9].queue, true);
  assert.equal(actions[9].queueSize, 1);
  assert.equal(queueSize(state.machines[0].sales, hour + 1000), 6);
  assert.equal(queueSize(state.machines[0].sales, hour + 301000), 0);
  assert.equal(idleMinutes(state.machines[0].last, hour + 301000), 5);
});

test('真实时钟到整十分钟重排，收款方保留历史', async () => {
  const { createVendingRules } = await import('../src/venue/vending/rules.js');
  const { reduce, initialState } = createVendingRules();
  const first = reduce(initialState, { events: [event(1, address(2)), event(2, address(3))], now: hour + 1000 });
  const next = reduce(first.state, { events: [event(3, address(3)), event(4, address(3))], now: hour + 2000 });
  assert.equal(next.state.assignment[0], address(2));
  const rolled = reduce(next.state, { events: [], now: hour + 600000 });
  assert.equal(rolled.state.assignment[0], address(3));
  assert.deepEqual(rolled.state.machines[0].sales.map(row => row.ref.tx), [hash(2), hash(3), hash(4)]);
});

test('整点清零并生成营业小票，空时段仍能出小票', async () => {
  const { createVendingRules, PERIOD_MS } = await import('../src/venue/vending/rules.js');
  const { summarizeSales } = await import('../src/venue/vending/report.js');
  const { reduce, initialState } = createVendingRules();
  const { state } = reduce(initialState, { events: [event(1)], now: hour + 1000 });
  const period = createPeriod({ lengthMs: PERIOD_MS, now: () => hour + 1000, snapshot: () => summarizeSales(state.sales) });
  const completed = period.roll(hour + PERIOD_MS);
  assert.equal(completed.start, hour);
  assert.equal(completed.data.revenue, .0085);
  assert.equal(completed.data.newCustomers, 1);
  assert.equal(completed.data.regular.address, address(1));
  assert.equal(completed.data.prices[0].count, 1);
  assert.equal(reduce(state, { events: [], now: hour + PERIOD_MS }).state.sales.length, 0);
  assert.equal(summarizeSales([]).revenue, 0);
});

test('回填在留存前查询，按组配对，超过六次保留已配对记录', async () => {
  const { createVendingBackfill } = await import('../src/venue/vending/config.js');
  const calls = [];
  const authorizations = [auth, ...Array.from({ length: 50 }, (_, i) => ({ ...auth, topics: [auth.topics[0], hash(i + 1), auth.topics[2]] }))];
  const read = createVendingBackfill({ now: () => stamp + 1000, bucket: () => ({ acquire: async priority => assert.equal(priority, 'backfill') }),
    rpc: async (_, method, [filter], _timeout, bytes, remaining) => {
      calls.push(filter);
      assert.equal(method, 'eth_getLogs');
      assert.equal(filter.address, USDC);
      assert.equal(Number(filter.toBlock), fixture.block);
      assert.equal(remaining, 80000 - (calls.length - 1) * 1000);
      bytes(1000);
      if (calls.length === 1) return authorizations;
      assert.equal(filter.topics[0], TRANSFER_TOPIC);
      assert.ok(filter.topics[1].length <= 10);
      return calls.length === 2 ? [transfer] : [];
    } });
  const result = await read({ net, history: [{ block: fixture.block + 1, blockTime: stamp + 1000 }] });
  assert.equal(result.requests, 6);
  assert.equal(result.bytes, 6000);
  assert.equal(result.incomplete, true);
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].blockTime, stamp);
  assert.deepEqual(calls[0].topics, [auth.topics[0]]);
});

test('回填字节硬上限保留成功分组，并给空结果原因', async () => {
  const { createVendingBackfill } = await import('../src/venue/vending/config.js');
  const calls = [];
  const read = createVendingBackfill({ now: () => stamp + 1000, bucket: () => ({ acquire: async () => {} }),
    rpc: async (_, method, params, _timeout, bytes, remaining) => {
      calls.push(remaining);
      if (method === 'eth_blockNumber') { bytes(50); return fixture.block; }
      if (calls.length === 2) { bytes(70000); return [auth]; }
      bytes(10000);
      return [transfer];
    } });
  const result = await read({ net, history: [] });
  assert.deepEqual(calls, [80000, 79950, 9950]);
  assert.equal(result.bytes, 80000);
  assert.equal(result.incomplete, true);
  assert.equal(result.events.length, 0);
  assert.equal(result.emptyReason, 'limit');
});

test('详情懒读合并并发且命中 LRU，第二次打开只用缓存', async () => {
  const { createRunnerCache } = await import('../src/venue/vending/config.js');
  let reads = 0;
  const cache = createRunnerCache(net, { bucket: () => ({ acquire: async priority => assert.equal(priority, 'receipt') }),
    rpc: async (_, method) => { assert.equal(method, 'eth_getTransactionByHash'); reads++; return { from: address(1) }; } });
  assert.equal(reads, 0);
  assert.equal(await cache.read(hash(1)), address(1));
  assert.equal(await cache.read(hash(1)), address(1));
  assert.equal(reads, 1);
  await Promise.all(Array.from({ length: 200 }, (_, i) => cache.read(hash(i + 2))));
  assert.equal(cache.size, 200);
  assert.equal(cache.peek(hash(1)), undefined);
  await Promise.all([cache.read(hash(1)), cache.read(hash(1))]);
  assert.equal(reads, 202);
});

test('详情包含原文、六位金额与熟客次数', async () => {
  const { describeSale } = await import('../src/venue/vending/hud.js');
  const { createVendingRules } = await import('../src/venue/vending/rules.js');
  const { setLang } = await import('../src/i18n.js');
  setLang('zh');
  const { actions } = createVendingRules().reduce(undefined, { events: Array.from({ length: 5 }, (_, i) => event(i)), now: hour + 1000 });
  const detail = describeSale(actions.at(-1));
  assert.equal(detail.note, 'EIP-3009 授权代付，常见于 x402；无法判断付款方是人、脚本还是 AI；Gateway 批量结算的小额支付看不到单笔');
  assert.match(detail.detailTitle, /熟客（第 5 次）/);
  assert.ok(detail.fields.some(field => field.value === '0.008500 USDC'));
});

test('首次回填校正初始机器排行，较早交易保留正确的熟客次数', async () => {
  const { createVendingRules } = await import('../src/venue/vending/rules.js');
  const { summarizeSales } = await import('../src/venue/vending/report.js');
  const { reduce } = createVendingRules();
  const first = reduce(undefined, { events: [event(5, address(2), hour + 2000), event(6, address(3), hour + 2000)], now: hour + 2000 });
  const earlier = [1, 2, 3, 4].map(i => ({ ...event(i, address(3)), backfilled: true }));
  const { state, actions } = reduce(first.state, { events: earlier, now: hour + 3000 });
  assert.equal(state.assignment[0], address(3));
  assert.deepEqual(state.recent.map(sale => sale.visits), [1, 2, 3, 4, 5, 6]);
  assert.ok(state.recent[4].regular);
  assert.deepEqual(actions.map(sale => sale.visits), [1, 2, 3, 4]);
  assert.equal(summarizeSales(state.sales, state.machines).newCustomers, 1);
});

test('场景空闲时没有顾客，使用真实交易压测时最多渲染 12 名顾客', async t => {
  const { createInterior } = await import('../src/venue/vending/scene.js');
  const { createVendingRules } = await import('../src/venue/vending/rules.js');
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get(target, key) {
    return target[key] ?? (key.startsWith('create') ? () => gradient : () => {});
  } });
  const globals = { document: { createElement: () => ({ getContext: () => context }) },
    innerWidth: 1440, innerHeight: 900, matchMedia: () => ({ matches: true }) };
  for (const [key, value] of Object.entries(globals)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => prior ? Object.defineProperty(globalThis, key, prior) : delete globalThis[key]);
  }
  let now = hour + 1000;
  t.mock.method(Date, 'now', () => now);
  const runtime = {}, tabs = [];
  const canvas = new EventTarget();
  const scene = createInterior({ engine: { renderer: { domElement: canvas, renderLists: { dispose() {} } } },
    runtime, showTab: index => tabs.push(index), runners: { peek: () => undefined } });
  t.after(() => { scene.suspend(); scene.dispose(); });
  const rules = createVendingRules();
  const initial = rules.reduce(undefined, { events: [], now });
  scene.apply([], initial.state);
  scene.resume();
  scene.update(.05, 0);
  assert.equal(runtime.animation().active, 0);
  const targets = scene.interaction.targets();
  assert.equal(targets.length, 4, '空巷中四台机器仍然可拾取');
  assert.ok(targets.some(target => target.position.y > 3), '二层连廊有可操作的售货机');
  scene.camera.updateMatrixWorld();
  scene.scene.updateMatrixWorld(true);
  for (const [index, cabinet] of targets.entries()) {
    const screen = cabinet.localToWorld(new Vector3(0, 2.37, .56)).project(scene.camera);
    assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1, '机器屏在默认机位内可见');
    assert.ok(screen.x < .46 && screen.x > -.59, `第 ${index + 1} 台机身入口留在两侧 HUD 面板之间，横坐标 ${screen.x.toFixed(2)}`);
    const base = cabinet.localToWorld(new Vector3(0, .02, .57)).project(scene.camera);
    assert.ok(base.y > -.94, '默认机位完整包含机身底座');
    const ray = new Raycaster();
    ray.setFromCamera(screen, scene.camera);
    const [hit] = ray.intersectObjects(targets, true);
    assert.ok(hit, '从机位发出的射线击中机器屏');
    const front = ray.intersectObjects(scene.scene.children, true).find(({ object }) => object.visible &&
      object.material?.visible && !object.material.transparent);
    assert.ok(front?.object.parent === cabinet, `静态陈设没有挡住第 ${index + 1} 台机器屏：${front?.object.parent?.name} ${front?.point.toArray().map(n => n.toFixed(2)).join(',')}`);
    scene.interaction.onSelect(scene.interaction.resolve(hit));
    assert.equal(runtime.machine, index, '在 HUD 中定位到命中的机器');
  }
  assert.deepEqual(tabs, [1, 1, 1, 1], '点击机身打开机器详情页');

  const events = Array.from({ length: 44 }, (_, i) => event(i, address(1 + i % 4), now));
  const live = rules.reduce(initial.state, { events, now });
  scene.apply(live.actions, live.state, { active: true });
  let peak = 0, calls = 0, triangles = 0, sawRegular = false;
  for (let i = 0; i < 100; i++) {
    scene.update(.05, i * 50);
    peak = Math.max(peak, runtime.animation().active);
    let frameCalls = 0, frameTriangles = 0;
    scene.scene.traverseVisible(object => {
      if (object.isInstancedMesh && !object.count) return;
      if (!object.isMesh && !object.isSprite) return;
      if (object.name === 'regular-star') {
        assert.ok(object.position.y >= 2.5, '熟客星标应位于头顶上方');
        assert.ok(object.scale.x > .10 && object.scale.x < .12);
        assert.ok(Math.abs(object.material.rotation) <= .22);
        sawRegular = true;
      }
      frameCalls++;
      const geometry = object.geometry;
      frameTriangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3 * (object.count ?? 1);
    });
    calls = Math.max(calls, frameCalls);
    triangles = Math.max(triangles, frameTriangles);
  }
  assert.equal(peak, 12);
  assert.ok(sawRegular);
  assert.ok(calls <= 220);
  assert.ok(triangles <= 200000);
  now += 5 * 60_000;
  for (let i = 0; i < 30; i++) scene.update(.05, 5000 + i * 50);
  assert.equal(runtime.animation().active, 0);
  assert.equal(runtime.animation().queued, 0);
});

test('机器详情只统计本期，最近三笔按时间倒序，空期保留真实最后一笔', async () => {
  const { machineDetails } = await import('../src/venue/vending/hud.js');
  const { createVendingRules } = await import('../src/venue/vending/rules.js');
  const events = Array.from({ length: 5 }, (_, i) => event(i, address(2), hour + 1000 * i));
  const rules = createVendingRules();
  const sold = rules.reduce(undefined, { events, now: hour + 5000 }).state;
  const loaded = machineDetails(sold.machines[0]);
  assert.deepEqual({ count: loaded.count, revenue: loaded.revenue, last: loaded.last, payee: loaded.payee,
    recent: loaded.recent.map(sale => sale.ref.tx) }, {
    count: 5, revenue: .0425, last: hour + 4000, payee: address(2), recent: [hash(4), hash(3), hash(2)],
  });
  const empty = machineDetails({ ...sold.machines[0], sales: [] });
  assert.equal(empty.count, 0);
  assert.equal(empty.last, hour + 4000);
  assert.deepEqual(empty.recent, []);
});

test('重新打开已有代发方的详情时刷新缓存的 LRU 顺序', async () => {
  const { vendingHud } = await import('../src/venue/vending/hud.js');
  const { createVendingRules } = await import('../src/venue/vending/rules.js');
  const { state, actions } = createVendingRules().reduce(undefined, { events: [event(1)], now: hour + 1000 });
  let reads = 0;
  const runners = { peek: () => address(2), read: async tx => { assert.equal(tx, hash(1)); reads++; } };
  const runtime = { refresh: () => assert.fail('缓存命中不需要刷新面板') };
  const hud = vendingHud({ state, period: { start: hour }, backfill: {} }, runtime, runners);
  hud.onSelect(actions[0]);
  assert.equal(reads, 1);
});
