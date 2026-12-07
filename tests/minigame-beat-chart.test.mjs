import test from 'node:test';
import assert from 'node:assert/strict';
import { BPM, GRID, LEAD_IN, SPAN, buildChart } from '../src/minigames/beat/chart.js';

const transfer = (at, amount, key = String(at)) => ({ key, at, amount });
const hard = transfers => buildChart(transfers, { difficulty: 'hard' });

test('25 万 USDC 生成第 4 轨鲸鱼长按，谱面只暴露档位和时间', () => {
  const chart = hard([{ ...transfer(1000, 250_000, '0x' + 'a'.repeat(64)), address: '0x' + 'b'.repeat(40) }]);
  assert.deepEqual(chart, {
    notes: [{ id: 0, t: 2, lane: 3, hold: 1.25, whale: true, tier: 'gte100k' }],
    difficulty: 'hard', count: 1, from: 1000, to: 1000, maxTier: 'gte100k', short: true,
  });
});

test('谱面按原始时间压缩到 2 到 90 秒并量化，输入重排后保持确定', () => {
  assert.deepEqual([BPM, GRID, LEAD_IN, SPAN], [120, 0.25, 2, 88]);
  const input = [transfer(100, 0.1), transfer(135, 1), transfer(166, 100), transfer(200, 10_000)];
  const chart = hard(input);
  assert.deepEqual(chart, hard([input[2], input[0], input[3], input[1]]));
  assert.deepEqual(chart.notes.map(n => [n.t, n.lane, n.tier]), [
    [2, 0, 'lt1'], [32.75, 1, 'lt100'], [60, 2, 'lt10k'], [90, 3, 'lt100k'],
  ]);
  assert.deepEqual([chart.from, chart.to, chart.maxTier], [100, 200, 'lt100k']);
});

test('同格同轨取最大金额，同格总共只留最大的两个轨道', () => {
  const input = [transfer(0, 2, '甲'), transfer(0, 99, '乙'), transfer(0, 0.5, '丙'), transfer(0, 100, '丁')];
  assert.deepEqual(hard(input).notes.map(n => n.lane), [1, 2]);
  assert.equal(buildChart(input, { difficulty: 'easy' }).notes[0].lane, 2);
  assert.equal(buildChart([transfer(0, 10_000, '小'), transfer(0, 80_000, '大')]).notes[0].hold, 1);
});

test('过滤非法输入，空谱面无时间或最大档位，120 笔即达到样本门槛', () => {
  const invalid = [transfer(NaN, 10), transfer(0, 0), transfer(0, -1), transfer(0, Infinity)];
  assert.deepEqual(buildChart(invalid), {
    notes: [], difficulty: 'normal', count: 0, from: null, to: null, maxTier: null, short: true,
  });
  assert.equal(hard(Array.from({ length: 120 }, (_, at) => transfer(at, 1))).short, false);
});

test('连续十笔低额转账从第七笔开始改用相邻轨，最大额鲸鱼固定在第 4 轨', () => {
  const ten = amount => Array.from({ length: 10 }, (_, at) => transfer(at, amount));
  assert.deepEqual(hard(ten(0.5)).notes.map(n => n.lane), [0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
  assert.ok(hard(ten(100_000)).notes.every(n => n.whale && n.lane === 3));
  const holds = hard(ten(50_000)).notes;
  assert.deepEqual(holds.slice(6).map(n => [n.lane, n.hold, n.whale]), Array(4).fill([2, 0.75, false]));
});

test('中间轨优先挪向使用较少的邻轨，同格占用时尝试另一轨', () => {
  const run = Array.from({ length: 7 }, (_, at) => transfer(at + 1, 10));
  assert.equal(hard(run).notes.at(-1).lane, 0);
  assert.equal(hard([transfer(0, 0.5), ...run]).notes.at(-1).lane, 2);
  const occupied = hard([transfer(0, 0.5), ...run, transfer(7, 100, '同格')]);
  assert.deepEqual(occupied.notes.filter(n => n.t === 90).map(n => n.lane), [0, 2]);
});

test('长按截到同轨后继之前一格，不足一拍退化，理论时长封顶 2 秒', () => {
  const chart = hard([transfer(0, 1e9), transfer(20, 1e9), transfer(25, 10_000), transfer(1100, 1)]);
  assert.deepEqual(chart.notes.map(n => [n.t, n.hold, n.whale]), [
    [2, 1.25, true], [3.5, 0, true], [4, 0.5, false], [90, 0, false],
  ]);
  assert.equal(hard([transfer(0, 1e9)]).notes[0].hold, 2);
  assert.equal(buildChart([transfer(0, 1e9), transfer(1, 10_000), transfer(400, 1)],
    { difficulty: 'easy' }).notes[0].hold, 2);
});

test('三档难度分别按拍筛选、按金额保留七成、保留所有候选，鲸鱼始终保留', () => {
  const input = [transfer(0, 4), transfer(1, 200), transfer(2, 2), transfer(3, 200_000),
    transfer(4, 300_000), transfer(5, 0.5), transfer(440, 0.25)];
  const full = hard(input);
  const normal = buildChart(input);
  const easy = buildChart(input, { difficulty: 'easy' });
  assert.equal(full.notes.length, 7);
  assert.equal(normal.notes.length, Math.ceil(full.notes.length * 0.7));
  assert.deepEqual(normal.notes.map(n => n.t), [2, 2.25, 2.5, 2.5, 2.75]);
  assert.deepEqual(easy.notes.filter(n => n.whale).map(n => n.t), [2.5, 2.75]);
  const nonWhaleBeats = easy.notes.filter(n => !n.whale).map(n => Math.floor(n.t * 2));
  assert.equal(new Set(nonWhaleBeats).size, nonWhaleBeats.length);
  assert.equal(easy.count, 7);
});

test('有限时间戳的跨度超过数值上限时仍映射到完整区间', () => {
  const bound = Number.MAX_VALUE;
  const chart = hard([transfer(-bound, 1), transfer(0, 1), transfer(bound, 1)]);
  assert.deepEqual(chart.notes.map(note => note.t), [2, 46, 90]);
});
