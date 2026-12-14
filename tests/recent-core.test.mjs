import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { serveRecent } from '../api/recent.js';
import { createRecent as createService } from '../server/recent-core.js';
import { recentSources } from '../server/recent-sources.js';
import { NETS } from '../src/config.js';
import { LAUNCH_FILTER } from '../src/venue/launchpad/filters.js';
import { RECENT_VENUES } from '../src/chain/recent-contract.js';

const createRecent = options => createService({ minIntervalMs: 0, ...options });
const at = 1_800_000_000_000;
const head = 10_000;
const exactVenues = ['bridge', 'mint', 'vault', 'fx', 'lending', 'agents', 'workshop', 'launchpad'];
const coldLogReads = 180 + exactVenues.length;
const hex = n => '0x' + n.toString(16);
const timestamp = block => hex(at / 1000 - Math.ceil((head - block) / 2));
const hash = n => '0x' + n.toString(16).padStart(64, '0');
const launch = (block, index = 0) => ({
  blockNumber: hex(block), blockTimestamp: timestamp(block), transactionHash: hash(block), logIndex: hex(index),
  address: '0x' + 'a'.repeat(40), topics: LAUNCH_FILTER.topics, data: hash(1),
});
const query = scope => new URLSearchParams(scope);
const isLaunchFilter = arg => JSON.stringify(arg?.topics) === JSON.stringify(LAUNCH_FILTER.topics);
const edgeCache = 'public, s-maxage=60, stale-while-revalidate=86400';

function fixture(logs = () => [], shift = () => 0, upstream) {
  const calls = [];
  let active = 0, peak = 0;
  return { calls, peak: () => peak, fetch: async (url, request) => {
    if (!upstream) assert.equal(url, NETS.mainnet.rpc);
    const { method, params: [arg] } = JSON.parse(request.body);
    calls.push({ method, arg, url });
    peak = Math.max(peak, ++active);
    try {
      await new Promise(resolve => setImmediate(resolve));
      request.signal.throwIfAborted();
      const response = await upstream?.({ url, method, arg });
      if (response) return response;
      if (method === 'eth_getBlockByNumber') {
        const block = arg === 'latest' ? head + shift() : Number(arg);
        return Response.json({ result: { number: hex(block), timestamp: timestamp(block) } });
      }
      assert.equal(method, 'eth_getLogs');
      const result = await logs(arg, request.signal);
      return result instanceof Response ? result : Response.json({ result });
    } finally { active--; }
  } };
}

test('近期快照只接受单一白名单参数，错误不缓存', async () => {
  const rpc = fixture();
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  for (const search of ['', 'map=1', 'curve=1', 'curve&map', 'map&map', 'venue=post&net=mainnet', 'map&venue=post', 'venue=constructor']) {
    const result = await recent({ query: query(search) });
    assert.ok([400, 404].includes(result.status), search);
    assert.equal(result.headers['Cache-Control'], 'no-store');
    assert.equal(result.headers['Vercel-CDN-Cache-Control'], 'no-store');
  }
  assert.equal((await recent({ query: query('map'), method: 'POST' })).headers.Allow, 'GET');
  assert.equal(rpc.calls.length, 0);
});

test('近期快照按完整区块剪裁事件，地图与单场所共享扫描及真实覆盖', async () => {
  const rpc = fixture(arg => isLaunchFilter(arg)
    ? [...Array.from({ length: 155 }, (_, i) => launch(head - i)), launch(head - 79, 1), launch(head)]
    : []);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  const [map, venue, concurrent] = await Promise.all(['map', 'venue=launchpad', 'venue=launchpad'].map(
    search => recent({ query: query(search) })));
  assert.equal(venue.status, 200);
  assert.equal(venue.headers['Cache-Control'], 'public, max-age=0, must-revalidate');
  assert.equal(venue.headers['Vercel-CDN-Cache-Control'], edgeCache);
  assert.equal(map.headers['Vercel-CDN-Cache-Control'], edgeCache);
  assert.equal(venue.body.events.length, 79);
  assert.equal(venue.body.coverage.fromBlock, head - 78);
  assert.equal(venue.body.coverage.toBlock, head);
  assert.equal(venue.body.coverage.minutes, 0.65);
  assert.deepEqual(concurrent.body, venue.body);
  assert.deepEqual(map.body.venues.launchpad, venue.body.coverage);
  assert.equal(map.body.venues.bridge.fromBlock, head - 1199);
  assert.ok(gzipSync(JSON.stringify(map.body)).length < 10_000);
  assert.equal(rpc.calls.filter(call => call.arg === 'latest').length, 1);
  assert.equal(rpc.calls.filter(call => isLaunchFilter(call.arg)).length, 1);
  assert.ok(rpc.peak() <= 2);
});

test('近期快照遵守日志次数和字节上限，交易所半页不推进覆盖', async () => {
  const rpc = fixture();
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  const exchange = await recent({ query: query('venue=exchange') });
  assert.equal(exchange.status, 200);
  // 交易所上限为 4 次日志请求（两个过滤器各两页）。
  assert.equal(exchange.body.coverage.fromBlock, head - 7199);
  assert.equal(exchange.body.coverage.minutes, 60);
  assert.equal(rpc.calls.filter(call => call.method === 'eth_getLogs').length, 4);
  rpc.calls.length = 0;
  const post = await recent({ query: query('venue=post') });
  assert.equal(post.body.coverage.fromBlock, head - 7199);
  assert.equal(rpc.calls.filter(call => call.method === 'eth_getLogs').length, 2);
});

test('冷清场所一次查询覆盖约一小时，以链上时间为准', async () => {
  const rpc = fixture();
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  const result = await recent({ query: query('venue=launchpad') });
  assert.equal(result.status, 200);
  assert.equal(result.body.coverage.fromBlock, head - 7199);
  assert.equal(result.body.coverage.minutes, 60);
  assert.equal(rpc.calls.filter(call => isLaunchFilter(call.arg)).length, 1);
});

test('发射台慢出块时裁剪实际时间窗口，单场所和场所合包均保留新区块', async () => {
  const timestampAt = block => hex(Math.floor(at / 1000 - (head - block) * .585));
  const candidates = [head - 7199, head - 40, head].map(block => ({ ...launch(block), blockTimestamp: timestampAt(block) }));
  const rpc = fixture(arg => isLaunchFilter(arg) ? candidates : [], undefined, ({ method, arg }) => {
    if (method !== 'eth_getBlockByNumber') return;
    const block = arg === 'latest' ? head : Number(arg);
    return Response.json({ result: { number: hex(block), timestamp: timestampAt(block) } });
  });
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  const all = await recent({ query: query('venue=all') });
  const single = await recent({ query: query('venue=launchpad') });
  assert.equal(single.status, 200);
  assert.equal(all.headers['Vercel-CDN-Cache-Control'], edgeCache);
  assert.deepEqual(all.body.venues.launchpad, single.body);
  const { coverage, events } = single.body;
  assert.equal(coverage.fromMs, Number(timestampAt(coverage.fromBlock)) * 1000);
  assert.ok(coverage.minutes > 63 && coverage.minutes <= 65);
  assert.deepEqual(events.map(event => event.block), [head - 40, head]);
  assert.equal(rpc.calls.filter(call => isLaunchFilter(call.arg)).length, 1);
});

test('近期快照收到 429 后熔断，沿用最后成功快照并淘汰超龄数据', async () => {
  let now = at, limited = false;
  const rpc = fixture(() => limited ? new Response(null, { status: 429, headers: { 'Retry-After': '45' } }) : []);
  const recent = createRecent({ fetch: rpc.fetch, now: () => now });
  const request = () => recent({ query: query('venue=post') });
  const first = await request();
  assert.equal(first.status, 200);
  limited = true;
  now += 121_000;
  assert.deepEqual((await request()).body, first.body);
  const count = rpc.calls.length;
  now += 40_000;
  assert.deepEqual((await request()).body, first.body);
  assert.equal(rpc.calls.length, count);
  now += 145_000;
  const expired = await request();
  assert.equal(expired.status, 503);
  assert.equal(expired.headers['Cache-Control'], 'no-store');
});

test('近期快照给队列和上游设置总时限并清理单飞', async () => {
  let calls = 0;
  const recent = createRecent({ timeoutMs: 20, fetch: async () => { calls++; return new Promise(() => {}); } });
  const request = () => recent({ query: query('venue=post') });
  const [first, second] = await Promise.all([request(), request()]);
  assert.equal(first.status, 504);
  assert.equal(second.status, 504);
  assert.equal(calls, 1);
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal((await request()).status, 504);
  assert.equal(calls, 2);
});

test('近期快照由 Vite 开发和预览共享适配，保留白名单和缓存头', async () => {
  const { recentSnapshotPlugin } = await import('../vite.config.js');
  const rpc = fixture();
  for (const hook of ['configureServer', 'configurePreviewServer']) {
    const plugin = recentSnapshotPlugin(createRecent({ fetch: rpc.fetch, now: () => at }));
    let middleware;
    plugin[hook]({ middlewares: { use(fn) { middleware = fn; } } });
    const res = { headers: {}, setHeader(key, value) { this.headers[key] = value; }, end(value) { this.body = JSON.parse(value); } };
    await middleware({ method: 'GET', url: '/api/recent?venue=dock' }, res, () => assert.fail());
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.scope, 'dock');
    assert.equal(res.headers['Vercel-CDN-Cache-Control'], edgeCache);
    await middleware({ method: 'GET', url: '/api/recent?venue=dock&venue=dock' }, res, () => assert.fail());
    assert.equal(res.statusCode, 400);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
});

test('近期快照地图覆盖不到一分钟时仅返回覆盖信息', async () => {
  const rpc = fixture(arg => isLaunchFilter(arg)
    ? [...Array.from({ length: 80 }, (_, i) => launch(head - 4, i)), launch(head)] : []);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  const map = await recent({ query: query('map') });
  assert.equal(map.status, 200);
  assert.equal(map.body.venues.launchpad.fromBlock, head - 3);
  assert.equal(map.body.venues.launchpad.count, undefined);
});

test('近期快照上游字节预算包含链头和覆盖起点', async () => {
  const base = fixture();
  let requests = 0;
  const recent = createRecent({ now: () => at, async fetch(url, request) {
    const { method } = JSON.parse(request.body);
    if (method !== 'eth_getLogs') return base.fetch(url, request);
    requests++;
    // 一页本身未超限，但再加上区块元数据后超过该场所的预算。
    return new Response('{"result":[]}' + ' '.repeat(149_980));
  } });
  const result = await recent({ query: query('venue=launchpad') });
  assert.equal(requests, 1);
  assert.equal(result.status, 503);
});


test('近期快照地图截止时返回已完成项，场所复用后台扫描且地图缓存随后补齐', async () => {
  const rpc = fixture();
  let release, background;
  const slow = new Promise(resolve => { release = resolve; });
  const recent = createRecent({ now: () => at, mapDeadlineMs: 60, async fetch(url, request) {
    const { method, params: [arg] } = JSON.parse(request.body);
    if (method === 'eth_getLogs' && isLaunchFilter(arg)) await slow;
    return rpc.fetch(url, request);
  } });
  const request = (search, waitUntil) => recent({ query: query(search), waitUntil });
  try {
    const cold = await request('map', task => { background = task; });
    assert.equal(cold.status, 200);
    assert.deepEqual(cold.body.venues.launchpad, { status: 'unavailable' });
    assert.equal(cold.body.venues.exchange.count, 0);
    assert.equal(cold.headers['Vercel-CDN-Cache-Control'], edgeCache);
    assert.ok(background instanceof Promise);
    const pending = request('venue=launchpad');
    release();
    const launch = await pending;
    await background;
    const calls = rpc.calls.length;
    const warm = await request('map');
    assert.deepEqual(warm.body.venues.launchpad, { ...launch.body.coverage, count: 0 });
    assert.equal(rpc.calls.filter(call => isLaunchFilter(call.arg)).length, 1);
    assert.equal(rpc.calls.length, calls);
  } finally { release(); }
});

test('场所合包截止时等待同轮发射台，避免把缺失发射台的结果缓存一天', async () => {
  const gate = Promise.withResolvers();
  const rpc = fixture(arg => isLaunchFilter(arg) ? gate.promise : []);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at, mapDeadlineMs: 60 });
  const combined = recent({ query: query('venue=all') });
  try {
    const map = await recent({ query: query('map') });
    assert.equal(map.body.venues.launchpad.status, 'unavailable');
  } finally { gate.resolve([launch(head)]); }
  const all = await combined;
  assert.equal(all.status, 200);
  assert.equal(all.body.venues.launchpad.events.length, 1);
  assert.equal(rpc.calls.filter(call => isLaunchFilter(call.arg)).length, 1);
});

test('近期快照扩展白名单，冷地图每场所最多两次日志请求', async () => {
  const scopes = ['mint', 'vault', 'fx', 'lighthouse', 'vending', 'bazaar', 'keys', 'gold',
    'apartments', 'workshop', 'lending', 'agents', 'gallery'];
  const rpc = fixture();
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  const map = await recent({ query: query('map') });
  assert.equal(map.status, 200);
  for (const scope of scopes) assert.equal(map.body.venues[scope]?.count, 0, scope);
  assert.ok(rpc.calls.filter(({ method }) => method === 'eth_getLogs').length <= 20);
  assert.ok(gzipSync(JSON.stringify(map.body)).length <= 10_000);
  for (const scope of scopes) assert.equal((await recent({ query: query('venue=' + scope) })).status, 200, scope);
  for (const scope of ['cinema', 'arcade', 'newsstand', 'clock', 'council', 'stadium']) {
    assert.equal((await recent({ query: query('venue=' + scope) })).status, 404, scope);
  }
});

test('近期快照热地图复用新计数，即使曾缓存过更老的场所明细', async () => {
  let now = at;
  const rpc = fixture();
  const recent = createRecent({ fetch: rpc.fetch, now: () => now });
  await recent({ query: query('venue=keys') });
  now += 121_000;
  assert.equal((await recent({ query: query('map') })).status, 200);
  const count = rpc.calls.length;
  now += 6_000;
  assert.equal((await recent({ query: query('map') })).status, 200);
  assert.equal(rpc.calls.length, count);
});

test('近期快照金店用短页和事件主题读取，避免繁忙代币日志耗尽第一整页', async () => {
  const rpc = fixture(arg => {
    if (!Array.isArray(arg.address) || !arg.address.includes('0x171a4217b86a807a64eb94757db6849fb4bdbaa0')) return [];
    if (Number(arg.toBlock) - Number(arg.fromBlock) >= 240 || !arg.topics?.length) {
      return new Response('{"result":[]}' + ' '.repeat(320_000));
    }
    return [];
  });
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  const map = await recent({ query: query('map') });
  assert.equal(map.body.venues.gold.minutes, 2);
  const gold = await recent({ query: query('venue=gold') });
  assert.equal(gold.status, 200);
  assert.equal(gold.body.coverage.minutes, 6);
});

test('近期快照地图加入明细扫描后遇限流也复用旧覆盖', async () => {
  let now = at, limited = false;
  const rpc = fixture(() => limited ? new Response(null, { status: 429 }) : []);
  const recent = createRecent({ fetch: rpc.fetch, now: () => now });
  const request = scope => recent({ query: query(scope) });
  const previous = await request('venue=launchpad');
  now += 121_000;
  limited = true;
  const [detail, map] = await Promise.all([request('venue=launchpad'), request('map')]);
  assert.deepEqual(detail.body, previous.body);
  assert.equal(map.status, 200);
  assert.deepEqual(map.body.venues.launchpad, { ...previous.body.coverage, count: 0 });
});


const curveRequest = (recent, waitUntil) => recent({ query: query('curve='), waitUntil });

async function warmCurve(recent) {
  let background;
  const warming = await curveRequest(recent, task => { background = task; });
  assert.equal(warming.status, 503);
  assert.ok(background);
  await background;
  return curveRequest(recent);
}

test('城市曲线冷请求在完成 RPC 前返回不可缓存的 503，并注册后台任务', async () => {
  const gate = Promise.withResolvers();
  const rpc = fixture(() => gate.promise);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at, timeoutMs: 1000 });
  const headers = {};
  let body, background;
  const res = { setHeader: (name, value) => { headers[name] = value; }, end: value => { body = JSON.parse(value); } };
  try {
    await serveRecent({ method: 'GET', url: '/api/recent?curve=' }, res, recent, task => { background = task; });
    assert.equal(res.statusCode, 503);
    assert.equal(headers['Cache-Control'], 'no-store');
    assert.equal(headers['Vercel-CDN-Cache-Control'], 'no-store');
    assert.equal(headers['Retry-After'], '35');
    assert.equal(body.warming, true);
    assert.equal(body.progress, 0);
    assert.equal(body.minutes, undefined);
    assert.ok(background);
  } finally {
    gate.resolve([]);
    await background;
  }
  assert.equal((await curveRequest(recent)).status, 200);
});

test('城市曲线单页失败后退避重试相同过滤器', async () => {
  let count = 0;
  const waits = [];
  const rpc = fixture(() => ++count === 12 ? new Response(null, { status: 502 }) : []);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at, curveSleep: async ms => { waits.push(ms); } });
  assert.equal((await warmCurve(recent)).status, 200);
  const logs = rpc.calls.filter(call => call.method === 'eth_getLogs');
  assert.equal(logs.length, coldLogReads + 1);
  assert.deepEqual(logs[11].arg, logs[12].arg);
  assert.deepEqual(waits, [2000]);
});

test('城市曲线在保存过滤器页前重试格式错误的日志', async () => {
  let count = 0;
  const waits = [];
  const rpc = fixture(arg => ++count === 12 ? [{ ...launch(Number(arg.fromBlock)), topics: [null] }] : []);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at, curveSleep: async ms => { waits.push(ms); } });
  assert.equal((await warmCurve(recent)).status, 200);
  assert.equal(count, coldLogReads + 1);
  assert.deepEqual(waits, [2000]);
});

for (const [limit, response] of [
  ['429', () => new Response(null, { status: 429, headers: { 'Retry-After': '30' } })],
  ['-32005', () => Response.json({ error: { code: -32005 } })],
]) {
  test(`城市曲线中途收到 ${limit} 后等待共享冷却结束再继续`, async () => {
    let now = at, count = 0;
    const waits = [];
    const rpc = fixture(() => ++count === 17 ? response() : []);
    const recent = createRecent({ fetch: rpc.fetch, now: () => now, curveSleep: async ms => {
      waits.push(ms);
      now += ms;
    } });
    assert.equal((await warmCurve(recent)).status, 200);
    const logs = rpc.calls.filter(call => call.method === 'eth_getLogs');
    assert.equal(logs.length, coldLogReads + 1);
    assert.deepEqual(logs[16].arg, logs[17].arg);
    assert.deepEqual(waits, [limit === '429' ? 30_000 : 45_000]);
  });
}

test('城市曲线整轮超时后从中断的过滤器继续扫描', async () => {
  let count = 0, background;
  const rpc = fixture((_arg, signal) => ++count === 32 ? new Promise(resolve => {
    signal.addEventListener('abort', () => resolve([]), { once: true });
  }) : []);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at, curveDeadlineMs: 1000, timeoutMs: 2000 });
  const request = () => curveRequest(recent, task => { background = task; });
  assert.equal((await request()).status, 503);
  await background;
  assert.equal(count, 32);
  const pending = await request();
  assert.equal(pending.status, 503);
  assert.equal(pending.body.warming, true);
  assert.ok(pending.body.progress > 0 && pending.body.progress < 100);
  assert.equal(pending.body.minutes, undefined);
  await background;
  const full = await request();
  assert.equal(full.body.minutes.length, 60);
  assert.equal(count, coldLogReads + 1);
  const logs = rpc.calls.filter(call => call.method === 'eth_getLogs');
  assert.deepEqual(logs[31].arg, logs[32].arg);
});

test('城市曲线冷却时间超出预算时保留断点，超过冷却期后续扫', async () => {
  let now = at, count = 0, background;
  const rpc = fixture(() => ++count === 18 ? new Response(null, { status: 429 }) : []);
  const waits = [];
  const recent = createRecent({ fetch: rpc.fetch, now: () => now, curveDeadlineMs: 2000, timeoutMs: 1000,
    curveSleep: async ms => { waits.push(ms); now += ms; },
  });
  const request = () => curveRequest(recent, task => { background = task; });
  assert.equal((await request()).status, 503);
  await background;
  assert.equal(count, 18);
  assert.equal((await request()).status, 503);
  await background;
  assert.equal(count, 18);
  assert.deepEqual(waits, []);
  now += 45_000;
  assert.equal((await request()).status, 503);
  await background;
  assert.equal((await request()).status, 200);
  assert.equal(count, coldLogReads + 1);
});

test('城市曲线刷新遇到限流时仍返回可用的旧曲线', async () => {
  let shift = 0;
  const rpc = fixture(() => shift ? new Response(null, { status: 429 }) : [], () => shift);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at + shift * 500, curveDeadlineMs: 2000, timeoutMs: 1000 });
  const previous = await warmCurve(recent);
  shift = 260;
  assert.deepEqual(await curveRequest(recent), previous);
});

test('城市曲线丢弃超过十分钟的断点', async () => {
  let count = 0, shift = 0, background;
  const rpc = fixture(() => ++count >= 32 && !shift ? new Response(null, { status: 502 }) : [], () => shift);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at + shift * 500, curveSleep: async () => {} });
  const request = () => curveRequest(recent, task => { background = task; });
  assert.equal((await request()).status, 503);
  await background;
  const firstRoundCalls = rpc.calls.length;
  shift = 1220;
  assert.equal((await request()).status, 503);
  await background;
  const full = await request();
  assert.equal(full.body.toMs, at + shift * 500);
  const logs = rpc.calls.slice(firstRoundCalls).filter(call => call.method === 'eth_getLogs');
  const start = head + shift - 7200;
  assert.ok(Number(logs[0].arg.fromBlock) >= start && Number(logs[0].arg.fromBlock) < start + 120);
  assert.equal(logs.length, coldLogReads);
});

test('城市曲线续扫时补上新增长的区块并裁剪前移窗口', async () => {
  const { TRANSFER_TOPIC, USDC } = await import('../src/config.js');
  let count = 0, shift = 0, background;
  const rpc = fixture(arg => {
    if (shift === 0 && ++count >= 17) return new Response(null, { status: 502 });
    const block = Number(arg.fromBlock);
    if (![arg.address].flat().includes(USDC) || (block > head - 6800 && block <= head)) return [];
    return [{ ...launch(block), address: USDC, topics: [TRANSFER_TOPIC, hash(1), hash(2)], data: hash(6_000_000_000_000) }];
  }, () => shift);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at + shift * 500, curveSleep: async () => {} });
  const request = () => curveRequest(recent, task => { background = task; });
  assert.equal((await request()).status, 503);
  await background;
  const firstRoundCalls = rpc.calls.length;
  shift = 660;
  assert.equal((await request()).status, 503);
  await background;
  const full = await request();
  assert.equal(full.status, 200);
  assert.equal(full.body.toMs, at + 330_000);
  assert.equal(full.body.minutes[0].counts.stadium, undefined);
  assert.ok(full.body.minutes.at(-1).counts.stadium > 0);
  const resumed = rpc.calls.slice(firstRoundCalls).find(call => call.method === 'eth_getLogs');
  assert.deepEqual(resumed.arg, rpc.calls[firstRoundCalls - 1].arg);
});

test('城市曲线冷启动、按新区块续写并淘汰一小时前的样本', async () => {
  const { TRANSFER_TOPIC, USDC } = await import('../src/config.js');
  let shift = 0;
  const from = '0x' + '1'.repeat(64), to = '0x' + '2'.repeat(64);
  const rpc = fixture(arg => {
    const block = Number(arg.fromBlock);
    const addresses = [arg.address].flat();
    if (!addresses.includes(USDC) || (shift === 0 ? block > head - 6850 : block <= head)) return [];
    return [{ ...launch(block), address: USDC, topics: [TRANSFER_TOPIC, from, to], data: hash(6_000_000_000_000) }];
  }, () => shift);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at + shift * 500 });
  const request = () => recent({ query: query('curve=') });
  const warming = [];
  const coldRequest = () => curveRequest(recent, task => { warming.push(task); });
  const [pending, concurrent] = await Promise.all([coldRequest(), coldRequest()]);
  assert.equal(pending.status, 503);
  assert.deepEqual(concurrent, pending);
  await Promise.all(warming);
  const first = await request();
  assert.equal(first.status, 200);
  assert.equal(first.headers['Vercel-CDN-Cache-Control'], edgeCache);
  assert.equal(first.body.sampled, true);
  assert.equal(first.body.fromMs, at - 3_600_000);
  assert.equal(first.body.minutes.length, 60);
  assert.ok(first.body.minutes[0].counts.stadium > 0);
  const events = first.body.minutes.flatMap(minute => minute.events);
  assert.ok(events.some(event => event.place === 'stadium' && event.tier === 'major'));
  assert.ok(events.every(event => Object.keys(event).sort().join(',') === 'amount,at,kind,place,tier'));
  assert.doesNotMatch(JSON.stringify(first.body), /0x[\da-f]{40}/i);
  assert.ok(gzipSync(JSON.stringify(first.body)).length <= 15_000);
  assert.equal(rpc.calls.filter(call => call.method === 'eth_getLogs').length, coldLogReads);
  assert.deepEqual(await request(), first);
  rpc.calls.length = 0;

  shift = 480;
  const next = await request();
  assert.equal(next.status, 200);
  assert.equal(next.body.toMs, at + 240_000);
  assert.equal(next.body.minutes[0].counts.stadium, undefined);
  assert.ok(next.body.minutes.at(-1).counts.stadium > 0 || next.body.minutes.at(-2).counts.stadium > 0);
  const logs = rpc.calls.filter(call => call.method === 'eth_getLogs');
  assert.ok(logs.length > exactVenues.length && logs.length <= 12 + exactVenues.length);
  assert.ok(logs.every(({ arg }) => Number(arg.fromBlock) > head));
  const exact = logs.filter(({ arg }) => Number(arg.toBlock) - Number(arg.fromBlock) >= 5);
  assert.equal(exact.length, exactVenues.length);
  assert.ok(exact.every(({ arg }) => Number(arg.fromBlock) === head + 1 && Number(arg.toBlock) === head + shift));
});

test('城市曲线的画廊活动只计入 NFT 铸造', async () => {
  const { mintLog, word } = await import('./fixtures/gallery/logs.mjs');
  const { GALLERY_FILTERS } = await import('../src/venue/gallery/filters.js');
  const rpc = fixture(arg => {
    if (JSON.stringify(arg.topics) !== JSON.stringify(GALLERY_FILTERS[0].topics)) return [];
    const block = Number(arg.fromBlock);
    const log = mintLog(block, 0, Number(timestamp(block)) * 1000);
    return [log, { ...log, logIndex: hex(1), topics: log.topics.slice(0, 3), data: word(3000000) }];
  });
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  const result = await warmCurve(recent);
  assert.equal(result.status, 200);
  assert.equal(result.body.minutes.filter(minute => minute.counts.gallery === 24).length, 60);
});


const alchemyKey = 'recent-curve-private-key';
const alchemyUrl = 'https://arc-mainnet.g.alchemy.com/v2/' + alchemyKey;

test('稀疏场所整段精确计数，抽样命中同一铸造也不重复', async () => {
  const { USDC } = await import('../src/config.js');
  const { topics } = recentSources.mint.filters[0];
  const sampled = 2880, outsideSample = 3005;
  const mint = (block, amount) => ({
    ...launch(block), address: USDC, topics: [topics[0][0], hash(1), hash(2)], data: hash(amount),
  });
  const rpc = fixture(arg => [mint(sampled, 2_000_000_000), mint(outsideSample, 3_000_000_000)]
    .filter(log => [arg.address].flat().includes(USDC)
      && Number(arg.fromBlock) <= Number(log.blockNumber) && Number(log.blockNumber) <= Number(arg.toBlock)));
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  const { body } = await warmCurve(recent);
  assert.deepEqual(body.exact, exactVenues);
  assert.equal(body.minutes.reduce((sum, row) => sum + (row.counts.mint ?? 0), 0), 2);
  assert.deepEqual(body.minutes.flatMap(row => row.events).filter(event => event.place === 'mint').map(event => event.amount), [2000, 3000]);
  const wide = rpc.calls.filter(({ method, arg }) => method === 'eth_getLogs' && Number(arg.toBlock) - Number(arg.fromBlock) > 5);
  assert.equal(wide.length, exactVenues.length);
  assert.ok(wide.every(({ arg }) => Number(arg.fromBlock) === head - 7200 && Number(arg.toBlock) === head));
});

for (const [failure, response] of [
  ['响应过大', () => Response.json({ result: 'a'.repeat(256_001) })],
  ['上游报错', () => Response.json({ error: { code: -32602, message: 'block range too wide' } })],
]) {
  test(`稀疏场所${failure}时二分查询并覆盖相邻区块`, async () => {
    const rpc = fixture(arg => {
      if (!isLaunchFilter(arg)) return [];
      if (Number(arg.toBlock) - Number(arg.fromBlock) > 3600) return response();
      return [launch(Number(arg.fromBlock)), launch(Number(arg.toBlock))];
    });
    const recent = createRecent({ fetch: rpc.fetch, now: () => at, curveSleep: async () => {} });
    const { body } = await warmCurve(recent);
    assert.equal(body.minutes.reduce((sum, row) => sum + (row.counts.launchpad ?? 0), 0), 4);
    const ranges = rpc.calls.filter(({ arg }) => isLaunchFilter(arg))
      .map(({ arg }) => [Number(arg.fromBlock), Number(arg.toBlock)]);
    assert.deepEqual(ranges.slice(-2), [[2800, 6400], [6401, 10_000]]);
  });
}

test('稀疏场所续扫只读取尚未完成的拆分页', async () => {
  let now = at, limited = false, background;
  const rpc = fixture(arg => {
    if (!isLaunchFilter(arg)) return [];
    const from = Number(arg.fromBlock), to = Number(arg.toBlock);
    if (to - from > 3600) return Response.json({ result: 'a'.repeat(256_001) });
    if (from > 6400 && !limited) {
      limited = true;
      return new Response(null, { status: 429 });
    }
    return [launch(from)];
  });
  const recent = createRecent({ fetch: rpc.fetch, now: () => now, curveDeadlineMs: 2000, timeoutMs: 1000 });
  const request = () => curveRequest(recent, task => { background = task; });
  assert.equal((await request()).status, 503);
  await background;
  now += 45_000;
  assert.equal((await request()).status, 503);
  await background;
  const { body } = await request();
  assert.equal(body.minutes.reduce((sum, row) => sum + (row.counts.launchpad ?? 0), 0), 2);
  const ranges = rpc.calls.filter(({ arg }) => isLaunchFilter(arg)).map(({ arg }) => Number(arg.fromBlock));
  assert.deepEqual(ranges, [2800, 2800, 6401, 6401]);
});

test('有密钥时冷启动只走 Alchemy，稳态增量和场所快照走公共节点', async () => {
  let shift = 0;
  const rpc = fixture(undefined, () => shift, () => {});
  const recent = createRecent({ alchemyKey, fetch: rpc.fetch, now: () => at + shift * 500 });
  const cold = await warmCurve(recent);
  assert.equal(cold.status, 200);
  assert.deepEqual([...new Set(rpc.calls.map(call => call.url))], [alchemyUrl]);
  assert.equal(rpc.peak(), 2);
  rpc.calls.length = 0;
  shift = 260;
  assert.equal((await curveRequest(recent)).status, 200);
  assert.equal((await recent({ query: query('venue=launchpad') })).status, 200);
  assert.deepEqual([...new Set(rpc.calls.map(call => call.url))], [NETS.mainnet.rpc]);
});

test('稳态公共节点重试用尽后由 Alchemy 兜底同一次读取', async () => {
  let shift = 0, failures = 0;
  const waits = [];
  const rpc = fixture(undefined, () => shift, ({ url, method }) => {
    if (shift && url === NETS.mainnet.rpc && method === 'eth_getLogs' && failures++ < 4) {
      return new Response(alchemyKey, { status: 502 });
    }
  });
  const recent = createRecent({ alchemyKey, fetch: rpc.fetch, now: () => at + shift * 500,
    curveSleep: async ms => { waits.push(ms); },
  });
  assert.equal((await warmCurve(recent)).status, 200);
  rpc.calls.length = 0;
  shift = 260;
  const result = await curveRequest(recent);
  assert.equal(result.body.toMs, at + 130_000);
  assert.deepEqual(waits, [2000, 4000, 8000]);
  const [first, ...next] = rpc.calls.filter(call => call.method === 'eth_getLogs');
  assert.ok(next.slice(0, 4).every(call => JSON.stringify(call.arg) === JSON.stringify(first.arg)));
  assert.deepEqual(next.slice(0, 4).map(call => call.url), [...Array(3).fill(NETS.mainnet.rpc), alchemyUrl]);
});

test('Alchemy 收到 429 后进入冷却，公共节点接手且密钥不会泄露', async () => {
  const rpc = fixture(undefined, undefined, ({ url }) => url === alchemyUrl
    ? new Response(alchemyKey, { status: 429, headers: { 'Retry-After': '30' } }) : undefined);
  const recent = createRecent({ alchemyKey, fetch: rpc.fetch, now: () => at });
  const warming = [];
  const first = await curveRequest(recent, task => { warming.push(task); });
  assert.equal(first.status, 503);
  assert.equal(JSON.stringify(first).includes(alchemyKey), false);
  await warming[0];
  const full = await curveRequest(recent);
  assert.equal(full.status, 200);
  assert.equal(JSON.stringify(full).includes(alchemyKey), false);
  assert.deepEqual(rpc.calls.slice(0, 2).map(call => call.url), [alchemyUrl, NETS.mainnet.rpc]);
  assert.equal(rpc.calls.filter(call => call.url === alchemyUrl).length, 1);
});

test('Alchemy 异常及公共节点失败时响应和后台错误均不包含密钥', async () => {
  const rpc = fixture(undefined, undefined, ({ url }) => {
    if (url === alchemyUrl) throw new Error(alchemyUrl);
    return Response.json({ error: { message: alchemyKey } });
  });
  const recent = createRecent({ alchemyKey, fetch: rpc.fetch, now: () => at, curveSleep: async () => {} });
  const warming = [];
  const first = await curveRequest(recent, task => { warming.push(task); });
  assert.equal(first.status, 503);
  assert.equal(await warming[0], undefined);
  assert.equal(JSON.stringify(first).includes(alchemyKey), false);
  assert.ok(rpc.calls.some(call => call.url === alchemyUrl));
  await curveRequest(recent, task => { warming.push(task); });
  await warming[1];
});

test('Alchemy 一小时预算用尽后只走公共节点，一小时后恢复预算', async () => {
  let shift = 0;
  const rpc = fixture(undefined, () => shift, () => {});
  const recent = createRecent({ alchemyKey, alchemyHourlyLimit: 3, fetch: rpc.fetch, now: () => at + shift * 500 });
  assert.equal((await warmCurve(recent)).status, 200);
  assert.deepEqual(rpc.calls.slice(0, 3).map(call => call.url), Array(3).fill(alchemyUrl));
  assert.ok(rpc.calls.slice(3).every(call => call.url === NETS.mainnet.rpc));
  rpc.calls.length = 0;
  shift = 7202;
  let background;
  const recovered = await curveRequest(recent, task => { background = task; });
  assert.equal(recovered.status, 200);
  await background;
  assert.equal((await curveRequest(recent)).body.toMs, at + shift * 500);
  assert.equal(rpc.calls.filter(call => call.url === alchemyUrl).length, 3);
});

test('未配置密钥时曲线 RPC 始终使用公共节点', async () => {
  const rpc = fixture();
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  assert.equal((await warmCurve(recent)).status, 200);
  assert.deepEqual([...new Set(rpc.calls.map(call => call.url))], [NETS.mainnet.rpc]);
});

test('全量读取涵盖恰好位于窗口起点的全部同秒区块', async () => {
  const from = head - 7201;
  const rpc = fixture(arg => {
    if (!isLaunchFilter(arg) || Number(arg.fromBlock) > from || Number(arg.toBlock) < from) return [];
    return [{ ...launch(from), blockTimestamp: timestamp(from + 1) }];
  }, undefined, ({ method, arg }) => {
    if (method === 'eth_getBlockByNumber' && Number(arg) === from) {
      return Response.json({ result: { number: arg, timestamp: timestamp(from + 1) } });
    }
  });
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  const { body } = await warmCurve(recent);
  assert.equal(body.minutes[0].counts.launchpad, 1);
});

test('合并场所快照与地图共用填充轮次，冷实例和热实例均遵守缓存契约', async () => {
  const rpc = fixture(arg => isLaunchFilter(arg) ? [launch(head)] : []);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at });
  const request = scope => recent({ query: query('venue=' + scope) });
  const combined = await request('all');
  assert.equal(combined.status, 200);
  assert.ok(rpc.calls.length > 0, '冷实例应触发一轮填充');
  assert.equal(combined.body.venues.launchpad.events.length, 1);
  const calls = rpc.calls.length;
  const single = await request('launchpad');
  assert.deepEqual(combined.body.venues.launchpad.events, single.body.events);
  const again = await request('all');
  assert.equal(again.status, 200);
  assert.equal(rpc.calls.length, calls, '缓存有效期内不应再次查链');
  const full = Object.keys(again.body.venues).length;
  assert.equal(full, RECENT_VENUES.length);
  assert.equal(again.headers['Vercel-CDN-Cache-Control'], edgeCache);
});

test('曲线冷实例先返回同区域旧曲线，再写入后台完成的新曲线', async () => {
  let cached;
  const curveCache = { async get() { return cached; }, async set(value) { cached = value; } };
  const original = createRecent({ fetch: fixture().fetch, now: () => at, curveCache });
  const previous = await warmCurve(original);
  const shift = 7200;
  const rpc = fixture(() => [], () => shift);
  const recent = createRecent({ fetch: rpc.fetch, now: () => at + shift * 500, curveCache });
  let background;
  const initial = await curveRequest(recent, task => { background = task; });
  assert.equal(initial.status, 200);
  assert.deepEqual(initial.body, previous.body);
  assert.equal(initial.headers['Vercel-CDN-Cache-Control'], edgeCache);
  const refreshing = await recent({ query: query('curve=latest') });
  assert.equal(refreshing.status, 503);
  assert.equal(refreshing.headers['Vercel-CDN-Cache-Control'], 'no-store');
  assert.ok(background);
  await background;
  assert.equal(cached.toMs, at + shift * 500);
  assert.equal((await recent({ query: query('curve=latest') })).body.toMs, cached.toMs);
});
