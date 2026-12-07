import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NETS } from '../src/config.js';
import { runRules } from '../src/venue/rules.js';

const HOUR = 3_600_000;
const { logs } = JSON.parse(readFileSync(new URL('./fixtures/city/bridge.json', import.meta.url), 'utf8'));
const event = (idx, domain, { amount = 5000, direction = 'out', protocol = 'cctp', finality = 1000, at, backfilled } = {}) => ({
  kind: 'bridge', hash: '0x' + '1'.repeat(64), idx, block: 256, blockTime: at, backfilled,
  payload: { domain, amount, amountRaw: BigInt(amount * 1e6), direction, protocol, finality },
});
const rules = async () => (await import('../src/venue/bridge/rules.js')).createBridgeRules().reduce;

test('跑车箱数与金额相符，未知域进其他链，同一 ref 只入账一次', async () => {
  const reduce = await rules();
  const base = event(0, 6), unknown = event(1, 99, { amount: 0.1, finality: 1500 });
  const next = runRules(reduce, undefined, { now: HOUR, events: [base, base, unknown] });
  assert.deepEqual(next.actions.map(({ vehicle, boxes, chain, lane }) => [vehicle, boxes, chain, lane]),
    [['sports', 4, 'Base', 6], ['truck', 1, '域 99', 'other']]);
  assert.equal(next.state.totals.trips, 2);
  assert.equal(next.state.totals.fastShare, 0.5);
  assert.equal(next.state.totals.outRaw, 5_000_100_000n);
  const later = runRules(reduce, next.state, { now: HOUR + 1, events: [base] });
  assert.equal(later.actions.length, 0);
  assert.equal(later.state.totals.trips, 2);
});

test('双向共用车道，整十分钟重排时按最近一小时车次选前五', async () => {
  const reduce = await rules();
  const first = runRules(reduce, undefined, { now: HOUR, events: [0, 1, 2, 3, 5].map((domain, idx) => event(idx, domain)) });
  const events = [event(20, 6, { direction: 'in' }), event(21, 6)];
  const next = runRules(reduce, first.state, { now: HOUR + 599_999, events });
  assert.deepEqual(next.state.lanes, first.state.lanes);
  assert.ok(next.actions.every(action => action.lane === 'other'));
  const changed = runRules(reduce, next.state, { now: HOUR + 600_000, events: [] });
  assert.equal(changed.state.lanes[0], 6);
  assert.equal(changed.state.lanes.length, 5);
  assert.equal(changed.state.totals.busiestLane.domain, 6);
  assert.equal(changed.state.routes.find(route => route.domain === 6).trips, 2);
  const expired = runRules(reduce, changed.state, { now: 3 * HOUR, events: [] });
  assert.deepEqual(expired.state.lanes, []);
});

test('整点清零并封存通行报表，空时段报表仍可读取', async () => {
  const reduce = await rules();
  const { buildBridgeReport, createBridgePeriod } = await import('../src/venue/bridge/report.js');
  const boundary = Date.parse('2026-12-06T22:00:00Z');
  let state = runRules(reduce, undefined, { now: boundary - 1000, events: [
    event(0, 6, { direction: 'in' }), event(1, 6, { direction: 'out', amount: 1500, protocol: 'gateway' }),
  ] }).state;
  const period = createBridgePeriod({ now: () => boundary - 1000, readState: () => state });
  const report = buildBridgeReport(period.roll(boundary), { net: NETS.mainnet, url: 'https://example.invalid' });
  state = runRules(reduce, state, { now: boundary, events: [] }).state;
  assert.equal(state.period.start, boundary);
  assert.equal(state.totals.trips, 0);
  assert.equal(report.data.totals.net, 3500);
  assert.equal(report.data.routes[0].in, 5000);
  assert.equal(report.data.topIn[0].amount, 5000);
  assert.equal(report.data.topOut[0].amount, 1500);
  assert.deepEqual(report.data.vehicleShare, { truck: 0, sports: 0.5, van: 0.5 });
  assert.equal(report.data.busiestMinute.trips, 2);
  assert.equal(report.firstBlock, 256);
  assert.equal(report.footer.url, 'https://example.invalid');
  const empty = buildBridgeReport(period.roll(boundary + HOUR), {});
  assert.equal(empty.period.empty, true);
  assert.deepEqual(empty.data.routes, []);
  assert.equal(empty.data.busiestMinute, null);
  assert.equal(empty.eventCount, 0);
});

test('真实交易回填进入本页与当前时段明细，不播放动画', async () => {
  const { bridgeBackfillConfig, createBridgeBackfill } = await import('../src/venue/bridge/config.js');
  const net = NETS.mainnet;
  const now = Number(logs[0].blockTimestamp) * 1000;
  const options = { net, head: Number(logs[0].blockNumber) };
  const config = bridgeBackfillConfig(options);
  assert.equal(config.address.length, 4);
  assert.equal(config.minutes, 30);
  assert.equal(config.maxBytes, 120_000);
  assert.equal(config.strictMaxBytes, true);
  // 回填按事件过滤，去掉只计数的 MessageSent（7 个 topic0）。
  assert.equal(config.topics[0].length, 7);
  let calls = 0;
  const fill = createBridgeBackfill({ read: async () => { calls++; return { logs }; }, now: () => now });
  const first = fill(options);
  assert.equal(fill(options), first);
  const { events } = await first;
  assert.equal(calls, 1);
  const next = runRules(await rules(), undefined, { now, events });
  assert.ok(next.actions.length > 0);
  assert.ok(next.actions.every(action => action.animate === false));
  assert.ok(next.state.routes.length > 0);
  assert.ok(next.state.totals.trips > 0);
  assert.equal(next.state.recentActions.length, next.actions.length);
  const resumed = await fill({ ...options, fromBlock: 1, signal: new AbortController().signal });
  assert.equal(calls, 2);
  assert.deepEqual(resumed.events, events);
});

test('地址回填超出 120 KB 即取消流，无车辆也不续页', async t => {
  const { createBackfill } = await import('../src/venue/backfill.js');
  const { createBridgeBackfill } = await import('../src/venue/bridge/config.js');
  let cancelled = false, requests = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const { method, params: [filter] } = JSON.parse(options.body);
    assert.equal(method, 'eth_getLogs');
    assert.equal(filter.address.length, 4);
    assert.equal(filter.topics[0].length, 7);
    requests++;
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(119_999).fill(97));
        controller.enqueue(new Uint8Array(2).fill(97));
      },
      cancel() { cancelled = true; },
    }));
  });
  const read = createBackfill({ bucket: () => ({ acquire: async () => {} }) });
  const fill = createBridgeBackfill({ read });
  const result = await fill({ net: NETS.mainnet, head: 10_000, blockSeconds: 0.2 });
  assert.deepEqual(result, { bytes: 120_000, requests: 1, truncated: true, events: [], emptyReason: '达到回填字节上限' });
  assert.equal(requests, 1);
  assert.equal(cancelled, true);
});

test('Arc 本链单独累计，域 26 运钞车保留并且不参与外链排名', async () => {
  const domains = [26, 26, 26, 0, 1, 2, 3, 5, 6];
  const { actions, state } = runRules(await rules(), undefined, { now: HOUR,
    events: domains.map((domain, idx) => event(idx, domain, { protocol: 'gateway' })) });
  assert.deepEqual(state.lanes, [0, 1, 2, 3, 5]);
  assert.deepEqual(actions.slice(0, 3).map(action => [action.lane, action.vehicle]), Array(3).fill([26, 'van']));
  assert.equal(state.routes.at(-1).domain, 26);
  assert.equal(state.routes.at(-1).trips, 3);
});
