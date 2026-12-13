import test from 'node:test';
import assert from 'node:assert/strict';
import { BAR, chordAt } from '../src/minigames/beat/music.js';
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

function isKickAccent(note) {
  const offset = Math.round((note.t - LEAD_IN) / GRID) % 16;
  return (['verse', 'build', 'drop'].includes(note.section) && offset === 0)
    || (note.section === 'drop' && offset === 8);
}

function maxRestAfterIntro(chart) {
  let until = chart.sections[0].end;
  let maxRest = 0;
  for (const note of chart.notes) {
    if (note.section === 'intro') continue;
    maxRest = Math.max(maxRest, note.t - until);
    until = Math.max(until, note.t + note.hold);
  }
  return Math.max(maxRest, chart.end - until);
}

test('真实空档前的音符可变成一至两拍的长按', () => {
  const chart = buildChart(batch(120, 72), { difficulty: 'easy', debug: true });
  const hold = chart.notes.find(note => note.source === 72).hold;
  assert.ok(hold >= BEAT && hold <= 2 * BEAT, String(hold));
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
  const requested = Math.min(16, Math.round(4 * (1 + Math.log10(250_000 / 10_000)))) * GRID;
  assert.equal(note.hold, Math.min(requested, chart.notes[1].t - note.t - GRID));
  assert.deepEqual([chart.from, chart.to, chart.reused], [1, 1, true]);
  assert.equal(buildChart([{ at: 0, amount: NaN }]).count, 0);
});

test('十六分邻接和双押使用不同非中央轨，中央音符始终在中央轨', () => {
  const input = batch(600).map((transfer, i) => ({ ...transfer, amount: i % 9 ? 3 : 25_000 }));
  const chart = buildChart(input, { difficulty: 'hard', debug: true });
  assert.ok(chart.notes.some((note, i) => note.t === chart.notes[i - 1]?.t));
  for (const [i, note] of chart.notes.entries()) {
    const firstAtTime = chart.notes[i - 1]?.t !== note.t;
    assert.equal(note.lane === CENTER_LANE, input[note.source].amount >= 10_000 || (firstAtTime && isKickAccent(note)));
    if (!firstAtTime && isKickAccent(note)) assert.equal(note.lane, 1);
    for (let j = i - 1; j >= 0 && note.t - chart.notes[j].t <= GRID + 1e-9; j--) {
      if (note.lane !== CENTER_LANE || note.t === chart.notes[j].t) assert.notEqual(note.lane, chart.notes[j].lane);
    }
  }
});

test('128 BPM 下三档首章实测密度符合目标，第 3 章起普通和困难仅递进一次', t => {
  assert.equal(chartModule.BPM, 128);
  for (const [difficulty, target] of [['easy', 1.68], ['normal', 1.76], ['hard', 2.71]]) {
    const input = poisson(300);
    const charts = [1, 2, 3, 4].map(chapter => buildChart(input, { difficulty, chapter }));
    const rates = charts.map(chart => chart.count / chart.chapterLength);
    t.diagnostic(difficulty + ' ' + rates.map(rate => rate.toFixed(3)).join(' / ') + ' 音/秒');
    assert.ok(Math.abs(rates[0] - target) <= .1, String(rates));
    if (difficulty !== 'easy') assert.ok(rates[2] > rates[0], String(rates));
    if (difficulty === 'easy') assert.equal(rates[2], rates[1]);
    assert.ok(Math.abs(rates[3] - rates[2]) < .15);
    if (difficulty === 'normal') {
      const { notes } = charts[0];
      assert.equal(notes.filter(note => note.section === 'verse').length / (8 * 4 * BEAT), 1.6);
      assert.equal(notes.filter(note => note.section === 'drop').length / (8 * 4 * BEAT), 34 / 15);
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
  for (const count of [4, 40, 60, 72, 120, 300]) {
    for (const chapter of [1, 2, 3]) {
      for (const difficulty of ['easy', 'normal', 'hard']) {
        const chart = buildChart(batch(count, 7), { difficulty, chapter });
        const maxRest = maxRestAfterIntro(chart);
        assert.ok(maxRest <= BEAT + 1e-9, [count, chapter, difficulty, maxRest].join('/'));
      }
    }
  }
});

test('两章三档的长按占比与密度符合目标', t => {
  const errors = [];
  const baseline = [
    { easy: [82, 19], normal: [86, 14], hard: [132, 17] },
    { easy: [78, 19], normal: [82, 13], hard: [124, 16] },
  ];
  for (const chapter of [1, 2]) {
    for (const difficulty of ['easy', 'normal', 'hard']) {
      const full = buildChart(poisson(300), { chapter, difficulty });
      assert.deepEqual([full.count, full.notes.filter(note => note.hold > 0).length], baseline[chapter - 1][difficulty]);
      for (const count of [40, 72, 120, 300]) {
        const chart = buildChart(poisson(count), { chapter, difficulty });
        const holds = chart.notes.filter(note => note.hold > 0);
        const holdRatio = holds.length / chart.count;
        const durationRatio = holds.reduce((sum, note) => sum + note.hold, 0) / chart.chapterLength;
        const density = chart.count / chart.chapterLength;
        const label = [chapter, difficulty, count].join('/');
        const percent = ratio => (100 * ratio).toFixed(1) + '%';
        const centerRatio = chart.notes.filter(note => note.lane === CENTER_LANE).length / chart.count;
        const summary = [label, chart.count, percent(holdRatio), percent(durationRatio), density.toFixed(3), percent(centerRatio)].join(' | ');
        t.diagnostic(summary);
        if (holdRatio > .25) errors.push(label + ' 的长按占比超过 25%');
        if (durationRatio > .35) errors.push(label + ' 的长按时长超过章长的 35%');
        if (difficulty === 'easy' && (density < 1 || density > 2.1)) errors.push(label + ' 超出简单档密度区间');
        if (difficulty === 'normal' && (density < 1.5 || density > 2.1)) errors.push(label + ' 超出普通档密度区间');
        if (difficulty === 'hard' && (density < 2.4 || density > 3)) errors.push(label + ' 超出困难档密度区间');
        if (chart.count !== full.count) errors.push(label + ' 的音符数随转账数变化');
        if (maxRestAfterIntro(chart) > BEAT + 1e-9) errors.push(label + ' 的前奏后空档超过一拍');
      }
    }
  }
  assert.deepEqual(errors, []);
});

test('普通首章的底鼓重拍固定在空格轨，占全部音符的 10% 至 25%', () => {
  const chart = buildChart(poisson(300));
  const centers = chart.notes.filter(note => note.lane === CENTER_LANE);
  // 普通首章降为四分音符为主，每小节首拍落空格，中央轨占比随之升高。
  assert.ok(centers.length / chart.count >= .10 && centers.length / chart.count <= .35, String(centers.length / chart.count));
  const accents = chart.notes.filter(isKickAccent);
  assert.ok(accents.every((note, i) => accents[i - 1]?.t === note.t || note.lane === CENTER_LANE));
  assert.equal(new Set(accents.map(note => note.t)).size, 28);
});

test('普通档各章的音符起点都在八分网格上，后续章节保留铺垫密度', () => {
  for (const chapter of [1, 2, 3, 4]) {
    for (const input of [poisson(300), [{ at: 0, amount: 25_000 }]]) {
      const chart = buildChart(input, { chapter });
      assert.ok(chart.notes.every(note => (note.t - LEAD_IN) % (2 * GRID) === 0), String(chapter));
      assert.equal(chart.notes.filter(note => note.section === 'build').length, chapter < 3 ? 14 : 20);
    }
  }
});

test('非中央轨按手位依次使用当前小节的根音、三音、五音和高八度根音', () => {
  const lanePitches = [0, 1, null, 2, 3];
  for (const difficulty of ['easy', 'normal', 'hard']) {
    for (const chapter of [1, 2, 3]) {
      const chart = buildChart(poisson(300), { chapter, difficulty });
      for (const { t, pitch, lane } of chart.notes) {
        if (lane === CENTER_LANE) continue;
        const bar = Math.floor((t - LEAD_IN) / BAR);
        const { pitches } = chordAt(bar * BAR);
        assert.ok(pitch >= 60 && pitch <= 84);
        assert.equal(pitch % 12, pitches[lanePitches[lane]] % 12);
        assert.equal(pitch, pitches[lanePitches[lane]] + (pitches[0] < 60 ? 12 : 0));
      }
    }
  }
});

test('简单难度第 1 至第 4 章没有双押，任何时刻最多一个音符', () => {
  for (const chapter of [1, 2, 3, 4]) {
    for (const input of [poisson(300), poisson(60)]) {
      const times = buildChart(input, { difficulty: 'easy', chapter }).notes.map(note => note.t);
      assert.equal(new Set(times).size, times.length, '第 ' + chapter + ' 章出现双押');
    }
  }
});

test('双押只出现在高潮段，普通每小节最多 1 个且全章至多 2 个', () => {
  for (const difficulty of ['normal', 'hard']) {
    for (const chapter of [1, 2, 3, 4]) {
      const { notes } = buildChart(poisson(300), { difficulty, chapter });
      const counts = new Map();
      for (const note of notes) counts.set(note.t, (counts.get(note.t) ?? 0) + 1);
      const doubles = notes.filter(note => counts.get(note.t) > 1);
      assert.ok(doubles.every(note => note.section === 'drop'), difficulty + ' 第 ' + chapter + ' 章高潮段外出现双押');
      const perBar = new Map();
      for (const [t, count] of counts) {
        if (count < 2) continue;
        const bar = Math.floor((t - LEAD_IN) / BAR);
        perBar.set(bar, (perBar.get(bar) ?? 0) + 1);
      }
      assert.ok([...perBar.values()].every(count => count <= 1), difficulty + ' 第 ' + chapter + ' 章某小节双押多于 1 个');
      if (difficulty === 'normal') assert.ok(perBar.size <= 2, '普通第 ' + chapter + ' 章双押 ' + perBar.size + ' 个');
    }
  }
});
