import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCityCore } from '../src/city/bus.js';
import { NETS, PICK, TRANSFER_TOPIC, USDC } from '../src/config.js';
import { legacyFeedReducer } from './helpers/legacy-feed.mjs';

const { logs } = JSON.parse(readFileSync(new URL('./fixtures/city/merged-30.json', import.meta.url), 'utf8'));
const expectedCounts = { 'usdc.transfer': 17, 'eurc.transfer': 3, 'usdc.auth': 1, x402: 1 };
const nonzeroCounts = counts => Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));

function compare(core, state, batch, now) {
  const usdc = batch.filter(log => log.address.toLowerCase() === USDC && log.topics[0] === TRANSFER_TOPIC);
  const legacy = legacyFeedReducer(state, usdc, now);
  const next = core.ingest(batch, now);
  assert.deepEqual(next.transfers, legacy.transfers);
  assert.deepEqual(next.picked, legacy.picked);
  return { next, legacy };
}

test('合并查询样本的球场转账、上场标记与挑选结果逐项对拍', () => {
  const core = createCityCore(NETS.mainnet);
  const { next } = compare(core, null, logs, 10_000);
  assert.deepEqual(nonzeroCounts(core.state.counts), expectedCounts);
  assert.equal(next.picked.length, PICK);
  assert.equal(next.transfers.filter(event => event.onPitch).length, PICK);
  assert.equal(next.cityEvents.raw.length, 21);
  assert.deepEqual(next.cityEvents.compound.map(e => e.kind), ['x402']);
  // 首轮观测不足 15 秒，按 15 秒折算成每分钟：17 × 4 = 68
  assert.equal(next.heat['usdc.transfer'].rate, 68);
});

test('按完整区块切成重叠两轮后球场结果一致且城市事件只发一次', () => {
  const core = createCityCore(NETS.mainnet);
  const first = logs.filter(log => Number(log.blockNumber) >= 0x2125dbd && Number(log.blockNumber) <= 0x2125dca);
  const second = logs.filter(log => Number(log.blockNumber) >= 0x2125dca);
  const { next: a, legacy } = compare(core, null, first, 10_000);
  const { next: b } = compare(core, legacy.state, second, 13_000);
  const events = [a, b].flatMap(({ cityEvents }) => [...cityEvents.raw, ...cityEvents.compound]);
  assert.ok(a.cityEvents.raw.some(e => e.kind === 'eurc.transfer'));
  assert.ok(b.cityEvents.raw.length > 0);
  assert.equal(new Set(events.map(e => e.id)).size, 22);
  assert.equal(events.length, 22);
  assert.deepEqual(nonzeroCounts(core.state.counts), expectedCounts);
});

test('球场去重达到上限后只保留最近两千条，城市去重仍独立', () => {
  const core = createCityCore(NETS.mainnet);
  const batch = Array.from({ length: 5001 }, (_, i) => ({ ...logs[0], logIndex: '0x' + i.toString(16) }));
  const { legacy } = compare(core, null, batch, 10_000);
  const overlap = [batch[0], batch[3000], batch[3001], batch.at(-1)];
  const { next } = compare(core, legacy.state, overlap, 13_000);
  assert.deepEqual(next.transfers.map(e => e.idx), [0, 3000]);
  assert.deepEqual(next.cityEvents, { raw: [], compound: [] });
  assert.equal(core.state.counts['usdc.transfer'], 5001);
});

test('畸形地址与主题记为无效日志，同批球场转账仍正常处理', () => {
  const core = createCityCore(NETS.mainnet);
  const malformed = [
    { ...logs[0], address: { toLowerCase: 42 } },
    { ...logs[0], topics: [{ toLowerCase: 42 }, ...logs[0].topics.slice(1)] },
  ];
  const expected = legacyFeedReducer(null, [logs[0]], 10_000);
  const round = core.ingest([...malformed, logs[0]], 10_000);
  assert.deepEqual(round.transfers, expected.transfers);
  assert.deepEqual(round.picked, expected.picked);
  assert.deepEqual(core.state.dropped, { unknown: 0, invalid: 2, zero: 0, messagesOnly: 0, nonUsdc: 0 });
});

test('城市状态与事件载荷的改动不会污染最近结算', () => {
  const { logs: settlement } = JSON.parse(readFileSync(new URL('./fixtures/city/fx-settle.json', import.meta.url), 'utf8'));
  const core = createCityCore(NETS.mainnet);
  const round = core.ingest(settlement, 10_000);
  const snapshot = core.state.lastSettle;
  snapshot.rate = 0;
  snapshot.tradeIds.length = 0;
  round.cityEvents.compound.find(e => e.kind === 'fx.settle').payload.tradeIds.length = 0;
  assert.deepEqual(core.state.lastSettle, {
    usdcOut: 16.137987, eurcOut: 14.91, rate: 1.08236, tradeIds: [7538n],
  });
});
