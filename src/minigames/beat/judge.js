import { BEAT, CENTER_LANE } from './chart.js';

export const WINDOWS = Object.freeze({ perfect: 0.045, great: 0.09, good: 0.135 });
export const BASE = Object.freeze({ perfect: 300, great: 200, good: 100 });
export const KEYMAP = Object.freeze({
  KeyD: 0, KeyF: 1, Space: CENTER_LANE, KeyJ: 3, KeyK: 4,
  ArrowLeft: 0, ArrowDown: 1, ArrowUp: 3, ArrowRight: 4,
});

const MAX_HP = 100;
const CALIBRATION_LIMIT = 0.25;
const clampCalibration = seconds => Math.max(-CALIBRATION_LIMIT, Math.min(CALIBRATION_LIMIT, seconds));
let calibration = 0;

export function laneForKey({ code, key }) {
  if (Object.hasOwn(KEYMAP, code)) return KEYMAP[code];
  if (key === ' ') return KEYMAP.Space;
  const fallback = key?.length === 1 ? 'Key' + key.toUpperCase() : key;
  return Object.hasOwn(KEYMAP, fallback) ? KEYMAP[fallback] : undefined;
}

export function createJudge(chart, { difficulty = chart.difficulty ?? 'normal' } = {}) {
  const notes = chart.notes.map(note => ({ ...note, state: 'pending' })).sort((a, b) => a.t - b.t || a.id - b.id);
  const total = notes.length + notes.filter(note => note.hold > 0).length;
  const counts = { perfect: 0, great: 0, good: 0, miss: 0 };
  let hp = MAX_HP, score = 0, combo = 0, maxCombo = 0, baseEarned = 0, judged = 0;
  let failed = false, ticks = 0;
  const isOver = () => failed || judged === total;

  function addScore(note, base) {
    const multiplier = Math.min(4, 1 + Math.floor(combo / 20));
    score += base * multiplier * (note.whale ? 2 : 1);
  }

  function record(note, grade, delta) {
    const base = BASE[grade] ?? 0;
    addScore(note, base);
    baseEarned += base;
    counts[grade]++;
    judged++;

    combo = grade === 'miss' ? 0 : combo + 1;
    maxCombo = Math.max(maxCombo, combo);
    if (grade === 'miss') hp = Math.max(0, hp - 8);
    if (grade === 'perfect') hp = Math.min(MAX_HP, hp + 2);
    failed = hp === 0 && difficulty !== 'easy';

    return { grade, noteId: note.id, delta, score, combo, whale: note.whale };
  }

  function recordTick(note) {
    addScore(note, 50);
    ticks++;
    note.nextTick++;
    maxCombo = Math.max(maxCombo, ++combo);
    return { grade: 'tick', noteId: note.id, score, combo, whale: note.whale };
  }

  function holdTicks(note, time) {
    const due = [];
    const end = Math.min(time, note.t + note.hold);
    for (let i = note.nextTick; note.t + i * BEAT / 2 <= end; i++) {
      due.push({ note, deadline: note.t + i * BEAT / 2, isTick: true });
    }
    return due;
  }

  function finishHold(note, time) {
    note.state = 'done';
    const end = note.t + note.hold;
    return record(note, time < end - WINDOWS.good ? 'miss' : 'perfect', time - end);
  }

  return {
    press(lane, time) {
      if (isOver()) return;
      const note = notes.find(note => note.lane === lane && note.state === 'pending'
        && time >= note.t - WINDOWS.good && time <= note.t + WINDOWS.good);
      if (!note) return;

      // 用窗口端点比较，避免先做减法时的舍入误差影响边界判定。
      const grade = Object.keys(WINDOWS).find(grade =>
        time >= note.t - WINDOWS[grade] && time <= note.t + WINDOWS[grade]);
      note.state = note.hold > 0 ? 'held' : 'done';
      note.nextTick = 1;
      return record(note, grade, time - note.t);
    },

    release(lane, time) {
      if (isOver()) return;
      const note = notes.find(note => note.lane === lane && note.state === 'held');
      if (!note) return;
      const pending = holdTicks(note, time).map(() => recordTick(note));
      const tail = finishHold(note, time);
      return pending.length ? { ...tail, pending } : tail;
    },

    tick(time) {
      if (isOver()) return [];
      const due = [];
      for (const note of notes) {
        if (note.state === 'held') {
          due.push(...holdTicks(note, time));
          if (time >= note.t + note.hold) due.push({ note, deadline: note.t + note.hold });
        } else if (note.state === 'pending' && time > note.t + WINDOWS.good) {
          due.push({ note, deadline: note.t + WINDOWS.good });
        }
      }
      due.sort((a, b) => a.deadline - b.deadline);

      const results = [];
      for (const { note, deadline, isTick } of due) {
        if (failed) break;
        if (isTick) {
          results.push(recordTick(note));
        } else if (note.state === 'held') {
          results.push(finishHold(note, deadline));
        } else {
          note.state = 'done';
          results.push(record(note, 'miss', time - note.t));
          // 头部漏按时，长按已无法成立，尾部一并结算。
          if (note.hold > 0 && !failed) results.push(record(note, 'miss', time - note.t - note.hold));
        }
      }
      return results;
    },

    result() {
      const accuracy = total === 0 ? 0 : baseEarned / (BASE.perfect * total);
      const grade = accuracy >= 0.95 ? 'S' : accuracy >= 0.85 ? 'A' : accuracy >= 0.70 ? 'B' : 'C';
      return { score, maxCombo, counts: { ...counts }, accuracy, grade, failed, total, ticks };
    },

    get score() { return score; },
    get combo() { return combo; },
    get maxCombo() { return maxCombo; },
    get hp() { return hp; },
    get failed() { return failed; },
    get over() { return isOver(); },
  };
}

export function calibrate(taps, beats) {
  const timeline = beats.filter(Number.isFinite).sort((a, b) => a - b);
  const samples = [];
  for (const tap of taps) {
    if (!Number.isFinite(tap)) continue;
    let closest = Infinity;
    for (const beat of timeline) {
      const delta = tap - beat;
      if (Math.abs(delta) < Math.abs(closest)) closest = delta;
    }
    if (Math.abs(closest) <= CALIBRATION_LIMIT) samples.push(closest);
  }
  if (samples.length < 4) return null;

  samples.sort((a, b) => a - b);
  const middle = Math.floor(samples.length / 2);
  const median = samples.length % 2 ? samples[middle] : (samples[middle - 1] + samples[middle]) / 2;
  return clampCalibration(median);
}

export function getCalibration() {
  return calibration;
}

export function setCalibration(seconds) {
  if (Number.isFinite(seconds)) calibration = clampCalibration(seconds);
}
