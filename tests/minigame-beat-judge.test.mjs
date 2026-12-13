import test from 'node:test';
import assert from 'node:assert/strict';
import { BEAT, buildChart, GRID } from '../src/minigames/beat/chart.js';
import {
  BASE, KEYMAP, WINDOWS, calibrate, createJudge, getCalibration, laneForKey, setCalibration,
} from '../src/minigames/beat/judge.js';

const note = (id, t, { lane = 0, hold = 0, whale = false } = {}) => ({ id, t, lane, hold, whale });
const judgeFor = (notes, difficulty = 'normal') => createJudge({ notes, difficulty });

test('提前 30 毫秒判为 Perfect、连击加一并交付结算快照', () => {
  assert.deepEqual(WINDOWS, { perfect: 0.06, great: 0.11, good: 0.16 });
  assert.deepEqual(BASE, { perfect: 300, great: 200, good: 100 });
  const judge = judgeFor([note(0, 2)]);
  const { delta, ...hit } = judge.press(0, 1.97);
  assert.ok(Math.abs(delta + 0.03) < 1e-12);
  assert.deepEqual(hit, { grade: 'perfect', noteId: 0, score: 300, combo: 1, whale: false });
  assert.equal(judge.over, true);
  assert.deepEqual(judge.result(), {
    score: 300, maxCombo: 1, counts: { perfect: 1, great: 0, good: 0, miss: 0 },
    accuracy: 1, grade: 'S', total: 1, ticks: 0,
  });
});

test('窗口两侧均包含 60、110、160 毫秒边界，超过 Good 的按下忽略', () => {
  for (const sign of [-1, 1]) {
    for (const [offset, grade] of [[0.06, 'perfect'], [0.11, 'great'], [0.16, 'good'], [0.161, undefined]]) {
      assert.equal(judgeFor([note(0, 90)]).press(0, 90 + sign * offset)?.grade, grade);
    }
  }
});

test('命中窗口内最早的未判音符，空按忽略，越过边界才判 Miss', () => {
  const second = 2 + GRID;
  const judge = judgeFor([note(0, 2), note(1, second), note(2, 3)]);
  assert.equal(judge.press(2, 2), undefined);
  assert.equal(judge.press(0, 2.13).noteId, 0);
  assert.deepEqual(judge.tick(second + WINDOWS.good), []);
  assert.deepEqual(judge.tick(second + WINDOWS.good + .001).map(r => [r.grade, r.noteId, r.combo]), [['miss', 1, 0]]);
  assert.deepEqual(judge.tick(2.5), []);
  judge.press(0, 3);
  assert.equal(judge.result().accuracy, 400 / 900);
});

test('计分使用命中前连击，第 21 次起乘二，第 61 次起乘四，鲸鱼再翻倍', () => {
  const judge = judgeFor(Array.from({ length: 81 }, (_, id) => note(id, id, { whale: id === 20 })));
  let score = 0;
  for (let id = 0; id < 81; id++) {
    const hit = judge.press(0, id);
    const multiplier = id < 20 ? 1 : id < 40 ? 2 : id < 60 ? 3 : 4;
    score += 300 * multiplier * (id === 20 ? 2 : 1);
    assert.equal(hit.score, score);
  }
  assert.equal(judge.result().maxCombo, 81);
});

test('长按在容差边界松手或由 tick 到点均成功，鲸鱼头尾都翻倍', () => {
  for (const useTick of [false, true]) {
    const judge = judgeFor([note(0, 2, { hold: 1, whale: true })]);
    assert.equal(judge.release(0, 2), undefined);
    assert.equal(judge.press(0, 2).score, 600);
    assert.equal(judge.over, false);
    assert.deepEqual(judge.tick(useTick ? 2.999 : 3 - WINDOWS.good).map(r => r.grade),
      Array(useTick ? 4 : 3).fill('tick'));
    const tail = useTick ? judge.tick(3)[0] : judge.release(0, 3 - WINDOWS.good);
    assert.deepEqual([tail.grade, tail.noteId, tail.score, tail.combo], ['perfect', 0, useTick ? 1600 : 1500, useTick ? 6 : 5]);
    assert.equal(judge.result().total, 2);
    assert.equal(judge.over, true);
    assert.equal(judge.release(0, 3), undefined);
  }
});

test('提前松手判尾部 Miss，漏按长按头时头尾均判 Miss', () => {
  const chart = [note(0, 2, { hold: 1 })];
  const early = judgeFor(chart);
  early.press(0, 2);
  // 按住 50% 就松开：尾部 Miss，期间两次半拍计数后连击 3 减半为 1。
  assert.equal(early.release(0, 2.5).grade, 'miss');
  assert.equal(early.result().accuracy, 0.5);
  assert.equal(early.combo, 1);
  assert.equal(early.over, true);
  const missed = judgeFor(chart);
  assert.deepEqual(missed.tick(2.161).map(r => r.grade), ['miss', 'miss']);
  assert.equal(missed.over, true);
});

test('连续漏拍只清除连击，后续音符仍可判定', () => {
  const judge = judgeFor(Array.from({ length: 15 }, (_, id) => note(id, id)));
  assert.equal(judge.tick(13).length, 13);
  assert.equal(judge.over, false);
  assert.equal('hp' in judge, false);
  assert.equal('failed' in judge, false);
  assert.equal(judge.press(0, 14).grade, 'perfect');
  assert.equal(judge.tick(99).length, 1);
  assert.equal(judge.result().counts.miss, 14);
});

test('追加下一章后长按仍跨界结算，连击与总分累计且不重复判定', () => {
  const judge = judgeFor([note(0, 2, { hold: 1 })]);
  judge.press(0, 2);
  judge.append([note(1, 2.75, { lane: 1 })]);
  assert.equal(judge.press(1, 2.75).combo, 2);
  assert.equal(judge.tick(3).at(-1).combo, 7);
  assert.equal(judge.combo, 7);
  assert.equal(judge.score, 1100);
  assert.equal(judge.result().counts.perfect, 3);
  assert.deepEqual(judge.tick(4), []);
});

test('结算等级使用基础分和全部判定对象，精确覆盖 S、A、B 的门槛', () => {
  for (const [hits, grade] of [[19, 'S'], [18, 'A'], [17, 'A'], [16, 'B'], [14, 'B'], [13, 'C']]) {
    const judge = judgeFor(Array.from({ length: 20 }, (_, id) => note(id, id)));
    for (let id = 0; id < hits; id++) judge.press(0, id);
    assert.equal(judge.result().accuracy, hits / 20);
    assert.equal(judge.result().grade, grade);
  }
  const empty = judgeFor([]);
  assert.deepEqual([empty.over, empty.result().accuracy, empty.result().grade], [true, 0, 'C']);
});

test('字母大小写、物理键和方向键映射到同一组轨道', () => {
  const arrows = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'];
  for (const [index, key] of [...'DFJK'].entries()) {
    const lane = [0, 1, 3, 4][index];
    assert.equal(KEYMAP['Key' + key], lane);
    assert.equal(laneForKey({ code: 'Key' + key }), lane);
    assert.equal(laneForKey({ key }), lane);
    assert.equal(laneForKey({ key: key.toLowerCase() }), lane);
    assert.equal(laneForKey({ code: arrows[index] }), lane);
    assert.equal(laneForKey({ key: arrows[index] }), lane);
  }
  assert.equal(KEYMAP.Space, 2);
  assert.equal(laneForKey({ code: 'Space' }), 2);
  assert.equal(laneForKey({ key: ' ' }), 2);
  assert.equal(laneForKey({ code: 'Escape', key: 'Escape' }), undefined);
});

test('校准用最近节拍的有效差值中位数，内存设置限制在四分之一秒内', () => {
  const beats = [0, 1, 2, 3, 4, 5];
  assert.equal(calibrate([0.25, 0.75, 2.125, 2.875, 4.4], beats), 0);
  assert.equal(calibrate([0, 1, 2.25, 3.5], beats), null);
  assert.equal(calibrate([0, 1.125, 2.25, 3.125, 3.875], beats), 0.125);
  assert.equal(getCalibration(), 0);
  setCalibration(-0.3);
  assert.equal(getCalibration(), -0.25);
  setCalibration(0);
});

test('前一长按等待自动尾判时，同轨后继仍可在窗口内提前命中', () => {
  const end = 2 + BEAT;
  const judge = judgeFor([note(0, 2, { hold: BEAT }), note(1, end)]);
  judge.press(0, 2);
  assert.equal(judge.press(0, end - .03)?.noteId, 1);
  assert.equal(judge.tick(end).at(-1).grade, 'perfect');
  assert.equal(judge.over, true);
});

test('25,000 USDC 音符按住空格至结束，头尾均判 Perfect', () => {
  const chart = buildChart([{ at: 0, amount: 25_000 }]);
  const [note] = chart.notes;
  const judge = createJudge(chart);
  const lane = laneForKey({ key: ' ' });
  assert.equal(note.lane, 2);
  assert.ok(note.hold > 0);
  assert.equal(judge.press(lane, note.t - .03)?.grade, 'perfect');
  assert.equal(judge.tick(note.t + note.hold).at(-1)?.grade, 'perfect');
  assert.equal(judge.result().counts.perfect, 2);
});

test('两拍长按每半拍计一次，尾判之前补齐且准确率只计头尾', () => {
  const judge = judgeFor([note(0, 2, { hold: 2 * BEAT, whale: true })]);
  judge.press(0, 2);
  assert.deepEqual(judge.tick(2 + BEAT / 2).map(r => [r.grade, r.combo]), [['tick', 2]]);
  assert.deepEqual(judge.tick(2 + 2 * BEAT).map(r => [r.grade, r.combo]),
    [['tick', 3], ['tick', 4], ['tick', 5], ['perfect', 6]]);
  assert.deepEqual([judge.result().ticks, judge.score, judge.result().accuracy], [4, 1600, 1]);
  assert.deepEqual(judge.result().counts, { perfect: 2, great: 0, good: 0, miss: 0 });
});

test('松开时结清已经按住的半拍，提前松开后不再计数', () => {
  const judge = judgeFor([note(0, 2, { hold: 2 * BEAT })]);
  judge.press(0, 2);
  const tail = judge.release(0, 2 + BEAT * .6);
  assert.equal(tail.grade, 'miss');
  assert.equal(judge.result().ticks, 1);
  assert.deepEqual(judge.tick(4), []);
});

test('到达判定线前 50 毫秒按下判 Perfect', () => {
  assert.equal(judgeFor([note(0, 2)]).press(0, 1.95).grade, 'perfect');
});

test('连击 31 时漏拍，连击减半为 15，倍数按 15 重新计算', () => {
  const judge = judgeFor(Array.from({ length: 33 }, (_, id) => note(id, id)));
  for (let id = 0; id < 31; id++) judge.press(0, id);
  assert.equal(judge.combo, 31);
  const [miss] = judge.tick(31.5);
  assert.deepEqual([miss.grade, miss.combo], ['miss', 15]);
  const before = judge.score;
  const hit = judge.press(0, 32);
  // 连击 15 对应倍数 1。
  assert.deepEqual([hit.combo, hit.score - before], [16, 300]);
  assert.equal(judge.maxCombo, 31);
});

test('长按头部漏按时头尾都判 Miss，但连击只减半一次', () => {
  const judge = judgeFor([...Array.from({ length: 8 }, (_, id) => note(id, id / 4, { lane: 1 })), note(8, 3, { hold: 1 })]);
  for (let id = 0; id < 8; id++) judge.press(1, id / 4);
  assert.equal(judge.combo, 8);
  assert.deepEqual(judge.tick(3.2).map(r => [r.grade, r.combo]), [['miss', 4], ['miss', 4]]);
});

test('长按尾部按完成比例结算：85% Perfect、70% Great 且连击不中断、50% Miss', () => {
  for (const [ratio, grade] of [[0.85, 'perfect'], [0.7, 'great'], [0.5, 'miss']]) {
    const judge = judgeFor([note(0, 2, { hold: 2 * BEAT })]);
    judge.press(0, 2);
    const tail = judge.release(0, 2 + 2 * BEAT * ratio);
    assert.equal(tail.grade, grade, '按住 ' + ratio + ' 时尾部判定');
    if (grade !== 'miss') assert.ok(tail.combo > 1, '尾部 ' + grade + ' 不应中断连击');
  }
});
