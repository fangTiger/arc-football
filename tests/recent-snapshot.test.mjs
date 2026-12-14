import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadRecentSnapshot } from '../src/chain/recent-snapshot.js';
import { parsePost, reducePost } from '../src/venue/post/rules.js';
import { postIn } from './fixtures/recent.mjs';

const now = 1_800_000_000_000;
const coverage = { fromBlock: 880, toBlock: 1000, fromMs: now - 60_000, toMs: now, minutes: 1 };
const base = { version: 1, net: 'mainnet', generatedAt: now, scope: 'post', coverage, events: [] };
const load = (scope, body, options) => loadRecentSnapshot('mainnet', scope, { now: () => now,
  fetch: async () => Response.json(body), ...options });

test('近期快照校验版本、网络、scope、年龄和覆盖窗口', async () => {
  assert.deepEqual(await load('post', base), base);
  for (const patch of [{ version: 2 }, { net: 'testnet' }, { scope: 'map' }, { generatedAt: now - 300_001 },
    { coverage: { ...coverage, minutes: 10 } }, { coverage: null }]) {
    assert.equal(await load('post', { ...base, ...patch }), undefined);
  }
  let fetches = 0;
  const fetch = () => fetches++;
  assert.equal(await loadRecentSnapshot('testnet', 'post', { fetch }), undefined);
  assert.equal(await loadRecentSnapshot('mainnet', 'map', { fetch }), undefined);
  assert.equal(fetches, 0);
});

test('近期快照超时终止单次请求，忽略晚到的成功响应', async () => {
  let respond, signal, requests = 0;
  const pending = load('post', null, { timeoutMs: 15, fetch: (url, request) => {
    requests++;
    assert.equal(url, '/api/recent?venue=post');
    signal = request.signal;
    return new Promise(resolve => { respond = resolve; });
  } });
  assert.equal(await pending, undefined);
  assert.ok(signal.aborted);
  respond(Response.json(base));
  assert.equal(requests, 1);
});

test('近期快照还原邮局事件金额，回放与实时复用稳定 ID 去重', async () => {
  const event = parsePost(postIn(999, now), now);
  const encoded = JSON.parse(JSON.stringify(event, (_key, value) => typeof value === 'bigint' ? value.toString() : value));
  const snapshot = await load('post', { ...base, scope: 'post', coverage, events: [encoded] });
  assert.deepEqual(snapshot.events, [{ ...event, animate: false }]);
  const replay = reducePost(undefined, { events: snapshot.events, now });
  const live = reducePost(replay.state, { events: [event], now });
  assert.equal(live.state.shift.in, 1);
  assert.equal(live.actions.length, 0);
});

test('近期快照还原造币厂的日志金额，拒绝不属于该场所的事件', async () => {
  const now = Date.now();
  const coverage = { fromBlock: 1, toBlock: 120, fromMs: now - 60_000, toMs: now, minutes: 1 };
  const event = { kind: 'mint', block: 120, blockTime: now, hash: '0x' + 'a'.repeat(64),
    idx: 0, address: '0x' + 'b'.repeat(40), payload: { symbol: 'USDC', amount: 1,
      amountRaw: '1000000', to: '0x' + 'b'.repeat(40), minter: '0x' + 'b'.repeat(40), reason: 'backfill' } };
  const read = value => loadRecentSnapshot('mainnet', 'mint', { now: () => now,
    fetch: async () => Response.json({ version: 1, net: 'mainnet', scope: 'mint', generatedAt: now, coverage, events: [value] }) });
  const snapshot = await read(event);
  assert.equal(snapshot?.events[0].payload.amountRaw, 1000000n);
  assert.equal(snapshot.events[0].animate, false);
  assert.equal(await read({ ...event, kind: 'vault' }), undefined);
  assert.equal(await read({ ...event, payload: { ...event.payload, amountRaw: 1000000 } }), undefined);
});

test('近期快照与后续日志使用同一笔成交或授权的稳定标识去重', async () => {
  const { extendedRecentFixtures } = await import('./fixtures/recent.mjs');
  const { createBazaarRules } = await import('../src/venue/bazaar/rules.js');
  const { createKeysRules } = await import('../src/venue/keys/rules.js');
  const now = Date.now();
  const coverage = { fromBlock: 1, toBlock: 120, fromMs: now - 60_000, toMs: now, minutes: 1 };
  const fixtures = extendedRecentFixtures(120, now);
  for (const [scope, rules, count] of [
    ['bazaar', createBazaarRules(), state => state.night.count],
    ['keys', createKeysRules(), state => state.shift.made],
  ]) {
    const events = fixtures.find(value => value.id === scope).events;
    const decoded = await loadRecentSnapshot('mainnet', scope, { now: () => now,
      fetch: async () => Response.json({ version: 1, net: 'mainnet', scope, generatedAt: now, coverage, events }) });
    const first = rules.reduce(rules.initialState, { events: decoded.events, now }).state;
    assert.equal(count(first), 1, scope);
    const replayed = rules.reduce(first, { events: decoded.events, now }).state;
    assert.equal(count(replayed), 1, scope);
  }
});

test('已加载交易所快照只缓存真实新池摘要，到龄后隐藏', async () => {
  const { recentCityActivity } = await import('../src/chain/recent-city-activity.js');
  const { parseInitialize } = await import('../src/venue/exchange/filters.js');
  const { listingLog } = await import('./fixtures/exchange/logs.mjs');
  const { broadcastText } = await import('../src/world/broadcast-text.js');
  const event = parseInitialize(listingLog(999, 0, now - 1000), { now });
  const encoded = JSON.parse(JSON.stringify(event, (_key, value) => typeof value === 'bigint' ? value.toString() : value));
  const snapshot = await load('exchange', { ...base, scope: 'exchange', events: [encoded] });
  assert.equal(snapshot?.events[0].animate, false);
  const activity = recentCityActivity('exchange', now);
  assert.equal(activity?.at, now - 1000);
  assert.equal(broadcastText(activity.entry, 'zh', true, false), '新流动性池');
  assert.equal(broadcastText(activity.entry, 'en', true, false), 'New liquidity pool');
  assert.equal(recentCityActivity('exchange', now + 599_000), null);
});


test('场所快照接受一小时覆盖，保持快照年龄和覆盖容差各自独立', async () => {
  const hour = { fromBlock: 1, toBlock: 7200, fromMs: now - 3_600_000, toMs: now, minutes: 60 };
  assert.deepEqual((await load('post', { ...base, coverage: hour }))?.coverage, hour);
  assert.equal(await load('post', { ...base, coverage: hour, generatedAt: now - 300_001 }), undefined);
  const long = { ...hour, fromMs: now - 3_960_000, minutes: 66 };
  assert.equal(await load('post', { ...base, coverage: long }), undefined);
});

test('合并预取复用已加载场所，并为缺失和超过三分钟的快照回退', async () => {
  const { prefetchRecentSnapshots, loadVenueSnapshot } = await import('../src/chain/recent-snapshot.js');
  let time = now;
  const requests = [];
  const fetch = async (url, options) => {
    requests.push([url, options.priority]);
    if (url.endsWith('all')) return Response.json({
      version: 1, net: 'mainnet', scope: 'all', venues: { post: base, dock: { ...base, scope: 'mint' } },
    });
    return Response.json({ ...base, scope: url.split('=').at(-1), generatedAt: time,
      coverage: { ...coverage, fromMs: time - 60_000, toMs: time } });
  };
  const options = { fetch, now: () => time };
  const pending = prefetchRecentSnapshots('mainnet', options);
  const value = await loadVenueSnapshot('mainnet', 'post', { ...options, waitForPrefetch: true });
  await pending;
  assert.equal(value?.fetchedAt, now);
  assert.equal(value?.coverage.toBlock, coverage.toBlock);
  assert.equal((await loadVenueSnapshot('mainnet', 'post', { ...options, allowSingle: false }))?.fetchedAt, now);
  assert.equal(await loadVenueSnapshot('mainnet', 'gallery', { ...options, allowSingle: false }), undefined);
  assert.equal((await loadVenueSnapshot('mainnet', 'dock', options))?.scope, 'dock');
  time += 180_001;
  assert.equal((await loadVenueSnapshot('mainnet', 'post', options))?.generatedAt, time);
  assert.deepEqual(requests, [['/api/recent?venue=all', 'low'], ['/api/recent?venue=dock', undefined],
    ['/api/recent?venue=post', undefined]]);
});

test('深链等待预取超时后发单场所请求，预取仍可完成', async () => {
  const { prefetchRecentSnapshots, loadVenueSnapshot } = await import('../src/chain/recent-snapshot.js');
  let finish;
  const prefetched = { ...base, scope: 'mint' };
  const pending = prefetchRecentSnapshots('mainnet', { now: () => now, fetch: () => new Promise(resolve => { finish = resolve; }) });
  const value = await loadVenueSnapshot('mainnet', 'mint', { now: () => now, waitForPrefetch: true, waitMs: 15,
    fetch: async url => { assert.equal(url, '/api/recent?venue=mint'); return Response.json(prefetched); } });
  assert.equal(value?.scope, 'mint');
  finish(Response.json({ version: 1, net: 'mainnet', scope: 'all', venues: { mint: prefetched } }));
  await pending;
});
