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
  const chart = buildChart(batch(120, 70), { difficulty: 'easy', debug: true });
  assert.ok(chart.notes.find(note => note.source === 70).hold >= BEAT);
  let end = chart.sections[0].end;
  for (const note of chart.notes.filter(note => note.t >= end)) {
    assert.ok(note.t - end <= BEAT + 1e-9);
    end = Math.max(end, note.t + note.hold);
  }
});

test('60 笔时固定章长，循环音符按转账到达顺序填入', () => {
  const input = batch(60).map((transfer, i) => ({ ...transfer, at: Math.floor(i / 3) })).reverse();
  for (const [chapter, bars] of [[1, 26], [2, 24], [3, 24]]) {
    const chart = buildChart(input, { chapter, debug: true });
    const order = chart.notes.map(note => input[note.source].key);
    assert.equal(chart.bars, bars);
    assert.equal(chart.chapterLength, bars * 4 * BEAT);
    assert.equal(chart.start, LEAD_IN + (chapter === 1 ? 0 : 26 + (chapter - 2) * 24) * 4 * BEAT);
    assert.equal(chart.end, chart.start + chart.chapterLength);
    assert.equal(chart.reused, true);
    assert.ok(order.length > 60);
    for (const [i, key] of order.entries()) assert.equal(key, String(i % 60).padStart(4, '0'));
    assert.deepEqual(buildChart(input, { chapter }), buildChart([...input].reverse(), { chapter }));
  }
});

test('鲸鱼居中长按，正常输出无原始数据', () => {
  const chart = buildChart([{ at: 1, amount: 250_000, key: '秘密', address: '地址' }]);
  const [note] = chart.notes;
  assert.deepEqual(Object.keys(note).sort(), ['hold', 'id', 'lane', 'pitch', 'section', 't', 'tier', 'whale']);
  assert.deepEqual([note.lane, note.pitch, note.whale, note.tier, note.section], [2, null, true, 'gte100k', 'intro']);
  assert.ok(note.hold >= BEAT);
  assert.deepEqual([chart.from, chart.to, chart.reused], [1, 1, true]);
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

test('128 BPM 下三档首章实测密度符合目标，第 3 章起普通和困难仅递进一次', t => {
  assert.equal(chartModule.BPM, 128);
  for (const [difficulty, min, max] of [['easy', 1, 2.1], ['normal', 2.3, 2.8], ['hard', 3.2, 4.3]]) {
    const input = poisson(300);
    const charts = [1, 2, 3, 4].map(chapter => buildChart(input, { difficulty, chapter }));
    const rates = charts.map(chart => chart.count / chart.chapterLength);
    t.diagnostic(difficulty + ' ' + rates.map(rate => rate.toFixed(3)).join(' / ') + ' 音/秒');
    assert.ok(rates[0] >= min && rates[0] <= max, String(rates));
    if (difficulty !== 'easy') assert.ok(rates[2] > rates[0], String(rates));
    if (difficulty === 'easy') assert.equal(rates[2], rates[1]);
    assert.ok(Math.abs(rates[3] - rates[2]) < .15);
    if (difficulty === 'normal') {
      const { notes } = charts[0];
      assert.equal(notes.filter(note => note.section === 'verse').length / (8 * 4 * BEAT), 32 / 15);
      assert.equal(notes.filter(note => note.section === 'drop').length / (8 * 4 * BEAT), 3.2);
    }
  }
});

test('只取刚好填满谱面的最近转账', () => {
  const input = batch(720);
  const options = { difficulty: 'hard', chapter: 2 };
  const chart = buildChart(input, options);
  assert.equal(chart.bars, 24);
  assert.deepEqual(chart, buildChart(input.slice(-600), options));
  assert.equal(chart.from, input.at(-chart.count).at);
  assert.equal(chart.to, input.at(-1).at);
  assert.equal(chart.reused, false);
});

test('前奏后至章末占用之间至多空一拍，涵盖第二章和稀疏数据', () => {
  for (const count of [4, 60, 120, 300]) {
    for (const chapter of [1, 2, 3]) {
      for (const difficulty of ['easy', 'normal', 'hard']) {
        const chart = buildChart(batch(count, 7), { difficulty, chapter });
        let until = chart.sections[0].end;
        for (const note of chart.notes.filter(note => note.section !== 'intro')) {
          assert.ok(note.t - until <= BEAT + 1e-9, [count, chapter, difficulty, note.t - until].join('/'));
          until = Math.max(until, note.t + note.hold);
        }
        assert.ok(chart.end - until <= BEAT + 1e-9);
      }
    }
  }
});
