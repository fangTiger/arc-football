import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const sourceModule = () => import('../src/venue/newsstand/sources/eqn.js');
const searchModule = () => import('../src/venue/newsstand/search.js');
const feedModule = () => import('../src/venue/newsstand/feed.js');
const fixture = name => JSON.parse(readFileSync(new URL('./fixtures/newsstand/' + name + '.json', import.meta.url)));
const news = fixture('news');
const channels = fixture('channels');
const flush = () => new Promise(resolve => setImmediate(resolve));

test('方程式新闻映射中英文、摘要、时间、频道、游标和链接', async () => {
  const { createEqnSource } = await sourceModule();
  const source = createEqnSource({ fetcher: async url => Response.json(url.pathname.endsWith('/channels') ? channels : news) });
  const page = await source.list({ limit: 20 });
  const [item, unsafe] = page.items;
  assert.equal(page.next, 'next');
  assert.deepEqual(item, {
    id: 931, time: Date.parse(news.items[0].time), channels: ['main', 'tradfi'], source: '示例资讯台',
    text: { zh: news.items[0].zh, en: news.items[0].en }, coins: ['USDC'],
    url: news.items[0].url, sourceUrl: news.items[0].source_url, ai: { summary: news.items[0].ai.summary.points },
  });
  assert.equal(unsafe.url, null);
  assert.deepEqual(await source.channels(), channels.channels.map(({ key, name_zh: zh, name_en: en }) => ({ key, zh, en })));
});

test('只接受绝对 HTTPS 链接', async () => {
  const { safeUrl } = await sourceModule();
  for (const url of ['http://example.org', '//example.org', 'javascript:alert(1)', 'data:text/html,hi', 'https:relative']) {
    assert.equal(safeUrl(url), null);
  }
  assert.equal(safeUrl('https://example.org'), 'https://example.org/');
});

test('精确搜索按拉丁边界、中文包含和币种全等匹配，空白分词取交集', async () => {
  const { matchesNews } = await searchModule();
  const item = { text: { en: 'Research team tracks [USDC] and xArc Arc10.', zh: '储备更新，Arc社区。' }, coins: ['CIRCLE'] };
  assert.ok(matchesNews(item, ' usdc   储备  CIRCLE '));
  assert.ok(matchesNews(item, 'arc'));
  assert.ok(!matchesNews({ ...item, text: { en: item.text.en, zh: '' } }, 'Arc'));
  assert.ok(!matchesNews(item, 'Circle'));
  assert.ok(!matchesNews(item, 'USDC 利率'));
  assert.ok(!matchesNews({ text: { en: 'CryptoArc2' }, coins: ['WARC'] }, 'ARC'));
});

test('搜索最多补两页，统计精确条数，满 10 条或无游标提前结束', async () => {
  const { searchNews } = await searchModule();
  for (const [matchCount, hasNext, pageCount] of [[1, true, 3], [10, true, 1], [1, false, 1]]) {
    const calls = [];
    const source = { async list(args) {
      calls.push(args);
      const page = calls.length;
      const items = Array.from({ length: 12 }, (_, i) => ({
        id: page * 100 + i, text: { en: i < matchCount ? 'Arc update' : 'research update' }, coins: [],
      }));
      return { items, next: hasNext ? String(page) : null };
    } };
    const result = await searchNews(source, { query: 'Arc', channel: 'main', coin: 'USDC' });
    assert.equal(calls.length, pageCount);
    assert.deepEqual(calls.map(call => call.before), [undefined, '1', '2'].slice(0, pageCount));
    assert.ok(calls.every(call => call.limit === 50 && call.channel === 'main' && call.coin === 'USDC'));
    assert.equal(result.items.length, 12 * pageCount);
    assert.equal(result.matches.length, matchCount * pageCount);
  }
});

test('429 依据 Retry-After 跨端点退避，期满恢复', async () => {
  const { createEqnSource } = await sourceModule();
  let at = 1000, calls = 0;
  const source = createEqnSource({ now: () => at, fetcher: async () => ++calls === 1
    ? new Response(null, { status: 429, headers: { 'Retry-After': '10' } }) : Response.json(news) });
  const limited = { status: 429, retryAt: 11000 };
  await assert.rejects(source.list(), limited);
  at = 10_999;
  await assert.rejects(source.channels(), limited);
  assert.equal(calls, 1);
  at++;
  assert.equal((await source.list()).items.length, news.items.length);
});

test('离场立即取消在途请求并清除刷新计时器，晚到结果不能推送', async t => {
  const { createNewsFeed } = await feedModule();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let signal, complete, calls = 0;
  const updates = [];
  const source = {
    list(options) {
      calls++;
      signal = options.signal;
      if (calls === 1) return Promise.resolve({ items: [], next: null });
      return new Promise(resolve => { complete = resolve; });
    },
    channels: async () => [],
  };
  const feed = createNewsFeed({ source, onChange: state => updates.push(state.status) });
  feed.start();
  await flush();
  assert.equal(calls, 1);
  t.mock.timers.tick(30_000);
  await flush();
  assert.equal(calls, 2);
  feed.stop();
  assert.ok(signal.aborted);
  const count = updates.length;
  complete({ items: [], next: null });
  await flush();
  t.mock.timers.tick(120_000);
  await flush();
  assert.equal(calls, 2);
  assert.equal(updates.length, count);
});

test('刷新以本次在场已读编号去重，同一时间戳的旧条目不会触发号外', async t => {
  const { createNewsFeed } = await feedModule();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const first = Array.from({ length: 7 }, (_, id) => ({ id, time: 1_000 }));
  const later = { id: 27, time: 999 };
  let page = first;
  const fresh = [];
  const feed = createNewsFeed({
    source: { list: async () => ({ items: page }), channels: async () => [] },
    onChange: state => fresh.push(...state.fresh.map(item => item.id)),
  });
  feed.start();
  await flush();
  assert.deepEqual(fresh, []);
  t.mock.timers.tick(30_000);
  await flush();
  assert.deepEqual(fresh, []);
  page = [...first, later];
  t.mock.timers.tick(30_000);
  await flush();
  assert.deepEqual(fresh, [later.id]);
  feed.stop();
});

test('在场限流后，到 Retry-After 时恢复最新页', async t => {
  const { createNewsFeed } = await feedModule();
  const { createEqnSource } = await sourceModule();
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000 });
  let listCalls = 0;
  const source = createEqnSource({ now: () => Date.now(), fetcher: async url => {
    if (url.pathname.endsWith('/channels')) return Response.json(channels);
    return ++listCalls === 1 ? new Response(null, { status: 429, headers: { 'Retry-After': '10' } }) : Response.json(news);
  } });
  const feed = createNewsFeed({ source, onChange() {}, now: () => Date.now() });
  feed.start();
  await flush();
  assert.equal(feed.stats().status, 'limited');
  t.mock.timers.tick(9999);
  await flush();
  assert.equal(listCalls, 1);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(listCalls, 2);
  assert.equal(feed.stats().status, 'ready');
  feed.stop();
});

test('地图抽样每 120 秒只请求一条，切回地图不会提前重发', async t => {
  const { createNewsMapSample } = await import('../src/venue/newsstand/map-sample.js');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000 });
  const replies = [], requests = [];
  const source = { async list(request) {
    requests.push(request);
    return { items: [{ time: Date.now() }] };
  } };
  const sampler = createNewsMapSample((id, sample) => { assert.equal(id, 'newsstand'); replies.push(sample); }, source);
  sampler.start();
  await flush();
  assert.equal(requests[0].limit, 1);
  assert.equal(replies[0].time, 1_000);
  sampler.stop();
  t.mock.timers.tick(30_000);
  sampler.start();
  t.mock.timers.tick(89_999);
  await flush();
  assert.equal(requests.length, 1);
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(replies.map(sample => sample.time), [1_000, 121_000]);
  sampler.stop();
  assert.ok(requests[1].signal.aborted);
});
