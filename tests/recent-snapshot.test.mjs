import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadRecentSnapshot } from '../src/chain/recent-snapshot.js';
import { parsePost, reducePost } from '../src/venue/post/rules.js';
import { postIn, tenMinuteCoverage } from './fixtures/recent.mjs';

const now = 1_800_000_000_000;
const coverage = { fromBlock: 880, toBlock: 1000, fromMs: now - 60_000, toMs: now, minutes: 1 };
const base = { version: 1, net: 'mainnet', generatedAt: now, scope: 'map', venues: { post: { ...coverage, count: 2 } } };
const load = (scope, body, options) => loadRecentSnapshot('mainnet', scope, { now: () => now,
  fetch: async () => Response.json(body), ...options });

test('近期快照校验版本、网络、scope、年龄和覆盖窗口', async () => {
  assert.deepEqual(await load('map', base), base);
  for (const patch of [{ version: 2 }, { net: 'testnet' }, { scope: 'post' }, { generatedAt: now - 300_001 }]) {
    assert.equal(await load('map', { ...base, ...patch }), undefined);
  }
  assert.deepEqual((await load('map', { ...base, venues: { post: { ...coverage, fromMs: now - 59_000, minutes: 59 / 60, count: 2 },
    dock: { ...coverage, count: 1 } } })).venues, { post: { ...coverage, fromMs: now - 59_000, minutes: 59 / 60 }, dock: { ...coverage, count: 1 } });
  const window = tenMinuteCoverage(now);
  const limited = await load('map', { ...base, venues: {
    bridge: { ...window, fromBlock: 800, count: 1 },
    // 码头上限 120 条，超过即视为无效。
    dock: { ...window, count: 121 },
    post: { ...window, count: 80 },
    exchange: { status: 'unavailable' },
  } });
  assert.deepEqual(limited.venues, { post: { ...window, count: 80 } });
  let fetches = 0;
  assert.equal(await loadRecentSnapshot('testnet', 'map', { fetch: () => fetches++ }), undefined);
  assert.equal(fetches, 0);
});

test('近期快照超时终止单次请求，忽略晚到的成功响应', async () => {
  let respond, signal, requests = 0;
  const pending = load('map', null, { timeoutMs: 15, fetch: (url, request) => {
    requests++;
    assert.equal(url, '/api/recent?map');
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
