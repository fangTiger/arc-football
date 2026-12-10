import { isMulticall, mockMulticall, multicallItems } from './helpers/multicall.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { USDC, USDC_NATIVE_LOG, NETS } from '../src/config.js';
import { TOKENS } from '../src/venue/venue-tokens.js';
import { TOKEN, UNKNOWN, POOL, listingLog, swapLog } from './fixtures/exchange/logs.mjs';

const exchange = () => import('../src/venue/exchange/rules.js');
const filters = () => import('../src/venue/exchange/filters.js');
const config = () => import('../src/venue/exchange/config.js');
const now = 3_600_000 * 5 + 120_000;
const eurc = Object.keys(TOKENS).find(id => TOKENS[id].symbol === 'EURC');
const pair = { token0: USDC, token1: TOKEN, nativeUsdc: true };
const bot = '0x5064f75c4507ce3cc93fffe5b30c2362d56e163b';
const router = '0x4fca4a51ab4f23a7447b3284fbd7d73289a89fb1';
const aggregator = '0x09ad820aac5779683b481c4674208a4e1b024afa';
const swap = (parse, index, props, tokens = pair) => ({
  ...parse(swapLog(100, index, now, props), { now }), pair: tokens,
});

test('按地址表归类入口，忽略大小写并提供中英文依据', async () => {
  const { channelOf } = await import('../src/venue/exchange/channels.js');
  for (const [sender, type] of [[router, 'router'], [aggregator, 'aggregator'], [bot, 'bot'], [UNKNOWN, 'other']]) {
    const result = channelOf(sender);
    assert.equal(result.type, type);
    assert.ok(result.basis.zh && result.basis.en);
    assert.deepEqual(channelOf(sender.toUpperCase()), result);
  }
  assert.equal(channelOf().type, 'other');
});

test('渠道以全部本时段成交为分母，分别累计计价币，补查与重放不重复入账', async () => {
  const { reduceExchange, exchangeSummary } = await exchange();
  const { parseExchange } = await filters();
  const unknown = swap(parseExchange, 1, { sender: bot }, null);
  const events = [
    swap(parseExchange, 0, { sender: bot }),
    unknown,
    swap(parseExchange, 2, { sender: bot }, { token0: TOKEN, token1: UNKNOWN }),
    swap(parseExchange, 3, { version: 'v3', sender: bot, amount1: 5_000_000n }, { token0: TOKEN, token1: eurc }),
    ...Array.from({ length: 6 }, (_, i) => swap(parseExchange, i + 4, { sender: router })),
  ];
  const first = reduceExchange(undefined, { now, events }).state;
  assert.deepEqual(first.channels.bot, { count: 4, usdc: 1, eurc: 5 });
  const details = { kind: 'details', pool: unknown.pool, pair, events: [] };
  const next = reduceExchange(first, { now, events: [unknown, details, details] }).state;
  assert.deepEqual(next.channels.bot, { count: 4, usdc: 2, eurc: 5 });
  assert.equal(exchangeSummary(next).autoShare, .4);
  assert.equal(exchangeSummary(reduceExchange(next, { now: now + 3_600_000, events: [] }).state).autoShare, null);
});

test('回填成交按兑换事件的 sender 归类，报告和记分牌显示自动交易占比', async () => {
  const { configureExchange } = await config();
  const { reduceExchange, exchangeSummary } = await exchange();
  await import('../src/venue/exchange/copy.js');
  const { exchangeHud, exchangeReport } = await import('../src/venue/exchange/hud.js');
  const signal = new AbortController().signal;
  const priorHour = now - 121_000;
  const venue = configureExchange(NETS.mainnet, { pairs: { get: () => pair }, fill: async () => ({
    logs: [swapLog(99, 0, priorHour, { sender: bot }), ...Array.from({ length: 10 }, (_, i) =>
      swapLog(100, i, now, { version: i % 2 ? 'v4' : 'v3', sender: i < 3 ? bot : UNKNOWN }))],
    head: 100, blockSeconds: 121,
  }) });
  const { events } = await venue.backfill(null, [], { now, signal });
  const { state } = reduceExchange(undefined, { now, events });
  assert.ok(state.recent.every(trade => trade.animate === false));
  assert.deepEqual(state.recent.map(trade => trade.channel.type), [...Array(3).fill('bot'), ...Array(7).fill('other')]);
  const metric = metrics => metrics.find(({ label }) => label === 'Automated trade share');
  assert.equal(metric(exchangeHud({ state }, {}, NETS.mainnet).metrics)?.value, '30%');
  assert.equal(metric(exchangeReport({ data: exchangeSummary(state) }, NETS.mainnet).metrics)?.value, '30%');
  const empty = reduceExchange(undefined, { now, events: [] }).state;
  assert.equal(metric(exchangeHud({ state: empty }, {}, NETS.mainnet).metrics)?.value, '—');
  assert.equal(metric(exchangeReport({ data: exchangeSummary(empty) }, NETS.mainnet).metrics)?.emptyValue, '—');
});

test('交易所解析上线日志并映射原生 USDC，专属过滤器不查询其日志地址', async () => {
  const { EXCHANGE_FILTERS, parseInitialize, exchangeMapSample } = await filters();
  const log = listingLog(100, 0, now);
  assert.deepEqual(parseInitialize(log, { now }).pair, pair);
  assert.equal(parseInitialize({ ...log, address: UNKNOWN }), null);
  assert.equal(parseInitialize({ ...log, data: '0x' }), null);
  assert.ok(!JSON.stringify(EXCHANGE_FILTERS).includes(USDC_NATIVE_LOG));
  assert.equal(EXCHANGE_FILTERS.length, 2);
  assert.equal(exchangeMapSample.matches(log), false);
  assert.equal(exchangeMapSample.matches(swapLog(100, 1, now)), true);
});

test('同一交易对跨池汇总，从最早成交计算涨跌，分别累计 USDC 和 EURC', async () => {
  const { reduceExchange, exchangeSummary, rankQuotes } = await exchange();
  const { parseExchange } = await filters();
  const first = swap(parseExchange, 0, { amount0: -(3n * 10n ** 18n) });
  const latest = swap(parseExchange, 1, { pool: '0x' + '42'.repeat(32), sqrt: 2n ** 97n });
  const euro = swap(parseExchange, 2, { version: 'v3', amount0: -100n, amount1: 5_000_000n },
    { token0: TOKEN, token1: eurc });
  const other = swap(parseExchange, 3, {}, { token0: TOKEN, token1: UNKNOWN });
  const { state } = reduceExchange(undefined, { now, events: [latest, first, euro, other, latest] });
  assert.deepEqual([state.count, state.usdc, state.eurc, state.other], [4, 4, 5, 1]);
  const usd = rankQuotes(state, 'change').find(row => row.unit === 'USDC');
  assert.deepEqual([usd.count, usd.change, usd.latest.price, usd.latest.direction], [2, -.75, 2.5e-11, 'buy']);
  assert.equal(exchangeSummary(state).topVolume.unit, 'EURC');
  assert.equal(exchangeSummary(state).topFall.key, usd.key);
});

test('未知代币按计价币成交额进榜，补齐价格后不重复计数', async () => {
  const { exchangeTokenLabel, reduceExchange, rankQuotes } = await exchange();
  const { parseExchange } = await filters();
  assert.equal(exchangeTokenLabel(UNKNOWN), '代币 0x1234…abcd');
  const event = swap(parseExchange, 1, {}, { token0: USDC, token1: UNKNOWN, nativeUsdc: true });
  const lowerVolume = swap(parseExchange, 0, { amount0: -(10n ** 17n) });
  const first = reduceExchange(undefined, { now, events: [lowerVolume, event] }).state;
  const pending = rankQuotes(first)[0];
  assert.equal(pending.latest.base, UNKNOWN);
  assert.equal(pending.latest.price, null);
  assert.equal(pending.change, undefined);
  assert.deepEqual(pending.points, []);
  const { state } = reduceExchange(first, { now, events: [{ kind: 'details', events: [{ ...event, decimals: 8 }] }] });
  assert.equal(state.count, 2);
  assert.equal(state.usdc, 1.1);
  assert.equal(rankQuotes(state)[0].change, 0);
  assert.equal(rankQuotes(state)[0].count, 1);
  assert.equal(rankQuotes(state)[0].points.length, 1);
  assert.equal(rankQuotes(reduceExchange(first, { now, events: [{ kind: 'visit' }] }).state)[0].change, undefined);
});

test('新上市栏仅保留最近六条，报告计入全部，时段切换清空成交额', async () => {
  const { reduceExchange, exchangeSummary } = await exchange();
  const { parseExchange } = await filters();
  const events = Array.from({ length: 7 }, (_, i) => parseExchange(listingLog(100, i, now), { now }));
  const { state } = reduceExchange(undefined, { now, events });
  assert.deepEqual(state.listings.map(event => event.ref.logIndex), [6, 5, 4, 3, 2, 1]);
  assert.equal(exchangeSummary(state).newListings, 7);
  assert.equal(reduceExchange(state, { now: now + 3_600_000, events: [] }).state.newListings, 0);
});

test('大宗只接收至少一万 USDC 的实时成交，显示一条并最多排队三条', async () => {
  const { createBlockTrades } = await exchange();
  const trades = createBlockTrades();
  trades.add({ amount: 100_000, unit: 'USDC', large: true, animate: false }, 0);
  trades.add({ amount: 100_000, unit: 'EURC' }, 0);
  for (let i = 0; i < 5; i++) trades.add({ id: i, large: true }, 0);
  assert.equal(trades.current.id, 0);
  assert.equal(trades.queued, 3);
  for (let i = 1; i <= 3; i++) {
    trades.tick(3000 * i);
    assert.equal(trades.current.id, i);
  }
  trades.tick(12_000);
  assert.equal(trades.current, undefined);
});

test('回填两个过滤器共用字节和请求上限，资产只读登记的四个 totalSupply', async () => {
  const { configureExchange, EXCHANGE_ASSETS, EXCHANGE_BACKFILL_BUDGET } = await config();
  const calls = [];
  const venue = configureExchange(NETS.mainnet, {
    pairs: { get: () => pair },
    fill: async options => {
      calls.push(options);
      return { logs: [listingLog(100, 0, now)], bytes: 424, requests: 2, head: 100, blockSeconds: .5 };
    },
    read: async (to, selector) => { calls.push({ to, selector }); return '0x' + '0'.repeat(64); },
  });
  const result = await venue.backfill(null, [], { now, signal: new AbortController().signal });
  assert.equal(result.events.length, 1);
  assert.deepEqual([calls[0].minutes, calls[0].maxBytes, calls[0].maxRequests], [5, 150_000, 6]);
  assert.equal(calls[0].companion.topics.length, 1);
  assert.equal(venue.liveQuery.intervalMs, 12_000);
  assert.equal(venue.liveQuery.backfillBudget, EXCHANGE_BACKFILL_BUDGET);
  assert.ok(Object.values(await venue.supplies()).every(value => value === 0n));
  assert.deepEqual(calls.slice(1), EXCHANGE_ASSETS.map(to => ({ to, selector: '0x18160ddd' })));
  assert.equal(POOL.length, 66);
});

test('回填在低流量时能合并双过滤器完整覆盖五分钟，且留在请求上限内', async () => {
  const { createBackfill } = await import('../src/venue/backfill.js');
  const { configureExchange } = await config();
  const calls = [];
  const fill = createBackfill({
    bucket: () => ({ acquire: async () => {} }),
    rpc: async (_, method, [filter], _timeout, report) => {
      calls.push([method, filter]);
      report(49);
      return [];
    },
  });
  const venue = configureExchange(NETS.mainnet, { fill });
  const result = await venue.backfill(null, [], { head: 1000, blockSeconds: .5, now, signal: new AbortController().signal });
  assert.equal(result.coveredFromBlock, 401);
  assert.equal(result.truncated, false);
  assert.equal(result.requests, 4);
  assert.equal(calls[3][1].fromBlock, '0x191');
  assert.equal(calls[3][1].address, undefined);
});

test('重进活跃交易对按五分钟内第一笔报价设基准，走势图仍只保留 24 点', async () => {
  const { reduceExchange, rankQuotes } = await exchange();
  const { parseExchange } = await filters();
  const events = Array.from({ length: 35 }, (_, index) => ({
    ...swap(parseExchange, index, { sqrt: BigInt(index + 1) * 2n ** 96n }), at: now - 60_000 + index * 1000,
  }));
  const { state } = reduceExchange(undefined, { now, events });
  const before = rankQuotes(state)[0];
  const reopened = reduceExchange(state, { now: now + 800, events: [{ kind: 'visit' }] }).state;
  assert.equal(before.points.length, 24);
  assert.equal(rankQuotes(reopened)[0].change, before.change);
});

test('池键额度耗尽后仍可查询 12 个代币位数，同一代币并发共享和缓存', async () => {
  const { createPairCache } = await import('../src/venue/bazaar/pairs.js');
  let clock = now;
  const calls = [];
  const pairs = createPairCache({ net: NETS.mainnet, lookupLimit: 2, now: () => clock,
    bucket: { acquire: async () => {} }, rpc: async (_, method, [call]) => {
      calls.push([method, call]);
      if (isMulticall(call)) return '0x';
      return call.data === '0x313ce567' ? '0x' + '8'.padStart(64, '0') : '0x' + '0'.repeat(64);
    },
  });
  await pairs.resolve({ version: 'v3', pool: UNKNOWN });
  assert.deepEqual(await Promise.all([pairs.resolveDecimals(UNKNOWN), pairs.resolveDecimals(UNKNOWN)]), [8, 8]);
  assert.equal(await pairs.resolveDecimals(UNKNOWN), 8);
  assert.deepEqual(calls.filter(([, call]) => call.data === '0x313ce567'), [
    ['eth_call', { to: UNKNOWN, data: '0x313ce567' }],
  ]);
  const token = i => '0x' + (i + 1).toString(16).padStart(40, '0');
  for (let i = 0; i < 11; i++) assert.equal(await pairs.resolveDecimals(token(i)), 8);
  assert.equal(await pairs.resolveDecimals(token(11)), undefined);
  assert.equal(calls.length, 15);
  clock += 30_000;
  assert.equal(await pairs.resolveDecimals(token(11)), 8);
});

test('延后取得位数时补齐同池历史，回填动作仍静止并保留历史基准', async () => {
  const { reduceExchange, rankQuotes } = await exchange();
  const { parseExchange } = await filters();
  const tokens = { token0: USDC, token1: UNKNOWN, nativeUsdc: true };
  const first = { ...swap(parseExchange, 0, {}, tokens), pending: true, animate: false };
  const second = { ...swap(parseExchange, 1, { sqrt: 2n ** 97n }, tokens), pending: true };
  const details = { kind: 'details', pool: POOL, pair: tokens, events: [first], retry: true };
  const { state } = reduceExchange(undefined, { now, events: [first, details, second] });
  const result = reduceExchange(state, { now, events: [{ ...details, retry: false, decimals: 8, events: [{ ...second, decimals: 8 }] }] });
  assert.equal(result.state.count, 2);
  assert.equal(rankQuotes(result.state)[0].change, -.75);
  assert.equal(rankQuotes(result.state)[0].count, 2);
  assert.equal(result.actions[0].animate, false);
  assert.equal(result.state.pending.size, 0);
});

test('交易所的金融区留空范围与四座既有场所分离', async () => {
  const { LAYOUT } = await import('../src/world/catalog.js');
  const venue = LAYOUT.find(({ id }) => id === 'exchange');
  assert.equal(venue.district, 'finance');
  assert.equal(venue.status, 'live');
  for (const place of LAYOUT.filter(place => place.district === 'finance' && place !== venue)) {
    const distance = Math.hypot(venue.pos[0] - place.pos[0], venue.pos[1] - place.pos[1]);
    assert.ok(distance > venue.clear + place.clear, place.id);
  }
});


test('未知池按成交笔数、已知池的未知位数按成交额一次提交', async () => {
  const { configureExchange } = await config();
  const { createPairCache, V4_POSITION_MANAGER } = await import('../src/venue/bazaar/pairs.js');
  const { reduceExchange, exchangeSummary, rankQuotes } = await exchange();
  const quiet = '0x' + '24'.repeat(32);
  const calls = [];
  const pairs = createPairCache({ net: NETS.mainnet,
    bucket: { acquire: async () => {} }, rpc: async (_, method, [call]) => {
      assert.equal(method, 'eth_call');
      calls.push(multicallItems(call.data));
      return mockMulticall(call, item => item.to === V4_POSITION_MANAGER
        ? '0x' + '0'.repeat(64) + TOKEN.slice(2).padStart(64, '0')
        : '0x' + '8'.padStart(64, '0'));
    },
  });
  const venue = configureExchange(NETS.mainnet, { pairs, fill: async () => ({
    logs: [swapLog(100, 0, now, { pool: quiet }), swapLog(100, 1, now), swapLog(100, 2, now)],
    head: 100, blockSeconds: .5,
  }) });
  const signal = new AbortController().signal;
  const { events } = await venue.backfill(null, [], { now, signal });
  const { parseExchange } = await filters();
  const known = swap(parseExchange, 8, { pool: '0x' + '51'.repeat(32) }, { ...pair, token1: UNKNOWN });
  let { state } = reduceExchange(undefined, { now, events: [...events, { ...known, animate: false }] });
  const summary = () => exchangeSummary(state);
  const apply = batch => { state = reduceExchange(state, { now, events: batch }).state; };
  assert.deepEqual([summary().count, summary().other, summary().identifying], [4, 0, 3]);
  assert.deepEqual(calls, []);
  await venue.enrich(state, signal, apply);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].map(({ data }) => data === '0x313ce567' ? data : data.slice(10, 60)),
    [POOL.slice(2, 52), quiet.slice(2, 52), '0x313ce567']);
  assert.equal(calls[0][2].to, UNKNOWN);
  assert.equal(rankQuotes(state)[0].volume, 3);
  assert.equal(summary().count, 4);
  assert.equal(summary().identifying, 0);
  assert.ok(state.recent.every(trade => trade.animate === false));
});

test('位数按汇总成交额排序，补查返回空值时继续显示价格识别中', async () => {
  const { configureExchange } = await config();
  const { reduceExchange, rankQuotes } = await exchange();
  const { parseExchange } = await filters();
  const high = '0x' + '12'.repeat(20);
  const raw = amount => BigInt(amount) * 10n ** 18n;
  const events = [
    swap(parseExchange, 0, { amount0: -raw(9) }, { ...pair, token1: UNKNOWN }),
    swap(parseExchange, 1, { amount0: -raw(5) }, { ...pair, token1: high }),
    swap(parseExchange, 2, { amount0: -raw(5), pool: '0x' + '32'.repeat(32) }, { ...pair, token1: high }),
  ];
  const calls = [];
  const venue = configureExchange(NETS.mainnet, { pairs: {
    resolveDecimals: async token => { calls.push(token); return token === high ? 8 : null; },
  } });
  let { state } = reduceExchange(undefined, { now, events });
  await venue.enrich(state, new AbortController().signal, batch => {
    state = reduceExchange(state, { now, events: batch }).state;
  });
  assert.deepEqual(calls, [high, UNKNOWN]);
  assert.equal(rankQuotes(state)[0].points.length, 2);
  assert.equal(rankQuotes(state)[1].latest.price, null);
  assert.equal(state.pending.size, 0);
});

test('未知池只在流水显示缩写，识别为非计价池后才计入其他并进入报价带', async () => {
  const { reduceExchange } = await exchange();
  const { parseExchange } = await filters();
  await import('../src/venue/exchange/copy.js');
  const { exchangeHud, tradePair, quotePrice } = await import('../src/venue/exchange/hud.js');
  const known = swap(parseExchange, 0, {});
  const unknown = swap(parseExchange, 1, { pool: '0x' + '42'.repeat(32) }, null);
  let { state } = reduceExchange(undefined, { now, events: [known, unknown] });
  const hud = () => exchangeHud({ state }, {}, NETS.mainnet);
  assert.equal(state.identifying, 1);
  assert.equal(state.other, 0);
  assert.equal(tradePair(state.recent.at(-1)), '0x424242…4242');
  assert.equal(hud().ticker.length, 1);
  assert.equal(hud().actions.length, 2);
  const { DICT } = await import('../src/i18n.js');
  assert.equal(DICT.zh.exchangePricing, '价格识别中');
  assert.equal(quotePrice({ price: null }), 'Pricing…');
  assert.ok(hud().metrics.some(({ label, value }) => label === 'Identifying' && value === '1 trades'));
  const nonQuote = { token0: TOKEN, token1: UNKNOWN };
  state = reduceExchange(state, { now, events: [{ kind: 'details', pool: unknown.pool, pair: nonQuote, events: [] }] }).state;
  assert.equal(state.identifying, 0);
  assert.equal(state.other, 1);
  assert.equal(hud().ticker.length, 2);
});
