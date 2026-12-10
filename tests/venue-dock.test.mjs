import { isMulticall, mockMulticall } from './helpers/multicall.mjs';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import * as dock from '../src/venue/dock/filters.js';
import * as rules from '../src/venue/dock/rules.js';
import * as config from '../src/venue/dock/config.js';
import * as pairs from '../src/venue/bazaar/pairs.js';
import { decodeReceipt } from '../src/chain/anatomy.js';
import { USDC, USDC_NATIVE_LOG } from '../src/config.js';
import { runRules } from '../src/venue/rules.js';
import { createBackfill } from '../src/venue/backfill.js';
import { CONTAINER } from '../src/venue/dock/props.js';
import { createDockYard, dockSlot } from '../src/venue/dock/yard.js';
import { disposeMarket } from '../src/venue/market-scene.js';

const fixture = name => JSON.parse(readFileSync(new URL('./fixtures/dock/' + name + '.json', import.meta.url)));
const logs = fixture('logs');
const receipt = fixture('v4-receipt');
const now = Number(logs[1].blockTimestamp) * 1000;
const net = { key: 'mainnet' };

test('码头按签名解析池子、流动性和金额，跳过零流动性及伪造的 V4 日志', () => {
  const events = logs.map(log => dock.parseLiquidity(log));
  assert.deepEqual(events.map(event => event?.type), ['remove', 'add', 'add', undefined, 'remove', undefined]);
  assert.equal(events[0].pool, logs[0].topics[1]);
  assert.equal(events[0].amount0, null);
  assert.equal(events[2].pool, logs[2].address);
  assert.equal(events[2].amount1, 0x56b2f10n);
  assert.equal(events[4].ref.block, Number(logs[4].blockNumber));
  assert.equal(dock.parseLiquidity({ ...logs[0], address: logs[2].address }), null);
  assert.deepEqual(dock.DOCK_FILTERS, [{ topics: [[dock.MODIFY_V4, dock.MINT_V3, dock.BURN_V3]] }]);
  assert.ok(!JSON.stringify(dock.DOCK_FILTERS).includes(USDC_NATIVE_LOG));
});

test('V4 回执按池键顺序返回两币种的净流出，忽略同笔交易的转发', () => {
  const event = dock.parseLiquidity(logs[0]);
  const identified = pairs.receiptLiquidity(receipt, event);
  assert.deepEqual(identified, {
    pair: { token0: USDC, token1: '0x8d3aa5336633c590f04499076a390f2a32e87777', nativeUsdc: true },
    amount0: -0x2a135763f9ad6de44fcn, amount1: -0x1d246b4ce37b3634900888dn,
  });
  const transfer = receipt.logs.find(log => log.address === USDC_NATIVE_LOG);
  const opposite = { ...transfer, topics: [transfer.topics[0], transfer.topics[2], transfer.topics[1]], data: '0x' + '1'.padStart(64, '0') };
  assert.equal(pairs.receiptLiquidity({ ...receipt, logs: [...receipt.logs, opposite] }, event).amount0, identified.amount0 + 1n);
  assert.equal(pairs.receiptLiquidity({ ...receipt, logs: [...receipt.logs, { ...logs[1], logIndex: '0xffff' }] }, event), null);
});

test('小时聚合去重、保留最新事件并异步补全，换小时清空', () => {
  const events = logs.map(log => dock.parseLiquidity(log)).filter(Boolean);
  let state = runRules(rules.reduceDock, undefined, { events: [...events, events[0]], now }).state;
  assert.deepEqual([state.add, state.remove], [2, 2]);
  assert.equal(state.pools.get(events[2].pool).latest.ref.tx, events[2].ref.tx);
  const data = pairs.receiptLiquidity(receipt, events[0]);
  const result = rules.reduceDock(state, { now, events: [{ kind: 'liquidityDetails', event: events[0], ...data }] });
  assert.equal(result.actions.length, 0);
  assert.equal(result.state.pools.get(events[0].pool).latest.amount0, data.amount0);
  state = rules.reduceDock(result.state, { now: now + 3600_000, events: [] }).state;
  assert.equal(state.pools.size, 0);
});

test('堆场只取六个活跃池，其他合并，箱数限制在 0 至 16', () => {
  const rows = Array.from({ length: 9 }, (_, i) => ({ pool: String(i), add: 20 - i, remove: 0, latest: { block: i, ref: { logIndex: 0 } } }));
  const zones = rules.dockZones(rows);
  assert.equal(zones.length, 7);
  assert.deepEqual(zones.slice(0, 6).map(zone => zone.pool), ['0', '1', '2', '3', '4', '5']);
  assert.equal(zones[6].net, 39);
  assert.equal(rules.dockStack(zones[0], 'add').length, 16);
  const [balanced] = rules.dockZones([{ pool: 'a', add: 5, remove: 5 }]);
  assert.deepEqual([balanced.add, balanced.remove, balanced.net], [5, 5, 0]);
  assert.equal(rules.dockStack(balanced, 'add').length, 5);
  assert.equal(rules.dockStack(balanced, 'remove').length, 5);
});

test('回填不入队，积压超过八笔提速，超过 24 笔跳过演出', () => {
  const batch = Array.from({ length: 26 }, (_, n) => ({ n }));
  const queue = rules.queueDock([], [{ animate: false }, ...batch]);
  assert.deepEqual(queue, batch.slice(0, 24));
  assert.equal(rules.dockDuration(queue.length), 1.2);
  assert.equal(rules.dockDuration(8), 3);
});

test('回执限速按 30 秒内不同交易计数，重复交易共用请求', async () => {
  let time = 0, requests = 0;
  const get = config.createDockReceiptReader(async hash => { requests++; return hash; }, () => time);
  for (let i = 0; i < 6; i++) assert.equal(await get(String(i)), String(i));
  assert.equal(await get('0'), '0');
  assert.equal(await get('6'), undefined);
  time += 30_000;
  assert.equal(await get('6'), '6');
  assert.equal(requests, 7);
});

test('码头回填的 RPC 参数只有区块范围和事件签名', async () => {
  const read = createBackfill({
    bucket: () => ({ acquire: async () => {} }),
    rpc: async (_url, method, [filter]) => {
      assert.equal(method, 'eth_getLogs');
      assert.deepEqual(filter, { ...dock.DOCK_FILTERS[0], fromBlock: '0x1', toBlock: '0x1' });
      return [];
    },
  });
  const stats = await read({ net, topicsOnly: true, ...dock.DOCK_FILTERS[0], ...config.DOCK_BACKFILL_BUDGET, head: 1, fromBlock: 1 });
  assert.equal(stats.requests, 1);
});

test('交易解剖把两版加减流动性归入口，零 Burn 不计未识别', () => {
  for (const indices of [[0], [1], [2, 5], [3, 4]]) {
    const selected = indices.map(i => logs[i]);
    const result = decodeReceipt({ transactionHash: selected[0].transactionHash, logs: selected }, net);
    const event = selected.map(log => dock.parseLiquidity(log)).find(Boolean);
    assert.deepEqual(result.venues, ['dock']);
    assert.equal(result.unknown, 0);
    assert.deepEqual(result.steps.map(step => step.kind), [event.type === 'add' ? 'liquidityAdd' : 'liquidityRemove']);
  }
});

test('码头能直达并能在地图上聚焦港口堆场', async () => {
  const { parse } = await import('../src/place/router.js');
  const { LAYOUT } = await import('../src/world/catalog.js');
  assert.equal(parse('?place=dock', { cityEnabled: true }).place, 'dock');
  assert.equal(parse('?place=map&focus=dock', { cityEnabled: true }).focus, 'dock');
  assert.deepEqual(LAYOUT.find(item => item.id === 'dock'), {
    id: 'dock', district: 'harbor', pos: [825, -868], status: 'live', clear: 0,
  });
});

test('待演动作只推迟各自的堆高，撤箱不会扣减彩箱', () => {
  const [zone] = rules.dockZones([{ pool: 'a', add: 4, remove: 2 }]);
  const pending = new Map([['a', { add: 1, remove: 1 }]]);
  assert.deepEqual(rules.projectedCounts(zone, pending), { add: 3, remove: 1, net: 2 });
  assert.equal(rules.dockStack(zone, 'add', pending).length, 3);
  assert.equal(rules.dockStack(zone, 'remove', pending).length, 1);
});

test('撤流动性箱的箱面可见，原拾取体仍对应同一事件', context => {
  const previous = globalThis.document;
  const canvas = new Proxy({}, { get: (target, key) => target[key] ?? (() => {}) });
  globalThis.document = { createElement: () => ({ getContext: () => canvas }) };
  context.after(() => { globalThis.document = previous; });
  const scene = new THREE.Scene();
  const yard = createDockYard(scene, new THREE.MeshStandardMaterial(), new THREE.BoxGeometry(...CONTAINER));
  context.after(() => { yard.dispose(); disposeMarket(scene); });
  const latest = dock.parseLiquidity(logs[0]);
  yard.render(rules.dockZones([{ pool: latest.pool, latest, add: 0, remove: 1 }]), new Map());
  const ray = new THREE.Raycaster(dockSlot(0, 0, 'remove').add(new THREE.Vector3(0, 0, 3)), new THREE.Vector3(0, 0, -1));
  assert.equal(yard.frames.count, 1);
  assert.ok(ray.intersectObject(yard.frames).length > 0, '从正面应命中箱面');
  assert.ok(yard.frames.material.map, '撤箱实例共享警示纹理');
  const [hit] = ray.intersectObject(yard.targets[1]);
  assert.equal(yard.row(hit), latest);
});

test('“其他”两堆分别截断，箱子保留所属池子', () => {
  const rows = Array.from({ length: 6 }, (_, i) => ({ pool: String(i), add: 10, remove: 10 }));
  rows.push({ pool: 'a', add: 5, remove: 1 }, { pool: 'b', add: 1, remove: 3 });
  const zone = rules.dockZones(rows)[6];
  assert.deepEqual(rules.dockStack(zone, 'add').map(row => row.pool), ['a', 'a', 'a', 'a', 'a', 'b']);
  assert.deepEqual(rules.dockStack(zone, 'remove').map(row => row.pool), ['a', 'b', 'b', 'b']);
});

test('V4 先展示已缓存的币对，回执补全金额并写回共享 V4 缓存', async () => {
  const cache = pairs.createPairCache({ net });
  const ref = dock.parseLiquidity(logs[0]);
  const identified = pairs.receiptLiquidity(receipt, ref);
  cache.addV4(ref.pool, identified.pair);
  const cfg = config.configureDock(net, { pairs: cache, receipt: async () => receipt });
  const event = cfg.liveQuery.parse(logs[0], { now });
  assert.equal(event.pair, identified.pair);
  assert.equal(event.amount0, null);
  const { state } = rules.reduceDock(undefined, { events: [event], now });
  const [update] = await cfg.enrich(state, rules.dockZones(state.pools.values()), new AbortController().signal);
  assert.equal(update.amount0, identified.amount0);
  assert.deepEqual(cache.get(ref.pool), identified.pair);
  assert.equal(cache.knownV3Pools().has(ref.pool), false);
});

test('回填先返回链上事件，回执补全独立于回填页预算', async () => {
  let fetched = 0;
  const cfg = config.configureDock(net, {
    pairs: pairs.createPairCache({ net }),
    receipt: async () => { fetched++; return receipt; },
    fill: async options => {
      assert.equal(options.topicsOnly, true);
      assert.deepEqual(options.topics, dock.DOCK_FILTERS[0].topics);
      assert.equal(options.address, undefined);
      assert.equal(options.pageBlocks, 600);
      assert.equal(options.maxRequests, 4);
      assert.equal(options.maxBytes, 60_000);
      assert.equal(options.strictMaxBytes, true);
      assert.equal(options.keepPartialOnError, true);
      return { logs: [logs[0]], head: Number(logs[0].blockNumber), blockSeconds: .55 };
    },
  });
  const result = await cfg.backfill(null, [], { now });
  assert.equal(fetched, 0);
  assert.equal(result.events[0].amount0, null);
  const { state } = rules.reduceDock(undefined, { events: result.events, now });
  const [update] = await cfg.enrich(state, rules.dockZones(state.pools.values()), new AbortController().signal);
  assert.equal(update.event.pool, result.events[0].pool);
  assert.equal(fetched, 1);
});


test('V4 补查保留超限事件，下轮先查当前分区，再查最近流水', async () => {
  const ref = dock.parseLiquidity(logs[0]);
  let time = 0;
  const requests = [];
  const poolAt = index => '0x' + index.toString(16).padStart(64, '0');
  const cfg = config.configureDock(net, {
    pairs: pairs.createPairCache({ net, bucket: { acquire: async () => {} },
      rpc: async (_, method, [arg]) => method === 'eth_call' ? mockMulticall(arg, () => '0x') : null,
    }),
    receipt: config.createDockReceiptReader(async tx => { requests.push(tx); return null; }, () => time),
  });
  const events = Array.from({ length: 9 }, (_, i) => ({
    ...ref, block: ref.block + i, pool: poolAt(i), ref: { ...ref.ref, tx: 'tx-' + i },
  }));
  let { state } = rules.reduceDock(undefined, { events, now });
  const signal = new AbortController().signal;
  const zones = [{ pool: poolAt(0), members: [state.pools.get(poolAt(0))] }];
  const first = await cfg.enrich(state, zones, signal);
  assert.deepEqual(requests, ['tx-0', 'tx-8', 'tx-7', 'tx-6', 'tx-5', 'tx-4']);
  state = rules.reduceDock(state, { events: first, now }).state;
  assert.equal(state.unresolved.size, 3);
  await cfg.enrich(state, zones, signal);
  assert.equal(requests.length, 6);
  time += 30_000;
  await cfg.enrich(state, [{ pool: poolAt(1), members: [state.pools.get(poolAt(1))] }], signal);
  assert.deepEqual(requests.slice(6), ['tx-1', 'tx-3', 'tx-2']);
});

test('V3 查询额度恢复后补全所有同池事件及已选详情', async () => {
  const event = dock.parseLiquidity(logs[2]);
  const salt = '0x' + '12'.repeat(20);
  let time = 0, requests = 0;
  const cache = pairs.createPairCache({
    net, lookupLimit: 2, now: () => time, bucket: { acquire: async () => {} },
    rpc: async (_url, _method, [{ data }]) => {
      if (isMulticall({ data })) return '0x';
      requests++;
      return '0x' + '0'.repeat(24) + (data === '0x0dfe1681' ? '01' : '02').repeat(20);
    },
  });
  await cache.resolve({ ...event, pool: salt });
  const cfg = config.configureDock(net, { pairs: cache });
  const older = { ...event, block: event.block - 1, ref: { ...event.ref, logIndex: event.ref.logIndex + 10 } };
  let { state } = rules.reduceDock(undefined, { events: [older, event], now });
  const signal = new AbortController().signal;
  const enrich = () => cfg.enrich(state, rules.dockZones(state.pools.values()), signal);
  assert.deepEqual(await enrich(), []);
  assert.equal(requests, 2);
  time += 30_000;
  const updates = await enrich();
  state = rules.reduceDock(state, { events: updates, now }).state;
  assert.equal(state.unresolved.size, 0);
  assert.equal(requests, 4);
  assert.ok(state.recent.every(row => row.pair === cache.get(event.pool)));
  assert.equal(rules.dockDetails(state, older).pair, cache.get(event.pool));
});

test('V4 一张回执更新同池交易对，金额仍归属原始事件', async () => {
  const event = dock.parseLiquidity(logs[0]);
  const other = { ...event, block: event.block + 1, ref: { ...event.ref, tx: '0x' + '34'.repeat(32) } };
  const cfg = config.configureDock(net, {
    pairs: pairs.createPairCache({ net, bucket: { acquire: async () => {} },
      rpc: async (_, method, [arg]) => method === 'eth_call' ? mockMulticall(arg, () => '0x') : null,
    }),
    receipt: async tx => tx === event.ref.tx ? receipt : null,
  });
  let { state } = rules.reduceDock(undefined, { events: [event, other], now });
  const updates = await cfg.enrich(state, rules.dockZones(state.pools.values()), new AbortController().signal);
  state = rules.reduceDock(state, { events: updates, now }).state;
  assert.ok(state.recent.every(row => row.pair?.token0 === USDC));
  assert.equal(state.recent[0].amount0, pairs.receiptLiquidity(receipt, event).amount0);
  assert.equal(state.recent[1].amount0, null);
  assert.equal(rules.dockDetails(state, other).pair.token0, USDC);
});

test('V3 乱序回补保留最新的待查事件，额度退回时使用刚写入的共享币对', async () => {
  const event = dock.parseLiquidity(logs[2]);
  const older = { ...event, block: event.block - 1, ref: { ...event.ref, logIndex: event.ref.logIndex + 10 } };
  let { state } = rules.reduceDock(undefined, { events: [event], now });
  state = rules.reduceDock(state, { events: [older], now }).state;
  assert.equal(state.unresolved.get(event.pool), event);
  const pair = { token0: USDC, token1: '0x' + 'ab'.repeat(20) };
  const cache = pairs.createPairCache({ net, lookupLimit: 0, bucket: { acquire: async () => {} }, rpc: async () => '0x' });
  const cfg = config.configureDock(net, { pairs: cache });
  const update = cfg.enrich(state, rules.dockZones(state.pools.values()), new AbortController().signal);
  cache.addVerifiedV3(event.pool, pair);
  assert.equal((await update)[0].pair, pair);
});
