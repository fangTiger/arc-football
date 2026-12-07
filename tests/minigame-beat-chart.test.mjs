import test from 'node:test';
import assert from 'node:assert/strict';
import * as chartModule from '../src/minigames/beat/chart.js';

const { BEAT, GRID, LEAD_IN, CENTER_LANE, buildChart } = chartModule;
const batch = (count, gap = -1) => Array.from({ length: count }, (_, i) => ({
  at: i * 400 + (i > gap && gap >= 0 ? 10_000 : 0),
  amount: [0.5, 4, 150, 1200][i % 4],
  key: String(i).padStart(4, '0'),
}));

function poisson(count) {
  let seed = 140, at = 0;
  return batch(count).map(transfer => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    at -= Math.log((seed + 1) / 4294967297) * 400;
    return { ...transfer, at };
  });
}

test('真实空档前的音符可变成长按，前奏后音符占用之间至多空一拍', () => {
  const chart = buildChart(batch(120, 7), { difficulty: 'easy', debug: true });
  assert.ok(chart.notes.find(note => note.source === 7).hold >= BEAT);
  let end = chart.sections[0].end;
  for (const note of chart.notes.filter(note => note.t >= end)) {
    assert.ok(note.t - end <= BEAT + 1e-9);
    end = Math.max(end, note.t + note.hold);
  }
});

test('按时间和键稳定排序，每个音符对应一笔独立转账', () => {
  const input = batch(60).map((transfer, i) => ({ ...transfer, at: Math.floor(i / 3) })).reverse();
  const chart = buildChart(input, { debug: true });
  const order = chart.notes.map(note => input[note.source].key);
  assert.ok(order.length > 0);
  assert.deepEqual(order, [...new Set(order)].sort());
  assert.equal(chart.notes.length, chart.count);
  assert.ok(chart.count <= 60 && chart.bars < 52);
  assert.equal(chart.length, LEAD_IN + chart.bars * 4 * BEAT);
  assert.deepEqual(buildChart(input), buildChart([...input].reverse()));
});

test('鲸鱼居中长按，正常输出无原始数据', () => {
  const chart = buildChart([{ at: 1, amount: 250_000, key: '秘密', address: '地址' }]);
  assert.equal(chart.bars, 8);
  const [note] = chart.notes;
  assert.deepEqual(Object.keys(note).sort(), ['hold', 'id', 'lane', 'pitch', 'section', 't', 'tier', 'whale']);
  assert.deepEqual([note.lane, note.pitch, note.whale, note.tier, note.section], [2, null, true, 'gte100k', 'intro']);
  assert.ok(note.hold >= BEAT);
  assert.deepEqual([chart.count, chart.from, chart.to, chart.short], [1, 1, 1, true]);
  assert.equal(buildChart([{ at: 0, amount: NaN }]).count, 0);
});

test('十六分邻接和双押使用不同非中央轨，中央音符始终在中央轨', () => {
  const input = batch(600).map((transfer, i) => ({ ...transfer, amount: i % 9 ? 3 : 25_000 }));
  const chart = buildChart(input, { difficulty: 'hard', debug: true });
  assert.ok(chart.notes.some((note, i) => note.t === chart.notes[i - 1]?.t));
  for (const [i, note] of chart.notes.entries()) {
    assert.equal(note.lane === CENTER_LANE, input[note.source].amount >= 10_000);
    for (let j = i - 1; j >= 0 && note.t - chart.notes[j].t <= GRID + 1e-9; j--) {
      if (note.lane !== CENTER_LANE || note.t === chart.notes[j].t) assert.notEqual(note.lane, chart.notes[j].lane);
    }
  }
});

test('同一泊松样本的难度按密度递增，普通约每秒 3 至 4 个音符', () => {
  const charts = ['easy', 'normal', 'hard'].map(difficulty => buildChart(poisson(300), { difficulty }));
  const rates = charts.map(chart => chart.count / (chart.length - LEAD_IN));
  assert.ok(rates[0] < rates[1] && rates[1] < rates[2], String(rates));
  assert.ok(rates[1] >= 3 && rates[1] <= 4, String(rates));
});

test('52 小节封顶并只用最近的实填转账，搜索范围最多最近 600 笔', () => {
  const input = batch(720);
  const options = { difficulty: 'hard' };
  const chart = buildChart(input, options);
  assert.equal(chart.bars, 52);
  assert.deepEqual(chart, buildChart(input.slice(-600), options));
  assert.equal(chart.from, input.at(-chart.count).at);
  assert.equal(chart.to, input.at(-1).at);
});

test('短于 52 小节时用完全部转账，包括无法双押的余数', () => {
  for (const count of [17, 29, 35, 60, 119, 120]) {
    for (const difficulty of ['easy', 'normal', 'hard']) {
      const input = batch(count).map((transfer, i) => ({ ...transfer, at: i * 2000 }));
      const chart = buildChart(input, { difficulty });
      assert.deepEqual([chart.count, chart.to, chart.short], [count, input.at(-1).at, count < 120], difficulty);
    }
  }
});

test('普通谱面给曲中明显的真实空档留出长按空间', () => {
  const chart = buildChart(batch(120, 60).map((transfer, i) => ({
    ...transfer, at: i * 1200 + (i > 60 ? 10_000 : 0),
  })), { debug: true });
  const opening = chart.notes.find(note => note.source === 60);
  assert.ok(opening.hold >= BEAT);
  let occupiedUntil = chart.sections[0].end;
  for (const note of chart.notes.filter(note => note.section !== 'intro')) {
    assert.ok(note.t - occupiedUntil <= BEAT + 1e-9);
    occupiedUntil = Math.max(occupiedUntil, note.t + note.hold);
  }
});
