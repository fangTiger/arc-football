import test from 'node:test';
import assert from 'node:assert/strict';
import { bus } from '../src/bus.js';
import { createTokenBucket } from '../src/city/budget.js';
import { createCityBus } from '../src/city/bus.js';
import { rpc, RPC_RESPONSE_LIMIT } from '../src/chain/rpc.js';

function oversizedResponse(bytes, cancel) {
  return new Response(new ReadableStream({
    start(stream) { stream.enqueue(new Uint8Array(bytes)); },
    pull(stream) { stream.close(); },
    cancel,
  }, { highWaterMark: 0 }));
}

async function setup() {
  const { createLiveQuery, createMapSampler } = await import('../src/venue/live-query.js');
  let head = 100, level = 0;
  const timers = new Map(), listeners = new Set(), requests = [], priorities = [];
  const document = { hidden: false, addEventListener(_, fn) { listeners.add(fn); }, removeEventListener(_, fn) { listeners.delete(fn); } };
  const options = {
    net: { key: 'offline', rpc: 'offline' }, head: () => head, level: () => level, document,
    now: () => 1000,
    setTimeout(fn, delay) { const key = Symbol(); timers.set(key, { fn, delay }); return key; },
    clearTimeout(key) { timers.delete(key); },
    bucket: { async acquire(priority) { priorities.push(priority); } },
    async rpc(url, method, params, timeout, bytes, limit, signal) {
      assert.equal(method, 'eth_getLogs');
      requests.push({ ...params[0], signal });
      return [{ value: 1 }];
    },
  };
  const filters = [{ topics: ['first'] }, { topics: ['second'] }];
  const applied = [];
  const live = overrides => createLiveQuery({ ...options, ...overrides,
    query: { filters, intervalMs: 6000, parse: log => ({ kind: 'whale', ...log }), ...overrides?.query },
    apply: overrides?.apply ?? (events => applied.push(events)),
  });
  async function tick() {
    assert.equal(timers.size, 1);
    const [key, { fn }] = [...timers][0];
    timers.delete(key);
    await fn();
  }
  return { createMapSampler, live, applied, priorities, requests, timers, tick, options, filters,
    setHead(value) { head = value; }, downgrade() { level = 1; },
    hide(hidden) { document.hidden = hidden; listeners.forEach(fn => fn()); } };
}

test('专属查询只在启动后运行，挂起时中止请求并取消定时器', async () => {
  const s = await setup();
  let signal, finish;
  const loop = s.live({ rpc: (...args) => { signal = args[6]; return new Promise(resolve => { finish = resolve; }); } });
  assert.equal(s.timers.size, 0);
  const round = loop.start();
  await Promise.resolve();
  assert.equal(signal.aborted, false);
  loop.stop();
  assert.equal(signal.aborted, true);
  finish([]);
  await round;
  assert.equal(s.timers.size, 0);
  assert.deepEqual(s.applied, []);
});

test('降级时专属查询间隔加倍', async () => {
  const s = await setup();
  await s.live().start();
  assert.equal([...s.timers.values()][0].delay, 6000);
  s.downgrade();
  await s.tick();
  assert.equal([...s.timers.values()][0].delay, 12000);
});

test('复用块头，过滤器串行，游标窗口不重叠且每轮最多 30 块', async () => {
  const s = await setup();
  const loop = s.live();
  await loop.start();
  s.setHead(145);
  await s.tick();
  await s.tick();
  assert.deepEqual(s.requests.map(({ fromBlock, toBlock, topics }) => [Number(fromBlock), Number(toBlock), topics[0]]),
    [[89, 100, 'first'], [89, 100, 'second'], [101, 130, 'first'], [101, 130, 'second'], [131, 145, 'first'], [131, 145, 'second']]);
  assert.deepEqual(s.priorities, Array(6).fill('venue'));
});

test('专属日志送本地 reducer 且不进入城市事件、计数或留存', async () => {
  const s = await setup();
  const city = createCityBus(s.options.net);
  const counts = city.cityStatus().counts;
  const before = bus.history();
  let emitted = 0;
  const unsubscribe = bus.on('city:events', () => { emitted++; });
  try { await s.live({ rpc: async () => Array.from({ length: 30 }, (_, value) => ({ value })) }).start(); }
  finally { unsubscribe(); }
  assert.equal(s.applied[0].length, 60);
  assert.ok(s.applied[0].every(event => event.kind === 'whale'));
  assert.equal(emitted, 0);
  assert.deepEqual(bus.history(), before);
  assert.deepEqual(city.cityStatus().counts, counts);
});

test('地图每 120 秒轮流抽样，每次只查一个过滤器和最近 20 块，后台暂停', async () => {
  const s = await setup(), samples = [];
  const sampler = s.createMapSampler({ ...s.options,
    venues: ['bazaar', 'keys'].map(id => ({ id, mapSample: { filters: s.filters, everyMs: 120_000, blocks: 20 } })),
    publish: (...args) => samples.push(args),
  });
  sampler.start();
  assert.equal([...s.timers.values()][0].delay, 120_000);
  await s.tick();
  s.hide(true);
  assert.equal(s.timers.size, 0);
  s.hide(false);
  assert.equal([...s.timers.values()][0].delay, 120_000);
  await s.tick();
  await s.tick();
  assert.deepEqual(s.requests.map(({ fromBlock, toBlock, topics }) => [fromBlock, toBlock, topics[0]]),
    [['0x51', '0x64', 'first'], ['0x51', '0x64', 'first'], ['0x51', '0x64', 'second']]);
  assert.deepEqual(samples.map(([id, sample]) => [id, sample.count, sample.sampled]), [['bazaar', 1, true], ['keys', 1, true], ['bazaar', 1, true]]);
  sampler.stop();
  assert.equal(s.timers.size, 0);
});

test('令牌桶按 L0、receipt、venue、backfill、ambient 调度', async () => {
  let now = 0;
  const bucket = createTokenBucket({ now: () => now, wait: async ms => { now += ms; } });
  const order = [];
  await Promise.all(['backfill', 'receipt', 'ambient', 'venue', 'L0'].map(async priority => {
    await bucket.acquire(priority);
    order.push(priority);
  }));
  assert.deepEqual(order, ['L0', 'receipt', 'venue', 'backfill', 'ambient']);
});

test('第二个过滤器失败时游标保持，成功重试后只应用完整批次', async () => {
  const s = await setup();
  let fail = true;
  const loop = s.live({ rpc: (...args) => {
    if (fail && args[2][0].topics[0] === 'second') throw new Error('测试节点异常');
    return s.options.rpc(...args);
  } });
  await loop.start();
  assert.equal(loop.status().cursor, undefined);
  assert.deepEqual(s.applied, []);
  fail = false;
  await s.tick();
  assert.equal(loop.status().cursor, 100);
  assert.equal(s.applied[0].length, 2);
});

test('后台切换中止在途抽样，回到前台重新计时', async () => {
  const s = await setup(), samples = [];
  let signal, finish;
  const sampler = s.createMapSampler({ ...s.options,
    venues: [{ id: 'bazaar', mapSample: { filters: s.filters, everyMs: 120_000, blocks: 20 } }],
    rpc: (...args) => { signal = args[6]; return new Promise(resolve => { finish = resolve; }); },
    publish: (...args) => samples.push(args),
  });
  sampler.start();
  const pending = s.tick();
  await Promise.resolve();
  s.hide(true);
  assert.equal(signal.aborted, true);
  finish([{}]);
  await pending;
  assert.deepEqual(samples, []);
  assert.equal(s.timers.size, 0);
  s.hide(false);
  assert.equal([...s.timers.values()][0].delay, 120_000);
  sampler.stop();
});

test('首个过滤器返回前不会提交第二个，快速挂起重进也不重叠', async () => {
  const s = await setup();
  const calls = [];
  let finish;
  const loop = s.live({ rpc: (...args) => {
    calls.push(args[2][0].topics[0]);
    if (calls.length === 1) return new Promise(resolve => { finish = resolve; });
    return s.options.rpc(...args);
  } });
  const old = loop.start();
  await Promise.resolve();
  assert.deepEqual(calls, ['first']);
  loop.stop();
  const next = loop.start();
  await Promise.resolve();
  assert.deepEqual(calls, ['first']);
  finish([{}]);
  await Promise.all([old, next]);
  assert.deepEqual(calls, ['first', 'first', 'second']);
  assert.equal(s.applied.length, 1);
  loop.stop();
});

test('调试计数累计已发出的请求、轮数和响应字节', async () => {
  const s = await setup();
  let bytes = 20;
  const loop = s.live({ rpc: async (_url, _method, _params, _timeout, onBytes) => {
    onBytes(bytes);
    bytes += 12;
    return [];
  } });
  await loop.start();
  await s.tick();
  loop.stop();
  assert.deepEqual(loop.status(), { running: false, cursor: 100, error: undefined, rounds: 1, requests: 2,
    bytes: 52, maxRequestBytes: 32, skippedBlocks: 0, busyRounds: 0 });
});

test('首轮按每 500 毫秒一块计算，最多 30 块且不越过创世块', async () => {
  for (const [intervalMs, head, expectedFrom] of [[12_000, 100, 77], [24_000, 100, 71], [12_000, 5, 0]]) {
    const s = await setup();
    s.setHead(head);
    await s.live({ query: { intervalMs } }).start();
    assert.deepEqual(s.requests.map(request => Number(request.fromBlock)), [expectedFrom, expectedFrom]);
  }
});

test('响应流超限即取消，丢弃完整轮次、推进游标并按上限计量', async t => {
  const s = await setup();
  const body = JSON.stringify({ result: [{ value: 1 }] });
  let calls = 0, cancelled = 0;
  t.mock.method(globalThis, 'fetch', async () => ++calls === 2
    ? oversizedResponse(65, () => cancelled++)
    : new Response(body));
  const skips = [];
  const loop = s.live({ rpc, onSkip: (blocks, now) => skips.push([blocks, now]), query: { maxBytesPerRequest: 64 } });
  await loop.start();
  assert.equal(cancelled, 1);
  assert.deepEqual(s.applied, []);
  assert.deepEqual(skips, [[12, 1000]]);
  assert.deepEqual(loop.status(), { running: true, cursor: 100, error: undefined, rounds: 1, requests: 2,
    bytes: body.length + 64, maxRequestBytes: 64, skippedBlocks: 12, busyRounds: 1 });
});

test('超限后窗口减半至最少四块，每连续三轮正常后逐步恢复', async () => {
  const s = await setup();
  const ranges = [];
  const loop = s.live({ query: { filters: [s.filters[0]], intervalMs: 12_000 },
    rpc: async (_url, _method, [range], _timeout, onBytes, limit) => {
      ranges.push([Number(range.fromBlock), Number(range.toBlock)]);
      assert.equal(limit, 36_000);
      if ([1, 2, 3, 6].includes(ranges.length)) throw Object.assign(new RangeError('响应超限'), { code: RPC_RESPONSE_LIMIT });
      onBytes(30);
      return [];
    },
  });
  await loop.start();
  s.setHead(1000);
  for (let i = 0; i < 15; i++) await s.tick();
  assert.equal(ranges[1][0], 101);
  assert.deepEqual(ranges.map(([from, end]) => end - from + 1),
    [24, 12, 6, 4, 4, 4, 4, 4, 4, 8, 8, 8, 16, 16, 16, 30]);
  assert.equal(loop.status().skippedBlocks, 46);
  assert.equal(loop.status().busyRounds, 4);
});

test('地图抽样响应超限时取消流并保留上次读数', async t => {
  const s = await setup(), samples = [];
  let calls = 0, cancelled = 0;
  t.mock.method(globalThis, 'fetch', async () => ++calls === 2
    ? oversizedResponse(36_001, () => cancelled++)
    : Response.json({ result: [{ value: 1 }] }));
  const sampler = s.createMapSampler({ ...s.options, rpc,
    venues: [{ id: 'bazaar', mapSample: { filters: s.filters, everyMs: 120_000, blocks: 20 } }],
    publish: (...args) => samples.push(args),
  });
  sampler.start();
  await s.tick();
  s.setHead(101);
  await s.tick();
  assert.equal(cancelled, 1);
  assert.deepEqual(samples.map(([id, sample]) => [id, sample.to, sample.count]), [['bazaar', 100, 1]]);
  sampler.stop();
});

test('区块不足整窗时，按实际超限区块数减半', async () => {
  const s = await setup();
  const ranges = [];
  const loop = s.live({ query: { filters: [s.filters[0]] },
    rpc: async (_url, _method, [range]) => {
      ranges.push([Number(range.fromBlock), Number(range.toBlock)]);
      if (ranges.length === 2) throw Object.assign(new RangeError('响应超限'), { code: RPC_RESPONSE_LIMIT });
      return [];
    },
  });
  await loop.start();
  s.setHead(110);
  await s.tick();
  s.setHead(200);
  await s.tick();
  assert.deepEqual(ranges.slice(1), [[101, 110], [111, 115]]);
});

test('专属查询拒绝无效的字节上限', async () => {
  const s = await setup();
  for (const maxBytesPerRequest of [0, -1, NaN, Infinity, 1.5, '36000']) {
    assert.throws(() => s.live({ query: { maxBytesPerRequest } }), RangeError);
  }
});

test('场所历史日志缺少时间时，按区块补读时间并复用同块结果', async () => {
  const { createLiveQuery } = await import('../src/venue/live-query.js');

  const calls = [], batches = [];
  const live = createLiveQuery({
    net: { key: 'mainnet', rpc: 'mock' }, head: () => 100,
    query: { intervalMs: 12000, filters: [{}], blockTimestamps: true, parse: log => log },
    bucket: { async acquire() {} }, setTimeout() {},
    async rpc(url, method, params) {
      calls.push([method, params]);
      if (method === 'eth_getBlockByNumber') return { timestamp: '0x67890000' };
      return [{ blockNumber: '0x63', logIndex: '0x0' }, { blockNumber: '0x63', logIndex: '0x1' },
        { blockNumber: '0x64', logIndex: '0x0', blockTimestamp: '0x67890001' }];
    },
    apply: events => batches.push(events),
  });
  await live.start();
  live.stop();
  assert.deepEqual(calls.filter(([method]) => method === 'eth_getBlockByNumber'), [['eth_getBlockByNumber', ['0x63', false]]]);
  assert.deepEqual(batches[0].map(log => log.blockTimestamp), ['0x67890000', '0x67890000', '0x67890001']);
});

test('专属查询重进从旧游标后补多页，达到请求预算时只跳过更早的空档', async () => {
  const { createLiveQuery } = await import('../src/venue/live-query.js');
  const { NETS } = await import('../src/config.js');
  const calls = [], applied = [], skipped = [];
  const query = createLiveQuery({
    net: NETS.mainnet, head: () => 191, level: () => 0,
    query: { filters: [{ address: '0x' + '1'.repeat(40) }], intervalMs: 12_000, parse: () => null,
      backfillBudget: { maxBytes: 120_000, maxRequests: 2 } },
    bucket: { acquire: async priority => assert.equal(priority, 'backfill') },
    rpc: async (_, _method, [range], _timeout, bytes) => {
      calls.push([Number(range.fromBlock), Number(range.toBlock)]);
      bytes(30);
      return [];
    },
    apply: (_events, _now, range) => applied.push(range),
    onSkip: (count, _now, range) => skipped.push([count, range]),
    setTimeout: () => 0, clearTimeout() {},
  });
  await query.start({ cursor: 100, catchUp: true });
  assert.deepEqual(calls, [[162, 191], [132, 161]]);
  assert.deepEqual(skipped, [[31, { from: 101, to: 131 }]]);
  assert.deepEqual(applied, [{ from: 132, to: 191 }]);
  assert.equal(query.status().cursor, 191);
  query.stop();
});

test('地图立即为选中的过期场所抽样，仍消耗场所令牌', async () => {
  const { createCitySampler } = await import('../src/venue/city-samples.js');
  const { NETS } = await import('../src/config.js');
  const samples = [], priorities = [];
  const sampler = createCitySampler({
    net: NETS.mainnet, head: () => 100, now: () => 200_000,
    bucket: { acquire: async priority => priorities.push(priority) }, rpc: async () => [],
    publish: (id, sample) => samples.push([id, sample.blocks]),
    setTimeout: () => 0, clearTimeout() {},
  });
  sampler.start();
  sampler.prioritize('post', { at: 80_000 });
  assert.deepEqual(priorities, []);
  sampler.prioritize('post', { at: 79_999 });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(priorities, ['venue']);
  assert.deepEqual(samples, [['post', 20]]);
  sampler.stop();
});

test('近期快照补读从末块向前连续分批，交接后恢复实时动画', async () => {
  const s = await setup();
  const applied = [];
  const loop = s.live({
    query: { backfillBudget: { maxBytes: 120_000, maxRequests: 4 } },
    apply(_events, _now, range, animate) { applied.push({ ...range, animate }); },
    onSkip() { assert.fail('常规补读预算应留给下一批继续'); },
  });
  s.setHead(700);
  await loop.start({ cursor: 100, catchUp: true, silentCatchUp: true });
  for (let round = 0; round < 10 && loop.status().cursor < 700; round++) await s.tick();
  assert.equal(loop.status().cursor, 700);
  assert.deepEqual(applied, Array.from({ length: 10 }, (_, i) => ({ from: 101 + i * 60, to: 160 + i * 60, animate: false })));
  s.setHead(710);
  await s.tick();
  assert.deepEqual(applied.at(-1), { from: 701, to: 710, animate: true });
  loop.stop();
});

test('旧快照补读只请求链头前的限额区块并记录断档', async () => {
  const s = await setup(), gaps = [], applied = [];
  const loop = s.live({
    apply(_events, _now, range, animate) { applied.push({ ...range, animate }); },
    onSkip(blocks, _now, range) { gaps.push({ ...range, blocks }); },
  });
  s.setHead(700);
  await loop.start({ cursor: 100, catchUp: true, silentCatchUp: true, maxCatchUpBlocks: 24 });
  assert.deepEqual(gaps, [{ from: 101, to: 676, blocks: 576 }]);
  assert.deepEqual(applied, [{ from: 677, to: 700, animate: false }]);
  assert.equal(loop.status().cursor, 700);
  loop.stop();
});

test('地图首轮按地图已见块识别增量，相同住户与重叠窗口只计一次', async () => {
  const s = await setup(), samples = [];
  const sampler = s.createMapSampler({ ...s.options, baseline: () => 97,
    venues: [{ id: 'apartments', mapSample: { filters: [s.filters[0]], everyMs: 120_000, blocks: 20,
      arrivalKey: log => log.sender } }],
    rpc: async () => [
      { blockNumber: '0x5f', sender: '历史' },
      { blockNumber: '0x63', sender: '甲' },
      { blockNumber: '0x64', sender: '甲' },
      { blockNumber: '0x65', sender: '乙' },
    ],
    publish: (_, value) => samples.push([value.delta, value.arrivals]),
  });
  sampler.start();
  await s.tick();
  await s.tick();
  s.setHead(101);
  await s.tick();
  sampler.stop();
  assert.deepEqual(samples, [[2, 1], [0, 0], [1, 1]]);
});
