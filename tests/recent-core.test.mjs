import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { createRecent as createService } from '../server/recent-core.js';
import { NETS } from '../src/config.js';
import { LAUNCH_FILTER } from '../src/venue/launchpad/filters.js';

const createRecent = options => createService({ minIntervalMs: 0, ...options });
const at = 1_800_000_000_000;
const head = 10_000;
const hex = n => '0x' + n.toString(16);
const timestamp = block => hex(at / 1000 - Math.ceil((head - block) / 2));
const hash = n => '0x' + n.toString(16).padStart(64, '0');
const launch = (block, index = 0) => ({
  blockNumber: hex(block), blockTimestamp: timestamp(block), transactionHash: hash(block), logIndex: hex(index),
  address: '0x' + 'a'.repeat(40), topics: LAUNCH_FILTER.topics, data: hash(1),
});
const query = scope => new URLSearchParams(scope);
const isLaunchFilter = arg => JSON.stringify(arg?.topics) === JSON.stringify(LAUNCH_FILTER.topics);

function fixture(logs = () => [], shift = () => 0) {
  const calls = [];
  let active = 0, peak = 0;
  return { calls, peak: () => peak, fetch: async (url, request) => {
    assert.equal(url, NETS.mainnet.rpc);
    const { method, params: [arg] } = JSON.parse(request.body);
    calls.push({ method, arg });
    peak = Math.max(peak, ++active);
    try {
      await new Promise(resolve => setImmediate(resolve));
      request.signal.throwIfAborted();
      if (method === 'eth_getBlockByNumber') {
        const block = arg === 'latest' ? head + shift() : Number(arg);
        return Response.json({ result: { number: hex(block), timestamp: timestamp(block) } });
      }
      assert.equal(method, 'eth_getLogs');
      const result = logs(arg);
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
  assert.equal(venue.headers['Vercel-CDN-Cache-Control'], 'public, s-maxage=120, stale-while-revalidate=180');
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
    assert.match(res.headers['Vercel-CDN-Cache-Control'], /s-maxage=120/);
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
    assert.match(cold.headers['Vercel-CDN-Cache-Control'], /no-store/);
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
  const [first, concurrent] = await Promise.all([request(), request()]);
  assert.equal(first.status, 200);
  assert.deepEqual(concurrent, first);
  assert.equal(first.headers['Vercel-CDN-Cache-Control'], 'public, s-maxage=120, stale-while-revalidate=180');
  assert.equal(first.body.sampled, true);
  assert.equal(first.body.fromMs, at - 3_600_000);
  assert.equal(first.body.minutes.length, 60);
  assert.ok(first.body.minutes[0].counts.stadium > 0);
  const events = first.body.minutes.flatMap(minute => minute.events);
  assert.ok(events.some(event => event.place === 'stadium' && event.tier === 'major'));
  assert.ok(events.every(event => Object.keys(event).sort().join(',') === 'amount,at,kind,place,tier'));
  assert.doesNotMatch(JSON.stringify(first.body), /0x[\da-f]{40}/i);
  assert.ok(gzipSync(JSON.stringify(first.body)).length <= 15_000);
  assert.ok(rpc.calls.filter(call => call.method === 'eth_getLogs').length <= 186);
  assert.deepEqual(await request(), first);
  rpc.calls.length = 0;

  shift = 480;
  const next = await request();
  assert.equal(next.status, 200);
  assert.equal(next.body.toMs, at + 240_000);
  assert.equal(next.body.minutes[0].counts.stadium, undefined);
  assert.ok(next.body.minutes.at(-1).counts.stadium > 0 || next.body.minutes.at(-2).counts.stadium > 0);
  const logs = rpc.calls.filter(call => call.method === 'eth_getLogs');
  assert.ok(logs.length > 0 && logs.length <= 12);
  assert.ok(logs.every(({ arg }) => Number(arg.fromBlock) > head && Number(arg.toBlock) - Number(arg.fromBlock) < 5));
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
  const result = await recent({ query: query('curve=') });
  assert.equal(result.status, 200);
  assert.equal(result.body.minutes.filter(minute => minute.counts.gallery === 24).length, 60);
});
