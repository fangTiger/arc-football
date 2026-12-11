import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Raycaster, Vector2, Vector3 } from 'three';
import { NETS, USDC } from '../src/config.js';
import { createInterior } from '../src/venue/keys/scene.js';
import { keyPosition } from '../src/venue/keys/shop.js';
import { createPeriod } from '../src/venue/period.js';
import { runRules } from '../src/venue/rules.js';
import { Element } from './helpers/dom.mjs';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/city/bazaar-keys.json', import.meta.url)));
const module = () => import('../src/venue/keys/config.js');
const fx = '0xe2e5f173576b513d994073ccbdacbe027d43dfe6';

test('扩大后的钥匙铺在默认机位显示两个侧翼，授权墙保留拾取', async t => {
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      return target[key] ?? (() => {});
    },
  });
  const globals = { document: { createElement: tag => tag === 'canvas' ? { getContext: () => ctx } : new Element(tag) },
    matchMedia: () => ({ matches: true }), innerWidth: 1440, innerHeight: 900 };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const interior = createInterior({ markTransaction() {} });
  t.after(() => interior.dispose());
  const { camera, scene, interaction } = interior;
  scene.updateMatrixWorld(true);
  const bounds = new Box3();
  let floorArea = 0;
  scene.traverse(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh) return;
    bounds.setFromObject(mesh);
    const { x, y, z } = bounds.getSize(new Vector3());
    if (y < .1 && bounds.max.y < .04) floorArea = Math.max(floorArea, x * z);
  });
  assert.ok(floorArea >= 360, '店堂地面应达到原来的两倍');
  camera.updateMatrixWorld(true);
  const wing = x => new Vector3(x, 2, -2).project(camera);
  for (const x of [-9, 9]) {
    const point = wing(x);
    assert.ok(Math.abs(point.x) < .9 && Math.abs(point.y) < .8, '侧翼应落在默认画幅内');
  }
  const { parseApproval } = await module();
  const record = { ...parseApproval(fixture.approval[0]), type: 'grind', teeth: 8, ring: USDC };
  interior.apply([], { topSpenders: [], wall: [record], recent: [] }, { active: false });
  interior.update(0, 0);
  scene.updateMatrixWorld(true);
  const [x, y, z] = keyPosition(0);
  const lock = new Vector3(x + .27, y - .02, z + .02).project(camera);
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2(lock.x, lock.y), camera);
  assert.ok(ray.intersectObjects(interaction.targets()).some(hit => interaction.resolve(hit)?.value === record),
    '从拉远机位射出的射线仍应命中真实授权');
});

test('真实 USDC、Permit2 授权解码与 EURC 过滤', async () => {
  const { parseApproval } = await module();
  const usdc = parseApproval(fixture.approval[0]);
  assert.deepEqual([usdc.token, usdc.owner, usdc.spender, usdc.amount, usdc.expiration],
    [USDC, '0xc86896c22c0eeadc1900f6a2e4f9f207d68fb8be', '0x4cd00e387622c35bddb9b4c962c136462338bc31', 0x7ed19n, null]);
  // 样本的 ERC-20 日志均为 USDC，用同一 ABI 构造 EURC 用例。
  const eurc = parseApproval({ ...fixture.approval[0], address: '0xbef5f6d51cb62b58e6a8f77868681825c6fe21c1' });
  assert.equal(eurc.token, '0xbef5f6d51cb62b58e6a8f77868681825c6fe21c1');
  const permit = parseApproval(fixture.permit2Approval[0]);
  assert.deepEqual([permit.permit2, permit.owner, permit.token, permit.spender, permit.amount, permit.expiration],
    [true, '0x5a2b4b07ca0fc5612cb358e0c0360ae41bdc3c31', '0xba5e653f7cc971856d7fe637ff46fd76f3db7777',
      '0x4fca4a51ab4f23a7447b3284fbd7d73289a89fb1', (1n << 160n) - 1n, 0xffffffffffff]);
});

test('无限授权产生万能钥匙并提示通用安全说明', async () => {
  const { parseApproval, createKeysRules } = await module();
  const event = { ...parseApproval(fixture.approval[0]), amount: (1n << 256n) - 1n };
  const { state, actions: [action] } = runRules(createKeysRules().reduce, undefined, { events: [event], now: event.at });
  assert.equal(action.type, 'master');
  assert.equal(action.teeth, 12);
  assert.match(state.safetyTip, /区块浏览器/);
  assert.doesNotMatch(state.safetyTip, /0x[0-9a-f]+/i);
});

test('零额度回收，齿数在十次幂边界精确计算', async () => {
  const { parseApproval, createKeysRules, keyTeeth } = await module();
  const event = { ...parseApproval(fixture.approval[0]), amount: 0n };
  const { state, actions: [action] } = runRules(createKeysRules().reduce, undefined, { events: [event], now: event.at });
  assert.equal(action.type, 'recycle');
  assert.equal(state.shift.recycled, 1);
  assert.deepEqual([0n, 1n, 10n, 11n, 10n ** 11n, 10n ** 11n + 1n, 10n ** 30n].map(keyTeeth), [1, 1, 1, 2, 11, 12, 12]);
});

test('Permit2 详情保留到期时间、链上出处和通用撤销说明，过期或为零的沙漏为空', async () => {
  const { parseApproval, createKeysRules, describeKey } = await module();
  const permit = parseApproval(fixture.permit2Approval[0]), { reduce } = createKeysRules();
  const action = reduce(undefined, { events: [permit], now: permit.at }).actions[0];
  const detail = describeKey(action, NETS.mainnet, permit.at);
  assert.deepEqual([detail.owner, detail.token, detail.spender, detail.amount, detail.expiration, detail.tx],
    [permit.owner, action.tokenLabel, permit.spender, '无限', permit.expiration, permit.ref.tx]);
  assert.match(detail.guide, /撤销授权/);
  assert.equal(detail.explorer, NETS.mainnet.tx + permit.ref.tx);
  assert.equal(detail.hourglassEmpty, false);
  assert.equal(describeKey(action, NETS.mainnet, permit.expiration * 1000).hourglassEmpty, true);
  assert.equal(describeKey({ ...action, expiration: 0 }, NETS.mainnet, permit.at).hourglassEmpty, true);
});

test('FxEscrow 与夜市联动只广播轻量提示，十秒内最多一次', async () => {
  const { parseApproval, createKeysRules, publishKeyHints, V4_MANAGER } = await module();
  const event = parseApproval(fixture.permit2Approval[0]);
  const pool = fixture.v3Swap[0].address;
  const { reduce } = createKeysRules();
  const emitted = [], emit = (...args) => emitted.push(args);
  const spenders = [fx, V4_MANAGER, V4_MANAGER, pool];
  const times = [0, 9999, 10_000, 20_000];
  let state;
  spenders.forEach((spender, i) => {
    const now = event.at + times[i];
    const result = reduce(state, { now, knownPools: new Set([pool]), events: [{ ...event, at: now, spender, ref: { ...event.ref, logIndex: i } }] });
    state = result.state;
    publishKeyHints(result.actions, emit);
  });
  assert.deepEqual(emitted, [['keys.hint', { place: 'fx' }], ['keys.hint', { place: 'bazaar', pool: V4_MANAGER }],
    ['keys.hint', { place: 'bazaar', pool }]]);
});

test('按次数保留前八个被授权方，钥匙墙超 300 把覆盖最旧', async () => {
  const { parseApproval, createKeysRules } = await module();
  const event = parseApproval(fixture.approval[0]);
  const events = Array.from({ length: 301 }, (_, i) => ({ ...event, spender: i % 2 ? fx : '0x' + (i % 22).toString(16).padStart(40, '0'),
    ref: { ...event.ref, logIndex: i } }));
  const { state } = createKeysRules().reduce(undefined, { events, now: event.at });
  assert.equal(state.wall.length, 300);
  assert.equal(state.wall[0].ref.logIndex, 1);
  assert.equal(state.topSpenders.length, 8);
  assert.equal(state.topSpenders[0].role, 'FxEscrow');
});

test('换时段清零，上一版安全小报保留比例与区块范围', async () => {
  const api = await module(), rules = api.createKeysRules();
  const event = api.parseApproval(fixture.permit2Approval[0]);
  let state = rules.reduce(undefined, { events: [event], now: event.at }).state;
  const period = createPeriod({ lengthMs: api.SHIFT_MS, now: () => event.at,
    snapshot: bounds => api.summarizeKeys(state, bounds, { net: NETS.mainnet, url: 'https://example.test/' }) });
  const end = period.current.end;
  period.roll(end);
  state = rules.reduce(state, { events: [], now: end }).state;
  assert.equal(state.shift.made, 0);
  const report = period.history[0].data;
  assert.deepEqual([report.made, report.unlimitedRatio, report.recycledRatio, report.blocks], [1, 1, 0, [event.block, event.block]]);
  assert.equal(report.topSpender.address, event.spender);
  assert.equal(report.network, NETS.mainnet.name);
});

test('钥匙铺合并地址和签名，查询与抽样都拒绝不匹配的组合', async () => {
  const { configureKeys, parseApproval } = await module();
  const { APPROVAL, PERMIT2, PERMIT2_APPROVAL } = await import('../src/venue/keys/filters.js');
  const { liveQuery, mapSample } = configureKeys(NETS.mainnet);
  assert.equal(liveQuery.intervalMs, 12_000);
  assert.deepEqual(liveQuery.filters, [{
    address: [USDC, '0xbef5f6d51cb62b58e6a8f77868681825c6fe21c1', PERMIT2],
    topics: [[APPROVAL, PERMIT2_APPROVAL]],
  }]);
  assert.equal(mapSample.filters, liveQuery.filters);
  const crossed = [{ ...fixture.approval[0], address: PERMIT2 }, { ...fixture.permit2Approval[0], address: USDC }];
  for (const log of crossed) {
    assert.equal(parseApproval(log), null);
    assert.equal(mapSample.matches(log), false);
  }
});

test('额度超过一万亿枚为无限额，阈值按代币精度计算', async () => {
  const { parseApproval, createKeysRules } = await module();
  const event = parseApproval(fixture.approval[0]);
  const { reduce } = createKeysRules();
  const type = amount => reduce(undefined, { events: [{ ...event, amount }], now: event.at }).actions[0].type;
  assert.equal(type(10n ** 18n), 'grind');
  assert.equal(type(10n ** 18n + 1n), 'master');
});

test('暂缓显示按交易和日志索引匹配，只统计仍在墙面数据中的授权', async () => {
  const { projectKeyWall } = await import('../src/venue/keys/presentation.js');
  const row = (tx, logIndex, type = 'grind') => ({ ref: { tx, logIndex }, type });
  const keys = [row('a', 0), row('a', 1, 'master'), row('b', 0), row('b', 1)];
  const wall = Object.freeze([...keys]);
  assert.deepEqual(projectKeyWall(wall, row('a', 1, 'master'),
    [row('b', 0), row('b', 0), row('c', 0), row('b', 1, 'recycle')]),
  { keys: [keys[3], keys[0]], deferred: 2 });
});

test('授权先磨后飞，飞完才挂到第 0 格，繁忙时两段都缩短', async () => {
  const { keyTiming, keyPhase, projectKeyWall } = await import('../src/venue/keys/presentation.js');
  const previous = { type: 'master', ref: { tx: 'a', logIndex: 0 } };
  const next = { type: 'grind', ref: { tx: 'a', logIndex: 1 } };
  const rows = [previous, next];
  const timing = keyTiming(next, 0);
  assert.equal(timing.fly, 800);
  for (const [elapsed, phase] of [[0, 'grind'], [timing.grind, 'fly'], [timing.grind + timing.fly - 1, 'fly']]) {
    assert.equal(keyPhase(next, timing, elapsed), phase);
    assert.deepEqual(projectKeyWall(rows, next, []), { keys: [previous], deferred: 1 });
  }
  assert.equal(keyPhase(null, timing, timing.grind + timing.fly), 'idle');
  assert.deepEqual(projectKeyWall(rows, null, []), { keys: [next, previous], deferred: 0 });
  const busy = keyTiming(next, 25);
  assert.ok(busy.grind < timing.grind && busy.fly < timing.fly);
  const recycle = { type: 'recycle' };
  assert.equal(keyPhase(recycle, keyTiming(recycle, 0), 600), 'recycle');
});

test('离开场所清空当前动作和队列后，三笔待播授权立即补挂', async () => {
  const { projectKeyWall } = await import('../src/venue/keys/presentation.js');
  const rows = [0, 1, 2].map(logIndex => ({ type: 'grind', ref: { tx: 'a', logIndex } }));
  assert.deepEqual(projectKeyWall(rows, null, rows), { keys: [], deferred: 3 });
  assert.deepEqual(projectKeyWall(rows, null, []), { keys: [...rows].reverse(), deferred: 0 });
});
