import assert from 'node:assert/strict';
import test from 'node:test';
import * as meter from '../src/world/fee-meter.js';

const hex = value => `0x${value.toString(16)}`;
const gwei = value => hex(value * 1e9);
const history = {
  oldestBlock: '0x100',
  gasUsedRatio: [...Array(30).fill(0), ...Array(90).fill(.5)],
  baseFeePerGas: [...Array(119).fill(gwei(18)), gwei(20), gwei(99)],
  reward: [
    ...Array(30).fill([gwei(0), gwei(0)]),
    ...Array(45).fill([gwei(6), gwei(12)]),
    ...Array(45).fill([gwei(4), gwei(8)]),
  ],
};

test('区块电表统计空块、占用、各块小费的中位数和 10 万 gas 成本', () => {
  // 空块的小费分位为 0，不参与中位数；非空块 45 个 4 gwei、45 个 6 gwei，中位数为 5。
  const summary = meter.summarizeFeeHistory(history);
  assert.deepEqual(summary, {
    bars: history.gasUsedRatio,
    emptyShare: .25,
    avgUsed: .375,
    baseGwei: 20,
    tipP50Gwei: 5,
    tipP90Gwei: 10,
    per100k: .0025,
    oldestBlock: 256,
    newestBlock: 375,
  });
  assert.notEqual(summary.bars, history.gasUsedRatio);
  assert.equal(summary.per100k.toFixed(6), '0.002500');
});

test('区块不足 120 时使用节点返回的区块计算', () => {
  const summary = meter.summarizeFeeHistory({
    oldestBlock: '0x0', gasUsedRatio: [1], baseFeePerGas: [gwei(20), gwei(99)], reward: [[gwei(5), gwei(8)]],
  });
  assert.equal(summary.newestBlock, 0);
  assert.equal(summary.tipP50Gwei, 5);
  assert.equal(summary.emptyShare, 0);
});

test('区块电表拒绝无效的历史数据', () => {
  const invalid = [
    null, {}, { ...history, oldestBlock: '256' }, { ...history, oldestBlock: hex(Number.MAX_SAFE_INTEGER) },
    { ...history, gasUsedRatio: [] }, { ...history, gasUsedRatio: Array(120).fill(1.01) },
    { ...history, gasUsedRatio: Array(120) }, { ...history, gasUsedRatio: Array(120).fill(NaN) },
    { ...history, baseFeePerGas: history.baseFeePerGas.slice(1) },
    { ...history, baseFeePerGas: [...history.baseFeePerGas.slice(0, -1), '0xZ'] },
    { ...history, reward: Array(120).fill(['0x' + 'f'.repeat(250), '0x0']) },
    { ...history, reward: undefined }, { ...history, reward: history.reward.slice(1) },
    { ...history, reward: Array(120).fill([gwei(1)]) }, { ...history, reward: Array(120).fill(['-0x1', '0x9']) },
  ];
  for (const result of invalid) assert.equal(meter.summarizeFeeHistory(result), null);
});

test('轮询只在钟楼面板打开、前台、未降级且场景运行时进行', () => {
  const state = { open: true, hidden: false, level: 0, running: true, now: 100, next: 100 };
  assert.equal(meter.shouldPollFeeMeter(state), true);
  for (const override of [{ open: false }, { hidden: true }, { level: 1 }, { level: undefined }, { running: false }]) {
    assert.equal(meter.shouldPollFeeMeter({ ...state, ...override }), false);
  }
});

test('轮询遵守 15 秒节流和在途请求限制', () => {
  const state = { open: true, hidden: false, level: 0, running: true, next: 100 + meter.FEE_METER_INTERVAL };
  assert.equal(meter.FEE_METER_INTERVAL, 15_000);
  assert.equal(meter.shouldPollFeeMeter({ ...state, now: 15_099 }), false);
  assert.equal(meter.shouldPollFeeMeter({ ...state, now: 15_100 }), true);
  assert.equal(meter.shouldPollFeeMeter({ ...state, now: 15_100, pending: true }), false);
});
