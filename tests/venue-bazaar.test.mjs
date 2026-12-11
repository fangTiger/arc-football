import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NETS, USDC } from '../src/config.js';
import { createPeriod } from '../src/venue/period.js';
import { runRules } from '../src/venue/rules.js';
import { isMulticall, mockMulticall, multicallItems } from './helpers/multicall.mjs';

const read = name => JSON.parse(readFileSync(new URL('./fixtures/city/' + name + '.json', import.meta.url)));
const fixture = read('bazaar-keys');
const module = () => import('../src/venue/bazaar/config.js');
const word = address => '0x' + address.slice(2).padStart(64, '0');
const mockPairs = ({ createPairCache }, response, calls, options = {}) => createPairCache({
  net: NETS.mainnet,
  bucket: { async acquire(priority) { assert.equal(priority, 'receipt'); } },
  async rpc(url, method, params, _timeout, _bytes, _limit, _signal, routing) {
    assert.equal(routing.immutable, true);
    await routing.gate();
    calls.push([method, params]);
    if (method === 'eth_call' && isMulticall(params[0])) {
      if (options.fallback) return '0x';
      return mockMulticall(params[0], item => response(method, [item]));
    }
    return response(method, params);
  },
  ...options,
});

test('真实 v4 和 v3 Swap 解码，v4 摊位火花按基础资产符号定色', async () => {
  const { parseSwap, createBazaarRules } = await module();
  const v4 = parseSwap(fixture.v4Swap[0]), v3 = parseSwap(fixture.v3Swap[0]);
  assert.deepEqual([v4.version, v4.pool, v4.amount0, v4.amount1, v4.tick, v4.fee],
    ['v4', '0xd2eac0e6610a2a5711efc83e314944d77541444023d42acadd07d63e6ee84640', -0x77a26795a55b96f93n, 0x9158397f0096eafac153en, 112733, 2500]);
  assert.deepEqual([v3.version, v3.pool, v3.amount0, v3.amount1, v3.tick],
    ['v3', '0x86a68d86465bcf19779454e1b4d31368740503c7', 38284n, -16720907n, 60795]);
  assert.equal(parseSwap({ ...fixture.v4Swap[0], address: v3.pool }), null);
  const { reduce } = createBazaarRules();
  const { state, actions: [action] } = runRules(reduce, undefined, { events: [v4], now: v4.at });
  assert.equal(state.stalls[0].pool, v4.pool);
  assert.equal(action.color, 'cool');
  assert.deepEqual(action.reason, { index: 0, sign: 'negative' });
  assert.equal(action.direction, 'sell');
  assert.deepEqual(action.ref, { tx: fixture.v4Swap[0].transactionHash, logIndex: 12 });
});

test('临时摊位十分钟无成交收摊，灯笼按一分钟成交数', async () => {
  const { parseSwap, createBazaarRules } = await module();
  const event = parseSwap(fixture.v4Swap[0]), { reduce } = createBazaarRules();
  const { state } = reduce(undefined, { events: [event], now: event.at });
  assert.equal(state.stalls[0].brightness, 1);
  assert.equal(reduce(state, { events: [], now: event.at + 60_000 }).state.stalls[0].brightness, 0);
  const result = runRules(reduce, state, { events: [], now: event.at + 600_000 });
  assert.equal(result.state.stalls.length, 0);
  assert.equal(result.actions[0].type, 'close');
  assert.deepEqual(result.actions[0].ref, event.ref);
});

test('cirBTC/USDC 招牌按实际 token0/token1 和小数位换算', async () => {
  const api = await module(), calls = [];
  const event = api.parseSwap(fixture.v3Swap.find(log => log.address.startsWith('0x82916bee')));
  const { token0, token1 } = fixture.v3Pairs[fixture.v3Swap[0].address];
  const cache = mockPairs(api, (_, [{ data }]) => word(data === '0x0dfe1681' ? token0 : token1), calls);
  const pair = await cache.resolve(event);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'eth_call');
  assert.deepEqual(multicallItems(calls[0][1][0].data), [
    { to: event.pool, data: '0x0dfe1681' }, { to: event.pool, data: '0xd21220a7' },
  ]);
  const sign = api.describeSwap({ ...event, pair });
  assert.equal(sign.label, 'cirBTC / USDC');
  assert.equal(sign.unit, 'USDC');
  assert.ok(Math.abs(sign.price / ((Number(event.sqrtPriceX96) / 2 ** 96) ** 2 * 100) - 1) < 1e-12);
  assert.equal(cache.knownV3Pools().has(event.pool), true);
});

test('v4 只读取一次成交收据，识别原生 USDC，未知代币只显示池编号', async () => {
  const api = await module(), calls = [];
  const event = api.parseSwap(fixture.v4Swap[0]);
  const cache = mockPairs(api, method => method === 'eth_getTransactionReceipt' ? fixture.v4SwapReceipt : null, calls);
  const [pair, repeat] = await Promise.all([cache.resolve(event), cache.resolve(event)]);
  assert.equal(pair, repeat);
  assert.deepEqual(pair, { token0: USDC, token1: '0xba5e653f7cc971856d7fe637ff46fd76f3db7777', nativeUsdc: true });
  // 池键查询拿不到结果时才读成交收据。
  assert.deepEqual(calls.map(([method]) => method), ['eth_call', 'eth_getTransactionReceipt']);
  assert.deepEqual(calls.at(-1), ['eth_getTransactionReceipt', [event.ref.tx]]);
  const sign = api.describeSwap({ ...event, pair });
  assert.equal(sign.label, '池 #d2ea');
  assert.equal(sign.unit, null);
  assert.equal(sign.price, null);
  assert.equal(sign.color, 'warm');
  assert.equal(sign.volumeUsdc, 137.92906446660132);
});

test('失败时显示池编号，缓存只保留最近使用的池子', async () => {
  const api = await module(), calls = [];
  const event = api.parseSwap(fixture.v4Swap[0]);
  const cache = mockPairs(api, () => null, calls, { capacity: 2 });
  assert.equal(api.describeSwap({ ...event, pair: await cache.resolve(event) }).label, '池 #d2ea');
  const pools = [fixture.v4Swap[1], fixture.v3Swap[0]].map(api.parseSwap);
  await cache.resolve(pools[0]);
  await cache.resolve(event);
  await cache.resolve(pools[1]);
  assert.equal(cache.size, 2);
  assert.equal(cache.has(pools[0].pool), false);
});

test('摊位五分钟重排，最多 16 个摊位与 40 人，其余并入小摊群', async () => {
  const { parseSwap, createBazaarRules } = await module();
  const event = parseSwap(fixture.v4Swap[0]), { reduce } = createBazaarRules();
  const at = Math.floor(event.at / 300_000) * 300_000;
  const events = Array.from({ length: 60 }, (_, i) => ({ ...event, at, sender: String(i), pool: String(i % 20),
    ref: { ...event.ref, logIndex: i } }));
  const { state } = reduce(undefined, { events, now: at });
  assert.equal(state.stalls.length, 16);
  assert.equal(state.cluster.pools.length, 4);
  assert.equal(state.stalls.reduce((n, stall) => n + stall.crowd, state.cluster.crowd), 40);
  const pool = state.cluster.pools[0];
  const extra = [{ ...event, pool, at: at + 299_000, ref: { ...event.ref, logIndex: 99 } }];
  const next = reduce(state, { events: extra, now: at + 299_000 }).state;
  assert.equal(next.stalls.some(stall => stall.pool === pool), false);
  assert.equal(reduce(next, { events: [], now: at + 300_000 }).state.stalls[0].pool, pool);
});

test('换夜时记分牌清零并保留完整榜单数据', async () => {
  const api = await module(), rules = api.createBazaarRules();
  const event = api.parseSwap(fixture.v3Swap[0]);
  event.pair = fixture.v3Pairs[event.pool];
  let state = rules.reduce(undefined, { events: [event], now: event.at }).state;
  const period = createPeriod({ lengthMs: api.NIGHT_MS, now: () => event.at,
    snapshot: bounds => api.summarizeBazaar(state, bounds, { net: NETS.mainnet, url: 'https://example.test/' }) });
  const end = period.current.end;
  period.roll(end);
  state = rules.reduce(state, { events: [], now: end }).state;
  assert.equal(state.night.count, 0);
  const report = period.history[0].data;
  assert.equal(report.trades[0].count, 1);
  assert.ok(report.volumeUsdc > 0);
  assert.equal(report.changes[0].change, 0);
  assert.equal(report.newStalls[0].pool, event.pool);
  assert.equal(report.busiestMinute.count, 1);
  assert.deepEqual(report.blocks, [event.block, event.block]);
});

test('退回单项模式后币对识别窗口最多读取八次，下一窗口可继续识别', async () => {
  const api = await module(), calls = [];
  let now = 0;
  const sample = api.parseSwap(fixture.v3Swap[0]);
  const { token0, token1 } = fixture.v3Pairs[sample.pool];
  const cache = mockPairs(api, (_, [{ data }]) => word(data === '0x0dfe1681' ? token0 : token1), calls,
    { lookupLimit: 8, now: () => now, fallback: true });
  const events = Array.from({ length: 5 }, (_, i) => ({ ...sample, pool: '0x' + String(i + 1).padStart(40, '0') }));
  assert.equal((await Promise.all(events.map(event => cache.resolve(event)))).filter(Boolean).length, 4);
  assert.equal(calls.filter(([, [call]]) => !isMulticall(call)).length, 8);
  assert.equal(cache.has(events[4].pool), false);
  now = 30_001;
  assert.deepEqual(await cache.resolve(events[4]), { token0, token1 });
});

test('夜市专属查询和地图抽样共用单个合并过滤条件', async () => {
  const { configureBazaar } = await module();
  const { SWAP_V3, SWAP_V4 } = await import('../src/venue/bazaar/filters.js');
  const { liveQuery, mapSample } = configureBazaar(NETS.mainnet);
  assert.deepEqual(liveQuery.filters, [{ topics: [[SWAP_V4, SWAP_V3]] }]);
  assert.equal(mapSample.filters, liveQuery.filters);
  assert.equal(mapSample.matches({ ...fixture.v4Swap[0], address: fixture.v3Swap[0].address }), false);
});

test('夜市查询不等待币对，识别后原地更新招牌、流水和金额', { timeout: 1000 }, async () => {
  const api = await module();
  const { createLiveQuery } = await import('../src/venue/live-query.js');
  const log = fixture.v3Swap[0], pair = fixture.v3Pairs[log.address];
  const at = api.parseSwap(log).at;
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  const calls = [];
  const pairs = mockPairs(api, async (_, [{ data }]) => {
    await waiting;
    return word(data === '0x0dfe1681' ? pair.token0 : pair.token1);
  }, calls);
  const { liveQuery: query, rules } = api.configureBazaar(NETS.mainnet, { pairs });
  let result, enriched, timer, poll, head = Number(log.blockNumber), requests = 0;
  const updated = new Promise(resolve => { enriched = resolve; });
  const live = createLiveQuery({
    net: NETS.mainnet, query, head: () => head, now: () => at,
    rpc: async () => requests++ === 0 ? [log, { ...log, logIndex: '0xff' }] : [],
    bucket: { async acquire() {} },
    setTimeout(callback, ms) { poll = callback; timer = ms; },
    apply(events, now) {
      result = runRules(rules.reduce, result?.state, { events, now });
      if (events[0]?.kind === 'pair') enriched();
    },
  });
  try {
    const parsed = query.parse(log, { now: at, defer() {} });
    assert.equal(parsed?.pair, null);
    await live.start();
    assert.equal(live.status().requests, 1);
    assert.equal(timer, 12_000);
    assert.equal(result.state.recent.length, 2);
    assert.equal(result.state.stalls[0].last.label, '池 #86a6');
    assert.equal(result.state.night.volumeUsdc, 0);
    head++;
    await poll();
    assert.equal(live.status().cursor, head);
    assert.equal(live.status().requests, 2);
    assert.equal(result.state.stalls[0].last.pair, null);
    release();
    await updated;
    assert.deepEqual(result.actions, []);
    assert.equal(result.state.night.count, 2);
    assert.equal(result.state.stalls[0].last.label, 'cirBTC / USDC');
    assert.ok(result.state.night.volumeUsdc > 0);
    assert.equal(result.state.night.volumeUsdc, result.state.recent[0].volumeUsdc * 2);
    assert.ok(result.state.recent.every(row => row.pair === result.state.stalls[0].last.pair));
    assert.deepEqual(query.parse(log, { now: at }).pair, pair);
    assert.equal(calls.length, 1);
  } finally {
    live.stop();
    release();
  }
});

test('夜市每轮最多安排八个新池子的后台识别', async () => {
  const { configureBazaar } = await module();
  const { createLiveQuery } = await import('../src/venue/live-query.js');
  const log = fixture.v3Swap[0];
  const logs = Array.from({ length: 9 }, (_, i) => ({
    ...log, address: '0x' + String(i + 1).padStart(40, '0'), logIndex: '0x' + i.toString(16),
  }));
  const attempts = [], applied = [];
  const pairs = {
    get: () => undefined,
    async resolve(event) { attempts.push(event.pool); return null; },
  };
  const { liveQuery: query } = configureBazaar(NETS.mainnet, { pairs });
  const live = createLiveQuery({
    net: NETS.mainnet, query, head: () => Number(log.blockNumber),
    rpc: async () => logs, bucket: { async acquire() {} },
    apply(events) { applied.push(...events); },
  });
  try {
    await live.start();
    assert.equal(applied.slice(0, logs.length).filter(event => event.pairPending).length, 8);
    assert.deepEqual(attempts, logs.slice(0, 8).map(entry => entry.address));
  } finally {
    live.stop();
  }
});

test('v4 先按池编号查池键，调仓交易的回执推不出时也能认出交易对', async () => {
  const api = await import('../src/venue/bazaar/pairs.js'), calls = [];
  const pool = '0x74a865613b93f362d7cc09d338dfce0043ed2af45756e7e5e22eea17f46ed04c';
  // 12-08 主网 poolKeys 实测返回：currency0 某代币、currency1 USDC、费率 9000、tickSpacing 90、无 hook。
  const key = '0x' + ['10dedcbc9601aec2a941edbb4d13fca7fc820f38', '3600000000000000000000000000000000000000']
    .map(word => word.padStart(64, '0')).join('') + '2328'.padStart(64, '0') + '5a'.padStart(64, '0') + '0'.repeat(64);
  const cache = mockPairs(api, method => method === 'eth_call' ? key : null, calls);
  const pair = await cache.resolve({ version: 'v4', pool, ref: { tx: '0x1', logIndex: 1 } });
  assert.deepEqual(pair, { token0: '0x10dedcbc9601aec2a941edbb4d13fca7fc820f38', token1: USDC, nativeUsdc: false });
  assert.equal(calls.length, 1);
  assert.deepEqual(multicallItems(calls[0][1][0].data), [{
    to: api.V4_POSITION_MANAGER, data: '0x86b6be7d' + pool.slice(2, 52) + '0'.repeat(14),
  }]);
  assert.equal(api.poolKeyPair('0x' + '0'.repeat(320)), null);
  assert.deepEqual(api.poolKeyPair('0x' + '0'.repeat(64) + 'ab'.repeat(20).padStart(64, '0')),
    { token0: USDC, token1: '0x' + 'ab'.repeat(20), nativeUsdc: true });
});

test('交易对和位数共用八次批量请求额度，第九批等到额度恢复后完整发出', async () => {
  const api = await module(), calls = [];
  let clock = 0, advance, waitStarted;
  const waiting = new Promise(resolve => { waitStarted = resolve; });
  const cache = mockPairs(api, (_, [{ data }]) => data === '0x313ce567' ? '0x' + '8'.padStart(64, '0')
    : word(data === '0x0dfe1681' ? USDC : '0x' + 'ab'.repeat(20)), calls, {
    now: () => clock,
    // 第一批取得全局令牌时已过去 5 秒，滚动窗口应从实际发出时算起。
    bucket: { async acquire() { clock = Math.max(clock, 5_000); } },
    waitForBatch(ms) {
      assert.equal(ms, 30_000);
      return new Promise(resolve => {
        advance = () => { clock += ms; resolve(); };
        waitStarted();
      });
    },
  });
  const addr = index => '0x' + index.toString(16).padStart(40, '0');
  const pools = Array.from({ length: 160 }, (_, i) => cache.resolve({ version: 'v3', pool: addr(i + 1) }));
  const last = addr(161);
  const details = cache.resolveDecimals(last);
  await Promise.race([waiting, details.then(() => assert.fail('第九批提前发出'))]);
  assert.equal(calls.length, 8);
  assert.ok(calls.every(([, [call]]) => multicallItems(call.data).length === 40));
  assert.equal(cache.getDecimals(last), undefined);
  advance();
  assert.equal(await details, 8);
  assert.ok((await Promise.all(pools)).every(pair => pair?.token0 === USDC));
  assert.deepEqual(multicallItems(calls[8][1][0].data), [{ to: last, data: '0x313ce567' }]);
});

test('池与位数遇到整批失败时都不缓存，下一轮仍可识别', async () => {
  const api = await module(), calls = [];
  const { pool, version } = api.parseSwap(fixture.v3Swap[0]);
  let failed = true;
  const cache = mockPairs(api, (_, [{ data }]) => {
    if (failed) throw new Error('模拟限流');
    if (data === '0x313ce567') return '0x' + '8'.padStart(64, '0');
    return word(data === '0x0dfe1681' ? USDC : pool);
  }, calls);
  await Promise.all([cache.resolve({ pool, version }), cache.resolveDecimals(pool)]);
  assert.equal(cache.has(pool), false);
  assert.equal(cache.getDecimals(pool), undefined);
  failed = false;
  assert.deepEqual(await Promise.all([cache.resolve({ pool, version }), cache.resolveDecimals(pool)]), [
    { token0: USDC, token1: pool }, 8,
  ]);
});

test('V4 批量请求暂时失败时不读回执，成功批次查无池键时仍读回执', async () => {
  const api = await module(), calls = [];
  const event = api.parseSwap(fixture.v4Swap[0]);
  let failed = true;
  const cache = mockPairs(api, method => {
    if (method === 'eth_getTransactionReceipt') return fixture.v4SwapReceipt;
    if (failed) throw new Error('模拟限流');
    return null;
  }, calls);
  await cache.resolve(event);
  assert.equal(cache.has(event.pool), false);
  assert.deepEqual(calls.map(([method]) => method), ['eth_call']);
  failed = false;
  assert.equal((await cache.resolve(event)).token0, USDC);
  assert.deepEqual(calls.map(([method]) => method), ['eth_call', 'eth_call', 'eth_getTransactionReceipt']);
});
