import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildL0Filter, REGISTRY } from '../src/city/registry.js';
import { classify } from '../src/city/classify.js';
import { assemble } from '../src/city/assemble.js';
import { NETS, TRANSFER_TOPIC } from '../src/config.js';
import { runRules } from '../src/venue/rules.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/city/fx-lifecycle.json', import.meta.url)));
const raw = fixture.logs.map(log => classify(log, REGISTRY.mainnet)).filter(Boolean);
const settlements = assemble(raw).events.filter(event => event.kind === 'fx.settle');
const now = Math.max(...raw.map(event => event.blockTime));
const fx = Object.keys(REGISTRY.mainnet.contracts).find(address => REGISTRY.mainnet.contracts[address].role === 'fx');
const pad = '0x' + fx.slice(2).padStart(64, '0');

test('真实成交 7590 生命周期、费用、两腿、时长与重复过滤', async () => {
  const { createFxRules } = await import('../src/venue/fx/rules.js');
  const rules = createFxRules();
  const batch = [...raw, ...settlements];
  const { state, actions } = runRules(rules.reduce, undefined, { events: batch, now });
  const trade = state.trades.get('7590');
  assert.equal(state.trades.size, 4);
  assert.deepEqual(actions.filter(a => a.tradeId === '7590' && a.kind === 'counter').map(a => a.counter), [1, 2, 3, 4]);
  assert.equal(trade.status, 2);
  assert.equal(trade.fees[0], 0n);
  assert.equal(trade.takerLeg.symbol, 'EURC');
  assert.equal(trade.rate, 1.080320);
  assert.equal(trade.paymentLegs.taker.symbol, 'EURC');
  assert.equal(trade.paymentLegs.taker.to, trade.maker);
  assert.equal(trade.paymentLegs.maker.symbol, 'USDC');
  assert.equal(trade.paymentLegs.maker.from, '0x95324ab22a20c4396be548c92e8f27bbb2fdb2a7');
  assert.equal(trade.paymentLegs.maker.to, '0xdb0d1f7d08b9b69a78241476122223ea08bc6405');
  assert.equal(trade.seconds, (trade.settleBlock - trade.firstBlock) * .55);
  assert.equal(runRules(rules.reduce, state, { events: batch, now }).actions.length, 0);
});

test('只看到后半程从第二柜台开始，空闲轮播不改变简报，空时段保留转账', async () => {
  const { createFxRules, PERIOD_MS, summarize } = await import('../src/venue/fx/rules.js');
  const { reduce } = createFxRules();
  const source = raw.filter(e => e.payload.tradeId === 7590n && ['fx.step2', 'fx.step4', 'fx.step5'].includes(e.kind));
  const settle = settlements.find(e => e.payload.tradeIds.includes(7590n));
  const { state, actions } = reduce(undefined, { events: [...source, settle], now: settle.blockTime });
  assert.deepEqual(actions.filter(a => a.kind === 'counter').map(a => a.counter), [2, 4]);
  assert.equal(state.trades.get('7590').steps.recorded, undefined);
  const bounds = { start: Math.floor(settle.blockTime / PERIOD_MS) * PERIOD_MS };
  bounds.end = bounds.start + PERIOD_MS;
  const rolled = reduce(state, { events: [], now: settle.blockTime + 180_000 });
  assert.equal(rolled.actions[0].kind, 'replay');
  assert.deepEqual(summarize(rolled.state, bounds), summarize(state, bounds));
  assert.equal(reduce(rolled.state, { events: [], now: settle.blockTime + 199_999 }).actions.length, 0);
  assert.equal(reduce(rolled.state, { events: [], now: settle.blockTime + 200_000 }).actions[0].kind, 'replay');
  const fresh = reduce(undefined, { events: raw.filter(e => e.kind === 'eurc.transfer'), now }).state;
  const summary = summarize(fresh, bounds);
  assert.equal(summary.count, 0);
  assert.ok(summary.eurc.count > 0);
});

test('未完成的状态只出现在结果段，结算步骤仍标记未观测到', async () => {
  const { createFxRules } = await import('../src/venue/fx/rules.js');
  const { fxHud } = await import('../src/venue/fx/hud.js');
  await import('../src/venue/fx/i18n.js');
  const event = raw.find(event => event.kind === 'fx.step5');
  const { state } = createFxRules().reduce(undefined, {
    now, events: [{ ...event, payload: { ...event.payload, newStatus: 1 } }],
  });
  const details = fxHud({ state, period: { start: now, end: now + 3600_000 }, backfill: {} }, {});
  const [steps, , result] = details.actions[0].sections;
  assert.equal(steps.fields.at(-1).content, undefined);
  assert.match(result.fields[1].value, /1$/);
});

test('最多保留 200 单且 maker 席位跨过 Z 后稳定编号', async () => {
  const { createFxRules } = await import('../src/venue/fx/rules.js');
  const { reduce } = createFxRules();
  const source = raw.find(event => event.kind === 'fx.step3');
  const events = Array.from({ length: 201 }, (_, i) => ({
    ...source, id: 'maker:' + i, idx: i, block: i + 1,
    payload: { ...source.payload, tradeId: BigInt(i), maker: '0x' + String(i % 28).padStart(40, '0') },
  }));
  const { state } = reduce(undefined, { events, now });
  assert.equal(state.trades.size, 200);
  assert.equal(state.trades.has('0'), false);
  assert.equal(state.trades.get('26').seat, 'Z+1');
  assert.equal(state.trades.get('54').seat, 'Z+1');
});

test('万块分段串行回填，按方向合并资金腿后读齐真实样本', async () => {
  const { createFxBackfill } = await import('../src/venue/fx/config.js');
  const calls = [];
  const read = createFxBackfill({ bucket: () => ({ acquire: async () => {} }), rpc: async (_, method, [filter], __, bytes, limit) => {
    assert.ok(limit <= 80_000);
    calls.push(filter ?? method);
    const logs = fixture.logs.filter(log => [filter.address].flat().includes(log.address) &&
      Number(log.blockNumber) >= Number(filter.fromBlock) && Number(log.blockNumber) <= Number(filter.toBlock) &&
      (!filter.topics || filter.topics.every((topic, i) => topic == null || topic === log.topics[i])));
    bytes(Buffer.byteLength(JSON.stringify(logs)));
    return logs;
  } });
  const result = await read({ net: NETS.mainnet, head: fixture.head, now });
  assert.equal(result.requests, 4);
  assert.equal(result.incomplete, false);
  assert.ok(result.bytes < 80_000);
  const escrow = calls.filter(call => call.address === fx);
  assert.deepEqual(escrow.map(({ fromBlock, toBlock }) => Number(toBlock) - Number(fromBlock) + 1),
    [10_000, Math.ceil(10_800 / .55) - 10_000]);
  assert.ok(calls.indexOf(escrow[1]) < calls.findIndex(call => Array.isArray(call.address)));
  assert.equal(calls[0].address, fx);
  assert.ok(!('topics' in calls[0]));
  assert.ok(calls.some(call => JSON.stringify(call.topics) === JSON.stringify([TRANSFER_TOPIC, pad])));
  assert.ok(calls.some(call => JSON.stringify(call.topics) === JSON.stringify([TRANSFER_TOPIC, null, pad])));
  assert.deepEqual(result.events.filter(event => event.kind === 'fx.settle').map(event => event.payload.tradeIds[0]),
    [7589n, 7590n, 7591n, 7592n]);
  assert.equal(buildL0Filter(NETS.mainnet).length, 1);
});

test('回填请求耗尽时停止翻页，记录原因', async () => {
  const { createFxBackfill } = await import('../src/venue/fx/config.js');
  let calls = 0;
  const read = createFxBackfill({ bucket: () => ({ acquire: async () => {} }), rpc: async () => {
    calls++;
    return [];
  } });
  const result = await read({ net: NETS.mainnet, head: fixture.head, now, blockSeconds: .08 });
  assert.equal(calls, 12);
  assert.equal(result.requests, 12);
  assert.equal(result.incompleteReason, 'requests');
  assert.equal(result.emptyReason, 'requests');
});

test('超限响应按实际剩余字节限制，保留前页', async () => {
  const { createFxBackfill } = await import('../src/venue/fx/config.js');
  const calls = [];
  const read = createFxBackfill({ bucket: () => ({ acquire: async () => {} }), rpc: async (_, method, params, timeout, bytes, limit) => {
    calls.push(limit);
    if (calls.length === 1) {
      bytes(79_900);
      return fixture.logs.filter(log => log.address === fx).slice(0, 1);
    }
    bytes(101);
    return fixture.logs;
  } });
  const result = await read({ net: NETS.mainnet, head: fixture.head, now });
  assert.deepEqual(calls, [80_000, 100]);
  assert.equal(result.incompleteReason, 'bytes');
  assert.equal(result.bytes, 80_000);
  assert.equal(result.incomplete, true);
  assert.equal(result.events.length, 1);
});

test('回填补齐先前总线留存的结算，保持唯一价格统计和真实开高低收', async () => {
  const { createFxRules, PERIOD_MS, summarize } = await import('../src/venue/fx/rules.js');
  const { reduce } = createFxRules();
  const last = settlements.at(-1);
  const retained = reduce(undefined, { events: [last], now }).state;
  const trade = retained.trades.get(String(last.payload.tradeIds[0]));
  assert.equal(trade.steps.recorded, undefined);
  const result = reduce(retained, { events: [...raw, ...settlements], now });
  assert.equal(result.state.settlements.length, 4);
  assert.ok(result.state.trades.get(trade.id).steps.recorded);
  assert.equal(result.state.trades.get(trade.id).seat, 'A');
  const start = Math.floor(now / PERIOD_MS) * PERIOD_MS;
  const end = start + PERIOD_MS;
  const summary = summarize(result.state, { start, end });
  const expected = settlements.filter(event => event.blockTime >= start && event.blockTime < end);
  const rates = expected.map(event => event.payload.rate);
  assert.equal(summary.count, expected.length);
  assert.equal(summary.open, rates[0]);
  assert.equal(summary.high, Math.max(...rates));
  assert.equal(summary.low, Math.min(...rates));
  assert.equal(summary.close, rates.at(-1));
  assert.equal(summary.duration.reduce((sum, count) => sum + count, 0), summary.count);
  assert.ok(summary.candles.length && summary.seats.every(seat => seat.share === 1));
});

test('欧元柜台将第十五盏起合并显示，保留大额灯笼与全部转账计数', async () => {
  const { createFxRules, visibleLanterns, summarize, LANTERN_MS } = await import('../src/venue/fx/rules.js');
  const { reduce } = createFxRules();
  const transfer = raw.find(event => event.kind === 'eurc.transfer');
  const batch = Array.from({ length: 19 }, (_, idx) => ({
    ...transfer, idx, hash: '0x' + idx.toString(16).padStart(64, '0'), blockTime: now, payload: { ...transfer.payload, amount: idx === 0 ? 10_000 : .1,
      amountRaw: idx === 0 ? 10_000_000_000n : 100_000n },
  }));
  const { state, actions } = reduce(undefined, { events: batch, now });
  const lanterns = visibleLanterns(state.lanterns);
  assert.equal(actions.length, 19);
  assert.equal(lanterns.length, 15);
  assert.equal(lanterns[0].large, true);
  assert.equal(lanterns.at(-1).overflow, 5);
  assert.equal(summarize(state, { start: now, end: now + 1 }).eurc.count, 19);
  assert.equal(reduce(state, { events: [], now: now + LANTERN_MS }).state.lanterns.length, 0);
});

test('同一笔交易重复发出等额转账日志时只挂一盏灯笼，流水保留原始日志', async () => {
  const { createFxRules, visibleLanterns } = await import('../src/venue/fx/rules.js');
  const { reduce } = createFxRules();
  const transfer = raw.find(event => event.kind === 'eurc.transfer');
  const duplicate = { ...transfer, idx: transfer.idx + 1 };
  const { state } = reduce(undefined, { events: [transfer, duplicate, duplicate], now });
  assert.equal(state.transfers.length, 2);
  assert.equal(visibleLanterns(state.lanterns).length, 1);
});

test('只有一笔交易的收盘简报绘制五个不同纵轴刻度', async () => {
  const { fxReport } = await import('../src/venue/fx/report.js');
  const trade = { open: 1.08032, close: 1.08032, low: 1.08032, high: 1.08032, at: now };
  const labels = [];
  fxReport({ start: now, end: now + 3_600_000, data: {
    count: 1, candles: [trade], seats: [], duration: [], eurc: { count: 0, volume: 0 }, ...trade,
  } }).paper({ fillRect() {}, fillText(text) { if (/^1\.\d{6}$/.test(text)) labels.push(text); } });
  assert.equal(labels.length, 5);
  assert.equal(new Set(labels).size, 5);
});

test('已识别为汇兑结算的 EURC 支付流水不挂独立转账灯笼', async () => {
  const { createFxRules } = await import('../src/venue/fx/rules.js');
  const { reduce } = createFxRules();
  const transfer = raw.find(event => event.kind === 'eurc.transfer');
  const recorded = raw.find(event => event.kind === 'fx.step1');
  const { state } = reduce(undefined, { events: [transfer, { ...recorded, hash: transfer.hash }], now });
  assert.equal(state.transfers.length, 1);
  assert.equal(state.transfers[0].exchange, true);
  assert.equal(state.lanterns.length, 0);
});
