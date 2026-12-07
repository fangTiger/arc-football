import test from 'node:test';
import assert from 'node:assert/strict';
import * as chartModule from '../src/minigames/beat/chart.js';

const { BPM, GRID, LEAD_IN, LANES, CENTER_LANE, DENSITY, MIN_SPAN, MAX_SPAN, MAX_TRANSFERS, buildChart } = chartModule;
const BEAT = 60 / 140;
const STEP = BEAT / 2;
const transfer = (at, amount, key = String(at)) => ({ key, at, amount });
const hard = transfers => buildChart(transfers, { difficulty: 'hard' });
const batch = (count, amount = 1) => Array.from({ length: count }, (_, at) => transfer(at, amount));
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} ≈ ${expected}`);

test('25 万 USDC 生成中央空格轨鲸鱼长按，谱面只暴露档位和时间', () => {
  const chart = hard([{ ...transfer(1000, 250_000, '0x' + 'a'.repeat(64)), address: '0x' + 'b'.repeat(40) }]);
  assert.deepEqual(chart, {
    notes: [{ id: 0, t: 10 * STEP, lane: 2, hold: 5 * STEP, whale: true, tier: 'gte100k' }],
    difficulty: 'hard', count: 1, from: 1000, to: 1000, span: 40, length: 42, maxTier: 'gte100k', short: true,
  });
});

test('谱长随样本变化，最多取最近 264 笔且结算使用实际覆盖范围', () => {
  assert.deepEqual([BPM, GRID, LEAD_IN, LANES, CENTER_LANE], [140, STEP, 2, 5, 2]);
  assert.deepEqual([DENSITY, MIN_SPAN, MAX_SPAN, MAX_TRANSFERS], [2.4, 40, 88, 264]);
  for (const [n, count, span] of [[30, 30, 40], [97, 97, 97 / 2.4], [500, 264, 88]]) {
    const input = batch(n);
    if (n > count) input[n - count - 1].amount = 250_000;
    const chart = hard(input.reverse());
    assert.deepEqual([chart.count, chart.from, chart.to, chart.maxTier], [count, n - count, n - 1, 'lt100']);
    close(chart.span, span);
    close(chart.length, LEAD_IN + span);
    for (const { t, hold } of chart.notes) {
      assert.ok(t >= LEAD_IN && t <= chart.length);
      close(t / GRID, Math.round(t / GRID));
      close(hold / GRID, Math.round(hold / GRID));
    }
  }
});

test('六档金额映射到五轨，按时间线性压缩，重排输入仍得到同一谱面', () => {
  const input = [0.1, 1, 100, 1000, 10_000, 100_000].map((amount, at) => transfer(at, amount));
  const chart = hard(input);
  assert.deepEqual(chart, hard([...input].reverse()));
  assert.deepEqual(chart.notes.map(n => [n.lane, n.tier]), [
    [0, 'lt1'], [1, 'lt100'], [3, 'lt1k'], [4, 'lt10k'], [2, 'lt100k'], [2, 'gte100k'],
  ]);
  chart.notes.forEach(({ t }, i) => assert.ok(Math.abs(t - (2 + i * 8)) < STEP));
  assert.deepEqual([chart.from, chart.to, chart.maxTier], [0, 5, 'gte100k']);
});

test('同格同轨取最大金额，同格只保留最大的两个轨道', () => {
  const input = [transfer(0, 2, '甲'), transfer(0, 99, '乙'), transfer(0, 0.5, '丙'), transfer(0, 100, '丁')];
  assert.deepEqual(hard(input).notes.map(n => n.lane), [1, 3]);
  assert.equal(buildChart(input, { difficulty: 'easy' }).notes[0].lane, 3);
  assert.equal(hard([transfer(0, 10_000, '小'), transfer(0, 80_000, '大')]).notes[0].hold, 2 * BEAT);
});

test('过滤非法输入，空谱面无时间或最大档位，120 笔即达到样本门槛', () => {
  const invalid = [transfer(NaN, 10), transfer(0, 0), transfer(0, -1), transfer(0, Infinity)];
  assert.deepEqual(buildChart(invalid), {
    notes: [], difficulty: 'normal', count: 0, from: null, to: null, span: 40, length: 42, maxTier: null, short: true,
  });
  assert.equal(hard(batch(120)).short, false);
});

test('防疲劳从第七笔起挪到非中央邻轨，中央长按与鲸鱼固定在原轨', () => {
  assert.deepEqual(hard(batch(10, 0.5)).notes.map(n => n.lane), [0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
  assert.ok(hard(batch(10, 100_000)).notes.every(n => n.whale && n.lane === 2));
  assert.ok(hard(batch(10, 50_000)).notes.every(n => n.lane === 2 && n.hold > 0));
});

test('中间非中央轨优先挪向使用较少的邻轨，同格有占用时尝试另一轨', () => {
  const run = batch(7, 10).map(({ at, amount }) => transfer(at + 1, amount));
  assert.equal(hard(run).notes.at(-1).lane, 0);
  assert.equal(hard([transfer(0, 0.5), ...run]).notes.at(-1).lane, 3);
  const occupied = hard([transfer(0, 0.5), ...run, transfer(7, 100, '同格')]);
  assert.deepEqual(occupied.notes.slice(-2).map(n => n.lane), [0, 3]);
});

test('同轨长按预留一格，不足一拍退化，时长封顶四拍', () => {
  const chart = hard([transfer(0, 1e9), transfer(16, 1e9), transfer(20, 10_000), transfer(400, 1)]);
  const [first, second, third] = chart.notes;
  assert.equal(first.hold, 6 * STEP);
  assert.equal(second.hold, 0);
  assert.equal(third.hold, BEAT);
  assert.equal(hard([transfer(0, 1e9)]).notes[0].hold, 4 * BEAT);
});

test('简单每拍保留一个候选并额外保留鲸鱼，普通保留 85%，困难保留所有候选', () => {
  const input = batch(21, 10);
  input.push(transfer(0.85, 200_000), transfer(1.25, 300_000), transfer(90, 0.25));
  const full = hard(input);
  const normal = buildChart(input);
  const easy = buildChart(input, { difficulty: 'easy' });
  assert.equal(full.notes.length, 24);
  assert.equal(normal.notes.length, Math.ceil(full.notes.length * 0.85));
  const whales = chart => chart.notes.filter(n => n.whale).map(n => n.t);
  assert.equal(whales(full).length, 2);
  assert.deepEqual(whales(easy), whales(full));
  assert.deepEqual(whales(normal), whales(full));
  const nonWhaleBeats = easy.notes.filter(n => !n.whale).map(n => Math.floor((Math.round(n.t / GRID) - 10) / 2));
  assert.equal(new Set(nonWhaleBeats).size, nonWhaleBeats.length);
  assert.ok(easy.notes.length < full.notes.length);
  assert.equal(easy.count, full.count);
  assert.equal(buildChart(batch(24, 200_000)).notes.length, Math.ceil(24 * 0.85));
});

test('有限时间戳的跨度超过数值上限时仍映射到完整区间', () => {
  const bound = Number.MAX_VALUE;
  const chart = hard([transfer(-bound, 1), transfer(0, 1), transfer(bound, 1)]);
  chart.notes.forEach(({ t }, i) => assert.ok(Math.abs(t - (2 + i * 20)) < STEP));
});
